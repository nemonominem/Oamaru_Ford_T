"""A 1914 townsman as a skinned figure: one armature, a "body" mesh and an "arms" mesh that share it, and
three clips (idle, walk, sit). Spec: tools/assets/specs/figure-*.json.

Rest pose: standing, facing +Z, arms hanging, origin on the ground between the feet. Every joint position is
derived from the spec's height, so a taller or shorter figure keeps its parts joined.

The hands are modelled closed round a bar of the steering rim's section. Each hand has a non-deforming
`grip_L` / `grip_R` bone whose head is the centre of that bar and whose axis runs along it, so the game can put
the bar on the rim exactly (src/sim/driverRig.ts) and a test can measure how far a hand is from the rim.
The same closed hand reads as a relaxed fist when the figure walks.
"""

from __future__ import annotations

import math

from mathutils import Matrix, Vector

from . import human_walk, rig
from .common import Assembly


def joints(h: float) -> dict:
    s = h / 1.72
    J = {
        "root": (0, 0, 0),
        "hips": (0, 0.97, 0),
        "spine": (0, 1.07, 0),
        "chest": (0, 1.24, 0),
        "neck": (0, 1.45, 0.0),
        "head": (0, 1.53, 0.01),
        "headTop": (0, 1.72, 0.01),
    }
    for side, x in (("L", 1), ("R", -1)):
        J[f"shoulder_{side}"] = (x * 0.185, 1.415, -0.005)
        J[f"elbow_{side}"] = (x * 0.215, 1.125, -0.02)
        J[f"wrist_{side}"] = (x * 0.225, 0.865, 0.01)
        J[f"hip_{side}"] = (x * 0.095, 0.93, 0.0)
        J[f"knee_{side}"] = (x * 0.1, 0.505, 0.015)
        J[f"ankle_{side}"] = (x * 0.1, 0.085, -0.02)
        J[f"toe_{side}"] = (x * 0.105, 0.02, 0.15)
    return {k: tuple(c * s for c in v) for k, v in J.items()}


def hand_frame(side: str):
    """Rest-pose hand frame: d = wrist -> knuckles, n = palm normal (towards the bar), g = bar axis (thumb side)."""
    x = 1 if side == "L" else -1
    d = Vector((0, -1, 0))
    n = Vector((-x, 0, 0))  # palms face the thighs
    g = Vector((0, 0, 1))   # thumbs forward
    return d, n, g


BAR_RADIUS = 0.0155      # default; a spec's figure.gripBarRadius overrides it (src/sim/steeringWheel.ts GRIP_BAR_RADIUS)
GRIP_ALONG = 0.082       # wrist -> bar centre along d
GRIP_OUT = 0.038         # palm plane -> bar centre along n


def grip_centre(J, side, bar=BAR_RADIUS):
    """Centre of the bar the closed hand holds. The palm stays where it is; a thinner bar sits closer to it, so the
    fingers close further round it."""
    d, n, g = hand_frame(side)
    return Vector(J[f"wrist_{side}"]) + d * GRIP_ALONG + n * (GRIP_OUT - (0.019 - bar))


def build_hand(asm: Assembly, J, side: str, material: str, cuff_material: str | None, bar: float,
               sleeve_r: float):
    d, n, g = hand_frame(side)
    w = Vector(J[f"wrist_{side}"])
    bone = f"hand_{side}"
    C = grip_centre(J, side, bar)
    # Palm: a flattened lathe from the wrist to the knuckles.
    # The lathe frame is (u = d x g, v = d x u): u is across the palm's thickness, v across its width.
    asm.lathe(w - d * 0.01, d, [(0.0, 0.0), (0.028, 0.004), (0.036, 0.03), (0.042, 0.062), (0.034, 0.08), (0.0, 0.086)],
              12, material, weights=bone, ref=g, scale_uv=(0.42, 1.0))
    # Four fingers wrapped round the bar: arcs about C in the (d, n) plane, from the knuckle line round the far
    # side of the bar and back under it towards the palm.
    for k, (off, reach, r) in enumerate(((0.027, 250, 0.0095), (0.009, 262, 0.0102), (-0.009, 252, 0.0098),
                                          (-0.026, 232, 0.0085))):
        rad = bar + r + 0.001
        knuckle = w + d * 0.08 + g * off
        rel = knuckle - C
        a0 = math.atan2(rel.dot(n), rel.dot(d))
        pts = [knuckle - d * 0.012]
        for i in range(9):
            a = a0 + math.radians(reach) * i / 8
            pts.append(C + (d * math.cos(a) + n * math.sin(a)) * rad + g * off)
        radii = [r * 1.1] + [r * (1.0 - 0.25 * i / 8) for i in range(9)]
        asm.tube(pts, radii, 7, material, weights=bone)
    # Thumb: from the heel of the hand over the bar, lying along it on the far side.
    t0 = w + d * 0.025 + n * 0.022 + g * 0.03
    t1 = C - n * 0.004 + d * 0.004 + g * 0.05
    t2 = C + d * (bar + 0.009) + g * 0.052
    t3 = C + d * (bar + 0.008) - n * 0.01 + g * 0.03
    asm.tube([t0, t1, t2, t3], [0.012, 0.011, 0.0095, 0.008], 7, material, weights=bone)
    if cuff_material:
        # Gauntlet cuff flaring back OVER the sleeve end: it starts at the wrist inside the sleeve's radius and
        # opens out to clear the sleeve by at least 8 mm, so the two never share a surface (no z-fighting) and the
        # forearm's twist cannot push the sleeve through it.
        asm.lathe(w + d * 0.012, -d, [(0.03, 0.0), (0.038, 0.016), (sleeve_r + 0.008, 0.04), (sleeve_r + 0.01, 0.068),
                                      (sleeve_r + 0.008, 0.073)], 14, cuff_material,
                  weights=f"forearm_{side}", ref=g, smooth=True, scale_uv=(0.8, 1.0))


