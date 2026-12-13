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

    def __init__(self, name: str, materials: dict, seed: int = 1914):
        self.name = name
        self.material_names = list(materials.keys())
        self.materials = materials
        self.rng = random.Random(seed)
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")

    # ---- piece construction -------------------------------------------------------------------------
    def _finish_piece(self, piece: bmesh.types.BMesh, material: str, smooth: bool, bevel: float):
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
        vmap = {}
        for v in piece.verts:
            vmap[v] = self.bm.verts.new(v.co)
        for f in piece.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts])
            nf.material_index = mat_index
            nf.smooth = smooth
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

    # ---- output -------------------------------------------------------------------------------------
    def to_object(self) -> bpy.types.Object:
        bmesh.ops.transform(self.bm, matrix=GAME_TO_BLENDER, verts=self.bm.verts)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for name in self.material_names:
            mesh.materials.append(make_material(name, self.materials[name]))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def make_material(name: str, spec: dict) -> bpy.types.Material:
    """Principled BSDF whose base colour is the vertex colour (the per-piece colour), so the exporter writes
    COLOR_0 and a white baseColorFactor. Roughness and metalness come from the spec."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = spec.get("roughness", 0.8)
    bsdf.inputs["Metallic"].default_value = spec.get("metalness", 0.0)
    return mat
