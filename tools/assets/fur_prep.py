"""Turn a raw image-to-3D download of a FURRY animal into a committed SOURCE mesh: organic_prep.py for coats.

    .venv-assets/bin/python tools/assets/fur_prep.py RAW.glb <id> --coat poodle \
        --generator "Meshy 7.5 (image to 3D)" --licence "..."

The generator carves fur as hard ridges, which read as scales once the mesh is reduced and lit, and the reduction
eats the eyes and nose. Same output as organic_prep.py (sources/<id>/source.glb and source.json, vertex colours,
no textures), other steps in between, all lengths as shares of the standing height:
  1. stand the animal straight (_straighten); weld; one colour per vertex, sampled from the base-colour texture;
  2. smooth away the ridges and the shadows painted between them, everywhere but on the face;
  3. raise the coat's curls: rounded tufts on a jittered grid, a little darker in the creases (COATS);
  4. reduce the coat and the face separately, the face with its own share of the triangles (FACE_TRIS), so the
     eyes, nose and mouth survive.
With --picture N the colours are baked into one N x N picture instead of one colour a vertex (steps 2 and 4 leave them alone), for a
patterned coat: stripes are finer than the triangles. PICTURES may even out its light and dark, so that the game can dye it.
A new coat is a row in COATS, a new kind of head one in FACES. Deterministic: same raw file and row, same source.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from organic_prep import FORWARD_TO_ROT, HERE, bake_texture, clean

# smooth: ridge width removed; tint: the same for the colours; curl: tuft size (0 = straight hair, no tufts);
# lift: tuft height; crease: darkening between tufts; deepen: how much darker the darkest parts of the face (eyes, nose)
# are made, so that they still read among long hair once their corners are averaged; iron: rounds of flattening locks that the
# reduction folded over, which would show as black slits.
COATS = {
    "poodle": {"smooth": 0.0040, "tint": 0.0030, "curl": 0.036, "lift": 0.0080, "crease": 0.14, "deepen": 0.0, "iron": 0},
    "curly": {"smooth": 0.0025, "tint": 0.0025, "curl": 0.036, "lift": 0.0075, "crease": 0.12, "deepen": 0.0, "iron": 0},
    # Short hair lies flat: only the finest ridges go, the stripes stay.
    "short": {"smooth": 0.0012, "tint": 0.0008, "curl": 0.0, "lift": 0.0, "crease": 0.0, "deepen": 0.0, "iron": 8},
    # A bird's feathers lie closed and are drawn, not carved.
    "feathers": {"smooth": 0.0010, "tint": 0.0004, "curl": 0.0, "lift": 0.0, "crease": 0.0, "deepen": 0.0, "iron": 8},
    # Hanging locks, thousands of loose blades (a kiwi): reduced as they are they fall into shards. `remesh`: a closed skin is drawn over
    # them first, in cells of this size (x height), and its small bumps are `calm`ed over that width; the picture is taken from the locks.
    "locks": {"smooth": 0.0010, "tint": 0.0004, "curl": 0.0, "lift": 0.0, "crease": 0.0, "deepen": 0.0, "iron": 4, "remesh": 0.008, "calm": 0.014},
    "long": {"smooth": 0.0020, "tint": 0.0020, "curl": 0.0, "lift": 0.0, "crease": 0.0, "deepen": 0.6, "iron": 8},
}
# Lengths from the nose tip, x standing height x --head.
#   face    all face inside the first distance, all coat beyond the second
#   colour  the same for the colours
#   brow    height above the nose tip where the face gives way to the hair on the skull
#   whiskers  nothing is ironed this near the nose tip (COATS, iron)
#   low, rear, share  the feet (all below this height) and the tail (the last stretch of the length) are thin and would be lost: they are
#           reduced with the face, which then has this share of the triangles instead of FACE_TRIS
#   texels  with --picture: how much larger the head is drawn in the picture
FACES = {
    "dog": {"face": (0.17, 0.23), "colour": (0.24, 0.32), "brow": (0.08, 0.11), "whiskers": 0.0, "texels": 1.6},
    "cat": {"face": (0.24, 0.30), "colour": (0.24, 0.32), "brow": (0.20, 0.26), "whiskers": 0.40, "texels": 1.6},
    # Beak and eyes of a goose: the head is a small part of a tall bird.
    "goose": {"face": (0.26, 0.32), "colour": (0.24, 0.32), "brow": (0.16, 0.22), "whiskers": 0.30, "texels": 1.8, "low": 0.17, "rear": 0.22, "share": 0.46},
    # A kiwi: most of what is measured from the tip is bill.
    "kiwi": {"face": (0.62, 0.70), "colour": (0.60, 0.68), "brow": (0.52, 0.62), "whiskers": 0.60, "texels": 1.0, "low": 0.2, "rear": 0.0, "share": 0.45},
}
# What a baked picture goes through. "as is", or "to dye": the middle of its light and dark is raised to `middle` (sRGB) and the
# spread narrowed by the power `spread`, hues kept; the game multiplies it with the colour of the coat.
PICTURES = {"as is": None, "to dye": {"middle": 0.66, "spread": 0.3}}
# --wings: a standing bird's wings are closed, so the picture of the open ones is painted into a strip along the bottom of the baked
# picture: left half the upper side, right half the under side; u runs from shoulder to tip, v from the trailing edge up to the leading
# edge. builders/organic_bird.py makes the wings that wear it. `rows`: where each row of feathers ends (share of the chord from the
# leading edge) and how many feathers it has; then for each side the colour of each row (sRGB, read off the closed wing; the small
# feathers in front are the pale ones), the width of its rim in texels, how pale the rim is and how dark a row's shade on the next.
WINGS = {
    "goose": {"strip": 0.16, "rows": ((0.13, 24), (0.27, 20), (0.44, 17), (1.0, 21)), "edge": (0.62, 0.58, 0.54),
              "upper": {"rows": ((0.40, 0.375, 0.35), (0.29, 0.265, 0.25), (0.22, 0.20, 0.19), (0.155, 0.145, 0.14)), "rim": (3.0, 3.0, 2.6, 1.5), "edge": 0.7, "shade": 0.45},
              "under": {"rows": ((0.60, 0.58, 0.56), (0.52, 0.50, 0.48), (0.42, 0.40, 0.39), (0.29, 0.28, 0.28)), "rim": (3.0, 3.0, 2.6, 1.5), "edge": 0.4, "shade": 0.3}},
}
MUZZLE = 0.13  # from the nose tip back to the eyes
FACE_TRIS = 0.22  # share of the triangles spent on the face
DARK = (0.10, 0.24)  # brightness of eyes and nose: wholly below the first, not at all above the second
TOES = (0.04, 0.07)  # no tufts below the first height


def _get(coll, name, width, dtype=np.float32):
    a = np.empty(len(coll) * width, dtype)
    coll.foreach_get(name, a)
    return a.reshape(-1, width) if width > 1 else a


def _ramp(x, lo, hi):
    return np.clip((x - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


class Surface:
    """Vertices, edges and the average over each vertex's neighbours."""

    def __init__(self, me):
        self.co = _get(me.vertices, "co", 3)
        self.e = _get(me.edges, "vertices", 2, np.int32)
        self.n = len(self.co)
        self.deg = np.maximum(1, np.bincount(self.e.ravel(), minlength=self.n)).astype(np.float32)[:, None]
        d = self.co[self.e[:, 0]] - self.co[self.e[:, 1]]
        self.edge = float(np.sqrt((d * d).sum(1).mean()))

    def neighbours(self, a):
        i, j = self.e[:, 0], self.e[:, 1]
        return np.stack([np.bincount(i, a[j, k], self.n) + np.bincount(j, a[i, k], self.n)
                         for k in range(a.shape[1])], 1).astype(np.float32) / self.deg

    def smooth(self, a, width: float, weight):
        """Diffuse `a` over about `width` along the surface, scaled per vertex by `weight` (0 keeps it)."""
        steps = max(1, round(2 * (width / self.edge) ** 2))
        a = a.copy()
        for _ in range(min(steps, 200)):
            a += 0.6 * weight * (self.neighbours(a) - a)
        return a


