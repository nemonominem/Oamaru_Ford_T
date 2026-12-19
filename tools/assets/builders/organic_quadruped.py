"""Organic route for four-legged animals (P-12): a horse (later dog, sheep, cow) from a generated SOURCE mesh.

Same steps as builders/organic.py for people (load + check, scale, weld, decimate, bone heat, vertex-colour
material), with a skeleton MEASURED from the mesh instead of figure.py's human joints:

  * hooves: the four clusters of ground points (left/right by x, front/hind by z; the head faces +Z);
  * each leg is followed up from its hoof: at each joint height (a share of the withers height, horse
    anatomy) the joint is the centre of that leg's points near the joint below, so a leg that leans or a
    hock that sits back is measured, not assumed;
  * withers and croup: the top line just behind the fore hooves and just ahead of the hind hooves (spine a
    little below); muzzle: the most forward point; poll: below the ear tips; neck: root in front of the
    withers and mid point on the neck's centre line; tail: from the back of the croup down the centre strip
    behind the hind legs.

Rest pose: the generator's stance is staggered (one fore and one hind leg forward). A two-bone solve per leg
(bending at the elbow or stifle) puts both hooves of a pair at the pair's mean z on the ground (square
stance), and that pose becomes the rest pose, so the clips are symmetric. Clips: idle (tail swish, head), walk (four-beat lateral walk: hind L,
fore L, hind R, fore R a quarter cycle apart), graze (head down to the grass).

Bone names (the game layers its head and tail pivots on "head" and "tail1"):
    root, hips, chest, neck1, neck2, head, tail1..3,
    {front,hind}_{L,R}_{upper,lower,cannon,pastern}
Spec block: "organic": {"kind": "quadruped", "withersHeight": 1.65, "targetTriangles": 9000}
"""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Vector

from . import rig
from .organic import _b2g, bone_heat, finish, prepare

# Joint heights as shares of the withers height (draught horse, side view).
FRONT_JOINTS = (("elbow", 0.60), ("knee", 0.31), ("fetlock", 0.12))
HIND_JOINTS = (("stifle", 0.64), ("hock", 0.37), ("fetlock", 0.12))
LEG_BONES = ("upper", "lower", "cannon", "pastern")


def _centre(pts):
    n = len(pts)
    return Vector((sum(p.x for p in pts) / n, sum(p.y for p in pts) / n, sum(p.z for p in pts) / n))


def _top(P, z: float, hw: float, half: float = 0.02):
    """Highest point of the body's centre strip at slice z (None if the slice is empty)."""
    b = [p for p in P if abs(p.z - z) < half * hw and abs(p.x) < 0.08 * hw]
    return max(b, key=lambda p: p.y) if b else None


