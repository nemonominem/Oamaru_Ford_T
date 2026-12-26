"""The skirt of a generated woman as it lies when she sits (U-076): one cloth over both legs, modelled, not bent out of the standing one.

The skirt runs in rows from the waist over the lap and the knees down to its own hem, close together where the hip and the knee bend. Each
row is a rounded box round both legs whose measures are the table SHAPE; it starts from her own waist, sinks a little between the thighs and falls
into folds towards the hem, where the cloth turns under. Two stockinged shins fill the boots she already has, sitting
or on her feet. organic_swap.py puts it in the mesh beside the standing skirt.

Its cloth is her own: a picture gets a strip added on top into which the standing skirt is copied, seen from all round (so a
print runs on over the lap); a figure coloured by vertex takes the colour at the same place.
"""

from __future__ import annotations

import math
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

from . import rig
from .organic_arms import _smooth
from .organic_lap import beside_the_door
from .organic_swap import SeatedPart, arm_vertices, leg_shares, set_weights

# All in shares of the figure's height unless it says otherwise.
WAIST = 0.012  # the cut, above the hip joint
AROUND = 36
OVER = 0.0012  # how far outside the cloth that stays on her the new one lies
# How far down the leg (0 waist, 1 hip bend done, 2 knee, 3 hem) -> half width, front, back (from the line through the joints).
SHAPE = (
    (0.0, None),  # her own outline
    (1.0, (0.121, 0.050, 0.074)),
    (2.0, (0.116, 0.043, 0.078)),
    (2.4, (0.121, 0.047, 0.076)),
    (3.0, (0.136, 0.066, 0.082)),
)
ROWS = (0.0, 0.08, 0.25, 0.42, 0.6, 0.8, 1.0, 1.25, 1.5, 1.68, 1.8, 1.9, 1.97, 2.04, 2.12, 2.22, 2.4, 2.6, 2.8, 3.0)
HIP_BEND = 0.10  # length of the bend below the waist
FALL = 1.95  # how much further than its depth the cloth hangs in the hollow of the knee; 1.41 would do for a right angle
SQUARE = 2.9  # 2 is an ellipse, more is boxier
BETWEEN = 0.04  # how far the cloth sinks between the thighs, share of the front
FOLDS = ((0.0, 0.0), (1.0, 0.0012), (2.0, 0.0022), (3.0, 0.0115))  # depth
TURNED = ((0.0, -0.005), (0.035, -0.012))  # the hem inside: up, and in
STOCKING = 0.10  # length above the boots' cut
UNDER = 0.002  # metres of the standing cloth that stay under the upper edge of the seated one
ORNAMENT = 0.006  # what stands out this much further than the other side is not copied as cloth
FLATTER = 0.5  # seated, an ornament stands out this much of what it did, because the lap comes up against it,
PUSHED_UP = 0.02  # and sits this much higher on the belt
SAME_CLOTH = 0.3  # how far a colour may lie from that of the ornament's outermost point and still be the ornament
HIP_TURN, KNEE_TURN = math.radians(95), math.radians(85)  # the pose sitLap, near enough to measure the cloth in
SHAFT = 0.02  # over which height a boot passes from foot to shin
SEAM = 0.16  # over this width the seated skirt passes from one leg to the other
WALKS = {"seam": 0.18, "knee_bend": 0.22, "follow": 0.6}  # on her feet the cloth hangs past the bend of a knee and swings only part of the way with the shin
CLEAR = 0.006  # how far the standing skirt's underside ends above the boots it was one piece with
STRIP = 512  # rows added to the picture


def _between(table, s: float):
    for (a, x), (b, y) in zip(table, table[1:]):
        if s <= b:
            t = (s - a) / (b - a)
            return x + (y - x) * t if not isinstance(x, tuple) else tuple(p + (q - p) * t for p, q in zip(x, y))
    return table[-1][1]


def _even(angles: np.ndarray, r: np.ndarray, count: int, shift: float = 0.0) -> np.ndarray:
    """The angles that part a closed outline r(angle) into `count` pieces of one length, from the front round."""
    x, z = np.sin(angles) * r, np.cos(angles) * r
    along = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(x, append=x[0]), np.diff(z, append=z[0])))])
    return np.interp((np.arange(count) + shift) / count * along[-1], along, np.append(angles, 2 * math.pi))


