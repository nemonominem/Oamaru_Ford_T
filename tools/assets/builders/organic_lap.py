"""The lower body of a generated figure in a long coat as it is when he sits (U-074): modelled, not bent out of the standing one.

The generator makes a man who stands. Its coat skirt has a few hundred triangles that run anywhere, so bent at the hip and
the knee it folds into boards and shards whatever the weights are. Here the part between waist and shin is a second set of faces with rows and
columns that follow the leg:

  legs      two tubes along thigh and shin, in his own measured shape evened out, with rows close together at the knee
  panels    the coat over each thigh: from an edge between the thighs, over the top, down the outside to the seat. The cloth has a
            rounded edge and hem that turn under to the trousers, so there is no open edge anywhere, and shallow folds.
  tail      the coat from the waist down to the seat, round his back

Everything is built in the rest pose (standing; a thigh's front is up when he sits) and hangs on the same bones as the rest of him. One
mesh carries both men: the shape key "seated" draws the standing skirt and thighs together into one point, and the basis does that with
these. The game keeps the faces that have an area in the shape it wants (src/sim/seatedShape.ts).
"""

from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import rig
from .organic_arms import _smooth

WAIST = 0.02  # the cut, above the hip joint, metres
SHIN = 0.19  # the other cut, below the knee joint
LEG_AROUND = 12
LEG_ROWS = (0.035, -0.04, -0.075, -0.11, -0.15, -0.22)  # from the hip joint; then round the knee joint:
KNEE_ROWS = (0.10, 0.065, 0.035, 0.01, -0.015, -0.04, -0.07, -0.11, -0.155, -0.2)
HOLLOW = 0.55  # what is left of the depth behind the knee, where the cloth folds flat
SLIM = 0.36  # and what its width gives there
HEM = 0.085  # the coat's hem, above the knee joint
PANEL_ROWS = (0, 0.08, 0.15, 0.22, 0.29, 0.36, 0.45, 0.6, 0.8, 1)  # from the waist to the hem, close together where the hip bends
EDGE = (-78, -58)  # where the front edge lies on the thigh, degrees from its top towards the other thigh: at the waist, at the hem
OVER = (0, 0.2, 0.4, 0.6, 0.8, 1.0)  # from the edge to the side of the thigh
DROP = (-0.03, -0.065, -0.10)  # then straight down to the seat, metres from the thigh's middle
CLOTH = 0.007  # thickness
EASE = 0.004  # coat to trousers
FOLDS = 0.0045  # depth


def _tree(obj, wanted) -> BVHTree:
    places = [rig.b2g(v.co) for v in obj.data.vertices]
    return BVHTree.FromPolygons(places, [tuple(f.vertices) for f in obj.data.polygons if all(v in wanted for v in f.vertices)])


