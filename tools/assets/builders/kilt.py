"""A generated kilt that hangs open and moves as cloth (C-182).

The generator closes a kilt underneath with a flat disc grown on to the thighs, so with a walk it would bend with the legs as two tubes.
open_below() takes the disc away, folds the cloth in at the hem and ends it in a dark lining well up inside, and carries the bare legs
on through it, so that each is a part of its own. The cloth then hangs on PANELS bones round the hips (weigh()), each of which
tips outwards by what the thigh behind it does (pose()), a little late and never inwards: a thigh pushes a kilt, it does not pull it.
"""

from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Vector

from . import rig
from .organic_arms import _smooth

# All lengths in shares of the height of the man, from the ground.
DISC = (0.24, 0.325)  # between these heights a surface that faces the ground is the disc, not the sporran or a cuff
INSIDE = 0.095  # how far above the hem the lining lies
NARROWER = 0.85  # the fold inside the hem, share of the hem's width
THIGH = 0.13  # how far a leg goes on above the disc
WAIST, HANGS = 0.595, 0.47  # the cloth is held by the hips down to the first height and free from the second on
PANELS = 6
PUSH, REST_PUSH, SIDE_PUSH = 1.08, 0.78, 0.35  # how much of a thigh's swing goes into the panel before (or behind) it, into the one beside that, and to his side


def _loops(edges) -> list[list]:
    """The closed rounds that these edges form, as lists of vertices in order."""
    beside = {}
    for e in edges:
        for v in e.verts:
            beside.setdefault(v, []).append(e.other_vert(v))
    out, left = [], set(beside)
    while left:
        start = min(left, key=lambda v: v.index)
        ring, at, before = [start], start, None
        left.discard(start)
        while True:
            onward = [v for v in beside[at] if v is not before and v in left]
            if not onward:
                break
            before, at = at, onward[0]
            ring.append(at)
            left.discard(at)
        out.append(ring)
    return out


def _skin(obj, ring, uv, h: float):
    """The place in the picture of the best lit bare skin just under the open edge `ring` of a leg."""
    image = next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image)
    w, high = image.size
    picture = np.empty(w * high * 4, np.float32)
    image.pixels.foreach_get(picture)
    picture = picture.reshape(high, w, 4)
    near = {l for v in ring for e in v.link_edges for w_ in e.verts for l in w_.link_loops if (w_.co - v.co).length < 0.04 * h}

    def skin(l):
        at = l[uv].uv
        r, g, b, _ = picture[min(high - 1, int(at.y * high)), min(w - 1, int(at.x * w))]
        return -(abs(r - 0.86) + 2 * abs(r - g - 0.25) + 2 * abs(g - b - 0.02)), l.index
    return max(near, key=skin)[uv].uv.copy()


