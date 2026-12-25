"""Two lower bodies in one mesh (U-074): the one the generator made, for standing, and a modelled one, for sitting.

A skirt or coat made for a standing figure folds into shards when it is bent at the hip and the knee. So a builder (organic_lap.py for the
long coat, organic_skirt.py for a skirt) models what sits afresh, in the rest pose and on the same bones, and this module puts it in
the mesh: it cuts the standing part out between two heights, takes the new sheets, and writes the shape key "seated". The basis draws the
seated part together into one point, the shape key does that with the standing one. The game keeps the faces that have an area in
the shape it wants (src/sim/seatedShape.ts).
"""

from __future__ import annotations

import bmesh
from mathutils import Vector

from . import rig
from .organic_arms import _smooth

KNEE_BLEND = 0.08  # of the figure's height, over which the bend at the knee is spread


def arm_vertices(obj) -> set[int]:
    """The vertices of arms and hands: in the rest pose they hang beside the skirt."""
    names = ("upperarm", "elbow", "forearm", "twist", "cuff", "hand", "index", "middle", "ring", "pinky", "thumb")
    arm = {g.index for g in obj.vertex_groups if g.name.startswith(names)}
    return {v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in arm) > 0.2}


def leg_shares(J, h: float, waist: float, hip_bend: float, seam: float = 0.02, knee_bend: float = KNEE_BLEND, follow: float = 1.0):
    """The weights of cloth and legs between the waist and the boots, with half-way bones at hip and knee (src/sim/halfBones.ts). The bend
    at the hip is spread over `hip_bend` metres below `waist`, left and right meet over `seam` of the height, and the bend at the knee
    is spread over `knee_bend` of it. `follow`: how much of the knee's bend the cloth takes below it; the rest hangs on from the thigh. Such cloth
    has no use for the half-way bone at the knee, and must not name it: a vertex keeps four bones in the model, and both legs count."""
    knee = J["knee_L"][1]

    def shares(p: Vector, knees: bool = True, hips_only: bool = False) -> dict[str, float]:
        down = 0.0 if hips_only else (waist - p.y) / hip_bend  # 0 at the waist, 1 where all is thigh
        half, full = min(1.0, max(0.0, 2 * down)), min(1.0, max(0.0, 2 * down - 1))
        shin = min(1.0, max(0.0, 0.5 + (knee - p.y) / (knee_bend * h))) if knees else 0.0
        left = _smooth(0.5 + p.x / (seam * h))
        out = {"hips": 1 - half}
        half_way = 1 - abs(2 * shin - 1) if follow == 1 else 0.0
        below = max(0.0, 2 * shin - 1) if follow == 1 else follow * _smooth(shin)
        for side, w in (("L", left), ("R", 1 - left)):
            out[f"seat_{side}"] = w * (half - full)
            out[f"thigh_{side}"] = w * full * (1 - half_way - below)
            out[f"knee_{side}"] = w * full * half_way
            out[f"shin_{side}"] = w * full * below
        return out

    return shares


