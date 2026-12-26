"""The piper (C-182): puts kilt, plaid and pipes on a generated figure and writes his clips. Called by organic.py for a spec with organic.piper.

    idle   he stands and plays: breathes, presses the bag with his elbow, beats time with his right foot
    walk   he plays on the march, feet planted (human_walk.py), kilt and plaid swinging a little after him
    run    he runs for it with the pipes clutched to him, looking back; the plaid swings
    down   he lies on his back on the road, legs apart, the drones in the air

The arms are worked out from the chanter (figure.reach), so the hands are on it whatever the trunk does.
"""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

from . import bagpipes, human_walk, kilt, plaid, rig
from .added_cloth import Parts, Strip
from .figure import reach

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
D = rig.deg
ELBOW = {"L": Vector((1.0, -0.28, -0.30)), "R": Vector((-0.75, -1.0, -0.25))}  # which way each elbow points while he plays


def own_bone(name: str) -> bool:
    return name.startswith(("kilt", "plaid", "pipes", "drones", "blowpipe", "chanter"))


def bones(J, h: float, cloth: dict) -> list[tuple]:
    return kilt.bones(J, h, cloth) + bagpipes.bones() + plaid.bones(Vector(J["shoulder_L"]))


class Playing:
    """The arms of a man who holds the chanter with both hands."""

    def __init__(self, arm, hands: dict, hold: dict):
        self.arm, self.hands, self.hold = arm, hands, hold

    def arms(self, press: float = 0.0) -> dict:
        """`press`: the left elbow this much nearer his side (metres), on the bag."""
        pose = {}
        for side, x in (("L", 1), ("R", -1)):
            at, up = bagpipes.hold(side)
            fingers = Vector((-x, 0, 0.30))
            fingers = (fingers - up * fingers.dot(up)).normalized()
            palm = fingers.cross(up) * x  # as at rest: palm, fingers and thumb of a left hand and a right hand mirror each other
            wrist = at - fingers * self.hold["along"] - palm * self.hold["out"]
            elbow = ELBOW[side] + (Vector((-2.2 * press, -1.5 * press, 0)) if side == "L" else Vector())
            pose.update(reach(self.arm, side, wrist, elbow, fingers, palm, hangs=(self.hands[side]["d"], self.hands[side]["n"])))
        return pose


def _posed_mesh(obj, arm, pose: dict):
    """The figure's surface in a pose: vertices (game axes) and faces."""
    rig.set_pose(arm, pose)
    bpy.context.view_layer.update()
    seen = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = seen.to_mesh()
    out = [rig.b2g(obj.matrix_world @ v.co) for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons]
    seen.to_mesh_clear()
    rig.set_pose(arm, {})
    bpy.context.view_layer.update()
    return out


