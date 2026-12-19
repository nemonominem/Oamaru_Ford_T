"""Saddle-tank shunting engine, 0-6-0 with outside cylinders (spec: tools/assets/specs/loco-nzr-f-1914.json).

Nodes (the game animates all but the body; src/sim/railStock.ts):
  body            frames, running plate, boiler, saddle tank, smokebox, chimney, dome, firebox, cab, cylinders,
                  slide bars, buffer beams
  axle_0..2       wheelsets, origin at the axle centre, front (axle_0) to rear; crank pins at phaseL / phaseR
  rod_L, rod_R    coupling rods, origin at the middle axle centre, modelled with the pins at their rest phase
  conrod_L/_R     connecting rods, origin at the middle crank pin at rest, pointing forward (+Z) to the crosshead
  crosshead_L/_R  crosshead and piston rod, origin at the crosshead at rest

Every height and length comes from the spec, so the tank sits on the boiler, the boiler on the frames and the
cab on the running plate when a number changes.
"""

from __future__ import annotations

import math

from mathutils import Vector

from .common import Assembly
from .rail_parts import central_buffer, lift_to_flange, placed, wheelset

PHASE_L = 0.0
PHASE_R = math.pi / 2  # right side leads by a quarter turn, as on a two-cylinder engine


def build(spec: dict):
    d = spec["dimensions"]
    mats = spec["materials"]
    body = Assembly("body", mats, seed=1914)
    hg = d["gauge"] / 2
    R = d["wheelRadius"]
    rp_y = d["runningPlateY"]
    rp_w = d["runningPlateWidth"]
    zb = d["bufferBeamZ"]
    axle_z = [d["wheelbaseCentreZ"] + d["wheelbase"] / 2 - i * d["wheelbase"] / 2 for i in range(3)]

    # ---- frames and running plate ----------------------------------------------------------------------
    fh = d["frameHalfSpacing"]
    for s in (-1, 1):
        # Plate frame with cut-outs for the axleboxes suggested by horn blocks.
        body.box((s * fh, (0.32 + rp_y) / 2, 0), (0.035, rp_y - 0.32, 2 * zb - 0.1), "paint")
        for z in axle_z:
            body.box((s * (fh + 0.03), R, z), (0.05, 0.3, 0.32), "iron")  # axlebox
            body.box((s * (fh + 0.03), R + 0.26, z), (0.06, 0.08, 0.5), "iron")  # spring
    body.box((0, rp_y + 0.015, 0), (rp_w, 0.03, 2 * zb), "paint")
    for s in (-1, 1):
        body.box((s * (rp_w / 2 - 0.015), rp_y - 0.09, 0), (0.03, 0.18, 2 * zb), "paint")  # valance
    # Buffer beams (headstocks) and buffers.
    for sgn in (-1, 1):
        body.box((0, rp_y - 0.17, sgn * (zb - 0.09)), (rp_w, 0.4, 0.18), "paint", bevel=0.01)
        central_buffer(body, sgn * (d["lengthOverBuffers"] / 2), rp_y - 0.3, sgn, "iron")
        # Guard irons in front of the leading and behind the trailing wheels.
        for s in (-1, 1):
            body.beam((s * (hg + 0.03), rp_y - 0.35, sgn * (zb - 0.2)), (s * (hg + 0.03), 0.1, sgn * (zb - 0.32)),
                      (0.03, 0.08), material="iron", up=(0, 0, 1))
    # Sandboxes on the running plate ahead of the leading wheels and steps at the cab.
    for s in (-1, 1):
        body.box((s * 0.78, rp_y + 0.16, axle_z[0] + 0.55), (0.3, 0.3, 0.32), "paint", bevel=0.02)
        for k, y in enumerate((0.55, 0.85)):
            body.box((s * (rp_w / 2 - 0.08), y, d["cab"]["z0"] + 0.55), (0.16, 0.025, 0.32), "iron")
        body.beam((s * (rp_w / 2 - 0.02), 0.5, d["cab"]["z0"] + 0.7), (s * (rp_w / 2 - 0.02), rp_y, d["cab"]["z0"] + 0.7),
                  (0.03, 0.04), material="iron", up=(0, 0, 1))

    # ---- boiler, smokebox, chimney --------------------------------------------------------------------------
    by = d["boilerCentreY"]
    br = d["boilerRadius"]
    sb = d["smokebox"]
    fb = d["firebox"]
    body.cylinder((0, by, (fb["z1"] + sb["z0"]) / 2), (0, 0, 1), br, sb["z0"] - fb["z1"], 24, "paint")
    body.cylinder((0, by, (sb["z0"] + sb["z1"]) / 2), (0, 0, 1), sb["radius"], sb["z1"] - sb["z0"], 24, "paint")
    # Smokebox door: a shallow dish with a centre dart and hinge straps.
    body.lathe((0, by, sb["z1"]), (0, 0, 1),
               [(sb["radius"] - 0.02, 0.0), (sb["radius"] - 0.06, 0.05), (0.2, 0.09), (0.0, 0.1)], 24, "paint")
    body.cylinder((0, by, sb["z1"] + 0.12), (0, 0, 1), 0.035, 0.08, 8, "steel")
    for yy in (by + 0.22, by - 0.22):
        body.box((0.12, yy, sb["z1"] + 0.05), (0.42, 0.04, 0.02), "iron")
    # Smokebox saddle down to the frames.
    body.box((0, (rp_y + by - sb["radius"] * 0.6) / 2, (sb["z0"] + sb["z1"]) / 2),
             (2 * fh + 0.1, by - sb["radius"] * 0.6 - rp_y, sb["z1"] - sb["z0"] - 0.1), "paint")
    ch = d["chimney"]
    ch_base = by + sb["radius"] - 0.06
    body.lathe((0, ch_base, ch["z"]), (0, 1, 0), [
        (ch["baseRadius"] * 1.6, 0.0), (ch["baseRadius"] * 1.15, 0.08), (ch["baseRadius"], 0.16),
        (ch["topRadius"], ch["topY"] - ch_base - 0.2), (ch["capRadius"], ch["topY"] - ch_base - 0.08),
        (ch["capRadius"], ch["topY"] - ch_base), (ch["topRadius"] * 0.8, ch["topY"] - ch_base),
        (ch["topRadius"] * 0.8, ch["topY"] - ch_base - 0.3), (0.0, ch["topY"] - ch_base - 0.3)], 18, "paint")
    # Oil headlamp on the smokebox top front.
    body.box((0, by + sb["radius"] + 0.1, sb["z1"] - 0.08), (0.26, 0.3, 0.24), "paint", bevel=0.02)
    body.cylinder((0, by + sb["radius"] + 0.1, sb["z1"] + 0.05), (0, 0, 1), 0.09, 0.03, 12, "glass")

    # ---- saddle tank -----------------------------------------------------------------------------------------
    t = d["saddleTank"]
    hw = t["halfWidth"]
    outline = [(-hw, t["bottomY"]), (hw, t["bottomY"]), (hw, t["shoulderY"])]
    n_arc = 14
    for i in range(1, n_arc):
        a = math.pi * i / n_arc
        outline.append((hw * math.cos(a), t["shoulderY"] + (t["topY"] - t["shoulderY"]) * math.sin(a)))
    outline.append((-hw, t["shoulderY"]))
    body.prism(outline, (0, 0, t["z0"]), (1, 0, 0), (0, 1, 0), t["z1"] - t["z0"], "paint", bevel=0.0)
    # Riveted end bands and a filler lid on top.
    for z in (t["z0"] + 0.04, t["z1"] - 0.04):
        band = [(x * 1.012, y + (0.012 if y > t["bottomY"] + 0.01 else 0)) for x, y in outline]
        body.prism(band, (0, 0, z - 0.02), (1, 0, 0), (0, 1, 0), 0.04, "iron")
    body.cylinder((0, t["topY"] + 0.03, t["z0"] + 0.45), (0, 1, 0), 0.16, 0.06, 14, "iron")
    # Handrails along the tank sides.
    for s in (-1, 1):
        y_rail = t["shoulderY"] + 0.05
        body.cylinder((s * (hw + 0.07), y_rail, (t["z0"] + t["z1"]) / 2), (0, 0, 1), 0.015, t["z1"] - t["z0"] - 0.2,
                      6, "steel")
        for z in (t["z0"] + 0.2, (t["z0"] + t["z1"]) / 2, t["z1"] - 0.2):
            body.beam((s * hw, y_rail, z), (s * (hw + 0.07), y_rail, z), (0.02, 0.02), material="steel")
    # Dome rising through the tank.
    dm = d["dome"]
    dome_base = t["topY"] - 0.12
    body.lathe((0, dome_base, dm["z"]), (0, 1, 0), [
        (dm["radius"] * 1.35, 0.0), (dm["radius"] * 1.05, 0.06), (dm["radius"], 0.14),
        (dm["radius"], dm["topY"] - dome_base - dm["radius"] * 0.55), (dm["radius"] * 0.75, dm["topY"] - dome_base - 0.08),
        (0.0, dm["topY"] - dome_base)], 20, "paint")

    # ---- firebox, safety valves, whistle --------------------------------------------------------------------
    fhw = fb["halfWidth"]
    fb_out = [(-fhw, rp_y + 0.03), (fhw, rp_y + 0.03), (fhw, fb["topY"] - 0.2)]
    for i in range(1, 8):
        a = math.pi * i / 8
        fb_out.append((fhw * math.cos(a), fb["topY"] - 0.2 + 0.2 * math.sin(a)))
    fb_out.append((-fhw, fb["topY"] - 0.2))
    body.prism(fb_out, (0, 0, fb["z0"]), (1, 0, 0), (0, 1, 0), fb["z1"] - fb["z0"], "paint")
    sv = d["safetyValves"]
    body.cylinder((0, fb["topY"] + 0.08, sv["z"]), (0, 1, 0), 0.12, 0.16, 12, "paint")
    for dz in (-0.08, 0.08):
        body.cylinder((0, (fb["topY"] + sv["topY"]) / 2 + 0.06, sv["z"] + dz), (0, 1, 0), 0.04,
                      sv["topY"] - fb["topY"] - 0.12, 8, "brass")
    body.beam((0, sv["topY"] - 0.02, sv["z"] - 0.12), (0, sv["topY"] - 0.06, sv["z"] - 0.55), (0.03, 0.03),
              material="steel")  # Salter-type lever back towards the cab
    body.lathe((0.18, fb["topY"] + 0.05, sv["z"] - 0.18), (0, 1, 0),
               [(0.03, 0.0), (0.03, 0.18), (0.05, 0.2), (0.05, 0.36), (0.0, 0.38)], 10, "brass")  # whistle

    # ---- cab --------------------------------------------------------------------------------------------------
    c = d["cab"]
    chw = c["halfWidth"]
    cl = c["z1"] - c["z0"]
    wall = 0.035
    # Front and back sheets (spectacle plates) with round windows suggested by glass discs.
    for z, sgn in ((c["z1"], 1), (c["z0"], -1)):
        outline_cab = [(-chw, rp_y + 0.03), (chw, rp_y + 0.03), (chw, c["eaveY"])]
        for i in range(1, 10):
            a = math.pi * i / 10
            outline_cab.append((chw * math.cos(a), c["eaveY"] + (c["roofY"] - c["eaveY"]) * math.sin(a)))
        outline_cab.append((-chw, c["eaveY"]))
        body.prism(outline_cab, (0, 0, z - (wall if sgn > 0 else 0)), (1, 0, 0), (0, 1, 0), wall, "paint")
        for s in (-1, 1):
            body.cylinder((s * 0.6, c["eaveY"] - 0.42, z + sgn * 0.005), (0, 0, 1), 0.17, wall + 0.012, 14, "glass")
            body.ring((s * 0.6, c["eaveY"] - 0.42, z + sgn * 0.012), (0, 0, 1), 0.18, 0.02, 0.03, 14, "brass")
    # Side sheets: full height at the front and back, open doorway between, waist panel below the opening.
    for s in (-1, 1):
        x = s * (chw - wall / 2)
        body.box((x, (rp_y + c["eaveY"]) / 2, c["z1"] - 0.2), (wall, c["eaveY"] - rp_y, 0.4), "paint")
        body.box((x, (rp_y + c["eaveY"]) / 2, c["z0"] + 0.25), (wall, c["eaveY"] - rp_y, 0.5), "paint")
        body.box((x, (rp_y + c["openingY"]) / 2, (c["z0"] + c["z1"]) / 2 + 0.05),
                 (wall, c["openingY"] - rp_y, cl - 0.9), "paint")
        body.box((x, c["eaveY"] - 0.04, (c["z0"] + c["z1"]) / 2), (wall + 0.01, 0.08, cl), "paint")
        body.cylinder((s * (chw + 0.03), (c["openingY"] + c["eaveY"]) / 2 - 0.1, c["z0"] + 0.52), (0, 1, 0), 0.014,
                      0.9, 6, "steel")
    # Roof: a curved sheet over the cab, a little overhang front and back.
    roof = []
    for zz in (c["z0"] - 0.08, c["z1"] + 0.08):
        row = []
        for i in range(13):
            a = math.pi * i / 12
            row.append((-(chw + 0.05) * math.cos(a), c["eaveY"] + 0.03 + (c["roofY"] - c["eaveY"]) * math.sin(a), zz))
        roof.append(row)
    body.sheet(roof, 0.03, "paint", smooth=True)
    # Inside the cab: backhead, regulator, brake column, a heap of coal on the floor.
    body.box((0, (rp_y + fb["topY"]) / 2, c["z1"] - wall - 0.04), (2 * fhw - 0.1, fb["topY"] - rp_y - 0.05, 0.06), "iron")
    body.cylinder((0, fb["topY"] - 0.3, c["z1"] - 0.12), (0, 0, 1), 0.14, 0.04, 12, "steel")
    body.cylinder((0.75, rp_y + 0.55, c["z0"] + 0.35), (0, 1, 0), 0.04, 1.0, 8, "iron")
    body.lathe((0.75, rp_y + 1.06, c["z0"] + 0.35), (0, 1, 0), [(0.14, 0.0), (0.14, 0.03), (0.0, 0.04)], 10, "iron")
    for s in (-1, 1):
        body.ellipsoid((s * 0.7, rp_y + 0.12, c["z0"] + 0.6), (0.28, 0.16, 0.4), 8, 4, "iron", smooth=False,
                       cut_below=None)

    # ---- cylinders and slide bars ----------------------------------------------------------------------------
    cy = d["cylinder"]
    cx = cy["centreX"]
    for s in (-1, 1):
        body.cylinder((s * cx, R, (cy["z0"] + cy["z1"]) / 2), (0, 0, 1), cy["radius"], cy["z1"] - cy["z0"], 18, "paint")
        for z in (cy["z0"] + 0.03, cy["z1"] - 0.03):
            body.cylinder((s * cx, R, z), (0, 0, 1), cy["radius"] + 0.02, 0.05, 18, "iron")
        # Steam chest on top of the cylinder, and the steam pipe up to the smokebox.
        body.box((s * cx, R + cy["radius"] + 0.08, (cy["z0"] + cy["z1"]) / 2), (0.24, 0.18, cy["z1"] - cy["z0"] - 0.1),
                 "paint", bevel=0.01)
        body.tube([(s * cx, R + cy["radius"] + 0.16, cy["z0"] + 0.35), (s * (cx - 0.05), rp_y + 0.12, cy["z0"] + 0.35),
                   (s * sb["radius"] * 0.9, by - 0.1, cy["z0"] + 0.3)], 0.06, 8, "paint")
        # Slide bars from the cylinder back to the motion bracket, above and below the piston line.
        bar_z1 = cy["z0"]
        bar_z0 = d["crossheadRestZ"] - d["crankRadius"] - 0.12
        for dy in (0.09, -0.09):
            body.beam((s * cx, R + dy, bar_z1), (s * cx, R + dy, bar_z0), (0.04, 0.035), material="steel")
        body.box((s * (cx - 0.12), R, bar_z0 - 0.04), (0.3, 0.32, 0.06), "paint")  # motion bracket

    objs = [body.to_object()]

    # ---- wheelsets -------------------------------------------------------------------------------------------
    crank = {"radius": d["crankRadius"], "boss": d["couplingRodX"] - (hg + 0.03 + d["wheelTread"] / 2) + 0.04,
             "material": "steel", "phaseL": PHASE_L, "phaseR": PHASE_R}
    for i, z in enumerate(axle_z):
        ws = wheelset(f"axle_{i}", mats, hg, R, d["wheelTread"], d["spokes"], "paint", "iron", crank=crank,
                      counterweight=True, seed=1914 + i)
        if i == 1:
            # The driving axle's main crank pins reach out to the connecting rods.
            for s, phase in ((-1, PHASE_L), (1, PHASE_R)):
                x0 = s * (hg + 0.03 + d["wheelTread"] / 2)
                x1 = s * (d["conrodX"] + 0.05)
                ws.cylinder(((x0 + x1) / 2, d["crankRadius"] * math.cos(phase), d["crankRadius"] * math.sin(phase)),
                            (1, 0, 0), 0.055, abs(x1 - x0), 10, "steel")
        objs.append(placed(ws, (0, R, z)))

    # ---- coupling rods (origin at the middle axle centre, pins at the rest phase) ------------------------------
    cr = d["crankRadius"]
    for side, s, phase in (("L", -1, PHASE_L), ("R", 1, PHASE_R)):
        rod = Assembly(f"rod_{side}", mats, seed=1950)
        py, pz = cr * math.cos(phase), cr * math.sin(phase)
        x = s * d["couplingRodX"]
        z0, z1 = axle_z[2] - axle_z[1] + pz, axle_z[0] - axle_z[1] + pz
        rod.beam((x, py, z0 - 0.12), (x, py, z1 + 0.12), (0.05, 0.1), material="steel", up=(0, 1, 0))
        for zz in (z0, z1, pz):
            rod.cylinder((x, py, zz), (1, 0, 0), 0.08, 0.06, 12, "steel")
        objs.append(placed(rod, (0, R, axle_z[1])))

    # ---- connecting rods and crossheads ----------------------------------------------------------------------
    for side, s, phase in (("L", -1, PHASE_L), ("R", 1, PHASE_R)):
        x = s * d["conrodX"]
        pin = Vector((x, R + cr * math.cos(phase), axle_z[1] + cr * math.sin(phase)))
        head = Vector((x, R, d["crossheadRestZ"]))
        length = (head - pin).length
        con = Assembly(f"conrod_{side}", mats, seed=1960)
        # Built pointing straight forward from the pin (+Z); the game sets its pitch every frame.
        con.beam((0, 0, -0.06), (0, 0, length + 0.06), (0.05, 0.12), (0.05, 0.09), material="steel")
        con.cylinder((0, 0, 0), (1, 0, 0), 0.1, 0.07, 12, "steel")
        con.cylinder((0, 0, length), (1, 0, 0), 0.07, 0.07, 10, "steel")
        con_obj = placed(con, tuple(pin))
        # Rest pitch so the rod meets the crosshead (the game sets it every frame the same way).
        con_obj.rotation_euler.x = math.asin((pin.y - head.y) / length)
        objs.append(con_obj)
        xh = Assembly(f"crosshead_{side}", mats, seed=1970)
        xh.box((0, 0, 0), (0.1, 0.16, 0.2), "steel")
        piston_len = cy["z0"] + 0.05 - d["crossheadRestZ"]
        xh.cylinder((0, 0, 0.1 + piston_len / 2), (0, 0, 1), 0.035, piston_len, 8, "steel")
        objs.append(placed(xh, tuple(head)))

    lift_to_flange(objs)
    return objs
