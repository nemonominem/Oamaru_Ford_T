"""Organic route (PLAN.md section 1, P-12): a person built from a committed SOURCE mesh made by an image-to-3D
generator (tools/assets/organic_prep.py), instead of geometry from code. Code-built shapes came out as "toy
robots" for people and animals (Gilles, 19 Dec 2026); cars, wheels and props stay code-built.

Spec block (tools/assets/specs/<id>.json):
    "source":  {"path": "tools/assets/sources/<id>/source.glb", "sha256": "..."}
    "organic": {"kind": "human", "height": 1.65, "targetTriangles": 8500}
    (kind "quadruped": builders/organic_quadruped.py, same steps 1-3 and 7 with a measured four-legged skeleton)

Steps, all deterministic from the source file and the spec:
  1. load the source (faces game +Z, corner colours "Color"), check its sha256;
  2. scale to organic.height, put the lowest point on y = 0 and the feet centre on x = z = 0;
  3. decimate (collapse) to organic.targetTriangles;
  4. measure the arms (the generator returns an A-pose) and build the SAME skeleton as builders/figure.py
     (bone names, hierarchy, grip bones), with the arms along the measured A-pose;
  5. skin with bone heat on the welded surface (proximity weights for any vertex it misses); the skirt and coat below the hips get a rule-based blend
     (hips at the waist, thighs and shins lower down) so a sitting figure folds its skirt over the thighs;
  6. lower the arms to the figure rest pose (hanging, as figure.py) and make that the rest pose, so the
     shared clips (figure.add_clips: idle, walk, sit) and the game's rigs read the same numbers;
  7. one material "body" whose base colour is the corner colour (one draw call), or the source's baked picture
     when the spec says "texture": true (a portrait, a printed dress: what vertex colours would smear);
  8. organic.driver (a figure that steers): its own arms and hands get finger, elbow and twist bones, and a clip "grip"
     with the hands closed round the steering wheel's rim (builders/organic_arms.py).
"""

from __future__ import annotations

import hashlib
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from . import figure_stamp, kilt, organic_arms, organic_coat, organic_face, organic_folds, organic_skirt, organic_trousers, piper, rig
from .figure import add_clips, joints

REPO = Path(__file__).resolve().parents[3]


_b2g = rig.b2g


def _load(spec) -> bpy.types.Object:
    src = REPO / spec["source"]["path"]
    sha = hashlib.sha256(src.read_bytes()).hexdigest()
    if sha != spec["source"]["sha256"]:
        raise SystemExit(f"{spec['id']}: source sha256 {sha} != spec {spec['source']['sha256']}")
    bpy.ops.import_scene.gltf(filepath=str(src))
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.parent = None
    return obj


def _normalise(obj, height: float) -> Matrix:
    ws = [v.co for v in obj.data.vertices]
    zmin, zmax = min(w.z for w in ws), max(w.z for w in ws)
    s = height / (zmax - zmin)
    feet = [w for w in ws if w.z < zmin + 0.03 * (zmax - zmin)]
    cx = sum(w.x for w in feet) / len(feet)
    cy = sum(w.y for w in feet) / len(feet)
    m = Matrix.Scale(s, 4) @ Matrix.Translation((-cx, -cy, -zmin))
    obj.data.transform(m)
    obj.data.update()
    return m


