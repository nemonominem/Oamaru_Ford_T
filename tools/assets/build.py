"""Build game models from asset specs with Blender's Python module (bpy), headless.

    python tools/assets/build.py                      # every spec in tools/assets/specs/
    python tools/assets/build.py wheelbarrow-1914     # one spec by id
    python tools/assets/build.py --preview            # also render a PNG preview per asset (Cycles, CPU)

Pipeline: spec JSON -> builder (tools/assets/builders/<builder>.py) -> one mesh -> GLB at spec.output
(repo-relative, normally public/models/) -> budget check -> tools/assets/manifest.json entry.
The manifest is what the game-side test (tests/assets.test.mjs) checks against, so CI never needs Blender.
Exit code 1 if any asset is over its triangle or byte budget.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
sys.path.insert(0, str(HERE))


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def triangle_count(obj) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def game_bounds(obj):
    # Blender (x, y, z) -> game (x, z, -y)
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    game = [(p.x, p.z, -p.y) for p in pts]
    lo = [round(min(c[i] for c in game), 4) for i in range(3)]
    hi = [round(max(c[i] for c in game), 4) for i in range(3)]
    return lo, hi


def export_glb(obj, out: Path):
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_vertex_color="MATERIAL",
        export_materials="EXPORT",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_draco_mesh_compression_enable=False,
    )


def render_preview(obj, out: Path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 640, 420
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.68, 0.74, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    scene.world = world
    # Ground
    bpy.ops.mesh.primitive_plane_add(size=6)
    ground = bpy.context.active_object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.42, 0.38, 0.31, 1)
    ground.data.materials.append(gm)
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.5
    sun_obj = bpy.data.objects.new("sun", sun)
    sun_obj.rotation_euler = (math.radians(50), 0, math.radians(35))
    scene.collection.objects.link(sun_obj)
    cam = bpy.data.cameras.new("cam")
    cam.lens = 45
    cam_obj = bpy.data.objects.new("cam", cam)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    target = Vector((0, -0.1, 0.3))
    # Three-quarter view from the wheel side, then a pure side view (wheel to the left).
    for suffix, loc in (("", (1.9, -1.5, 1.15)), ("-side", (2.6, 0.1, 0.45))):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out.with_name(out.stem + suffix + out.suffix))
        bpy.ops.render.render(write_still=True)


def build_one(spec_path: Path, preview: bool) -> dict:
    spec = json.loads(spec_path.read_text())
    reset_scene()
    builder = importlib.import_module(f"builders.{spec['builder']}")
    asm = builder.build(spec)
    obj = asm.to_object()
    tris = triangle_count(obj)
    lo, hi = game_bounds(obj)
    out = REPO / spec["output"]
    export_glb(obj, out)
    data = out.read_bytes()
    entry = {
        "id": spec["id"],
        "spec": str(spec_path.relative_to(REPO)),
        "output": spec["output"],
        "triangles": tris,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "boundsMin": lo,
        "boundsMax": hi,
        "materials": list(spec["materials"].keys()),
        "blender": bpy.app.version_string,
    }
    budget = spec.get("budget", {})
    problems = []
    if tris > budget.get("maxTriangles", 1e12):
        problems.append(f"{tris} triangles > budget {budget['maxTriangles']}")
    if len(data) > budget.get("maxBytes", 1e12):
        problems.append(f"{len(data)} bytes > budget {budget['maxBytes']}")
    if abs(lo[1]) > 0.003:
        problems.append(f"lowest point y = {lo[1]} (should touch the ground at 0)")
    entry["problems"] = problems
    if preview:
        prev = HERE / "previews" / f"{spec['id']}.png"
        prev.parent.mkdir(exist_ok=True)
        render_preview(obj, prev)
        entry["preview"] = str(prev.relative_to(REPO))
    return entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--preview", action="store_true")
    args = ap.parse_args()
    specs = sorted((HERE / "specs").glob("*.json"))
    if args.ids:
        specs = [s for s in specs if s.stem in args.ids]
    manifest_path = HERE / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"assets": {}}
    failed = False
    for sp in specs:
        entry = build_one(sp, args.preview)
        preview = entry.pop("preview", None)
        problems = entry.pop("problems")
        manifest["assets"][entry["id"]] = entry
        status = "OK" if not problems else "OVER BUDGET: " + "; ".join(problems)
        print(f"{entry['id']}: {entry['triangles']} tris, {entry['bytes']} bytes, "
              f"bounds {entry['boundsMin']}..{entry['boundsMax']} -> {entry['output']} [{status}]"
              + (f" preview {preview}" if preview else ""))
        failed |= bool(problems)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