def _measure(P, hw: float) -> dict:
    """All joints in game coordinates (x lateral, y up, z forward)."""
    J = {}
    low = [p for p in P if p.y < 0.04 * hw]
    for end, zs in (("front", 1), ("hind", -1)):
        for side, xs in (("L", 1), ("R", -1)):
            c = [p for p in low if p.x * xs > 0 and p.z * zs > 0]
            hoof = _centre(c)
            hoof.y = 0.0
            J[f"{end}_{side}_ground"] = hoof
            prev = hoof
            for name, share in (FRONT_JOINTS if end == "front" else HIND_JOINTS)[::-1]:
                y = share * hw
                # This leg's points near the joint below; never the centre strip, where the tail hangs.
                band = [p for p in P if abs(p.y - y) < 0.03 * hw and p.x * xs > 0.05 * hw
                        and math.hypot(p.x - prev.x, p.z - prev.z) < 0.12 * hw]
                j = _centre(band) if band else Vector((prev.x, y, prev.z))
                j.y = y
                J[f"{end}_{side}_{name}"] = j
                prev = j
            # Top joint inside the body: the shoulder sits forward of the elbow, the hip above the stifle.
            top = prev.copy()
            top.y = (0.80 if end == "front" else 0.84) * hw
            top.z += (0.06 if end == "front" else -0.04) * hw
            J[f"{end}_{side}_top"] = top
    zf = (J["front_L_ground"].z + J["front_R_ground"].z) / 2
    zh = (J["hind_L_ground"].z + J["hind_R_ground"].z) / 2
    # Withers just behind the fore hooves, croup just ahead of the hind hooves; spine below the top line.
    w = _top(P, zf - 0.08 * hw, hw)
    r = _top(P, zh + 0.05 * hw, hw)
    J["withers"] = Vector((0, w.y - 0.10 * hw, zf - 0.08 * hw))
    J["rump"] = Vector((0, r.y - 0.12 * hw, zh - 0.10 * hw))
    J["mid"] = (J["withers"] + J["rump"]) / 2
    # Head: muzzle = most forward point; poll a hand below the ear tips.
    muzzle = max(P, key=lambda p: p.z)
    head_pts = [p for p in P if p.z > muzzle.z - 0.42 * hw and p.y > 0.6 * hw]
    ear = max(head_pts, key=lambda p: p.y)
    J["poll"] = Vector((0, ear.y - 0.13 * hw, ear.z - 0.02 * hw))
    J["muzzle"] = Vector((0, muzzle.y, muzzle.z))
    # Neck: its root in front of the withers, at mid depth of the neck; mid point on the neck's centre line.
    # (Not the slice centroid: the mane's mass would lift it.) The neck bends from low at the shoulder.
    # A horse's neck starts at the withers, so it is long enough to graze.
    zb = J["withers"].z + 0.06 * hw
    J["neck_base"] = Vector((0, J["withers"].y - 0.06 * hw, zb))
    zm = (zb + J["poll"].z) / 2
    mid_pts = [p for p in P if abs(p.z - zm) < 0.03 * hw and abs(p.x) < 0.15 * hw and p.y > 0.75 * hw]
    nm = _centre(mid_pts) if mid_pts else (J["neck_base"] + J["poll"]) / 2
    J["neck_mid"] = Vector((0, nm.y, zm))
    # Tail: the dock at the back of the croup, hanging down the centre strip behind the hind legs.
    trunk_rear = min((p for p in P if p.y > 0.75 * hw), key=lambda p: p.z)
    J["tail_root"] = Vector((0, trunk_rear.y + 0.02 * hw, trunk_rear.z + 0.05 * hw))
    hang = [p for p in P if abs(p.x) < 0.05 * hw and p.z < zh - 0.12 * hw and p.y < trunk_rear.y]
    tip = min(hang, key=lambda p: p.y)
    J["tail_tip"] = Vector((0, tip.y, tip.z))
    return J


def _bones(J) -> list:
    t0, t3 = J["tail_root"], J["tail_tip"]
    tail = [t0 + (t3 - t0) * k / 3 for k in range(4)]
    bones = [
        ("root", None, (0, 0, 0), (0, 0, 0.2)),
        ("hips", "root", tuple(J["rump"]), tuple(J["mid"])),
        ("chest", "hips", tuple(J["mid"]), tuple(J["withers"])),
        ("neck1", "chest", tuple(J["neck_base"]), tuple(J["neck_mid"])),
        ("neck2", "neck1", tuple(J["neck_mid"]), tuple(J["poll"])),
        ("head", "neck2", tuple(J["poll"]), tuple(J["muzzle"])),
        ("tail1", "hips", tuple(tail[0]), tuple(tail[1])),
        ("tail2", "tail1", tuple(tail[1]), tuple(tail[2])),
        ("tail3", "tail2", tuple(tail[2]), tuple(tail[3])),
    ]
    for end in ("front", "hind"):
        names = [n for n, _ in (FRONT_JOINTS if end == "front" else HIND_JOINTS)]
        for side in ("L", "R"):
            chain = [J[f"{end}_{side}_top"]] + [J[f"{end}_{side}_{n}"] for n in names] + [J[f"{end}_{side}_ground"]]
            parent = "chest" if end == "front" else "hips"
            for k, bn in enumerate(LEG_BONES):
                name = f"{end}_{side}_{bn}"
                bones.append((name, parent, tuple(chain[k]), tuple(chain[k + 1])))
                parent = name
    return bones