def _decimate(obj, target: int) -> None:
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if tris <= target:
        return
    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = target / tris
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _measure_shoulders(obj, J, h: float) -> dict:
    """Shoulder joints from the mesh: the highest level between 0.70 h and 0.86 h (below any hat brim) where
    the body is wider than 0.11 h each side is the top of the shoulders; the joint sits 0.02 h below it at
    0.10 h out. The generic figure proportions (figure.joints, a 1.72 m man) put a woman's shoulders too high.
    Returns J with the shoulders moved and each rest elbow and wrist moved with its shoulder."""
    pts = [_b2g(v.co) for v in obj.data.vertices]
    y_top = None
    steps = 80
    for i in range(steps + 1):
        y = h * (0.86 - 0.16 * i / steps)
        band = [p for p in pts if abs(p.y - y) < 0.006 * h]
        if band and min(abs(min(p.x for p in band)), max(p.x for p in band)) > 0.11 * h:
            y_top = y
            break
    if y_top is None:
        return J
    J = dict(J)
    for side, x in (("L", 1), ("R", -1)):
        old = Vector(J[f"shoulder_{side}"])
        new = Vector((x * 0.10 * h, y_top - 0.02 * h, old.z))
        for k in ("shoulder", "elbow", "wrist"):
            J[f"{k}_{side}"] = tuple(Vector(J[f"{k}_{side}"]) - old + new)
    return J


def _measure_arm(obj, J, side: str, h: float):
    """The generator returns an A-pose, so the fingertips are the most lateral points of the body between
    0.30 h and the shoulders. Wrist = 0.10 h back from the fingertip towards the shoulder; elbow a little past
    half way, slightly behind the straight line. Returns (wrist, elbow) in game coordinates."""
    x = 1 if side == "L" else -1
    sh = Vector(J[f"shoulder_{side}"])
    pts = [_b2g(v.co) for v in obj.data.vertices]
    arm = [p for p in pts if 0.30 * h < p.y < sh.y]
    tip = max(arm, key=lambda p: x * p.x)
    d = (tip - sh).normalized()
    wrist = tip - d * 0.10 * h
    elbow = sh + (wrist - sh) * 0.52 + Vector((0, 0, -0.012 * h))
    return wrist, elbow


def _skirt_weights(obj, arm_obj, J, h: float) -> None:
    """Below the hip joints the generator's figure is a closed skirt or coat round both legs, so bone heat
    splits it down the middle. Rule: from the waist down blend hips -> thighs; below the knees blend in the
    shins; left/right by x with a soft seam at the centre."""
    hip_y = J["hip_L"][1]
    knee_y = J["knee_L"][1]
    boot_top = J["ankle_L"][1] + 0.06 * h
    vg = {g.name: g for g in obj.vertex_groups}
    for v in obj.data.vertices:
        p = _b2g(v.co)
        if not (boot_top < p.y < hip_y + 0.03 * h):
            continue
        # Hands and forearms hang in the same height band: leave vertices the skinning gave to an arm.
        arm_w = sum(g.weight for g in v.groups
                    if obj.vertex_groups[g.group].name.startswith(("upperarm_", "forearm_", "hand_")))
        if arm_w > 0.2:
            continue
        side_w = min(1.0, max(0.0, 0.5 + p.x / (0.06 * h)))  # 1 = left (+x), 0 = right
        t = min(1.0, max(0.0, (hip_y + 0.03 * h - p.y) / (0.18 * h)))  # 0 at the waist, 1 a hand below the hips
        k = min(1.0, max(0.0, (knee_y + 0.04 * h - p.y) / (0.14 * h)))  # shin share below the knee
        w = {"hips": 1 - t}
        legs = t
        for s_, sw in (("L", side_w), ("R", 1 - side_w)):
            w[f"thigh_{s_}"] = legs * sw * (1 - k)
            w[f"shin_{s_}"] = legs * sw * k
        for g in obj.vertex_groups:
            g.remove([v.index])
        for name, val in w.items():
            if val > 1e-4:
                vg[name].add([v.index], val, "REPLACE")


def _limit_weights(obj, v, keep_out: dict, give_to: str) -> None:
    """Scale named groups on vertex v by keep_out[name] (0..1) and give what they lose to `give_to`."""
    moved = 0.0
    for g in v.groups:
        name = obj.vertex_groups[g.group].name
        if name in keep_out:
            new = g.weight * keep_out[name]
            moved += g.weight - new
            g.weight = new
    if moved > 1e-6:
        target = obj.vertex_groups.get(give_to) or obj.vertex_groups.new(name=give_to)
        target.add([v.index], moved, "ADD")


