"""Shared parts for railway vehicles (loco_tank.py, wagon_four_wheel.py).

Rolling stock is exported as several named nodes so the game can turn the wheels: each wheelset is its own
node (axle_0, axle_1, ...) whose origin is the axle centre, so a rotation about its local X axis rolls it.
Everything else that does not move is one body node. Game axes as everywhere in tools/assets: metres, +Y up,
+Z forward, origin on the rail top at the vehicle's centre.
"""

from __future__ import annotations

import math

from mathutils import Vector

from .common import Assembly


def placed(asm: Assembly, game_pos) -> object:
    """Turn an Assembly built around the origin into a Blender object whose origin sits at game_pos."""
    obj = asm.to_object()
    gx, gy, gz = game_pos
    obj.location = Vector((gx, -gz, gy))
    return obj


def wheel(asm: Assembly, x: float, radius: float, tread: float, spokes: int, material: str,
          crank: tuple | None = None, counterweight: bool = False, segments: int = 32):
    """One spoked wheel centred on the axle (origin) at lateral position x. Its outer face looks away from the
    track centre. crank = (radius, angle, boss_length, material): a crank-pin boss at that angle (angle 0 = up,
    measured towards +Z, the way a positive rotation about +X turns the wheel when rolling forward)."""
    side = 1 if x >= 0 else -1
    axis = (1, 0, 0)
    flange_w = 0.03
    # Tyre (tread) and flange on the inner side.
    asm.ring((x, 0, 0), axis, radius - 0.03, tread, 0.06, segments, material)
    asm.ring((x - side * (tread / 2 - flange_w / 2), 0, 0), axis, radius, flange_w, 0.05, segments, material)
    # Rim inside the tyre, hub, spokes.
    asm.ring((x, 0, 0), axis, radius - 0.085, tread * 0.7, 0.05, max(12, segments - 4), material)
    hub_r = max(0.08, radius * 0.22)
    asm.cylinder((x, 0, 0), axis, hub_r, tread * 1.1, 14, material)
    for i in range(spokes):
        a = 2 * math.pi * (i + 0.5) / spokes
        d = Vector((0, math.cos(a), math.sin(a)))
        p0 = Vector((x, 0, 0)) + d * hub_r * 0.9
        p1 = Vector((x, 0, 0)) + d * (radius - 0.1)
        asm.beam(p0, p1, (0.045, 0.06), (0.035, 0.045), material=material, up=(1, 0, 0))
    if counterweight and crank:
        # Crescent counterweight opposite the crank pin, between the spokes.
        a = crank[1] + math.pi
        for k in (-1, 0, 1):
            ak = a + k * 0.32
            d = Vector((0, math.cos(ak), math.sin(ak)))
            asm.box(Vector((x, 0, 0)) + d * (radius - 0.16), (tread * 0.6, 0.1, 0.16), material,
                    rotation=_rot_x(ak))
    if crank:
        cr, ca, boss, mat = crank
        c = Vector((x + side * (tread / 2 + boss / 2), cr * math.cos(ca), cr * math.sin(ca)))
        asm.cylinder(c, axis, 0.06, boss, 10, mat)
        # Crank boss web joining the pin to the hub.
        asm.beam(Vector((x + side * tread / 2, 0, 0)), Vector((x + side * tread / 2, c.y, c.z)), (0.06, 0.09),
                 material=mat, up=(1, 0, 0))


def _rot_x(a):
    from mathutils import Matrix
    return Matrix.Rotation(a, 3, "X")


def wheelset(name: str, materials: dict, half_gauge: float, radius: float, tread: float, spokes: int,
             material: str, axle_material: str, crank: dict | None = None, counterweight: bool = False,
             seed: int = 1914, segments: int = 32) -> Assembly:
    """Two wheels on an axle, around the origin. crank = {"radius", "boss", "material", "phaseL", "phaseR"}."""
    asm = Assembly(name, materials, seed=seed)
    tread_x = half_gauge + 0.03  # tread centre a little outside the rail centre
    for s in (-1, 1):
        c = None
        if crank:
            phase = crank["phaseL"] if s < 0 else crank["phaseR"]
            c = (crank["radius"], phase, crank["boss"], crank["material"])
        wheel(asm, s * tread_x, radius, tread, spokes, material, crank=c, counterweight=counterweight,
              segments=segments)
    asm.cylinder((0, 0, 0), (1, 0, 0), 0.07, 2 * tread_x, 10, axle_material)
    return asm


FLANGE_DEPTH = 0.025  # flange below the rail top; the GLB origin is the flange bottom so nothing is below y = 0


def lift_to_flange(objs) -> None:
    """Builders work with y = 0 on the rail top; shift every node up so the flanges touch y = 0."""
    for o in objs:
        o.location.z += FLANGE_DEPTH  # Blender z = game y


def central_buffer(asm: Assembly, z_face: float, y: float, sign: int, material: str):
    """NZR-style central buffer and coupler on a headstock: a stem and a square-ish head (z_face = outer face)."""
    head_z = z_face - sign * 0.04
    asm.box((0, y, head_z), (0.3, 0.24, 0.08), material, bevel=0.012)
    asm.box((0, y, z_face - sign * 0.16), (0.16, 0.14, 0.18), material)
    # Coupler jaw slot (a darker hook block in the head).
    asm.box((0, y - 0.02, z_face - sign * 0.005), (0.1, 0.08, 0.03), material)