class Skirt:
    def __init__(self, obj, J, h: float, arms: set[int], cover: float):
        self.h, self.cover = h, cover * h
        self.hip, self.knee, self.ankle = (Vector((0, *J[f"{j}_L"][1:])) for j in ("hip", "knee", "ankle"))
        self.top = self.hip.y + WAIST * h
        me = obj.data
        places = [rig.b2g(v.co) for v in me.vertices]
        wide = [p.y for i, p in enumerate(places) if i not in arms and abs(p.x) > 0.105 * h and p.y < 0.2 * h]
        self.hem = min(wide)
        me.calc_loop_triangles()
        self.tris = [t for t in me.loop_triangles if all(i not in arms for i in t.vertices)
                     and self.hem - 0.002 <= sum(places[i].y for i in t.vertices) / 3 < self.top + 0.12 * h]
        self.places = places
        self.tree = BVHTree.FromPolygons(places, [tuple(t.vertices) for t in self.tris])

    def level(self, s: float) -> float:
        ends = (self.top, self.top - HIP_BEND * self.h, self.knee.y, self.hem)
        i = min(2, max(0, int(s)))
        return ends[i] + (ends[i + 1] - ends[i]) * (s - i)

    def middle(self, y: float) -> Vector:
        a, b = (self.hip, self.knee) if y > self.knee.y else (self.knee, self.ankle)
        return a.lerp(b, (y - a.y) / (b.y - a.y))

    def standing(self, y: float, angle: float):
        """The outermost point of the standing skirt at a height and angle, with its face."""
        c, way = self.middle(y), Vector((math.sin(angle), 0, math.cos(angle)))
        place, _, face, _ = self.tree.ray_cast(c + way * 0.5, -way, 0.5)
        return place, face

    def away(self, y: float, angle: float) -> float:
        c, (place, _) = self.middle(y), self.standing(y, angle)
        return math.hypot(place.x - c.x, place.z - c.z) if place is not None else float("nan")

    def ornament(self, y: float, angle: float, away: float) -> bool:
        """What stands out in front on one side only is no cloth but something at the belt (Amanda's flower)."""
        return abs((angle + math.pi) % (2 * math.pi) - math.pi) < 1.1 and away > self.away(y, -angle) + ORNAMENT * self.h

    def seated_ornament(self, p: Vector) -> Vector | None:
        """Where a point of an ornament goes when she sits; None if it is none."""
        c = self.middle(p.y)
        angle, away = math.atan2(p.x - c.x, p.z - c.z), math.hypot(p.x - c.x, p.z - c.z)
        belt = self.away(p.y, -angle)
        out = away - belt
        if not (self.top - 1e-4 < p.y and abs(angle) < 1.1 and out > ORNAMENT * self.h / 3):
            return None
        most = _smooth(out / (ORNAMENT * self.h))
        r = belt + out * (1 + (FLATTER - 1) * most)
        return Vector((c.x + math.sin(angle) * r, p.y + PUSHED_UP * self.h * most, c.z + math.cos(angle) * r))

    def hidden(self, corners: list[Vector]) -> bool:
        """Is this face of the standing skirt under the seated one, between the cut and the belt?"""
        p = sum(corners, Vector()) / 3
        c = self.middle(p.y)
        return (all(self.top - 1e-4 < q.y < self.top + self.cover - UNDER + 1e-4 for q in corners)
                and not self.ornament(p.y, math.atan2(p.x - c.x, p.z - c.z), math.hypot(p.x - c.x, p.z - c.z)))

    def over(self, y: float, angles: np.ndarray) -> np.ndarray:
        """The smooth outline that goes over the pleats of the standing skirt at a height, and under an ornament."""
        def widest(a):
            found = [self.away(y, a + e) for e in (-0.12, -0.06, 0, 0.06, 0.12)]
            return max((r for r in found if r == r), default=float("nan"))
        away = np.array([np.nanmin([widest(a), widest(-a)]) for a in angles])
        around = np.stack([np.roll(away, k) for k in range(-4, 5)]).mean(axis=0)
        return around + OVER * self.h

    def grid(self) -> list[list[Vector]]:
        fine = np.linspace(0, 2 * math.pi, 180, endpoint=False)
        above = [-self.cover / (HIP_BEND * self.h) * f for f in (1.0, 0.5)] if self.cover else []
        own = {s: self.over(self.level(s), fine) for s in (*above, 0.0)}
        rows = []

        def row(s: float, up: float = 0.0, more: float = 0.0):
            c = self.middle(self.level(s))
            half, front, back = (v * self.h for v in _between(SHAPE[1:], max(1.0, s)))
            x, z = np.sin(fine), np.cos(fine)
            r = (abs(x / half) ** SQUARE + abs(z / np.where(z > 0, front, back)) ** SQUARE) ** (-1 / SQUARE)
            r *= 1 - BETWEEN * np.exp(-((r * x / (0.045 * self.h)) ** 2)) * (z > 0) * _smooth(3.2 - s)
            r = own[s] if s <= 0 else own[0] + (r - own[0]) * _smooth(s)
            out = []
            for k, a in enumerate(_even(fine, r, AROUND)):
                f = 2 * math.pi * k / AROUND
                fold = math.sin(8 * f + 0.6) + 0.6 * math.sin(13 * f + 2.0 + 0.5 * s) + 0.35 * math.sin(5 * f + s)
                q = float(np.interp(a, fine, r, period=2 * math.pi)) + (fold * _between(FOLDS, max(0.0, s)) + more) * self.h
                p = Vector((c.x + math.sin(a) * q, c.y + up * self.h, c.z + math.cos(a) * q))
                # Bent, the cloth does not follow the hollow of the knee but falls across it: there every row behind the leg runs to
                # one point, as far down and back as the cloth hangs, which turns half as far as the shin.
                away = c.y - self.knee.y
                if abs(away) < back and up == 0:
                    turn = _smooth((front - (p.z - c.z)) / (front + back))
                    p.y = self.knee.y + away * (1 - turn)
                    if p.z < c.z:
                        p.z = c.z + (p.z - c.z) * (1 + (FALL - 1) * turn)
                out.append(p)
            rows.append(out)

        for s in (*above, *ROWS):
            row(s)
        for up, more in TURNED:
            row(3.0, up, more)
        return rows