# Coat sleeve sections along each bone, (t, side-to-side radius, front-to-back radius), t in metres from the joint
# at the top of the piece. A 1910s tweed sack coat: full at the shoulder, tapering to the elbow, a little narrower
# down the forearm, then a slight flare at the hem. Elliptical, not round, so the arm does not read as a tube.
UPPER_SLEEVE = [(-0.035, 0.057, 0.066), (0.03, 0.058, 0.064), (0.12, 0.055, 0.059), (0.22, 0.05, 0.053),
                (0.285, 0.047, 0.05)]
FORE_SLEEVE = [(-0.03, 0.045, 0.048), (0.04, 0.046, 0.048), (0.15, 0.043, 0.045), (0.235, 0.041, 0.043),
               (0.262, 0.044, 0.046)]


def build_sleeve(asm: Assembly, sh: Vector, el: Vector, wr: Vector, side: str, material: str, sy: float,
                 start: list | None = None) -> float:
    """One arm's coat sleeve as two RIGID pieces and an elbow joint (U-057).

    A single tube skinned across the elbow collapses on the inside of the bend and balloons on the outside when
    the arm bends 90 degrees or more, as a driver's does. Instead: the upper sleeve moves with the upper arm only
    (blending into the chest at the shoulder seam), the forearm sleeve with the forearm only, and both ends run
    into an elbow ball rigid to the upper arm, flush with both sleeves, which covers the outside of the
    bend at any angle the way a jacket's elbow does. Returns the sleeve radius at the hem (for the gauntlet).
    start = points round the edge of a sleeve that is already there: the upper sleeve begins on that edge, whatever its
    shape, not at the shoulder (organic.py: it continues a generated coat's sleeve)."""
    up_len = (el - sh).length
    lo_len = (wr - el).length
    du = (el - sh).normalized()
    dl = (wr - el).normalized()
    k_up = up_len / UPPER_SLEEVE[-1][0]
    k_lo = lo_len / FORE_SLEEVE[-1][0]
    upper_pts = [sh + du * (t * (k_up if t > 0 else 1.0)) for t, _, _ in UPPER_SLEEVE]
    upper_r = [(ru * sy, rv * sy) for _, ru, rv in UPPER_SLEEVE]
    seam = rig.blend_along(sh, el, "chest", f"upperarm_{side}", 0.04, 0.08)
    if start:
        n = 16
        lo, hi = (Vector(tuple(f(p[i] for p in start) for i in range(3))) for f in (min, max))
        c = (lo + hi) / 2
        axis = (el - c).normalized()
        u = axis.cross(Vector((0, 0, 1))).normalized()
        v = u.cross(axis).normalized()
        around = sorted((math.atan2((p - c).dot(v), (p - c).dot(u)) % (2 * math.pi), p) for p in map(Vector, start))
        around = [(around[-1][0] - 2 * math.pi, around[-1][1])] + around + [(around[0][0] + 2 * math.pi, around[0][1])]
        edge = []
        for i in range(n):
            a = 2 * math.pi * i / n
            (a0, p0), (a1, p1) = next(pair for pair in zip(around, around[1:]) if pair[0][0] <= a <= pair[1][0])
            edge.append(p0.lerp(p1, (a - a0) / max(1e-9, a1 - a0)))
        ru, rv = upper_r[-1]
        ends = [el + u * ru * math.cos(2 * math.pi * i / n) + v * rv * math.sin(2 * math.pi * i / n) for i in range(n)]
        asm.loft([[p.lerp(q, t) for p, q in zip(edge, ends)] for t in (0.0, 0.33, 0.67, 1.0)], material,
                 weights=f"upperarm_{side}")
    else:
        asm.tube(upper_pts, upper_r, 14, material, weights=seam)
    fore_pts = [el + dl * (t * (k_lo if t > 0 else 1.0)) for t, _, _ in FORE_SLEEVE]
    fore_r = [(ru * sy, rv * sy) for _, ru, rv in FORE_SLEEVE]
    asm.tube(fore_pts, fore_r, 14, material, weights=f"forearm_{side}")
    # Elbow: covers the joint, flush with the sleeves so it rounds the outside of the bend instead of showing as a
    # knob; set back a touch, where the point of the elbow is when the forearm bends forward.
    r_el = max(UPPER_SLEEVE[-1][2], FORE_SLEEVE[0][2]) * sy + 0.0005
    asm.ellipsoid(el + Vector((0, 0, -0.004)), (r_el * 0.96, r_el, r_el), 14, 9, material, weights=f"upperarm_{side}")
    return FORE_SLEEVE[-1][2] * sy


