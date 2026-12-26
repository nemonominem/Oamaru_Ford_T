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
Options for a figure seen close up:
  --retouch FILE   correct proportions and colours first (tools/assets/organic_retouch.py: reshape and paint tables);
                   a copy is kept beside the source as retouch.json, so the source can be rebuilt and adjusted.
  --texture N      instead of 4 and 5, unwrap the reduced mesh and bake the base colour into one N x N JPEG: a printed
                   dress or a face needs more colour detail than one colour per vertex. The spec then says "texture": true.
  --detail Z:K:S   above Z (a fraction of the height) favour triangles by K and texture size by S, for a face.
  --hands K:S:A    the same for the hands, and triangles by A for the sleeves; also measures the joints of the fingers on the
                   raw mesh (tools/assets/organic_hands.py) and writes them beside the source as hands.json.
  --fists K:S:A    instead of --hands, for a figure made with closed fists, which hold something round and never open.
  --free-sleeves   part sleeves and coat where the generator joined them, down from the armpit (tools/assets/organic_sleeves.py).
  --patch X:Z0:Z1:K:S   one chart, seen from ahead, for the front of the trunk (half its width, two heights): buttons, a sporran; triangles
                   favoured by K and texture size by S.
  --band Z0:Z1:K   favour triangles by K between two heights, all round: a thin edge, such as a shirt collar in a coat collar.
The builder then scales, grounds, decimates to the asset budget, rigs and exports deterministically from it.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy  # first: it provides bmesh and mathutils
import bmesh
import numpy as np
from bpy_extras.mesh_utils import mesh_linked_uv_islands
from mathutils.bvhtree import BVHTree
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import organic_hands
import organic_retouch
import organic_sleeves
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


def corner_colours(obj, px, w, h):
    """Steps 4 and 5: the texture sampled at every face corner, then UVs, textures and materials dropped."""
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


def clean(obj):
    """Drop loose scraps (under 0.5 % of the vertices) and close pin-holes before the unwrap, as the builder does:
    faces it added later would have no place in the texture."""
    from builders.organic import _drop_small_islands
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    _drop_small_islands(bm, 0.005)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bm.to_mesh(obj.data)
    bm.free()


def vertices(obj):
    v = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", v)
    return v.reshape(-1, 3)