class Leg:
    """His own leg as radii round a line through hip, knee and ankle, evened out."""

    AROUND = 32

    def __init__(self, tree: BVHTree, places: list[Vector], J, side: str):
        self.hip, self.knee, self.ankle = (Vector(J[f"{j}_{side}"]) for j in ("hip", "knee", "ankle"))
        self.out = 1 if side == "L" else -1
        self.shift = None
        self.ys = np.linspace(self.hip.y + 0.05, self.knee.y - SHIN - 0.03, 40)
        # The shin he has does not lie on the line between the joints, so below the knee the middle moves onto it.
        own = [p for p in places if p.x * self.out > 0]
        shift = []
        for y in self.ys:
            ring = [p for p in own if abs(p.y - y) < 0.025]
            line = self.middle(y)
            if y > self.knee.y or not ring:
                shift.append((0.0, 0.0))
            else:
                shift.append(tuple((min(p[k] for p in ring) + max(p[k] for p in ring)) / 2 - line[k] for k in (0, 2)))
        even = np.hanning(9)[1:-1] / np.hanning(9).sum()
        self.shift = np.stack([np.convolve(np.pad(c, 3, mode="edge"), even, mode="valid") for c in np.array(shift).T], axis=1)
        rows = []
        for y in self.ys:
            c = self.middle(y)
            row = []
            for k in range(self.AROUND):
                a = 2 * math.pi * k / self.AROUND
                way = Vector((math.sin(a) * self.out, 0, math.cos(a)))
                inwards = -way.x * self.out
                start = min(0.14, abs(c.x) / inwards) if inwards > 0 else 0.14  # not through the other leg
                hit = tree.ray_cast(c + way * start, -way, start)
                row.append(start - hit[3] if hit[0] is not None else float("nan"))
            rows.append(row)
        r = np.array(rows)
        usual = np.nanmedian(r)  # where the leg has no surface of its own under the coat
        r = np.where(np.isnan(r), usual, np.minimum(r, 1.35 * usual))
        self.creased = r
        # The shape of a leg in cloth, without its creases: three waves round, and a run of heights along.
        f = np.fft.rfft(r, axis=1)
        f[:, 4:] = 0
        r = np.fft.irfft(f, n=self.AROUND, axis=1)
        pad = np.pad(r, ((4, 4), (0, 0)), mode="edge")
        w = np.hanning(11)[1:-1]
        self.r = np.stack([np.convolve(pad[:, k], w / w.sum(), mode="valid") for k in range(self.AROUND)], axis=1)

    def middle(self, y: float) -> Vector:
        a, b = (self.hip, self.knee) if y > self.knee.y else (self.knee, self.ankle)
        p = a.lerp(b, (y - a.y) / (b.y - a.y))
        if self.shift is not None:
            p += Vector((float(np.interp(-y, -self.ys, self.shift[:, 0])), 0, float(np.interp(-y, -self.ys, self.shift[:, 1]))))
        return p

    def radius(self, y: float, angle: float) -> float:
        """angle: 0 in front, positive outwards."""
        i = float(np.interp(-y, -self.ys, np.arange(len(self.ys))))
        k = (angle / (2 * math.pi) * self.AROUND) % self.AROUND
        i0, k0 = min(int(i), len(self.ys) - 2), int(k)
        own = _smooth((self.knee.y - SHIN + 0.05 - y) / 0.045)  # its true shape again where it meets the shin he already has
        shape = [self.r[i0 + d] * (1 - own) + self.creased[i0 + d] * own for d in (0, 1)]
        rows = [r[k0] * (1 - k + k0) + r[(k0 + 1) % self.AROUND] * (k - k0) for r in shape]
        return float(rows[0] + (rows[1] - rows[0]) * (i - i0))

    def at(self, y: float, angle: float, more: float = 0.0) -> Vector:
        r = self.radius(y, angle) + more
        return self.middle(y) + Vector((math.sin(angle) * self.out * r, 0, math.cos(angle) * r))


def _legs(leg: Leg) -> list[list[Vector]]:
    rows = [leg.hip.y + d for d in LEG_ROWS] + [leg.knee.y + d for d in KNEE_ROWS]
    grid = []
    for y in rows:
        row = []
        for k in range(LEG_AROUND):
            p = leg.at(y, 2 * math.pi * k / LEG_AROUND, 0.001)
            near = _smooth(1 - abs(y - leg.knee.y) / 0.10)
            c = leg.middle(y)
            if p.z < c.z:
                p.z = c.z + (p.z - c.z) * (1 - (1 - HOLLOW) * near)
            # Bent, the back of thigh and calf lies beside the coat's hem and must stay behind the cloth.
            behind = _smooth(1.0 - (p.z - c.z) / 0.05) * _smooth(1.5 - 1.5 * abs(y - leg.knee.y) / 0.17)
            p.x = c.x + (p.x - c.x) * (1 - SLIM * behind)
            p.x = leg.out * max(leg.out * p.x, 0.002)  # the thighs touch, they do not cross
            row.append(p)
        grid.append(row)
    return grid


