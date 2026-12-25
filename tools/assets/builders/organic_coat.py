"""The skirt of a long coat over the legs of a generated figure that sits down (U-074).

The generator makes the coat as a shell with thickness round separate trousers, open in front and vented behind. Standing, it hangs
clear of the legs; turned with the thighs of a seated man it would stay as far from them, a board in the air. So:

  weights   coat and trousers take the same share of the thigh at the same height, so one lies along the other, and half-way
            bones ("seat_L", "seat_R", half of what the thigh turns, like the elbow's in organic_arms.py) round the hip. Only
            the trousers bend at the knee, with a half-way bone of its own ("knee_L", "knee_R").
  shape     the shape key "seated" lays the coat on the trousers, both faces of the cloth kept apart. The game
            gives it to a figure that sits (src/sim/seatedShape.ts); standing and walking he has the coat as it was made.

What is coat and what is trousers is read from the picture (light coat, dark trousers); which face of the cloth a point is on, from
the way the surface looks there.
"""

from __future__ import annotations

import math

from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

from . import rig
from .organic_arms import _middle, _section, _smooth

LAY_ON = (0.005, -0.014)  # lining to where the trousers were, metres, at the side and on top: under the wheel the cloth is
# pressed flat, or its edge would touch the spokes; the trousers give way to it (_under_cloth)
CLOTH = 0.009  # lining to outside
SAT_ON = 0.6  # how much of its length the back of the coat is drawn up under him, or its hem would stand up between his knees
UNDER_CLOTH = 0.005  # trousers to lining, metres: the coat's few triangles cut across a round thigh, so the trousers give way
MOST_IN = 0.05  # and no further than this
FALLS_IN = 0.8  # radians round the thigh
KNEE_BLEND = 0.08  # of the figure's height, over which the bend at the knee is spread
KNEE_FOLD = 0.06  # of the figure's height, above and below the knee
FOLDS_FLAT = 0.65
DROOPS = 0.025  # metres that the edge sinks between the thighs, where nothing carries it
EVEN_OUT = 3  # rounds in which each point of the cloth moves towards what its neighbours do
COAT_LIGHT = 0.4  # brightness, 0 to 1, that parts the coat from the trousers
HIP_BLEND = 0.10  # half the height over which the bend at the hip is spread
MEASURED_AT = (0.36, 0.40)  # heights, of the figure's, where the thighs stand apart under the coat