def build(spec: dict):
    f = spec["figure"]
    J = joints(f["height"])
    mats = spec["materials"]
    outfit = f["outfit"]
    coat = "coat" if "coat" in mats else "overalls"
    legs = "trousers" if "trousers" in mats else "overalls"
    skin = "skin"
    gloves = "gloves" if f.get("gloves") else skin
    bar = f.get("gripBarRadius", BAR_RADIUS)

    bones = [
        ("root", None, J["root"], (0, 0, 0.15)),
        ("hips", "root", J["hips"], J["spine"]),
        ("spine", "hips", J["spine"], J["chest"]),
        ("chest", "spine", J["chest"], J["neck"]),
        ("neck", "chest", J["neck"], J["head"]),
        ("head", "neck", J["head"], J["headTop"]),
    ]
    for s in ("L", "R"):
        bones += [
            (f"upperarm_{s}", "chest", J[f"shoulder_{s}"], J[f"elbow_{s}"]),
            (f"forearm_{s}", f"upperarm_{s}", J[f"elbow_{s}"], J[f"wrist_{s}"]),
            (f"hand_{s}", f"forearm_{s}", J[f"wrist_{s}"], tuple(Vector(J[f"wrist_{s}"]) + Vector((0, -0.08, 0)))),
            (f"grip_{s}", f"hand_{s}", tuple(grip_centre(J, s, bar)),
             tuple(grip_centre(J, s, bar) + hand_frame(s)[2] * 0.06)),
            (f"thigh_{s}", "hips", J[f"hip_{s}"], J[f"knee_{s}"]),
            (f"shin_{s}", f"thigh_{s}", J[f"knee_{s}"], J[f"ankle_{s}"]),
            (f"foot_{s}", f"shin_{s}", J[f"ankle_{s}"], J[f"toe_{s}"]),
        ]
    arm = rig.build_armature(spec["id"] + "-rig", bones)

    # ---------------- body mesh ----------------
    vc = spec.get("vertexColors", True)
    body = Assembly("body", mats, seed=spec.get("seed", 1914), vertex_colors=vc)
    # Torso: elliptical rings from the coat hem to the shoulders, weighted hips -> spine -> chest by height.
    hem = 0.80 if outfit == "farmer" else 0.86
    torso = [(hem, 0.175, 0.125), (0.9, 0.17, 0.12), (0.98, 0.165, 0.115), (1.08, 0.155, 0.11),
             (1.18, 0.16, 0.115), (1.28, 0.175, 0.12), (1.36, 0.18, 0.118), (1.42, 0.16, 0.1), (1.46, 0.08, 0.07)]
    sy = f["height"] / 1.72
    weights_torso = rig.blend_y([(0, "hips"), (1.07 * sy, "spine"), (1.24 * sy, "chest")], 0.05 * sy)
    ring_pts = []
    for y, rx, rz in torso:
        ring_pts.append([(rx * math.cos(a) * sy, y * sy, (rz * math.sin(a) + 0.005) * sy)
                         for a in (2 * math.pi * i / 16 for i in range(16))])
    asm_grid = [[ring_pts[i][j] for j in range(16)] for i in range(len(torso))]
    body.sheet(asm_grid, 0.012, coat, weights=weights_torso, closed_u=True)
    # Shirt front / collar and tie in the coat's V.
    neck_base = Vector(J["neck"])
    body.lathe(neck_base + Vector((0, -0.02, 0)), (0, 1, 0), [(0.058, 0.0), (0.06, 0.035), (0.052, 0.05)], 12,
               "shirt", weights="neck")
    if outfit == "farmer":
        body.box((0, 1.33 * sy, 0.118 * sy), (0.07, 0.2, 0.012), "shirt", weights="chest")
        body.box((0, 1.33 * sy, 0.126 * sy), (0.03, 0.17, 0.01), "tie", weights="chest")
        # Coat buttons
        for y in (1.1, 1.18, 1.26):
            body.ellipsoid((0, y * sy, 0.128 * sy), (0.008, 0.008, 0.004), 6, 4, "boots",
                           weights=weights_torso)
    else:
        # Overall bib with straps over a collarless shirt.
        body.box((0, 1.27 * sy, 0.122 * sy), (0.2, 0.22, 0.012), "overalls", weights="chest")
        for x in (-1, 1):
            body.box((x * 0.08 * sy, 1.39 * sy, 0.05 * sy), (0.035, 0.012, 0.16), "overalls", weights="chest",
                     rotation=None)
    # Neck
    body.lathe(Vector(J["neck"]) - Vector((0, 0.02, 0)), (0, 1, 0), [(0.05, 0.0), (0.048, 0.1)], 10, skin,
               weights="neck")
    # Head: skull, jaw, nose, ears, eyes, moustache.
    hc = Vector(J["head"]) + Vector((0, 0.1, 0.0)) * sy
    body.ellipsoid(hc, (0.083 * sy, 0.105 * sy, 0.095 * sy), 14, 10, skin, weights="head")
    body.ellipsoid(hc + Vector((0, -0.055, 0.03)) * sy, (0.068 * sy, 0.055 * sy, 0.07 * sy), 12, 8, skin,
                   weights="head")
    body.lathe(hc + Vector((0, -0.005, 0.088)) * sy, (0, -0.35, 1), [(0.012, 0.0), (0.016, 0.02), (0.0, 0.034)], 8,
               skin, weights="head")
    for x in (-1, 1):
        body.ellipsoid(hc + Vector((x * 0.084, 0.0, -0.005)) * sy, (0.012, 0.03, 0.02), 8, 6, skin, weights="head")
        body.ellipsoid(hc + Vector((x * 0.032, 0.022, 0.082)) * sy, (0.011, 0.007, 0.006), 8, 5, "eyes",
                       weights="head")
        body.box(hc + Vector((x * 0.032, 0.042, 0.088)) * sy, (0.03, 0.007, 0.01), "hair", weights="head")
    if f.get("moustache"):
        body.tube([hc + Vector((-0.032, -0.04, 0.085)) * sy, hc + Vector((0, -0.033, 0.094)) * sy,
                   hc + Vector((0.032, -0.04, 0.085)) * sy], [0.007, 0.01, 0.007], 6, "hair", weights="head")
    # Hair at the back and sides under the cap.
    body.ellipsoid(hc + Vector((0, 0.01, -0.012)) * sy, (0.086 * sy, 0.09 * sy, 0.092 * sy), 12, 8, "hair",
                   weights="head")
    # Flat cap: crown, band and peak.
    cap_c = hc + Vector((0, 0.07, 0.0)) * sy
    body.lathe(cap_c, (0, 1, 0), [(0.093 * sy, 0.0), (0.1 * sy, 0.02), (0.095 * sy, 0.045), (0.0, 0.055)], 16,
               "hat", weights="head", ref=(0, 0, 1), scale_uv=(1.0, 1.12))
    body.prism([(-0.075, 0.0), (0.075, 0.0), (0.06, 0.06), (0.0, 0.072), (-0.06, 0.06)],
               cap_c + Vector((0, 0.008, 0.085)) * sy, (1, 0, 0), (0, 0.16, 1), 0.008, "hat", weights="head")
    # Legs (trousers) from the hips to the ankles, weighted across hip and knee; turned-up cuffs; boots.
    for s, x in (("L", 1), ("R", -1)):
        hip, knee, ankle = Vector(J[f"hip_{s}"]), Vector(J[f"knee_{s}"]), Vector(J[f"ankle_{s}"])
        top = hip + Vector((0, 0.05, 0))
        pts = [top, hip.lerp(knee, 0.35), hip.lerp(knee, 0.75), knee, knee.lerp(ankle, 0.3), knee.lerp(ankle, 0.75),
               ankle + Vector((0, 0.03, 0))]
        radii = [0.085, 0.075, 0.062, 0.058, 0.055, 0.05, 0.052]
        upper = rig.blend_along(hip, knee, "hips", f"thigh_{s}", 0.0, 0.12)
        lower = rig.blend_along(hip, ankle, f"thigh_{s}", f"shin_{s}", 0.5, 0.05)

        def wl(co, upper=upper, lower=lower, hip=hip, knee=knee, s=s):
            if (Vector(co) - hip).dot(knee - hip) < 0.15 * (knee - hip).length_squared:
                return upper(co)
            return lower(co)

        body.tube(pts, [r * sy for r in radii], 12, legs, weights=wl)
        # Boot: sole, upper and toe cap, rigid to the foot.
        toe = Vector(J[f"toe_{s}"])
        body.lathe(ankle + Vector((0, 0.04, -0.03)), (0, -1, 0.0), [(0.045, 0.0), (0.05, 0.06), (0.0, 0.085)], 10,
                   "boots", weights=f"foot_{s}")
        body.tube([Vector((ankle.x, 0.045, ankle.z - 0.03)), Vector((toe.x, 0.04, toe.z - 0.03)),
                   Vector((toe.x, 0.035, toe.z + 0.02))], [(0.045, 0.04), (0.046, 0.035), (0.035, 0.028)], 10,
                  "boots", weights=f"foot_{s}")
        body.box((ankle.x, 0.006, (ankle.z + toe.z) / 2 + 0.005), (0.09, 0.012, 0.29), "boots", weights=f"foot_{s}",
                 bevel=0.004)
    body_obj = body.to_object()
    body_obj.name = "body"
    body_obj.data.name = "body"
    rig.skin(body_obj, arm)

    # ---------------- arms mesh (sleeves + hands) ----------------
    arms = Assembly("arms", mats, seed=spec.get("seed", 1914) + 1, vertex_colors=vc)
    for s, x in (("L", 1), ("R", -1)):
        sh, el, wr = Vector(J[f"shoulder_{s}"]), Vector(J[f"elbow_{s}"]), Vector(J[f"wrist_{s}"])
        sleeve_end_r = build_sleeve(arms, sh, el, wr, s, coat, sy)
        if not f.get("gloves"):
            # Shirt cuff showing below the coat sleeve (a gauntlet covers it).
            arms.lathe(wr + Vector((0, 0.012, 0)), (0, -1, 0), [(0.04, 0.0), (0.04, 0.014)], 10, "shirt",
                       weights=f"forearm_{s}")
        build_hand(arms, J, s, gloves, "gloves" if f.get("gloves") else None, bar, sleeve_end_r)
    arms_obj = arms.to_object()
    arms_obj.name = "arms"
    arms_obj.data.name = "arms"
    rig.skin(arms_obj, arm)

    add_clips(arm, sy)
    return [arm, body_obj, arms_obj]