def _square_stance(J) -> dict:
    """Pose that moves both hooves of a pair to the pair's mean z, on the ground. Two-bone solve in the side
    plane: the upper bone (shoulder-elbow, hip-stifle) and the rest of the leg as one rigid piece, bending at
    the elbow or stifle the way the generator's leg already bends."""
    pose = {}
    ang = lambda v: math.atan2(v.y, v.z)  # noqa: E731  side-plane angle; a rotation by a about +X lowers it by a
    for end in ("front", "hind"):
        zt = sum(J[f"{end}_{s}_ground"].z for s in ("L", "R")) / 2
        mid_name = "elbow" if end == "front" else "stifle"
        for side in ("L", "R"):
            top, mid, hoof = (J[f"{end}_{side}_{k}"] for k in ("top", mid_name, "ground"))
            l1, l2 = (mid - top).length, (hoof - mid).length
            target = Vector((top.x, 0.0, zt))
            d = min((target - top).length, l1 + l2 - 1e-4)
            base = ang(target - top)
            cos_a = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
            best = None
            for sign in (1, -1):
                a1 = base + sign * math.acos(cos_a)
                m = top + Vector((0, l1 * math.sin(a1), l1 * math.cos(a1)))
                if best is None or abs(m.z - mid.z) < abs(best[1].z - mid.z):
                    best = (a1, m)
            a1, m = best
            a2 = ang(target - m)
            d1 = a1 - ang(mid - top)
            d2 = a2 - ang(hoof - mid)
            pose[f"{end}_{side}_upper"] = [((1, 0, 0), -d1)]
            pose[f"{end}_{side}_lower"] = [((1, 0, 0), -(d2 - d1))]
            # The hoof keeps its attitude, flat on the ground: the pastern undoes the leg's swing.
            pose[f"{end}_{side}_pastern"] = [((1, 0, 0), d2)]
    return pose


# Body drop of the lie clip, as a share of the withers height (legs folded under the body).
LIE_DROP = 0.40


