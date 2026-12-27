"""Saddle-tank shunting engine, 0-6-0 with outside cylinders (spec: tools/assets/specs/loco-nzr-f-1914.json).

Nodes (the game animates all but the body; src/sim/railStock.ts):
  body            frames, running plate, boiler, saddle tank, smokebox, chimney, dome, cab, bunkers, cylinders, slide bars,
                  buffer beams
  axle_0..2       wheelsets, origin at the axle centre, front (axle_0) to rear; crank pins at phaseL / phaseR
  rod_L, rod_R    coupling rods, origin at the middle axle centre, modelled with the pins at their rest phase
  conrod_L/_R     connecting rods, origin at the middle crank pin at rest, pointing forward (+Z) to the crosshead
  crosshead_L/_R  crosshead and piston rod, origin at the crosshead at rest

Every height and length comes from the spec, where it is measured on photographs (HISTORY.md H-155, H-156). The cylinders lie
at a slope: their line runs through the middle axle, `pistonTilt` metres up for each metre ahead.
"""

from __future__ import annotations

import math

from mathutils import Matrix, Vector

from .common import Assembly
from .rail_parts import central_buffer, lift_to_flange, placed, wheelset

PHASE_L = 0.0
PHASE_R = math.pi / 2  # right side leads by a quarter turn, as on a two-cylinder engine
X, Y = (1, 0, 0), (0, 1, 0)


def tank_outline(t: dict) -> list:
    """Cross-section of the saddle tank: a flat top, sides that flare out and turn in under the widest place."""
    th, hw, ty, wy, by = t["topHalfWidth"], t["halfWidth"], t["topY"], t["wideY"], t["bottomY"]
    right = [(hw - 0.13, by), (hw - 0.05, by + 0.03), (hw - 0.01, by + 0.09)]
    n = 6
    for i in range(n + 1):  # almost straight from the widest place to the sharp edge of the top
        u = i / n
        right.append((hw - (hw - th) * u ** 1.3, wy + (ty - wy) * u))
    return right + [(-x, y) for x, y in reversed(right)]


def arch(hw: float, eave: float, crown: float, steps: int) -> list:
    """Points of a roof's curve from the right eave to the left one: the arc of a circle."""
    h = crown - eave
    r = (hw * hw + h * h) / (2 * h)
    a = math.asin(hw / r)
    return [(r * math.sin(a - 2 * a * i / steps), crown - r + r * math.cos(a - 2 * a * i / steps)) for i in range(steps + 1)]


