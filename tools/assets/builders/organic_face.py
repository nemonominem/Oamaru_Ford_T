"""The nose of a generated figure, laid on the profile it was modelled after (U-090).

The generator's face keeps few triangles after the figure is brought to its size in the game: a nose of thirty-odd points comes to an edge
where it should be round. `refine` halves the edges round the tip, and `pushes` lays the outline on the profile of the reference
picture. Everything is written in millimetres from the tip of the nose, which is found on the model, so the table reads like the
measurement it comes from. The picture on the skin goes along, as every point keeps its place on it.

    "face": {"refine": {"box": [30, [-34, 50], 40], "times": 1, "round": 0.6},
             "pushes": [{"at": [-10, -4], "reach": [18, 9, 14], "by": [-5, 3], "why": "..."}]}

  refine.box    how far from the tip: to either side, [down, up], backwards
  refine.round  how much the new points follow the curve of the surface instead of its flat faces, 0 to 1
  pushes.at     [up, forward] of the middle of a push, on the figure's middle line
  pushes.reach  how far it goes to either side, up and down, and forwards and back; it fades to nothing there
  pushes.by     [up, forward] in the middle
"""

from __future__ import annotations

import bmesh
from mathutils import Vector

from . import rig

HEAD = 0.85  # of the height: above this the point farthest forward is the tip of the nose
MM = 0.001


def nose_tip(points, h: float) -> Vector:
    """The tip in game coordinates."""
    return max((p for p in points if p.y > HEAD * h), key=lambda p: p.z)


def shape(obj, h: float, rule: dict) -> None:
    """Once, on the figure at its height, before the skeleton is laid into it."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    tip = nose_tip([rig.b2g(v.co) for v in bm.verts], h)
    before = len(bm.faces)
    refine = rule.get("refine")
    if refine:
        side, (down, up), back = refine["box"]
        for _ in range(refine.get("times", 1)):
            offs = {v: (rig.b2g(v.co) - tip) / MM for v in bm.verts}
            inside = {v for v, o in offs.items() if abs(o.x) <= side and down <= o.y <= up and o.z >= -back}
            edges = [e for e in bm.edges if e.verts[0] in inside and e.verts[1] in inside]
            bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True, smooth=refine.get("round", 0.0))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    for v in bm.verts:
        off = (rig.b2g(v.co) - tip) / MM
        move = Vector((0, 0, 0))
        for push in rule.get("pushes", []):
            (up, forward), reach, by = push["at"], push["reach"], push["by"]
            far = (off.x / reach[0]) ** 2 + ((off.y - up) / reach[1]) ** 2 + ((off.z - forward) / reach[2]) ** 2
            if far < 1:
                move += Vector((0, by[0], by[1])) * (1 - far) ** 2
        v.co = rig.g2b(tip + (off + move) * MM)
    bm.normal_update()
    bm.to_mesh(obj.data)
    faces = len(bm.faces)
    bm.free()
    for face in obj.data.polygons:
        face.use_smooth = True
    print(f"face: nose tip at {tip.y / h:.4f} of the height, {faces - before} faces more round it")
