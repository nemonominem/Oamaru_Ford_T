"""The piper's long plaid (C-173): a tartan cloth pinned at the left collarbone with a round brooch, over the shoulder and the upper arm like half a cloak and
down behind to the calf, as the Oamaru pipe band wore it in January 1914 (HISTORY.md H-100).

Its folds are not drawn but fall: the cloth is laid gathered over the shoulder of the figure in the pose in which he plays and then let go, a net of threads that keep
their length, under gravity, kept off his body, arm and pipe bag. The result is the same at every build. PLAID holds its measures; then it hangs on three bones.
"""

from __future__ import annotations

import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PLAID = {
    "long": 1.52, "wide": 0.89, "mirrorAt": 10,  # of the kept columns: the picture is narrower than the cloth and is used back again from there
    "gathered": 0.085,  # its width under the brooch
    "overShoulder": 0.20,  # length from the brooch to the top of the shoulder
    "onShoulder": (0.080, 0.195),  # metres to his left: where its two edges cross the shoulder
    "fan": (-145.0, 75.0),  # which way the two edges hang off the shoulder: degrees from straight ahead, by his left (90) to the back (180)
    "folds": 7, "foldDeep": 0.034,
    "thick": 0.010,  # how far it keeps off what is under it
    "brooch": 0.036,
}
ACROSS, ALONG = 25, 41  # threads of the net
KEEP_ACROSS, KEEP_ALONG = 2, 3  # every how many of them the game's cloth keeps
STEPS, INNER, DT = 420, 14, 1 / 90
BONES = (("plaid1", "chest", 1.36), ("plaid2", "plaid1", 1.06), ("plaid3", "plaid2", 0.78))


def bones(shoulder: Vector) -> list[tuple]:
    out = []
    for n, (name, parent, y) in enumerate(BONES):
        low = BONES[n + 1][2] if n + 1 < len(BONES) else 0.45
        out.append((name, parent, (0.20, y, -0.17), (0.20, low, -0.19)))
    return out


def _ground_plan(tree: BVHTree, pin: Vector, P: dict):
    """Where each thread begins: gathered under the brooch, over the shoulder, then outwards all round and down."""
    x0, x1 = P["onShoulder"]
    place = np.zeros((ALONG, ACROSS, 3))
    for j in range(ACROSS):
        s = j / (ACROSS - 1)
        x = x0 + (x1 - x0) * s
        hit = tree.ray_cast(Vector((x, 1.56, -0.015)), Vector((0, -1, 0)))[0]
        top = (hit or Vector((x, 1.45, -0.015))) + Vector((0, 0.014, 0))
        a0, a1 = P["fan"]
        way = math.radians((a0 % 360) + (a1 - a0 % 360) * s)
        out = Vector((math.sin(way), 0, math.cos(way)))
        start = pin + Vector((P["gathered"] * (s - 0.5) * 0.9, -P["gathered"] * (s - 0.5) * 0.45, 0))
        for i in range(ALONG):
            t = i / (ALONG - 1) * P["long"]
            if t < P["overShoulder"]:
                u = t / P["overShoulder"]
                p = start.lerp(top, u) + Vector((0, 0.03 * math.sin(math.pi * u), 0.025 * math.sin(math.pi * u)))
            else:
                r = t - P["overShoulder"]
                p = top + out * min(r, 0.26) * 0.95 + Vector((0, -max(0.0, r - 0.26) - 0.25 * min(r, 0.26), 0))
            fold = math.sin(2 * math.pi * P["folds"] * s) * P["foldDeep"] * min(1.0, 0.25 + t)
            place[i, j] = p + out * fold
    return place


