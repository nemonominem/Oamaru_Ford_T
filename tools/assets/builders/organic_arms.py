"""The arms of a generated figure that holds something (U-072): the driver's own sleeves, cuffs and hands, kept as the
generator made them and given the bones to use them. One surface from the shoulder to the fingertips, one picture.

Until 25 Dec 2026 the driver's arms were cut off and replaced by tubes and code-made hands ("Forearm is basic cylinder
with weird hands dropping down from it", Gilles). What this module adds instead, per side:

    upperarm -> elbow            half of what the forearm bends, so the sleeve goes round the joint in two easy steps and
                                 keeps its girth, instead of folding "like a balloon" (18 Dec 2026)
             -> forearm          bends at the elbow, never turns about itself
                  -> twist       half of the hand's turn (pronation), in the middle of the forearm
                  -> cuff        all of it, at the end of the sleeve
                  -> hand -> index1..3, middle1..3, ring1..3, pinky1..3, thumb1..3

`elbow`, `twist` and `cuff` are helpers: rig.set_pose() works `elbow` out in clips, src/sim/driverRig.ts all three in the
game. The joints of the hand come from the source's hands.json (tools/assets/organic_hands.py); nothing is placed by eye.

The closed hand is worked out, not drawn: solve_grip() lays a bar of the rim's thickness against the palm along the
knuckles and bends each joint until the finger touches it. It is exported as the one-frame clip "grip"; the bone grip_X
lies in the middle of that bar. The hand's own axes go out as the armature's extras handFrame, for the game to aim by.
"""

from __future__ import annotations

import heapq
import json
import math
import random
from pathlib import Path

import bmesh
from mathutils import Matrix, Quaternion, Vector

from . import rig

REPO = Path(__file__).resolve().parents[3]
FINGERS = ("index", "middle", "ring", "pinky")
DIGITS = (*FINGERS, "thumb")
HELPERS = ("elbow", "twist", "cuff")

ELBOW_BLEND = 0.055  # half the length of sleeve that takes the bend, metres
# Where along the forearm (0 elbow, 1 wrist) the sleeve passes from one step of the turn to the next.
TURN_STEPS = ((0.18, 0.55), (0.55, 0.9))
WRIST_BLEND = (0.006, 0.024)  # past the wrist joint: the sleeve and cuff end here, the hand's skin begins
JOINT_BLEND = {1: 0.009, 2: 0.006, 3: 0.005}
FINGER_RADIUS = {"index": 0.0105, "middle": 0.0105, "ring": 0.01, "pinky": 0.009, "thumb": 0.0115}
# How far a joint bends from straight at most, degrees: knuckle, middle joint, end joint.
FINGER_LIMIT = (90, 105, 70)
BAR_BEYOND_KNUCKLES = -0.006  # the bar lies in the crease of the palm, a little behind the knuckles
KNUCKLE_LIFTS = 40  # degrees at most, for tip_share
SKIN_GIVES = 0.003  # the flesh of palm and fingers yields this much round the bar


def _unit(v: Vector) -> Vector:
    return v.normalized()


def _smooth(t: float) -> float:
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def _nearest_on(p: Vector, chain: list[Vector]) -> float:
    best = 1e9
    for a, b in zip(chain, chain[1:]):
        ab = b - a
        t = min(1.0, max(0.0, (p - a).dot(ab) / ab.length_squared))
        best = min(best, (p - a - ab * t).length)
    return best


def landmarks(spec: dict) -> dict:
    """hands.json beside the source, as points (they go through the same scaling as the mesh) and directions."""
    path = (REPO / spec["source"]["path"]).with_name("hands.json")
    data = json.loads(path.read_text())
    out = {}
    for side in ("L", "R"):
        m = data[side]
        out[side] = {"wrist": Vector(m["wrist"]), **{k: Vector(m[k]) for k in "dgn"},
                     "fingers": {f: [Vector(p) for p in chain] for f, chain in m.get("fingers", {}).items()},  # closed fists have none
                     "ease": spec["organic"].get("driver", {}).get("sleeveEase")}
    return out


def to_figure(marks: dict, placed: Matrix, b2g) -> None:
    """Blender source coordinates -> the figure's game coordinates, in place."""
    for m in marks.values():
        m["wrist"] = b2g(placed @ m["wrist"])
        for k in "dgn":
            m[k] = _unit(b2g(m[k]))
        m["fingers"] = {f: [b2g(placed @ p) for p in chain] for f, chain in m["fingers"].items()}


