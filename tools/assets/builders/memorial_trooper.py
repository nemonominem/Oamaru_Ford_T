"""The marble trooper on top of the Troopers' Memorial (H-158), as a list of lumps for carving.py.

Read off the photograph of 1905 taken from straight ahead (Waitaki 100658), scaled by the measured width of his rock and the
written height of the memorial; metres from the rock's top: x to the right of the picture (his left), y up, z to the viewer.
The camera looks up at him by 32 degrees, so whatever stands in front of him reads 0.62 of that distance too high; corrected.
Seen: stance, head turned to his left, hat turned up on one side, strap, pocket flaps, slanting folds of the tunic, creases over the knee,
hand at the strap, the picked rock, rifle and sling, breeches, the stump behind his leg.
Guess: his back, bottle and haversack, how far the rifle stands out in front, the features of his face.
"""

from __future__ import annotations

import math

from .carving import block, egg, fold, limb, rough, smooth_line, strip

HEIGHTS = ((0, 0), (0.18, 0.18), (0.44, 0.5), (0.88, 1.03), (1.0, 1.15), (1.17, 1.28), (1.4, 1.5), (1.55, 1.6), (1.8, 1.84), (2.0, 2.0), (3, 3))

# The rough block he stands on: half its width and its height, MEMORIAL.rock in src/sim/troopersMemorial.ts (tests/memorial.test.mjs compares).
ROCK_HALF, ROCK_DEEP = 0.475, 0.322


def height(y: float) -> float:
    for (a, to_a), (b, to_b) in zip(HEIGHTS, HEIGHTS[1:]):
        if a <= y <= b:
            return to_a + (y - a) / (b - a) * (to_b - to_a)
    return y


def low(y: float) -> float:
    """The first reading that belongs to a true height: folds are written down where they are."""
    for (a, to_a), (b, to_b) in zip(HEIGHTS, HEIGHTS[1:]):
        if to_a <= y <= to_b:
            return a + (y - to_a) / (to_b - to_a) * (b - a)
    return y


def bent(line, n=4):
    """The same line without corners."""
    return [p[:2] for p in smooth_line([(*p, 0) for p in line], n)] if len(line) > 2 else line


def cloth(line, half, high, near=0.0, flat=False):
    return fold([(x, low(y)) for x, y in bent(line)], half, high, near, flat)


# What the photograph shows on the cloth, seen from the front: [line], half width, height (below nought: a groove).
TUNIC = (
    # cloth drawn to the waist: slanting folds that run with the strap
    ([(0.0, 1.62), (-0.08, 1.51), (-0.14, 1.41)], 0.018, 0.014),
    ([(0.03, 1.56), (-0.05, 1.46), (-0.11, 1.38)], 0.013, -0.022),
    ([(0.18, 1.62), (0.14, 1.5), (0.07, 1.4)], 0.013, -0.02),
    # from the armpit over the breast
    ([(-0.22, 1.76), (-0.14, 1.775), (-0.06, 1.765)], 0.011, -0.017),
)
SKIRT = (
    ([(-0.12, 1.37), (-0.15, 1.17)], 0.016, -0.016),
    ([(0.08, 1.37), (0.1, 1.17)], 0.016, -0.014),
)
STRAP = [(0.12, 1.87), (0.085, 1.77), (0.0, 1.67), (-0.09, 1.575), (-0.18, 1.475), (-0.22, 1.42)]


# Laid on the cloth: [line], half width, thickness.
LAID = (
    ([(0.03, 1.705), (0.145, 1.705)], 0.026, 0.012),  # flaps of the breast pockets
    ([(-0.19, 1.735), (-0.07, 1.735)], 0.026, 0.012),
    *(([(x - 0.004, 1.695), (x + 0.004, 1.695)], 0.009, 0.02) for x in (0.0875, -0.13)),
    (STRAP, 0.024, 0.022),
)


SLEEVES = (
    # his right: creases round the bent elbow and where it leaves the shoulder
    ([(-0.25, 1.62), (-0.32, 1.66), (-0.38, 1.63)], 0.011, -0.014),
    ([(-0.27, 1.57), (-0.35, 1.6), (-0.42, 1.56)], 0.012, 0.012),
    ([(-0.3, 1.52), (-0.38, 1.55), (-0.45, 1.5)], 0.01, -0.014),
    ([(-0.22, 1.72), (-0.28, 1.74), (-0.32, 1.72)], 0.012, -0.01),
    # his left
    ([(0.22, 1.66), (0.29, 1.63), (0.36, 1.65)], 0.011, -0.012),
    ([(0.24, 1.58), (0.31, 1.545), (0.38, 1.57)], 0.012, 0.012),
    ([(0.24, 1.53), (0.31, 1.5), (0.39, 1.52)], 0.01, -0.014),
)


