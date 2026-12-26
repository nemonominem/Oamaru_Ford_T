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
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from . import rig
from .organic import _b2g, _limit_weights, bone_heat, finish, prepare
from .organic_hooves import fit_hooves

# Anatomy tables, one per kind of animal ("anatomy" in the spec, horse when absent). Lengths are shares of the
# withers height. A new kind of animal is a new row, never a branch in the code.
#   front, hind          joint heights, top to bottom
#   stifle_forward       stifle ahead of the leg's centre line
#   hip, shoulder        hip joint and point of shoulder heights
#   poll                 poll below the highest point of the head (ear tips, or the skull when the ears hang)
#   stride               walk: body travel per cycle (longer, and the body must sink too far for the hooves to keep their path)
#   steps                walk: each leg's head start on the cycle; a leg lands at 1 - its number
#   own_legs             below the belly, skin follows its own leg only (_own_leg_weights): for thick coats and paws.
#                        Off for the horse and sheep, whose walk Gilles accepted without it
#   fold                 with own_legs: height of the band under the belly where trunk blends into leg (0.08 when absent)
#   sampled              measure on points of the faces, not on the vertices alone: for a smooth coat with few vertices on the back
#   turned_head          the source may look aside (pictures of pets do): measure it and turn it back
#   sits                 has the "sitUp" clip: upright on its haunches (_sit_up), for a dog that rides in the car
#   reach                leg bone reach from the bone axis: full weight inside the first number, none beyond the
#                        second; first pair for the top bone (shoulder / thigh muscle), second for the lower bones
ANATOMY = {
    "horse": {
        "front": (("elbow", 0.55), ("knee", 0.31), ("fetlock", 0.12)),
        "hind": (("stifle", 0.64), ("hock", 0.37), ("fetlock", 0.12)),
        "stifle_forward": 0.08, "hip": 0.74, "shoulder": 0.68, "poll": 0.13,
        "reach": ((0.08, 0.13), (0.06, 0.10)),
        "own_legs": False, "turned_head": False, "sits": False, "stride": 0.72, "steps": (("hind_L", 0.0), ("front_L", 0.25), ("hind_R", 0.5), ("front_R", 0.75)),
    },
    # A dog stands on its toes: wrist and hock are low, the paw is short, elbow and stifle are level.
    "dog": {
        "front": (("elbow", 0.50), ("knee", 0.20), ("fetlock", 0.07)),
        "hind": (("stifle", 0.50), ("hock", 0.26), ("fetlock", 0.07)),
        "stifle_forward": 0.08, "hip": 0.74, "shoulder": 0.66, "poll": 0.16,
        "reach": ((0.09, 0.15), (0.08, 0.12)),
        # Order of the feet read off a video of one of the dogs (25 Dec): each fore paw a third of a cycle after the
        # hind paw of its own side, 0.6 s a stride. Its stride was 1.2; above 0.78 these legs drag the body down more
        # than the 4 % of a walk (tests/gait.test.mjs).
        "own_legs": True, "turned_head": True, "sits": True, "stride": 0.77, "steps": (("hind_L", 0.0), ("front_L", 0.67), ("hind_R", 0.5), ("front_R", 0.17)),
    },
    # A cat: the dog's joints a little higher on the leg, a longer, lower trunk and a walk with the hind paw landing where the
    # fore paw stood; it sits as a dog does, straighter in the back.
    "cat": {
        "front": (("elbow", 0.52), ("knee", 0.20), ("fetlock", 0.07)),
        "hind": (("stifle", 0.52), ("hock", 0.26), ("fetlock", 0.07)),
        "stifle_forward": 0.14, "hip": 0.76, "shoulder": 0.70, "poll": 0.16,
        "reach": ((0.12, 0.20), (0.09, 0.13)), "fold": 0.16, "sampled": True,
        "own_legs": True, "turned_head": True, "sits": True, "stride": 0.86, "steps": (("hind_L", 0.0), ("front_L", 0.75), ("hind_R", 0.5), ("front_R", 0.25)),
    },
}
# A working dog, lean and smooth-coated: the dog's joints and gait, with the cat's rules for skin that shows every fold.
ANATOMY["farm dog"] = {**ANATOMY["dog"], **{k: ANATOMY["cat"][k] for k in ("stifle_forward", "reach", "fold", "sampled")}}
TAIL_RAISED = 0.10  # a tail standing this far (x withers height) above the top line is measured as raised
NECK_YAW = math.radians(35.0)  # most the neck itself is turned back
BELLY_FROM = 0.36  # no belly hangs lower than this (x withers height), unless the spec says so (organic.bellyFrom): short legs, long hair
SKIN_STRETCH = 0.24  # most an edge of the skin may grow in the walk, x withers height (the fold before the thigh: 0.17)
SIT_CHEST = 0.75  # sitting: the chest leans this share of what the hips lean, so the back is a curve and the shoulders fold less
SIT_HEAD = (0.35, 0.65)  # sitting: share of the chest's lean that the neck and then the head take back, so the dog looks ahead
SIT_TAIL = (math.radians(168.0), 75.0)  # sitting: the tail lies nearly level (180 is straight back), swept round to
# the right of the haunches: a seat is no deeper than the dog without its tail
SIT_FOLD = 0.35  # sitting: hip and hock come no nearer than this share of thigh and shin together (spec sitFold: more for
# short legs, whose hips come down nearly to the ground)
SIT_MAX = 62.0  # most the hips lean, degrees (spec sitMax: more for a lean dog on long legs, whose rump would stay in the air)
SIT_STRETCH = 0.32  # most an edge of the skin may grow in the sit, x withers height (a still pose, seen in the car)
LEG_BONES = ("upper", "lower", "cannon", "pastern")