def _clips(arm, walk_frames: int, hw: float) -> None:
    X, Y = (1, 0, 0), (0, 1, 0)
    D = rig.deg

    def walk(ph):
        pose = {}
        for key, phase in (("hind_L", 0.0), ("front_L", 0.25), ("hind_R", 0.5), ("front_R", 0.75)):
            s = math.sin(2 * math.pi * (ph + phase))
            lift = max(0.0, math.sin(2 * math.pi * (ph + phase) - 0.9))
            front = key.startswith("front")
            pose[f"{key}_upper"] = [(X, D(16 if front else 14) * s)]
            if front:
                # Fore leg: the knee folds the cannon back, the pastern folds with it.
                pose[f"{key}_cannon"] = [(X, D(55) * lift)]
                pose[f"{key}_pastern"] = [(X, D(25) * lift)]
            else:
                # Hind leg: stifle and hock flex together, the hoof lifts and comes forward.
                pose[f"{key}_lower"] = [(X, D(-22) * lift)]
                pose[f"{key}_cannon"] = [(X, D(40) * lift)]
                pose[f"{key}_pastern"] = [(X, D(20) * lift)]
        a = math.sin(4 * math.pi * ph)
        pose["chest"] = [(Y, D(1.5) * math.sin(2 * math.pi * ph))]
        pose["neck1"] = [(X, D(3) * a)]
        pose["head"] = [(X, D(-2) * a)]
        pose["tail1"] = [(Y, D(4) * math.sin(2 * math.pi * ph))]
        return pose, (0, 0.012 * abs(a), 0)

    def idle(ph):
        a = math.sin(2 * math.pi * ph)
        return {
            "neck1": [(X, D(2) * a)],
            "head": [(Y, D(6) * math.sin(2 * math.pi * ph + 0.7))],
            "tail1": [(Y, D(10) * a)], "tail2": [(Y, D(14) * math.sin(2 * math.pi * ph - 0.8))],
            "tail3": [(Y, D(18) * math.sin(2 * math.pi * ph - 1.6))],
            "chest": [(Y, D(0.8) * a)],
        }, (0, 0, 0)

    def graze(ph):
        a = math.sin(2 * math.pi * ph)
        return {
            # Neck about 50 deg below level; the head turns back up against it, muzzle on the grass ahead.
            "neck1": [(X, D(80))], "neck2": [(X, D(10))], "head": [(X, D(-45) + D(4) * a)],
            "front_L_upper": [(X, D(-4))],
            "tail1": [(Y, D(8) * a)], "tail2": [(Y, D(12) * math.sin(2 * math.pi * ph - 0.8))],
        }, (0, 0, 0)

    def lie(_ph, hw=hw):
        # Sternal lying (how a sheep rests, and how Baa-bara rides on the bench): fore legs folded at the knee
        # under the chest, hind legs folded under the flank, body lowered onto the folded legs.
        pose = {}
        for side in ("L", "R"):
            pose[f"front_{side}_upper"] = [(X, D(25))]
            pose[f"front_{side}_lower"] = [(X, D(70))]
            pose[f"front_{side}_cannon"] = [(X, D(-165))]
            pose[f"front_{side}_pastern"] = [(X, D(-10))]
            pose[f"hind_{side}_upper"] = [(X, D(-55))]
            pose[f"hind_{side}_lower"] = [(X, D(125))]
            pose[f"hind_{side}_cannon"] = [(X, D(-115))]
            pose[f"hind_{side}_pastern"] = [(X, D(20))]
        pose["neck1"] = [(X, D(-6))]
        return pose, (0, -LIE_DROP * hw, 0)

    rig.add_clip(arm, "idle", rig.cycle(8, 120, idle), "root")
    rig.add_clip(arm, "lie", [(0, *lie(0)), (1, *lie(0))], "root")
    rig.add_clip(arm, "walk", rig.cycle(8, walk_frames, walk), "root")
    rig.add_clip(arm, "graze", rig.cycle(8, 96, graze), "root")


def build_quadruped(spec: dict):
    o = spec["organic"]
    hw = o["withersHeight"]
    # First pass at a nominal height to measure the withers share, then rescale so the withers are hw.
    obj = prepare(spec, 1.0)
    P = [_b2g(v.co) for v in obj.data.vertices]
    fz = sum(p.z for p in P if p.y < 0.03 and p.z > 0) / max(1, sum(1 for p in P if p.y < 0.03 and p.z > 0))
    back = [p for p in P if abs(p.z - (fz - 0.06)) < 0.02 and abs(p.x) < 0.08]
    withers_share = max(p.y for p in back)
    s = hw / withers_share
    obj.data.transform(Matrix.Scale(s, 4))
    obj.data.update()
    P = [_b2g(v.co) for v in obj.data.vertices]

    J = _measure(P, hw)
    arm = rig.build_armature(spec["id"] + "-rig", _bones(J))
    bone_heat(obj, arm, hw, spec["id"])

    # Square stance becomes the rest pose.
    rig.set_pose(arm, _square_stance(J))
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mod_name = next(m.name for m in obj.modifiers if m.type == "ARMATURE")
    bpy.ops.object.modifier_apply(modifier=mod_name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = obj.modifiers.new("Armature", "ARMATURE")
    m.object = arm
    # The solve leaves the hooves a few millimetres off the ground: put the lowest point back on y = 0.
    dz = -min(v.co.z for v in obj.data.vertices)
    obj.data.transform(Matrix.Translation((0, 0, dz)))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in arm.data.edit_bones:
        eb.head.z += dz
        eb.tail.z += dz
    bpy.ops.object.mode_set(mode="OBJECT")

    finish(obj, spec)
    _clips(arm, o.get("walkFrames", 36), hw)
    return [arm, obj]