def build(spec: dict):
    d = spec["dimensions"]
    mats = spec["materials"]
    body = Assembly("body", mats, seed=1914)
    hg = d["gauge"] / 2
    R = d["wheelRadius"]
    rp = d["runningPlateY"]
    hw = d["runningPlateWidth"] / 2
    zb = d["bufferBeamZ"]
    axle_z = d["axleZ"]
    c = d["cab"]

    def slab(x0, x1, y0, y1, z0, z1, material="paint", **kw):
        body.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), y1 - y0, z1 - z0), material, **kw)

    # ---- frames and running plate ----------------------------------------------------------------------
    fh = d["frameHalfSpacing"]
    slab(-0.49, 0.49, rp - 0.03, rp, c["z0"], zb)
    for s in (-1, 1):
        slab(s * (fh - 0.017), s * (fh + 0.017), 0.3, rp - 0.02, -zb + 0.05, zb - 0.05)
        for z in axle_z:
            body.box((s * (fh + 0.03), R, z), (0.05, 0.3, 0.32), "iron")  # axlebox
            # The wheel tops stand through the plate under low splashers.
            slab(s * 0.48, s * 0.67, rp - 0.03, rp + 0.045, z - 0.24, z + 0.24)
        # The plate beside the wheels, and between them.
        slab(s * 0.65, s * hw, rp - 0.03, rp, c["z0"], zb)
        for z0, z1 in ((c["z0"], axle_z[2] - 0.24), (axle_z[2] + 0.24, axle_z[1] - 0.24), (axle_z[1] + 0.24, axle_z[0] - 0.24),
                       (axle_z[0] + 0.24, zb)):
            slab(s * 0.48, s * 0.66, rp - 0.03, rp, z0, z1)
        slab(s * (hw - 0.02), s * (hw + 0.004), rp - 0.06, rp + 0.004, c["z0"], zb)  # angle iron along the edge
    for sgn in (-1, 1):
        body.box((0, d["bufferY"], sgn * (zb - 0.06)), (2 * hw, 0.3, 0.12), "paint", bevel=0.01)
        central_buffer(body, sgn * (d["lengthOverBuffers"] / 2), d["bufferY"], sgn, "iron")
        for s in (-1, 1):  # guard irons
            body.beam((s * (hg + 0.03), 0.6, sgn * (zb - 0.13)), (s * (hg + 0.03), 0.1, sgn * (zb - 0.24)), (0.03, 0.08),
                      material="iron", up=(0, 0, 1))

    # ---- boiler, smokebox, chimney --------------------------------------------------------------------------
    by, br, sb = d["boilerCentreY"], d["boilerRadius"], d["smokebox"]
    r = sb["radius"]
    zm = (sb["z0"] + sb["z1"]) / 2
    body.cylinder((0, by, (c["z1"] + sb["z0"]) / 2), (0, 0, 1), br, sb["z0"] - c["z1"], 24, "paint")
    body.cylinder((0, by, zm), (0, 0, 1), r, sb["z1"] - sb["z0"], 28, "paint")
    body.ring((0, by, sb["z1"] - 0.02), (0, 0, 1), r + 0.012, 0.04, 0.05, 28, "iron")
    body.lathe((0, by, sb["z1"]), (0, 0, 1), [(r - 0.08, 0.0), (r - 0.1, 0.04), (0.2, 0.09), (0.0, 0.1)], 24, "paint")  # door
    body.cylinder((0, by, sb["z1"] + 0.12), (0, 0, 1), 0.035, 0.08, 8, "steel")
    for yy in (by + 0.18, by - 0.18):
        body.box((0.12, yy, sb["z1"] + 0.05), (0.42, 0.04, 0.02), "iron")
    slab(-fh - 0.03, fh + 0.03, rp - 0.02, by - r * 0.6, sb["z0"] + 0.06, sb["z1"] - 0.06)  # saddle down to the frames
    for s in (-1, 1):  # handrail on the smokebox
        body.cylinder((s * (r + 0.04), by + 0.29, zm), (0, 0, 1), 0.012, 0.54, 6, "steel")
        for z in (zm - 0.22, zm + 0.22):
            body.beam((s * (r - 0.12), by + 0.29, z), (s * (r + 0.04), by + 0.29, z), (0.02, 0.02), material="steel")
    ch = d["chimney"]
    y0 = by + r - 0.05
    up = lambda y: y - y0  # noqa: E731
    body.lathe((0, y0, ch["z"]), Y, [
        (ch["baseRadius"], 0.0), (ch["baseRadius"] * 0.93, 0.05), (ch["stemRadius"] * 1.25, 0.1), (ch["stemRadius"] * 1.04, 0.2),
        (ch["stemRadius"], 0.32), (ch["stemTopRadius"], up(ch["lipY"] - 0.13)), (ch["stemTopRadius"] + 0.012, up(ch["lipY"] - 0.11)),
        (ch["stemTopRadius"] + 0.012, up(ch["lipY"] - 0.05)), (ch["lipRadius"], up(ch["lipY"] - 0.012)), (ch["lipRadius"], up(ch["lipY"] + 0.012)),
        (ch["mouthRadius"], up(ch["lipY"] + 0.035)), (ch["mouthRadius"], up(ch["topY"])), (ch["mouthRadius"] * 0.8, up(ch["topY"])),
        (ch["mouthRadius"] * 0.78, up(ch["topY"] - 0.3)), (0.0, up(ch["topY"] - 0.3))], 20, "paint")
    # The oil headlamp on its shelf before the chimney.
    h = d["headlamp"]
    lw, lz = h["halfWidth"], (h["z0"] + h["z1"]) / 2
    slab(-lw - 0.03, lw + 0.03, h["footY"] - 0.05, h["footY"], h["z0"] - 0.01, h["z1"] + 0.03, "iron")
    for s in (-1, 1):
        body.beam((s * 0.14, by + r - 0.12, sb["z1"] - 0.02), (s * 0.14, h["footY"] - 0.05, h["z1"]), (0.03, 0.04), material="iron", up=(0, 0, 1))
    slab(-lw, lw, h["footY"], h["topY"] - 0.04, h["z0"], h["z1"], bevel=0.012)
    body.prism([(-lw, h["topY"] - 0.04), (lw, h["topY"] - 0.04), (0.1, h["topY"] + 0.02), (-0.1, h["topY"] + 0.02)],
               (0, 0, h["z0"] + 0.02), X, Y, h["z1"] - h["z0"] - 0.04, "paint")
    f = h["funnelTopY"] - h["topY"]
    body.lathe((0, h["topY"], lz), Y, [(0.13, 0.0), (0.085, 0.05), (0.085, f - 0.12), (0.115, f - 0.1), (0.1, f - 0.02), (0.11, f), (0.0, f)], 12, "paint")
    body.ring((0, h["glassY"], h["z1"] + 0.035), (0, 0, 1), h["glassRadius"], 0.09, 0.025, 22, "iron")
    body.cylinder((0, h["glassY"], h["z1"] + 0.03), (0, 0, 1), h["glassRadius"] - 0.02, 0.06, 20, "glass")

    # ---- saddle tank, sand box, filler, dome -----------------------------------------------------------------
    t = d["saddleTank"]
    outline = tank_outline(t)
    body.prism(outline, (0, 0, t["z0"]), X, Y, t["z1"] - t["z0"], "paint", smooth=True)
    cy = (t["topY"] + t["bottomY"]) / 2
    for z in [t["z0"] + 0.03, *t["seams"], t["z1"] - 0.03]:  # riveted seams
        band = [(x * 1.007, cy + (y - cy) * 1.012) for x, y in outline]
        body.prism(band, (0, 0, z - 0.025), X, Y, 0.05, "paint")
    x_top = t["topHalfWidth"]
    for s in (-1, 1):  # the angle iron along the edge of the top
        slab(s * (x_top - 0.05), s * (x_top + 0.008), t["topY"] - 0.01, t["topY"] + 0.012, t["z0"], t["z1"])
    b = d["sandbox"]
    slab(-b["halfWidth"], b["halfWidth"], t["topY"] - 0.01, b["topY"] - 0.03, b["z0"], b["z1"])
    slab(-b["halfWidth"] - 0.02, b["halfWidth"] + 0.02, b["topY"] - 0.03, b["topY"], b["z0"] - 0.01, b["z1"] + 0.02)
    fl = d["filler"]
    body.cylinder((0, t["topY"] + 0.05, fl["z"]), Y, fl["radius"], 0.1, 16, "paint")
    m = d["dome"]
    y0 = t["topY"] - 0.1
    ball = m["midY"] - 0.05 - y0
    body.lathe((0, y0, m["z"]), Y, [
        (m["radius"] * 0.96, 0.0), (m["radius"], ball), (m["radius"] * 0.985, ball + 0.07), (m["radius"] * 0.86, ball + 0.14),
        (m["neckRadius"] + 0.02, m["neckY"] - 0.05 - y0), (m["neckRadius"], m["neckY"] - y0), (m["neckRadius"] + 0.01, m["topY"] - 0.07 - y0),
        (m["lipRadius"], m["topY"] - 0.04 - y0), (m["lipRadius"] - 0.02, m["topY"] - 0.015 - y0), (m["neckRadius"], m["topY"] - y0), (0.0, m["topY"] - y0)], 24, "paint")
    # Safety valves on the dome, their lever, and the two rods from the dome back to the cab.
    for dx in (-0.06, 0.06):
        body.cylinder((dx, (m["topY"] + m["valveTopY"]) / 2 - 0.01, m["z"] - 0.04), Y, 0.035, m["valveTopY"] - m["topY"] - 0.02, 8, "brass")
    body.beam((0.06, m["valveTopY"] - 0.06, m["z"] - 0.05), (0.06, m["valveTopY"] - 0.06, m["z"] - 0.34), (0.02, 0.025), material="steel")
    body.beam((0.02, m["topY"] + 0.01, m["z"] - 0.15), (0.02, m["topY"] + 0.05, c["z1"]), (0.018, 0.018), material="steel")
    body.beam((0.12, m["midY"] + 0.02, m["z"] - 0.2), (0.12, m["midY"] + 0.0, c["z1"]), (0.018, 0.018), material="steel")

    # ---- on the running plate: boxes and the pump; under it: the air reservoir --------------------------------
    for s in (-1, 1):
        for k in ("toolbox", "sidebox"):
            q = d[k]
            slab(s * q["innerX"], s * (hw - 0.01), rp, q["topY"] - 0.02, q["z0"], q["z1"])
            slab(s * (q["innerX"] - 0.01), s * hw, q["topY"] - 0.02, q["topY"], q["z0"] - 0.012, q["z1"] + 0.012)
        for k, y in (("pump", rp + d["pump"]["radius"] + 0.01), ("airReservoir", d["airReservoir"]["centreY"])):
            q = d[k]
            body.cylinder((s * q["centreX"], y, (q["z0"] + q["z1"]) / 2), (0, 0, 1), q["radius"], q["z1"] - q["z0"], 16, "paint")
            for z in (q["z0"] + 0.12, q["z1"] - 0.12):
                body.ring((s * q["centreX"], y, z), (0, 0, 1), q["radius"] + 0.008, 0.04, 0.02, 16, "iron")

    # ---- cab and bunkers --------------------------------------------------------------------------------------
    chw, wall = c["halfWidth"], 0.03
    eave, crown = c["eaveY"], c["roofY"]
    k = d["bunker"]
    zr = c["z0"]
    win_y0, win_y1 = c["windowY"]
    sx0, sx1 = c["spectacle"]["x"]
    sy0, sy1 = c["spectacle"]["y"]
    roof_line = arch(chw, eave, crown, 10)
    for z, sgn in ((c["z1"], -1), (zr, 1)):
        # Front and rear sheets with a real opening for each spectacle: below, beside and above the two.
        za, zc = sorted((z, z + sgn * wall))
        slab(-chw, chw, rp, sy0, za, zc)
        for x0, x1 in ((-chw, -sx1), (-sx0, sx0), (sx1, chw)):
            slab(x0, x1, sy0, sy1, za, zc)
        body.prism([(-chw, sy1), (chw, sy1), *roof_line], (0, 0, za), X, Y, wall, "paint")
        for s in (-1, 1):
            slab(s * sx0, s * sx1, sy0, sy1, (za + zc) / 2 - 0.005, (za + zc) / 2 + 0.005, "glass")
            q = 0.09  # rounded tops
            for x, turn in ((sx0, 1), (sx1, -1)):
                corner = [(s * x, sy1), (s * (x + turn * q), sy1), (s * (x + turn * q * 0.3), sy1 - q * 0.3), (s * x, sy1 - q)]
                body.prism(corner if s * turn < 0 else corner[::-1], (0, 0, za), X, Y, wall, "paint")
    for s in (-1, 1):
        side = lambda x, y0, y1, z0, z1: slab(s * (x - wall), s * x, y0, y1, z0, z1)
        # Below the waist the side runs from the tank to the doorway, with the bunker's front; above, the coal box and the cab.
        side(hw - 0.01, rp, k["waistY"], c["doorZ"], k["z1"])
        slab(s * k["innerX"], s * (hw - 0.01), rp, k["waistY"], k["z1"] - wall, k["z1"])
        slab(s * (chw - 0.06), s * (hw + 0.005), k["waistY"] - 0.015, k["waistY"] + 0.015, c["doorZ"], k["z1"] + 0.01)
        slab(s * k["innerX"], s * chw, k["waistY"], k["topY"], k["z0"], k["z1"])
        for i in range(7):  # coal
            u = (i * 0.37) % 1
            body.ellipsoid((s * (k["innerX"] + 0.08 + 0.3 * u), k["topY"] + 0.0, k["z0"] + 0.09 + i * 0.077), (0.1, 0.055, 0.08), 6, 4,
                           "iron", smooth=False, cut_below=None)
        side(chw, k["waistY"], win_y1, c["windowZ"], c["z1"])
        side(chw, win_y1, eave, zr, c["z1"])
        side(chw, rp, win_y1, zr, c["postZ"])
        for z in (c["doorZ"] - 0.03, zr + 0.1):  # handrails of the doorway
            body.cylinder((s * (hw - 0.005), (rp + k["waistY"]) / 2 + 0.05, z), Y, 0.013, k["waistY"] - rp, 6, "steel")
        q = d["step"]
        fy = q["footY"]
        slab(s * (hw - 0.05), s * (hw - 0.02), fy[0], rp - 0.03, q["z0"], q["z1"])
        slab(s * (hw - 0.05), s * (hw - 0.03), fy[1], fy[0], q["z0"] + 0.04, q["z1"])
        for y in fy:
            slab(s * (hw - 0.2), s * (hw + 0.0), y - 0.02, y, q["z0"], q["z1"], "iron")
    o = c["overhang"]
    line = arch(chw + 0.05, eave, crown + 0.005, 14)
    body.sheet([[(-x, y, z) for x, y in line] for z in (zr - o, c["z1"] + o)], 0.03, "paint", smooth=True)
    # Inside: the boiler's back with its gauge, the brake column, wooden floor.
    body.cylinder((0, by, c["z1"] - 0.05), (0, 0, 1), br + 0.06, 0.1, 20, "iron")
    body.cylinder((0, by + 0.28, c["z1"] - 0.12), (0, 0, 1), 0.09, 0.04, 12, "steel")
    body.cylinder((0.6, rp + 0.5, zr + 0.35), Y, 0.035, 1.0, 8, "iron")
    slab(-hw + 0.06, hw - 0.06, rp, rp + 0.02, zr + 0.03, c["z1"] - 0.03, "timber")

    # ---- cylinders and slide bars, along the sloping line through the middle axle ------------------------------
    cy = d["cylinder"]
    cx = cy["centreX"]
    tilt = d["pistonTilt"]
    norm = math.hypot(1, tilt)
    ahead, above = Vector((0, tilt, 1)) / norm, Vector((0, 1, -tilt)) / norm
    axle = Vector((0, R, axle_z[1]))
    rot = Matrix.Rotation(-math.atan(tilt), 3, "X")
    cr, length = d["crankRadius"], d["conrodLength"]
    on = lambda x, along, off=0.0: Vector((x, 0, 0)) + axle + ahead * along + above * off
    a0, a1 = cy["z0"] - axle_z[1], cy["z1"] - axle_z[1]
    bars = length - cr - 0.12
    for s in (-1, 1):
        x = s * cx
        body.cylinder(on(x, (a0 + a1) / 2), ahead, cy["radius"], a1 - a0, 20, "paint")
        for a in (a0 + 0.02, a1 - 0.02):
            body.cylinder(on(x, a), ahead, cy["radius"] + 0.012, 0.045, 20, "iron" if a < a1 - 0.03 else "steel")
        body.box(on(s * (cx - 0.24), (a0 + a1) / 2, 0.02), (0.3, 0.3, a1 - a0 - 0.08), "paint", rotation=rot)  # steam chest, inside
        for off in (0.095, -0.095):
            body.beam(on(x, bars, off), on(x, a0, off), (0.05, 0.035), material="steel")
        body.box(on(s * (cx - 0.12), bars), (0.3, 0.36, 0.04), "paint", rotation=rot)  # motion bracket

    objs = [body.to_object()]

    # ---- wheelsets -------------------------------------------------------------------------------------------
    crank = {"radius": cr, "boss": d["couplingRodX"] - (hg + 0.03 + d["wheelTread"] / 2) + 0.04,
             "material": "steel", "phaseL": PHASE_L, "phaseR": PHASE_R}
    for i, z in enumerate(axle_z):
        ws = wheelset(f"axle_{i}", mats, hg, R, d["wheelTread"], d["spokes"], "paint", "iron", crank=crank,
                      counterweight=True, seed=1914 + i)
        if i == 1:
            # The driving axle's main crank pins reach out to the connecting rods.
            for s, phase in ((-1, PHASE_L), (1, PHASE_R)):
                x0 = s * (hg + 0.03 + d["wheelTread"] / 2)
                x1 = s * (d["conrodX"] + 0.05)
                ws.cylinder(((x0 + x1) / 2, cr * math.cos(phase), cr * math.sin(phase)), X, 0.055, abs(x1 - x0), 10, "steel")
        objs.append(placed(ws, (0, R, z)))

    # ---- coupling rods (origin at the middle axle centre, pins at the rest phase) ------------------------------
    for side, s, phase in (("L", -1, PHASE_L), ("R", 1, PHASE_R)):
        rod = Assembly(f"rod_{side}", mats, seed=1950)
        py, pz = cr * math.cos(phase), cr * math.sin(phase)
        x = s * d["couplingRodX"]
        z0, z1 = axle_z[2] - axle_z[1] + pz, axle_z[0] - axle_z[1] + pz
        rod.beam((x, py, z0 - 0.08), (x, py, z1 + 0.08), (0.045, 0.085), material="steel", up=Y)
        for zz in (z0, z1, pz):
            rod.box((x, py, zz), (0.06, 0.15, 0.17), "steel", bevel=0.012)
        objs.append(placed(rod, (0, R, axle_z[1])))

    # ---- connecting rods and crossheads ----------------------------------------------------------------------
    for side, s, phase in (("L", -1, PHASE_L), ("R", 1, PHASE_R)):
        x = s * d["conrodX"]
        arm = Vector((0, cr * math.cos(phase), cr * math.sin(phase)))
        pin = Vector((x, 0, 0)) + axle + arm
        along = arm.dot(ahead) + math.sqrt(length ** 2 - arm.dot(above) ** 2)
        head = on(x, along)
        con = Assembly(f"conrod_{side}", mats, seed=1960)
        # Built pointing straight forward from the pin (+Z); the game sets its pitch every frame.
        con.beam((0, 0, -0.06), (0, 0, length + 0.04), (0.045, 0.1), (0.045, 0.075), material="steel")
        con.box((0, 0, 0.02), (0.07, 0.16, 0.26), "steel", bevel=0.012)
        con.cylinder((0, 0, length), X, 0.06, 0.07, 10, "steel")
        con_obj = placed(con, tuple(pin))
        con_obj.rotation_euler.x = math.asin((pin.y - head.y) / length)
        objs.append(con_obj)
        xh = Assembly(f"crosshead_{side}", mats, seed=1970)
        xh.box((0, 0, 0), (0.09, 0.15, 0.2), "steel", rotation=rot)
        reach = a0 + 0.05 - along
        xh.cylinder(tuple(ahead * (0.1 + reach / 2)), tuple(ahead), 0.028, reach, 8, "steel")
        objs.append(placed(xh, tuple(head)))

    lift_to_flange(objs)
    return objs