def _panel(leg: Leg) -> list[list[Vector]]:
    top, hem = leg.hip.y + WAIST + 0.02, leg.knee.y + HEM
    grid = []
    for i in range(len(PANEL_ROWS) + 2):
        last = i - len(PANEL_ROWS) + 1  # 1: the hem turned under, 2: up against the trousers
        t = PANEL_ROWS[min(i, len(PANEL_ROWS) - 1)]
        edge = math.radians(EDGE[0] + (EDGE[1] - EDGE[0]) * t + 4 * math.sin(7 * t + leg.out))
        y = top + (hem - top) * t
        row = []

        def lay(angle: float, u: float, more: float) -> Vector:
            yy = y + 0.003 * math.sin(3 * u + 2 * leg.out) * t + (0.004 if last == 2 else 0)
            fold = math.sin(9 * u - 5 * t + leg.out) + 0.6 * math.sin(17 * u + 7 * t)
            fold *= FOLDS * _smooth(4 * u) * (0.5 + 0.5 * t)
            under = {1: 0.4 * CLOTH, 2: CLOTH + EASE + 0.004 + max(fold, 0)}.get(last, 0.0)
            return leg.at(max(yy, leg.knee.y), angle, more + (fold if last < 2 else 0) - under)

        row.append(lay(edge + 0.05, 0, -0.003))  # the edge turned under
        row.append(lay(edge - 0.02, 0, EASE + 0.3 * CLOTH))
        for u in OVER:
            row.append(lay(edge + 0.04 + (math.pi / 2 - edge - 0.04) * u, u, EASE + CLOTH))
        side, c = row[-1], leg.middle(y)
        # The cloth hangs clear of the thigh's side and, towards the hem, of the calf that comes up beside it when the knee bends.
        near = _smooth(2 * t - 1)
        wide = [leg.out * leg.at(y, math.radians(a)).x for a in range(70, 131, 10)]
        calf = [leg.out * leg.at(leg.knee.y - d, math.radians(a)).x for d in (0.0, 0.05, 0.10, 0.15) for a in range(60, 121, 20)]
        clear = max(leg.out * side.x, max(wide) + EASE + CLOTH, near * (max(calf) * 0.92 + EASE + CLOTH))
        for n, d in enumerate(DROP):
            wave = 0.006 * math.sin(11 * t + 2 * n + leg.out)
            away = 0.004 * (n + 1) + wave - {1: 0.4 * CLOTH, 2: 2 * CLOTH}.get(last, 0.0)
            corner = (0.008, 0.02, 0.045)[n] * t  # the hem's lower corner is cut round
            row.append(Vector((leg.out * (clear * (0.5 + 0.5 * min(n, 1)) + leg.out * side.x * (0.5 - 0.5 * min(n, 1)) + away), side.y + corner, c.z + d)))
        grid.append(row)
    return grid


def _tail(obj, tree: BVHTree, J) -> list[list[Vector]]:
    """Round his back from side to side, from under the coat at the waist down to the seat."""
    y = J["hip_L"][1] + WAIST
    grid = []
    for drop, more in ((-0.03, -0.002), (0.0, 0.004), (0.06, 0.0), (0.12, -0.004)):
        row = []
        for k in range(15):
            a = math.radians(70 + 220 * k / 14)
            way = Vector((math.sin(a), 0, math.cos(a)))
            hit = tree.ray_cast(Vector((0, y, 0)) + way * 0.4, -way, 0.4)
            r = 0.4 - hit[3] if hit[0] is not None else 0.15
            row.append(Vector((0, y - drop, 0)) + way * (r + more))
        grid.append(row)
    return grid