def _frame(a: Vector, b: Vector) -> Matrix:
    """Columns: a, what of b stands square to it, and their cross product."""
    a = a.normalized()
    b = (b - a * b.dot(a)).normalized()
    return Matrix((a, b, a.cross(b))).transposed()


def reach(arm, side: str, wrist, elbow_towards, fingers, palm, hangs=None) -> dict:
    """The pose of an arm whose wrist is at a place and whose hand lies as told, all in the rest pose's own coordinates (so the
    trunk may still lean): elbow_towards is the side the elbow points to, fingers and palm are directions.
    hangs: the measured (fingers, palm) of a hand that does not hang straight down with its palm to the thigh at rest."""
    place = lambda name: rig.b2g(arm.data.bones[f"{name}_{side}"].head_local)
    shoulder, elbow0, wrist0 = (place(n) for n in ("upperarm", "forearm", "hand"))
    a, b, to = (elbow0 - shoulder).length, (wrist0 - elbow0).length, Vector(wrist) - shoulder
    far = min(to.length, a + b - 1e-4)
    line = to.normalized()
    out = Vector(elbow_towards)
    out = (out - line * out.dot(line)).normalized()
    cos = (a * a + far * far - b * b) / (2 * a * far)
    elbow = shoulder + line * a * cos + out * a * math.sqrt(1 - cos * cos)
    upper, fore = elbow - shoulder, shoulder + line * far - elbow
    fingers, palm = Vector(fingers), Vector(palm)
    # At rest the hand hangs with its palm to the thigh; an elbow folds forwards.
    fingers0, palm0 = hangs or (Vector((0, -1, 0)), Vector((-1 if side == "L" else 1, 0, 0)))
    front = Vector((0, 0, 1))
    turned = {
        "upperarm": _frame(upper, fore) @ _frame(elbow0 - shoulder, front).transposed(),
        # The forearm turns with the hand, half of the way: the rest is taken by the wrist.
        "forearm": _frame(fore, palm) @ _frame(wrist0 - elbow0, palm0).transposed(),
        "hand": _frame(fingers, palm) @ _frame(fingers0, palm0).transposed(),
    }
    straight = _frame(fore, -upper) @ _frame(wrist0 - elbow0, front).transposed()
    turned["forearm"] = straight.to_quaternion().slerp(turned["forearm"].to_quaternion(), 0.5).to_matrix()
    pose, parent = {}, Matrix.Identity(3)
    for name in ("upperarm", "forearm", "hand"):
        axis, angle = (parent.transposed() @ turned[name]).to_quaternion().to_axis_angle()
        pose[f"{name}_{side}"] = [(tuple(axis), angle)]
        parent = turned[name]
    return pose


