"""Armatures, skinning and animation clips for figures and animals.

Bones are given in GAME coordinates (metres, +Y up, +Z forward) like everything else and converted once to
Blender's frame. A skinned asset is exported as one armature plus one or more meshes that share it, so the
game can show or hide parts (the driver's body is hidden in the cockpit view, his arms stay).

Pose helpers rotate a bone about an axis given in game coordinates *in the bone's rest orientation*, applied in
the parent's posed frame: the same convention as the hand-built Three.js rigs (pivot.rotation.x = a), so clip
numbers read the same as the old code.
"""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Quaternion, Vector


def g2b(p) -> Vector:
    """game (x, y_up, z_fwd) -> Blender (x, -z, y)"""
    return Vector((p[0], -p[2], p[1]))


def b2g(v) -> Vector:
    """Blender (x, y, z) -> game (x, y_up, z_fwd)"""
    return Vector((v.x, v.z, -v.y))


def build_armature(name: str, bones: list[tuple[str, str | None, tuple, tuple]]) -> bpy.types.Object:
    """bones: (name, parent, head, tail) in game coordinates, parents first."""
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for bname, parent, head, tail in bones:
        eb = data.edit_bones.new(bname)
        eb.head = g2b(head)
        eb.tail = g2b(tail)
        eb.roll = 0.0
        if parent:
            eb.parent = data.edit_bones[parent]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return obj


def skin(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object) -> None:
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj


def local_axis(arm_obj, bone: str, game_axis) -> Vector:
    rest = arm_obj.data.bones[bone].matrix_local.to_3x3()
    return (rest.inverted() @ g2b(game_axis)).normalized()


def set_pose(arm_obj, pose: dict, root_offset=(0.0, 0.0, 0.0), root_bone: str | None = None) -> None:
    """pose: bone -> list of (game_axis, angle_radians), composed in order. Unlisted bones go to rest.
    A bone may also be shifted, ("move", game offset), or drawn in, ("scale", factors along the game's axes; the bone must lie along one)."""
    for pb in arm_obj.pose.bones:
        q, shift, size = Quaternion(), Vector((0, 0, 0)), Vector((1, 1, 1))
        for axis, angle in pose.get(pb.name, []):
            if axis in ("move", "scale"):
                back = arm_obj.data.bones[pb.name].matrix_local.to_3x3().inverted()
                if axis == "move":
                    shift = back @ g2b(angle)
                else:
                    size = Vector((1, 1, 1)) + back @ Matrix.Diagonal([f - 1 for f in (angle[0], angle[2], angle[1])]) @ back.inverted() @ Vector((1, 1, 1))
                continue
            q = Quaternion(local_axis(arm_obj, pb.name, axis), angle) @ q
        pb.rotation_quaternion = q
        pb.location = shift
        pb.scale = size
    # A half-way bone at an elbow (organic_arms.py) or a hip or knee (organic_coat.py) lies along the limb and does half of what it does.
    for pb in arm_obj.pose.bones:
        for half, limb in (("elbow_", "forearm_"), ("seat_", "thigh_"), ("knee_", "shin_")):
            if pb.name.startswith(half):
                turned = arm_obj.pose.bones[pb.name.replace(half, limb)].rotation_quaternion
                pb.rotation_quaternion = Quaternion().slerp(turned, 0.5)
    if root_bone:
        # Translate the root bone by a game-space offset (bone-local frame of the rest bone).
        rest = arm_obj.data.bones[root_bone].matrix_local.to_3x3()
        arm_obj.pose.bones[root_bone].location = rest.inverted() @ g2b(root_offset)


def add_clip(arm_obj, name: str, frames: list[tuple[int, dict, tuple]], root_bone: str) -> bpy.types.Action:
    """frames: (frame, pose, root_offset). Each clip is its own action, pushed to an NLA track so the
    exporter writes one glTF animation per action."""
    ad = arm_obj.animation_data or arm_obj.animation_data_create()
    action = bpy.data.actions.new(name)
    ad.action = action
    also = {(name, path) for _, pose, _ in frames for name, turns in pose.items() for kind, path in (("move", "location"), ("scale", "scale")) if any(t[0] == kind for t in turns)}
    for frame, pose, offset in frames:
        set_pose(arm_obj, pose, offset, root_bone)
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert("rotation_quaternion", frame=frame)
        arm_obj.pose.bones[root_bone].keyframe_insert("location", frame=frame)
        for bone, path in sorted(also):
            arm_obj.pose.bones[bone].keyframe_insert(path, frame=frame)
    track = ad.nla_tracks.new()
    track.name = name
    track.strips.new(name, frames[0][0], action)
    ad.action = None
    set_pose(arm_obj, {}, (0, 0, 0), root_bone)
    return action


def cycle(n_keys: int, length: int, fn) -> list[tuple[int, dict, tuple]]:
    """A looping clip sampled at n_keys points over `length` frames; fn(phase 0..1) -> (pose, root_offset).
    The last key repeats the first so the loop is seamless."""
    out = []
    for i in range(n_keys + 1):
        ph = (i % n_keys) / n_keys
        pose, offset = fn(ph)
        out.append((round(i * length / n_keys), pose, offset))
    return out


def blend_along(a, b, bone_a: str, bone_b: str, centre: float, half: float):
    """Weight function for a limb crossing a joint: projects the vertex onto segment a->b (game coords);
    weight goes from bone_a to bone_b across [centre - half, centre + half] (fractions of the segment)."""
    a, b = Vector(a), Vector(b)
    ab = b - a
    L2 = ab.length_squared

    def fn(co):
        t = (Vector(co) - a).dot(ab) / L2
        w = min(1.0, max(0.0, (t - (centre - half)) / (2 * half)))
        w = w * w * (3 - 2 * w)
        return {bone_a: 1 - w, bone_b: w}

    return fn


def blend_y(bands: list[tuple[float, str]], half: float):
    """Weight by height (game y): bands = [(y_from, bone), ...] ascending; smooth over +-half at boundaries."""

    def fn(co):
        y = co[1]
        out = {}
        for i, (y0, bone) in enumerate(bands):
            lo = y0
            hi = bands[i + 1][0] if i + 1 < len(bands) else 1e9
            w_lo = 1.0 if i == 0 else min(1.0, max(0.0, (y - (lo - half)) / (2 * half)))
            w_hi = 1.0 if i + 1 == len(bands) else min(1.0, max(0.0, ((hi + half) - y) / (2 * half)))
            w = min(w_lo, w_hi)
            if w > 0:
                out[bone] = out.get(bone, 0) + w
        return out or {bands[0][1]: 1.0}

    return fn


def deg(a: float) -> float:
    return math.radians(a)