def turned(hand: dict, about: Vector, q: Quaternion) -> dict:
    """The same hand after the arm has swung by q about the shoulder."""
    move = lambda p: about + q @ (p - about)
    return {"wrist": move(hand["wrist"]), **{k: q @ hand[k] for k in "dgn"},
            "fingers": {f: [move(p) for p in chain] for f, chain in hand["fingers"].items()}}


def bones(side: str, shoulder: Vector, elbow: Vector, hand: dict) -> list[tuple]:
    wrist, d = hand["wrist"], hand["d"]
    out = [
        (f"upperarm_{side}", "chest", shoulder, elbow),
        (f"elbow_{side}", f"upperarm_{side}", elbow, wrist),
        (f"forearm_{side}", f"upperarm_{side}", elbow, wrist),
        (f"twist_{side}", f"forearm_{side}", elbow.lerp(wrist, 0.5), elbow.lerp(wrist, 1.0)),
        (f"cuff_{side}", f"forearm_{side}", wrist, wrist + (wrist - elbow) * 0.2),
        (f"hand_{side}", f"forearm_{side}", wrist, wrist + d * 0.08),
        (f"grip_{side}", f"hand_{side}", wrist + d * 0.08, wrist + d * 0.08 + hand["g"] * 0.06),
    ]
    for finger, chain in hand["fingers"].items():
        parent = f"hand_{side}"
        for i, (a, b) in enumerate(zip(chain, chain[1:]), 1):
            out.append((f"{finger}{i}_{side}", parent, a, b))
            parent = f"{finger}{i}_{side}"
    return out


def is_own_bone(name: str) -> bool:
    """Bones whose weights this module sets itself; bone heat must not see them."""
    return name.startswith(HELPERS + DIGITS + ("grip", "seat", "knee"))


def _digit_shares(p: Vector, chain: list[Vector]) -> list[float]:
    """How much of p hangs on [the hand, bone 1, bone 2, bone 3] of a digit whose joints are `chain` = [wrist, j1, j2, j3, tip]:
    each joint hands over within JOINT_BLEND of the plane that halves its angle."""
    past = []
    for i in (1, 2, 3):
        way = _unit(_unit(chain[i] - chain[i - 1]) + _unit(chain[i + 1] - chain[i])) if i > 1 else _unit(chain[2] - chain[1])
        half = JOINT_BLEND[i]
        past.append(_smooth(((p - chain[i]).dot(way) + half) / (2 * half)))
    a, b, c = past
    return [1 - a, a * (1 - b), a * b * (1 - c), a * b * c]


def arm_shares(p: Vector, side: str, shoulder: Vector, elbow: Vector, hand: dict) -> dict:
    """The weights of a point of the arm below the shoulder."""
    wrist = hand["wrist"]
    upper, fore = _unit(elbow - shoulder), _unit(wrist - elbow)
    bend = (p - elbow).dot(_unit(upper + fore))
    length = (wrist - elbow).length
    beyond = (p - wrist).dot(fore)
    in_hand = _smooth((beyond - WRIST_BLEND[0]) / (WRIST_BLEND[1] - WRIST_BLEND[0]))
    out: dict[str, float] = {}

    def give(name: str, w: float) -> None:
        if w > 1e-4:
            out[f"{name}_{side}"] = out.get(f"{name}_{side}", 0.0) + w

    before, after = _smooth(bend / ELBOW_BLEND + 1), _smooth(bend / ELBOW_BLEND)
    along = (p - elbow).dot(fore) / length
    one, two = (_smooth((along - a) / (b - a)) for a, b in TURN_STEPS)
    sleeve = 1 - in_hand
    give("upperarm", sleeve * (1 - before))
    give("elbow", sleeve * (before - after))
    give("forearm", sleeve * after * (1 - one))
    give("twist", sleeve * after * (one - two))
    give("cuff", sleeve * after * two)
    if in_hand > 0:
        far = {f: _nearest_on(p, [wrist, *chain]) for f, chain in hand["fingers"].items()}
        finger = min(FINGERS, key=far.get)
        thumb = _smooth((far[finger] - far["thumb"]) / 0.006 + 0.5)
        for name, share in ((finger, 1 - thumb), ("thumb", thumb)):
            for i, w in enumerate(_digit_shares(p, [wrist, *hand["fingers"][name]])):
                give(f"{name}{i}" if i else "hand", in_hand * share * w)
    return out


