"""The piper's long plaid (C-182): a tartan cloth pinned at the left collarbone with a round brooch, gathered over the shoulder and falling behind the arm to the
calf like half a cloak, as the Oamaru pipe band wore it in January 1914 (HISTORY.md H-100).

PLAID says where the cloth goes: its two edges and the middle between them at each height, for a man in the pose in which he plays, and how deep its folds are there.
Every fold runs from the brooch to the hem and opens on the way. The cloth is laid on his back, arm and pipe bag first, and folded after, always outwards, so that no
fold goes into him. Then it hangs on three bones.
"""

from __future__ import annotations

import math

from mathutils import Vector
from mathutils.bvhtree import BVHTree

PLAID = {
    "folds": 5, "threadM": 0.058, "mirrorAt": 12,  # cloth between two columns; the picture is narrower than the cloth and is used back again from that column
    "ridge": ((0.0, 0.0), (0.16, 0.72), (0.45, 1.0), (0.78, 0.78)),  # one fold: (how far along it, how high): a narrow valley and a broad back
    # Over the shoulder: (inner edge, outer edge, fold depth); x to his left, y up, z ahead. The first row is under the brooch, given from the pin.
    "gather": ((-0.004, 0.012, -0.004), (0.026, -0.016, -0.004), 0.003),
    "over": (((0.120, 1.56, -0.014), (0.196, 1.56, 0.016), 0.004), ((0.124, 1.56, -0.050), (0.235, 1.56, -0.012), 0.005)),
    # Below it: (height, inner edge, middle, outer edge as (x, z), fold depth).
    "down": (
        (1.455, (0.070, -0.098), (0.205, -0.118), (0.272, 0.012), 0.010),
        (1.38, (0.040, -0.130), (0.210, -0.175), (0.315, 0.035), 0.022),
        (1.20, (0.028, -0.150), (0.265, -0.205), (0.395, 0.015), 0.044),
        (1.00, (0.020, -0.165), (0.280, -0.225), (0.415, -0.010), 0.056),
        (0.78, (0.012, -0.175), (0.280, -0.240), (0.415, -0.035), 0.066),
        (0.42, (0.000, -0.190), (0.275, -0.265), (0.405, -0.070), 0.076),
    ),
    "hem": (0.03, -0.03),  # the last row, metres higher or lower at the inner and at the outer edge
    "fringe": (4, 0.075),  # knotted tassels between two columns, and how long
    "brooch": 0.036,
}
COLLAR = 1.475  # what stands higher than this is his neck
CLEAR = 0.013  # metres between the cloth and what is under it
ON_THE_CHEST = {"chest": 0.99, "plaid1": 0.01}  # all of it hangs on a plaid bone, if only by a hundredth: so the game knows what to leave off on a warm day
BONES = (("plaid1", "chest", 1.36), ("plaid2", "plaid1", 1.06), ("plaid3", "plaid2", 0.78))


def bones(shoulder: Vector) -> list[tuple]:
    out = []
    for n, (name, parent, y) in enumerate(BONES):
        low = BONES[n + 1][2] if n + 1 < len(BONES) else 0.45
        out.append((name, parent, (0.20, y, -0.17), (0.20, low, -0.19)))
    return out


def _columns(P: dict) -> list[tuple[float, float]]:
    """(place across the cloth 0..1, height of the fold there 0..1) of every column."""
    out = [((n + at) / P["folds"], up) for n in range(P["folds"]) for at, up in P["ridge"]]
    return [*out, (1.0, 0.0)]


def _lift(rows: list[list[Vector]], under: BVHTree, first: int, hanging: int, rounds: int) -> None:
    """Moves the cloth off what is under it, between its corners too. `hanging`: the first row that lies on nothing."""
    for _ in range(rounds):
        for i in range(first, len(rows)):
            for j in range(len(rows[0])):
                for di, dj in ((1, 0), (0, 1), (1, 1), (1, -1)):
                    if not (i + di < len(rows) and 0 <= j + dj < len(rows[0])):
                        continue
                    a, b = rows[i][j], rows[i + di][j + dj]
                    for t in (0.0, 0.25, 0.5, 0.75):
                        p = a.lerp(b, t)
                        at, normal, _, _ = under.find_nearest(p, 0.14)
                        if at is None or (deep := CLEAR - (p - at).dot(normal)) <= 0:
                            continue
                        if i >= hanging:  # it hangs: what is under it only pushes it outwards, never up
                            level = Vector((normal.x, 0, normal.z))
                            if level.length < 0.4:
                                continue
                            normal = level.normalized()
                        a += normal * deep * (1 - t)
                        b += normal * deep * t
    for row in rows[first:hanging]:
        for p in row:
            p.y = min(p.y, COLLAR + CLEAR)  # his neck does not carry it


def _spaced(row: list[Vector], shares: list[float]) -> list[Vector]:
    """The same line with its corners at these shares of its length."""
    at = [0.0]
    for a, b in zip(row, row[1:]):
        at.append(at[-1] + (b - a).length)
    out = []
    for s in shares:
        want = s * at[-1]
        k = next((n for n in range(len(at) - 2) if at[n + 1] >= want), len(at) - 2)
        out.append(row[k].lerp(row[k + 1], (want - at[k]) / max(1e-9, at[k + 1] - at[k])))
    return out