def open_below(obj, h: float) -> dict:
    """On the prepared mesh, before the weights. Gives back what the other steps ask about: {"hem": height, "legs": vertex numbers, ...}."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.active
    y = lambda v: rig.b2g(v.co).y
    disc = [f for f in bm.faces if rig.b2g(f.normal).y < -0.5 and DISC[0] * h < rig.b2g(f.calc_center_median()).y < DISC[1] * h
            and all(abs(v.co.x) < 0.14 * h for v in f.verts)]
    # Only the piece that hangs together round the legs; the underside of the sporran is another.
    pieces, left = [], set(disc)
    while left:
        piece, stack = [], [left.pop()]
        while stack:
            f = stack.pop()
            piece.append(f)
            for g in {g for e in f.edges for g in e.link_faces} & left:
                left.discard(g)
                stack.append(g)
        pieces.append(piece)
    disc = max(pieces, key=lambda p: sum(f.calc_area() for f in p))
    dark = min((l for f in disc for l in f.loops), key=lambda l: (l.vert.co - Vector((0, l.vert.co.y, l.vert.co.z))).length)[uv].uv.copy()
    bmesh.ops.delete(bm, geom=disc, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.verts.index_update()
    rounds = sorted(_loops([e for e in bm.edges if e.is_boundary]), key=lambda r: -max((a.co - r[0].co).length for a in r))
    hem, legs = rounds[0], [r for r in rounds[1:] if max((a.co - r[0].co).length for a in r) > 0.04 * h]
    assert len(legs) == 2, f"a kilt over two legs has two rounds of skin at its underside, not {len(legs)}"

    def sheet(ring, rows, colour):
        """Strips from the open edge `ring` through each row of new places; the faces look as the open edge asks."""
        forwards = {}
        for i, v in enumerate(ring):
            edge = bm.edges.get((v, ring[(i + 1) % len(ring)]))
            if edge and edge.link_faces:
                corners = [l.vert for l in edge.link_faces[0].loops]
                forwards[i] = corners[(corners.index(v) + 1) % len(corners)] is ring[(i + 1) % len(ring)]
        last = ring
        for places in rows:
            row = [bm.verts.new(rig.g2b(p)) for p in places]
            for i in forwards:
                j = (i + 1) % len(ring)
                a, b, c, d = last[i], last[j], row[j], row[i]
                f = bm.faces.new((b, a, d, c) if forwards[i] else (a, b, c, d))
                f.smooth, f.material_index = True, 0
                for l in f.loops:
                    l[uv].uv = colour(l)
            last = row
        return last

    own = {v: next(l[uv].uv.copy() for l in v.link_loops) for ring in rounds for v in ring}
    places = [rig.b2g(v.co) for v in hem]
    middle = sum(places, Vector()) / len(places)
    level = sum(p.y for p in places) / len(places)
    drawn_in = lambda p, s, up: Vector((middle.x + (p.x - middle.x) * s, p.y + up, middle.z + (p.z - middle.z) * s))
    top = sheet(hem, [[drawn_in(p, NARROWER, 0.006 * h) for p in places], [drawn_in(p, NARROWER, INSIDE * h) for p in places]],
                lambda l: dark)
    centre = bm.verts.new(rig.g2b(Vector((middle.x, level + INSIDE * h, middle.z))))
    for i, v in enumerate(top):
        f = bm.faces.new((v, top[(i + 1) % len(top)], centre))
        if rig.b2g(f.normal).y > 0 or (f.normal_update() or rig.b2g(f.normal).y > 0):
            f.normal_flip()
        f.smooth = True
        for l in f.loops:
            l[uv].uv = dark
    skin = []
    for ring in legs:
        at = [rig.b2g(v.co) for v in ring]
        c = sum(at, Vector()) / len(at)
        tint = _skin(obj, ring, uv, h)
        end = sheet(ring, [[Vector((c.x + (p.x - c.x) * 1.04, p.y + THIGH * h, c.z + (p.z - c.z) * 1.04)) for p in at]], lambda l, tint=tint: tint)
        skin += end
    bm.normal_update()
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.index_update()
    seen, stack = set(skin), list(skin)
    while stack:
        for e in stack.pop().link_edges:
            for v in e.verts:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
    numbers = {v.index for v in seen}
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    assert len(numbers) < 0.5 * len(obj.data.vertices), "the legs still hang on the kilt"
    return {"hem": level, "legs": numbers, "middle": middle, "lining": tuple(dark)}


def line(obj, strip, h: float, kilt: dict) -> None:
    """The lining wears the cloth itself. Until the strip of cloth is on the picture (added_cloth.py) all its corners stand on one dot."""
    dot = Vector((kilt["lining"][0], kilt["lining"][1] * strip.below / strip.high))
    uv, c = obj.data.uv_layers.active.data, kilt["middle"]
    for f in obj.data.polygons:
        if any((uv[l].uv - dot).length > 1e-5 for l in f.loop_indices):
            continue
        for l in f.loop_indices:
            p = rig.b2g(obj.data.vertices[obj.data.loops[l].vertex_index].co)
            uv[l].uv = strip.tartan(0.35 + p.x - c.x, 0.30 + p.z - c.z + (p.y - kilt["hem"]) * (1 if p.z > c.z else -1))


def _way(k: int) -> Vector:
    """Outwards from the middle of the hips, for panel k: the first is in front of his left leg, then round by his left side to the back."""
    a = math.radians(30 + 60 * k)
    return Vector((math.sin(a), 0, math.cos(a)))


def bones(J, h: float, kilt: dict) -> list[tuple]:
    out = []
    for k in range(PANELS):
        w = _way(k)
        top = Vector((kilt["middle"].x, J["hip_L"][1], kilt["middle"].z)) + Vector((w.x * 0.10, 0, w.z * 0.075)) * h
        out.append((f"kilt{k}", "hips", tuple(top), (top.x + w.x * 0.02 * h, kilt["hem"], top.z + w.z * 0.02 * h)))
    return out


def weigh(obj, J, h: float, kilt: dict) -> None:
    """The legs on thigh, shin and foot by height; the cloth below the belt on hips and panels. Arms and what is above stay as they are."""
    knee, ankle = J["knee_L"][1], J["ankle_L"][1]
    names = [g.name for g in obj.vertex_groups]

    def put(v, shares):
        for g in [g.group for g in v.groups]:
            obj.vertex_groups[g].remove([v.index])
        for name, w in shares.items():
            if w > 1e-3:
                (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([v.index], w, "REPLACE")

    for v in obj.data.vertices:
        p = rig.b2g(v.co)
        if v.index in kilt["legs"]:
            side = "L" if p.x > 0 else "R"
            shin = _smooth(0.5 + (knee - p.y) / (0.075 * h))
            foot = _smooth(0.5 + (ankle + 0.012 * h - p.y) / (0.035 * h))
            put(v, {f"thigh_{side}": 1 - shin, f"shin_{side}": shin * (1 - foot), f"foot_{side}": shin * foot})
            continue
        arm = sum(g.weight for g in v.groups if names[g.group].startswith(("upperarm", "forearm", "hand")))
        if p.y > WAIST * h or arm > 0.5:
            continue
        free = _smooth((WAIST * h - p.y) / ((WAIST - HANGS) * h))
        if math.hypot(p.x - kilt["middle"].x, p.z - kilt["middle"].z) < 0.01 * h:  # the middle of the lining
            put(v, {"hips": 0.5, **{f"kilt{k}": 0.5 / PANELS for k in range(PANELS)}})
            continue
        about = math.degrees(math.atan2(p.x - kilt["middle"].x, p.z - kilt["middle"].z))
        t = ((about - 30) / 60) % PANELS
        k = int(t)
        share = _smooth(t - k)
        put(v, {"hips": 1 - free, f"kilt{k}": free * (1 - share), f"kilt{(k + 1) % PANELS}": free * share})


def pose(thigh: dict[str, float], sway=(0.0, 0.0), lift: float = 0.0) -> dict:
    """The panels for thighs swung forward by `thigh` (radians, by side). What a thigh does goes straight ahead or back, so that the cloth
    before it stays one front and does not open like a fan. `sway`: the whole kilt swinging to his left and forwards, as a bell does; `lift`: every
    panel outwards, from speed."""
    out = {}
    for k in range(PANELS):
        w = _way(k)
        ahead = 1 if w.z > 0.1 else -1 if w.z < -0.1 else 0
        near, far = ("L", "R") if w.x > 0 else ("R", "L")
        if ahead:
            push = ahead * (PUSH * max(0.0, ahead * thigh[near]) + REST_PUSH * max(0.0, ahead * thigh[far]))
        else:
            push = SIDE_PUSH * thigh[near]
        tip = max(-0.05, sway[0] * w.x + sway[1] * w.z) + lift
        axis = Vector((0, 1, 0)).cross(w)  # turning back about this takes the hem, which hangs down, outwards
        out[f"kilt{k}"] = [(tuple(axis), -tip), ((1, 0, 0), -push)]
    return out


def horsehair(obj, parts, strip, tree, table: dict) -> None:
    """The loose lower edge of the sporran: the generator cuts the long hair off smooth like a bag. Locks in two layers, laid on its front between the heights
    `from` and `to` (metres), each ending where it likes; they hang on the bones of the sporran's own surface under them."""
    names = [g.name for g in obj.vertex_groups]
    near = lambda p: min(obj.data.vertices, key=lambda v: (rig.b2g(v.co) - p).length)
    n, wide = table["strands"], table["halfWidth"]
    for layer, start in enumerate((table["from"] - 0.035, table["from"])):
        for k in range(n):
            x = wide * (2 * (k + 0.5 * layer) / (n - 1) - 1)
            hit = tree.ray_cast(Vector((x, start, 0.6)), Vector((0, 0, -1)))[0]
            if abs(x) > wide or not hit:
                continue
            half, out = wide / (n - 1) * 1.15, 0.006 + 0.004 * layer
            whim = math.sin(7.3 * k + 2.1 * layer)
            end = table["to"] + 0.045 * (x / wide) ** 2 + 0.012 * whim + 0.02 * layer
            middle = tree.ray_cast(Vector((x, (start + end) / 2, 0.6)), Vector((0, 0, -1)))[0] or hit
            z = max(hit.z, middle.z)
            rows = [[Vector((x - half, start, hit.z + 0.002)), Vector((x + half, start, hit.z + 0.002))],
                    [Vector((x * 0.97 - half, (start + end) / 2, z + out)), Vector((x * 0.97 + half, (start + end) / 2, z + out))],
                    [Vector((x * 0.92 + 0.006 * whim - 0.002, end, z + out * 0.8)), Vector((x * 0.92 + 0.006 * whim + 0.002, end, z + out * 0.8))]]
            shares = {names[g.group]: g.weight for g in near(hit).groups if g.weight > 0.02}
            total = sum(shares.values())
            shares = {name: w / total for name, w in shares.items()}
            shade = 0.25 * whim
            parts.grid([[r[0], r[1]] for r in rows], lambda i, j, shade=shade: strip.patch("horsehair", shade, 0.0), lambda *_, shares=shares: shares, both_sides=True)