# ---- the closed hand -------------------------------------------------------------------------------------------------


def _axis_distance(p: Vector, centre: Vector, axis: Vector) -> float:
    off = p - centre
    return (off - axis * off.dot(axis)).length


def _segment_axis_distance(a: Vector, b: Vector, centre: Vector, axis: Vector, steps: int = 12) -> float:
    return min(_axis_distance(a.lerp(b, i / steps), centre, axis) for i in range(steps + 1))


def solve_grip(hand: dict, palm: float, bar: float, lean: float, tip_share: float = 0.0, tip_flesh: dict | None = None,
               shift: float = 0.0) -> dict:
    """hand: its joints and axes; palm: how deep the palm's skin lies under the knuckle joints; bar: the bar's radius;
    lean: how much further than the row of knuckles the thumb's end of the bar leans towards the fingertips, radians, as a
    stick does in a relaxed fist; tip_share: the most a finger's last joint bends for each degree of its middle joint, 0 = no
    such rule (Gilles's accepted hands); tip_flesh: how much thicker the ends of a figure's fingers are than FINGER_RADIUS, metres by finger
    (the middle piece takes a third of it); shift: how far the hold lies from the middle of the hand towards the index finger, metres.
    Returns {"centre", "axis", "turns": {bone: [(axis, angle), ...]}, "gap": {finger: metres from skin to bar}}."""
    d, n = hand["d"], hand["n"]
    fingers = hand["fingers"]
    knuckles = [fingers[f][0] for f in FINGERS]
    axis = knuckles[0] - knuckles[3]
    axis = _unit(axis - n * axis.dot(n))
    hinge = axis  # the finger joints turn about the row of knuckles, wherever the bar lies
    axis = Quaternion(n, lean if (Quaternion(n, 0.1) @ axis).dot(d) > axis.dot(d) else -lean) @ axis
    middle = sum(knuckles, Vector()) / 4
    centre = middle + n * (palm + bar - SKIN_GIVES) + d * BAR_BEYOND_KNUCKLES
    turns, gaps, laid = {}, {}, {}
    sign = 1 if (Quaternion(hinge, 0.1) @ d).dot(n) > 0 else -1  # which way round closes the hand

    def closed(f, held_back):
        """The finger bent joint by joint until it touches the bar; the knuckle stops held_back radians short of that."""
        chain, radius, bent = [p.copy() for p in fingers[f]], bar + FINGER_RADIUS[f] - SKIN_GIVES / 2, []
        thicker = [(tip_flesh or {}).get(f, 0.0) * share for share in (0.0, 0.3, 1.0)]
        for i in range(3):
            straight = chain[i] - (chain[i - 1] if i else chain[i] - d)
            now = straight.angle(chain[i + 1] - chain[i])
            step, turned = math.radians(1), -0.9 * now  # from nearly straight, whatever the generator's hand was doing
            while now + turned < math.radians(FINGER_LIMIT[i]):
                q = Quaternion(hinge, sign * (turned + step))
                tip = chain[i] + q @ (chain[i + 1] - chain[i])
                if _segment_axis_distance(chain[i].lerp(tip, 0.25), tip, centre, axis) < radius + thicker[i]:
                    break
                turned += step
            if i == 0:
                turned -= held_back
            q = Quaternion(hinge, sign * turned)
            for j in range(i + 1, 4):
                chain[j] = chain[i] + q @ (chain[j] - chain[i])
            bent.append((turned, now + turned))
        return chain, bent

    for f in FINGERS:
        chain, bent = closed(f, 0.0)
        if tip_share:
            # Both outer joints of a finger hang on one tendon: the last one bends less than the middle one. A knuckle
            # pressed flat on the bar leaves the middle joint nearly straight, so it lifts until the two are in proportion.
            tries = [closed(f, math.radians(a)) for a in range(0, KNUCKLE_LIFTS + 1, 2)]
            chain, bent = min(tries, key=lambda t: max(0.0, t[1][2][1] - tip_share * t[1][1][1]))
        turns.update({f"{f}{i + 1}": [(tuple(hinge), sign * turned)] for i, (turned, _) in enumerate(bent)})
        laid[f] = chain
        gaps[f] = min(_segment_axis_distance(a, b, centre, axis) for a, b in zip(chain[1:], chain[2:])) - bar - FINGER_RADIUS[f]

    thumb, r = fingers["thumb"], FINGER_RADIUS["thumb"]
    way = _unit(thumb[1] - thumb[0])
    bend = _unit(way.cross(_unit(centre - thumb[1])))

    def pose(x):
        turn = Vector(x[:3])
        q0 = Quaternion(turn, turn.length) if turn.length > 1e-6 else Quaternion()
        q1, q2 = Quaternion(bend, x[3]), Quaternion(bend, x[4])
        a = thumb[0] + q0 @ (thumb[1] - thumb[0])
        b = a + (q0 @ q1) @ (thumb[2] - thumb[1])
        return [thumb[0], a, b, b + (q0 @ q1 @ q2) @ (thumb[3] - thumb[2])]

    others = [a.lerp(b, i / 4) for f in FINGERS for a, b in zip(laid[f], laid[f][1:]) for i in range(5)]

    far_end = max((p - centre).dot(axis) for p in others) - 0.005  # the thumb closes over the bar beside the index, not along it

    def cost(x):
        chain = pose(x)
        c = 0.02 * Vector(x[:3]).length_squared + 0.004 * (x[3] ** 2 + x[4] ** 2)
        c += (max(0.0, (chain[3] - centre).dot(axis) - far_end) / 0.006) ** 2
        for a, b, share in ((chain[1], chain[2], 0.5), (chain[2], chain[3], 1.0)):
            for i in range(5):
                p = a.lerp(b, i / 4)
                off = (_axis_distance(p, centre, axis) - bar - r) / 0.01
                c += share * (off * off if off > 0 else 6 * off * off) / 5
                for o in others:
                    c += 4 * max(0.0, 1 - (p - o).length / (r + 0.007)) ** 2
        return c

    dice, x = random.Random(1914), [0.0] * 5
    least, spread = cost(x), 0.35
    for k in range(1600):
        y = [v + dice.gauss(0, spread) for v in x]
        y[3], y[4] = min(0.9, max(-0.2, y[3])), min(1.1, max(-0.1, y[4]))
        turn = Vector(y[:3])
        if turn.length > 0.9:
            continue
        c = cost(y)
        if c < least:
            least, x = c, y
        spread = 0.35 * (1 - k / 1600) + 0.01
    turn = Vector(x[:3])
    turns["thumb1"] = [(tuple(turn.normalized()) if turn.length > 1e-6 else (1, 0, 0), turn.length)]
    turns["thumb2"], turns["thumb3"] = [(tuple(bend), x[3])], [(tuple(bend), x[4])]
    laid["thumb"] = pose(x)
    gaps["thumb"] = _segment_axis_distance(laid["thumb"][2], laid["thumb"][3], centre, axis) - bar - r
    # The hold is the middle of what lies on the bar, so that both edges of the hand keep the same distance from the spokes.
    ends = [(p - centre).dot(axis) for chain in laid.values() for p in chain[2:]]
    centre = centre + axis * ((min(ends) + max(ends)) / 2 - 0.002 + shift)  # the little finger is the closer one
    return {"centre": centre, "axis": axis, "turns": turns, "gap": gaps, "laid": laid}


