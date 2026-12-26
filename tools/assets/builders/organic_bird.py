"""Organic route for birds that walk (C-181): a goose, a kiwi, from a generated SOURCE mesh (fur_prep.py --coat feathers).

A bird is a stiff body on two legs with a long neck, so the skeleton is a table read off the source's own side view (BIRDS), not a
measurement, and the skin follows by rule, not by bone heat: feathers over the thigh and the breast belong to the body.

  root, body, neck1..3, head, tail, leg_{L,R}_{upper,lower,foot}, and with wings: wing_{L,R}_{arm,hand}

The legs hang on the root and the body rolls over them: that is a goose's waddle, and the feet stay where they are put.
`body` sits low between the legs, so the roll also carries the weight over the bearing foot.

Wings: a standing bird's are closed, one surface with its back. The open ones are made here (_add_wings), wear the strip that
fur_prep.py --wings painted, and lie folded INSIDE the body until a clip opens them. A bone `closed` draws the closed ones in while the
open ones are out, or the bird would have four.

Clips: idle, walk, run (neck out, and wings if it has any); with wings also flap (stands and beats them), with `probe` also
probe (feels about in the ground with its bill, and looks up).
Spec block: "organic": {"kind": "bird", "bird": "goose", "height": 0.66, "targetTriangles": 5200}
"""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Vector

from . import rig
from .organic import _b2g, finish, prepare

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

# One row per bird. Places are (height, forward) in shares of the standing height, forward from the middle between hind toe and toe
# tips; `side` is how far the leg stands from the middle.
#   neck          the joints from the breast up to the poll, then the tip of the beak
#   neck_blend    half of the stretch over which one joint hands over to the next
#   leg           hip, hock, ankle, toe tips
#   thigh         feathers this near the hip-hock line go with the leg (all, none), below these heights (all, none)
#   tail          None, or: root and tip, and the stretch over which it takes over
#   crouch        how far the body sinks in each gait: the legs stand nearly straight
#   stride        ground covered per cycle, x height; duty: share of it that a foot is down; lift of the swinging foot
#   waddle        degrees: roll over the bearing foot, turn with the stride
#   neck_out      degrees at neck1..3 and head when it runs
#   probe         None, or: degrees at the body, neck1..3 and head that bring the tip of the bill to the ground
#   wings         None, or: shoulder (side, height, forward), arm and hand length, width at the shoulder, wrist and tip,
#                 thickness at the shoulder, wrist and tip, and how far the shoulder moves when they open (side, height, forward)
#   closed        the closed wings on the back: where the bone sits, their lower edge as (forward, height), front to back, the stretch
#                 over which they take over, and what they are drawn in to (side, height, forward)
BIRDS = {
    "goose": {
        "body": (0.12, -0.05),
        "neck": ((0.616, 0.212), (0.725, 0.186), (0.832, 0.182), (0.919, 0.222), (0.883, 0.485)),
        "neck_blend": 0.05,
        "leg": ((0.337, -0.07), (0.180, -0.085), (0.044, -0.077), (0.004, 0.129)), "side": (0.115, 0.125, 0.127),
        "thigh": ((0.055, 0.10), (0.20, 0.31)),
        "tail": ((0.368, -0.404), (0.327, -0.677), 0.10),
        "gaits": {
            "walk": {"stride": 0.36, "duty": 0.62, "lift": 0.09, "crouch": 0.035, "waddle": (5.0, 4.0), "maxHz": 3.0},
            "run": {"stride": 0.62, "duty": 0.42, "lift": 0.13, "crouch": 0.045, "waddle": (4.0, 3.0), "maxHz": 5.5},
        },
        "neck_out": (30, 28, -20, -32),
        "probe": None,
        "wings": {"shoulder": (0.105, 0.44, 0.09), "arm": 0.38, "hand": 0.46, "chord": (0.27, 0.25, 0.05), "strip": 0.16, "picture": 768,
                  "thick": (0.050, 0.026, 0.004), "rise": (-0.04, 0.10, 0.01)},
        "closed": {"at": (0.36, -0.05), "edge": ((0.17, 0.60), (0.12, 0.47), (0.0, 0.40), (-0.2, 0.34), (-0.7, 0.30)), "over": 0.05, "to": (0.74, 0.90, 0.95)},
    },
    "kiwi": {
        "body": (0.20, -0.10),
        "neck": ((0.737, 0.29), (0.80, 0.38), (0.83, 0.434), (0.83, 0.487), (0.453, 1.0)),
        "neck_blend": 0.045,
        "leg": ((0.42, -0.066), (0.21, -0.137), (0.053, -0.07), (0.01, 0.158)), "side": (0.14, 0.147, 0.17),
        "thigh": ((0.07, 0.13), (0.22, 0.36)),
        "tail": None,
        "gaits": {
            "walk": {"stride": 0.50, "duty": 0.62, "lift": 0.10, "crouch": 0.04, "waddle": (3.0, 4.0), "maxHz": 3.0},
            "run": {"stride": 0.85, "duty": 0.40, "lift": 0.11, "crouch": 0.05, "waddle": (3.0, 5.0), "maxHz": 8.0},
        },
        "neck_out": (12, 4, 0, -14),
        "probe": (22, 5, 0, 0, 0),
        "wings": None,
    },
}
DROOP = 38  # degrees the toes hang while a foot swings
HEEL = 0.3  # the last share of the time on the ground in which the heel comes up
HEEL_UP = 24  # degrees
KEYS = 24
WALK_FRAMES = 24
FLAP_KEYS, FLAP_FRAMES = 32, 96