def paint_image(obj, img, steps, z0: float, h: float) -> None:
    """Run paint steps (organic_retouch.py) on the image that `obj` wears; positions are (co - z0) / h."""
    me = obj.data
    unit = (vertices(obj) - np.array([0, 0, z0], np.float32)) / h
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tl, tv = np.empty(nt * 3, np.int32), np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get("loops", tl)
    me.loop_triangles.foreach_get("vertices", tv)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    w, hh = img.size
    up = np.empty(len(unit) * 3, np.float32)
    me.vertex_normals.foreach_get("vector", up)
    where = np.concatenate([unit, up.reshape(-1, 3)[:, 2:]], 1)
    # Enough samples along a triangle's edge to touch every texel of the largest one.
    corners = uv.reshape(-1, 2)[tl].reshape(-1, 3, 2)
    reach = float(np.abs(corners - np.roll(corners, 1, 1)).max()) * max(w, hh)
    pos, known = organic_retouch.position_map(where[tv].reshape(-1, 3, 4), corners, (w, hh), n=max(10, min(120, math.ceil(reach * 1.5))) if nt < 50000 else 10)
    px = np.empty(w * hh * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(hh, w, 4)
    px[..., :3] = organic_retouch.paint(px[..., :3].astype(float), pos, known, steps)
    img.pixels.foreach_set(px.ravel())
    img.update()


def retouch(obj, img, table):
    """Apply a retouch table (organic_retouch.py) to the raw mesh and its base-colour image.
    Returns the frame (z0, h) that the table's fractions are measured in."""
    v = vertices(obj)
    z0, h = float(v[:, 2].min()), float(np.ptp(v[:, 2]))
    if table.get("paint"):
        size = table.get("textureSize", 0)
        if size > img.size[0]:  # fine lines need more texels than the download has
            img.scale(size, size)
        paint_image(obj, img, table["paint"], z0, h)
    if "reshape" in table:
        base = np.array([0, 0, z0], np.float32)
        moved = organic_retouch.reshape((v - base) / h, table["reshape"]) * h + base
        obj.data.vertices.foreach_set("co", moved.astype(np.float32).ravel())
        obj.data.update()
    return z0, h


UNFOLD_ROUNDS = 5


def merge_slivers(low, fronts=(), few: int = 40) -> tuple[int, int]:
    """Smart UV project leaves hundreds of charts of one to five faces along folds, and every chart edge can show as a speck of its
    neighbour's colour in the game. Charts under `few` faces join the chart they share the most edge with, if it faces roughly the same
    way; then everything is unwrapped again with seams between the charts left, and what folds over itself in that gets a chart of its own. Each of `fronts` is one chart from the start.
    Returns how many charts there were and are."""
    mesh = low.data
    chart = [0] * len(mesh.polygons)
    islands = mesh_linked_uv_islands(mesh)
    for k, island in enumerate(islands):
        for i in island:
            chart[i] = k
    for k, front in enumerate(fronts):
        for i in front:
            chart[i] = len(islands) + k
    faces, facing = {}, {}
    for p in mesh.polygons:
        faces.setdefault(chart[p.index], []).append(p.index)
        facing[chart[p.index]] = facing.get(chart[p.index], Vector()) + p.normal * p.area
    before = len(faces)
    beside = {}  # edge -> its faces
    for p in mesh.polygons:
        for key in p.edge_keys:
            beside.setdefault(key, []).append(p.index)
    edges_of = [p.edge_keys for p in mesh.polygons]
    length = {e.key: (mesh.vertices[e.key[0]].co - mesh.vertices[e.key[1]].co).length for e in mesh.edges}
    own = {len(islands) + k for k, front in enumerate(fronts) if front}
    kept = set(own)
    while True:
        small = [c for c in faces if c not in kept and len(faces[c]) < few]
        if not small:
            break
        c = min(small, key=lambda k: (len(faces[k]), k))
        shared = {}
        for i in faces[c]:
            for key in edges_of[i]:
                for j in beside[key]:
                    if chart[j] != c and chart[j] not in own:
                        shared[chart[j]] = shared.get(chart[j], 0) + length[key]
        # More than about 70 degrees apart, a chart would fold over itself.
        fits = {k: v for k, v in shared.items() if facing[k].normalized().dot(facing[c].normalized()) > 0.35}
        if not fits:
            kept.add(c)
            continue
        into = max(fits, key=lambda k: (fits[k], -k))
        for i in faces[c]:
            chart[i] = into
        faces[into] += faces.pop(c)
        facing[into] = facing[into] + facing.pop(c)
    for _ in range(UNFOLD_ROUNDS):
        for e in mesh.edges:
            e.use_seam = len({chart[i] for i in beside.get(e.key, [])}) > 1
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.001)
        bpy.ops.object.mode_set(mode="OBJECT")
        folded = folded_faces(mesh, chart, skip=own)
        if not folded:
            break
        while folded:  # each connected piece of them becomes a chart
            stack, new = [folded.pop()], max(chart) + 1
            while stack:
                i = stack.pop()
                was, chart[i] = chart[i], new
                for j in {j for key in edges_of[i] for j in beside[key]} & folded:
                    if chart[j] == was:
                        folded.discard(j)
                        stack.append(j)
    return before, len(set(chart))


