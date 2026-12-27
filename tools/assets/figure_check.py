"""The figure check: is what the game shows still the figure that was modelled?

build.py runs it on every figure of the organic route (builders/organic.py, organic_quadruped.py). It has three parts:

  1. provenance (here): stamp() marks every vertex of the prepared source model before the builders touch it. After the
     build, surface without the mark was made by code: a replaced part. Source surface that no marked vertex comes from is
     a lost part. Trunk or head that lies forward or back of its place in the source model while the figure stands was pushed out of shape:
     the third list, "moved" (a coat's back pressed flat for the car seat showed on foot, U-090). All are listed by bone; what the spec does not declare in "figureCheck" fails the build.
  2. poses (figureCheck/check.mjs, in Node): the exported GLB in every pose the game puts it in, posed by the game's own
     code, measured for skin that is torn, crumpled or inside out, for buried hands and for joints beyond what a body does.
     A fault that is known and waits for its repair is named in the spec's figureCheck.known; the pose stays marked as failed.
  3. a picture (sheet()): the source beside the game's figure in those poses, with close-ups of hands, joints and face,
     in tools/assets/previews/check/ (git-ignored: some figures are portraits).

The marks are mesh attributes without a leading underscore, which the glTF exporter leaves out: the GLB's bytes do not change.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw

from builders import figure_stamp

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
SMALL_CM2 = 12.0  # surface that may change hands without being named: a thumb's nail, the ring of faces at a cut
MOVED_BEYOND_M = 0.02  # farther than this forwards or back from its place in the source model, a standing figure's trunk or head has another shape
TRUNK = ("hips", "spine", "chest", "neck", "head")
LOST_BEYOND_M = 0.015  # farther than this from the surface that is left, a piece of the source is gone; fewer triangles move it less


def _bone_of(obj) -> list[str]:
    names = [g.name for g in obj.vertex_groups]
    return [names[max(v.groups, key=lambda g: g.weight).group] if v.groups else "none" for v in obj.data.vertices]


def _free_of_arms(obj) -> list[bool]:
    """Whether a vertex stays when the arms are lowered from the source's pose: the side under the arm goes along a little, and may."""
    arms = {g.index for g in obj.vertex_groups if g.name.startswith(("upperarm", "forearm", "elbow"))}
    return [sum(g.weight for g in v.groups if g.group in arms) < 0.05 for v in obj.data.vertices]


def _area(p) -> float:
    return 5000.0 * float(np.linalg.norm(np.cross(p[1] - p[0], p[2] - p[0])))


def _shapes(obj) -> dict[str, np.ndarray]:
    keys = obj.data.shape_keys
    if not keys:
        return {"": np.array([v.co for v in obj.data.vertices])}
    return {("" if k == keys.reference_key else k.name): np.array([d.co for d in k.data]) for k in keys.key_blocks}


def provenance(objs) -> dict | None:
    """{"replaced": {shape: {bone: cm2}}, "lost": {bone: cm2}, "moved": {bone: cm2}} of the figure just built, or None if nothing was stamped."""
    source = figure_stamp.source()
    body = [o for o in objs if o.type == "MESH" and figure_stamp.PLACE in o.data.attributes]
    if source is None or not body:
        return None
    replaced: dict[str, dict[str, float]] = {}
    moved: dict[str, float] = {}
    kept_at, kept_bones, kept_faces = [], [], []
    for obj in objs:
        if obj.type != "MESH":
            continue
        bones, still = _bone_of(obj), _free_of_arms(obj)
        marked = figure_stamp.read(obj)
        for shape, at in _shapes(obj).items():
            for f in obj.data.polygons:
                ids = list(f.vertices)
                area = sum(_area(at[[ids[0], ids[k], ids[k + 1]]]) for k in range(1, len(ids) - 1))
                if marked is not None and all(marked[1][i] > 0.5 for i in ids):
                    if not shape and all(bones[i] in TRUNK and still[i] and abs(at[i][1] - marked[0][i][1]) > MOVED_BEYOND_M for i in ids):
                        moved[bones[ids[0]]] = moved.get(bones[ids[0]], 0.0) + area
                    continue
                if area > 1e-4:
                    by = replaced.setdefault(shape or "standing", {})
                    by[bones[ids[0]]] = by.get(bones[ids[0]], 0.0) + area
        if marked is not None:
            first = len(kept_at)
            kept_at += [Vector(p) for p in marked[0]]
            kept_bones += bones
            kept_faces += [tuple(first + i for i in f.vertices) for f in obj.data.polygons if all(marked[1][i] > 0.5 for i in f.vertices)]
    left = BVHTree.FromPolygons(kept_at, kept_faces)
    lost: dict[str, float] = {}
    for f in source.data.polygons:
        _, _, face, d = left.find_nearest(f.center)
        if d > LOST_BEYOND_M:
            bone = kept_bones[kept_faces[face][0]]
            lost[bone] = lost.get(bone, 0.0) + f.area * 1e4
    tidy = lambda by: {b: round(a) for b, a in sorted(by.items(), key=lambda x: -x[1]) if a >= 1}
    return {"replaced": {s: tidy(by) for s, by in replaced.items()}, "lost": tidy(lost), "moved": tidy(moved)}