def _smooth(x: float, lo: float, hi: float) -> float:
    t = min(1.0, max(0.0, (x - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)


def _place(p, h: float, side: float = 0.0) -> Vector:
    return Vector((side * h, p[0] * h, p[1] * h))


def _bones(B: dict, h: float) -> list:
    neck = [_place(p, h) for p in B["neck"]]
    body = _place(B["body"], h)
    out = [("root", None, (0, 0, 0), (0, 0, 0.2 * h)), ("body", "root", tuple(body), tuple(neck[0]))]
    for k, name in enumerate(("neck1", "neck2", "neck3", "head")):
        out.append((name, "body" if k == 0 else out[-1][0], tuple(neck[k]), tuple(neck[k + 1])))
    if B["tail"]:
        out.append(("tail", "body", tuple(_place(B["tail"][0], h)), tuple(_place(B["tail"][1], h))))
    for s, sign in (("L", 1), ("R", -1)):
        hip, hock, ankle, toes = (_place(p, h, sign * x) for p, x in zip(B["leg"], (*B["side"], B["side"][2])))
        out += [(f"leg_{s}_upper", "root", tuple(hip), tuple(hock)), (f"leg_{s}_lower", f"leg_{s}_upper", tuple(hock), tuple(ankle)),
                (f"leg_{s}_foot", f"leg_{s}_lower", tuple(ankle), tuple(toes))]
        if B["wings"]:
            W = B["wings"]
            if s == "L":
                at = _place(B["closed"]["at"], h)
                out.append(("closed", "body", tuple(at), tuple(at + Vector((0, 0, -0.2 * h)))))
            shoulder = Vector((sign * W["shoulder"][0] * h, W["shoulder"][1] * h, W["shoulder"][2] * h))
            wrist = shoulder + Vector((0, 0, -W["arm"] * h))
            out += [(f"wing_{s}_arm", "body", tuple(shoulder), tuple(wrist)),
                    (f"wing_{s}_hand", f"wing_{s}_arm", tuple(wrist), tuple(wrist + Vector((0, 0, W["hand"] * h))))]
    return out


def _weights(B: dict, h: float, p: Vector) -> dict:
    """Which bones a point of the source follows."""
    w: dict[str, float] = {}
    # Legs: below the hock all of it, above it only the feathers round the thigh.
    s = "L" if p.x > 0 else "R"
    hip, hock, ankle = (_place(q, h, math.copysign(x, p.x)) for q, x in zip(B["leg"], B["side"]))
    (near, far), (low, high) = B["thigh"]
    axis = hock - hip
    t = min(1.0, max(0.0, (p - hip).dot(axis) / axis.length_squared))
    beside = 1.0 if p.y < hock.y else 1 - _smooth((p - (hip + axis * t)).length, near * h, far * h)
    leg = beside * (1 - _smooth(p.y, low * h, high * h))
    if leg > 0:
        lower = 1 - _smooth(p.y, hock.y - 0.02 * h, hock.y + 0.025 * h)
        foot = 1 - _smooth(p.y, ankle.y - 0.012 * h, ankle.y + 0.018 * h)
        foot = max(foot, _smooth(p.z, ankle.z + 0.05 * h, ankle.z + 0.08 * h)) if p.y < hock.y else 0.0
        w[f"leg_{s}_upper"], w[f"leg_{s}_lower"], w[f"leg_{s}_foot"] = leg * (1 - lower), leg * lower * (1 - foot), leg * lower * foot
    rest = 1 - leg
    # Neck: how far along its line the nearest point lies.
    line = [_place(q, h) for q in B["neck"]]
    best, along, run = 1e9, 0.0, 0.0
    ends = [0.0]
    for a, b in zip(line, line[1:]):
        d = b - a
        t = (Vector((0, p.y, p.z)) - a).dot(d) / d.length_squared
        t = min(1.0, max(0.0 if run else -9.0, t))
        off = (Vector((0, p.y, p.z)) - (a + d * t)).length
        if off < best:
            best, along = off, run + t * d.length
        run += d.length
        ends.append(run)
    blend = B["neck_blend"] * h
    # The back lies level with the foot of the neck, and is none of it: a stooping neck would lift it into a hump.
    before = _smooth(p.z, (B["neck"][0][1] - 0.19) * h, (B["neck"][0][1] - 0.10) * h)
    past = [before * _smooth(along, e - blend, e + blend) for e in ends[:4]]
    tail = 0.0
    if B["tail"]:
        root, _, over = B["tail"]
        tail = 1 - _smooth(p.z, (root[1] - over) * h, root[1] * h)
    w["body"] = rest * (1 - past[0]) * (1 - tail)
    w["tail"] = rest * (1 - past[0]) * tail
    if B["wings"]:
        C = B["closed"]
        edge = [(z * h, y * h) for z, y in C["edge"]]
        z = min(edge[0][0], max(edge[-1][0], p.z))
        low = next(y0 + (y1 - y0) * (z - z0) / (z1 - z0) for (z0, y0), (z1, y1) in zip(edge, edge[1:]) if z1 <= z <= z0)
        w["closed"] = w["body"] * _smooth(p.y, low, low + C["over"] * h)
        w["body"] -= w["closed"]
    for k, name in enumerate(("neck1", "neck2", "neck3", "head")):
        w[name] = rest * (past[k] - (past[k + 1] if k < 3 else 0.0)) if k == 0 or past[k] else 0.0
    w = {n: max(0.0, x) for n, x in w.items()}
    kept = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    total = sum(x for _, x in kept)
    return {n: x / total for n, x in kept if x > 1e-4}


# Open to folded, left side: the arm turns back along the body; the hand turns over and comes forward again.
ARM_IN = Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0)))
HAND_IN = Matrix(((0, 0, 1), (0, -1, 0), (1, 0, 0)))
OTHER_SIDE = Matrix.Diagonal((-1, 1, 1))