# ---- on the mesh ---------------------------------------------------------------------------------------------------


SLEEVE_RADIUS = 0.08  # of the height: a dust coat's; a spec's driver.sleeveRadius says otherwise
SHOULDER = 0.2  # from here down the sleeve is all arm; between it and the shoulder the coat takes over. A stout man's sleeve
# parts from his coat lower down: a spec's driver.sleeveFrom, metres


def _section(bm, sh: Vector, d: Vector, cut: float) -> list[Vector]:
    """Where the plane `cut` metres along d from sh crosses the sleeve. The plane goes on through the coat and the other
    arm; each section is one run of touching faces, and the sleeve's is the one nearest the axis."""
    points = {}
    for e in bm.edges:
        a, b = (rig.b2g(v.co) for v in e.verts)
        ta, tb = (a - sh).dot(d) - cut, (b - sh).dot(d) - cut
        if ta * tb < 0:
            points[e] = a.lerp(b, ta / (ta - tb))
    sections, left = [], set(points)
    while left:
        run, stack = set(), [left.pop()]
        while stack:
            e = stack.pop()
            run.add(e)
            for f in e.link_faces:
                for other in f.edges:
                    if other in left:
                        left.discard(other)
                        stack.append(other)
        sections.append(run)
    best = min(sections, key=lambda run: sum((points[e] - sh - d * cut).length for e in run) / len(run))
    return [points[e] for e in best]


