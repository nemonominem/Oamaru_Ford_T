"""A four-legged animal as a skinned model: one armature, one "body" mesh, clips idle / walk / sit.

The proportions come from the spec ("quadruped" block), so one builder serves the street cat now and the dog,
sheep and goat later: only the numbers and the head/ears/tail options change. Spec: specs/animal-*.json.

Rest pose: standing, facing +Z, origin on the ground under the middle of the body. Leg bones run straight
down from the shoulder / hip to the paw, so the walk clip only swings and bends them; the paws stay joined to
the legs because every leg vertex is weighted along its own bone chain (rig.blend_along).

Crowd rule (tools/assets/PLAN.md): an animal is one or two materials so a street of them stays a few draw calls
each. Fur colour variation (tabby, ginger, black) goes in vertex colours, not in extra materials.
"""

from __future__ import annotations

import math

from mathutils import Vector

from . import rig
from .common import Assembly


def build(spec: dict):
    q = spec["quadruped"]
    L = q["bodyLength"]          # chest to rump
    H = q["shoulderHeight"]      # ground to top of the shoulder
    W = q["bodyWidth"]
    leg_r = q["legRadius"]
    head_r = q["headRadius"]
    mats = spec["materials"]
    fur = "fur"
    vc = spec.get("vertexColors", True)

    back_y = H - W * 0.35
    chest = (0, back_y, L / 2)
    rump = (0, back_y, -L / 2)
    neck_base = (0, back_y + W * 0.15, L / 2 + W * 0.2)
    head_c = (0, H + head_r * 0.9, L / 2 + W * 0.55)
    tail_root = (0, back_y + W * 0.15, -L / 2 - W * 0.25)
    tail_pts = [tail_root] + [
        (0, tail_root[1] + q["tailRise"] * (k / 3) ** 0.8, tail_root[2] - q["tailLength"] * k / 3 * 0.55)
        for k in (1, 2, 3)
    ]
    legs = {}
    for side, x in (("L", 1), ("R", -1)):
        for end, z in (("front", L / 2 - W * 0.15), ("hind", -L / 2 + W * 0.2)):
            top = (x * W * 0.32, back_y - W * 0.1, z)
            knee = (x * W * 0.32, (back_y - W * 0.1) * 0.5, z + (0.01 if end == "front" else -0.02))
            paw = (x * W * 0.32, leg_r * 0.6, z + 0.01)
            legs[f"{end}_{side}"] = (top, knee, paw)

    bones = [
        ("root", None, (0, 0, 0), (0, 0, 0.1)),
        ("hips", "root", rump, (0, back_y, 0)),
        ("chest", "hips", (0, back_y, 0), chest),
        ("neck", "chest", neck_base, (0, head_c[1] - head_r * 0.4, head_c[2] - head_r * 0.6)),
        ("head", "neck", (0, head_c[1] - head_r * 0.4, head_c[2] - head_r * 0.6),
         (0, head_c[1], head_c[2] + head_r)),
        ("tail1", "hips", tail_pts[0], tail_pts[1]),
        ("tail2", "tail1", tail_pts[1], tail_pts[2]),
        ("tail3", "tail2", tail_pts[2], tail_pts[3]),
    ]
    for key, (top, knee, paw) in legs.items():
        parent = "chest" if key.startswith("front") else "hips"
        bones += [(f"{key}_upper", parent, top, knee), (f"{key}_lower", f"{key}_upper", knee, paw)]
    arm = rig.build_armature(spec["id"] + "-rig", bones)

    body = Assembly("body", mats, seed=spec.get("seed", 1914), vertex_colors=vc)
    # Trunk: elliptical rings rump -> chest, weighted hips -> chest along its length.
    trunk = [(-L / 2 - W * 0.2, 0.30, 0.34), (-L / 2, 0.5, 0.5), (-L / 4, 0.5, 0.48), (0, 0.48, 0.46),
             (L / 4, 0.5, 0.5), (L / 2, 0.47, 0.5), (L / 2 + W * 0.25, 0.3, 0.36)]
    pts = [(0, back_y - (W * 0.03 if abs(z) < L / 3 else 0), z) for z, _, _ in trunk]
    radii = [(W * ru, W * rv) for _, ru, rv in trunk]
    body.tube(pts, radii, 12, fur, weights=rig.blend_along(rump, chest, "hips", "chest", 0.5, 0.35))
    # Neck and head.
    body.tube([neck_base, (0, head_c[1] - head_r * 0.3, head_c[2] - head_r * 0.5)],
              [W * 0.3, head_r * 0.7], 10, fur, weights="neck")
    body.ellipsoid(head_c, (head_r, head_r * 0.88, head_r * 0.95), 12, 8, fur, weights="head")
    body.ellipsoid((0, head_c[1] - head_r * 0.3, head_c[2] + head_r * 0.75), (head_r * 0.45, head_r * 0.32,
                   head_r * 0.35), 10, 6, fur, weights="head")
    body.ellipsoid((0, head_c[1] - head_r * 0.12, head_c[2] + head_r * 1.08), (head_r * 0.13, head_r * 0.09,
                   head_r * 0.06), 6, 4, "nose", weights="head")
    for x in (1, -1):
        e = (x * head_r * 0.42, head_c[1] + head_r * 0.18, head_c[2] + head_r * 0.82)
        body.ellipsoid(e, (head_r * 0.13, head_r * 0.15, head_r * 0.06), 8, 5, "eyes", weights="head")
        # Ears: thin cones leaning out.
        base = Vector((x * head_r * 0.52, head_c[1] + head_r * 0.62, head_c[2] - head_r * 0.05))
        tip = base + Vector((x * head_r * 0.12, q["earHeight"], -head_r * 0.08))
        body.tube([base, tip], [(head_r * 0.3, head_r * 0.12), (0.002, 0.002)], 6, fur, weights="head")
    # Legs and paws.
    for key, (top, knee, paw) in legs.items():
        up, lo = f"{key}_upper", f"{key}_lower"
        w = rig.blend_along(top, paw, up, lo, 0.5, 0.12)
        body.tube([top, knee, paw], [leg_r * 1.35, leg_r * 1.05, leg_r * 0.85], 8, fur, weights=w)
        body.ellipsoid((paw[0], leg_r * 0.55, paw[2] + leg_r * 0.5), (leg_r * 1.1, leg_r * 0.6, leg_r * 1.5),
                       8, 5, fur, weights=lo)
    # Tail along its chain.
    tw = lambda co: _chain_weight(co, tail_pts, ["tail1", "tail2", "tail3"])  # noqa: E731
    body.tube(tail_pts, [q["tailRadius"] * 1.2, q["tailRadius"], q["tailRadius"] * 0.9, q["tailRadius"] * 0.6],
              8, fur, weights=tw)
    body_obj = body.to_object()
    body_obj.name = "body"
    body_obj.data.name = "body"
    rig.skin(body_obj, arm)

    X, Y = (1, 0, 0), (0, 1, 0)
    D = rig.deg

    def walk(ph):
        # Lateral-sequence walk: hind L, fore L, hind R, fore R a quarter cycle apart.
        def leg(phase, amp):
            s = math.sin(2 * math.pi * (ph + phase))
            lift = max(0.0, math.sin(2 * math.pi * (ph + phase) - 0.8))
            return [(X, D(amp) * s)], [(X, D(-35) * lift)]
        pose = {}
        for key, phase in (("hind_L", 0.0), ("front_L", 0.25), ("hind_R", 0.5), ("front_R", 0.75)):
            upper, lower = leg(phase, 26 if key.startswith("front") else 22)
            if key.startswith("hind"):
                lower = [(X, -a) for _, a in lower]
            pose[f"{key}_upper"], pose[f"{key}_lower"] = upper, lower
        a = math.sin(4 * math.pi * ph)
        pose["chest"] = [(Y, D(3) * math.sin(2 * math.pi * ph))]
        pose["head"] = [(X, D(2) * a)]
        pose["tail1"] = [(X, D(-8)), (Y, D(10) * math.sin(2 * math.pi * ph))]
        pose["tail2"] = [(Y, D(12) * math.sin(2 * math.pi * ph - 0.6))]
        pose["tail3"] = [(Y, D(14) * math.sin(2 * math.pi * ph - 1.2))]
        return pose, (0, 0.006 * abs(a), 0)

    def idle(ph):
        a = math.sin(2 * math.pi * ph)
        return {
            "head": [(Y, D(10) * math.sin(2 * math.pi * ph + 0.7)), (X, D(-3) * a)],
            "tail1": [(Y, D(14) * a)], "tail2": [(Y, D(18) * math.sin(2 * math.pi * ph - 0.8))],
            "tail3": [(Y, D(22) * math.sin(2 * math.pi * ph - 1.6))],
            "chest": [(X, D(1) * a)],
        }, (0, 0, 0)

    def sit(_ph):
        # Rump on the ground, front legs straight down: the body pitches up about the rump (the hips bone's
        # head), the hind legs fold forward under it, the head levels out.
        pitch = 30
        return {
            "hips": [(X, D(-pitch))],
            "hind_L_upper": [(X, D(-50))], "hind_R_upper": [(X, D(-50))],
            "hind_L_lower": [(X, D(100))], "hind_R_lower": [(X, D(100))],
            "front_L_upper": [(X, D(pitch))], "front_R_upper": [(X, D(pitch))],
            "neck": [(X, D(15))], "head": [(X, D(12))],
            "tail1": [(X, D(35))], "tail2": [(Y, D(30))], "tail3": [(Y, D(25))],
        }, (0, -(back_y - W * 0.3), 0)

    rig.add_clip(arm, "idle", rig.cycle(8, 96, idle), "root")
    rig.add_clip(arm, "walk", rig.cycle(8, q.get("walkFrames", 20), walk), "root")
    rig.add_clip(arm, "sit", [(0, *sit(0)), (1, *sit(0))], "root")
    return [arm, body_obj]


def _chain_weight(co, pts, names):
    """Weight a vertex to the nearest segment of a bone chain, blended at the joints."""
    best, best_d, best_t = 0, 1e9, 0.0
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        ab = b - a
        t = max(0.0, min(1.0, (Vector(co) - a).dot(ab) / ab.length_squared))
        d = (a + ab * t - Vector(co)).length
        if d < best_d:
            best, best_d, best_t = i, d, t
    out = {names[best]: 1.0}
    if best_t > 0.8 and best + 1 < len(names):
        w = (best_t - 0.8) / 0.4
        out = {names[best]: 1 - w, names[best + 1]: w}
    elif best_t < 0.2 and best > 0:
        w = (0.2 - best_t) / 0.4
        out = {names[best]: 1 - w, names[best - 1]: w}
    return out