def _folded(sign: int) -> tuple[Matrix, Matrix]:
    return (ARM_IN, HAND_IN) if sign > 0 else (OTHER_SIDE @ ARM_IN @ OTHER_SIDE, OTHER_SIDE @ HAND_IN @ OTHER_SIDE)


def _add_wings(obj, B: dict, h: float) -> None:
    """Two open wings, each an upper and an under side, put where they lie when folded, joined to the bird."""
    W = B["wings"]
    span, wrist_at = W["arm"] + W["hand"], W["arm"] / (W["arm"] + W["hand"])
    c0, c1, c2 = W["chord"]
    t0, t1, t2 = W["thick"]
    steps = 18
    chordwise = (0.0, 0.07, 0.28, 0.62, 1.0)  # close together at the round leading edge
    across = len(chordwise) - 1
    edge = 3.0 / W["picture"]  # stay clear of the strip's rim
    top = W["strip"] - 9.0 / W["picture"]
    verts, faces, uvs, groups = [], [], [], []
    for sign in (1, -1):
        shoulder = Vector((sign * W["shoulder"][0], W["shoulder"][1], W["shoulder"][2])) * h
        arm_in, hand_in = _folded(sign)
        wrist = shoulder + Vector((sign * W["arm"] * h, 0, 0))
        wrist_in = shoulder + arm_in @ (wrist - shoulder)
        for under in (False, True):
            first = len(verts)
            for i in range(steps + 1):
                s = i / steps
                lead = 0.05 * math.sin(math.pi * min(1.0, s / wrist_at) * 0.5) - 0.17 * max(0.0, (s - wrist_at) / (1 - wrist_at)) ** 2
                chord = c0 + (c1 - c0) * s / wrist_at if s < wrist_at else c1 + (c2 - c1) * ((s - wrist_at) / (1 - wrist_at)) ** 1.6
                if s > 0.64 and i % 2:
                    chord *= 0.88 - 0.5 * (s - 0.64)  # the gaps between the long feathers of the hand
                thick = t0 + (t1 - t0) * s / wrist_at if s < wrist_at else t1 + (t2 - t1) * ((s - wrist_at) / (1 - wrist_at)) ** 0.6
                for k, v in enumerate(chordwise):
                    arch = 0.030 * math.sin(math.pi * v**0.7) * (1 - 0.6 * s)
                    # Flesh and bone in front, feathers thin as a leaf behind.
                    arch += thick * 2.6 * math.sqrt(v) * (1 - v) * (-0.35 if under else 0.65)
                    p = Vector((sign * s * span, arch, lead - v * chord)) * h + shoulder
                    if s <= wrist_at + 1e-6:
                        p = shoulder + arm_in @ (p - shoulder)
                    else:
                        p = wrist_in + hand_in @ (p - wrist)
                    verts.append(rig.g2b(p))
                    uvs.append(((0.5 if under else 0.0) + edge + s * (0.5 - 2 * edge), edge + (1 - v) * (top - edge)))
                    # No blend at the wrist: the two lie folded on each other, half a turn apart, and nothing between them is right.
                    groups.append((("L" if sign > 0 else "R"), float(s > wrist_at + 1e-6)))
            for i in range(steps):
                for k in range(across):
                    a = first + i * (across + 1) + k
                    quad = (a, a + 1, a + across + 2, a + across + 1)
                    # Folding is a turn, so it keeps the side a face looks to.
                    faces.append(quad if (sign > 0) == under else quad[::-1])
    me = bpy.data.meshes.new("wings")
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name=obj.data.uv_layers.active.name)
    for loop in me.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    me.materials.append(obj.data.materials[0])
    for poly in me.polygons:
        poly.use_smooth = True
    wings = bpy.data.objects.new("wings", me)
    bpy.context.scene.collection.objects.link(wings)
    for i, (s, hand) in enumerate(groups):
        for name, x in ((f"wing_{s}_arm", 1 - hand), (f"wing_{s}_hand", hand)):
            if x > 1e-4:
                (wings.vertex_groups.get(name) or wings.vertex_groups.new(name=name)).add([i], x, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    wings.select_set(True)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.join()


def _turn(m: Matrix) -> list:
    axis, angle = m.to_quaternion().to_axis_angle()
    return [(tuple(axis), angle)]


def _wing_pose(B: dict, h: float, open_: float, beat: float, drag: float) -> dict:
    """`open_` 0 folded .. 1 spread; `beat` degrees the arm is raised, `drag` the hand against it."""
    out = {}
    if not B["wings"] or open_ <= 0:
        return out
    out["closed"] = [("scale", tuple(1 + (f - 1) * open_ for f in B["closed"]["to"]))]
    side, up, forward = (x * h * open_ for x in B["wings"]["rise"])
    for s, sign in (("L", 1), ("R", -1)):
        arm_in, hand_in = _folded(sign)
        turn = lambda degrees, axis: Matrix.Rotation(sign * math.radians(degrees), 3, axis)
        # Half open, the arm points back and out and the hand comes over the top of it. Spread, a running bird still holds them a little back.
        arm = turn(beat * open_, "Z") @ turn(90 + (12 - 90) * open_, "Y")
        hand = turn(180 * (1 - open_) + drag * open_, "Z")
        out[f"wing_{s}_arm"] = [*_turn(arm @ arm_in.inverted()), ("move", (sign * side, up, forward))]
        out[f"wing_{s}_hand"] = _turn(arm_in @ hand @ hand_in.inverted())
    return out


def _side_angle(v) -> float:
    return math.atan2(v.y, v.z)


def _leg_pose(B: dict, h: float, gait: dict, p: float, sunk: float) -> tuple[list, Vector, bool]:
    """Turns of upper, lower and foot `p` of a cycle after the foot landed, for a hip that has sunk by `sunk`; also where the toe tips
    must be and whether they bear."""
    hip, hock, ankle, toes = (_place(q, h) for q in B["leg"])
    travel = gait["stride"] * gait["duty"] * h
    middle = toes.z + (hip.z - ankle.z) * 0.5
    duty = gait["duty"]
    if p < duty:
        u = p / duty
        up = math.radians(HEEL_UP) * _smooth(u, 1 - HEEL, 1.0)
        toe = Vector((0, toes.y, middle + travel / 2 - u * travel))
    else:
        u = (p - duty) / (1 - duty)
        ease = u * u * (3 - 2 * u)
        up = math.radians(HEEL_UP) * (1 - _smooth(u, 0, 0.25)) + math.radians(DROOP) * math.sin(math.pi * min(1.0, u / 0.85)) ** 1.5 * (u < 0.85)
        toe = Vector((0, toes.y + gait["lift"] * h * math.sin(math.pi * u) ** 1.2, middle - travel / 2 + ease * travel))
    back = ankle - toes
    c, s = math.cos(up), math.sin(up)
    # The heel rises about the toe tips.
    want = toe + Vector((0, back.y * c - back.z * s, back.y * s + back.z * c)) + Vector((0, sunk, 0))
    a, b = math.hypot(*(hock - hip).yz), math.hypot(*(ankle - hock).yz)
    reach = want - Vector((0, hip.y, hip.z))
    far = math.hypot(reach.y, reach.z)
    if far < abs(a - b) * 1.05:
        raise RuntimeError(f"a foot comes within {far:.3f} m of the hip at {p:.2f} of its stride: less lift or crouch")
    if far > (a + b) * 0.9995:
        raise RuntimeError(f"a leg {a + b:.3f} m long cannot reach {far:.3f} m at {p:.2f} of its stride: more crouch or a shorter stride")
    bend = math.acos((a * a + far * far - b * b) / (2 * a * far))
    line = _side_angle(reach)
    upper = min((line + bend, line - bend), key=lambda t: math.cos(t))  # a bird's hock points back
    joint = Vector((0, hip.y + a * math.sin(upper), hip.z + a * math.cos(upper)))
    lower = _side_angle(want - joint)
    turns = [upper - _side_angle(hock - hip), lower - _side_angle(ankle - hock), -up]
    turns = [math.remainder(t, 2 * math.pi) for t in turns]
    return [turns[0], turns[1] - turns[0], turns[2] - turns[1]], toe, p < duty


def _stride(B: dict, h: float, name: str):
    gait = B["gaits"][name]
    running = name == "run"

    def pose(ph: float):
        out, bearing = {}, 0
        sunk = gait["crouch"] * h
        # A run leaves the ground a little between two steps, a walk rises over each bearing leg.
        hop = 0.012 * h * math.cos(4 * math.pi * (ph - gait["duty"] / 2)) if running else 0.006 * h * math.cos(4 * math.pi * (ph - gait["duty"] / 2))
        sunk -= hop
        for s, start in (("L", 0.0), ("R", 0.5)):
            turns, _, bears = _leg_pose(B, h, gait, (ph - start) % 1.0, sunk)
            bearing += bears
            for part, t in zip(("upper", "lower", "foot"), turns):
                out[f"leg_{s}_{part}"] = [(X, -t)]
        roll, yaw = (math.radians(d) for d in gait["waddle"])
        over = math.cos(2 * math.pi * (ph - gait["duty"] / 2))  # +1 over the left foot
        out["body"] = [(X, math.radians(6 if running else 0)), (Y, yaw * math.sin(2 * math.pi * (ph - gait["duty"] / 2))), (Z, -roll * over)]
        nod = math.sin(4 * math.pi * ph)
        out["neck1"] = [(X, math.radians(3 * nod)), (Z, 0.6 * roll * over)]
        out["head"] = [(X, math.radians(-3 * nod)), (Z, 0.4 * roll * over)]
        out["tail"] = [(Y, math.radians(8) * over)]
        if running:
            for name_, d in zip(("neck1", "neck2", "neck3", "head"), B["neck_out"]):
                out[name_] = [(X, math.radians(d - (6 if name_ == "head" else 0)))] + out.get(name_, [])
            beat = math.sin(4 * math.pi * ph)
            out.update(_wing_pose(B, h, 1.0, 14 + 30 * beat, -16 * math.cos(4 * math.pi * ph) - 6))
        return out, (0, -sunk, 0)

    return pose


def _idle(B: dict):
    def pose(ph: float):
        a = 2 * math.pi * ph
        look = math.sin(a) + 0.35 * math.sin(3 * a)
        return {"neck2": [(Y, math.radians(9) * look)], "head": [(Y, math.radians(12) * look), (X, math.radians(3) * math.sin(2 * a))],
                "neck1": [(X, math.radians(2.5) * math.sin(a + 0.6))],
                "tail": [(Y, math.radians(9) * math.sin(6 * a) * max(0.0, math.sin(a)))]}, (0, 0, 0)

    return pose


def _probe(B: dict):
    """Down for three taps at one spot, up to listen, down again a little to the side."""
    def pose(ph: float):
        half = (2 * ph) % 1.0
        side = 1 if ph < 0.5 else -1
        down = _smooth(half, 0.0, 0.14) * (1 - _smooth(half, 0.70, 0.86))
        tap = max(0.0, math.sin(6 * math.pi * (half - 0.14) / 0.56)) if 0.14 < half < 0.70 else 0.0
        out = {name: [(X, math.radians(d * down))] for name, d in zip(("body", "neck1", "neck2", "neck3", "head"), B["probe"])}
        out["neck1"] = [(X, math.radians(B["probe"][1] * down - 5 * tap)), (Y, math.radians(14 * side) * down)]
        return out, (0, 0, 0)

    return pose


def _flap(B: dict, h: float):
    """It draws itself up, opens its wings, beats them five times and folds them again."""
    def pose(ph: float):
        up = _smooth(ph, 0.02, 0.12) * (1 - _smooth(ph, 0.74, 0.86))
        a = 2 * math.pi * (ph - 0.10) / 0.128
        out = _wing_pose(B, h, up, 18 + 38 * math.sin(a), -20 * math.cos(a))
        out["neck1"] = [(X, math.radians(-10 * up))]
        out["head"] = [(X, math.radians(8 * up + 4 * math.sin(a) * up))]
        out["tail"] = [(Y, math.radians(14) * math.sin(8 * math.pi * ph) * _smooth(ph, 0.8, 0.9) * (1 - _smooth(ph, 0.95, 1)))]
        return out, (0, 0, 0)

    return pose


def _check_planted(arm, B: dict, h: float, name: str, pose) -> float:
    """The toe tips of a bearing foot go back at the stride's speed, on the ground."""
    gait = B["gaits"][name]
    travel = gait["stride"] * gait["duty"] * h
    worst = 0.0
    ad = arm.animation_data
    use_nla, ad.use_nla = ad.use_nla, False
    first = {}
    for i in range(4 * KEYS):
        ph = i / (4 * KEYS)
        rig.set_pose(arm, *pose(ph), "root")
        bpy.context.view_layer.update()
        for s, start in (("L", 0.0), ("R", 0.5)):
            p = (ph - start) % 1.0
            if p >= gait["duty"]:
                continue
            toe = _b2g(arm.matrix_world @ arm.pose.bones[f"leg_{s}_foot"].tail)
            carried = toe.z + p / gait["duty"] * travel
            first.setdefault(s, carried)
            worst = max(worst, abs(carried - first[s]), abs(toe.y - B["leg"][3][0] * h))
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    ad.use_nla = use_nla
    if worst > 0.006:
        raise RuntimeError(f"{name}: a planted foot moves {worst:.3f} m")
    print(f"{name}: planted feet within {worst * 1000:.1f} mm, stride {gait['stride'] * h:.3f} m")
    return worst


def build_bird(spec: dict):
    o = spec["organic"]
    h, B = o["height"], BIRDS[o["bird"]]
    obj = prepare(spec, h)
    feet = [v.co.y for v in obj.data.vertices if v.co.z < 0.03 * h]
    obj.data.transform(Matrix.Translation((0, -(min(feet) + max(feet)) / 2, 0)))
    arm = rig.build_armature(spec["id"] + "-rig", _bones(B, h))
    for bone in arm.data.bones:
        obj.vertex_groups.new(name=bone.name)
    for v in obj.data.vertices:
        for name, x in _weights(B, h, _b2g(v.co)).items():
            obj.vertex_groups[name].add([v.index], x, "REPLACE")
    if B["wings"]:
        _add_wings(obj, B, h)
    rig.skin(obj, arm)
    finish(obj, spec)

    clips = {"idle": (_idle(B), 24, 144), **{name: (_stride(B, h, name), KEYS, WALK_FRAMES) for name in B["gaits"]}}
    if B["wings"]:
        clips["flap"] = (_flap(B, h), FLAP_KEYS, FLAP_FRAMES)
    if B["probe"]:
        clips["probe"] = (_probe(B), 48, 144)
    for name, (pose, keys, frames) in clips.items():
        rig.add_clip(arm, name, rig.cycle(keys, frames, pose), "root")
    # Read by the game (src/sim/gait.ts, animalFigures.ts): walk and run go by distance.
    arm["gait"] = {name: {"strideM": round(B["gaits"][name]["stride"] * h, 4), "duty": B["gaits"][name]["duty"], "maxHz": B["gaits"][name]["maxHz"],
                          "plantedErrM": round(_check_planted(arm, B, h, name, clips[name][0]), 4)} for name in B["gaits"]}
    return [arm, obj]
