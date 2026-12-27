"""The marble trophy on the frieze of the Troopers' Memorial, front and rear (H-158), as a list of lumps for carving.py.

Two shields under an imperial crown, a magazine rifle on either side "entwined with foliage" (Otago Witness, 8 February 1905); places
read off Waitaki 100658, metres from the foot of the frieze, in its middle: x to the right, y up, z out of the stone. It hangs over the
cap below. Guess: which shield is which (Great Britain's on the left), the leaves one by one, how far it stands out.
"""

from __future__ import annotations

import math

from .carving import block, egg, limb, smooth_line

OUT = 0.1  # the cap below stands out this far, and the trophy lies in front of it


def shield(side: int) -> list[dict]:
    """Upright, pointed below, leaning a little outwards; raised rim and its charges."""
    x, lean = side * 0.112, side * -8
    c, s = math.cos(math.radians(lean)), math.sin(math.radians(lean))

    def at(u, v, z):
        return [x + u * c - v * s, 0.08 + u * s + v * c, z]

    rim = [(-0.1, 0.12), (0, 0.135), (0.1, 0.12), (0.1, 0.0), (0.075, -0.075), (0, -0.14), (-0.075, -0.075), (-0.1, 0.0), (-0.1, 0.12)]
    out = [
        block(at(0, 0.05, OUT), (0.095, 0.075, 0.03), (0, 0, lean), 0.012, 0.01),
        egg(at(0, -0.02, OUT), (0.092, 0.115, 0.032), (0, 0, lean), 0.01),
    ]
    out += [limb([(*at(u, v, OUT + 0.028), 0.009) for u, v in rim], 0.004)]
    if side < 0:  # quarters
        out += [
            limb([(*at(0, 0.12, OUT + 0.03), 0.005), (*at(0, -0.12, OUT + 0.03), 0.005)], 0.003),
            limb([(*at(-0.09, 0.02, OUT + 0.032), 0.005), (*at(0.09, 0.02, OUT + 0.032), 0.005)], 0.003),
        ]
        out += [
            egg(at(u, v, OUT + 0.032), (0.028, 0.022, 0.012), blend=0.006)
            for u, v in ((-0.05, 0.075), (0.05, 0.075), (-0.042, -0.035), (0.042, -0.035))
        ]
    else:  # the four stars of the Southern Cross
        out += [egg(at(u, v, OUT + 0.032), (0.018, 0.018, 0.012), blend=0.005) for u, v in ((0, 0.085), (-0.05, 0.03), (0.05, 0.045), (0, -0.07))]
    return out


def rifle(side: int) -> list[dict]:
    """Butt low beside the shields, muzzle up and out."""
    a, b = (side * 0.2, -0.045), (side * 0.84, 0.2)

    def on(t, r, lift=0.0, z=0.035):
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + lift, OUT + z, r)

    return [
        limb([on(0, 0.034, -0.008), on(0.12, 0.026), on(0.22, 0.02, 0.004), on(0.45, 0.02, 0.004), on(0.75, 0.014, 0.004)], 0.006),
        limb([on(0.3, 0.01, 0.014), on(1, 0.009, 0.006)], 0.004),
        limb([on(0.24, 0.007, -0.012), on(0.28, 0.007, -0.04), on(0.36, 0.007, -0.03)], 0.004),
        egg(on(0.33, 0, 0.022, 0.05)[:3], (0.013, 0.013, 0.013), blend=0.003),
    ]


def leaf(x: float, y: float, turn: float, long: float, z: float) -> list[dict]:
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    tip = (x + c * long, y + s * long)
    mid = (x + c * long * 0.5, y + s * long * 0.5)
    return [
        egg((mid[0], mid[1], z), (long * 0.52, long * 0.24, 0.022), (0, 0, turn), 0.004),
        limb([(x, y, z + 0.017, 0.0035), (tip[0], tip[1], z + 0.012, 0.003)], 0.002, cut=True),
    ]


def lumps() -> list[dict]:
    out: list[dict] = []
    for side in (-1, 1):
        # A branch below the rifle and one above it, leaves on both sides.
        for path, n in ((((0.1, -0.07), (0.3, -0.06), (0.52, 0.0), (0.66, 0.08)), 6), (((0.2, 0.05), (0.36, 0.14), (0.52, 0.19), (0.62, 0.2)), 5)):
            line = smooth_line([(side * x, y, OUT) for x, y in path], 6)
            out += [limb([(*p, 0.008) for p in line], 0.004)]
            # The mass of the foliage, which the leaves lie on: in the stone it is one piece with them.
            out += [limb([(p[0], p[1], OUT - 0.035, 0.045) for p in line], 0.02)]
            for i in range(n):
                p, q = line[round(i * (len(line) - 2) / (n - 1))], line[round(i * (len(line) - 2) / (n - 1)) + 1]
                run = math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
                for off in (-48, 48):
                    out += leaf(p[0], p[1], run + off, 0.13, OUT + 0.008 + 0.004 * (i % 2))
        out += rifle(side)
        out += shield(side)
    # The crown: circlet, two arches seen from the front, orb and cross.
    y = 0.225
    out += [block((0, y, OUT), (0.085, 0.013, 0.04), blend=0.004), egg((0, y + 0.045, OUT - 0.01), (0.07, 0.045, 0.035), blend=0.004)]
    out += [
        limb(
            [
                (-0.082, y, OUT + 0.03, 0.009),
                (-0.088, y + 0.045, OUT + 0.03, 0.01),
                (-0.04, y + 0.085, OUT + 0.03, 0.009),
                (0, y + 0.075, OUT + 0.03, 0.009),
                (0.04, y + 0.085, OUT + 0.03, 0.009),
                (0.088, y + 0.045, OUT + 0.03, 0.01),
                (0.082, y, OUT + 0.03, 0.009),
            ],
            0.004,
        )
    ]
    out += [
        limb([(0, y, OUT + 0.045, 0.009), (0, y + 0.05, OUT + 0.04, 0.009), (0, y + 0.08, OUT + 0.02, 0.009)], 0.004),
        egg((0, y + 0.1, OUT + 0.02), (0.017, 0.017, 0.017), blend=0.003),
    ]
    # A tie of ribbon under the shields, and the ground that holds everything to the frieze.
    out += [limb([(-0.07, -0.1, OUT + 0.01, 0.014), (0, -0.075, OUT + 0.03, 0.016), (0.07, -0.1, OUT + 0.01, 0.014)], 0.006)]
    out += [block((0, 0.1, OUT / 2 - 0.02), (0.4, 0.085, OUT / 2 + 0.02), blend=0.01), block((0, 0.12, 0.03), (0.62, 0.05, 0.05), blend=0.01)]
    return out