def _middle(points) -> Vector:
    lo, hi = (Vector(tuple(f(p[i] for p in points) for i in range(3))) for f in (min, max))
    return (lo + hi) / 2


ELBOW_SHARE = 0.56  # upper arm of the way from shoulder to wrist (Drillis and Contini: 0.186 and 0.146 of the height)


def place_joints(obj, shoulder: Vector, hand: dict, elbow_share: float = ELBOW_SHARE, sleeve_from: float = SHOULDER) -> tuple[Vector, Vector]:
    """Shoulder and elbow in the middle of this coat's sleeve; `shoulder` is the figure's own estimate. The generated arm
    hangs straight, so the elbow is a share of the way from shoulder to wrist. Halfway, as until 26 Dec 2026, made the forearm a sixth too long."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    wrist, sh = hand["wrist"], shoulder
    for _ in range(3):
        d = _unit(wrist - sh)
        sh = sh + _middle(_section(bm, sh, d, sleeve_from)) - (sh + d * sleeve_from)
    d, way = _unit(wrist - sh), (wrist - sh).length * elbow_share
    elbow = _middle(_section(bm, sh, d, way))
    bm.free()
    return sh, elbow


def _let_go(verts, near, sleeve: list[float], coat: list[int], ease: float) -> None:
    """Where the sleeves were parted from the coat (organic_sleeves.py), the coat's lip lies as near to the arm as the sleeve does.
    From the coat, which stays, the share of the sleeve grows along the surface by 1 over `ease` metres at most. In place."""
    away = {i: 0.0 for i in coat}
    queue = [(0.0, i) for i in coat]
    heapq.heapify(queue)
    while queue:
        d, i = heapq.heappop(queue)
        if d > away[i]:
            continue
        for j in near[i]:
            far = d + (verts[i] - verts[j]).length
            if far < min(ease, away.get(j, ease)):
                away[j] = far
                heapq.heappush(queue, (far, j))
    for i, d in away.items():
        sleeve[i] = min(sleeve[i], d / ease)


def _find_arm(obj, shoulder: Vector, elbow: Vector, hand: dict, h: float, sleeve_radius: float, sleeve_from: float):
    """Every vertex, how far along the arm it lies, how far it belongs to the sleeve between coat (0) and arm (1), and which
    vertices are the arm below `sleeve_from`: those joined to the hand. Nothing further than `sleeve_radius` (share of the height) from the arm's
    line is sleeve."""
    verts = [rig.b2g(v.co) for v in obj.data.vertices]
    d = _unit(elbow - shoulder)
    along = [(p - shoulder).dot(d) for p in verts]
    radius = [(p - shoulder - d * t).length for p, t in zip(verts, along)]
    near = [[] for _ in verts]
    for e in obj.data.edges:
        a, b = e.vertices
        near[a].append(b)
        near[b].append(a)
    tip = hand["fingers"]["middle"][-1] if hand.get("fingers") else hand["wrist"] + hand["d"] * 0.08  # a fist is known by its wrist alone
    start = min(range(len(verts)), key=lambda i: (verts[i] - tip).length)
    arm, stack = {start}, [start]
    while stack:
        for j in near[stack.pop()]:
            if j not in arm and along[j] > sleeve_from:
                arm.add(j)
                stack.append(j)
    sleeve = [min(1.0, max(0.0, (t / sleeve_from - 0.1) / 0.5)) * min(1.0, max(0.0, (sleeve_radius * h - r) / (0.025 * h)))
              if t < sleeve_from + 1e-4 else 0.0 for t, r in zip(along, radius)]
    if sleeve_from > SHOULDER:
        _fade_under_arm(verts, near, along, radius, sleeve, arm, shoulder, d, h, sleeve_radius, sleeve_from)
    if hand.get("ease"):
        _let_go(verts, near, sleeve, [i for i, t in enumerate(along) if t > sleeve_from and i not in arm], hand["ease"])
    return verts, along, sleeve, arm


FADE_PASSES = 80


def _fade_under_arm(verts, near, along, radius, sleeve, arm, shoulder: Vector, d: Vector, h: float, sleeve_radius: float, sleeve_from: float) -> None:
    """A sleeve that joins its coat low down: between the two hangs the coat's flank, as near to the arm's line as the sleeve
    itself, so distance cannot tell them apart. On the side of the trunk the share passes evenly along the cloth instead, from the
    free sleeve (1) to the coat out of the sleeve's reach (0). Changes `sleeve` in place."""
    inwards = Vector((-1 if shoulder.x > 0 else 1, 0, 0))
    inwards = _unit(inwards - d * inwards.dot(d))
    free = [i for i, p in enumerate(verts) if i not in arm and 0 < along[i] < sleeve_from + 0.05
            and radius[i] < 2 * sleeve_radius * h and (p - shoulder).dot(inwards) > 0]
    share = {i: 1.0 for i in arm}
    for i in free:
        share[i] = sleeve[i]
    for _ in range(FADE_PASSES):
        for i in free:
            share[i] = sum(share.get(j, sleeve[j]) for j in near[i]) / len(near[i])
    for i in free:
        sleeve[i] = share[i]