def set_weights(obj, i: int, shares: dict[str, float]) -> None:
    """These weights and no others on a vertex."""
    for g in [g.group for g in obj.data.vertices[i].groups]:
        obj.vertex_groups[g].remove([i])
    for name, w in shares.items():
        if w > 1e-4:
            (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([i], w, "REPLACE")


class SeatedPart:
    def __init__(self, obj, arms: set[int], top: float, bottom: float, also=lambda f: False, cuts: tuple = ()):
        """What lies between the heights `top` and `bottom` and is no arm stands only; so does a face for which `also` is true. `cuts`: more
        heights at which faces are parted first."""
        self.obj, self.bottom = obj, bottom
        self.point = None
        bm = self.bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.verts.ensure_lookup_table()
        arm = self.arm_layer = bm.verts.layers.int.new("arm")
        for i in arms:
            bm.verts[i][arm] = 1
        for y in (top, bottom, *cuts):
            faces = [f for f in bm.faces if not any(v[arm] for v in f.verts)]
            geom = list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}) + faces
            bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=rig.g2b(Vector((0, y, 0))), plane_no=rig.g2b(Vector((0, 1, 0))))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        standing = set()
        for f in bm.faces:
            y = rig.b2g(f.calc_center_median()).y
            if not any(v[arm] for v in f.verts) and (bottom < y < top or also(f)):
                standing.add(f)
        standing |= self._left_hanging(bottom)
        bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f in standing for f in e.link_faces}) == 2])
        bm.verts.index_update()
        self.gone = {v.index for f in standing for v in f.verts}
        self.standing = len(standing)
        self.old = len(bm.verts)
        self.uv = bm.loops.layers.uv.active
        self.colour = bm.loops.layers.color.get("Color") or bm.loops.layers.float_color.get("Color")
        self.made: list[tuple[Vector, tuple, bool]] = []

    def _left_hanging(self, bottom: float) -> set:
        """What the cut left of the standing part below `bottom`: pieces that do not reach down to the ground, as boots do."""
        left, out = {f for f in self.bm.faces if not any(v[self.arm_layer] for v in f.verts) and rig.b2g(f.calc_center_median()).y <= bottom}, set()
        while left:
            piece, stack = set(), [left.pop()]
            while stack:
                f = stack.pop()
                piece.add(f)
                for other in {g for e in f.edges for g in e.link_faces} & left:
                    left.discard(other)
                    stack.append(other)
            if min(rig.b2g(v.co).y for f in piece for v in f.verts) > 0.02:
                out |= piece
        return out

    def sheet(self, grid: list[list[Vector]], uv, closed: bool, flip: bool, kind: tuple = (), colour=None, down=None, both: bool = False) -> None:
        """Rows and columns of places in the rest pose. uv(across, down) with both from 0 to 1 gives the place in the picture; colour(p) a
        colour for a figure without one; `kind` goes to the weights. down[row][column]: how far
        down the picture each place lies; without it, as far as down the figure. `both`: drawn when she stands, too."""
        bm, cols = self.bm, len(grid[0])
        verts = []
        for row in grid:
            verts.append([bm.verts.new(rig.g2b(p)) for p in row])
            self.made.extend((p, kind, both) for p in row)
        spans = cols if closed else cols - 1
        ys = [row[0].y for row in grid]
        down = down or [[(max(ys) - y) / (max(ys) - min(ys))] * cols for y in ys]
        for i in range(len(grid) - 1):
            for j in range(spans):
                corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip:
                    corners.reverse()
                for tri in ((0, 1, 2), (0, 2, 3)):
                    f = bm.faces.new([verts[corners[c][0]][corners[c][1] % cols] for c in tri])
                    f.smooth, f.material_index = True, 0
                    for loop, c in zip(f.loops, tri):
                        row, col = corners[c]
                        if self.uv:
                            loop[self.uv].uv = uv(col / spans, down[row][col % cols])
                        if self.colour and colour:
                            loop[self.colour] = colour(grid[row][col % cols])

    def finish(self, weigh, point: Vector) -> str:
        """weigh(p, *kind) gives {bone: share}; `point` is where a part that is not used is drawn together."""
        obj, bm, old = self.obj, self.bm, self.old
        bm.normal_update()
        faces = len(bm.faces)
        bm.verts.layers.int.remove(self.arm_layer)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
        for n, (p, kind, _) in enumerate(self.made):
            for name, w in weigh(p, *kind).items():
                if w > 1e-4:
                    (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([old + n], w, "REPLACE")
        point = rig.g2b(point)
        obj.shape_key_add(name="Basis")
        seated = obj.shape_key_add(name="seated")
        basis = obj.data.shape_keys.key_blocks["Basis"]
        for i in self.gone:
            seated.data[i].co = point
        for n, (_, _, both) in enumerate(self.made):
            if both:
                continue
            basis.data[old + n].co = point
            obj.data.vertices[old + n].co = point
        return f"{self.standing} standing faces give way; {faces} in all, {faces - self.standing} seated, {len(self.made)} new vertices"