def dress(obj, arm, J, h: float, o: dict, hands: dict, cloth: dict) -> Playing:
    """After the rest pose is made and before organic.finish: the plaid, the brooch and the pipes."""
    table = o["piper"]
    playing = Playing(arm, hands, table["hold"])
    body = _posed_mesh(obj, arm, playing.arms())
    tree = BVHTree.FromPolygons(*body)
    mouth = tree.ray_cast(Vector((0, table["mouth"] * h, 0.6)), Vector((0, 0, -1)))[0]
    strip = Strip(obj.data.materials[0].node_tree.nodes[next(n.name for n in obj.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")].image.size[0],
                  table["tartan"], table["patches"])
    strip.join(obj)
    kilt.line(obj, strip, h, cloth)
    parts = Parts()
    bagpipes.dress(parts, strip, mouth)
    pin, face = tree.ray_cast(Vector((table["brooch"][0], table["brooch"][1] * h, 0.6)), Vector((0, 0, -1)))[:2]
    hung, _ = plaid.hang([body], pin + face * 0.012)  # the back end of the bag is under his arm, clear of the cloth
    plaid.dress(parts, strip, hung)
    names = {g.index: g.name for g in obj.vertex_groups}
    plaid.sash(parts, strip, *body, [{names[g.group]: g.weight for g in v.groups} for v in obj.data.vertices], pin)
    plaid.pin_on(parts, strip, pin + face * 0.034, face)
    kilt.horsehair(obj, parts, strip, BVHTree.FromPolygons(*_posed_mesh(obj, arm, {})), table["horsehair"])
    print(f"piper: {parts.add_to(obj)} triangles of plaid, brooch and pipes added")
    return playing


def _swung(pose: dict, side: str) -> float:
    """How far forward (radians) a pose swings a thigh."""
    return -sum(angle for axis, angle in pose.get(f"thigh_{side}", []) if tuple(axis) == X)


def add_clips(arm, sy: float, playing: Playing, table: dict) -> None:
    march = human_walk.Walk(arm, sy, table["marchStrideM"], 0.0)
    head = lambda turn, nod=0.0: {"head": [(Y, turn), (X, nod)]}

    def follow_mouth(pose: dict) -> dict:
        """The blowpipe stays at the lips while the head turns."""
        pipe, neck = arm.data.bones["blowpipe"], arm.data.bones["head"]
        start, pivot = rig.b2g(pipe.head_local), rig.b2g(neck.head_local)
        q = Quaternion()
        for name in ("neck", "head"):
            for axis, angle in pose.get(name, []):
                q = Quaternion(axis, angle) @ q
        lips = Vector((0.0, table["mouth"] * 1.72 * sy, 0.10))
        turned = (lips - start).rotation_difference(pivot + q @ (lips - pivot) - start)
        axis, angle = turned.to_axis_angle()
        pose["blowpipe"] = [(tuple(axis), angle)]
        return pose

    def idle(ph):
        a, beat = math.sin(2 * math.pi * ph), max(0.0, math.sin(8 * math.pi * ph))
        pose = {**playing.arms(press=0.012 * (0.5 - 0.5 * math.cos(4 * math.pi * ph))), "chest": [(X, D(-1.2) * a)], "neck": [(X, D(0.8) * a)], "hips": [(Z, D(0.8) * a)],
                "thigh_L": [(Z, D(-0.8) * a)], "thigh_R": [(Z, D(-0.8) * a)], "foot_R": [(X, D(-11) * beat)], "plaid2": [(X, D(0.8) * a)],
                **head(D(4) * math.sin(2 * math.pi * ph + 1.0)), **kilt.pose({"L": 0, "R": 0}, (D(0.8) * a, 0))}
        return follow_mouth(pose), (0, 0, 0)

    def on_the_march(ph):
        pose, offset = march(ph)
        a, late = math.cos(2 * math.pi * ph), math.cos(2 * math.pi * (ph - 0.14))
        pose.update(playing.arms(press=0.010 * (0.5 + 0.5 * a)))
        pose.update({"chest": [(Y, D(3) * a), (X, D(-1))], "spine": [(Y, D(-3) * a)], **head(D(-1.5) * a + D(3) * math.sin(2 * math.pi * ph))})
        pose.update(kilt.pose({s: _swung(pose, s) for s in "LR"}, (D(4.4) * late, D(2.5) * math.cos(4 * math.pi * (ph - 0.1)))))
        pose.update({"plaid1": [(Z, D(0.8) * late)], "plaid2": [(Z, D(1.6) * late), (X, D(3) + D(1.5) * math.cos(4 * math.pi * (ph - 0.2)))],
                     "plaid3": [(Z, D(2.2) * math.cos(2 * math.pi * (ph - 0.22))), (X, D(3) + D(2) * math.cos(4 * math.pi * (ph - 0.28)))]})
        return follow_mouth(pose), offset

    def run(ph):
        """Two strides with both feet off the ground between them; phase 0: the left thigh is furthest forward."""
        pose = {}
        for side, off in (("L", 0.0), ("R", 0.5)):
            p = 2 * math.pi * (ph + off)
            thigh = 15 + 33 * math.cos(p)
            bend = 22 + 74 * max(0.0, math.sin(p + math.pi * 1.06)) ** 1.2
            pose[f"thigh_{side}"] = [(X, D(-thigh))]
            pose[f"shin_{side}"] = [(X, D(bend))]
            pose[f"foot_{side}"] = [(X, D(24) * max(0.0, -math.cos(p)) - D(8))]
        a, late, hop = math.cos(2 * math.pi * ph), math.cos(2 * math.pi * (ph - 0.12)), math.cos(4 * math.pi * (ph - 0.12))
        pose.update(playing.arms(press=0.01))
        pose.update({"spine": [(X, D(7)), (Y, D(-4) * a)], "chest": [(X, D(4)), (Y, D(6) * a)], "neck": [(X, D(-6)), (Y, D(20))],
                     "head": [(Y, D(30) + D(5) * math.sin(4 * math.pi * ph)), (X, D(-6))], "blowpipe": [(X, D(26)), (Z, D(-16))],
                     "drones": [(Z, D(7) * late), (X, D(-6) + D(6) * hop)], "chanter": [], **kilt.pose({s: _swung(pose, s) for s in "LR"}, (D(6) * late, D(5) * hop), D(5)),
                     "plaid1": [(X, D(-3) + D(1.5) * hop)], "plaid2": [(X, D(3) + D(4) * hop), (Z, D(2) * late)],
                     "plaid3": [(X, D(6) + D(7) * math.cos(4 * math.pi * (ph - 0.25)))]})
        lift = 0.030 * math.cos(4 * math.pi * (ph - 0.02))
        return pose, (0, (table["runDropM"] + lift) * sy, 0)

    def down(ph):
        a = math.sin(2 * math.pi * ph)
        pose = {**playing.arms(), "root": [(X, D(-86))], "neck": [(X, D(8))], "head": [(Y, D(16) * a), (X, D(10))],
                "thigh_L": [(X, D(-9)), (Z, D(11))], "thigh_R": [(X, D(-6)), (Z, D(-13))], "shin_L": [(X, D(12))], "shin_R": [(X, D(8))],
                "foot_L": [(X, D(20)), (Y, D(30))], "foot_R": [(X, D(20)), (Y, D(-34))],
                "drones": [(X, D(58)), (Z, D(-14) + D(2) * a)], "blowpipe": [(X, D(34)), (Z, D(-20))]}
        pose.update(kilt.pose({"L": D(9), "R": D(6)}, lift=D(9)))
        pose.update({"kilt2": [(X, D(-9))], "kilt3": [(X, D(-9))], "plaid1": [(X, D(-4))], "plaid2": [(X, D(-6))], "plaid3": [(X, D(-5))]})  # flat on the ground
        return pose, (0, table["lieM"] * sy, table["lieBackM"] * sy)

    n = human_walk.FRAMES
    rig.add_clip(arm, "idle", rig.cycle(24, 96, idle), "root")
    rig.add_clip(arm, "walk", rig.cycle(n, n, on_the_march), "root")
    rig.add_clip(arm, "run", rig.cycle(20, 20, run), "root")
    rig.add_clip(arm, "down", rig.cycle(8, 48, down), "root")
    arm["gait"] = {"walk": {"strideM": table["marchStrideM"], "duty": human_walk.DUTY}, "run": {"strideM": table["runStrideM"], "duty": 0.36}}