def _rigid_head_weights(obj, J, h: float) -> None:
    """Bone heat leaks the neck into the skull, cap and face (19 Dec: 38% of the schoolboy's head vertices
    under 0.9 head weight), so a turned head shears and looks deformed. Rule: above the head joint everything
    follows the head; a band 0.03 h below it blends from the bone heat weights into the head."""
    head_y = J["head"][1]
    band = 0.03 * h
    for v in obj.data.vertices:
        p = _b2g(v.co)
        if p.y < head_y - band:
            continue
        t = min(1.0, (p.y - (head_y - band)) / band)
        keep = {obj.vertex_groups[g.group].name: 1.0 - t for g in v.groups
                if obj.vertex_groups[g.group].name != "head"}
        _limit_weights(obj, v, keep, "head")


def _ease_armpits(obj, J, h: float, passes: int) -> None:
    """A sleeve that is one surface with the blouse pulls it along by a few long edges when the arm goes up to a hat. The weights
    of trunk and upper arm between waist and shoulder are evened out with their neighbours, so that more cloth gives a little."""
    names = {g.index: g.name for g in obj.vertex_groups}
    index = {g.name: g.index for g in obj.vertex_groups}
    groups = [n for n in ("hips", "spine", "chest", "upperarm_L", "upperarm_R", "forearm_L", "forearm_R") if n in index]
    low, high = J["hip_L"][1] + 0.05 * h, J["shoulder_L"][1]
    count = len(obj.data.vertices)
    w = np.zeros((count, len(groups)))
    ease = np.zeros(count)
    for v in obj.data.vertices:
        mine = {names[g.group]: g.weight for g in v.groups if g.weight > 1e-4}
        w[v.index] = [mine.get(n, 0.0) for n in groups]
        p = _b2g(v.co)
        # Only where the trunk begins or ends beside an arm, and nothing that also hangs on a neck, hand or leg.
        if set(mine) <= set(groups) and low < p.y < high:
            ease[v.index] = min(1.0, (p.y - low) / (0.04 * h), (high - p.y) / (0.04 * h))
    ends = np.empty(len(obj.data.edges) * 2, np.int64)
    obj.data.edges.foreach_get("vertices", ends)
    a, b = ends.reshape(-1, 2).T
    number = np.maximum(1, np.bincount(ends, minlength=count))[:, None]
    for _ in range(passes):
        around = np.zeros_like(w)
        np.add.at(around, a, w[b])
        np.add.at(around, b, w[a])
        w += 0.5 * ease[:, None] * (around / number - w)
    for i in np.nonzero(ease)[0]:
        for n, value in zip(groups, w[i]):
            if value > 1e-3:
                obj.vertex_groups[n].add([int(i)], float(value), "REPLACE")
            else:
                obj.vertex_groups[n].remove([int(i)])


def _segment_distance(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
    return (p - (a + ab * t)).length


def _proximity_weights(obj, arm_obj, h: float, sigma: float = 0.05, keep: int = 3, only=None) -> None:
    """Each vertex takes its `keep` nearest deform bones (distance to the bone segment, rest pose), weighted by
    exp(-(d / (sigma * h))^2), normalised. Deterministic and works on open, self-intersecting meshes."""
    segs = []
    for b in arm_obj.data.bones:
        if not b.use_deform or b.name == "root":
            continue
        segs.append((b.name, _b2g(b.head_local), _b2g(b.tail_local)))
    groups = {name: obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name) for name, _, _ in segs}
    s = sigma * h
    for v in obj.data.vertices:
        if only is not None and v.index not in only:
            continue
        p = _b2g(v.co)
        d = sorted((_segment_distance(p, a, b), name) for name, a, b in segs)[:keep]
        d0 = d[0][0]
        ws = [(name, math.exp(-((dist - d0) / s) ** 2)) for dist, name in d]
        tot = sum(w for _, w in ws)
        for name, w in ws:
            if w / tot > 1e-3:
                groups[name].add([v.index], w / tot, "REPLACE")


