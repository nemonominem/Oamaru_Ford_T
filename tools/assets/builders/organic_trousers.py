"""The legs of a generated figure in trousers (Arthur's overalls): two separate legs bend as they are, so nothing is modelled afresh.

Bone heat gives a trouser leg to whichever leg or hand hangs nearest, and the seat tore open when he sat down. The rule instead is the one
the long coat's trousers follow (organic_swap.leg_shares): by height alone, with half-way bones at hip and knee, left and right parted
at the middle. When he sits, the cloth over the seat has a way round the hips that is a good 0.2 m longer than standing, and the lap has a
shorter one: so the bend is spread over a longer piece behind than in front, and the few large faces there are cut smaller to go round.
A figure whose legs are covered by a coat or a skirt needs organic_coat.py or organic_skirt.py.
"""

from __future__ import annotations

import bmesh

from . import rig
from .organic_arms import _smooth
from .organic_swap import arm_vertices, leg_shares, set_weights

WAIST = {"front": 0.05, "back": 0.10}  # metres above the hip joint where the bend at the hip begins
HIP_BLEND = {"front": 0.15, "back": 0.30}  # metres below that over which it is spread
DEPTH = 0.16  # metres from front to back over which one becomes the other
KNEE_BEND = {"front": 0.08, "back": 0.17}  # of the height: the hollow of a wide leg folds through itself where the bend is short
LONGEST_EDGE = {"seat": 0.055, "knee": 0.055}  # metres; what bends further than its faces are small shows corners
KNEE_REACH = 0.12  # metres above and below the knee joint that are cut finer


def _finer(obj, longest: float, there) -> None:
    """Halves the edges whose middle is `there` until none is longer than `longest`. The surface stays where it is; the arms are left alone."""
    arms = arm_vertices(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    arm = bm.verts.layers.int.new("arm")
    bm.verts.ensure_lookup_table()
    for i in arms:
        bm.verts[i][arm] = 1
    for _ in range(3):
        long = [e for e in bm.edges if e.calc_length() > longest and not any(v[arm] for v in e.verts)
                and there(rig.b2g((e.verts[0].co + e.verts[1].co) / 2))]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.layers.int.remove(arm)
    bm.to_mesh(obj.data)
    bm.free()


def dress(obj, J, h: float) -> None:
    """Weights between the waist and the boots. Once, in the rest pose, after bone heat."""
    hip, boot = J["hip_L"][1], J["ankle_L"][1] + 0.06 * h
    top, knee = hip + WAIST["back"], J["knee_L"][1]
    _finer(obj, LONGEST_EDGE["seat"], lambda p: top - HIP_BLEND["back"] < p.y < top and p.z < -0.02)
    _finer(obj, LONGEST_EDGE["knee"], lambda p: abs(p.y - knee) < KNEE_REACH)
    arms = arm_vertices(obj)
    front, back = (leg_shares(J, h, hip + WAIST[k], HIP_BLEND[k], knee_bend=KNEE_BEND[k]) for k in ("front", "back"))
    hip_z, knee_z = J["hip_L"][2], J["knee_L"][2]
    for v in obj.data.vertices:
        p = rig.b2g(v.co)
        if not boot < p.y < top or v.index in arms:
            continue
        middle = knee_z + (hip_z - knee_z) * min(1.0, max(0.0, (p.y - knee) / (hip - knee)))
        behind = _smooth(0.5 + (middle - p.z) / DEPTH)
        if behind < 1e-3 and p.y > hip + WAIST["front"]:
            continue
        a, b = front(p), back(p)
        set_weights(obj, v.index, {n: a[n] * (1 - behind) + b[n] * behind for n in a})
