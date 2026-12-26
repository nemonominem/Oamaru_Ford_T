"""The Great Highland bagpipe as its player holds it (C-182): one table, built on to the figure and hung on bones of its own.

Places are metres in the figure's rest pose (game axes, +x his left, +z ahead) for a man of 1.76 m. The bag is held before the chest by the left upper arm; the drones
come out of its front and lie on the left shoulder, spread like a fan, the blowpipe goes from it to the mouth and the chanter hangs from its neck; HOLD says where along it each hand closes.
Everything follows the bone "pipes" on his chest; "drones", "blowpipe" and "chanter" are its children, so that a clip can let them swing.
"""

from __future__ import annotations

import math

from mathutils import Vector

PIPES = {
    # middle of the bag's sections from the back end, under the arm, to the neck, half height, half thickness
    "bag": [((0.215, 1.150, -0.100), 0.012, 0.010), ((0.222, 1.160, -0.070), 0.058, 0.034), ((0.226, 1.180, 0.010), 0.086, 0.048),
            ((0.212, 1.205, 0.095), 0.104, 0.062), ((0.172, 1.234, 0.168), 0.104, 0.070), ((0.122, 1.254, 0.212), 0.082, 0.062),
            ((0.086, 1.250, 0.240), 0.040, 0.036), ((0.068, 1.238, 0.262), 0.022, 0.022), ((0.066, 1.232, 0.266), 0.002, 0.002)],
    "blowpipe": ((0.090, 1.300, 0.205), (0.012, 0.0, 0.0)),  # where it leaves the bag; its end, from the mouth
    "chanter": ((0.066, 1.236, 0.264), (0.000, 0.880, 0.345)),  # top, bottom
    # where each drone leaves the front of the bag, where it ends, how thick, where along it the cord is tied. They rise before the left shoulder and lie on it, a fan.
    "bass": ((0.130, 1.312, 0.182), (0.236, 2.050, -0.260), 0.0150, 0.60),
    "tenorInner": ((0.166, 1.308, 0.178), (0.390, 1.735, -0.080), 0.0135, 0.80),
    "tenorOuter": ((0.198, 1.280, 0.174), (0.545, 1.590, 0.005), 0.0135, 0.80),
}
DRONES = ("bass", "tenorInner", "tenorOuter")
HOLD = {"L": 0.26, "R": 0.56}  # share of the chanter's length from its top: the left hand is the upper one
WOOD, MOUNT, FERRULE = "blackwood", "ivory", "silver"
SIDES = 7
# The turning of a drone: share of the length, radius over the drone's own, what it is made of from there on.
DRONE = [(0.0, 1.45, WOOD), (0.10, 1.5, MOUNT), (0.13, 1.05, WOOD), (0.36, 1.0, WOOD), (0.45, 1.75, MOUNT), (0.485, 0.62, FERRULE), (0.52, 0.62, WOOD),
         (0.56, 1.55, MOUNT), (0.60, 1.0, WOOD), (0.86, 1.05, WOOD), (0.90, 1.9, WOOD), (0.96, 2.0, MOUNT), (1.0, 1.35, MOUNT)]
CORD_SAG, CORD_RADIUS = 0.055, 0.0045
COVER = "cover"


def bones() -> list[tuple]:
    bag, chanter, blow = PIPES["bag"], PIPES["chanter"], PIPES["blowpipe"][0]
    foot = PIPES["bass"][0]
    return [("pipes", "chest", bag[3][0], bag[6][0]), ("drones", "pipes", foot, PIPES["bass"][1]),
            ("blowpipe", "pipes", blow, (blow[0], blow[1] + 0.2, blow[2])), ("chanter", "pipes", *chanter)]


def hold(side: str) -> tuple[Vector, Vector]:
    """The place on the chanter that a hand closes round, and the way up the chanter."""
    top, bottom = (Vector(p) for p in PIPES["chanter"])
    return top.lerp(bottom, HOLD[side]), (top - bottom).normalized()


def _line(a, b, table, radius):
    a, b = Vector(a), Vector(b)
    return [(a.lerp(b, t), r * radius, name) for t, r, name in table]


def bag_rows(grow: float = 0.0, around: int = 10) -> list[list[Vector]]:
    sections = [(Vector(p), a + grow, b + grow) for p, a, b in PIPES["bag"]]
    rows = []
    for i, (p, high, thick) in enumerate(sections):
        way = (sections[min(i + 1, len(sections) - 1)][0] - sections[max(i - 1, 0)][0]).normalized()
        out = Vector((0, 1, 0)).cross(way).normalized()
        up = way.cross(out)
        rows.append([p + out * math.cos(t) * thick + up * math.sin(t) * high for t in (2 * math.pi * k / around for k in range(around))])
    return rows


def dress(parts, strip, mouth: Vector) -> None:
    on = lambda bone: (lambda p: {bone: 1.0})
    rows = bag_rows()
    length = 0.42
    parts.grid(rows[::-1], lambda i, j: strip.tartan(0.05 + length * (1 - i / (len(rows) - 1)), 0.04 + 0.45 * abs((2 * j / len(rows[0])) % 2 - 1)),
               lambda p, i, j: {"pipes": 1.0}, closed=True)
    blow, end = PIPES["blowpipe"]
    tip = mouth + Vector(end)
    parts.turned(_line(blow, tip, [(0.0, 1.5, WOOD), (0.16, 1.55, MOUNT), (0.21, 1.0, WOOD), (0.62, 1.0, MOUNT), (0.68, 0.62, FERRULE), (1.0, 0.55, FERRULE)], 0.0115),
                 SIDES, strip, on("blowpipe"))
    parts.turned(_line(*PIPES["chanter"], [(0.0, 1.9, MOUNT), (0.05, 1.3, WOOD), (0.12, 0.8, WOOD), (0.72, 1.0, WOOD), (0.93, 1.6, WOOD), (0.95, 2.5, MOUNT),
                                           (1.0, 2.4, MOUNT)], 0.0100), SIDES, strip, on("chanter"))
    for name in DRONES:
        a, b, radius, _ = PIPES[name]
        parts.turned(_line(a, b, DRONE, radius), SIDES, strip, on("drones"))
    # The cord that keeps them apart, in swags from one to the next.
    at = [Vector(a).lerp(Vector(b), tied) for a, b, _, tied in (PIPES[name] for name in DRONES)]
    for a, b in zip(at, at[1:]):
        swag = [(a.lerp(b, t) - Vector((0, 4 * CORD_SAG * t * (1 - t), 0)), CORD_RADIUS, "cord") for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
        parts.turned(swag, 4, strip, on("drones"), shut=False)
    for p, drop in ((at[0], 0.15), (at[2], 0.13)):  # the tassels at their ends
        parts.turned([(p, CORD_RADIUS, "cord"), (p - Vector((0, drop, 0.01)), CORD_RADIUS, "cord"), (p - Vector((0, drop + 0.008, 0.01)), 0.012, "cord"),
                      (p - Vector((0, drop + 0.06, 0.01)), 0.015, "cord")], 5, strip, on("drones"))