def _corner_to_point_colour(obj) -> None:
    """Average the per-corner colours onto vertices: corner colours split every vertex in the export (about
    three times the bytes); at passenger distance the averaged colour reads the same."""
    me = obj.data
    src = me.color_attributes["Color"]
    if src.domain == "POINT":
        return
    acc = [[0.0, 0.0, 0.0, 0] for _ in me.vertices]
    for li, lp in enumerate(me.loops):
        c = src.data[li].color
        a = acc[lp.vertex_index]
        a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; a[3] += 1
    me.color_attributes.remove(src)
    dst = me.color_attributes.new("Color", "BYTE_COLOR", "POINT")
    for i, a in enumerate(acc):
        n = max(1, a[3])
        dst.data[i].color = (a[0] / n, a[1] / n, a[2] / n, 1.0)
    me.color_attributes.active_color = dst


def _reground(obj) -> None:
    """Put the lowest vertex back on the ground: a second decimation can lift a sole by a few millimetres."""
    zmin = min(v.co.z for v in obj.data.vertices)
    obj.data.transform(Matrix.Translation((0, 0, -zmin)))
    obj.data.update()


def _vertex_colours(obj) -> list:
    """(position, colour) of every vertex, its face corners averaged."""
    acc = {}
    src = obj.data.color_attributes["Color"].data
    for li, lp in enumerate(obj.data.loops):
        c, a = src[li].color, acc.setdefault(lp.vertex_index, [0.0, 0.0, 0.0, 0])
        a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; a[3] += 1
    return [(obj.data.vertices[i].co.copy(), (a[0] / a[3], a[1] / a[3], a[2] / a[3], 1.0)) for i, a in sorted(acc.items())]


def _colours_from(obj, fine: list) -> None:
    """Give each vertex the colour of the nearest vertex of the finer mesh. A hard decimation blends the colours
    of the faces it merges, which smears a white shirt over a dark waistcoat."""
    from mathutils.kdtree import KDTree
    kd = KDTree(len(fine))
    for i, (co, _) in enumerate(fine):
        kd.insert(co, i)
    kd.balance()
    col = [fine[kd.find(v.co)[1]][1] for v in obj.data.vertices]
    dst = obj.data.color_attributes["Color"].data
    for li, lp in enumerate(obj.data.loops):
        dst[li].color = col[lp.vertex_index]


def prepare(spec: dict, height: float, triangles: int | None = None, marks: dict | None = None) -> bpy.types.Object:
    """Steps 1-3 for every kind (`triangles` overrides organic.targetTriangles): load and check the source, scale to `height` with the lowest point on the ground
    and the feet (or hooves) centred, weld, decimate, smooth shading, one object named "body".
    `marks` (organic_arms.landmarks) are taken along to the figure's coordinates."""
    o = spec["organic"]
    obj = _load(spec)
    placed = _normalise(obj, height)
    if marks:
        organic_arms.to_figure(marks, placed, _b2g)
    # The glTF import splits vertices along the generator's UV seams; weld them so the mesh is one surface.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(obj.data)
    figure_stamp.stamp(obj)  # what figure_check.py calls the source model: whole and in place, nothing removed yet
    bm.free()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # Generators leave loose hair strands and pin-holes (a horse's mane and tail): drop islands under 0.5 % of
    # the vertices and close the holes, or bone heat finds no solution and the whole skin falls back.
    _drop_small_islands(bm, 0.005)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.validate()
    _decimate(obj, triangles or o.get("targetTriangles", 8500))
    # Smooth shading with no custom split normals, so the export shares one vertex per position.
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.name = obj.data.name = "body"
    return obj