def hang(posed: list[tuple[list[Vector], list[tuple]]], pin: Vector, P: dict = PLAID) -> np.ndarray:
    """ALONG x ACROSS places of the cloth at rest. `posed`: vertices and faces of all that it may lie on."""
    verts, faces = [], []
    for v, f in posed:
        faces += [tuple(i + len(verts) for i in t) for t in f]
        verts += v
    tree = BVHTree.FromPolygons(verts, faces)
    x = _ground_plan(tree, pin, P)
    step = P["long"] / (ALONG - 1), P["wide"] / (ACROSS - 1)
    held = np.zeros((ALONG, ACROSS), bool)
    held[0] = True
    held[round(P["overShoulder"] / step[0])] = True  # the shoulder strap of the doublet is buttoned over it
    free = (~held).astype(float)[..., None]
    first = x.copy()
    # The rest widths: gathered at the brooch, opening to the whole width once over the shoulder.
    t = np.arange(ALONG) * step[0]
    open_ = np.clip((t - 0.02) / (P["overShoulder"] + 0.22), 0, 1)[:, None]
    wide = np.broadcast_to(step[1] * (P["gathered"] / P["wide"] + (1 - P["gathered"] / P["wide"]) * open_), (ALONG, ACROSS)).copy()
    links = []  # (rows a, cols a, rows b, cols b, rest, stiffness): each set touches no point twice
    I, J = np.mgrid[0:ALONG, 0:ACROSS]

    def link(di, dj, rest, stiff):
        a = (I + di < ALONG) & (J + dj < ACROSS) & (J + dj >= 0)
        for part in (0, 1):
            pick = a & ((((I // di) if di else (J // dj)) % 2) == part)
            links.append((I[pick], J[pick], I[pick] + di, J[pick] + dj, rest[pick], stiff))

    link(1, 0, np.full((ALONG, ACROSS), step[0]), 1.0)
    link(0, 1, wide, 1.0)
    slant = np.hypot(step[0], wide)
    link(1, 1, slant, 0.25)
    link(1, -1, slant, 0.25)
    link(2, 0, np.full((ALONG, ACROSS), 2 * step[0]), 0.10)
    link(0, 2, 2 * wide, 0.05)
    speed = np.zeros_like(x)
    for n in range(STEPS):
        before = x.copy()
        speed[..., 1] -= 9.81 * DT
        x = x + speed * DT * free
        for _ in range(INNER):
            for ia, ja, ib, jb, rest, stiff in links:
                d = x[ib, jb] - x[ia, ja]
                size = np.linalg.norm(d, axis=1)
                wa, wb = free[ia, ja, 0], free[ib, jb, 0]
                pull = np.where(wa + wb > 0, stiff * (size - rest) / np.maximum(size, 1e-9) / np.maximum(wa + wb, 1e-9), 0)[:, None] * d
                x[ia, ja] += pull * wa[:, None]
                x[ib, jb] -= pull * wb[:, None]
            x[held] = first[held]
        for i in range(1, ALONG):
            for j in range(ACROSS):
                p = Vector(x[i, j])
                at, normal, _, far = tree.find_nearest(p, 0.09)
                if at is None:
                    continue
                away = (p - at).dot(normal)
                if away < P["thick"]:
                    x[i, j] += np.array(normal) * (P["thick"] - away)
                    slip = x[i, j] - before[i, j]
                    slip -= np.array(normal) * slip.dot(np.array(normal))
                    x[i, j] -= slip * 0.65  # wool on wool
        x[..., 1] = np.maximum(x[..., 1], 0.02)
        speed = (x - before) / DT * 0.965
        if n > STEPS * 0.8:
            speed *= 0.9
    print(f"plaid: {ALONG * ACROSS} threads' crossings at rest, moving {np.abs(speed).max() * 1000:.0f} mm a second; hem at {x[-1, :, 1].min():.2f} to {x[-1, :, 1].max():.2f} m")
    return x


def dress(parts, strip, cloth: np.ndarray, P: dict = PLAID) -> None:
    rows = [i for i in range(0, ALONG, KEEP_ALONG)]
    if rows[-1] != ALONG - 1:
        rows.append(ALONG - 1)
    cols = list(range(0, ACROSS, KEEP_ACROSS))
    levels = [(name, y) for name, _, y in BONES]

    def weigh(p, i, j):
        """The chest above the first bone, then from bone to bone, each change spread over the way between them."""
        chain = [("chest", 9.0), *levels]
        for (a, _), (b, y) in zip(chain, chain[1:]):
            t = (y + 0.10 - p.y) / 0.20
            if t < 1:
                t = min(1.0, max(0.0, t))
                t = t * t * (3 - 2 * t)
                return {a: 1 - t, b: t} if t else _above(a, chain, p)
        return {levels[-1][0]: 1.0}

    def _above(a, chain, p):
        return {a: 1.0}

    grid = [[Vector(cloth[i, j]) for j in cols] for i in rows]
    thread = P["wide"] / (len(cols) - 1)
    back_again = lambda j: min(j, 2 * P["mirrorAt"] - j) * thread
    parts.grid(grid, lambda i, j: strip.tartan(rows[i] / (ALONG - 1) * P["long"], back_again(j)), weigh, both_sides=True)


def pin_on(parts, strip, pin: Vector, face: Vector, P: dict = PLAID, around: int = 12) -> None:
    """The brooch: a flat dome on the gathered end."""
    face = face.normalized()
    side = Vector((0, 1, 0)).cross(face).normalized()
    up = face.cross(side)
    rows, shape = [], ((1.0, 0.0), (0.98, 0.006), (0.55, 0.011), (0.0, 0.015))
    for r, out in shape:
        rows.append([pin + face * out + (side * math.cos(t) + up * math.sin(t)) * r * P["brooch"] for t in (2 * math.pi * k / around for k in range(around))])
    uv = lambda i, k: strip.patch("brooch", shape[i][0] * math.cos(2 * math.pi * k / around), shape[i][0] * math.sin(2 * math.pi * k / around))
    parts.grid(rows[::-1], uv, lambda p, i, j: {"chest": 1.0}, closed=True)