def lengthen(obj, shoulder: Vector, elbow: Vector, hand: dict, h: float, length: float, sleeve_radius: float, sleeve_from: float = SHOULDER) -> Vector:
    """Generators draw arms short: 0.50 m from shoulder to wrist on this man of 1.78 m, so at the wheel they stood out straight.
    A man has 0.332 of his height, but measured from a joint higher up than the middle of a coat's sleeve, where place_joints() puts
    it: the right `length` is the one that brings the hanging wrist to 0.485 of the height (the figure check looks). Stretches the sleeve along the arm to it;
    the hand keeps its shape and moves out with it. Returns the elbow; `hand` is moved in place."""
    verts, along, sleeve, arm = _find_arm(obj, shoulder, elbow, hand, h, sleeve_radius, sleeve_from)
    way = hand["wrist"] - shoulder
    more, d = length - way.length, _unit(way)
    start, end = 0.2 * sleeve_from, way.length - 0.02
    shift = lambda t: d * (more * min(1.0, max(0.0, (t - start) / (end - start))))
    for v in obj.data.vertices:
        w = 1.0 if v.index in arm else sleeve[v.index]
        if w > 0:
            v.co = rig.g2b(verts[v.index] + shift((verts[v.index] - shoulder).dot(d)) * w)
    hand["wrist"] = hand["wrist"] + d * more
    hand["fingers"] = {f: [p + d * more for p in chain] for f, chain in hand.get("fingers", {}).items()}
    return elbow + shift((elbow - shoulder).dot(d))


