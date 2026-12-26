"""Build game models from asset specs with Blender's Python module (bpy), headless.

    python tools/assets/build.py                      # every spec in tools/assets/specs/
    python tools/assets/build.py wheelbarrow-1914     # one spec by id
    python tools/assets/build.py --preview            # also render a PNG preview per asset (Cycles, CPU)

Pipeline: spec JSON -> builder (tools/assets/builders/<builder>.py) -> one mesh -> GLB at spec.output
(repo-relative, normally public/models/) -> budget check -> tools/assets/manifest.json entry.
The manifest is what the game-side test (tests/assets.test.mjs) checks against, so CI never needs Blender.
Exit code 1 if any asset is over its triangle or byte budget, or a figure fails the figure check (figure_check.py), which also draws
the source model beside the game's figure: previews/check/<id>.jpg.
"""

from __future__ import annotations

import argparse
import hashlib
import subprocess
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

import figure_check  # noqa: E402  (needs the path above)
from builders import figure_stamp  # noqa: E402


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh_objects(objs):
    return [o for o in objs if o.type == "MESH"]


def triangle_count(obj) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def game_bounds(objs):
    # Blender (x, y, z) -> game (x, z, -y). Rest pose; skinned meshes are measured in bind space.
    pts = [o.matrix_world @ v.co for o in mesh_objects(objs) for v in o.data.vertices]
    game = [(p.x, p.z, -p.y) for p in pts]
    lo = [round(min(c[i] for c in game), 4) for i in range(3)]
    hi = [round(max(c[i] for c in game), 4) for i in range(3)]
    return lo, hi


def export_glb(objs, out: Path, vertex_colors: bool, animations: bool, texture: bool = False):
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        # Modifiers are applied by the builders themselves; the armature modifier must stay live for skins.
        export_apply=not animations,
        export_texcoords=texture,
        export_normals=True,
        export_vertex_color="MATERIAL" if vertex_colors else "NONE",
        export_materials="EXPORT",
        export_animations=animations,
        export_animation_mode="ACTIONS",
        export_skins=animations,
        export_def_bones=False,
        export_leaf_bone=False,
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_reset_pose_bones=True,
        export_rest_position_armature=True,
        export_cameras=False,
        export_lights=False,
        export_extras=True,
        export_draco_mesh_compression_enable=False,
    )


def render_preview(objs, out: Path, placement: dict | None = None):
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
    # Optional layout for multi-node assets (node -> game position), e.g. wheels at their hubs.
    for o in objs:
        if placement and o.name in placement:
            gx, gy, gz = placement[o.name][:3]
            o.location = Vector((gx, -gz, gy))
            if len(placement[o.name]) > 3:
                o.scale.x = placement[o.name][3]
    bpy.context.view_layer.update()
    lo, hi = game_bounds(objs)
    centre = Vector(((lo[0] + hi[0]) / 2, -(lo[2] + hi[2]) / 2, (lo[1] + hi[1]) / 2))
    size = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
    ground.scale = (size, size, 1)
    target = centre
    # Three-quarter view from the front left, then a pure side view, framed on the asset's bounds.
    for suffix, d in (("", (0.78, -0.62, 0.42)), ("-side", (1.0, 0.0, 0.12))):
        loc = centre + Vector(d).normalized() * size * 1.9
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out.with_name(out.stem + suffix + out.suffix))
        bpy.ops.render.render(write_still=True)


def build_one(spec_path: Path, preview: bool, picture: bool = True) -> dict:
    spec = json.loads(spec_path.read_text())
    reset_scene()
    figure_stamp.forget()
    builder = importlib.import_module(f"builders.{spec['builder']}")
    # A builder returns one Assembly (single mesh) or a list of Blender objects: several named mesh nodes
    # and/or an armature with skinned meshes and actions.
    result = builder.build(spec)
    objs = [result.to_object()] if hasattr(result, "to_object") else list(result)
    # Builders may place nodes by location (wheelsets at their axles); refresh matrix_world before measuring.
    bpy.context.view_layer.update()
    meshes = mesh_objects(objs)
    tris = sum(triangle_count(o) for o in meshes)
    lo, hi = game_bounds(objs)
    out = REPO / spec["output"]
    armatures = [o for o in objs if o.type == "ARMATURE"]
    export_glb(objs, out, spec.get("vertexColors", True), bool(armatures), bool(spec.get("texture")))
    subprocess.run(["node", str(HERE / "pack.mjs"), str(out)], check=True, cwd=REPO, stdout=subprocess.DEVNULL)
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
        "nodes": {o.name: triangle_count(o) for o in meshes},
        "blender": bpy.app.version_string,
    }
    if armatures:
        entry["bones"] = sum(len(a.data.bones) for a in armatures)
        entry["animations"] = sorted(a.name for a in bpy.data.actions)
    budget = spec.get("budget", {})
    problems = []
    if tris > budget.get("maxTriangles", 1e12):
        problems.append(f"{tris} triangles > budget {budget['maxTriangles']}")
    if len(data) > budget.get("maxBytes", 1e12):
        problems.append(f"{len(data)} bytes > budget {budget['maxBytes']}")
    if spec.get("checks", {}).get("groundAtOrigin", True) and abs(lo[1]) > 0.003:
        problems.append(f"lowest point y = {lo[1]} (should touch the ground at 0)")
    checked = figure_check.check(spec, objs, picture)
    if checked:
        entry["figureCheck"], failures = checked
        problems += failures
    entry["problems"] = problems
    if preview:
        prev = HERE / "previews" / f"{spec['id']}.png"
        prev.parent.mkdir(exist_ok=True)
        render_preview(objs, prev, spec.get("previewPlacement"))
        entry["preview"] = str(prev.relative_to(REPO))
    return entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--no-sheet", action="store_true", help="skip the figure check's picture (previews/check/<id>.jpg)")
    args = ap.parse_args()
    specs = sorted((HERE / "specs").glob("*.json"))
    if args.ids:
        specs = [s for s in specs if s.stem in args.ids]
    # The generated street people need no Blender: npx tsx tools/assets/streetBodies/build.mjs
    specs = [s for s in specs if json.loads(s.read_text())["builder"] != "street_body"]
    manifest_path = HERE / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"assets": {}}
    failed = False
    for sp in specs:
        entry = build_one(sp, args.preview, not args.no_sheet)
        preview = entry.pop("preview", None)
        problems = entry.pop("problems")
        manifest["assets"][entry["id"]] = entry
        status = "OK" if not problems else "FAILED:\n  " + "\n  ".join(problems)
        print(f"{entry['id']}: {entry['triangles']} tris, {entry['bytes']} bytes, "
              f"bounds {entry['boundsMin']}..{entry['boundsMax']} -> {entry['output']} [{status}]"
              + (f" preview {preview}" if preview else ""))
        failed |= bool(problems)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