def hang(posed: list[tuple[list[Vector], list[tuple]]], pin: Vector, P: dict = PLAID) -> tuple[list[list[Vector]], BVHTree]:
    """The cloth as rows from the brooch to the hem, and the surface it lies on. `posed`: vertices and faces of all that it may lie on."""
    verts, faces = [], []
    for v, f in posed:
        faces += [tuple(i + len(verts) for i in t) for t in f]
        verts += v
    under = BVHTree.FromPolygons(verts, faces)
    across = _columns(P)
    a, b, _ = P["gather"]
    rows = [[pin + Vector(a).lerp(Vector(b), s) for s, _ in across]]
    deep = [P["gather"][2]]
    for a, b, fold in P["over"]:
        row, start = [], Vector(a)
        lie = lambda p: under.ray_cast(p, Vector((0, -1, 0)))[0]
        while lie(start).y > COLLAR:
            start.x += 0.005  # his neck is in the way
        for s, _ in across:
            row.append(lie(start.lerp(Vector(b), s)) + Vector((0, CLEAR, 0)))
        rows.append(row)
        deep.append(fold)
    for n, (y, a, m, b, fold) in enumerate(P["down"]):
        last = n == len(P["down"]) - 1
        row = []
        for s, _ in across:
            x, z = ((1 - s) ** 2 * a[k] + 2 * s * (1 - s) * m[k] + s * s * b[k] for k in (0, 1))
            row.append(Vector((x, y + (P["hem"][0] + (P["hem"][1] - P["hem"][0]) * s if last else 0), z)))
        rows.append(row)
        deep.append(fold)
    hanging = 1 + len(P["over"])
    _lift(rows, under, 1, hanging, 8)
    # Evened out along each row, so that the folds are the only waves in it, then lifted again.
    for _ in range(3):
        for row in rows[1:]:
            row[1:-1] = [row[j] * 0.5 + (row[j - 1] + row[j + 1]) * 0.25 for j in range(1, len(row) - 1)]
    for row in rows[hanging:]:
        row[:] = _spaced(row, [s for s, _ in across])
    _lift(rows, under, 1, hanging, 4)
    for i, row in enumerate(rows):
        flat = [p.copy() for p in row]
        for j, (_, up) in enumerate(across):
            along = flat[min(j + 1, len(flat) - 1)] - flat[max(j - 1, 0)]
            down = (rows[i + 1][j] if i + 1 < len(rows) else row[j]) - (rows[i - 1][j] if i else row[j])
            out = along.cross(down).normalized()
            away = Vector((0, 0, 1)) if i == 0 else Vector((0, 1, 0)) if i <= len(P["over"]) else Vector((flat[j].x - 0.10, 0, flat[j].z - 0.05))
            row[j] = flat[j] + out * math.copysign(deep[i] * up, out.dot(away))
    return rows, under


def dress(parts, strip, rows: list[list[Vector]], P: dict = PLAID) -> None:
    levels = [(name, y) for name, _, y in BONES]

    def weigh(p, i, j):
        """The chest above the first bone, then from bone to bone, each change spread over the way between them."""
        chain = [("chest", 9.0), *levels]
        for (a, _), (b, y) in zip(chain, chain[1:]):
            t = (y + 0.10 - p.y) / 0.20
            if t < 1:
                t = max(0.0, t)
                t = t * t * (3 - 2 * t)
                return {a: 1 - t, b: t} if t > 0.01 or a != "chest" else ON_THE_CHEST
        return {levels[-1][0]: 1.0}

    down = [0.0]
    mid = len(rows[0]) // 2
    for a, b in zip(rows, rows[1:]):
        down.append(down[-1] + (b[mid] - a[mid]).length)
    side = lambda j: min(j, 2 * P["mirrorAt"] - j) * P["threadM"]
    parts.grid(rows, lambda i, j: strip.tartan(down[i], side(j)), weigh, both_sides=True)
    tassels, length = P["fringe"]
    for j, (a, b) in enumerate(zip(rows[-1], rows[-1][1:])):
        above = (rows[-1][j] - rows[-2][j]).normalized()
        for n in range(tassels):
            ends = [a.lerp(b, (n + t) / tassels) for t in (0.1, 0.9)]
            tip = (ends[0] + ends[1]) / 2 + (above * 0.4 + Vector((0, -0.6, 0))).normalized() * length * (0.85 + 0.15 * ((j + n) % 2))
            seen = strip.tartan(down[-1] - 0.02 * n, side(j + 0.5))
            parts.grid([[ends[0], ends[1]], [ends[0].lerp(tip, 0.99), ends[1].lerp(tip, 0.80)]], lambda i, k, seen=seen: seen, lambda *_: {BONES[-1][0]: 1.0}, both_sides=True)


def pin_on(parts, strip, pin: Vector, face: Vector, P: dict = PLAID, around: int = 12) -> None:
    """The brooch: a flat dome on the gathered end."""
    face = face.normalized()
    side = Vector((0, 1, 0)).cross(face).normalized()
    up = face.cross(side)
    rows, shape = [], ((1.0, 0.0), (0.98, 0.006), (0.55, 0.011), (0.0, 0.015))
    for r, out in shape:
        rows.append([pin + face * out + (side * math.cos(t) + up * math.sin(t)) * r * P["brooch"] for t in (2 * math.pi * k / around for k in range(around))])
    uv = lambda i, k: strip.patch("brooch", shape[i][0] * math.cos(2 * math.pi * k / around), shape[i][0] * math.sin(2 * math.pi * k / around))
    parts.grid(rows[::-1], uv, lambda p, i, j: ON_THE_CHEST, closed=True)