def _thighs(obj, J, h: float) -> dict:
    """The middle of each thigh as a line: {side: (point, change per metre up)}."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    out = {}
    for side in ("L", "R"):
        x = Vector(J[f"knee_{side}"]).x
        low, high = (_middle(_section(bm, Vector((x, 0, 0)), Vector((0, 1, 0)), share * h)) for share in MEASURED_AT)
        out[side] = (low, (high - low) / (high.y - low.y))
    bm.free()
    return out


def _of_arm(obj) -> set[int]:
    """The vertices of arms and hands: in the rest pose they hang beside the skirt."""
    names = ("upperarm", "elbow", "forearm", "twist", "cuff", "hand", "index", "middle", "ring", "pinky", "thumb")
    arm = {g.index for g in obj.vertex_groups if g.name.startswith(names)}
    return {v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in arm) > 0.2}


def _cloth(obj, among) -> dict[int, bool]:
    """{vertex: is it coat} for the vertices given, read from the picture: his coat is light and his trousers are dark."""
    import numpy as np
    image = next(n.image for slot in obj.material_slots for n in slot.material.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "sRGB")
    w, high = image.size
    pixels = np.empty(w * high * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    light = pixels.reshape(high, w, 4)[:, :, :3].mean(axis=2)
    uv = obj.data.uv_layers.active.data
    seen = {i: [] for i in among}
    for face in obj.data.polygons:
        middle = sum((uv[i].uv for i in face.loop_indices), Vector((0, 0))) / len(face.vertices)
        for i, v in zip(face.loop_indices, face.vertices):
            if v in seen:
                for toward in (0.15, 0.35):  # inside the face, clear of the edge of its piece of the picture
                    at = uv[i].uv.lerp(middle, toward)
                    seen[v].append(light[int(at.y * high) % high, int(at.x * w) % w])
    near = {i: [] for i in seen}
    for e in obj.data.edges:
        a, b = e.vertices
        if a in near and b in near:
            near[a].append(b)
            near[b].append(a)
    light = {i: sum(s) / len(s) for i, s in seen.items() if s}
    kind = {i: l > COAT_LIGHT for i, l in light.items()}
    # A shadow or a stain on a vertex is not another garment: where most of its neighbours are of the other kind, so is it.
    for _ in range(4):
        around = {i: [kind[j] for j in near[i] if j in kind] for i in kind}
        kind = {i: (not k) if around[i].count(not k) > 0.6 * len(around[i]) else k for i, k in kind.items()}
    return kind


def _layers(obj, J, h: float, arms: set[int]) -> tuple[dict, dict]:
    """{vertex of the coat: (middle of the thigh at its height, direction, radius of the trousers there, is it the outside)} from
    the hem to a little above the hips; and {vertex of the trousers: middle of the thigh at its height}."""
    thighs = _thighs(obj, J, h)
    top = J["hip_L"][1] + 0.02 * h
    at = {v.index: rig.b2g(v.co) for v in obj.data.vertices}
    cloth = _cloth(obj, [i for i, p in at.items() if i not in arms and J["knee_L"][1] - 0.05 * h < p.y < top + 0.06 * h])
    places = list(at.values())
    # A face that has both is the seam where the generator joined them: it belongs to the trousers.
    faces = {True: [], False: []}
    for face in obj.data.polygons:
        if arms.isdisjoint(face.vertices):
            faces[all(cloth.get(v, False) for v in face.vertices)].append(tuple(face.vertices))
    coat_tree, leg_tree = (BVHTree.FromPolygons(places, faces[kind]) for kind in (True, False))
    coat, legs = {}, {}
    for i, is_coat in cloth.items():
        p = at[i]
        if is_coat and p.y >= top:
            continue
        side = "L" if p.x > 0 else "R"
        point, slope = thighs[side]
        middle = point + slope * (p.y - point.y)
        way = (p - middle).normalized()
        # The coat hangs loose round him, so sitting he has cloth to spare: its front edges fall inwards over the thighs, the
        # sides stay where they are, and the edge does not run dead straight.
        inwards = (FALLS_IN + 0.12 * math.sin(p.y / (0.028 * h))) * _smooth(way.z) * (-1 if side == "L" else 1)
        if not is_coat:
            legs[i] = middle
            continue
        way = Quaternion((0, 1, 0), inwards) @ way
        # The leg as the cloth feels it: the furthest of the rays around this one, so no crease of the trousers prints through.
        felt = 0.0
        for turn in (-0.3, 0.0, 0.3):
            for up in (-0.02, 0.0, 0.02):
                found = leg_tree.ray_cast(middle + Vector((0, up, 0)), Quaternion((0, 1, 0), turn) @ way, 0.12)
                if found[0] is not None and found[0].x * middle.x > 0:  # not the other leg
                    felt = max(felt, found[3])
        n = rig.b2g(obj.data.vertices[i].normal)
        coat[i] = (middle, way, felt or (p - middle).length, n.dot(p - middle) > 0)
    return coat, legs


def _evened(obj, move: dict, rounds: int) -> dict:
    """Each point of the cloth moved towards what its neighbours do."""
    near = {i: [] for i in move}
    for e in obj.data.edges:
        a, b = e.vertices
        if a in move and b in move:
            near[a].append(b)
            near[b].append(a)
    for _ in range(rounds):
        move = {i: (m + sum((move[j] for j in near[i]), Vector())) / (1 + len(near[i])) for i, m in move.items()}
    return move


def _under_cloth(obj, lies: dict, skirt: dict, legs: dict) -> dict:
    """{vertex of the trousers: its way in}, so that no part of a face of the trousers stands out through the coat as it lies."""
    places = [lies[i] for i in range(len(lies))]
    tree = BVHTree.FromPolygons(places, [tuple(f.vertices) for f in obj.data.polygons if all(v in skirt for v in f.vertices)])
    middles = {**{i: at[0] for i, at in skirt.items()}, **legs}
    # With the faces that join trousers and coat, where the generator left the two grown together.
    faces = [tuple(f.vertices) for f in obj.data.polygons if all(v in middles for v in f.vertices) and any(v in legs for v in f.vertices)]
    spots = [(a / 4, b / 4, (4 - a - b) / 4) for a in range(5) for b in range(5 - a)]
    inwards = {i: 0.0 for i in legs}
    way = {i: (lies[i] - middle).normalized() for i, middle in legs.items()}
    for face in faces:
        for spot in spots:
            p = sum((lies[i] * k for i, k in zip(face, spot)), Vector())
            middle = sum((middles[i] * k for i, k in zip(face, spot)), Vector())
            out = p - middle
            found = tree.ray_cast(middle, out.normalized(), 0.2)
            if found[0] is None:
                continue
            for i, k in zip(face, spot):
                if k and i in legs:
                    inwards[i] = max(inwards[i], min(MOST_IN, out.length - found[3] + UNDER_CLOTH))
    return {i: way[i] * -d for i, d in inwards.items()}


def _behind_knee(obj, J, h: float, arms: set[int], skirt: dict, lies: dict) -> list[int]:
    """Cloth folds flat in the hollow of a bent knee; turned with the bones, thigh and shin would run through each other there and
    come out at the side. Draws those vertices, in `lies`, to the joint and gives back which."""
    out = []
    for v in obj.data.vertices:
        p = lies[v.index]
        knee = Vector(J["knee_L" if p.x > 0 else "knee_R"])
        near = _smooth(1.5 - abs(p.y - knee.y) / (KNEE_FOLD * h))
        behind = knee.z - p.z
        if v.index in arms or v.index in skirt or near <= 0 or behind <= 0:
            continue
        lies[v.index] = Vector((p.x, p.y, knee.z - behind * (1 - FOLDS_FLAT * near)))
        out.append(v.index)
    return out


def dress(obj, J, h: float) -> None:
    """Weights below the waist and the shape "seated". Once, in the rest pose, after bone heat."""
    arms = _of_arm(obj)
    skirt, legs = _layers(obj, J, h, arms)
    hip, knee, boot = J["hip_L"][1], J["knee_L"][1], J["ankle_L"][1] + 0.06 * h
    groups = obj.vertex_groups
    for v in obj.data.vertices:
        p = rig.b2g(v.co)
        if not boot < p.y < hip + HIP_BLEND or v.index in arms:
            continue
        coat = v.index in skirt
        down = (hip - p.y) / HIP_BLEND  # -1 above the bend, 1 below it
        half, full = _smooth(down + 1), _smooth(down)
        shin = 0.0 if coat else min(1.0, max(0.0, 0.5 + (knee - p.y) / (KNEE_BLEND * h)))
        left = _smooth(0.5 + p.x / (0.02 * h))
        share = {"hips": 1 - half}
        for side, w in (("L", left), ("R", 1 - left)):
            share[f"seat_{side}"] = w * (half - full)
            share[f"thigh_{side}"] = w * full * max(0.0, 1 - 2 * shin)
            share[f"knee_{side}"] = w * full * (1 - abs(2 * shin - 1))
            share[f"shin_{side}"] = w * full * max(0.0, 2 * shin - 1)
        for g in groups:
            g.remove([v.index])
        for name, w in share.items():
            if w > 1e-4:
                (groups.get(name) or groups.new(name=name)).add([v.index], w, "REPLACE")

    obj.shape_key_add(name="Basis")
    seated = obj.shape_key_add(name="seated")
    share_of = lambda i: _smooth((hip - rig.b2g(obj.data.vertices[i].co).y) / (0.12 * h))
    move = {}
    for i, (middle, way, trousers, outside) in skirt.items():
        p = rig.b2g(obj.data.vertices[i].co)
        on = middle + way * (trousers + LAY_ON[0] + (LAY_ON[1] - LAY_ON[0]) * _smooth(way.z * 2 - 1) + (CLOTH if outside else 0.0))
        on.z -= DROOPS * _smooth(1.5 * way.x * (-1 if middle.x > 0 else 1) - 0.2) * _smooth(way.z * 2)
        on.y += (hip - p.y) * SAT_ON * _smooth(-way.z * 1.6 - 0.2)
        move[i] = (on - p) * share_of(i)
    lies = {i: rig.b2g(v.co) for i, v in enumerate(obj.data.vertices)}
    lies.update({i: lies[i] + m for i, m in _evened(obj, move, EVEN_OUT).items()})
    drawn_in = _under_cloth(obj, lies, skirt, legs)
    lies.update({i: lies[i] + m for i, m in drawn_in.items()})
    for i in (*skirt, *drawn_in):
        seated.data[i].co = rig.g2b(lies[i])
    for i in _behind_knee(obj, J, h, arms, skirt, lies):
        seated.data[i].co = rig.g2b(lies[i])
    print(f"coat: {len(skirt)} vertices of the skirt laid on the thighs, {sum(m.length > 1e-4 for m in drawn_in.values())} of the trousers give way under it")