def _patch(light: np.ndarray, near: float, spread: float) -> tuple[float, float, float]:
    """The largest square of the picture whose brightness stays round `near`: (u, v, size), from 0 to 1."""
    step = 8
    small = light[: light.shape[0] // step * step, : light.shape[1] // step * step]
    blocks = small.reshape(small.shape[0] // step, step, -1, step)
    good = np.abs(blocks - near).max(axis=(1, 3)) < spread
    best, at = np.zeros(good.shape, dtype=int), (0, 0, 0)
    for i in range(good.shape[0]):
        for j in range(good.shape[1]):
            if good[i, j]:
                best[i, j] = 1 + (min(best[i - 1, j], best[i, j - 1], best[i - 1, j - 1]) if i and j else 0)
                if best[i, j] > at[2]:
                    at = (i, j, best[i, j])
    i, j, n = at
    if n < 4:
        raise ValueError("no plain piece of cloth found in the picture")
    return ((j - n + 1.5) * step / light.shape[1], (i - n + 1.5) * step / light.shape[0], (n - 1) * step / light.shape[1])


def add_seated(obj, J, h: float, cloth: dict[int, bool], arms: set[int], light: np.ndarray, weigh) -> None:
    """Adds the faces and the shape key "seated". weigh(p, is_coat, on_hips) gives {bone: share} for a place in the rest pose."""
    trousers = {i for i, coat in cloth.items() if not coat}
    body = {v.index for v in obj.data.vertices if v.index not in arms}
    leg_tree, body_tree = _tree(obj, trousers), _tree(obj, body)
    trouser_places = [rig.b2g(obj.data.vertices[i].co) for i in trousers]
    legs = [Leg(leg_tree, trouser_places, J, side) for side in ("L", "R")]
    tones = {kind: float(np.median(list(_tones(obj, light, cloth, kind)))) for kind in (True, False)}
    coat_patch, leg_patch = _patch(light, tones[True], 0.13), _patch(light, tones[False], 0.07)

    top, bottom = J["hip_L"][1] + WAIST, J["knee_L"][1] - SHIN
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    arm_layer = bm.verts.layers.int.new("arm")
    for i in arms:
        bm.verts[i][arm_layer] = 1
    for y in (top, bottom):
        faces = [f for f in bm.faces if not any(v[arm_layer] for v in f.verts)]
        geom = list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}) + faces
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=rig.g2b(Vector((0, y, 0))), plane_no=rig.g2b(Vector((0, 1, 0))))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    standing = set()
    for f in bm.faces:
        y = rig.b2g(f.calc_center_median()).y
        if bottom < y < top and not any(v[arm_layer] for v in f.verts):
            standing.add(f)
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f in standing for f in e.link_faces}) == 2])
    bm.verts.index_update()
    gone = {v.index for f in standing for v in f.verts}
    uv = bm.loops.layers.uv.active
    old = len(bm.verts)
    material = 0
    made: list[tuple[Vector, bool, bool]] = []

    def sheet(grid, patch, is_coat, on_hips, closed, flip):
        rows, cols = len(grid), len(grid[0])
        verts = []
        for row in grid:
            verts.append([bm.verts.new(rig.g2b(p)) for p in row])
            made.extend((p, is_coat, on_hips) for p in row)
        u0, v0, size = patch
        spans = cols if closed else cols - 1
        ys = [row[0].y for row in grid]
        down = [(max(ys) - y) / (max(ys) - min(ys)) for y in ys]
        for i in range(rows - 1):
            for j in range(spans):
                corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip:
                    corners.reverse()
                for tri in ((0, 1, 2), (0, 2, 3)):
                    f = bm.faces.new([verts[corners[c][0]][corners[c][1] % cols] for c in tri])
                    f.smooth, f.material_index = True, material
                    for loop, c in zip(f.loops, tri):
                        loop[uv].uv = (u0 + size * corners[c][1] / spans, v0 + size * down[corners[c][0]])

    for leg in legs:
        sheet(_legs(leg), leg_patch, False, False, True, leg.out < 0)
        sheet(_panel(leg), coat_patch, True, False, False, leg.out < 0)
    sheet(_tail(obj, body_tree, J), coat_patch, True, True, False, False)
    bm.normal_update()
    count = len(standing), len(bm.faces)
    bm.verts.layers.int.remove(arm_layer)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    for n, (p, is_coat, on_hips) in enumerate(made):
        for name, w in weigh(p, is_coat, on_hips).items():
            if w > 1e-4:
                (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([old + n], w, "REPLACE")
    point = rig.g2b(Vector((0, J["hip_L"][1], 0)))
    obj.shape_key_add(name="Basis")
    seated = obj.shape_key_add(name="seated")
    basis = obj.data.shape_keys.key_blocks["Basis"]
    for i in gone:
        seated.data[i].co = point
    for n in range(len(made)):
        basis.data[old + n].co = point
        obj.data.vertices[old + n].co = point
    print(f"lap: {count[0]} standing faces give way to {count[1]} in all, {len(made)} new vertices; coat patch {coat_patch[2]:.3f}, trousers {leg_patch[2]:.3f}")


def _tones(obj, light, cloth, kind):
    high, w = light.shape
    uv = obj.data.uv_layers.active.data
    for f in obj.data.polygons:
        if all(cloth.get(v) == kind for v in f.vertices):
            at = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / len(f.loop_indices)
            yield light[int(at.y * high) % high, int(at.x * w) % w]
