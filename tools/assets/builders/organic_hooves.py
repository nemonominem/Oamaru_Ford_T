"""Hooves for the horse of the organic route (C-176). The generator models a hoof well enough at a million triangles; cut down to the
9,000 of a street horse it is a pale wedge with a pointed toe. So each hoof is cut off at the coronet and made here from one table: a wall
of horn that slopes as a real one does, a blunt round toe and a flat sole, all on the pastern bone, so that it never bends.

Every length is a share of the withers height. The hoof is as wide as the leg that comes down into it, so it fits any source model."""
import math

import bmesh
import numpy as np
from mathutils import Vector

from .organic import _b2g

HOOF = {
    "front": 0.068, "heel": 0.040,  # height of the coronet over the toe and over the heel
    "toe_angle": 55.0, "heel_angle": 64.0,  # degrees from the ground
    "band": 1.07,  # the coronet stands this much out from the leg
    "spread": 1.13,  # the sole against the coronet, in width
    "square": 2.5,  # 2 is an ellipse; more is blunter
    "around": 16,
    "reach": 0.11,  # what lies nearer than this to the middle of the foot is of that foot
    # Linear colour of the horn from coronet to ground, and of the sole.
    "horn": ((0.100, 0.076, 0.058), (0.050, 0.039, 0.031)), "sole": (0.034, 0.028, 0.024),
}


def _g2b(p) -> Vector:
    return Vector((p[0], -p[2], p[1]))


def _ring(centre_x: float, back: float, front: float, half: float, height, n: int) -> list:
    """`n` points of a blunt oval from `back` to `front`; `height(z)` says how high each lies."""
    out, k = [], 2.0 / HOOF["square"]
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        z = (back + front) / 2 + (front - back) / 2 * math.copysign(abs(c) ** k, c)
        out.append(Vector((centre_x + half * math.copysign(abs(s) ** k, s), height(z), z)))
    return out


def fit_hooves(obj, arm, hw: float) -> None:
    """Swaps the four hooves of the finished, weighted mesh in its rest pose. Call after finish(): the colours are per point then."""
    H = HOOF
    for bone in [b for b in arm.data.bones if b.name.endswith("_pastern")]:
        foot = _b2g(bone.tail_local)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        mine = [v for v in bm.verts if math.hypot(v.co.x - foot.x, -v.co.y - foot.z) < H["reach"] * hw and v.co.z < 0.12 * hw and v.co.x * foot.x > 0]
        z = [-v.co.y for v in mine if v.co.z < H["front"] * hw]
        toe, heel = max(z), min(z)
        slope = (H["front"] - H["heel"]) * hw / (toe - heel)
        plane = lambda at: H["heel"] * hw + slope * (at - heel)
        near = set(mine)
        faces = [f for f in bm.faces if all(v in near for v in f.verts)]
        geom = list({e for f in faces for e in f.edges} | {v for f in faces for v in f.verts}) + faces
        cut = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=_g2b((0, plane(heel), heel)), plane_no=_g2b((0, 1, -slope)), clear_inner=True)
        edge = [_b2g(v.co) for v in cut["geom_cut"] if isinstance(v, bmesh.types.BMVert)]
        if len(edge) < 6:
            raise RuntimeError(f"hooves: nothing to fit a hoof to at {bone.name}")
        bm.to_mesh(obj.data)
        bm.free()
        # The coronet: an oval round the cut.
        x0, x1 = min(p.x for p in edge), max(p.x for p in edge)
        z0, z1 = min(p.z for p in edge), max(p.z for p in edge)
        mx, half = (x0 + x1) / 2, (x1 - x0) / 2 * H["band"]
        grow = (z1 - z0) / 2 * (H["band"] - 1)
        back, front = z0 - grow, z1 + grow
        flat = lambda _z: 0.0
        ahead = lambda at, angle: plane(at) / math.tan(math.radians(angle))
        ground = (back + ahead(back, H["heel_angle"]) * 0.5, front + ahead(front, H["toe_angle"]), half * H["spread"])
        n = H["around"]
        mid = lambda a, b, t: a + (b - a) * t
        rings = [
            _ring(mx, mid(back, front, 0.2), mid(back, front, 0.8), half * 0.6, lambda at: plane(at) + 0.008 * hw, n),
            _ring(mx, back, front, half, plane, n),
            _ring(mx, ground[0], ground[1], ground[2], flat, n),
        ]
        rings.append([p.copy() for p in rings[2]])  # again for the sole, or the edge between wall and sole is shaded round
        first = len(obj.data.vertices)
        _append(obj, rings, [H["horn"][0], H["horn"][0], H["horn"][1], H["sole"]], n)
        obj.vertex_groups[bone.name].add(range(first, len(obj.data.vertices)), 1.0, "REPLACE")


def _append(obj, rings, colours, n: int) -> None:
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    first = len(bm.verts)
    rows = [[bm.verts.new(_g2b(p)) for p in ring] for ring in rings]
    for a, b in ((0, 1), (1, 2)):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rows[a][i], rows[b][i], rows[b][j], rows[a][j]))
    bm.faces.new(rows[3][::-1])
    new = [f for f in bm.faces if f.verts[0] in set(rows[0] + rows[1] + rows[3])]
    for f in new:
        f.smooth = True
    middle = sum((v.co for r in rows for v in r), Vector()) / (n * len(rows))
    bm.normal_update()
    for f in new:
        if f.normal.dot(f.calc_center_median() - middle) < 0:
            f.normal_flip()
    bm.to_mesh(me)
    bm.free()
    data = me.color_attributes[0].data
    for r, colour in enumerate(colours):
        for i in range(n):
            data[first + r * n + i].color = (*colour, 1.0)
    me.validate()
    me.update()