def breeches(x, out):
    """Folds of one leg; `out` is the side away from the other leg."""
    at = lambda line: [(x + out * a, y) for a, y in line]
    k = 0.012 * out  # the two knees do not crease alike
    return (
        (at([(0.09, 1.04), (0.05, 0.94), (-0.03, 0.85)]), 0.018, 0.01),
        (at([(0.1, 0.96), (0.05, 0.88), (-0.03, 0.8)]), 0.015, -0.011),
        (at([(-0.05, 1.08), (-0.045, 0.96), (-0.01, 0.87)]), 0.015, -0.008),
        (at([(0.12, 0.81 + k), (0.03, 0.775), (-0.06, 0.8)]), 0.013, 0.008),
        (at([(0.12, 0.765), (0.04, 0.74 + k), (-0.04, 0.755)]), 0.009, -0.012),
        (at([(0.1, 0.72), (0.0, 0.705), (-0.12, 0.73 + k)]), 0.013, 0.01),
        (at([(0.12, 0.69), (0.02, 0.665 + k), (-0.12, 0.68)]), 0.009, -0.015),
        (at([(0.12, 0.65), (0.0, 0.635), (-0.12, 0.65)]), 0.012, 0.007),
        # leggings: strapped under the knee, laced down the front
        ([(x - 0.12, 0.6), (x + 0.12, 0.6)], 0.008, -0.014),
        ([(x - 0.12, 0.535), (x + 0.12, 0.54)], 0.007, -0.01),
        ([(x, 0.52), (x, 0.2)], 0.005, -0.006),
        ([(x - 0.1, 0.16), (x + 0.1, 0.16)], 0.007, -0.009),
    )


def rock() -> list[dict]:
    """The rough block under his feet, its top at nought: ledges that slope to the front, and cracks (read off the photograph)."""
    H, deep = ROCK_HALF, ROCK_DEEP
    L = [
        block((0, -deep / 2 - 0.01, 0), (H + 0.02, deep / 2 - 0.005, H + 0.02), round=0.025),
        block((0, -deep / 2, 0), (H * 0.8, deep / 2, H * 0.74), round=0.02, blend=0.05),
        block((-0.3, -0.07, 0.2), (0.17, 0.06, 0.25), (6, 8, 3), 0.03, 0.04),
        block((0.31, -0.055, 0.2), (0.16, 0.05, 0.25), (8, -6, -9), 0.02, 0.03),
        block((0.34, -0.07, -0.2), (0.13, 0.06, 0.24), (-6, 10, -6), 0.03, 0.04),
        block((-0.34, -0.07, -0.22), (0.13, 0.06, 0.22), (-8, -12, 6), 0.03, 0.04),
    ]
    # The pick's marks, on the faces and the outer top; where he stands it is level.
    for s in (-1, 1):
        L.append(rough((0, -deep / 2, s * H), (H + 0.08, deep / 2 + 0.08, 0.16), 0.13, 0.06, 3 + s))
        L.append(rough((s * H, -deep / 2, 0), (0.15, deep / 2 + 0.08, H - 0.1), 0.13, 0.06, 7 + s))
    L += [
        fold(bent(line), w, h, 0.2)
        for line, w, h in (
            ([(0.48, -0.06), (0.3, -0.1), (0.12, -0.18), (0.0, -0.21)], 0.011, -0.025),
            ([(0.46, -0.14), (0.34, -0.17), (0.22, -0.23)], 0.01, -0.02),
            ([(-0.1, -0.05), (-0.06, -0.14), (-0.13, -0.24)], 0.01, -0.022),
            ([(-0.48, -0.12), (-0.36, -0.1), (-0.24, -0.17), (-0.2, -0.26)], 0.01, -0.022),
        )
    ]
    return L