def finer(obj, longest: float, there, leave=(), rounded: float = 0.0) -> None:
    """Halves the edges whose middle is `there` until none is longer than `longest`: what bends further than its faces are small shows corners. `leave`: vertices
    whose edges are left alone. `rounded` 0 leaves the surface where it is, 1 lets the new corners bulge as the surface round them does."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    alone = bm.verts.layers.int.new("alone")
    bm.verts.ensure_lookup_table()
    for i in leave:
        bm.verts[i][alone] = 1
    for _ in range(3):
        long = [e for e in bm.edges if e.calc_length() > longest and not any(v[alone] for v in e.verts)
                and there(rig.b2g((e.verts[0].co + e.verts[1].co) / 2))]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, smooth=rounded)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.layers.int.remove(alone)
    bm.to_mesh(obj.data)
    bm.free()


def finer_elbow(obj, shoulder: Vector, elbow: Vector, longest: float, reach: float = 0.13, thick: float = 0.12) -> None:
    """Before the weights: enough rings round the elbow for an arm that stays bent. `reach`: metres to either side of the joint."""
    d = (elbow - shoulder).normalized()
    finer(obj, longest, lambda p: abs((p - elbow).dot(d)) < reach and _axis_distance(p, elbow, d) < thick, rounded=0.5)


SLIM_EVEN = 5  # rings to either side
SLIM_FOLDS = 1.2  # how far a fold may stand out from the mean radius
SLIM_BESIDE = 0.55  # how much of the way beside the line the sleeve keeps at the wrist


def slim(obj, shoulder: Vector, elbow: Vector, hand: dict, h: float, target: dict, sleeve_radius: float, sleeve_from: float = SHOULDER) -> None:
    """A sleeve that hangs straight can be wide and lie beside the bones, and nobody sees it; at the wheel the same cloth became a bag under
    the elbow and a forearm thicker than the upper arm ("They look all broken", Gilles, 26 Dec 2026). From `sleeve_from` down each ring of the
    sleeve moves until its middle is on the arm's line (less and less towards the hand), and shrinks to `target`: its mean radius at {"upper", "elbow", "cuff"}, metres.
    Never widens; the shirt cuff keeps its place inside the sleeve, the hand its shape."""
    verts, along, _, arm = _find_arm(obj, shoulder, elbow, hand, h, sleeve_radius, sleeve_from)
    wrist, step = hand["wrist"], 0.012
    reach, at_elbow = (wrist - shoulder).length, (elbow - shoulder).length
    d = _unit(wrist - shoulder)
    along = {i: (verts[i] - shoulder).dot(d) for i in arm}
    line = lambda t: shoulder.lerp(elbow, t / at_elbow) if t < at_elbow else elbow.lerp(wrist, (t - at_elbow) / (reach - at_elbow))
    rings = []
    t = sleeve_from
    while t < reach + step:
        ring = [verts[i] - line(t) for i in arm if abs(along[i] - t) < step]
        if len(ring) > 7:
            middle = _middle(ring)
            middle -= d * middle.dot(d)
            rings.append((t, middle, sum(((p - middle) - d * (p - middle).dot(d)).length for p in ring) / len(ring)))
        t += step
    # A running mean over 13 cm: ring by ring the cloth would crumple, most of all where the shirt cuff begins.
    even = [(rings[k][0], sum((r[1] for r in near), Vector()) / len(near), sum(r[2] for r in near) / len(near))
            for k in range(len(rings)) for near in [rings[max(0, k - SLIM_EVEN):k + SLIM_EVEN + 1]]]

    def ring_at(t):
        k = min(range(len(even)), key=lambda k: abs(even[k][0] - t))
        o = min(len(even) - 1, max(0, k + (1 if t > even[k][0] else -1)))
        share = 0.0 if o == k else min(1.0, abs(t - even[k][0]) / abs(even[o][0] - even[k][0]))
        return even[k][1].lerp(even[o][1], share), even[k][2] * (1 - share) + even[o][2] * share

    for i in arm:
        t = along[i]
        w = _smooth((t - sleeve_from) / 0.06) * (1 - _smooth((t - reach) / 0.02))
        if w <= 0:
            continue
        middle, radius = ring_at(t)
        want = (target["upper"] + (target["elbow"] - target["upper"]) * _smooth((t - sleeve_from) / (at_elbow - sleeve_from)) if t < at_elbow
                else target["elbow"] + (target["cuff"] - target["elbow"]) * min(1.0, (t - at_elbow) / (reach - at_elbow)))
        off = verts[i] - line(t) - middle
        lengthwise = d * off.dot(d)
        across = (off - lengthwise) * min(1.0, want / radius)
        most = want * SLIM_FOLDS
        if across.length > want:  # a deep fold or a flap of the cuff is pressed in, evenly, short of `most`
            across *= (want + (most - want) * (1 - math.exp(-(across.length - want) / (most - want)))) / across.length
        # At the wrist the sleeve stays round its own hand, which the generator may have set a little beside the line.
        kept = SLIM_BESIDE * _smooth((t - at_elbow) / (reach - at_elbow))
        slimmed = line(t) + middle * kept + lengthwise + across
        obj.data.vertices[i].co = rig.g2b(verts[i].lerp(slimmed, w))


def weigh(obj, side: str, shoulder: Vector, elbow: Vector, hand: dict, h: float, sleeve_radius: float, sleeve_from: float = SHOULDER) -> None:
    """Replaces the weights of one arm. Below `sleeve_from` everything joined to the hand follows arm_shares(); above it the
    sleeve passes into the coat, and nothing but the sleeve moves with the arm: bone heat also gives the coat's front, sides
    and pockets to the arms that hung beside them, and an arm reaching for the wheel would tear those off the waistcoat."""
    verts, along, sleeve, arm = _find_arm(obj, shoulder, elbow, hand, h, sleeve_radius, sleeve_from)
    groups = obj.vertex_groups
    of_arm = {g.index for g in groups if g.name.endswith(f"_{side}")
              and g.name.startswith(("upperarm", "forearm", "hand", *HELPERS, *DIGITS))}
    for v in obj.data.vertices:
        i = v.index
        if i in arm:
            for g in groups:
                g.remove([i])
            for name, w in arm_shares(verts[i], side, shoulder, elbow, hand).items():
                (groups.get(name) or groups.new(name=name)).add([i], w, "REPLACE")
            continue
        t, w = along[i], sleeve[i]
        others = [g for g in v.groups if g.group not in of_arm]
        total = sum(g.weight for g in others)
        for g in others:
            g.weight *= (1 - w) / max(total, 1e-6)
        for index in of_arm:
            groups[index].remove([i])
        if w > 0:
            groups[f"upperarm_{side}"].add([i], w, "REPLACE")


def straighten_trunk(obj, J: dict, h: float) -> None:
    """From the hips to the armpits the coat follows the trunk by height alone. What bone heat gave there was shared with the
    arms that hung beside it; without them it changes from fold to fold, and the coat tore open at the sides when he leaned back."""
    groups = obj.vertex_groups
    trunk = [groups[name] for name in ("hips", "spine", "chest")]
    joints = [J["spine"][1], J["chest"][1]]
    top, soft = J["chest"][1] + 0.09 * h, 0.035 * h
    for v in obj.data.vertices:
        y = rig.b2g(v.co).y
        if not J["hip_L"][1] < y < top:
            continue
        rest = 1.0 - sum(g.weight for g in v.groups if groups[g.group].name.endswith(("_L", "_R")) and not groups[g.group].name.startswith(("thigh", "shin")))
        if rest < 1e-4:
            continue
        a, b = (_smooth((y - joint) / (2 * soft) + 0.5) for joint in joints)
        new = [1 - a, a * (1 - b), a * b]
        keep = _smooth((y - top) / soft + 1)  # into bone heat's weights at the top
        old = {g.group: g.weight for g in v.groups}
        for g in list(v.groups):
            name = groups[g.group].name
            if name.startswith(("thigh", "shin", "neck", "head")) or name in ("hips", "spine", "chest"):
                groups[g.group].add([v.index], g.weight * keep, "REPLACE")
        for group, w in zip(trunk, new):
            group.add([v.index], old.get(group.index, 0.0) * keep + w * rest * (1 - keep), "REPLACE")


def palm_depth(obj, hand: dict) -> float:
    """From the knuckle joints to the skin of the palm just behind them."""
    points = [rig.b2g(v.co) for v in obj.data.vertices]
    deep = []
    for f in ("index", "middle", "ring"):
        j = hand["fingers"][f][0]
        rel = [p - j for p in points if (p - j).length < 0.05]
        level, wide = [], 1.0
        while not level:  # a hand of few triangles may have no corner in the narrow window
            level = [q.dot(hand["n"]) for q in rel if abs(q.dot(hand["g"])) < 0.008 * wide and -0.014 * wide < q.dot(hand["d"]) < 0.004 * wide]
            wide *= 1.25
            if wide > 5:
                raise ValueError(f"no skin of the palm within 5 cm of the {f} knuckle: are the marks in hands.json on this hand?")
        deep.append(max(level))
    return sorted(deep)[1]


def close_hands(arm, obj, hands: dict, bar: float, lean: float, tip_share: float = 0.0, tip_flesh: dict | None = None,
                shift: float = 0.0) -> dict:
    """In the rest pose: works out the closed hand, puts the grip bones in the bar, returns the pose of the clip "grip"
    and prints how the fingers lie. hands: joints and axes in the rest pose."""
    import bpy
    pose, frames = {}, {}
    found = {side: solve_grip(hand, palm_depth(obj, hand), bar, lean, tip_share, tip_flesh, shift) for side, hand in hands.items()}
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for side, grip in found.items():
        eb = arm.data.edit_bones[f"grip_{side}"]
        eb.head, eb.tail, eb.roll = rig.g2b(grip["centre"]), rig.g2b(grip["centre"] + grip["axis"] * 0.06), 0.0
        pose.update({f"{name}_{side}": turn for name, turn in grip["turns"].items()})
        frames[side] = [round(c, 5) for v in (hands[side]["d"], hands[side]["n"], grip["axis"]) for c in v]
        print(f"grip_{side}: skin to bar, mm", {f: round(g * 1000, 1) for f, g in grip["gap"].items()},
              "| bends", {k: round(math.degrees(t[0][1])) for k, t in grip["turns"].items()})
    bpy.ops.object.mode_set(mode="OBJECT")
    arm["handFrameL"], arm["handFrameR"] = frames["L"], frames["R"]
    return pose
