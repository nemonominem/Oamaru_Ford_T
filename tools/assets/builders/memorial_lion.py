"""The marble lion of the Troopers' Memorial (H-158), as a list of lumps for carving.py.

Read off the photograph of 1905 taken from straight ahead (Waitaki 100658), metres from the middle of its plinth: x to the right
of the picture, y up, z to the viewer. Seen: outline, head, face, the locks beside it, near paws, the haunch. Guess: everything
the photograph does not show, that is the back, the far side and the tail, and what the basin hides.
"""

from __future__ import annotations

import math
import random

from . import carving
from .carving import block, egg, limb, smooth_line


def lumps() -> list[dict]:
    C = []
    # body: from the chest down to the loins, then the near haunch
    C += [
        limb([[-0.62, 0.46, -0.02, 0.27], [-0.25, 0.42, -0.05, 0.25], [0.15, 0.33, -0.08, 0.22], [0.5, 0.27, -0.08, 0.21]], 0.06)
    ]
    C += [egg([0.62, 0.33, 0.06], [0.29, 0.19, 0.17], (0, 0, -24), 0.05)]  # thigh, knee forward and up
    C += [limb([[0.46, 0.42, 0.1, 0.1], [0.7, 0.36, 0.14, 0.12], [0.92, 0.2, 0.15, 0.085]], 0.05)]
    C += [
        limb([[0.92, 0.2, 0.15, 0.075], [1.08, 0.145, 0.16, 0.066], [1.16, 0.13, 0.17, 0.07]], 0.03),
        egg([1.14, 0.15, 0.17], [0.14, 0.08, 0.085], (0, 0, -8), 0.03),
    ]
    for z, x in ((0.115, 1.235), (0.15, 1.255), (0.19, 1.255), (0.225, 1.235)):
        C.append(egg([x - 0.005, 0.12, z], [0.05, 0.05, 0.024], (0, 0, 0), 0.012))
    # under it the other hind foot and the tail
    C += [
        limb([[0.35, 0.2, 0.18, 0.1], [0.6, 0.15, 0.26, 0.075], [0.78, 0.12, 0.28, 0.055]], 0.03),
        egg([0.8, 0.115, 0.28], [0.09, 0.05, 0.06], (0, 0, 0), 0.02),
    ]
    C += [limb([[0.85, 0.12, -0.12, 0.045], [1.1, 0.1, -0.05, 0.035], [1.22, 0.1, 0.02, 0.035]], 0.02)]
    C += [
        egg([-0.45, 0.5, 0.1], [0.2, 0.2, 0.13], (0, 0, -20), 0.06),
        egg([0.02, 0.36, 0.1], [0.24, 0.17, 0.11], (0, 0, -12), 0.08),
        egg([0.33, 0.42, 0.2], [0.08, 0.1, 0.05], (0, 0, -20), 0.07, cut=True),
    ]
    # chest, shoulders, fore legs and paws
    C += [egg([-0.72, 0.4, 0.1], [0.24, 0.34, 0.2], (0, 0, 0), 0.06)]
    C += [
        limb([[-0.6, 0.36, 0.17, 0.14], [-0.62, 0.17, 0.2, 0.1], [-0.8, 0.13, 0.22, 0.082], [-0.95, 0.12, 0.23, 0.075]], 0.04),
        egg([-1.0, 0.13, 0.235], [0.115, 0.078, 0.09], (0, 0, 0), 0.025),
    ]
    C += [
        limb([[-0.8, 0.3, -0.08, 0.13], [-0.92, 0.17, -0.08, 0.09], [-1.12, 0.145, -0.06, 0.078]], 0.04),
        egg([-1.2, 0.145, -0.05], [0.115, 0.08, 0.09], (0, 0, 0), 0.025),
    ]
    for x, z in ((-1.0, 0.235), (-1.2, -0.05)):
        for d in (-0.063, -0.021, 0.021, 0.063):
            C.append(egg([x - 0.09, 0.115 if x > -1.1 else 0.13, z + d], [0.052, 0.05, 0.024], (0, 0, 0), 0.012))
    # mane: the mass under the locks
    C += [
        egg([-0.69, 0.92, -0.02], [0.235, 0.3, 0.23], (0, 0, -14), 0.05),
        egg([-0.74, 0.6, 0.02], [0.2, 0.36, 0.23], (0, 0, 4), 0.06),
    ]
    # head, turned to the front and a little to his left: F forward, S to his right (viewer's left), in the plan
    S = 1.25
    a = math.radians(38)  # 0 looks to the right of the picture, 90 to the viewer
    f = (math.cos(a), math.sin(a))
    s = (math.sin(a), -math.cos(a))
    H = (-0.585, 0.955, 0.13)

    def h(fw, up, sd):
        return [
            round(H[0] + S * (f[0] * fw + s[0] * sd), 4),
            round(H[1] + S * up, 4),
            round(H[2] + S * (f[1] * fw + s[1] * sd), 4),
        ]

    def r(*v):
        return [round(S * x, 4) for x in v]

    yaw = -math.degrees(a)

    def T(t=0):
        return (0, yaw, t)

    C += [egg(h(0, 0.02, 0), r(0.15, 0.155, 0.15), T(), 0.03)]
    C += [egg(h(0.08, 0.075, 0), r(0.1, 0.065, 0.105), T(), 0.03)]
    C += [
        limb([h(0.09, 0.085, sd) + r(0.055), h(0.2, 0.05, sd * 0.9) + r(0.045), h(0.3, -0.025, sd * 0.8) + r(0.042)], 0.03)
        for sd in (-0.032, 0.032)
    ]
    C += [egg(h(0.09, -0.045, sd), r(0.1, 0.09, 0.045), T(), 0.07) for sd in (-0.085, 0.085)]
    C += [egg(h(0.2, -0.055, sd), r(0.1, 0.062, 0.04), T(), 0.05) for sd in (-0.055, 0.055)]
    C += [egg(h(0.275, -0.092, sd), r(0.085, 0.066, 0.062), T(-6), 0.045) for sd in (-0.042, 0.042)]
    C += [egg(h(0.338, -0.036, 0), r(0.034, 0.03, 0.052), T(), 0.012)]
    C += [limb([h(0.03, -0.12, sd) + r(0.06), h(0.24, -0.195, sd * 0.3) + r(0.05)], 0.03) for sd in (-0.09, 0.09)]
    C += [egg(h(0.265, -0.2, 0), r(0.066, 0.046, 0.066), T(), 0.02)]
    C += [
        limb(
            [
                h(0.13, -0.205, -0.122) + [0.012],
                h(0.25, -0.165, -0.108) + [0.014],
                h(0.36, -0.146, -0.02) + [0.012],
                h(0.36, -0.146, 0.02) + [0.012],
                h(0.25, -0.165, 0.108) + [0.014],
                h(0.13, -0.205, 0.122) + [0.012],
            ],
            0.014,
            cut=True,
        )
    ]
    C += [limb([h(0.352, -0.055, 0) + [0.006], h(0.365, -0.135, 0) + [0.007]], 0.012, cut=True)]
    C += [egg(h(0.178, 0.04, sd), r(0.036, 0.024, 0.03), T(), 0.02, cut=True) for sd in (-0.088, 0.088)]
    C += [egg(h(0.158, 0.038, sd), r(0.024, 0.018, 0.022), T(), 0.004) for sd in (-0.08, 0.08)]
    C += [
        limb([h(0.2, 0.075, sd * 0.5) + r(0.018), h(0.18, 0.078, sd) + r(0.02), h(0.12, 0.055, sd * 1.35) + r(0.014)], 0.02)
        for sd in (-0.08, 0.08)
    ]
    C += [egg(h(0.366, -0.04, sd), [0.012, 0.01, 0.014], T(), 0.006, cut=True) for sd in (-0.022, 0.022)]
    C += [
        egg(h(-0.03, 0.16, -0.125), r(0.045, 0.05, 0.03), T(), 0.02),
        egg(h(-0.03, 0.17, 0.12), r(0.04, 0.05, 0.035), T(), 0.02),
    ]

    # locks: each from the parting down, thick in the middle and pointed below
    def lock(pts, r):
        q = smooth_line(pts, 3)
        n = len(q) - 1
        C.append(
            limb(
                [
                    [
                        *[round(v, 4) for v in p],
                        round(
                            r
                            * (
                                0.45 + 0.55 * math.sin(math.pi * min(1, (i / n) * 0.95 + 0.12)) ** 0.7
                                if i < n * 0.6
                                else max(0.16, 1 - ((i / n - 0.6) / 0.4) ** 1.5 * 0.86)
                            ),
                            4,
                        ),
                    ]
                    for i, p in enumerate(q)
                ],
                0.014,
            )
        )

    random.seed(4)  # the same locks at every build

    # The mane parts on the crown and falls round the head. Rows from the face outwards; each lock [angle round the head, start, end].
    def ring(ang, y, out):
        # the mane's own outline in plan: an oval round the neck, wider low down
        cx, cz = -0.72 + 0.06 * (y - 0.7), 0.0
        return (round(cx + math.cos(ang) * out * 1.02, 4), y, round(cz + math.sin(ang) * out, 4))

    def fall(deg, y0, y1, o0, o1, r, w=0.075):
        a0 = math.radians(deg)
        n = 6
        j = random.uniform(-1, 1)
        r *= random.uniform(0.62, 1.0)
        y0 += random.uniform(-0.05, 0.05)
        y1 += random.uniform(-0.06, 0.06)
        o0 *= 1
        o1 *= random.uniform(0.95, 1.07)
        lock(
            [
                ring(
                    a0 + w * math.sin(k * 1.7 + j * 3),
                    y0 + (y1 - y0) * k / (n - 1),
                    o0 + (o1 - o0) * math.sin(math.pi / 2 * min(1, k / (n - 1) * 1.5)),
                )
                for k in range(n)
            ],
            r,
        )

    # deg: 90 to the viewer, 180 to the left of the picture, 270 behind
    for i, d in enumerate(range(100, 400, 9)):
        fall(d, 1.15, 0.62 + 0.05 * (i % 2), 0.12, 0.27, 0.04)
    for i, d in enumerate(range(88, 352, 9)):
        fall(d, 0.88, 0.36 + 0.06 * (i % 3), 0.23, 0.27, 0.042)
    for i, d in enumerate(range(46, 215, 9)):
        fall(d, 0.64, 0.2 + 0.06 * (i % 2), 0.21, 0.275, 0.04)
    for i, d in enumerate(range(30, 130, 9)):
        fall(d, 0.74, 0.42 + 0.05 * (i % 2), 0.19, 0.27, 0.038)
    # round the face, near side and far side
    lock([(-0.7, 1.2, 0.1), (-0.71, 1.08, 0.22), (-0.665, 0.93, 0.29), (-0.63, 0.78, 0.3), (-0.62, 0.62, 0.29)], 0.042)
    lock([(-0.6, 1.24, 0.02), (-0.64, 1.17, 0.16), (-0.68, 1.02, 0.25), (-0.69, 0.85, 0.31), (-0.67, 0.68, 0.32)], 0.04)
    lock([(-0.62, 1.2, -0.1), (-0.5, 1.16, -0.1), (-0.4, 1.02, -0.1), (-0.33, 0.85, -0.09), (-0.3, 0.66, -0.08)], 0.045)
    lock([(-0.58, 1.22, -0.04), (-0.44, 1.14, -0.06), (-0.35, 0.98, -0.07), (-0.3, 0.8, -0.06), (-0.25, 0.62, -0.08)], 0.04)
    # tuft on the crown, beard
    lock([(-0.72, 1.17, -0.02), (-0.64, 1.235, 0.02), (-0.56, 1.235, 0.07), (-0.5, 1.18, 0.1)], 0.042)
    lock([(-0.7, 1.16, 0.06), (-0.62, 1.21, 0.1), (-0.55, 1.18, 0.15)], 0.036)
    for x, z, l in ((-0.5, 0.27, 0.3), (-0.44, 0.27, 0.34), (-0.38, 0.24, 0.3), (-0.35, 0.18, 0.32), (-0.55, 0.29, 0.36)):
        lock([(x, 0.79, z - 0.02), (x - 0.012, 0.7, z + 0.01), (x + 0.01, 0.6, z), (x, 0.79 - l, z - 0.03)], 0.036)
    C += [block(at=[0.0, 0.05, 0.02], half=[1.27, 0.05, 0.36], round=0.012, blend=0.004)]
    return C


def build(spec: dict):
    return carving.build({**spec, "carving": lumps()})
