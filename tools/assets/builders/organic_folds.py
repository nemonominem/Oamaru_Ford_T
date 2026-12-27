"""Single triangles that the generator left folded over on the skin (U-093).

Such a triangle lies on one of its neighbours with its back outward. Standing it is a few millimetres wide and nobody sees it. In a pose the
skin opens it up: from the driver's seat it was a dark slit in the sleeve, 4 cm long, because its back turns away from the light and it has
next to no patch of the picture. Turning the edge it shares with the neighbour it lies on lays both flat: no point moves, no triangle is
added, and both wear the neighbour's piece of the picture.
"""

from __future__ import annotations

import bmesh
from mathutils import Vector

FOLDED = -0.25  # cosine between a triangle and each of its neighbours: more than about 105 degrees from all of them
FLAT = 0.2  # what the two triangles must reach against all of theirs afterwards
ROUNDS = 3


def _against(face, others) -> list[float]:
    return [face.normal.dot(o.normal) for o in others if o is not face]


def _beside(face):
    return [o for e in face.edges for o in e.link_faces if o is not face]


def _normal(a, b, c) -> Vector:
    return (b - a).cross(c - a).normalized()


def _turn(bm, face) -> bool:
    """Turns the edge that leaves the two triangles flattest; False if none lays them flat."""
    best = None
    for loop in face.loops:
        edge = loop.edge
        if len(edge.link_faces) != 2:
            continue
        other = next(f for f in edge.link_faces if f is not face)
        u, v, tip = loop.vert, loop.link_loop_next.vert, loop.link_loop_prev.vert
        far = next(w for w in other.verts if w not in (u, v))
        if tip is far or bm.edges.get((tip, far)):
            continue
        around = {frozenset(e.verts): o for f in (face, other) for e in f.edges if e is not edge for o in e.link_faces if o not in (face, other)}
        new = [(tip, u, far), (tip, far, v)]
        worst = min(
            (_normal(*(w.co for w in tri)).dot(around[side].normal) for tri in new for side in map(frozenset, ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0]))) if side in around),
            default=-1,
        )
        if best is None or worst > best[0]:
            best = (worst, other, new, edge)
    if best is None or best[0] < FLAT:
        return False
    _, other, new, edge = best
    made = []
    for tri in new:
        f = bm.faces.new(tri, other)
        f.normal_update()
        for loop in f.loops:
            loop.copy_from_face_interp(other, False)  # the neighbour's piece of the picture, the point's own weights
        made.append(f)
    bm.faces.remove(face)
    bm.faces.remove(other)
    bm.edges.remove(edge)
    return True


def lay_flat(obj) -> None:
    """Once, on the standing figure with its arms down and its weights on, before a seated body is made from it."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    turned, left = 0, 0
    for _ in range(ROUNDS):
        bm.normal_update()
        folded = [f for f in bm.faces if len(f.verts) == 3 and len(_beside(f)) == 3 and max(_against(f, _beside(f))) < FOLDED]
        done = 0
        for f in folded:
            if f.is_valid and _turn(bm, f):
                done += 1
                bm.normal_update()
        turned, left = turned + done, len(folded) - done
        if not done:
            break
    bm.to_mesh(obj.data)
    bm.free()
    for face in obj.data.polygons:
        face.use_smooth = True
    print(f"folds: {turned} triangles laid flat, {left} left as they are")