def _drop_small_islands(bm, share: float) -> None:
    bm.verts.ensure_lookup_table()
    seen: set[int] = set()
    small = []
    for v in bm.verts:
        if v.index in seen:
            continue
        island, stack = [v], [v]
        seen.add(v.index)
        while stack:
            x = stack.pop()
            for e in x.link_edges:
                y = e.other_vert(x)
                if y.index not in seen:
                    seen.add(y.index)
                    island.append(y)
                    stack.append(y)
        if len(island) < share * len(bm.verts):
            small.extend(island)
    if small:
        import bmesh
        bmesh.ops.delete(bm, geom=small, context="VERTS")


def bone_heat(obj, arm, h: float, spec_id: str) -> None:
    """Bone heat (Blender's automatic weights) on the welded, watertight surface; any vertex it leaves without
    weights falls back to deterministic proximity weights."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    missing = [v.index for v in obj.data.vertices if not v.groups]
    if missing:
        print(f"{spec_id}: {len(missing)} vertices without bone-heat weights, using proximity")
        _proximity_weights(obj, arm, h, only=set(missing))


def _finish_textured(obj, spec: dict) -> None:
    """Step 7 for a source with a baked picture (organic_prep.py --texture; spec "texture": true, which also makes
    build.py export the UVs): one material "body" wearing that picture and nothing else, so one texture a figure."""
    image = next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image)
    image.name = spec["id"]
    mat = bpy.data.materials.new("body")
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = spec["materials"]["body"].get("roughness", 0.85)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0


def _press_back(obj, h: float, rule: dict) -> None:
    """A coat hangs clear of the back; a driver leans on it. From the hips to the shoulders nothing stands further back
    than `to` (metres behind the figure's middle); what is behind `from` is pressed in between the two, evenly.
    The arms hang further back in the rest pose: the upper arms have their own pair, `sleeves`, and from the elbow (`sleevesDownTo`) down they stay.
    Only who sits is pressed: how far each point went is kept on the mesh for _back_when_standing()."""
    kept = obj.data.attributes.new(PRESSED, "FLOAT_VECTOR", "POINT").data
    body, sleeves = Vector((rule["from"], rule["to"])), Vector(rule["sleeves"])
    lo, hi = (r * h for r in rule["heights"])
    fade = 0.04 * h
    arms = {g.index for g in obj.vertex_groups if g.name.endswith(("_L", "_R")) and not g.name.startswith(("thigh", "shin", "foot"))}
    upper = {g.index for g in obj.vertex_groups if g.name.startswith("upperarm")}
    for v in obj.data.vertices:
        p = _b2g(v.co)
        arm = sum(g.weight for g in v.groups if g.group in arms)
        start, end = body.lerp(sleeves, max(0.0, 2 * arm - 1))
        over = -p.z - start
        inside = min(1.0, max(0.0, min(p.y - (lo - fade), (hi + fade) - p.y) / fade))
        above_elbow = sum(g.weight for g in v.groups if g.group in upper) * min(1.0, max(0.0, (p.y - rule["sleevesDownTo"] * h) / fade))
        inside *= 1 - max(0.0, arm - above_elbow)
        if over <= 0 or inside <= 0:
            continue
        room = end - start
        pressed = start + room * (1 - math.exp(-over / room))
        to = rig.g2b(Vector((p.x, p.y, p.z + (-p.z - pressed) * inside)))
        kept[v.index].vector = to - v.co
        v.co = to


PRESSED = "pressed"


def _back_when_standing(obj) -> None:
    """Whoever stands has the back he was modelled with. The pressed one stays in the shape "seated", which the game takes for good for
    a figure in a car and never for one on foot (src/sim/seatedShape.ts); a figure without a second lower body gets that shape for its back alone."""
    mesh = obj.data
    if not mesh.shape_keys:
        obj.shape_key_add(name="Basis")
        obj.shape_key_add(name="seated")
    stands = mesh.shape_keys.key_blocks["Basis"].data
    for i, move in enumerate(mesh.attributes[PRESSED].data):
        if move.vector.length > 0:
            stands[i].co = stands[i].co - move.vector
            mesh.vertices[i].co = stands[i].co
    mesh.attributes.remove(mesh.attributes[PRESSED])


def finish(obj, spec: dict) -> None:
    """Step 7: point-domain colours and one vertex-colour material "body" (one draw call)."""
    if spec.get("texture"):
        return _finish_textured(obj, spec)
    _corner_to_point_colour(obj)
    obj.data.materials.clear()
    mat = bpy.data.materials.new("body")
    mat.use_nodes = True
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = spec["materials"]["body"].get("roughness", 0.85)
    obj.data.materials.append(mat)


def build(spec: dict):
    o = spec["organic"]
    if o["kind"] == "quadruped":
        from .organic_quadruped import build_quadruped
        return build_quadruped(spec)
    if o["kind"] == "bird":
        from .organic_bird import build_bird
        return build_bird(spec)
    h = o["height"]
    sy = h / 1.72
    # Street people come in two sizes (near and distance) from one source. organic.rigTriangles measures the
    # skeleton on the same mid-size mesh for both, then decimates to targetTriangles, so their bones are identical
    # and one animation state can drive either. Without it the skeleton is measured on the final mesh, as before.
    rig_tris = o.get("rigTriangles")
    marks = organic_arms.landmarks(spec) if o.get("driver") else None
    arms = o.get("driver") or o.get("piper") or {}
    sleeve_radius = arms.get("sleeveRadius", organic_arms.SLEEVE_RADIUS)
    sleeve_from = arms.get("sleeveFrom", organic_arms.SHOULDER)
    seated = o.get("seated")  # "coat" or "skirt": a second lower body, modelled for sitting; "trousers": his own legs, with half-way bones
    fists = organic_arms.landmarks(spec) if o.get("piper") else None
    obj = prepare(spec, o.get("withHat", h), rig_tris, marks or fists)  # a feather stands up over his height
    if o.get("face"):
        organic_face.shape(obj, h, o["face"])
    cloth = kilt.open_below(obj, h) if o.get("piper") else None

    # Skeleton: figure.py's bones, arms along the measured A-pose.
    J = _measure_shoulders(obj, joints(h), h)
    A = dict(J)
    for s in ("L", "R"):
        if marks:
            sh, el = organic_arms.place_joints(obj, Vector(J[f"shoulder_{s}"]), marks[s], sleeve_from=sleeve_from)
            el = organic_arms.lengthen(obj, sh, el, marks[s], h, o["driver"]["armLength"] * h, sleeve_radius, sleeve_from)
            if o["driver"].get("sleeveSlim"):
                organic_arms.slim(obj, sh, el, marks[s], h, o["driver"]["sleeveSlim"], sleeve_radius, sleeve_from)
            A[f"shoulder_{s}"], wr = tuple(sh), marks[s]["wrist"]
        else:
            wr, el = _measure_arm(obj, J, s, h)
            if fists:
                sh = Vector(J[f"shoulder_{s}"])
                el = sh.lerp(fists[s]["wrist"], 0.54) + Vector((0, 0, -0.012 * h))
                el = organic_arms.lengthen(obj, sh, el, fists[s], h, o["piper"]["armLength"] * h, sleeve_radius, sleeve_from)
                wr = fists[s]["wrist"]
        A[f"wrist_{s}"], A[f"elbow_{s}"] = tuple(wr), tuple(el)
    if rig_tris:
        fine = _vertex_colours(obj)
        _decimate(obj, o.get("targetTriangles", 8500))
        _reground(obj)
        if o.get("nearestColours"):
            _colours_from(obj, fine)
    bones = [
        ("root", None, J["root"], (0, 0, 0.15)),
        ("hips", "root", J["hips"], J["spine"]),
        ("spine", "hips", J["spine"], J["chest"]),
        ("chest", "spine", J["chest"], J["neck"]),
        ("neck", "chest", J["neck"], J["head"]),
        ("head", "neck", J["head"], J["headTop"]),
    ]
    for s in ("L", "R"):
        sh, el, wr = Vector(A[f"shoulder_{s}"]), Vector(A[f"elbow_{s}"]), Vector(A[f"wrist_{s}"])
        hand_dir = (wr - el).normalized()
        hand_tip = wr + hand_dir * 0.08 * sy
        bones += organic_arms.bones(s, sh, el, marks[s]) if marks else [
            (f"upperarm_{s}", "chest", tuple(sh), tuple(el)),
            (f"forearm_{s}", f"upperarm_{s}", tuple(el), tuple(wr)),
            (f"hand_{s}", f"forearm_{s}", tuple(wr), tuple(hand_tip)),
            (f"grip_{s}", f"hand_{s}", tuple(wr + hand_dir * 0.07 * sy), tuple(wr + hand_dir * 0.07 * sy + Vector((0, 0, 0.06)))),
        ]
        bones += [
            (f"thigh_{s}", "hips", J[f"hip_{s}"], J[f"knee_{s}"]),
            *([(f"seat_{s}", "hips", J[f"hip_{s}"], J[f"knee_{s}"])] if seated else []),
            *([(f"knee_{s}", f"thigh_{s}", J[f"knee_{s}"], J[f"ankle_{s}"])] if seated else []),
            (f"shin_{s}", f"thigh_{s}", J[f"knee_{s}"], J[f"ankle_{s}"]),
            (f"foot_{s}", f"shin_{s}", J[f"ankle_{s}"], J[f"toe_{s}"]),
        ]
    if cloth:
        bones += piper.bones(J, h, cloth)
    arm = rig.build_armature(spec["id"] + "-rig", bones)
    for bone in arm.data.bones:
        bone.use_deform = not (organic_arms.is_own_bone(bone.name) or piper.own_bone(bone.name))

    if arms.get("finerElbow"):
        for s in ("L", "R"):
            organic_arms.finer_elbow(obj, Vector(A[f"shoulder_{s}"]), Vector(A[f"elbow_{s}"]), arms["finerElbow"])
    bone_heat(obj, arm, h, spec["id"])
    _rigid_head_weights(obj, J, h)
    if cloth:
        kilt.weigh(obj, J, h, cloth)
        for bone in arm.data.bones:
            bone.use_deform = not bone.name.startswith("grip")
    elif o.get("skirt", True) and not marks:
        _skirt_weights(obj, arm, J, h)
    if o.get("easeArmpits") and not marks:
        _ease_armpits(obj, J, h, o["easeArmpits"])
    if marks:
        for s in ("L", "R"):
            organic_arms.weigh(obj, s, Vector(A[f"shoulder_{s}"]), Vector(A[f"elbow_{s}"]), marks[s], h, sleeve_radius, sleeve_from)
        organic_arms.straighten_trunk(obj, J, h)
        if o.get("easeArmpits"):
            _ease_armpits(obj, J, h, o["easeArmpits"])
        for bone in arm.data.bones:
            bone.use_deform = not bone.name.startswith("grip")


    # Arms down to the figure rest pose; that pose becomes the rest pose.
    pose, lowered = {}, {}
    for s in ("L", "R"):
        a_dir = (Vector(A[f"wrist_{s}"]) - Vector(A[f"shoulder_{s}"])).normalized()
        r_dir = (Vector(J[f"wrist_{s}"]) - Vector(J[f"shoulder_{s}"])).normalized()
        axis = a_dir.cross(r_dir)
        ang = a_dir.angle(r_dir)
        if axis.length > 1e-6:
            pose[f"upperarm_{s}"] = [(tuple(axis.normalized()), ang)]
        lowered[s] = Quaternion(axis.normalized(), ang) if axis.length > 1e-6 else Quaternion()
    rig.set_pose(arm, pose)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mod_name = next(m.name for m in obj.modifiers if m.type == "ARMATURE")
    bpy.ops.object.modifier_apply(modifier=mod_name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = obj.modifiers.new("Armature", "ARMATURE")
    m.object = arm

    if o.get("unfold"):
        organic_folds.lay_flat(obj)
    back = o.get("driver", {}).get("pressBack")
    if back:
        _press_back(obj, h, back)
    if seated:
        {"coat": organic_coat, "skirt": organic_skirt, "trousers": organic_trousers}[seated].dress(obj, J, h, **o.get("seatedFit", {}), **({"back": back["to"]} if back and seated == "coat" else {}))
    if back:
        _back_when_standing(obj)
    finish(obj, spec)
    if cloth:
        hands = {s: {k: lowered[s] @ fists[s][k] for k in "dn"} for s in ("L", "R")}
        piper.add_clips(arm, sy, piper.dress(obj, arm, J, h, o, hands, cloth), o["piper"])
        return [arm, obj]
    glass, pipe, holding = o.get("glassHand"), o.get("pipeHand"), {}
    if marks:
        d = o["driver"]
        hands = {s: organic_arms.turned(marks[s], Vector(A[f"shoulder_{s}"]), lowered[s]) for s in ("L", "R")}
        grip = organic_arms.close_hands(arm, obj, hands, d["gripBarRadius"] / d["inCarScale"], math.radians(d["gripLean"]), d.get("tipShare", 0.0),
                                         d.get("tipFlesh"), d.get("gripShift", 0.0))
        # Read by src/sim/driverRig.ts: this head has its true size, and its eyes are part of the picture.
        head = Vector(J["head"])
        arm["headScale"] = 1.0
        for note in ("sitsForward", "sitsHigher", "elbowRoom", "elbowPole", "knees", "soles"):  # where a shorter driver sits, how near the door the elbow comes (metres), which way it points; knees and soles likewise
            if d.get(note):
                arm[note] = d[note]
        arm["eyesFromHead"] = [0.0, d["eyes"][0] * h - head.y, d["eyes"][1] * h - head.z]
        rig.add_clip(arm, "grip", [(0, grip, (0, 0, 0)), (1, grip, (0, 0, 0))], "root")

        if glass:
            glass = {**glass, "hangs": (hands["R"]["d"], hands["R"]["n"])}
            holding.update({name: turn for name, turn in grip.items() if name.endswith("_R")})
        if pipe:
            pipe = {**pipe, "hangs": (hands["L"]["d"], hands["L"]["n"])}
            holding.update({name: turn for name, turn in grip.items() if name.endswith("_L")})

    add_clips(arm, sy, stride=o.get("stride", 1.0), passenger=bool(o.get("passenger", False)),
              gestures=tuple(o.get("gestures", ())), lap=o.get("lapArms"), wait=o.get("waitHands"), hat=o.get("hatHand"), arms_out=o.get("armsOut", 0.0), stride_m=o.get("strideM"),
              glass=glass, holding=holding, pipe=pipe)
    if o.get("shadeByArea"):
        _shade_by_area(obj)
    return [arm, obj]


def _shade_by_area(obj) -> None:
    """One normal a vertex, each face counting by its size. A strap or a pocket lies a few millimetres over the cloth, and the small
    faces of its edge would otherwise tilt the shading of the large ones beside it: light wedges on a plain shirt. Off by default,
    because it changes how a figure looks that has been accepted."""
    mesh = obj.data
    normals = [Vector() for _ in mesh.vertices]
    for poly in mesh.polygons:
        for i in poly.vertices:
            normals[i] += poly.normal * poly.area
    mesh.normals_split_custom_set_from_vertices([n.normalized() if n.length > 1e-12 else v.normal for n, v in zip(normals, mesh.vertices)])
