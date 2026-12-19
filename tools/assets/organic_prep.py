"""Turn a raw image-to-3D download (Meshy GLB, ~1M triangles, 2K texture) into a committed SOURCE mesh for the
organic builder (tools/assets/builders/organic.py). PLAN.md section 1, "Organic route" (P-12, Gilles 19 Dec 2026).

    .venv-assets/bin/python tools/assets/organic_prep.py RAW.glb <id> --forward=-Y \
        --generator "Meshy 7.5 (image to 3D)" --licence "CC BY 4.0" --image research/.../lady-front.png

Writes tools/assets/sources/<id>/source.glb and source.json. The raw download is NOT committed (tens of MB);
source.json records its sha256 so the source can be traced. What this step does, in order:
  1. join every mesh, apply transforms and weld the vertices the import split along UV seams;
  2. turn the model so it faces game +Z (Blender -Y) given --forward, the axis it faces after import;
  3. decimate (collapse) to --tris triangles, keeping UVs;
  4. sample the base-colour texture at every face corner into a corner colour attribute "Color" (sRGB bytes);
  5. drop UVs, textures and materials; export positions, normals and corner colours only.
The builder then scales, grounds, decimates to the asset budget, rigs and exports deterministically from it.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path

import bpy  # first: it provides bmesh and mathutils
import bmesh
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent

FORWARD_TO_ROT = {  # rotation about Blender Z that brings the given facing axis to -Y
    "-Y": 0.0, "+Y": math.pi, "+X": -math.pi / 2, "-X": math.pi / 2,
}


def sample(img_px, w, h, u, v):
    """Bilinear sample of an RGBA float list (Blender pixel order: rows from the bottom)."""
    x = (u % 1.0) * w - 0.5
    y = (v % 1.0) * h - 0.5
    x0, y0 = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - x0, y - y0
    out = [0.0, 0.0, 0.0]
    for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        xi = min(w - 1, max(0, x0 + dx))
        yi = min(h - 1, max(0, y0 + dy))
        i = 4 * (yi * w + xi)
        for c in range(3):
            out[c] += img_px[i + c] * wt
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw")
    ap.add_argument("id")
    ap.add_argument("--forward", default="-Y", choices=sorted(FORWARD_TO_ROT))
    ap.add_argument("--tris", type=int, default=20000)
    ap.add_argument("--generator", required=True)
    ap.add_argument("--licence", required=True)
    ap.add_argument("--image", default="", help="repo path or URL of the input image")
    ap.add_argument("--note", default="")
    a = ap.parse_args()

    raw = Path(a.raw)
    raw_sha = hashlib.sha256(raw.read_bytes()).hexdigest()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(raw))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.matrix_world = Matrix.Rotation(FORWARD_TO_ROT[a.forward], 4, "Z") @ obj.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Base-colour image of the first material that has one.
    img = None
    for slot in obj.material_slots:
        bsdf = next((n for n in slot.material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf and bsdf.inputs["Base Color"].links:
            node = bsdf.inputs["Base Color"].links[0].from_node
            if node.type == "TEX_IMAGE":
                img = node.image
                break
    assert img is not None, "no base-colour texture found"
    w, h = img.size
    px = list(img.pixels)  # sRGB-encoded floats for a byte image

    # The glTF import splits vertices along UV seams; weld them first, or the decimator treats every seam as
    # a hole border and returns a fragmented surface (UVs live on face corners, so welding keeps them).
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    raw_tris = sum(len(f.verts) - 2 for f in bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()

    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = min(1.0, a.tris / max(1, sum(len(p.vertices) - 2 for p in obj.data.polygons)))
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.active
    col = bm.loops.layers.color.new("Color")  # byte colour: sRGB, the exporter linearises it
    for f in bm.faces:
        for lp in f.loops:
            u, v = lp[uv].uv
            r, g, b = sample(px, w, h, u, v)
            lp[col] = (r, g, b, 1.0)
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    mat = bpy.data.materials.new("source")
    mat.use_nodes = True
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mat.node_tree.links.new(attr.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    obj.data.materials.append(mat)
    obj.name = obj.data.name = a.id

    out_dir = HERE / "sources" / a.id
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / "source.glb"
    for o in list(bpy.context.scene.objects):
        if o is not obj:
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True,
                              export_texcoords=False, export_normals=True, export_vertex_color="MATERIAL",
                              export_materials="EXPORT", export_animations=False, export_extras=False)
    data = out.read_bytes()
    meta = {
        "id": a.id,
        "generator": a.generator,
        "licence": a.licence,
        "inputImage": a.image,
        "raw": {"file": raw.name, "bytes": raw.stat().st_size, "sha256": raw_sha,
                "triangles": raw_tris, "texture": [w, h]},
        "prep": {"forward": a.forward, "triangles": sum(len(p.vertices) - 2 for p in obj.data.polygons),
                 "blender": bpy.app.version_string},
        "source": {"file": "source.glb", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()},
        "note": a.note,
    }
    (out_dir / "source.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