def add_clips(arm, sy: float, stride: float = 1.0, passenger: bool = False, gestures: tuple = (),
              lap: dict | None = None, hat: dict | None = None, arms_out: float = 0.0, stride_m: float | None = None,
              glass: dict | None = None, holding: dict | None = None, wait: dict | None = None, pipe: dict | None = None) -> None:
    """The three clips every human figure shares (idle, walk, sit), in the figure skeleton's bone names.
    sy = height / 1.72. stride scales the walk's leg and arm swing (a 1914 ankle-length skirt allows short steps:
    organic specs set it). Used by this builder and by organic.py, so a generated figure moves like the others.
    passenger adds the passenger gestures: sitLap (hands in the lap; sit keeps the driver's hands-forward arms)
    and sitHoldHat (right hand on the hat brim). gestures adds per-character clips by name (GESTURES below:
    sitCheer = seated fists pumping in turn; wave = standing, the right hand up; sitPoint = the right hand held out to the dash). The game picks the gesture; legs are fitted to the seat in game.
    lap: the arms of sitLap for a figure whose arms and lap are not the usual ones, in degrees for the left side: upperarm and
    forearm (raised, turned in), roll (palm down, spread along the sleeve) and hand (bent at the wrist).
    hat: where sitHoldHat puts the right hand of a figure with a hat of its own (the arguments of reach()).
    glass: where sitSpyglass puts the right hand that holds a telescope to the eye (the arguments of reach()).
    pipe: where the left hand holds a tobacco pipe, in the lap (rest), before the chest while
    he stands (stand) and at the lips (mouth), each the arguments of reach(). With it sitPipe
    has the pipe at the lips and every other seated passenger clip has it in the lap.
    wait: where a hand is while somebody waits (waitFolded, waitSway), by side: the arguments of reach().
    holding: the bent joints of a hand that has something in it, the same in idle and in every seated passenger clip.
    arms_out: degrees by which the arms hang further from the body in idle and walk, for a wide skirt.
    stride_m: ground covered in one round of the walk; given, the walk is that of human_walk.py, whose feet stay put."""
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    D = rig.deg

    def walk(ph):
        a = math.sin(2 * math.pi * ph)
        b = math.sin(2 * math.pi * ph + math.pi / 2)
        knee_l = max(0.0, -math.sin(2 * math.pi * ph - 0.6))
        knee_r = max(0.0, math.sin(2 * math.pi * ph - 0.6))
        pose = {
            "thigh_L": [(X, D(-24) * a * stride)], "thigh_R": [(X, D(24) * a * stride)],
            "shin_L": [(X, D(55) * knee_l * stride + D(4))], "shin_R": [(X, D(55) * knee_r * stride + D(4))],
            "foot_L": [(X, D(-10) * a * stride)], "foot_R": [(X, D(10) * a * stride)],
            "upperarm_L": [(X, D(18) * a), (Z, D(5 + arms_out))], "upperarm_R": [(X, D(-18) * a), (Z, D(-5 - arms_out))],
            "forearm_L": [(X, D(-14) + D(-8) * max(0, -a))], "forearm_R": [(X, D(-14) + D(-8) * max(0, a))],
            "spine": [(Y, D(4) * a)], "chest": [(Y, D(-7) * a), (X, D(3))],
            "head": [(Y, D(3) * a)],
        }
        return pose, (0, -0.018 * abs(b) * sy + 0.0, 0)

    def idle(ph):
        a = math.sin(2 * math.pi * ph)
        pose = {
            "chest": [(X, D(1.5) * a)], "neck": [(X, D(-1) * a)],
            "head": [(Y, D(6) * math.sin(2 * math.pi * ph + 1.0))],
            "upperarm_L": [(Z, D(3 + arms_out)), (X, D(2) * a)], "upperarm_R": [(Z, D(-3 - arms_out)), (X, D(2) * a)],
            "forearm_L": [(X, D(-12))], "forearm_R": [(X, D(-12))],
            "hips": [(Z, D(1.2) * a)],
            **(pipe["stand"] if pipe else {}), **(holding or {}),
        }
        return pose, (0, 0, 0)

    def sit(_ph):
        pose = {
            "thigh_L": [(X, D(-88)), (Y, D(-6))], "thigh_R": [(X, D(-88)), (Y, D(6))],
            "shin_L": [(X, D(84))], "shin_R": [(X, D(84))],
            "foot_L": [(X, D(-4))], "foot_R": [(X, D(-4))],
            "spine": [(X, D(-4))],
            "upperarm_L": [(X, D(-22)), (Z, D(6))], "upperarm_R": [(X, D(-22)), (Z, D(-6))],
            "forearm_L": [(X, D(-60))], "forearm_R": [(X, D(-60))],
        }
        return pose, (0, 0, 0)

    LAP_ARMS = {
        "upperarm_L": [(X, D(-6)), (Z, D(-4))], "upperarm_R": [(X, D(-6)), (Z, D(4))],
        "forearm_L": [(X, D(-58)), (Y, D(-14))], "forearm_R": [(X, D(-58)), (Y, D(14))],
        "hand_L": [(X, D(12))], "hand_R": [(X, D(12))],
    }
    if lap:
        for side, s in (("L", 1), ("R", -1)):
            roll = s * D(lap["roll"])
            LAP_ARMS[f"upperarm_{side}"] = [(X, D(-lap["upperarm"][0])), (Z, s * D(-lap["upperarm"][1]))]
            LAP_ARMS[f"forearm_{side}"] = [(X, D(-lap["forearm"][0])), (Y, s * D(-lap["forearm"][1]))]
            LAP_ARMS[f"twist_{side}"] = [(Y, roll / 2)]
            LAP_ARMS[f"cuff_{side}"] = [(Y, roll)]
            LAP_ARMS[f"hand_{side}"] = [(X, D(lap["hand"])), (Y, roll)]
    HAT_ARM_R = {
        # Solved against a target (wrist at the right brim, elbow out no further than the bench centre line
        # allows), then the wrist bent so the palm holds the brim: elbow forward and out, not into the driver.
        "upperarm_R": [(X, D(-125)), (Z, D(30))],
        "forearm_R": [(X, D(-130)), (Z, D(-60))],
        "hand_R": [(X, D(-70))],
    }

    if hat:
        HAT_ARM_R = reach(arm, "R", **hat)
    if pipe:
        turns = ("twist_L", "cuff_L")  # the rolled sleeve of LAP_ARMS: reach() turns the whole forearm
        pipe = {at: {**{name: [] for name in turns}, **reach(arm, "L", **{"hangs": pipe.get("hangs"), **pipe[at]})} for at in ("rest", "stand", "mouth")}

    def sit_lap(_ph):
        pose, off = sit(_ph)
        pose.update(LAP_ARMS)
        if pipe:
            pose.update(pipe["rest"])
        pose.update(holding or {})
        return pose, off

    def sit_hold_hat(_ph):
        pose, off = sit_lap(_ph)
        pose.update(HAT_ARM_R)
        pose["head"] = [(Z, D(-4))]
        return pose, off

    def sit_cheer(ph):
        # Fists punched up in turn to head height, elbows close in (inside the bench width). Needs a mesh with
        # the arms clear of the coat (A-pose input): with arms generated against the coat, a raised arm drags
        # the jacket side into a fin (Gilles 19 Dec: "sleeve wrong"). Each fist rises and drops once per
        # cycle, half a cycle apart.
        pose, off = sit_lap(ph)
        for side, sgn, shift in (("L", 1, 0.0), ("R", -1, 0.5)):
            up = 0.5 - 0.5 * math.cos(2 * math.pi * (ph + shift))
            pose[f"upperarm_{side}"] = [(X, D(-15) + D(-70) * up), (Z, sgn * D(-6))]
            pose[f"forearm_{side}"] = [(X, D(-70) + D(-30) * up)]
            pose[f"hand_{side}"] = [(X, D(-10))]
        pose["head"] = [(X, D(-6))]
        return pose, off

    def wave(ph):
        # Standing, the right hand up beside the head, palm to whoever is hailed; the forearm swings from the elbow. The
        # elbow stays below the shoulder, so the shirt is not dragged out of the armpit.
        pose, off = idle(0)
        a = math.sin(2 * math.pi * ph)
        shoulder = rig.b2g(arm.data.bones["upperarm_R"].head_local)
        pose.update(reach(arm, "R", shoulder + Vector((-0.2 - 0.06 * a, 0.17, 0.14)) * sy, elbow_towards=(-0.6, -1, 0.1),
                          fingers=(-0.35 * a - 0.05, 1, 0.1), palm=(0, 0, 1)))
        return pose, off

    def sit_point(ph):
        # The left hand in the lap, the right held out to the instruments, moving a little as he explains.
        pose, off = sit_lap(ph)
        a = math.sin(2 * math.pi * ph)
        for name in ("twist_R", "cuff_R"):
            pose.pop(name, None)
        shoulder = rig.b2g(arm.data.bones["upperarm_R"].head_local)
        pose.update(reach(arm, "R", shoulder + Vector((0.02 + 0.02 * a, -0.09 + 0.02 * a, 0.42)) * sy, elbow_towards=(-0.35, -1, 0),
                          fingers=(0, 0.1 * a, 1), palm=(0.8, -0.6, 0)))
        return pose, off

    def sit_spyglass(ph):
        # The telescope at the right eye, the other hand in the lap; the trunk sweeps slowly along the horizon.
        pose, off = sit_lap(ph)
        pose.update(reach(arm, "R", **glass))
        pose["chest"] = [(Y, D(7) * math.sin(2 * math.pi * ph))]
        return pose, off

    def sit_pipe(ph):
        # The pipe at the lips, the head a little down to it; a slow breath.
        pose, off = sit_lap(ph)
        pose.update(pipe["mouth"])
        pose["chest"] = [(X, D(-1) * math.sin(2 * math.pi * ph))]
        return pose, off

    def wait_folded(ph):
        # Bolt upright, one gloved hand laid over the other: nothing moves but the breath and, once a round, the head.
        pose, off = idle(0)
        a = math.sin(2 * math.pi * ph)
        pose.update({"hips": [], "chest": [(X, D(-2.5 + 0.5 * a))], "neck": [(X, D(1))], "head": [(X, D(-3)), (Y, D(5) * a)]})
        for side, place in wait.items():
            pose.update(reach(arm, side, **place))
        return pose, off

    def wait_sway(ph):
        # He sways from the ankles, both soles flat: the legs lean, the hips stay level, and the trunk comes after them, too late
        # and too far, while the head tries to stay upright.
        pose, off = idle(0)
        at = lambda name: rig.b2g(arm.data.bones[name].head_local)
        leg = (at("thigh_L") - at("foot_L")).length
        t = 2 * math.pi * ph
        side, ahead = D(3.2) * math.sin(t), D(1.6) * math.sin(2 * t + 0.6)  # the lean of the legs: to his left, forwards
        late, bow = D(3.5) * math.sin(t - 0.9), D(3) + D(2.5) * math.sin(2 * t - 0.4)
        for s in ("L", "R"):
            pose[f"thigh_{s}"], pose[f"foot_{s}"] = [(Z, -side), (X, ahead)], [(X, -ahead), (Z, side)]
        pose.update({"hips": [], "spine": [(Z, -late), (X, bow)], "chest": [(Z, -late * 0.5)],
                     "neck": [(Z, late * 0.6), (X, -bow * 0.5)], "head": [(Z, late * 0.9), (X, -bow * 0.5), (Y, D(5) * math.sin(t + 1.4))]})
        pose["upperarm_L"] = [(Z, D(5 + arms_out) + late), (X, D(5) * math.sin(t - 1.2))]
        pose["forearm_L"] = [(X, D(-16) + D(5) * math.sin(t - 1.6))]
        for hand, place in (wait or {}).items():
            pose.update(reach(arm, hand, **place))
        lower = leg * (1 - math.cos(side) * math.cos(ahead))
        return pose, (leg * math.sin(side), -lower, leg * math.sin(ahead))

    GESTURES = {
        "waitFolded": lambda: rig.cycle(8, 200, wait_folded),
        "waitSway": lambda: rig.cycle(16, 190, wait_sway),
        "sitCheer": lambda: rig.cycle(8, 18, sit_cheer),
        "sitSpyglass": lambda: rig.cycle(8, 192, sit_spyglass),
        "sitPipe": lambda: rig.cycle(8, 90, sit_pipe),
        "wave": lambda: rig.cycle(8, 20, wave),
        "sitPoint": lambda: rig.cycle(8, 60, sit_point),
    }
    unknown = set(gestures) - set(GESTURES)
    if unknown:
        raise ValueError(f"unknown gestures {sorted(unknown)}; known: {sorted(GESTURES)}")

    root = "root"
    rig.add_clip(arm, "idle", rig.cycle(8, 72, idle), root)
    if stride_m:
        human_walk.add(arm, sy, stride_m, arms_out)
    else:
        rig.add_clip(arm, "walk", rig.cycle(8, 26, walk), root)
    rig.add_clip(arm, "sit", [(0, *sit(0)), (1, *sit(0))], root)
    if passenger:
        rig.add_clip(arm, "sitLap", [(0, *sit_lap(0)), (1, *sit_lap(0))], root)
        rig.add_clip(arm, "sitHoldHat", [(0, *sit_hold_hat(0)), (1, *sit_hold_hat(0))], root)
    for name in gestures:
        rig.add_clip(arm, name, GESTURES[name](), root)