def _along_the_cloth(skirt: Skirt, grid, shares) -> list[list[float]]:
    """How far down the cloth each place of the grid lies, 0 to 1, measured along it as she sits: behind, the cloth is long over the
    seat and short in the hollow of the knee, in front the other way round, and a print must not stretch with that."""
    def turned(p, about, angle):  # in the plane of the leg; forward is +z
        y, z, c, s = p.y - about.y, p.z - about.z, math.cos(angle), math.sin(angle)
        return Vector((p.x, about.y + y * c + z * s, about.z + z * c - y * s))

    def sits(p):
        at = {"hips": p, "seat": turned(p, skirt.hip, HIP_TURN / 2), "thigh": turned(p, skirt.hip, HIP_TURN),
              "knee": turned(turned(p, skirt.knee, -KNEE_TURN / 2), skirt.hip, HIP_TURN),
              "shin": turned(turned(p, skirt.knee, -KNEE_TURN), skirt.hip, HIP_TURN)}
        return sum((at[bone.split("_")[0]] * w for bone, w in shares(p).items()), Vector())

    posed = [[sits(p) for p in row] for row in grid]
    along = [[0.0] * len(grid[0])]
    for a, b in zip(posed, posed[1:]):
        along.append([d + (q - p).length for d, p, q in zip(along[-1], a, b)])
    return [[d / whole for d, whole in zip(row, along[-1])] for row in along]


def _tint(colours, corner: int) -> tuple:
    """A corner's colour as bmesh stores it."""
    c = colours.data[corner]
    return tuple(c.color_srgb if colours.data_type == "BYTE_COLOR" else c.color)


