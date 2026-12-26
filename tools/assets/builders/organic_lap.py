"""The lower body of a generated figure in a long coat as it is when he sits (U-074): modelled, not bent out of the standing one.

The generator makes a man who stands. Its coat skirt has a few hundred triangles that run anywhere, so bent at the hip and
the knee it folds into boards and shards whatever the weights are. Here the part between waist and shin is a second set of faces with rows and
columns that follow the leg:

  legs      two tubes along thigh and shin, in his own measured shape evened out, with rows close together at the knee
  panels    the coat over each thigh: from an edge between the thighs, over the top, down the outside to the seat. The cloth has a
            rounded edge and hem that turn under to the trousers, so there is no open edge anywhere, and shallow folds.
  tail      the coat from the waist down to the seat, round his back

Everything is built in the rest pose (standing; a thigh's front is up when he sits) and hangs on the same bones as the rest of him;
organic_swap.py puts it in the mesh beside the lower body that stands.
"""

from __future__ import annotations

import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import rig
from .organic_arms import _smooth
from .organic_swap import SeatedPart

WAIST = 0.02  # the cut, above the hip joint, metres
SHIN = 0.19  # the other cut, below the knee joint
LEG_AROUND = 12
LEG_ROWS = (0.035, -0.04, -0.075, -0.11, -0.15, -0.22)  # from the hip joint; then round the knee joint:
KNEE_ROWS = (0.10, 0.065, 0.035, 0.01, -0.015, -0.04, -0.07, -0.11, -0.155, -0.2)
HOLLOW = 0.55  # what is left of the depth behind the knee, where the cloth folds flat
SLIM = 0.36  # and what its width gives there
HEM = 0.085  # a long coat's hem, above the knee joint
PANEL_ROWS = (0, 0.08, 0.15, 0.22, 0.29, 0.36, 0.45, 0.6, 0.8, 1)  # from the waist to the hem, close together where the hip bends
EDGE = (-78, -58)  # where the front edge lies on the thigh, degrees from its top towards the other thigh: at the waist, at the hem
OVER = (0, 0.2, 0.4, 0.6, 0.8, 1.0)  # from the edge to the side of the thigh
DROP = (-0.03, -0.065, -0.10)  # then straight down to the seat, metres from the thigh's middle
CLOTH = 0.007  # thickness
EASE = 0.004  # coat to trousers
FOLDS = 0.0045  # depth
GIVES = 0.02  # over which width a leg against the car's side is pressed flat (beside_the_door())


def _tree(obj, wanted) -> BVHTree:
    places = [rig.b2g(v.co) for v in obj.data.vertices]
    return BVHTree.FromPolygons(places, [tuple(f.vertices) for f in obj.data.polygons if all(v in wanted for v in f.vertices)])


class Leg:
    """His own leg as radii round a line through hip, knee and ankle, evened out."""

    AROUND = 32

    def __init__(self, tree: BVHTree, places: list[Vector], J, side: str, upwards: bool = False):
        """`upwards`: where a jacket hides the thigh, it goes on as it is just below the hem; without it, at the leg's usual girth."""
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
        if upwards:
            for i in range(len(r) - 2, -1, -1):
                r[i] = np.where(np.isnan(r[i]), r[i + 1], r[i])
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


def beside_the_door(grid: list[list[Vector]], room: float | None) -> None:
    """The car's side presses a stout leg or a wide skirt flat: past `room` metres from the middle nothing goes, and the last GIVES bend in evenly."""
    if room is None:
        return
    for p in (p for row in grid for p in row):
        over = abs(p.x) - (room - GIVES)
        if over > 0:
            p.x = math.copysign(room - GIVES * math.exp(-over / GIVES), p.x)


SEAT_LEANS = 0.05


def before_the_back(grid: list[list[Vector]], back: float | None, above: float = -math.inf) -> None:
    """What lies on the seat's back lies flat on it: nothing higher than `above` is more than `back` metres behind the middle.
    The seat's back leans further than he does, so towards the cushion there is a little less room."""
    if back is None:
        return
    top = max(p.y for row in grid for p in row)
    for p in (p for row in grid for p in row):
        if p.y > above:
            p.z = max(p.z, -back + SEAT_LEANS * (top - p.y))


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


def _panel(leg: Leg, above_knee: float, suit: bool = False) -> list[list[Vector]]:
    top, hem = leg.hip.y + WAIST + 0.02, leg.knee.y + above_knee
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
        near = _smooth(2 * t - 1) if not suit else 0.0  # a suit's jacket ends far above the calf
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


def add_seated(obj, J, h: float, cloth: dict[int, bool], arms: set[int], light: np.ndarray, weigh, hem: float = HEM, suit: bool = False,
               room: float | None = None, back: float | None = None) -> None:
    """Adds the faces and the shape key "seated". weigh(p, is_coat, on_hips) gives {bone: share} for a place in the rest pose;
    `hem` is the height of the coat's hem above the knee joint; `suit`: jacket and trousers of one cloth;
    `room`: from his middle to the car's side, metres (beside_the_door()); `back`: how far behind his middle the seat's back is."""
    trousers = {i for i, coat in cloth.items() if not coat}
    body = {v.index for v in obj.data.vertices if v.index not in arms}
    leg_tree, body_tree = _tree(obj, trousers), _tree(obj, body)
    trouser_places = [rig.b2g(obj.data.vertices[i].co) for i in trousers]
    legs = [Leg(leg_tree, trouser_places, J, side, upwards=suit) for side in ("L", "R")]
    tones = {kind: float(np.median(list(_tones(obj, light, cloth, kind)))) for kind in (True, False)}
    coat_patch = _patch(light, tones[True], 0.13)
    leg_patch = _patch(light, tones[False], 0.07) if not suit else coat_patch  # a suit is of one cloth

    part = SeatedPart(obj, arms, J["hip_L"][1] + WAIST, J["knee_L"][1] - SHIN)

    def on(patch):
        u, v, size = patch
        return lambda across, down: (u + size * across, v + size * down)

    for leg in legs:
        trouser, coat = _legs(leg), _panel(leg, hem, suit)
        beside_the_door(trouser, room)
        beside_the_door(coat, room)
        before_the_back(trouser, back, leg.hip.y - 0.17)
        before_the_back(coat, back, leg.hip.y - 0.17)
        part.sheet(trouser, on(leg_patch), True, leg.out < 0, (False, False))
        part.sheet(coat, on(coat_patch), False, leg.out < 0, (True, False))
    tail = _tail(obj, body_tree, J)
    beside_the_door(tail, room)
    before_the_back(tail, back)
    part.sheet(tail, on(coat_patch), False, False, (True, True))
    print("lap:", part.finish(weigh, Vector((0, J["hip_L"][1], 0))))


def _tones(obj, light, cloth, kind):
    high, w = light.shape
    uv = obj.data.uv_layers.active.data
    for f in obj.data.polygons:
        if all(cloth.get(v) == kind for v in f.vertices):
            at = sum((uv[i].uv for i in f.loop_indices), Vector((0, 0))) / len(f.loop_indices)
            yield light[int(at.y * high) % high, int(at.x * w) % w]