def folded_faces(mesh, chart, skip, grid: int = 1024, few: int = 3) -> set[int]:
    """Faces that lie on another face of their own chart, so that both would show the same piece of the picture (a red patch in a tartan):
    those that are upside down, then as few of the others as it takes. Up to `few` shared places are only touching edges."""
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2) * grid
    at, up = {}, {}
    for p in mesh.polygons:
        if chart[p.index] in skip:
            continue
        a, b, c = (uv[l] for l in list(p.loop_indices)[:3])
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        up[p.index] = area >= 0
        lo, hi = np.floor(np.minimum(np.minimum(a, b), c)), np.ceil(np.maximum(np.maximum(a, b), c))
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        sides = [((q[0] - o[0]) * (y - o[1]) - (q[1] - o[1]) * (x - o[0])) * (1 if area >= 0 else -1) for o, q in ((a, b), (b, c), (c, a))]
        inside = np.minimum.reduce(sides) > 0
        for place in zip(x[inside].tolist(), y[inside].tolist()):
            at.setdefault(place, []).append(p.index)
    shared = {}
    for here in at.values():
        for n, i in enumerate(here):
            for j in here[:n]:
                if chart[i] == chart[j]:
                    shared[(j, i)] = shared.get((j, i), 0) + 1
    pairs = {pair for pair, count in shared.items() if count > few}
    out = {i for pair in pairs for i in pair if not up[i]}
    left = {pair for pair in pairs if not out & set(pair)}
    while left:
        count = {}
        for pair in left:
            for i in pair:
                count[i] = count.get(i, 0) + 1
        worst = max(count, key=lambda i: (count[i], -i))
        out.add(worst)
        left = {pair for pair in left if worst not in pair}
    return out


