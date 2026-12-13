"""Timber tray wheelbarrow (spec: tools/assets/specs/wheelbarrow-1914.json).

Everything is derived from the spec's dimensions: the shaft line runs from the axle brackets (front) over the
legs to the grips, the tray sits on the shafts and follows their slope, and the wheel, legs and stays are
placed from the same numbers, so changing one dimension keeps the parts joined.
"""

from __future__ import annotations

import math

from mathutils import Matrix, Vector

from .common import Assembly


def build(spec: dict) -> Assembly:
    d = spec["dimensions"]
    asm = Assembly(spec["id"], spec["materials"])

    r = d["wheelRadius"]
    axle_z = d["axleZ"]
    leg_z = d["legZ"]
    grip_z = d["gripZ"]
    sw, sh = d["shaftSection"]
    half_spacing = d["shaftSpacing"] / 2

    # ---- shaft line --------------------------------------------------------------------------------
    # Centre height of the shaft section at the axle (shaft sits on an iron bracket above the axle) and at the
    # leg (shaft underside on top of the leg). Linear in between and beyond.
    bracket_drop = 0.03
    y_front = r + bracket_drop + sh / 2
    y_leg = d["legHeight"] + sh / 2
    slope = (y_leg - y_front) / (axle_z - leg_z)  # rise per metre going backwards (-Z)

    def shaft_y(z: float) -> float:
        return y_front + (axle_z - z) * slope

    nose_z = axle_z + 0.08
    # Shafts converge toward the wheel: inner face clears the hub at the nose, full spacing at the grips.
    hub_half = 0.06

    def shaft_x(z: float) -> float:
        x_nose = hub_half + 0.03 + sw / 2
        t = (nose_z - z) / (nose_z - grip_z)
        return x_nose + (half_spacing + 0.04 - x_nose) * t

    grip_start = grip_z + 0.2
    for s in (-1, 1):
        asm.beam((s * shaft_x(nose_z), shaft_y(nose_z), nose_z),
                 (s * shaft_x(grip_start), shaft_y(grip_start), grip_start),
                 (sw, sh), (sw * 0.85, sh * 0.8), material="timber", bevel=0.006)
        # Turned grip continuing the shaft line.
        g0 = Vector((s * shaft_x(grip_start), shaft_y(grip_start), grip_start))
        g1 = Vector((s * shaft_x(grip_z), shaft_y(grip_z), grip_z))
        asm.cylinder((g0 + g1) / 2, g1 - g0, 0.019, (g1 - g0).length, 8, "timber", radius1=0.016)

    # ---- wheel --------------------------------------------------------------------------------------
    wc = (0.0, r, axle_z)
    tw = d["tyreWidth"]
    asm.ring(wc, (1, 0, 0), r - 0.008, tw, 0.016, 28, "iron")             # iron tyre
    asm.ring(wc, (1, 0, 0), r - 0.034, tw * 0.8, 0.036, 20, "timber")     # felloe
    asm.cylinder(wc, (1, 0, 0), 0.05, hub_half * 2, 12, "timber")         # hub
    asm.cylinder(wc, (1, 0, 0), 0.056, 0.016, 12, "iron")                 # hub band
    n_spokes = d["spokes"]
    for i in range(n_spokes):
        a = 2 * math.pi * (i + 0.5) / n_spokes
        dirv = Vector((0, math.sin(a), math.cos(a)))
        p0 = Vector(wc) + dirv * 0.045
        p1 = Vector(wc) + dirv * (r - 0.05)
        asm.beam(p0, p1, (0.022, 0.02), (0.016, 0.014), material="timber", up=(1, 0, 0))
    # Axle through both brackets.
    axle_len = 2 * shaft_x(axle_z) + sw
    asm.cylinder(wc, (1, 0, 0), 0.012, axle_len, 8, "iron")
    for s in (-1, 1):
        bx = s * shaft_x(axle_z)
        top = shaft_y(axle_z) - sh / 2
        asm.beam((bx, r - 0.02, axle_z), (bx, top + 0.005, axle_z), (sw * 0.7, 0.05), material="iron",
                 up=(0, 0, 1))

    # ---- legs and stays ------------------------------------------------------------------------------
    for s in (-1, 1):
        lx = s * (shaft_x(leg_z) + sw / 2 + 0.024)
        top = Vector((lx, shaft_y(leg_z) + sh / 2, leg_z))
        foot = Vector((lx + s * 0.035, 0.0, leg_z - 0.02))
        asm.beam(top, foot, (0.045, 0.045), (0.04, 0.04), material="timber", up=(0, 0, 1), bevel=0.004)
        # Iron stay from low on the leg forward to the shaft side.
        mid = top.lerp(foot, 0.6)
        fz = leg_z + 0.32
        asm.beam((mid.x, mid.y, mid.z), (lx, shaft_y(fz), fz), (0.012, 0.006), material="iron",
                 up=(1, 0, 0))
    # Iron stretcher rod between the legs.
    ly = 0.14
    lx_at = shaft_x(leg_z) + sw / 2 + 0.024 + 0.035 * (1 - ly / (shaft_y(leg_z) + sh / 2))
    asm.cylinder((0, ly, leg_z - 0.02 * (1 - ly / (shaft_y(leg_z) + sh / 2))), (1, 0, 0), 0.008,
                 2 * lx_at, 6, "iron")

    # ---- tray ---------------------------------------------------------------------------------------
    t = d["tray"]
    th = t["boardThickness"]
    bw, bl, tpw, tpl, depth = t["bottomWidth"], t["bottomLength"], t["topWidth"], t["topLength"], t["depth"]
    extra = tpl - bl
    front_over = extra * t["frontRakeShare"]
    back_over = extra - front_over
    cz = t["centreZ"]
    # Tray frame: origin on the shafts' top line at cz, pitched with the shafts (front down).
    # The floor rests on two cross bearers (height `lift`) that sit on the shafts.
    lift = 0.024
    pitch = math.atan(slope)
    frame = Matrix.Translation((0, shaft_y(cz) + sh / 2, cz)) @ Matrix.Rotation(pitch, 4, "X") \
        @ Matrix.Translation((0, lift, 0))

    def P(x, y, z):
        return frame @ Vector((x, y, z))

    # Corners: bottom (y = th) and top (y = depth).
    bf, bb = bl / 2, -bl / 2
    tf, tb = bl / 2 + front_over, -bl / 2 - back_over

    def lerp(a, b, f):
        return a + (b - a) * f

    # Floor: three boards running front to back.
    n_floor = 3
    gap = 0.004
    for i in range(n_floor):
        x0 = -bw / 2 + bw * i / n_floor + gap / 2
        x1 = -bw / 2 + bw * (i + 1) / n_floor - gap / 2
        asm.slab([P(x0, 0, bb), P(x1, 0, bb), P(x1, 0, bf), P(x0, 0, bf)], th, "paint", bevel=0.002)

    # Sides: planks between the bottom edge and the top edge of each raked panel.
    nps = t["boardsPerSide"]

    def side_point(side, f, end):
        # side = -1 or 1 (x); f in [0,1] bottom->top; end = 'b' (back) or 'f' (front)
        x = side * lerp(bw / 2, tpw / 2, f)
        y = lerp(th, depth, f)
        z = lerp(bb, tb, f) if end == "b" else lerp(bf, tf, f)
        return P(x, y, z)

    for side in (-1, 1):
        for i in range(nps):
            f0 = i / nps + 0.006
            f1 = (i + 1) / nps - 0.006
            quad = [side_point(side, f0, "b"), side_point(side, f0, "f"), side_point(side, f1, "f"),
                    side_point(side, f1, "b")]
            if side < 0:
                quad = list(reversed(quad))
            asm.slab(quad, th, "paint", bevel=0.002)

    # Front (raked over the wheel) and back boards: one plank each across the full width.
    for end, sgn in (("f", 1), ("b", -1)):
        for i in range(2):
            f0 = i / 2 + 0.006
            f1 = (i + 1) / 2 - 0.006
            quad = [side_point(-1, f0, end), side_point(1, f0, end), side_point(1, f1, end),
                    side_point(-1, f1, end)]
            if sgn < 0:
                quad = list(reversed(quad))
            asm.slab(quad, th, "paint", bevel=0.002)

    # Iron corner straps up the four raked corners, and the two cross bearers under the floor.
    for side in (-1, 1):
        for end in ("f", "b"):
            a = side_point(side, 0.02, end)
            b = side_point(side, 0.98, end)
            out = Vector((side * 0.006, 0, 0.006 if end == "f" else -0.006))
            asm.beam(a + out, b + out, (0.03, 0.005), material="iron", up=(side, 0, 0))
    for zc in (bb + 0.06, bf - 0.06):
        a = P(-bw / 2 + 0.01, -lift / 2, zc)
        b = P(bw / 2 - 0.01, -lift / 2, zc)
        asm.beam(a, b, (0.04, lift), material="timber", up=(0, 1, 0))

    return asm