def lumps() -> list[dict]:
    C = []
    # --- tunic: skirt flaring from the belt, chest, collar
    C += [
        limb(
            points=[[-0.02, 1.17, 0.0, 0.195], [-0.015, 1.3, 0.0, 0.188], [-0.01, 1.5, 0.01, 0.195], [-0.005, 1.64, 0.0, 0.18]],
            blend=0.05,
        )
    ]
    C += [egg((-0.01, 1.61, 0.045), (0.215, 0.17, 0.13), blend=0.08), egg((-0.01, 1.78, -0.01), (0.21, 0.075, 0.115), blend=0.06)]
    C += [
        limb([(-0.06, 1.25, 0, 0.17), (-0.1, 1.1, 0.01, 0.18), (-0.125, 0.95, 0.015, 0.19)], 0.08),
        limb([(0.03, 1.25, 0, 0.17), (0.07, 1.1, 0.01, 0.18), (0.095, 0.95, 0.015, 0.19)], 0.08),
    ]
    C += [block((-0.02, 0.75, 0), (0.6, 0.25, 0.5), round=0.0, blend=0.006, cut=True)]
    C += [cloth(*f) for f in TUNIC + SKIRT]
    # --- legs: riding breeches loose over the knee, wound puttees, boots
    for x0, x1, x2, zf in ((-0.115, -0.13, -0.145, 0.0), (0.135, 0.165, 0.195, 0.03)):
        C += [
            limb(
                [
                    (x0, 1.1, -0.02, 0.13),
                    (x0 + (0.012 if x0 > 0 else 0), 0.85, 0.0, 0.102 if x0 > 0 else 0.118),
                    (x1, 0.66, 0.02, 0.095 if x0 > 0 else 0.105),
                    (x1, 0.56, 0.02, 0.098),
                    (x1, 0.5, 0.01, 0.078),
                ],
                0.03,
            )
        ]
        C += [limb([(x1, 0.46, -0.005, 0.083), (x1, 0.34, -0.015, 0.085), (x2, 0.18, 0.0, 0.066), (x2, 0.1, 0.0, 0.066)], 0.012)]
        C.append(
            limb(
                [
                    (x1 + 0.088 * c, 0.44 + 0.006 * c, -0.007 + 0.086 * q, 0.007)
                    for c, q in ((math.cos(t * math.pi / 6), math.sin(t * math.pi / 6)) for t in range(13))
                ],
                0.008,
            )
        )
        C += [cloth(*f) for f in breeches(x1, 1 if x1 > 0 else -1)]
        t = 8 if x1 > 0 else -8
        C += [
            egg((x2 + 0.0, 0.06, 0.04), (0.062, 0.062, 0.12), (0, t, 0), 0.03),
            egg((x2 + (0.02 if x1 > 0 else -0.02), 0.045, 0.14), (0.062, 0.045, 0.09), (0, t, 0), 0.03),
            block((x2 + (0.01 if x1 > 0 else -0.01), 0.012, 0.075), (0.05, 0.012, 0.15), (0, t, 0), 0.012, 0.004),
        ]
    # --- the stump behind him that carries the weight of the stone
    C += [
        limb([(-0.04, 0.0, -0.1, 0.12), (-0.05, 0.3, -0.11, 0.092), (-0.07, 0.62, -0.1, 0.075), (-0.05, 0.95, -0.07, 0.09)], 0.03),
        limb([(-0.12, 0.02, -0.08, 0.05), (-0.05, 0.12, -0.1, 0.06)], 0.03),
        limb([(0.09, 0.02, -0.06, 0.045), (0.04, 0.14, -0.09, 0.05)], 0.03),
    ]
    for s in (-1, 1):
        C += [block((-0.01 + s * 0.2, 1.1, 0.12), (0.055, 0.06, 0.014), (0, s * 38, 0), 0.01, 0.006)]
    C += [
        limb(
            [
                (-0.205, 1.27, 0.0, 0.02),
                (-0.14, 1.27, 0.13, 0.02),
                (-0.015, 1.27, 0.178, 0.02),
                (0.11, 1.27, 0.13, 0.02),
                (0.175, 1.27, 0.0, 0.02),
                (0.11, 1.27, -0.13, 0.02),
                (-0.015, 1.27, -0.17, 0.02),
                (-0.14, 1.27, -0.13, 0.02),
                (-0.205, 1.27, 0.0, 0.02),
            ],
            0.006,
        )
    ]
    C += [limb([(-0.03, 1.8, 0.0, 0.068), (-0.035, 1.93, 0.01, 0.06)], 0.02)]
    C += [
        limb(
            [
                (-0.105, 1.865, -0.01, 0.022),
                (-0.09, 1.865, 0.055, 0.02),
                (-0.03, 1.835, 0.1, 0.018),
                (0.03, 1.865, 0.055, 0.02),
                (0.045, 1.865, -0.01, 0.022),
                (0.02, 1.87, -0.07, 0.022),
                (-0.03, 1.875, -0.085, 0.022),
                (-0.085, 1.87, -0.07, 0.022),
                (-0.105, 1.865, -0.01, 0.022),
            ],
            0.008,
        )
    ]
    # shoulder straps
    for s in (-1, 1):
        C.append(limb([(-0.01 + s * 0.1, 1.853, 0.0, 0.022), (-0.01 + s * 0.23, 1.8, 0.0, 0.025)], 0.006))
    # --- bandolier from his left shoulder to his right hip, with its pouches
    C += [
        *(strip([(x, low(y)) for x, y in line], half, high) for line, half, high in LAID),
        limb([(0.13, 1.85, 0.02, 0.02), (0.09, 1.76, -0.13, 0.02), (-0.03, 1.57, -0.19, 0.02), (-0.17, 1.38, -0.14, 0.02), (-0.215, 1.31, 0.0, 0.02)], 0.005),
    ]
    # --- haversack on his left hip, water bottle on his right
    C += [
        block((0.25, 1.08, -0.07), (0.045, 0.11, 0.1), (0, 0, 6), 0.03, 0.01),
        egg((-0.265, 1.1, -0.08), (0.05, 0.09, 0.075), blend=0.01),
    ]
    C += [
        limb(
            [(-0.13, 1.8, -0.05, 0.013), (0.0, 1.62, -0.185, 0.013), (0.14, 1.35, -0.17, 0.013), (0.24, 1.17, -0.08, 0.013)],
            0.006,
        )
    ]
    # --- his right arm: elbow out, fist at the bandolier
    C += [
        limb([(-0.225, 1.74, -0.01, 0.095), (-0.33, 1.55, 0.0, 0.088), (-0.445, 1.4, 0.05, 0.08)], 0.03),
        limb([(-0.445, 1.4, 0.05, 0.08), (-0.33, 1.47, 0.17, 0.066), (-0.19, 1.55, 0.24, 0.052)], 0.02),
    ]
    C += [limb([(-0.28, 1.445, 0.21, 0.012), (-0.265, 1.51, 0.265, 0.012), (-0.25, 1.57, 0.215, 0.012)], 0.008)]
    C += [egg((-0.135, 1.565, 0.255), (0.055, 0.05, 0.04), (0, 0, 20), 0.015)]
    for i in range(4):
        C.append(
            limb(
                [
                    (-0.125 + 0.004 * i, 1.6 - 0.024 * i, 0.285, 0.0145),
                    (-0.085 + 0.003 * i, 1.605 - 0.024 * i, 0.283, 0.0145),
                    (-0.068, 1.602 - 0.024 * i, 0.258, 0.013),
                ],
                0.004,
            )
        )
    C += [limb([(-0.15, 1.6, 0.265, 0.016), (-0.11, 1.632, 0.27, 0.015)], 0.008)]
    for d, y in ((0.02, 1.62), (0.06, 1.5)):
        C.append(limb([(-0.26 - d, y - 0.0, 0.085, 0.013), (-0.31 - d, y - 0.06, 0.09, 0.013)], 0.02))
    # --- his left arm under the rifle
    C += [
        limb([(0.21, 1.74, -0.01, 0.095), (0.29, 1.55, 0.0, 0.088), (0.325, 1.36, 0.04, 0.08)], 0.03),
        limb([(0.325, 1.36, 0.04, 0.08), (0.26, 1.33, 0.16, 0.066), (0.2, 1.33, 0.24, 0.052)], 0.02),
        limb([(0.245, 1.27, 0.2, 0.012), (0.235, 1.31, 0.265, 0.012), (0.225, 1.38, 0.22, 0.012)], 0.008),
    ]
    C += [cloth(*f) for f in SLEEVES]
    # --- the rifle: butt low by his right side, muzzle up and out to his left
    b0 = (-0.47, 1.17, 0.16)
    m = (0.79, 1.42, 0.5)

    def R(t, dy=0, dz=0):
        return tuple(round(b0[i] + (m[i] - b0[i]) * t + (0, dy, dz)[i], 4) for i in range(3))

    yaw = -math.degrees(math.atan2(m[2] - b0[2], m[0] - b0[0]))
    roll = math.degrees(math.atan2(m[1] - b0[1], math.hypot(m[0] - b0[0], m[2] - b0[2])))
    C += [
        limb(
            [
                (*R(0.2, 0.0), 0.03),
                (*R(0.3, 0.012), 0.036),
                (*R(0.45, 0.012), 0.036),
                (*R(0.62, 0.012), 0.03),
                (*R(0.9, 0.01), 0.022),
            ],
            0.01,
        ),
        limb([(*R(0.6, 0.02), 0.018), (*R(1.0, 0.02), 0.015)], 0.006),
    ]
    C += [
        limb([(*R(0.015, -0.035), 0.032), (*R(0.12, -0.015), 0.03), (*R(0.22, 0.0), 0.029)], 0.03),
        limb([(*R(0.015, 0.035), 0.03), (*R(0.12, 0.022), 0.03), (*R(0.22, 0.012), 0.027)], 0.03),
        limb([(*R(0.012, -0.06), 0.028), (*R(0.1, -0.03), 0.028)], 0.03),
    ]
    C += [limb([(*R(0.008, 0), 0.036), (*R(0.12, 0.003), 0.034), (*R(0.2, 0.006), 0.03)], 0.02)]
    C += [
        block(R(0.36, -0.055), (0.036, 0.03, 0.016), (0, yaw, roll), 0.008, 0.006),
        limb([(*R(0.27, -0.02), 0.008), (*R(0.28, -0.065), 0.008), (*R(0.32, -0.065), 0.008)], 0.004),
        limb([(*R(0.3, 0.045), 0.012), (*R(0.29, 0.03, 0.05), 0.01)], 0.004),
        egg(R(0.29, 0.028, 0.06), (0.017, 0.017, 0.017), blend=0.003),
    ]
    C += [block(R(0.97, 0.045), (0.012, 0.014, 0.006), (0, yaw, roll), 0.003, 0.003)]
    for t in (0.66, 0.88):
        C.append(limb([(*R(t - 0.004, 0.012), 0.034 - 0.02 * (t - 0.6)), (*R(t + 0.004, 0.012), 0.034 - 0.02 * (t - 0.6))], 0.004))
    # left hand closed round the fore-end
    C += [egg(R(0.505, -0.03, -0.01), (0.065, 0.04, 0.045), (0, yaw, roll), 0.015)]
    for i in range(4):
        C.append(
            limb(
                [
                    (*R(0.475 + 0.02 * i, -0.03, 0.035), 0.0145),
                    (*R(0.475 + 0.02 * i, 0.01, 0.046), 0.0145),
                    (*R(0.478 + 0.02 * i, 0.043, 0.022), 0.013),
                ],
                0.004,
            )
        )
    C += [limb([(*R(0.53, 0.0, -0.045), 0.017), (*R(0.55, 0.045, -0.02), 0.015)], 0.006)]
    # the sling, hanging in a loop from the butt to the fore-end
    S = [R(0.13, -0.06), (-0.24, 1.09, 0.24), (-0.1, 1.05, 0.28), (0.04, 1.07, 0.31), (0.16, 1.15, 0.34), R(0.6, -0.02)]
    C += [limb([[*p, 0.0135] for p in smooth_line(S, 4)], 0.005)]
    H = []
    # --- head
    hx = -0.035
    H += [
        egg((hx, 2.09, 0.005), (0.092, 0.125, 0.112), blend=0.02),
        egg((hx, 1.985, 0.045), (0.066, 0.065, 0.07), blend=0.03),
        egg((hx, 1.95, 0.09), (0.032, 0.026, 0.028), blend=0.025),
    ]
    H += [egg((hx + s * 0.05, 2.02, 0.06), (0.035, 0.04, 0.045), blend=0.03) for s in (-1, 1)]
    H += [
        limb([(hx, 2.105, 0.108, 0.012), (hx, 2.055, 0.126, 0.016)], 0.012),
        egg((hx, 2.043, 0.116), (0.024, 0.013, 0.018), blend=0.01),
    ]
    H += [
        limb(
            [
                (hx - 0.075, 2.1, 0.08, 0.014),
                (hx - 0.03, 2.11, 0.106, 0.012),
                (hx, 2.105, 0.11, 0.01),
                (hx + 0.03, 2.11, 0.106, 0.012),
                (hx + 0.075, 2.1, 0.08, 0.014),
            ],
            0.014,
        )
    ]
    # The brim shades his face in every picture: brow, nose and chin only, the eyes as hollows.
    H += [egg((hx + s * 0.036, 2.083, 0.118), (0.022, 0.012, 0.016), blend=0.028, cut=True) for s in (-1, 1)]
    H += [egg((hx + s * 0.095, 2.055, -0.005), (0.012, 0.036, 0.022), blend=0.006) for s in (-1, 1)]

    # He looks a little to his left.
    c, q = math.cos(math.radians(22)), math.sin(math.radians(22))
    for l in H:
        for p in l["points"] if "points" in l else [l["at"]]:
            p[0], p[2] = hx + (p[0] - hx) * c + p[2] * q, p[2] * c - (p[0] - hx) * q
        if "turn" in l:
            l["turn"][1] += 22

    # --- slouch hat: brim down on his right, turned up on his left; the band; the crown dented; the plume
    def brim(a):
        x = math.cos(a)
        z = math.sin(a)
        return (x, z)

    for ring, rr, th in (
        (0.112, 0.112, 0.017),
        (0.126, 0.126, 0.016),
        (0.14, 0.14, 0.016),
        (0.154, 0.154, 0.015),
        (0.168, 0.168, 0.0145),
    ):
        pts = []
        for i in range(25):
            a = i * math.pi / 12
            x, z = math.cos(a), math.sin(a)
            dy = -0.035 * (rr - 0.1) / 0.072 * (x < 0) * (-x) + 0.05 * ((rr - 0.1) / 0.072) ** 1.3 * (x > 0) * x - 0.012 * (rr - 0.1) / 0.072
            pts.append(
                (
                    hx - 0.015 + x * rr * (1.0 if x < 0 else 0.93),
                    2.165 + dy - 0.03 * (-x) * (x < 0) + 0.02 * x * (x > 0),
                    0.0 + z * rr * 1.12,
                    th,
                )
            )
        H.append(limb(pts, 0.018))
    H += [
        limb([(hx - 0.01, 2.17, 0, 0.108), (hx - 0.012, 2.24, -0.005, 0.1), (hx - 0.012, 2.285, -0.005, 0.094)], 0.02),
        egg((hx - 0.012, 2.395, 0.0), (0.022, 0.03, 0.12), blend=0.03, cut=True),
    ]
    H += [
        limb(
            [(hx - 0.01 + 0.112 * math.cos(i * math.pi / 8), 2.205, 0.112 * math.sin(i * math.pi / 8), 0.016) for i in range(17)],
            0.006,
        )
    ]
    H += [
        limb(
            [
                (hx - 0.085, 2.2, 0.05, 0.03),
                (hx - 0.09, 2.29, 0.045, 0.042),
                (hx - 0.06, 2.36, 0.03, 0.034),
                (hx - 0.03, 2.41, 0.02, 0.014),
            ],
            0.02,
        ),
        limb([(hx - 0.1, 2.21, 0.0, 0.024), (hx - 0.1, 2.3, -0.0, 0.034), (hx - 0.06, 2.37, 0.0, 0.02)], 0.014),
    ]
    K = 1.1
    y0 = 1.93
    chin = lambda y: 2.16 - (2.16 - y) * 0.82 if y < 2.16 else y  # his chin clears the collar by the height of the neck
    for l in H:
        m = lambda p: [hx + (p[0] - hx) * K, chin(1.905 + (p[1] - y0) * K), p[2] * K]
        if "points" in l:
            l["points"] = [m(p) + [p[3] * K] for p in l["points"]]
        else:
            l["at"] = m(l["at"])
            l["r"] = [v * K for v in l["r"]]
    C += H
    # Heights as they come out when the statue is seen through the photograph's solved camera: first reading -> where it belongs.
    for lump in C:
        for p in lump["points"] if "points" in lump else [lump["at"]]:
            p[1] = height(p[1])
    C += [block((0, -0.5, 0), (1, 0.5, 1), round=0.0, blend=0.002, cut=True)]
    return C