def bake_texture(high, low, img, size: int, enlarge=(), finish=None, quality: int = 85, ahead=(), reach=(0.008, 0.02), strip: float = 0.0):
    """Unwrap `low` and bake the image of `high` onto it (Cycles, emission only). Returns the JPEG image.
    `enlarge` = [(inside(co) -> bool, origin, scale), ...]: the unwrap sees those parts enlarged, so a face or a hand gets that
    much more texture. With one of the tests of `ahead` for `inside`, that whole chart is enlarged and nothing of its edge is left behind.
    `ahead`: tests of a polygon, one for each part that gets one chart, seen from straight ahead: the front of the face, because a seam down
    the nose shows as a thin line in the game, where a picture is read at a coarser size, or a coat's row of buttons.
    `reach`: how far outside the low mesh the search for the high one starts, and how far it goes, x height.
    `strip`: this share of the picture, along its bottom edge, is left free for what `finish` paints there.
    `finish(low, image)` may paint on the baked image before it is compressed."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 4
    nt = high.data.materials[0].node_tree
    tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image == img)
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])

    for layer in list(low.data.uv_layers):
        low.data.uv_layers.remove(layer)
    low.data.uv_layers.new(name="UVMap")
    rest = [v.co.copy() for v in low.data.vertices]
    skin = BVHTree.FromPolygons(rest, [tuple(p.vertices) for p in low.data.polygons])
    away = Vector((0, -1, 0))
    seen = lambda p: skin.ray_cast(p.center + away * 1e-4, away)[0] is None  # two layers of cloth in one chart would share texels
    fronts = [[p.index for p in low.data.polygons if test(p) and seen(p)] for test in ahead]  # before parts are enlarged
    charts = {test: {v for i in front for v in low.data.polygons[i].vertices} for test, front in zip(ahead, fronts)}
    for inside, origin, scale in enlarge:
        for v, co in zip(low.data.vertices, rest):
            if v.index in charts[inside] if inside in charts else inside(co):
                v.co = (co - origin) * scale + origin
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Above about 55 degrees a fold (a collar over a shirt) lies on itself in one chart, and both sides share texels.
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    print("charts before and after joining slivers:", *merge_slivers(low, fronts))
    uv = low.data.uv_layers.active.data
    for p in (low.data.polygons[i] for front in fronts for i in front):
        for loop, v in zip(p.loop_indices, p.vertices):
            uv[loop].uv = (low.data.vertices[v].co.x, low.data.vertices[v].co.z)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    # The margin above shrinks with the charts, and small ones end up sharing texels: a line of shirt white on a jacket. These gaps are texels.
    bpy.ops.uv.pack_islands(rotate=True, margin_method="ADD", margin=4 / size)
    bpy.ops.object.mode_set(mode="OBJECT")
    if strip:
        for loop in low.data.uv_layers.active.data:
            loop.uv = (loop.uv[0], strip + (1 - strip) * loop.uv[1])
    for v, co in zip(low.data.vertices, rest):
        v.co = co
    low.data.update()

    baked = bpy.data.images.new("baseColour", size, size)
    mat = bpy.data.materials.new("source")
    mat.use_nodes = True
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = baked
    mat.node_tree.nodes.active = node
    low.data.materials.clear()
    low.data.materials.append(mat)
    high.select_set(True)
    height = max(v.co.z for v in low.data.vertices) - min(v.co.z for v in low.data.vertices)
    bpy.ops.object.bake(type="EMIT", use_selected_to_active=True, cage_extrusion=reach[0] * height,
                        max_ray_distance=reach[1] * height, margin=16)
    if finish:
        finish(low, baked)
    out = Path(tempfile.mkdtemp()) / "baseColour.jpg"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = quality
    baked.filepath_raw = str(out)
    baked.file_format = "JPEG"
    baked.save(quality=quality)
    jpg = bpy.data.images.load(str(out))
    node.image = jpg
    mat.node_tree.links.new(node.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    return jpg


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
    ap.add_argument("--retouch", default="", help="JSON table for organic_retouch.py")
    ap.add_argument("--texture", type=int, default=0, help="bake an N x N JPEG instead of corner colours")
    ap.add_argument("--detail", default="", help="Z:K:S = favour triangles by K and texture by S above height fraction Z")
    ap.add_argument("--face", default="", help="X:Z0:Z1 = one chart for the front of the face: half its width, chin and hairline as height fractions")
    ap.add_argument("--patch", default="", help="X:Z0:Z1:K:S = the front of the trunk within X of the middle and between two heights gets one chart, triangles by K, texture by S")
    ap.add_argument("--band", default="", help="Z0:Z1:K = favour the triangles between two heights by K")
    ap.add_argument("--fists", default="", help="K:S:A = as --hands, for closed hands")
    ap.add_argument("--hands", default="", help="K:S:A = favour the hands' triangles by K and texture by S, the sleeves' triangles by A")
    ap.add_argument("--free-sleeves", action="store_true", help="part the sleeves from the coat they touch (organic_sleeves.py); needs --hands")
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
    table = json.loads(Path(a.retouch).read_text()) if a.retouch else None
    if table:
        frame = retouch(obj, img, table)
    px = [] if a.texture else list(img.pixels)  # sRGB-encoded floats for a byte image

    # The glTF import splits vertices along UV seams; weld them first, or the decimator treats every seam as
    # a hole border and returns a fragmented surface (UVs live on face corners, so welding keeps them).
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    raw_tris = sum(len(f.verts) - 2 for f in bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()

    high = None
    if a.texture:
        high = obj.copy()
        high.data = obj.data.copy()
        bpy.context.scene.collection.objects.link(high)
        clean(obj)

    mod = obj.modifiers.new("dec", "DECIMATE")
    regions, enlarge, ahead, hands = [], [], [], None  # regions: (inside(co), how much to favour its triangles); the first that holds counts
    ground = min(v.co.z for v in obj.data.vertices)
    tall = max(v.co.z for v in obj.data.vertices) - ground
    if a.band:
        low, high_z, factor = (float(t) for t in a.band.split(":"))
        regions.append((lambda co: low < (co.z - ground) / tall < high_z, factor))
    if a.patch:
        half_x, low_z, top_z, k, s = (float(t) for t in a.patch.split(":"))
        patch = lambda co: abs(co.x) < half_x * tall and low_z < (co.z - ground) / tall < top_z and co.y < 0
        regions.append((patch, k))
        ahead.append(lambda p: patch(p.center) and p.normal.y < -0.02)
        enlarge.append((ahead[-1], Vector((0, 0, ground + low_z * tall)), s))
    if a.detail:
        z_from, factor, scale = (float(t) for t in (a.detail + ":1").split(":")[:3])
        zs = [v.co.z for v in obj.data.vertices]
        level = min(zs) + z_from * (max(zs) - min(zs))
        face = lambda co: co.z > level
        regions.append((face, factor))
        enlarge.append((face, Vector((0, 0, level)), scale))
    if a.hands or a.fists:
        factor, scale, sleeve = (float(t) for t in (a.hands or a.fists).split(":"))
        assert high, "--hands and --fists need --texture"
        raw_edges = np.empty(len(high.data.edges) * 2, np.int32)
        high.data.edges.foreach_get("vertices", raw_edges)
        points = vertices(high).astype(float)
        hands = organic_hands.fists(points) if a.fists else organic_hands.measure(points, raw_edges.reshape(-1, 2))
        size = hands["height"]
        for side in ("L", "R"):
            wrist, d = Vector(hands[side]["wrist"]), Vector(hands[side]["d"])
            hand = lambda co, wrist=wrist, d=d: (co - wrist).dot(d) > 0 and (co - wrist).length < 0.13 * size
            arm = lambda co, wrist=wrist, d=d: (-0.28 * size < (co - wrist).dot(d) <= 0
                                                and (co - wrist - d * (co - wrist).dot(d)).length < 0.055 * size)
            regions += [(hand, factor), (arm, sleeve)]
            enlarge.append((hand, wrist, scale))
    if regions:
        # The modifier collapses where the weight is high first, and never where it is 0.
        ease = obj.vertex_groups.new(name="ease")
        for v in obj.data.vertices:
            ease.add([v.index], 1.0 / next((k for inside, k in regions if inside(v.co)), 1.0), "REPLACE")
        mod.vertex_group, mod.vertex_group_factor = ease.name, 1.0
    mod.decimate_type = "COLLAPSE"
    mod.ratio = min(1.0, a.tris / max(1, sum(len(p.vertices) - 2 for p in obj.data.polygons)))
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)

    obj.vertex_groups.clear()
    if a.free_sleeves:
        organic_sleeves.free_sleeves(obj, hands)

    if a.face:
        half, chin, brow = (float(t) for t in a.face.split(":"))
        frame_z, frame_h = min(v.co.z for v in obj.data.vertices), max(v.co.z for v in obj.data.vertices) - min(v.co.z for v in obj.data.vertices)

        def front_of_face(p):  # it looks to -y here
            c = p.center
            return abs(c.x) < half * frame_h and chin < (c.z - frame_z) / frame_h < brow and p.normal.y < -0.08
        ahead.insert(0, front_of_face)
    if a.texture:
        bake_texture(high, obj, img, a.texture, enlarge,
                     (lambda low, image: paint_image(low, image, table["finish"], *frame)) if table and table.get("finish") else None, ahead=ahead)
    else:
        corner_colours(obj, px, w, h)
    obj.name = obj.data.name = a.id

    out_dir = HERE / "sources" / a.id
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / "source.glb"
    for o in list(bpy.context.scene.objects):
        if o is not obj:
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True,
                              export_texcoords=bool(a.texture), export_normals=True, export_vertex_color="NONE" if a.texture else "MATERIAL",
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
                 "blender": bpy.app.version_string,
                 **({"texture": a.texture} if a.texture else {}), **({"detail": a.detail} if a.detail else {}), **({"face": a.face} if a.face else {}), **({"hands": a.hands} if a.hands else {}), **({"fists": a.fists} if a.fists else {}),
                 **({"patch": a.patch} if a.patch else {}), **({"band": a.band} if a.band else {}), **({"freeSleeves": True} if a.free_sleeves else {}),
                 **({"retouch": "retouch.json"} if table else {})},
        "source": {"file": "source.glb", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()},
        "note": a.note,
    }
    if hands:
        (out_dir / "hands.json").write_text(json.dumps(hands, indent=2) + "\n")
    if table:
        (out_dir / "retouch.json").write_text(json.dumps(table, indent=2) + "\n")
    (out_dir / "source.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
