"""Shared mesh-building helpers for the asset builders.

Builders work in GAME coordinates (metres, +Y up, +Z forward) so that numbers in a spec read the same as
numbers in src/sim. `Assembly.to_object()` converts once to Blender's Z-up frame; the glTF exporter
(export_yup=True) converts back, so the GLB comes out in game coordinates.

Every piece is a small convex bmesh with one material, a per-piece colour (base colour with a little seeded
jitter, stored as a vertex colour) and flat or smooth shading. Pieces are appended into one mesh with one
material slot per material, so the GLB holds a single mesh with one primitive per material.
"""

from __future__ import annotations

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

# game (x, y_up, z_fwd) -> Blender (x, -z, y)
GAME_TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def srgb_hex_to_linear(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


class Assembly:
    """Collects pieces for one asset."""

    def __init__(self, name: str, materials: dict, seed: int = 1914, vertex_colors: bool = True):
        self.name = name
        self.material_names = list(materials.keys())
        self.materials = materials
        self.rng = random.Random(seed)
        self.bm = bmesh.new()
        self.vertex_colors = vertex_colors
        self.col = self.bm.loops.layers.float_color.new("Color") if vertex_colors else None
        # Skinning: bone names in vertex-group order, and the deform layer that holds per-vertex weights.
        self.groups: list[str] = []
        self.deform = None

    def _group_index(self, bone: str) -> int:
        if bone not in self.groups:
            self.groups.append(bone)
        return self.groups.index(bone)

    # ---- piece construction -------------------------------------------------------------------------
    def _finish_piece(self, piece: bmesh.types.BMesh, material: str, smooth: bool, bevel: float, weights=None):
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        if bevel > 0:
            bmesh.ops.bevel(piece, geom=list(piece.edges), offset=bevel, segments=1, affect="EDGES",
                            profile=0.5, clamp_overlap=True)
        spec = self.materials[material]
        base = srgb_hex_to_linear(spec["color"])
        j = spec.get("jitter", 0.0)
        k = 1.0 + self.rng.uniform(-j, j)
        warm = self.rng.uniform(-j, j) * 0.4
        rgba = (min(1, base[0] * k * (1 + warm)), min(1, base[1] * k), min(1, base[2] * k * (1 - warm)), 1.0)
        mat_index = self.material_names.index(material)
        # Append the piece into the assembly bmesh.
        # weights: None (static), a bone name (rigid), or a callable(game_co) -> {bone: weight}.
        if weights is not None and self.deform is None:
            self.deform = self.bm.verts.layers.deform.verify()
        vmap = {}
        for v in piece.verts:
            nv = self.bm.verts.new(v.co)
            vmap[v] = nv
            if weights is not None:
                wmap = {weights: 1.0} if isinstance(weights, str) else weights(v.co)
                total = sum(wmap.values()) or 1.0
                for bone, w in wmap.items():
                    if w > 1e-4:
                        nv[self.deform][self._group_index(bone)] = w / total
        for f in piece.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts])
            nf.material_index = mat_index
            nf.smooth = smooth
            if self.col is not None:
                for loop in nf.loops:
                    loop[self.col] = rgba
        piece.free()

    def slab(self, quad, thickness: float, material: str, smooth=False, bevel=0.0):
        """A board from a planar quad (4 points, game coords) pushed `thickness` along its normal."""
        q = [Vector(p) for p in quad]
        n = (q[1] - q[0]).cross(q[3] - q[0]).normalized()
        piece = bmesh.new()
        a = [piece.verts.new(p) for p in q]
        b = [piece.verts.new(p + n * thickness) for p in q]
        piece.faces.new(a)
        piece.faces.new(list(reversed(b)))
        for i in range(4):
            j = (i + 1) % 4
            piece.faces.new((a[i], a[j], b[j], b[i]))
        self._finish_piece(piece, material, smooth, bevel)

    def beam(self, p0, p1, section0, section1=None, material="timber", up=(0, 1, 0), bevel=0.0):
        """A (possibly tapered) rectangular beam from p0 to p1. section = (width, height)."""
        section1 = section1 or section0
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0).normalized()
        upv = Vector(up)
        if abs(d.dot(upv)) > 0.99:
            upv = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        side = d.cross(upv).normalized()
        top = side.cross(d).normalized()
        piece = bmesh.new()
        rings = []
        for p, (w, h) in ((p0, section0), (p1, section1)):
            rings.append([piece.verts.new(p + side * sx * w / 2 + top * sy * h / 2)
                          for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        r0, r1 = rings
        piece.faces.new(r0)
        piece.faces.new(list(reversed(r1)))
        for i in range(4):
            j = (i + 1) % 4
            piece.faces.new((r0[i], r0[j], r1[j], r1[i]))
        self._finish_piece(piece, material, False, bevel)

    def cylinder(self, centre, axis, radius, length, segments, material, smooth=True, radius1=None):
        c, ax = Vector(centre), Vector(axis).normalized()
        ref = Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))
        u = ax.cross(ref).normalized()
        v = ax.cross(u).normalized()
        piece = bmesh.new()
        rings = []
        for end, r in ((-0.5, radius), (0.5, radius1 if radius1 is not None else radius)):
            rings.append([piece.verts.new(c + ax * length * end
                                          + (u * math.cos(2 * math.pi * i / segments)
                                             + v * math.sin(2 * math.pi * i / segments)) * r)
                          for i in range(segments)])
        r0, r1 = rings
        piece.faces.new(r0)
        piece.faces.new(list(reversed(r1)))
        for i in range(segments):
            j = (i + 1) % segments
            piece.faces.new((r0[i], r0[j], r1[j], r1[i]))
        # Caps stay flat: mark them as separate smooth groups by keeping side faces smooth only.
        self._finish_piece(piece, material, smooth, 0.0)

    def ring(self, centre, axis, major, minor_w, minor_h, segments, material, smooth=True):
        """A ring of rectangular section (tyre, felloe): width minor_w along the axis, depth minor_h radially."""
        c, ax = Vector(centre), Vector(axis).normalized()
        ref = Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))
        u = ax.cross(ref).normalized()
        v = ax.cross(u).normalized()
        piece = bmesh.new()
        prof = [(-minor_w / 2, -minor_h / 2), (minor_w / 2, -minor_h / 2), (minor_w / 2, minor_h / 2),
                (-minor_w / 2, minor_h / 2)]
        rings = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            radial = u * math.cos(a) + v * math.sin(a)
            rings.append([piece.verts.new(c + ax * pw + radial * (major + ph)) for pw, ph in prof])
        for i in range(segments):
            j = (i + 1) % segments
            for k in range(4):
                kk = (k + 1) % 4
                piece.faces.new((rings[i][k], rings[i][kk], rings[j][kk], rings[j][k]))
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, 0.0)


    # ---- richer shapes (Model T, figures, animals) ---------------------------------------------------
    def add_piece(self, piece: bmesh.types.BMesh, material: str, smooth=False, bevel=0.0, weights=None):
        """Append a bmesh built by the caller (game coordinates)."""
        self._finish_piece(piece, material, smooth, bevel, weights)

    @staticmethod
    def _frame(axis, ref=None):
        ax = Vector(axis).normalized()
        ref = Vector(ref) if ref is not None else (Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0)))
        u = ax.cross(ref).normalized()
        v = ax.cross(u).normalized()
        return ax, u, v

    def lathe(self, centre, axis, profile, segments, material, smooth=True, weights=None, ref=None,
              scale_uv=(1.0, 1.0), arc=None):
        """Surface of revolution. profile = [(radius, t), ...] with t along `axis` from `centre`; a radius of 0
        closes that end to a point. scale_uv squashes the section into an ellipse (u, v). arc = (a0, a1) for a
        partial sweep (open edges)."""
        c = Vector(centre)
        ax, u, v = self._frame(axis, ref)
        su, sv = scale_uv
        piece = bmesh.new()
        full = arc is None
        n = segments if full else segments + 1
        a0, a1 = (0.0, 2 * math.pi) if full else arc
        rings = []
        for r, t in profile:
            if r <= 1e-6:
                rings.append([piece.verts.new(c + ax * t)])
                continue
            ring = []
            for i in range(n):
                a = a0 + (a1 - a0) * i / (segments if full else segments)
                ring.append(piece.verts.new(c + ax * t + (u * math.cos(a) * su + v * math.sin(a) * sv) * r))
            rings.append(ring)
        for ra, rb in zip(rings, rings[1:]):
            if len(ra) == 1 and len(rb) == 1:
                continue
            m = n if full else n - 1
            for i in range(m):
                j = (i + 1) % n
                if len(ra) == 1:
                    piece.faces.new((ra[0], rb[j], rb[i]))
                elif len(rb) == 1:
                    piece.faces.new((ra[i], ra[j], rb[0]))
                else:
                    piece.faces.new((ra[i], ra[j], rb[j], rb[i]))
        if full:
            if len(rings[0]) > 2:
                piece.faces.new(list(reversed(rings[0])))
            if len(rings[-1]) > 2:
                piece.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, 0.0, weights)

    def tube(self, points, radii, segments, material, smooth=True, weights=None, up=(0, 1, 0), caps=True,
             section=None):
        """Sweep along a polyline. radii: one per point, a number, or (ru, rv) pairs for an elliptical
        section (ru along the frame's side vector, rv along its up vector). section: optional list of 2D
        points (u, v) for a non-circular closed profile, scaled by the radii."""
        pts = [Vector(p) for p in points]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(pts)
        prof = section or [(math.cos(2 * math.pi * i / segments), math.sin(2 * math.pi * i / segments))
                           for i in range(segments)]
        piece = bmesh.new()
        rings = []
        upv = Vector(up)
        for k, p in enumerate(pts):
            if k == 0:
                d = pts[1] - pts[0]
            elif k == len(pts) - 1:
                d = pts[-1] - pts[-2]
            else:
                d = (pts[k + 1] - pts[k]).normalized() + (pts[k] - pts[k - 1]).normalized()
            d.normalize()
            upk = upv if abs(d.dot(upv)) < 0.98 else Vector((0, 0, 1))
            side = d.cross(upk).normalized()
            top = side.cross(d).normalized()
            r = radii[k]
            ru, rv = (r, r) if isinstance(r, (int, float)) else r
            rings.append([piece.verts.new(p + side * pu * ru + top * pv * rv) for pu, pv in prof])
        m = len(prof)
        for ra, rb in zip(rings, rings[1:]):
            for i in range(m):
                j = (i + 1) % m
                piece.faces.new((ra[i], ra[j], rb[j], rb[i]))
        if caps:
            piece.faces.new(list(reversed(rings[0])))
            piece.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, 0.0, weights)

    def loft(self, rings, material, smooth=True, weights=None):
        """Join closed rings of equally many points (game coordinates), open at both ends."""
        piece = bmesh.new()
        rows = [[piece.verts.new(p) for p in ring] for ring in rings]
        n = len(rows[0])
        for ra, rb in zip(rows, rows[1:]):
            for i in range(n):
                j = (i + 1) % n
                piece.faces.new((ra[i], ra[j], rb[j], rb[i]))
        self._finish_piece(piece, material, smooth, 0.0, weights)

    def ellipsoid(self, centre, radii, segments, rings, material, smooth=True, weights=None, rotation=None,
                  cut_below=None):
        """Ellipsoid; rotation is an optional 3x3 Matrix applied about the centre."""
        c = Vector(centre)
        rx, ry, rz = radii
        rot = rotation or Matrix.Identity(3)
        piece = bmesh.new()
        top = piece.verts.new(c + rot @ Vector((0, ry, 0)))
        bot = piece.verts.new(c + rot @ Vector((0, -ry, 0)))
        grid = []
        for i in range(1, rings):
            phi = math.pi * i / rings
            y, rr = math.cos(phi), math.sin(phi)
            grid.append([piece.verts.new(c + rot @ Vector((rx * rr * math.cos(2 * math.pi * j / segments), ry * y,
                                                           rz * rr * math.sin(2 * math.pi * j / segments))))
                         for j in range(segments)])
        for j in range(segments):
            k = (j + 1) % segments
            piece.faces.new((top, grid[0][k], grid[0][j]))
            piece.faces.new((bot, grid[-1][j], grid[-1][k]))
        for ra, rb in zip(grid, grid[1:]):
            for j in range(segments):
                k = (j + 1) % segments
                piece.faces.new((ra[j], ra[k], rb[k], rb[j]))
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, 0.0, weights)

    def box(self, centre, size, material, rotation=None, bevel=0.0, weights=None, smooth=False):
        """Axis-aligned (or rotated) box, optionally bevelled."""
        c = Vector(centre)
        sx, sy, sz = (s / 2 for s in size)
        rot = rotation or Matrix.Identity(3)
        piece = bmesh.new()
        vs = [piece.verts.new(c + rot @ Vector((x * sx, y * sy, z * sz)))
              for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            piece.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, bevel, weights)

    def prism(self, outline, origin, u, v, depth, material, bevel=0.0, smooth=False, weights=None):
        """A flat profile (2D points in the (u, v) plane at `origin`) extruded `depth` along u x v.
        Concave outlines are fine (the exporter triangulates the n-gon caps)."""
        o, uu, vv = Vector(origin), Vector(u).normalized(), Vector(v).normalized()
        n = uu.cross(vv).normalized()
        piece = bmesh.new()
        a = [piece.verts.new(o + uu * p[0] + vv * p[1]) for p in outline]
        b = [piece.verts.new(o + uu * p[0] + vv * p[1] + n * depth) for p in outline]
        piece.faces.new(a)
        piece.faces.new(list(reversed(b)))
        m = len(outline)
        for i in range(m):
            j = (i + 1) % m
            piece.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, bevel, weights)

    def sheet(self, grid, thickness, material, smooth=True, weights=None, closed_u=False):
        """A thick surface from a grid of points grid[i][j] (game coords), pushed `thickness` along the
        surface normal. Used for fenders, the hood, body panels and the canvas top."""
        rows, cols = len(grid), len(grid[0])
        pts = [[Vector(p) for p in row] for row in grid]
        piece = bmesh.new()

        def normal(i, j):
            i0, i1 = max(0, i - 1), min(rows - 1, i + 1)
            j0, j1 = (j - 1) % cols if closed_u else max(0, j - 1), (j + 1) % cols if closed_u else min(cols - 1, j + 1)
            du = pts[i1][j] - pts[i0][j]
            dv = pts[i][j1] - pts[i][j0]
            nn = du.cross(dv)
            return nn.normalized() if nn.length > 1e-9 else Vector((0, 1, 0))

        outer = [[piece.verts.new(pts[i][j]) for j in range(cols)] for i in range(rows)]
        inner = [[piece.verts.new(pts[i][j] - normal(i, j) * thickness) for j in range(cols)] for i in range(rows)]
        jmax = cols if closed_u else cols - 1
        for i in range(rows - 1):
            for j in range(jmax):
                k = (j + 1) % cols
                piece.faces.new((outer[i][j], outer[i][k], outer[i + 1][k], outer[i + 1][j]))
                piece.faces.new((inner[i][j], inner[i + 1][j], inner[i + 1][k], inner[i][k]))
        # Edge walls
        def wall(a, b):
            for x in range(len(a) - 1):
                piece.faces.new((a[x], a[x + 1], b[x + 1], b[x]))
        wall([outer[0][j] for j in range(cols)], [inner[0][j] for j in range(cols)])
        wall([inner[-1][j] for j in range(cols)], [outer[-1][j] for j in range(cols)])
        if not closed_u:
            wall([inner[i][0] for i in range(rows)], [outer[i][0] for i in range(rows)])
            wall([outer[i][-1] for i in range(rows)], [inner[i][-1] for i in range(rows)])
        bmesh.ops.recalc_face_normals(piece, faces=piece.faces)
        self._finish_piece(piece, material, smooth, 0.0, weights)

    # ---- output -------------------------------------------------------------------------------------
    def to_object(self) -> bpy.types.Object:
        bmesh.ops.transform(self.bm, matrix=GAME_TO_BLENDER, verts=self.bm.verts)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for name in self.material_names:
            mesh.materials.append(make_material(name, self.materials[name], self.vertex_colors))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for bone in self.groups:  # vertex group index i == deform-layer key i
            obj.vertex_groups.new(name=bone)
        return obj


def make_material(name: str, spec: dict, vertex_colors: bool = True) -> bpy.types.Material:
    """Principled BSDF whose base colour is the vertex colour (the per-piece colour), so the exporter writes
    COLOR_0 and a white baseColorFactor. Roughness and metalness come from the spec."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if vertex_colors:
        attr = nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Color"
        mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        # The game swaps in its own material by name; the base colour here is for previews and fallbacks.
        bsdf.inputs["Base Color"].default_value = (*srgb_hex_to_linear(spec["color"]), 1.0)
    bsdf.inputs["Roughness"].default_value = spec.get("roughness", 0.8)
    bsdf.inputs["Metallic"].default_value = spec.get("metalness", 0.0)
    return mat