def _centre(pts):
    n = len(pts)
    return Vector((sum(p.x for p in pts) / n, sum(p.y for p in pts) / n, sum(p.z for p in pts) / n))


def _top(P, z: float, hw: float, half: float = 0.02):
    """Highest point of the body's centre strip at slice z (None if the slice is empty)."""
    b = [p for p in P if abs(p.z - z) < half * hw and abs(p.x) < 0.08 * hw]
    return max(b, key=lambda p: p.y) if b else None


def _top_line(P, hw: float, zf: float, zh: float) -> float:
    """Height of the back between the withers and the loins: the median, so a tail over the back does not lift it."""
    tops = sorted(t.y for t in (_top(P, zh + (zf - zh) * u / 20, hw) for u in range(5, 16)) if t)
    return tops[len(tops) // 2]


def _measure_tail(P, hw: float, zf: float, zh: float) -> list:
    """The tail's four joints, dock to tip. A hanging tail (horse, sheep) runs straight down the centre strip
    behind the hind legs. A raised one (dog) starts on the top line above the buttocks and is followed outwards
    from the dock: each joint is the centre of the tail's points at a third, two thirds and all of its reach."""
    line = _top_line(P, hw, zf, zh)
    up = [p for p in P if p.z < zh + 0.15 * hw and p.y > line + TAIL_RAISED * hw]
    if up:
        # Buttocks: the rearmost skin well below the dock, where no raised tail hangs.
        rear = min((p for p in P if 0.5 * hw < p.y < 0.7 * hw), key=lambda p: p.z)
        dock = Vector((0, line - 0.04 * hw, rear.z + 0.10 * hw))
        reach = sorted((p - dock).length for p in up)[int(len(up) * 0.97)]
        joints = [dock]
        for k in (1, 2, 3):
            shell = [p for p in up if abs((p - dock).length - reach * k / 3) < reach / 9]
            c = _centre(shell) if shell else dock + (joints[-1] - dock) * 1.5
            joints.append(Vector((0, c.y, c.z)))
        return joints
    trunk_rear = min((p for p in P if p.y > 0.75 * hw), key=lambda p: p.z)
    root = Vector((0, trunk_rear.y + 0.02 * hw, trunk_rear.z + 0.05 * hw))
    hang = [p for p in P if abs(p.x) < 0.05 * hw and p.z < zh - 0.12 * hw and p.y < trunk_rear.y]
    low = min(hang, key=lambda p: p.y)
    tip = Vector((0, low.y, low.z))
    joints = [root + (tip - root) * k / 3 for k in range(4)]
    print("tail hangs, dock to tip:", [tuple(round(c, 3) for c in j) for j in joints])
    return joints


def _head_turn(P, hw: float, muzzle) -> tuple[float, Vector]:
    """Which way the head looks: the upright plane that best mirrors it. Returns its angle from straight ahead
    (radians, + toward the animal's left) and a point on it. Beards, ears and noses all weigh in, so a tuft of
    hair that happens to stand furthest forward does not decide it."""
    head = [p for p in P if p.z > muzzle.z - 0.36 * hw and p.y > muzzle.y - 0.12 * hw]
    tree = KDTree(len(head))
    for i, p in enumerate(head):
        tree.insert(p, i)
    tree.balance()
    c = _centre(head)
    some = head[:: max(1, len(head) // 300)]

    def score(yaw, off):
        n = Vector((math.cos(yaw), 0, -math.sin(yaw)))  # normal of a plane looking along (sin yaw, 0, cos yaw)
        o = c + n * off
        return sum(min(0.05 * hw, tree.find(p - n * (2 * (p - o).dot(n)))[2]) for p in some)

    best = min((score(math.radians(y), k * 0.02 * hw), y, k * 0.02) for y in range(-60, 61, 6) for k in range(-3, 4))
    best = min((score(math.radians(best[1] + y), (best[2] + k * 0.005) * hw), best[1] + y, best[2] + k * 0.005)
               for y in range(-5, 6) for k in range(-3, 4))
    yaw = math.radians(best[1])
    print(f"head turned {best[1]} degrees in the source; the rest pose looks straight ahead")
    return yaw, c + Vector((math.cos(yaw), 0, -math.sin(yaw))) * best[2] * hw


def _measure(P, hw: float, A: dict) -> dict:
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
            for name, share in A[end][::-1]:
                y = share * hw
                # This leg's points near the joint below; never the centre strip, where the tail hangs.
                band = [p for p in P if abs(p.y - y) < 0.03 * hw and p.x * xs > 0.05 * hw
                        and math.hypot(p.x - prev.x, p.z - prev.z) < 0.12 * hw]
                j = _centre(band) if band else Vector((prev.x, y, prev.z))
                j.y = y
                J[f"{end}_{side}_{name}"] = j
                prev = j
            # Top joint inside the body: the shoulder sits forward of the elbow. Hind leg (P-14): the stifle is at
            # the front of the thigh and the hip joint behind and above it, so femur and tibia zig-zag. A straight
            # stack of joint centres (the mesh's leg middle) gives a leg with no slack: stiff to look at, and its
            # hoof cannot reach forward at a walk.
            top = prev.copy()
            if end == "front":
                top.y, top.z = A["shoulder"] * hw, top.z + 0.12 * hw
            else:
                prev.z += A["stifle_forward"] * hw
                top.y, top.z = A["hip"] * hw, top.z - 0.10 * hw
            J[f"{end}_{side}_top"] = top
    # Shoulders and hips are level across the body: the generator's staggered stance moves the legs, not the
    # trunk, so each pair's top joints share one z (the gait's reach is then the same on both sides).
    for end in ("front", "hind"):
        zt = (J[f"{end}_L_top"].z + J[f"{end}_R_top"].z) / 2
        for side in ("L", "R"):
            J[f"{end}_{side}_top"].z = zt
    zf = (J["front_L_ground"].z + J["front_R_ground"].z) / 2
    zh = (J["hind_L_ground"].z + J["hind_R_ground"].z) / 2
    # Withers just behind the fore hooves, croup just ahead of the hind hooves; spine below the top line.
    w = _top(P, zf - 0.08 * hw, hw)
    r = _top(P, zh + 0.05 * hw, hw)
    line = _top_line(P, hw, zf, zh)
    if r.y > line + TAIL_RAISED * hw:  # a tail curled over the back, not the croup
        r = Vector((0, line, r.z))
    J["withers"] = Vector((0, w.y - 0.10 * hw, zf - 0.08 * hw))
    J["rump"] = Vector((0, r.y - 0.12 * hw, zh - 0.10 * hw))
    J["mid"] = (J["withers"] + J["rump"]) / 2
    # Head: muzzle = most forward point; poll a hand below the ear tips.
    muzzle = max(P, key=lambda p: p.z)
    head_pts = [p for p in P if p.z > muzzle.z - 0.42 * hw and p.y > 0.6 * hw]
    ear = max(head_pts, key=lambda p: p.y)
    J["poll"] = Vector((0, ear.y - A["poll"] * hw, ear.z - 0.02 * hw))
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
    J["tail"] = _measure_tail(P, hw, zf, zh)
    J["head_yaw"] = J["neck_yaw"] = 0.0
    if A["turned_head"]:
        yaw, on = _head_turn(P, hw, muzzle)
        for k in ("poll", "muzzle"):
            J[k].x = on.x + math.tan(yaw) * (J[k].z - on.z)
        J["neck_mid"].x = J["poll"].x / 2
        neck = math.atan2(J["poll"].x, J["poll"].z - J["neck_base"].z)
        J["neck_yaw"] = max(-NECK_YAW, min(NECK_YAW, neck))
        J["head_yaw"] = yaw
    return J


def _bones(J, A: dict) -> list:
    tail = J["tail"]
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
        names = [n for n, _ in A[end]]
        for side in ("L", "R"):
            chain = [J[f"{end}_{side}_top"]] + [J[f"{end}_{side}_{n}"] for n in names] + [J[f"{end}_{side}_ground"]]
            parent = "chest" if end == "front" else "hips"
            for k, bn in enumerate(LEG_BONES):
                name = f"{end}_{side}_{bn}"
                bones.append((name, parent, tuple(chain[k]), tuple(chain[k + 1])))
                parent = name
    return bones


def _rigid_trunk_weights(obj, J, hw: float, A: dict) -> None:
    """Bone heat lets leg bones pull on the barrel: the belly between the fore legs held 40-60% leg weight, so
    the body moved like jelly at every stride (Gilles 22 Dec). Rule: a leg bone keeps weight only on skin near
    its own segment (distance from the bone axis; the top bone reaches further, for the shoulder and thigh
    muscles); what it loses goes to the spine (chest ahead of the middle, hips behind)."""
    from mathutils import Vector
    zmid = (J["front_L_ground"].z + J["hind_L_ground"].z) / 2
    segs = {}
    for end in ("front", "hind"):
        names = [n for n, _ in A[end]]
        for side in ("L", "R"):
            chain = [J[f"{end}_{side}_top"]] + [J[f"{end}_{side}_{n}"] for n in names] + [J[f"{end}_{side}_ground"]]
            for k, bn in enumerate(LEG_BONES):
                segs[f"{end}_{side}_{bn}"] = (chain[k], chain[k + 1], A["reach"][0 if bn == "upper" else 1])

    def dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
        return (p - (a + ab * t)).length

    for v in obj.data.vertices:
        p = _b2g(v.co)
        keep = {}
        for g in v.groups:
            name = obj.vertex_groups[g.group].name
            if name not in segs:
                continue
            a, b, (r_in, r_out) = segs[name]
            d = dist(p, a, b)
            keep[name] = max(0.0, min(1.0, (r_out * hw - d) / ((r_out - r_in) * hw)))
        if keep:
            _limit_weights(obj, v, keep, "chest" if p.z > zmid else "hips")


def _own_leg_weights(obj, J, hw: float, A: dict, belly_from: float) -> None:
    """Below the belly there is only leg: every vertex there belongs to the nearest leg and holds weight on that
    leg's bones alone. Without this, thick curls and long paws lie outside the reach of _rigid_trunk_weights and
    stay pinned to the trunk while the leg swings away, which tears hocks and draws paws out into spikes.
    The belly line is measured on the mesh along the body (a deep chest, a tucked waist), and a band under it
    blends the trunk's weights into the leg's."""
    step, near_z = 0.05 * hw, 0.06 * hw
    mid = [p for p in (_b2g(v.co) for v in obj.data.vertices) if abs(p.x) < 0.04 * hw and p.y > belly_from * hw]
    line = {}
    for k in range(-20, 21):
        ys = [p.y for p in mid if abs(p.z - k * step) < near_z]
        if ys:
            line[k] = min(ys)
    band = A.get("fold", 0.08) * hw
    chains = {}
    for end in ("front", "hind"):
        names = [n for n, _ in A[end]]
        for side in ("L", "R"):
            leg = f"{end}_{side}"
            chains[leg] = [J[f"{leg}_top"]] + [J[f"{leg}_{n}"] for n in names] + [J[f"{leg}_ground"]]

    def dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
        return (p - (a + ab * t)).length

    names = {g.index: g.name for g in obj.vertex_groups}
    tail = J["tail"]
    for v in obj.data.vertices:
        p = _b2g(v.co)
        belly = line[min(line, key=lambda k: abs(k * step - p.z))]
        share = max(0.0, min(1.0, (belly - p.y) / band))  # 0 at the belly and above, 1 a band below it
        near = {leg: [dist(p, c[k], c[k + 1]) for k in range(len(LEG_BONES))] for leg, c in chains.items()}
        leg = min(near, key=lambda n: min(near[n]))
        brush = [dist(p, tail[k], tail[k + 1]) for k in range(3)]
        if p.z < tail[0].z + 0.04 * hw and min(brush) < min(near[leg]):  # a tail that hangs among the hind legs is no leg's
            w = [1.0 / (x + 0.02 * hw) ** 4 for x in brush]
            for g in [g.group for g in v.groups]:
                obj.vertex_groups[g].remove([v.index])
            for k, x in enumerate(w):
                obj.vertex_groups[f"tail{k + 1}"].add([v.index], x / sum(w), "REPLACE")
            continue
        if share <= 0.0 or min(near[leg]) > A["reach"][0][1] * hw * 1.5:
            continue
        old = {names[g.group]: g.weight for g in v.groups}
        d = near[leg]
        # Which bone: inverse distance to the fourth, a short soft blend across each joint.
        w = [1.0 / (x + 0.01 * hw) ** 4 for x in d]
        new = {f"{leg}_{bn}": x / sum(w) for bn, x in zip(LEG_BONES, w)}
        total = sum(old.values()) or 1.0
        for name in set(old) | set(new):
            x = (1.0 - share) * old.get(name, 0.0) / total + share * new.get(name, 0.0)
            obj.vertex_groups[name].add([v.index], x, "REPLACE")


def _blend_skin(obj, hw: float, rounds: int) -> None:
    """Long hair joins leg and belly in one skin, where a rule by place alone puts neighbours on different bones and
    draws webs between them. Each round gives every vertex above the paws half of its neighbours' mean weights."""
    n, names = len(obj.data.vertices), [g.name for g in obj.vertex_groups]
    W = np.zeros((n, len(names)), np.float32)
    for v in obj.data.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    W /= np.maximum(1e-6, W.sum(1))[:, None]
    e = np.array([tuple(x.vertices) for x in obj.data.edges])
    deg = np.maximum(1, np.bincount(e.ravel(), minlength=n))[:, None]
    y = np.array([_b2g(v.co).y for v in obj.data.vertices])
    much = 0.5 * np.clip((y / hw - 0.10) / 0.06, 0.0, 1.0)[:, None]
    for _ in range(rounds):
        mean = np.zeros_like(W)
        np.add.at(mean, e[:, 0], W[e[:, 1]])
        np.add.at(mean, e[:, 1], W[e[:, 0]])
        W += much * (mean / deg - W)
    # The game keeps four bones a vertex.
    W[W < np.sort(W, 1)[:, -4][:, None]] = 0.0
    W /= W.sum(1)[:, None]
    for g, vg in enumerate(obj.vertex_groups):
        on = np.nonzero(W[:, g])[0]
        vg.remove([int(i) for i in np.nonzero(W[:, g] == 0)[0]])
        for i in on:
            vg.add([int(i)], float(W[i, g]), "REPLACE")


def _square_stance(J) -> dict:
    """Straightens a turned head (ANATOMY turned_head), then squares the legs. Pose that moves both hooves of a pair to the pair's mean z, on the ground. Two-bone solve in the side
    plane: the upper bone (shoulder-elbow, hip-stifle) and the rest of the leg as one rigid piece, bending at
    the elbow or stifle the way the generator's leg already bends."""
    pose = {}
    if J["head_yaw"] or J["neck_yaw"]:  # look straight ahead: neck back to the middle, the head makes up the rest
        pose["neck1"] = [((0, 1, 0), -J["neck_yaw"])]
        pose["head"] = [((0, 1, 0), J["neck_yaw"] - J["head_yaw"])]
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
LIE_DROP = 0.48


# Walk (P-14): a four-beat walk built from hoof paths, not from swinging joints. Each hoof is planted for
# WALK_DUTY of the cycle and slides back under the body by exactly the distance the body moves, then swings
# forward in an arc; the leg joints are solved to reach the hoof every key. The stride (body travel per cycle)
# is written to the GLB so the game can drive the clip from distance travelled: no foot slide by construction.
LIE_HIND = (-45.0, 120.0, -115.0)  # hind upper, lower, cannon in the lie (tuned on the P-14 skeleton)
WALK_DUTY = 0.62  # share of the cycle each hoof is on the ground (walk: over 0.5, so 2-3 hooves always down)
WALK_KEYS = 24
WALK_CENTRE_PULL = 1.0
WALK_LIFT = {"front": 0.11, "hind": 0.08}  # hoof clearance at mid swing, x withers height
# Distal joint flex in swing (degrees): the front knee (carpus) folds the cannon back, the hock folds it forward.
WALK_FLEX = {"front": -80.0, "hind": 35.0}
WALK_PASTERN = {"front": -45.0, "hind": -30.0}  # pastern trails in swing
FETLOCK_DROP = 8.0  # degrees the pastern lies flatter at mid stance (fetlock sinks under load)


def _side_angle(v) -> float:
    """Angle in the side plane, z forward and y up (game frame). +X rotation of a bone lowers it."""
    return math.atan2(v.y, v.z)


def _leg_rest(arm, key):
    from mathutils import Vector
    pts = []
    for bn in LEG_BONES:
        b = arm.data.bones[f"{key}_{bn}"]
        pts.append(_b2g(b.head_local))
    pts.append(_b2g(arm.data.bones[f"{key}_pastern"].tail_local))
    return [Vector((0.0, p.y, p.z)) for p in pts]


def _planted_walk(arm, hw, D, stride, steps):
    from mathutils import Vector
    legs = {}
    for key, _ in steps:
        P = _leg_rest(arm, key)
        segs = [P[i + 1] - P[i] for i in range(4)]
        legs[key] = (P, segs, [_side_angle(v) for v in segs])
    # Each pair's hoof paths share one centre (the gait must be symmetric), set between the rest hooves and the
    # point under the top joints where the leg has equal reach forward and back (WALK_CENTRE_PULL of the way).
    centre = {}
    for end in ("front", "hind"):
        keys = [k for k, _ in steps if k.startswith(end)]
        rest_z = sum(legs[k][0][4].z for k in keys) / 2
        reach_z = sum(legs[k][0][0].z + legs[k][0][4].z - legs[k][0][3].z for k in keys) / 2
        for k in keys:
            centre[k] = rest_z + WALK_CENTRE_PULL * (reach_z - rest_z)
    st = stride * hw * WALK_DUTY  # hoof travel under the body during stance

    def pose_leg(key, p, drop=0.0, need_only=False):
        P, segs, rest = legs[key]
        end = key.split("_")[0]
        top, z0 = P[0] - Vector((0.0, drop, 0.0)), centre[key]
        smooth = lambda u: u * u * (3 - 2 * u)
        if p < WALK_DUTY:
            u = p / WALK_DUTY
            hz, hy = z0 + st / 2 - u * st, 0.0
            flex, past = 0.0, -FETLOCK_DROP * math.sin(math.pi * u)
        else:
            u = (p - WALK_DUTY) / (1 - WALK_DUTY)
            hz, hy = z0 - st / 2 + smooth(u) * st, WALK_LIFT[end] * hw * math.sin(math.pi * u)
            bump = math.sin(math.pi * min(1.0, u * 1.25))
            flex, past = WALK_FLEX[end] * bump, WALK_PASTERN[end] * bump
        hoof = Vector((0.0, hy, hz))
        # Pastern: rest direction, trailing in swing / sinking in stance (angles in radians, side plane).
        a_p = rest[3] + math.radians(past)
        L = [v.length for v in segs]
        fet = hoof - Vector((0.0, math.sin(a_p), math.cos(a_p))) * L[3]
        # Lower + cannon as one rigid piece with the distal joint flexed by `flex`. Where the hoof path is out of
        # reach (start and end of stance), the distal joint opens a little first, as a horse's does at hoof strike.
        def piece_of(fx):
            rel_ = rest[2] - rest[1] + math.radians(fx)
            # In the lower bone's own frame (lower along +z): the cannon sits at the relative angle rel_.
            pc = Vector((0.0, 0.0, L[1])) + Vector((0.0, math.sin(rel_), math.cos(rel_))) * L[2]
            return rel_, pc
        need = (fet - top).length
        open_dir = -1.0 if WALK_FLEX[end] > 0 else 1.0
        if need_only:
            longest = max((piece_of(flex + open_dir * k)[1].length for k in range(31)))
            return need - (L[0] + longest) * 0.995
        rel, piece = piece_of(flex)
        if L[0] + piece.length < need * 1.002:
            # Open the joint towards straight, at most 30 degrees, keeping the longest reach.
            cands = [piece_of(flex + open_dir * k) for k in range(31)]
            rel, piece = next((c for c in cands if L[0] + c[1].length >= need * 1.002),
                              max(cands, key=lambda c: c[1].length))
        L2, phi = piece.length, math.atan2(piece.y, piece.z)
        d = fet - top
        dist = min(d.length, (L[0] + L2) * 0.999)
        base = math.atan2(d.y, d.z)
        cos_a = (L[0] ** 2 + dist ** 2 - L2 ** 2) / (2 * L[0] * dist)
        a = math.acos(max(-1.0, min(1.0, cos_a)))
        best = None
        for sgn in (1, -1):
            up = base + sgn * a
            knee = top + Vector((0.0, math.sin(up), math.cos(up))) * L[0]
            lo = math.atan2((fet - knee).y, (fet - knee).z) - phi
            err = abs(math.remainder(up - rest[0], 2 * math.pi)) + abs(math.remainder(lo - rest[1], 2 * math.pi))
            if best is None or err < best[0]:
                best = (err, up, lo)
        _, a_u, a_l = best
        a_c = a_l + rel
        abs_d = [math.remainder(x - r, 2 * math.pi) for x, r in zip((a_u, a_l, a_c, a_p), rest)]
        X = (1, 0, 0)
        out, prev = {}, 0.0
        for bn, dlt in zip(LEG_BONES, abs_d):
            out[f"{key}_{bn}"] = [(X, -(dlt - prev))]
            prev = dlt
        return out

    def body_drop(ph):
        """The body sinks a little while a leg reaches far forward or back (the walk's rise and fall): just enough
        for every planted hoof to stay on its path."""
        drop = 0.0
        for _ in range(4):
            excess = max(pose_leg(k, (ph + o) % 1.0, drop, need_only=True) for k, o in steps)
            if excess <= 0:
                break
            drop += excess * 1.2
        return drop

    def walk(ph):
        pose = {}
        drop = body_drop(ph)
        for key, off in steps:
            pose.update(pose_leg(key, (ph + off) % 1.0, drop))
        a = math.sin(4 * math.pi * ph)
        pose["chest"] = [((0, 1, 0), D(1.5) * math.sin(2 * math.pi * ph))]
        pose["neck1"] = [((1, 0, 0), D(3) * a)]
        pose["head"] = [((1, 0, 0), D(-2) * a)]
        pose["tail1"] = [((0, 1, 0), D(4) * math.sin(2 * math.pi * ph))]
        return pose, (0, -drop, 0)

    walk.drops = [body_drop(i / WALK_KEYS) for i in range(WALK_KEYS)]

    return walk, centre


def _check_planted(arm, walk, centre, hw, stride, steps):
    """Every hoof's ground contact moves back at exactly the stride speed during stance (body frame): with the body
    carried forward at strideM per cycle the hoof is then still on the ground. Fails the build otherwise."""
    st = stride * hw * WALK_DUTY
    worst, where = 0.0, ""
    # The clips are on NLA tracks now: switch them off, or the depsgraph replaces the pose set here with theirs.
    ad = arm.animation_data
    use_nla, ad.use_nla = ad.use_nla, False
    for i in range(WALK_KEYS):
        ph = i / WALK_KEYS
        pose, off = walk(ph)
        rig.set_pose(arm, pose, off, "root")
        bpy.context.view_layer.update()
        for key, o in steps:
            p = (ph + o) % 1.0
            if p >= WALK_DUTY:
                continue
            tip = _b2g(arm.matrix_world @ arm.pose.bones[f"{key}_pastern"].tail)
            want_z = centre[key] + st / 2 - (p / WALK_DUTY) * st
            err = max(abs(tip.z - want_z), abs(tip.y))
            if err > worst:
                worst, where = err, f"{key} at stance {p / WALK_DUTY:.2f} (dz {tip.z - want_z:+.3f}, dy {tip.y:+.3f})"
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    ad.use_nla = use_nla
    if worst > 0.01 * hw + 0.005:
        raise RuntimeError(f"walk: planted hoof misses its ground path by {worst:.3f} m: {where}")
    print(f"walk: planted hooves within {worst * 1000:.1f} mm of the ground path; body drop up to {max(walk.drops) * 1000:.0f} mm")
    return worst


def _clips(arm, walk_frames: int, hw: float, stride: float, steps):
    if walk_frames % (WALK_KEYS // 2):
        print(f"WARNING: walkFrames {walk_frames} puts walk keys between frames: planted feet surge a little (use a multiple of {WALK_KEYS // 2})")
    X, Y = (1, 0, 0), (0, 1, 0)
    D = rig.deg

    walk, centre = _planted_walk(arm, hw, D, stride, steps)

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
            pose[f"hind_{side}_upper"] = [(X, D(LIE_HIND[0]))]
            pose[f"hind_{side}_lower"] = [(X, D(LIE_HIND[1]))]
            pose[f"hind_{side}_cannon"] = [(X, D(LIE_HIND[2]))]
            pose[f"hind_{side}_pastern"] = [(X, D(0))]
        pose["neck1"] = [(X, D(-6))]
        return pose, (0, -LIE_DROP * hw, 0)

    rig.add_clip(arm, "idle", rig.cycle(8, 120, idle), "root")
    rig.add_clip(arm, "lie", [(0, *lie(0)), (1, *lie(0))], "root")
    rig.add_clip(arm, "walk", rig.cycle(WALK_KEYS, walk_frames, walk), "root")
    planted = _check_planted(arm, walk, centre, hw, stride, steps)
    # Read by the game (src/sim/gait.ts) to drive the walk by distance; tests/gait.test.mjs checks it.
    arm["gait"] = {"walk": {"strideM": round(stride * hw, 4), "duty": WALK_DUTY,
                            "plantedErrM": round(planted, 4), "bodyDropM": round(max(walk.drops), 4)}}
    rig.add_clip(arm, "graze", rig.cycle(8, 96, graze), "root")
    return walk


def _sit_up(arm, obj, hw: float, tail_round: bool, sink: float, fold: float, tail_lower: float, tail_curl: float, most: float, tail_side: float) -> tuple[dict, tuple, dict]:
    """A dog sitting on its haunches: the fore legs stand as at rest, the trunk leans back about the shoulders, the
    hind legs fold with hock and paw flat on the ground. How far it leans is solved on the dog's own skin: until
    the haunches touch the ground, or are `sink` (x withers height) into it: long hair gives way, and without that a
    dog on short legs would hardly lean. With `tail_curl` the tail lies on its
    side, so that the bend it hangs with goes round the haunch towards the paws, and each further joint bends by so much more. Returns the pose, the root offset that puts the origin on the ground under the
    middle of the seated dog, and its measures."""
    X = (1, 0, 0)
    ad = arm.animation_data
    use_nla, ad.use_nla = ad.use_nla, False
    dg = bpy.context.evaluated_depsgraph_get()
    head = lambda n: _b2g(arm.data.bones[n].head_local)
    turn = lambda v, a: Vector((v.x, v.y * math.cos(a) + v.z * math.sin(a), v.z * math.cos(a) - v.y * math.sin(a)))  # nose up by a
    legs = {s: _leg_rest(arm, f"hind_{s}") for s in ("L", "R")}
    behind = max(p[1].z for p in legs.values())  # behind the stifles: a low belly is not what a dog sits on
    haunch = [i for i, v in enumerate(obj.data.vertices)
              if _b2g(v.co).z < behind and sum(g.weight for g in v.groups if obj.vertex_groups[g.group].name == "hips") > 0.5]
    # A paw lies on its sole: the hock is as high above the ground as its skin is thick there (low part of the hind leg at rest).
    sole = 0.045 * hw

    def at(lean):
        chest = lean * SIT_CHEST
        # Where the hips' and the chest's turns put the shoulder; the root brings it back to its place at rest.
        rump, mid, shoulder = head("hips"), head("chest"), head("front_L_upper")
        now = rump + turn(mid - rump, lean) + turn(shoulder - mid, chest)
        off = shoulder - now
        pose = {"hips": [(X, -lean)], "chest": [(X, lean - chest)], "neck1": [(X, chest * SIT_HEAD[0])], "head": [(X, chest * SIT_HEAD[1])]}
        tail = _b2g(arm.data.bones["tail3"].tail_local) - head("tail1")
        # Back and nearly level, then round to the right (game -X); the last turn takes out the lean of the hips.
        level = -math.remainder(SIT_TAIL[0] - _side_angle(tail), 2 * math.pi) - tail_lower
        pose["tail1"] = [(X, level), ((0, 1, 0), tail_side), (X, lean)]
        if tail_curl:
            pose["tail1"].insert(0, (tuple(tail.normalized()), math.radians(-90.0)))
            pose["tail2"] = pose["tail3"] = [(X, tail_curl)]
        if not tail_round:  # a curl carried over the back stays there (spec sitTail "up"): a small dog has room for it
            pose["tail1"] = [(X, lean * 0.6)]
        for s in ("L", "R"):
            pose[f"front_{s}_upper"] = [(X, chest)]
            P = legs[s]
            segs = [P[i + 1] - P[i] for i in range(4)]
            L, rest = [v.length for v in segs], [_side_angle(v) for v in segs]
            r2 = Vector((0.0, rump.y, rump.z))
            hip = r2 + turn(P[0] - r2, lean) + Vector((0.0, off.y, off.z))
            # The hock lands under the hip, as far as the two bones allow; the stifle points forward.
            dy = sole - hip.y
            d = max(abs(dy), abs(L[0] - L[1]) * 1.02, fold * (L[0] + L[1]))
            d = min(d, (L[0] + L[1]) * 0.98)
            hock = Vector((0.0, sole, hip.z + math.sqrt(max(0.0, d * d - dy * dy))))
            base = math.atan2(hock.y - hip.y, hock.z - hip.z)
            a = math.acos(max(-1.0, min(1.0, (L[0] ** 2 + d * d - L[1] ** 2) / (2 * L[0] * d))))
            up = base + a  # of the two ways to fold, the one with the stifle in front and up
            stifle = hip + Vector((0.0, math.sin(up), math.cos(up))) * L[0]
            low = math.atan2(hock.y - stifle.y, hock.z - stifle.z)
            # From the hock to the fetlock the foot lies flat, forward; the paw stands on its sole exactly as at rest.
            want = (up, low, math.asin(max(-1.0, min(1.0, (P[3].y - sole) / L[2]))), rest[3])
            prev = lean  # the hips already turned the whole leg
            for bn, w, r in zip(LEG_BONES, want, rest):
                dlt = math.remainder(w - r, 2 * math.pi)
                pose[f"hind_{s}_{bn}"] = [(X, -(dlt - prev))]
                prev = dlt
        rig.set_pose(arm, pose, tuple(off), "root")
        dg.update()
        V = [_b2g(obj.matrix_world @ v.co) for v in obj.evaluated_get(dg).data.vertices]
        return pose, off, V

    lo, hi = 0.0, math.radians(most)
    for _ in range(14):
        lean = (lo + hi) / 2
        _, _, V = at(lean)
        if min(V[i].y for i in haunch) > -sink * hw:
            lo = lean
        else:
            hi = lean
    pose, off, V = at(lo)
    down = [p for p in V if p.y < 0.06 * hw]
    z = (min(p.z for p in down) + max(p.z for p in down)) / 2
    gap = min(V[i].y for i in haunch)
    size = {"heightM": max(p.y for p in V), "lengthM": max(p.z for p in V) - min(p.z for p in V), "widthM": max(p.x for p in V) - min(p.x for p in V),
            "baseM": max(p.z for p in down) - min(p.z for p in down), "leanDeg": math.degrees(lo)}
    lowest = min(p.y for p in V)
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    ad.use_nla = use_nla
    print(f"sitUp: {({k: round(v, 3) for k, v in size.items()})}; haunches {gap * 1000:.0f} mm above the ground, lowest skin {lowest * 1000:.0f} mm")
    if gap > 0.02 * hw or lowest < -(0.04 + sink) * hw:
        deep = min(range(len(V)), key=lambda i: V[i].y)
        whose = [(obj.vertex_groups[g.group].name, round(g.weight, 2)) for g in obj.data.vertices[deep].groups]
        raise RuntimeError(f"sitUp: haunches {gap:.3f} m above the ground, lowest skin at {lowest:.3f} m: {whose}")
    return pose, (0.0, off.y, off.z - z), {k: round(v, 3) for k, v in size.items()}


def _check_barrel(arm, obj, walk, hw, A) -> float:
    """The barrel between the legs moves as one piece while walking: no skin pulled along by the legs (the
    jelly belly Gilles saw 22 Dec). Measured on the skinned mesh at every walk key, after taking out the body's
    rise and fall; fails the build above 2% of the withers height."""
    from mathutils import Vector
    ad = arm.animation_data
    use_nla, ad.use_nla = ad.use_nla, False
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    base = [_b2g(obj.matrix_world @ v.co) for v in obj.evaluated_get(dg).data.vertices]
    # Between the elbows and the stifles, clear of the shoulder and thigh muscles (the anatomy's reach).
    zf = min(_b2g(arm.data.bones[f"front_{s}_lower"].head_local).z for s in "LR")
    zh = max(_b2g(arm.data.bones[f"hind_{s}_lower"].head_local).z for s in "LR")
    lo, hi = zh + A["reach"][0][1] * hw, zf - A["reach"][0][1] * hw
    idx = [i for i, p in enumerate(base) if lo < p.z < hi and p.y > 0.45 * hw]
    worst, where = 0.0, None
    for i in range(WALK_KEYS):
        pose, off = walk(i / WALK_KEYS)
        rig.set_pose(arm, pose, off, "root")
        dg.update()
        V = [_b2g(obj.matrix_world @ v.co) for v in obj.evaluated_get(dg).data.vertices]
        dy = sum(V[k].y - base[k].y for k in idx) / len(idx)
        for k in idx:
            d = ((V[k] - base[k]) - Vector((0, dy, 0))).length
            if d > worst:
                worst, where = d, (base[k], [(obj.vertex_groups[g.group].name, round(g.weight, 2)) for g in obj.data.vertices[k].groups])
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    ad.use_nla = use_nla
    if worst > 0.02 * hw:
        raise RuntimeError(f"walk: barrel skin moves {worst * 1000:.0f} mm against the body (legs pull on it): {where}")
    print(f"walk: barrel within {worst * 1000:.1f} mm of rigid ({len(idx)} vertices)")
    return worst


def _check_skin(arm, obj, clip: str, poses: list, limit: float) -> float:
    """No skin tears: over the clip's poses, no edge of the mesh grows by more than `limit` metres. (The barrel and
    hoof checks both pass on a paw drawn out into a spike.)"""
    ad = arm.animation_data
    use_nla, ad.use_nla = ad.use_nla, False
    dg = bpy.context.evaluated_depsgraph_get()
    n = len(obj.data.vertices)
    edges = np.empty(len(obj.data.edges) * 2, np.int32)
    obj.data.edges.foreach_get("vertices", edges)
    edges = edges.reshape(-1, 2)

    def lengths():
        dg.update()
        co = np.empty(n * 3, np.float32)
        obj.evaluated_get(dg).data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        return np.linalg.norm(co[edges[:, 0]] - co[edges[:, 1]], axis=1)

    rig.set_pose(arm, {}, (0, 0, 0), "root")
    rest = lengths()
    grow = np.zeros(len(edges), np.float32)
    for pose, off in poses:
        rig.set_pose(arm, pose, off, "root")
        grow = np.maximum(grow, lengths() - rest)
    rig.set_pose(arm, {}, (0, 0, 0), "root")
    ad.use_nla = use_nla
    k = int(grow.argmax())
    where = _b2g(obj.data.vertices[int(edges[k, 0])].co)
    text = f"skin stretches up to {grow[k] * 1000:.0f} mm at ({where.x:.2f}, {where.y:.2f}, {where.z:.2f})"
    if grow[k] > limit:
        raise RuntimeError(f"{clip}: {text}: vertices of one patch follow different bones")
    print(f"{clip}: {text}")
    return float(grow[k])


def _points(obj, A: dict) -> list:
    """What the skeleton is measured on: the vertices, or, where a smooth flank leaves too few of them (ANATOMY "sampled"),
    points spread evenly over the faces as well."""
    P = [_b2g(v.co) for v in obj.data.vertices]
    if A.get("sampled"):
        co = [v.co for v in obj.data.vertices]
        step = 0.015 * max(p.y for p in P)
        for f in obj.data.polygons:
            a, b, c = (co[i] for i in f.vertices)
            n = math.ceil(max((a - b).length, (b - c).length, (c - a).length) / step)
            P += [_b2g(a + (b - a) * (i / n) + (c - a) * (j / n)) for i in range(n + 1) for j in range(n + 1 - i) if 0 < i + j and i < n and j < n]
    return P


def build_quadruped(spec: dict):
    o = spec["organic"]
    hw = o["withersHeight"]
    A = ANATOMY[o.get("anatomy", "horse")]
    # First pass at a nominal height to measure the withers share, then rescale so the withers are hw.
    obj = prepare(spec, 1.0)
    P = _points(obj, A)
    fz = sum(p.z for p in P if p.y < 0.03 and p.z > 0) / max(1, sum(1 for p in P if p.y < 0.03 and p.z > 0))
    back = [p for p in P if abs(p.z - (fz - 0.06)) < 0.02 and abs(p.x) < 0.08]
    withers_share = max(p.y for p in back)
    s = hw / withers_share
    obj.data.transform(Matrix.Scale(s, 4))
    obj.data.update()
    P = _points(obj, A)

    J = _measure(P, hw, A)
    if o.get("straightFore"):  # in long hair the wrist's place is a guess: this share of the way to the line from elbow to fetlock
        for side in ("L", "R"):
            a, k, b = (J[f"front_{side}_{n}"] for n in ("elbow", "knee", "fetlock"))
            on = a.lerp(b, (a.y - k.y) / (a.y - b.y))
            k.x, k.z = (getattr(k, c) + o["straightFore"] * (getattr(on, c) - getattr(k, c)) for c in "xz")
    arm = rig.build_armature(spec["id"] + "-rig", _bones(J, A))
    bone_heat(obj, arm, hw, spec["id"])
    _rigid_trunk_weights(obj, J, hw, A)
    if A["own_legs"]:
        _own_leg_weights(obj, J, hw, A, o.get("bellyFrom", BELLY_FROM))
    if o.get("blendSkin"):
        _blend_skin(obj, hw, o["blendSkin"])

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
    if o.get("hooves"):
        fit_hooves(obj, arm, hw)
    walk = _clips(arm, o.get("walkFrames", 36), hw, o.get("walkStride", A["stride"]), A["steps"])
    arm["gait"]["walk"]["barrelWobbleM"] = round(_check_barrel(arm, obj, walk, hw, A), 4)
    _check_skin(arm, obj, "walk", [walk(i / WALK_KEYS) for i in range(WALK_KEYS)], SKIN_STRETCH * hw)
    if A["sits"]:
        pose, off, size = _sit_up(arm, obj, hw, o.get("sitTail", "round") == "round", o.get("sitSink", 0.0), o.get("sitFold", SIT_FOLD), math.radians(o.get("sitTailLower", 0.0)), math.radians(o.get("sitTailCurl", 0.0)), o.get("sitMax", SIT_MAX),
                                  math.radians(o.get("sitTailSide", SIT_TAIL[1])))
        _check_skin(arm, obj, "sitUp", [(pose, off)], SIT_STRETCH * hw)
        rig.add_clip(arm, "sitUp", [(0, pose, off), (1, pose, off)], "root")
        arm["sitUp"] = size
    return [arm, obj]