def _vertex_colours(me, img):
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = _get(me.uv_layers.active.data, "uv", 2)
    vi = _get(me.loops, "vertex_index", 1, np.int32)
    s = px[np.clip((uv[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((uv[:, 0] % 1 * w).astype(int), 0, w - 1), :3]
    n = len(me.vertices)
    cnt = np.maximum(1, np.bincount(vi, minlength=n))[:, None]
    return (np.stack([np.bincount(vi, s[:, k], n) for k in range(3)], 1) / cnt).astype(np.float32)


def _tufts(p, cell: float):
    """0 in the creases between tufts, 1 on their crowns: distance to the two nearest points of a jittered grid."""
    def rnd(q, k):
        v = (q[:, 0] * 73856093 ^ q[:, 1] * 19349663 ^ q[:, 2] * 83492791 ^ k * 2654435761) & 0xFFFFFFFF
        v = (v ^ (v >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((v ^ (v >> 16)) & 0xFFFF) / 65535.0

    g = np.floor(p / cell).astype(np.int64)
    near = np.full(len(p), 9.0, np.float32)
    second = near.copy()
    for off in np.ndindex(3, 3, 3):
        q = g + np.array(off) - 1
        r = (np.linalg.norm(p - (q + np.stack([rnd(q, k) for k in (1, 2, 3)], 1)) * cell, axis=1) / cell).astype(np.float32)
        second = np.where(r < near, near, np.minimum(second, r))
        near = np.minimum(near, r)
    return np.sqrt(np.clip((second - near) / 0.45, 0, 1))


def _straighten(me) -> float:
    """Generators often stand an animal a few degrees askew, and the rig takes x = 0 for its middle: turn it so
    the trunk runs along Y, then centre it. The trunk's line runs through the middles of its fore and hind
    slices (45-85 % of the back's height, tail and head left out). Returns the turn in degrees."""
    co = _get(me.vertices, "co", 3).astype(np.float64)
    total = 0.0
    for _ in range(3):
        z = co[:, 2] - co[:, 2].min()
        low = co[z < 0.04 * z.max()]
        middle = (low[:, 1].min() + low[:, 1].max()) / 2
        yf, yh = low[low[:, 1] < middle, 1].mean(), low[low[:, 1] >= middle, 1].mean()
        span = yh - yf
        x = []
        for y in (yf + 0.15 * span, yh - 0.15 * span):
            back = np.percentile(z[np.abs(co[:, 1] - (yf + yh) / 2) < 0.05 * span], 99)
            q = co[(np.abs(co[:, 1] - y) < 0.06 * span) & (z > 0.6 * back) & (z < 0.95 * back), 0]
            x.append((np.percentile(q, 2) + np.percentile(q, 98)) / 2)
        a = np.arctan2(x[1] - x[0], 0.7 * span)
        c, s = np.cos(a), np.sin(a)
        co[:, 0], co[:, 1] = c * (co[:, 0] - x[0]) - s * (co[:, 1] - yf), s * (co[:, 0] - x[0]) + c * (co[:, 1] - yf)
        total += float(np.degrees(a))
    me.vertices.foreach_set("co", co.astype(np.float32).ravel())
    me.update()
    print(f"straightened by {total:.1f} degrees")
    return total


def _dye_ready(img, row: dict) -> None:
    px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    light = px[:, :3].max(1)
    middle = float(np.median(light[light > 0.02]))
    want = row["middle"] * (np.maximum(light, 1e-3) / middle) ** row["spread"]
    px[:, :3] = np.clip(px[:, :3] * (np.minimum(want, 1.0) / np.maximum(light, 1e-3))[:, None], 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.update()


def _one_skin(obj, face, coat: dict):
    """A closed skin over the locks (COATS, remesh and calm), and which of its corners are face."""
    me = obj.data
    co = _get(me.vertices, "co", 3)
    height = float(np.ptp(co[:, 2]))
    was = KDTree(len(co))
    for i, c in enumerate(co):
        was.insert(c, i)
    was.balance()
    remesh = obj.modifiers.new("skin", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", coat["remesh"] * height
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    clean(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    s = Surface(obj.data)
    face = np.array([face[was.find(c)[1]] for c in s.co], np.float32)
    # Bill, eyes and feet are thin: calmed, they would shrink.
    s.co = s.smooth(s.co, coat["calm"] * height, (1 - face)[:, None])
    obj.data.vertices.foreach_set("co", s.co.ravel())
    obj.data.update()
    print("one skin over the locks:", len(co), "->", s.n, "corners")
    return face


def _paint_wings(img, row: dict) -> None:
    """Overlapping rows of feathers as on the closed wing: dark in the middle, paler towards a thin rim, no two quite alike, each row
    in the shade of the one that lies on it; the last row long and dark (WINGS)."""
    n = img.size[0]
    px = np.empty(n * n * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(n, n, 4)
    high = int(row["strip"] * n) - 6  # a margin to the charts above
    rng = np.random.default_rng(1914)
    u, back = np.meshgrid((np.arange(n // 2) + 0.5) / (n // 2), 1 - (np.arange(high) + 0.5) / high)
    last = len(row["rows"]) - 1
    for side, x in (("upper", 0), ("under", n // 2)):
        look = row[side]
        colour = np.tile(np.array(look["rows"][last]), (high, n // 2, 1))
        # From the trailing edge forward, so that each row lies on the one behind it.
        for k in reversed(range(last + 1)):
            end, count = row["rows"][k]
            place = u * count + 0.5 * (k % 2) + 0.12 * np.sin(back * 9 + k)
            which = np.floor(place).astype(int)
            across = place % 1 * 2 - 1
            uneven = rng.uniform(-1, 1, (2, count + 2))
            tip = end + (0.0 if k == last else 0.018 * uneven[0][which] - 0.07 * across**2)
            own = back <= tip
            if k < last:  # its shade on the row behind
                behind = (back > tip) & (back < tip + 0.10)
                colour[behind] *= (1 - look["shade"] * (1 - (back - tip)[behind] / 0.10))[..., None]
            # Barbs run out from the shaft to the rim.
            barbs = (0.02 if k == last else 0.05) * np.sin((back * high * 0.9 + np.abs(across) * 6) + uneven[1][which] * 9)
            tone = np.array(look["rows"][k]) * (1 + 0.16 * uneven[1][which] + barbs)[..., None]
            pale = np.clip(1 - np.minimum((tip - back) * high / look["rim"][k], (1 - np.abs(across)) * n / 2 / count / look["rim"][k]), 0, 1)
            soft = 0.22 * np.abs(across) ** 3 * (k < last)
            shaft = 0.25 * (np.abs(across) < 0.09) * (k == last)
            tone = tone + (np.array(row["edge"]) - tone) * np.maximum(np.maximum(pale * look["edge"], soft), shaft)[..., None]
            colour[own] = tone[own]
        px[:high, x : x + n // 2, :3] = np.clip(colour, 0, 1)
        px[:high, x : x + n // 2, 3] = 1
    img.pixels.foreach_set(px.ravel())
    img.update()


def _reduce(obj, face, tris: int, face_share: float = FACE_TRIS) -> None:
    """Reduce coat and face each to its own share of `tris`, so the small dark features keep enough vertices."""
    me = obj.data
    share = (tris * (1 - face_share), tris * face_share)
    on_face = face > 0.5
    keep = me.attributes.new("face", "FLOAT", "POINT")
    keep.data.foreach_set("value", on_face.astype(np.float32))
    for part, budget in enumerate(share):
        me = obj.data
        pick = _get(me.attributes["face"].data, "value", 1) > 0.5
        if not part:
            pick = ~pick
        faces = _get(me.loops, "vertex_index", 1, np.int32).reshape(-1, 3)
        sel = pick[faces].all(1)
        me.vertices.foreach_set("select", pick)
        me.polygons.foreach_set("select", sel)
        edges = _get(me.edges, "vertices", 2, np.int32)
        me.edges.foreach_set("select", pick[edges].all(1))
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
        bpy.ops.mesh.decimate(ratio=min(1.0, budget / max(1, int(sel.sum()))))
        bpy.ops.mesh.quads_convert_to_tris()
        bpy.ops.object.mode_set(mode="OBJECT")
        print("reduced", ("coat", "face")[part], int(sel.sum()), "->", len(obj.data.polygons), "in all")
    obj.data.attributes.remove(obj.data.attributes["face"])


def _iron(me, rounds: int, spare: float) -> None:
    """Moves the corners of triangles that face against their surroundings to the middle of their neighbours, except within `spare` of
    the nose tip: whiskers are such triangles."""
    f = _get(me.loops, "vertex_index", 1, np.int32).reshape(-1, 3)
    s = Surface(me)
    # The nose, not the tip of a whisker ahead of it: the foremost corner whose neighbours are as far forward.
    nose = s.co[s.neighbours(s.neighbours(s.co))[:, 1].argmin()]
    free = np.linalg.norm(s.co - nose, axis=1) > spare
    print(f"nose at {nose.round(3)}, spared {int((~free).sum())} of {s.n} corners")
    for k in range(rounds):
        n = np.cross(s.co[f[:, 1]] - s.co[f[:, 0]], s.co[f[:, 2]] - s.co[f[:, 0]])
        n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
        v = np.stack([sum(np.bincount(f[:, c], n[:, a], s.n) for c in range(3)) for a in range(3)], 1)
        v = s.neighbours(v.astype(np.float32))
        v /= np.maximum(1e-9, np.linalg.norm(v, axis=1))[:, None]
        bad = (n * v[f].mean(1)).sum(1) < 0.1
        if not bad.any():
            break
        at = np.unique(f[bad])
        at = at[free[at]]
        s.co[at] += 0.6 * (s.neighbours(s.co)[at] - s.co[at])
        print(f"ironed {int(bad.sum())} folded triangles, round {k + 1}")
    me.vertices.foreach_set("co", s.co.ravel())
    me.update()


def _draw_muzzle(co, nose, reach: float, longer: float, slimmer: float):
    """A longer, more pointed muzzle. Everything ahead of the eyes, `reach` behind the nose tip, moves forward along the head's own
    line, the nose tip by `longer` x `reach`, and closes in on that line by up to `slimmer`; the nose itself by half of that."""
    d = co - nose
    near = np.linalg.norm(d, axis=1) < 2 * reach
    along = np.array([*(nose - co[near].mean(0))[:2], 0.0])
    along /= np.linalg.norm(along)
    back = -(d @ along)
    ahead = 1 - _ramp(back, 0.0, reach)
    ahead = (ahead * ahead * (3 - 2 * ahead) * (1 - _ramp(np.linalg.norm(d, axis=1), 1.4 * reach, 1.9 * reach)))[:, None]
    # The line runs level through the middle of the muzzle, a little under the nose tip.
    across = d + back[:, None] * along + np.array([0.0, 0.0, 0.15 * reach])
    tip = (0.5 + 0.5 * _ramp(back, 0.0, 0.3 * reach))[:, None]
    return (co + ahead * (longer * reach * along - slimmer * tip * across)).astype(np.float32)


def groom(me, img, coat: dict, kind: dict, head: float, muzzle: list[float]):
    s = Surface(me)
    zmin, h = s.co[:, 2].min(), float(np.ptp(s.co[:, 2]))
    f = h * head
    nose = s.co[s.co[:, 1].argmin()].copy()
    face = (1 - _ramp(np.linalg.norm(s.co - nose, axis=1), kind["face"][0] * f, kind["face"][1] * f)) \
        * (1 - _ramp(s.co[:, 2] - nose[2], kind["brow"][0] * f, kind["brow"][1] * f))
    keep = (1 - 0.9 * face)[:, None]
    # Colours of the whole front of the head stay as they are: eyes, nose and lips are small and dark.
    plain = _ramp(np.linalg.norm(s.co - nose, axis=1), kind["colour"][0] * f, kind["colour"][1] * f)[:, None]
    colour = s.smooth(_vertex_colours(me, img), coat["tint"] * h, plain)
    lum = colour @ np.array([0.3, 0.6, 0.1], np.float32)
    colour = colour * (1 - coat["deepen"] * (1 - plain[:, 0]) * (1 - _ramp(lum, *DARK)))[:, None]
    co = s.smooth(s.co, coat["smooth"] * h, keep)
    if coat["curl"]:
        me.vertices.foreach_set("co", co.ravel())
        me.update()
        up = _get(me.vertices, "normal", 3)
        crown = _tufts(co, coat["curl"] * h)
        fur = (1 - face) * _ramp(co[:, 2] - zmin, TOES[0] * h, TOES[1] * h)
        co = co + up * (coat["lift"] * h * (crown - 0.5) * fur)[:, None]
        colour = colour * (1 - coat["crease"] * (1 - crown) * fur)[:, None]
    if any(muzzle):
        co = _draw_muzzle(co, nose, MUZZLE * f, *muzzle)
    me.vertices.foreach_set("co", co.astype(np.float32).ravel())
    me.update()
    a = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color_srgb", np.c_[np.clip(colour, 0, 1), np.ones(s.n)].astype(np.float32).ravel())
    return face


def _colour_material(me) -> None:
    for layer in list(me.uv_layers):
        me.uv_layers.remove(layer)
    me.materials.clear()
    mat = bpy.data.materials.new("source")
    mat.use_nodes = True
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mat.node_tree.links.new(attr.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    me.materials.append(mat)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw")
    ap.add_argument("id")
    ap.add_argument("--coat", required=True, choices=sorted(COATS))
    ap.add_argument("--face", default="dog", choices=sorted(FACES))
    ap.add_argument("--picture", type=int, default=0, help="bake an N x N JPEG instead of vertex colours")
    ap.add_argument("--quality", type=int, default=65, help="of that JPEG: fur and feathers hide what 85 keeps, and it is nearly half the bytes")
    ap.add_argument("--levels", default="as is", choices=sorted(PICTURES))
    ap.add_argument("--straight", action="store_true", help="the generator mirrored it, so it stands straight already; ragged feathers would only mislead _straighten()")
    ap.add_argument("--wings", choices=sorted(WINGS), help="with --picture: paint the open wings of this bird into it")
    ap.add_argument("--forward", default="-Y", choices=sorted(FORWARD_TO_ROT))
    ap.add_argument("--head", type=float, default=1.0,
                    help="size of the head against the dog's height, 1 for a poodle; a short-legged dog has a larger one")
    ap.add_argument("--muzzle", type=float, nargs=2, default=[0.0, 0.0], metavar=("LONGER", "SLIMMER"),
                    help="draw the muzzle out by a share of its length and slim it by a share of its girth")
    ap.add_argument("--tris", type=int, default=11000)
    ap.add_argument("--generator", required=True)
    ap.add_argument("--licence", required=True)
    ap.add_argument("--note", default="")
    a = ap.parse_args()

    raw = Path(a.raw)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(raw))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert len(meshes) == 1, "expected one mesh"
    obj = meshes[0]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    obj.matrix_world = Matrix.Rotation(FORWARD_TO_ROT[a.forward], 4, "Z") @ obj.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    raw_tris = len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()
    bsdf = next(n for n in obj.material_slots[0].material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    img = bsdf.inputs["Base Color"].links[0].from_node.image

    if a.picture:  # loose whiskers and tufts would have a place in the picture, and the builder drops them
        clean(obj)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.quads_convert_to_tris()
        bpy.ops.object.mode_set(mode="OBJECT")
    turned = 0.0 if a.straight else _straighten(obj.data)
    face = groom(obj.data, img, COATS[a.coat], FACES[a.face], a.head, a.muzzle)
    kind = FACES[a.face]
    if "low" in kind:
        co = _get(obj.data.vertices, "co", 3)
        z, y = co[:, 2] - co[:, 2].min(), co[:, 1]
        face = np.maximum(face, ((z < kind["low"] * z.max()) | (y > y.max() - kind["rear"] * z.max())).astype(np.float32))
    high = None
    if a.picture:
        high = obj.copy()
        high.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(high)
        high.select_set(False)  # or the edit mode below reduces it too
    if "remesh" in COATS[a.coat]:
        face = _one_skin(obj, face, COATS[a.coat])
    _reduce(obj, face, a.tris, kind.get("share", FACE_TRIS))
    _iron(obj.data, COATS[a.coat]["iron"], FACES[a.face]["whiskers"] * max(v.co.z for v in obj.data.vertices))
    if a.picture:
        low = [v.co for v in obj.data.vertices]
        top, tall, front = max(c.z for c in low), max(c.z for c in low) - min(c.z for c in low), min(c.y for c in low)
        on_head = lambda co: co.z > top - 0.36 * tall and co.y < front + 0.35 * tall
        wings = WINGS.get(a.wings)

        def finish(_low, image):
            if PICTURES[a.levels]:
                _dye_ready(image, PICTURES[a.levels])
            if wings:
                _paint_wings(image, wings)

        bake_texture(high, obj, img, a.picture, [(on_head, Vector((0, front, top)), FACES[a.face]["texels"])],
                     finish, a.quality, reach=(0.03, 0.07), strip=wings["strip"] if wings else 0.0)
        bpy.data.objects.remove(high)
    me = obj.data
    if me.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth()
    if not a.picture:
        _colour_material(me)
    obj.name = me.name = a.id

    out_dir = HERE / "sources" / a.id
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / "source.glb"
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True,
                              export_texcoords=bool(a.picture), export_normals=True, export_vertex_color="NONE" if a.picture else "MATERIAL",
                              export_materials="EXPORT", export_animations=False, export_extras=False)
    data = out.read_bytes()
    meta = {
        "id": a.id, "generator": a.generator, "licence": a.licence,
        "raw": {"file": raw.name, "bytes": raw.stat().st_size,
                "sha256": hashlib.sha256(raw.read_bytes()).hexdigest(), "triangles": raw_tris, "texture": list(img.size)},
        "prep": {"tool": "fur_prep.py", "coat": a.coat, **COATS[a.coat], **({"face": a.face} if a.face != "dog" else {}), **({"picture": a.picture, "quality": a.quality, "levels": a.levels} if a.picture else {}), **({"wings": a.wings, **WINGS[a.wings]} if a.wings else {}), "head": a.head, "muzzle": a.muzzle, "forward": a.forward,
                 "straightenedDegrees": round(turned, 2),
                 "triangles": len(me.polygons), "blender": bpy.app.version_string},
        "source": {"file": "source.glb", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()},
        "note": a.note,
    }
    (out_dir / "source.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