def undeclared(found: dict, declared: dict) -> list[str]:
    """What the spec's figureCheck block does not name. {"replaced": [{"part", "bones", "why"}], "lost": [...], "moved": [...]}"""
    out = []
    for kind, what in (("replaced", "was replaced by code"), ("lost", "of the source model is gone"), ("moved", "lies forward or back of its place while the figure stands")):
        prefixes = tuple(b for row in declared.get(kind, []) for b in row["bones"])
        shapes = found[kind].items() if kind == "replaced" else [("", found[kind])]
        for shape, by in shapes:
            rest = {b: a for b, a in by.items() if not (prefixes and b.startswith(prefixes))}
            if sum(rest.values()) > SMALL_CM2:
                where = ", ".join(f"{b} {a} cm2" for b, a in list(rest.items())[:4])
                out.append(f"surface {what}{f' ({shape})' if shape else ''}: {where}. Mend it, or name it in the spec's figureCheck.{kind} with the reason")
    return out


def poses(spec_id: str, dump: Path) -> dict:
    """{pose: {measured numbers, "problems": [...]}} from figureCheck/check.mjs; the posed figures go to `dump` for the sheet."""
    run = subprocess.run(["npx", "tsx", str(HERE / "figureCheck" / "check.mjs"), spec_id, "--dump", str(dump)],
                         cwd=REPO, capture_output=True, text=True)
    if run.returncode:
        raise SystemExit(f"{spec_id}: figure check did not run: {run.stderr.strip() or run.stdout.strip()}")
    return json.loads(run.stdout.strip().splitlines()[-1])


def check(spec: dict, objs, picture: bool) -> tuple[dict, list[str]] | None:
    """(entry for the manifest, what fails the build), or None for a model that is not a figure of the organic route."""
    if spec["builder"] != "organic":
        return None
    declared = spec.get("figureCheck", {})
    found = provenance(objs)
    failures = undeclared(found, declared)
    out = HERE / "previews" / "check"
    out.mkdir(parents=True, exist_ok=True)
    dump = out / f"{spec['id']}.json"
    measured = poses(spec["id"], dump)
    known = declared.get("known", [])
    for name, pose in measured.items():
        if not any(name.startswith(tuple(row["poses"])) for row in known):
            failures += [f"{name}: {p}" for p in pose["problems"]]
    if picture:
        sheet(spec, objs, json.loads(dump.read_text()), measured, out / f"{spec['id']}.jpg")
    dump.unlink()
    entry = {
        "passed": not failures and not any(p["problems"] for p in measured.values()),
        "replaced": found["replaced"], "lost": found["lost"], "moved": found["moved"],
        "poses": {n: {"ok": not p["problems"], **{k: v for k, v in p.items() if k != "problems"}} for n, p in measured.items()},
    }
    return entry, failures


# --- the picture -------------------------------------------------------------------------------------------------------------------

TILE = 380
WHOLE = {"person": [("from the front", (0.55, 0.25, 1.0)), ("in profile", (1, 0, 0)), ("from behind", (0, 0, -1)), ("behind, three quarters", (-0.8, 0.3, -0.9))],
         "animal": [("from the front", (0.55, 0.25, 1.0)), ("from behind", (-0.8, 0.3, -0.9))]}
CLOSE = {  # name: (bones whose middle it looks at, width as a share of the figure's size, side it looks from)
    "person": {"head": (("head",), 0.24, (0.35, 0.05, 1)), "head, straight on": (("head",), 0.24, (0, 0, 1)), "head and neck, left": (("head", "neck"), 0.3, (1, 0, 0)),
               "head and neck, right": (("head", "neck"), 0.3, (-1, 0, 0)), "left hand": (("hand_L",), 0.16, (0.5, 0.6, 1)), "right hand": (("hand_R",), 0.16, (-0.5, 0.6, 1)),
               "lap and knees": (("thigh_L", "shin_L", "thigh_R", "shin_R"), 0.42, (0.5, 0.8, 1)), "shoulders": (("upperarm_L", "upperarm_R"), 0.38, (-0.6, 0.5, 1))},
    "animal": {"head": (("head",), 0.4, (0.9, 0.1, 0.8)), "shoulder": (("front_L_upper", "front_L_lower"), 0.45, (1, 0.1, 0.4)),
               "hip": (("hind_L_upper", "hind_L_lower"), 0.45, (1, 0.1, -0.4)), "fore paws": (("front_L_cannon", "front_R_cannon"), 0.35, (0.8, 0.15, 0.8)),
               "hind paws": (("hind_L_cannon", "hind_R_cannon"), 0.35, (0.8, 0.15, -0.8))},
}


def _game(p) -> Vector:
    return Vector((p[0], -p[2], p[1]))


