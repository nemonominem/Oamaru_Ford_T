"""A walk with feet that stay where they are put (C-163), for a figure who is seen going somewhere under her or his own steam.

The clip `walk` of figure.py swings the joints by the clock and has no stride, so the game cannot match it to the ground covered.
This one is built the other way round, from the path of each foot: it lands on the heel, rolls flat, stands still on the ground
while the body passes over it, leaves over the ball, and swings forward. Hip and knee follow from where the ankle is. The stride
goes into the model (`gait`, src/sim/gait.ts) and the game advances the clip by distance.

Lengths are for a figure of 1.72 m and scale with it; the sagittal plane is z (forward) and y (up).
"""

from __future__ import annotations

import math

from mathutils import Vector

from . import rig

FRAMES = 32  # each one a pose worked out from the feet: between two poses further apart than this a planted foot jitters
DUTY = 0.62  # share of the round a foot is on the ground
HEEL, BALL = -0.045, 0.10  # from the ankle, forward: what the foot rolls over
LAND, LEAVE = math.radians(-16), math.radians(34)  # pitch of the foot when it lands (toes up) and leaves (heel up)
FLAT_FROM, FLAT_TO = 0.14, 0.58  # shares of the time on the ground
LIFT = 0.045  # how far the ankle clears its resting height half way through the swing, beyond what the pitch gives
KNEE_SOFT = 0.997  # of the leg's length: never quite straight


def _smooth(t: float) -> float:
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


class Walk:
    def __init__(self, arm, sy: float, stride_m: float, arms_out: float):
        self.sy, self.stride, self.arms_out = sy, stride_m, arms_out
        self.legs = {}
        for side in ("L", "R"):
            hip, knee, ankle = (rig.b2g(arm.data.bones[f"{b}_{side}"].head_local) for b in ("thigh", "shin", "foot"))
            self.legs[side] = [Vector((p.z, p.y)) for p in (hip, knee, ankle)]
        self.drops = [self.drop(i / FRAMES) for i in range(FRAMES)]

    def ankle(self, side: str, p: float) -> tuple[Vector, float]:
        """Where the ankle is at `p` of its own round (0: the heel lands) with the body standing still, and the pitch of the foot."""
        sy, rest = self.sy, self.legs[side][2]
        travel = self.stride * DUTY

        def rolled(pivot: float, pitch: float, foot_z: float) -> Vector:
            """The ankle over a point of the sole that rests on the ground."""
            arm_z, arm_y = -pivot * sy, rest.y
            c, s = math.cos(pitch), math.sin(pitch)
            return Vector((foot_z + pivot * sy + arm_z * c + arm_y * s, arm_y * c - arm_z * s))

        def ground(u: float) -> tuple[Vector, float]:
            z = rest.x + travel * (0.5 - u)
            if u < FLAT_FROM:
                pitch = LAND * (1 - _smooth(u / FLAT_FROM))
                return rolled(HEEL, pitch, z), pitch
            pitch = LEAVE * max(0.0, (u - FLAT_TO) / (1 - FLAT_TO)) ** 1.6
            return rolled(BALL, pitch, z), pitch

        if p < DUTY:
            return ground(p / DUTY)
        u = (p - DUTY) / (1 - DUTY)
        (a, pa), (b, pb) = ground(1.0), ground(0.0)
        at = a.lerp(b, _smooth(u))
        at.y += LIFT * sy * math.sin(math.pi * u) ** 2
        return at, pa + (pb - pa) * _smooth(u * 1.15)

    def reach(self, side: str) -> float:
        hip, knee, ankle = self.legs[side]
        return ((knee - hip).length + (ankle - knee).length) * KNEE_SOFT

    def drop(self, ph: float) -> float:
        """How far the body sinks so that both feet reach the ground: a walk's rise and fall."""
        low = 0.0
        for side, off in (("L", 0.0), ("R", 0.5)):
            p = (ph + off) % 1.0
            at, _ = self.ankle(side, p)
            hip = self.legs[side][0]
            low = max(low, hip.y - at.y - math.sqrt(self.reach(side) ** 2 - (at.x - hip.x) ** 2))
        return low

    def leg(self, side: str, p: float, drop: float) -> dict:
        hip, knee, ankle = self.legs[side]
        at, pitch = self.ankle(side, p)
        top = hip - Vector((0, drop))
        a, b, d = (knee - hip).length, (ankle - knee).length, min((at - top).length, self.reach(side) / KNEE_SOFT * 0.9999)
        lean = lambda v: math.atan2(v.x, -v.y)  # from straight down, forward
        thigh = lean(at - top) + math.acos((a * a + d * d - b * b) / (2 * a * d))  # the knee goes forward
        joint = top + Vector((math.sin(thigh), -math.cos(thigh))) * a
        shin = lean(at - joint)
        turn_thigh, turn_shin = thigh - lean(knee - hip), shin - lean(ankle - knee)
        X = (1, 0, 0)
        return {f"thigh_{side}": [(X, -turn_thigh)], f"shin_{side}": [(X, turn_thigh - turn_shin)], f"foot_{side}": [(X, turn_shin + pitch)]}

    def __call__(self, ph: float):
        X, Y, Z, D = (1, 0, 0), (0, 1, 0), (0, 0, 1), rig.deg
        drop = self.drop(ph)
        pose = {**self.leg("L", ph, drop), **self.leg("R", (ph + 0.5) % 1.0, drop)}
        a = math.cos(2 * math.pi * ph)  # 1: the left foot is in front
        swing = 14 * self.stride / (1.1 * self.sy)
        pose.update({
            "upperarm_L": [(X, D(swing) * a), (Z, D(4 + self.arms_out))], "upperarm_R": [(X, D(-swing) * a), (Z, D(-4 - self.arms_out))],
            "forearm_L": [(X, D(-14) - D(8) * max(0.0, -a))], "forearm_R": [(X, D(-14) - D(8) * max(0.0, a))],
            "spine": [(Y, D(-3) * a)], "chest": [(Y, D(5) * a), (X, D(2))], "head": [(Y, D(-2) * a)],
        })
        return pose, (0, -drop, 0)


def add(arm, sy: float, stride_m: float, arms_out: float = 0.0) -> None:
    """The clip `walk`, and the stride by which the game plays it. stride_m: ground covered in one round of two steps."""
    walk = Walk(arm, sy, stride_m, arms_out)
    rig.add_clip(arm, "walk", rig.cycle(FRAMES, FRAMES, walk), "root")
    arm["gait"] = {"walk": {"strideM": round(stride_m, 4), "duty": DUTY, "bodyDropM": round(max(walk.drops), 4)}}
    print(f"walk: stride {stride_m} m, the body rises and falls {(max(walk.drops) - min(walk.drops)) * 1000:.0f} mm")