def _stockings(skirt: Skirt, obj, arms: set[int]):
    """Per foot: a tube out of the boot, begun well inside it because the ankle bends, and a face of the boot whose cloth it wears."""
    h = skirt.h
    for side in (1, -1):
        ring = [(i, p) for i, p in enumerate(skirt.places) if i not in arms and 0 < p.x * side < 0.1 * h and skirt.hem - 0.035 * h < p.y < skirt.hem - 0.008 * h]
        lo = [min(p[k] for _, p in ring) for k in (0, 2)]
        hi = [max(p[k] for _, p in ring) for k in (0, 2)]
        cx, cz, rx, rz = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2
        rx, rz = min(rx, 0.032 * h), min(rz, 0.034 * h)
        grid = [[Vector((cx + math.sin(a) * rx * f, y, cz + math.cos(a) * rz * f)) for a in (2 * math.pi * k / 8 for k in range(8))]
                for y, f in ((skirt.hem + STOCKING * h, 1.0), (skirt.hem - 0.008 * h, 0.95), (skirt.hem - 0.03 * h, 0.8))]
        yield grid, ring[len(ring) // 2][0]


def _picture(obj):
    return next((n.image for slot in obj.material_slots if slot.material and slot.material.use_nodes for n in slot.material.node_tree.nodes
                 if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB"), None)


def _sample(picture: np.ndarray, x: float, y: float) -> np.ndarray:
    """The picture between its points; the first index is the row."""
    high, w = picture.shape[:2]
    i, j = math.floor(y), math.floor(x)
    rows, cols = (min(high - 1, max(0, k)) for k in (i, i + 1)), [min(w - 1, max(0, k)) for k in (j, j + 1)]
    a, b = (picture[k, cols[0]] * (1 - x + j) + picture[k, cols[1]] * (x - j) for k in rows)
    return a * (1 - y + i) + b * (y - i)


def _copy_cloth(obj, skirt: Skirt):
    """Adds the strip to the figure's picture. Gives back uv(across, down) for the seated skirt."""
    image, uvs = _picture(obj), obj.data.uv_layers.active.data
    w, high = image.size
    old = np.empty(w * high * 4, dtype=np.float32)
    image.pixels.foreach_get(old)
    old = old.reshape(high, w, 4)
    strip = np.zeros((STRIP, w, 4), dtype=np.float32)
    y0, y1 = skirt.top + skirt.cover - 0.004, skirt.hem + 0.006
    seen = np.zeros((STRIP, w), dtype=bool)
    fine = np.linspace(0, 2 * math.pi, 180, endpoint=False)
    for j in range(STRIP):
        y = y0 + (y1 - y0) * j / (STRIP - 1)
        c = skirt.middle(y)
        found = [skirt.standing(y, a)[0] for a in fine]
        r = np.array([math.hypot(p.x - c.x, p.z - c.z) if p else np.nan for p in found])
        r = np.where(np.isnan(r), np.nanmedian(r), r)
        for i, a in enumerate(_even(fine, r, w, 0.5)):
            if y > skirt.top - 0.01 * skirt.h and skirt.ornament(y, a, skirt.away(y, a)):
                a = -a
            place, face = skirt.standing(y, a)
            if place is None:
                continue
            t = skirt.tris[face]
            at = barycentric_transform(place, *(skirt.places[v] for v in t.vertices), *(uvs[l].uv.to_3d() for l in t.loops))
            strip[j, i] = _sample(old, at.x * w - 0.5, at.y * high - 0.5)
            seen[j, i] = True
    for j in range(STRIP):  # a gap takes its neighbour's cloth
        if not seen[j].all() and seen[j].any():
            have = np.flatnonzero(seen[j])
            strip[j] = strip[j][have[np.abs(have[None, :] - np.arange(w)[:, None]).argmin(axis=1)]]
    new = bpy.data.images.new("cloth", w, high + STRIP)
    new.pixels.foreach_set(np.concatenate([old, strip]).ravel())
    path = Path(tempfile.mkdtemp()) / "picture.jpg"
    new.file_format = "JPEG"
    new.save(filepath=str(path), quality=85)
    bpy.data.images.remove(new)
    joined = bpy.data.images.load(str(path))
    joined.pack()
    for slot in obj.material_slots:
        name = slot.material.name  # a material of its own, so that whoever keeps the source keeps its picture too
        slot.material = slot.material.copy()
        bpy.data.materials[name].name, slot.material.name = f"{name}-source", name
        for n in slot.material.node_tree.nodes:
            if n.type == "TEX_IMAGE" and n.image == image:
                n.image = joined
    share = high / (high + STRIP)
    for corner in uvs:
        corner.uv.y *= share
    inset = 3 / STRIP
    return lambda across, down: (across, share + (1 - share) * (inset + (1 - 2 * inset) * min(1.0, max(0.0, down))))


def _press_ornament(obj, skirt: Skirt, stays: list[int]) -> None:
    """In the seated shape: moves an ornament out of the lap's way, all of it that has the colour of its outermost point."""
    moved = {i: q for i in stays if (q := skirt.seated_ornament(rig.b2g(obj.data.vertices[i].co)))}
    if not moved:
        return
    image, uvs = _picture(obj), obj.data.uv_layers.active.data
    w, high = image.size
    pixels = np.empty(w * high * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(high, w, 4)
    tint = {}
    for loop in obj.data.loops:
        if loop.vertex_index in moved:
            at = uvs[loop.index].uv
            tint[loop.vertex_index] = _sample(pixels, at.x * w - 0.5, at.y * high - 0.5)[:3]
    below = [i for i in tint if rig.b2g(obj.data.vertices[i].co).y < skirt.top + 2 * skirt.cover]
    middle = max(below, key=lambda i: (rig.b2g(obj.data.vertices[i].co) - moved[i]).length)
    seated = obj.data.shape_keys.key_blocks["seated"]
    for i, colour in tint.items():
        if np.linalg.norm(colour - tint[middle]) < SAME_CLOTH:
            seated.data[i].co = rig.g2b(moved[i])


def dress(obj, J, h: float, cover: float = 0.0, swing: float = WALKS["follow"], room: float | None = None) -> None:
    """The seated skirt, once, in the rest pose, after the weights. `cover`: how far above the cut it begins, share of the height: the
    lower edge of her belt, so that the seam lies there. `swing`: how much of the shin's turn the hem takes when she walks.
    `room`: from her middle to the car's side, metres (organic_lap.beside_the_door())."""
    arms = arm_vertices(obj)
    skirt = Skirt(obj, J, h, arms, cover)
    textured = _picture(obj) is not None
    colours = obj.data.color_attributes.get("Color")
    stockings = list(_stockings(skirt, obj, arms))
    corner_of = {}
    for loop in obj.data.loops:
        corner_of.setdefault(loop.vertex_index, loop.index)
    uv = _copy_cloth(obj, skirt) if textured else None
    boots = [(tuple(obj.data.uv_layers.active.data[corner_of[v]].uv) if textured else None,
              _tint(colours, corner_of[v]) if colours else None) for _, v in stockings]
    corner_colours = [_tint(colours, l) for t in skirt.tris for l in t.loops] if colours else []

    def colour(p: Vector):
        c = skirt.middle(p.y)
        y = min(skirt.top - 0.004, max(skirt.hem + 0.006, p.y))
        place, face = skirt.standing(y, math.atan2(p.x - c.x, p.z - c.z))
        return corner_colours[3 * (face or 0)]

    # Bone heat lets the thighs pull at hips and waist; above the skirt they stay with the trunk.
    legs = {g.index for g in obj.vertex_groups if g.name.startswith(("thigh", "shin"))}
    hips = obj.vertex_groups["hips"]
    for v in obj.data.vertices:
        pulled = [(g.group, g.weight) for g in v.groups if g.group in legs]
        if pulled and v.index not in arms and skirt.places[v.index].y > skirt.top - 0.03 * h:
            for g, _ in pulled:
                obj.vertex_groups[g].remove([v.index])
            hips.add([v.index], sum(w for _, w in pulled), "ADD")

    part = SeatedPart(obj, arms, skirt.top, skirt.hem - 0.004, lambda f: skirt.hidden([rig.b2g(v.co) for v in f.verts]),
                      (skirt.top + skirt.cover - UNDER,) if skirt.cover else ())
    shares = leg_shares(J, h, skirt.top, HIP_BEND * h, SEAM)
    hangs = leg_shares(J, h, skirt.top, HIP_BEND * h, **{**WALKS, "follow": swing})
    grid = skirt.grid()
    beside_the_door(grid, room)
    part.sheet(grid, uv, True, False, (), colour if colours else None, _along_the_cloth(skirt, grid, shares))
    for (grid, _), (at, tint) in zip(stockings, boots):
        part.sheet(grid, lambda a, d, at=at: at, True, False, ("L" if grid[0][0].x > 0 else "R",), (lambda p, tint=tint: tint) if tint else None, both=True)
    shin = lambda p, side=None: {f"shin_{side}": 1.0} if side else shares(p)
    print("skirt:", part.finish(shin, Vector((0, J["hip_L"][1], 0))), f"hem {skirt.hem:.3f}")

    if cover and textured:
        _press_ornament(obj, skirt, [v.index for v in obj.data.vertices[:part.old] if v.index not in part.gone and v.index not in arms])

    # What stands: the skirt is one cloth over both legs, as the seated one is, so a stride opens it instead of tearing it down the
    # middle. The boots are cut loose from it and go with the shin, whatever the foot does on a pedal (bone heat had given their shafts to
    # the foot). The edge above the cut hangs level, from the hips.
    ankle = J["ankle_L"][1]
    for v in obj.data.vertices[:part.old]:
        p = rig.b2g(v.co)
        if v.index in arms:
            continue
        if v.index in part.gone:
            if abs(p.y - part.bottom) < 1e-5:  # the ends left of the cut hang clear of the boots
                v.co.z += CLEAR * h
                obj.data.shape_keys.key_blocks["Basis"].data[v.index].co = v.co
            set_weights(obj, v.index, hangs(p))
        elif abs(p.y - skirt.top) < 1e-5:
            set_weights(obj, v.index, {"hips": 1.0})
        elif ankle - SHAFT * h / 2 < p.y < skirt.hem:
            up, side = _smooth((p.y - ankle) / (SHAFT * h) + 0.5), "L" if p.x > 0 else "R"
            set_weights(obj, v.index, {f"shin_{side}": up, f"foot_{side}": 1 - up})