def _figure(name: str, pose: dict, material) -> bpy.types.Object:
    me = bpy.data.meshes.new(name)
    at = np.array(pose["posed"]).reshape(-1, 3)
    tris = np.array(pose["index"]).reshape(-1, 3)
    me.from_pydata([_game(p) for p in at], [], tris.tolist())
    corners = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", corners)
    if pose["uv"]:
        uv = np.array(pose["uv"]).reshape(-1, 2)[corners]
        uv[:, 1] = 1 - uv[:, 1]
        me.uv_layers.new(name="uv").data.foreach_set("uv", uv.ravel())
    if pose["colour"]:
        rgb = np.array(pose["colour"]).reshape(-1, 3)
        me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.c_[rgb, np.ones(len(rgb))].ravel())
    me.materials.append(material)
    # The file splits its points along the seams of the picture; the game keeps their normals, here they are worked out again.
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    return bpy.data.objects.new(name, me)


def _studio():
    scene = bpy.data.scenes.new("sheet")
    scene.render.engine, scene.cycles.device, scene.cycles.samples = "CYCLES", "CPU", 10
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 2
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = TILE
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("sheet")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.6, 0.66, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.75
    scene.world = world
    sun = bpy.data.objects.new("sheet sun", bpy.data.lights.new("sheet sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 2.2, (0.8, 0.1, 0.5)
    camera = bpy.data.objects.new("sheet camera", bpy.data.cameras.new("sheet camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(sun)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def sheet(spec: dict, objs, posed: dict, measured: dict, out: Path) -> None:
    """One row for the source model, one for each pose that is not a mere turn of the head: the whole figure, then close-ups. A person is also
    drawn in true profile and from straight behind: a nose, a neck and a back are judged by their outline, and three quarters hide it."""
    body = next(o for o in objs if o.type == "MESH" and figure_stamp.PLACE in o.data.attributes)
    kind = "animal" if spec["organic"]["kind"] in ("quadruped", "bird") else "person"
    box = lambda o: max((Vector(o.bound_box[0]) - Vector(o.bound_box[k])).length for k in (1, 3, 4))
    size = {"source model": box(figure_stamp.source())}  # a builder may scale the source to its height at the withers
    places, own = figure_stamp.read(body)
    bones = _bone_of(body)

    def source_middle(names):
        at = [places[i] for i in range(len(bones)) if own[i] > 0.5 and bones[i].startswith(names)]
        return Vector(np.mean(at, axis=0)) if at else None

    source = figure_stamp.source()
    source.data.shade_smooth()
    rows = [("source model", source, source_middle, [])]
    for name, pose in posed.items():
        if ", head " in name or name.startswith("wheel ") or (name.startswith("walk ") and int(name[5]) % 2 == 0):
            continue
        nearby = lambda names, j=pose["joints"]: (lambda at: sum(at, Vector()) / len(at) if at else None)([_game(j[n]) for n in names if n in j])
        if kind == "person":  # a hand's bone starts at the wrist
            nearby = lambda names, j=pose["joints"], f=nearby: f(tuple({"hand_L": "grip_L", "hand_R": "grip_R"}.get(n, n) for n in names))
        rows.append((name, _figure(name, pose, body.data.materials[0]), nearby, measured[name]["problems"]))
    scene, camera = _studio()
    views = [(label, None, 1.12, d) for label, d in WHOLE[kind]] + [(label, *c) for label, c in CLOSE[kind].items()]
    page = Image.new("RGB", (TILE * len(views), (TILE + 44) * len(rows)), "white")
    draw = ImageDraw.Draw(page)
    tile = out.with_suffix(".tile.png")
    for r, (name, obj, middle, problems) in enumerate(rows):
        scene.collection.objects.link(obj)
        draw.text((8, r * (TILE + 44) + 4), f"{spec['id']}: {name}", fill="black", font_size=16)
        draw.text((8, r * (TILE + 44) + 24), "; ".join(problems)[:300] or ("" if r == 0 else "nothing past its limit"), fill="#b00020" if problems else "#356", font_size=13)
        at = np.array([v.co for f in obj.data.polygons for v in (obj.data.vertices[i] for i in f.vertices)])
        whole, extent = Vector((at.min(axis=0) + at.max(axis=0)) / 2), float((at.max(axis=0) - at.min(axis=0)).max())
        for c, (label, names, width, toward) in enumerate(views):
            centre = whole if names is None else middle(names)
            if centre is None:
                continue
            back = _game(toward).normalized()
            camera.location = centre + back * 6
            camera.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
            camera.data.ortho_scale = extent * width if names is None else size.get(name, box(body)) * width
            scene.render.filepath = str(tile)
            bpy.ops.render.render(write_still=True, scene=scene.name)
            page.paste(Image.open(tile).convert("RGB"), (c * TILE, r * (TILE + 44) + 44))
            draw.text((c * TILE + 6, (r + 1) * (TILE + 44) - 18), label, fill="white", font_size=13)
        scene.collection.objects.unlink(obj)
    tile.unlink(missing_ok=True)
    page.save(out, quality=88)
