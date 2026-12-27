"""Four-wheel high-side goods wagon with a load (specs: tools/assets/specs/wagon-nzr-l-*-1914.json).

NZR L class (1890s): timber body of horizontal boards on steel solebars, timber headstocks, a hinged drop door
in the middle of each side, coil springs, a central buffer-coupler at each end. The load is part of the spec:
  wool   standing bales, a second tier lying on top, two ropes over the top
  grain  sacks laid in courses, crowned above the sides
  coal   a heaped load
Nodes: body (with the load) and axle_0, axle_1 (origin at the axle, front first), as for the engine.
"""

from __future__ import annotations

import math
import random

from mathutils import Matrix, Vector

from .common import Assembly
from .rail_parts import central_buffer, lift_to_flange, placed, wheelset


def build(spec: dict):
    d = spec["dimensions"]
    mats = spec["materials"]
    body = Assembly("body", mats, seed=spec.get("seed", 1914))
    hg = d["gauge"] / 2
    R = d["wheelRadius"]
    L = d["bodyLength"]
    W = d["bodyWidth"]
    floor_y = d["floorY"]
    side_h = d["sideHeight"]
    boards = d["boardsPerSide"]
    th = d["boardThickness"]
    hz = L / 2
    axle_z = [d["wheelbase"] / 2, -d["wheelbase"] / 2]

    # ---- underframe -----------------------------------------------------------------------------------------
    sole_y = floor_y - 0.12
    for s in (-1, 1):
        x = s * (W / 2 - 0.12)
        body.box((x, sole_y, 0), (0.07, 0.2, L), "iron")  # steel solebar (channel)
        body.box((x - s * 0.03, sole_y, 0), (0.012, 0.2, L), "iron")
        for z in axle_z:
            body.box((s * (hg + 0.17), R, z), (0.12, 0.22, 0.24), "iron")  # axlebox
            body.beam((s * (hg + 0.17), R + 0.11, z - 0.3), (s * (hg + 0.17), sole_y - 0.1, z - 0.3), (0.06, 0.04),
                      material="iron", up=(0, 0, 1))  # horn guide
            body.beam((s * (hg + 0.17), R + 0.11, z + 0.3), (s * (hg + 0.17), sole_y - 0.1, z + 0.3), (0.06, 0.04),
                      material="iron", up=(0, 0, 1))
            body.cylinder((s * (hg + 0.17), (R + 0.11 + sole_y - 0.1) / 2, z), (0, 1, 0), 0.07,
                          sole_y - 0.1 - R - 0.11, 10, "iron")  # coil spring
    # Headstocks (timber) and central buffers.
    for sgn in (-1, 1):
        body.box((0, sole_y, sgn * (hz - 0.06)), (W + 0.08, 0.28, 0.14), "timber", bevel=0.008)
        central_buffer(body, sgn * d["lengthOverBuffers"] / 2, sole_y - 0.02, sgn, "iron")
    # Cross bearers.
    for z in (-hz * 0.5, 0, hz * 0.5):
        body.box((0, sole_y + 0.02, z), (W - 0.3, 0.14, 0.1), "timber")
    # Hand brake lever along one side (generic; the brake gear of 1914 L wagons is not checked).
    lever_x = W / 2 - 0.06
    body.beam((lever_x, sole_y - 0.16, -0.35), (lever_x + 0.03, 0.5, hz - 0.15), (0.03, 0.05), material="iron")
    body.box((lever_x + 0.02, 0.58, hz - 0.3), (0.03, 0.42, 0.05), "iron")  # lever guide

    # ---- floor, sides, ends ------------------------------------------------------------------------------------
    body.box((0, floor_y - 0.02, 0), (W, 0.05, L), "timber")
    board_h = side_h / boards
    door_half = d["doorWidth"] / 2
    rng = random.Random(41)
    for s in (-1, 1):
        x = s * (W / 2 - th / 2)
        for i in range(boards):
            y = floor_y + board_h * (i + 0.5)
            # Boards either side of the door and the door's own boards (slightly proud).
            for z0, z1, dx in ((-hz, -door_half, 0), (door_half, hz, 0), (-door_half + 0.01, door_half - 0.01, s * 0.012)):
                body.box((x + dx, y, (z0 + z1) / 2), (th, board_h - 0.008, z1 - z0), "timber", bevel=0.003)
        # Corner and door stanchions, iron strapping, door hinges along the bottom.
        for z in (-hz + 0.04, hz - 0.04, -door_half - 0.03, door_half + 0.03):
            body.box((x + s * 0.03, floor_y + side_h / 2 - 0.01, z), (0.04, side_h + 0.02, 0.07), "iron")
        for z in (-hz * 0.62, hz * 0.62):
            body.box((x + s * 0.02, floor_y + side_h / 2, z), (0.015, side_h, 0.05), "iron")
        body.box((x + s * 0.02, floor_y + side_h - 0.03, 0), (0.015, 0.04, L), "iron")  # top capping
        for z in (-door_half * 0.6, door_half * 0.6):
            body.box((x + s * 0.03, floor_y + 0.06, z), (0.02, 0.06, 0.18), "iron")
        # Painted board weathering: a few boards a touch lighter.
        _ = rng.random()
    for sgn in (-1, 1):
        z = sgn * (hz - th / 2)
        for i in range(boards):
            y = floor_y + board_h * (i + 0.5)
            body.box((0, y, z), (W - 2 * th, board_h - 0.008, th), "timber", bevel=0.003)
        for x in (-W / 2 + 0.05, W / 2 - 0.05, 0):
            body.box((x, floor_y + side_h / 2, z + sgn * 0.025), (0.06, side_h, 0.03), "iron")

    # ---- load ------------------------------------------------------------------------------------------------
    load = spec["load"]
    kind = load["kind"]
    lrng = random.Random(load.get("seed", 7))
    inner_w = W - 2 * th - 0.04
    inner_l = L - 2 * th - 0.04
    top = floor_y
    if kind == "wool":
        bw, bd, bh = load["bale"]  # width (x), depth (z), height (standing)
        nx = int(inner_w // bw)
        nz = int(inner_l // bd)
        x0 = -(nx * bw) / 2 + bw / 2
        z0 = -(nz * bd) / 2 + bd / 2
        count = 0
        for i in range(nx):
            for j in range(nz):
                c = (x0 + i * bw + lrng.uniform(-0.02, 0.02), floor_y + bh / 2, z0 + j * bd + lrng.uniform(-0.02, 0.02))
                body.box(c, (bw - 0.03, bh, bd - 0.03), "load", bevel=0.05,
                         rotation=Matrix.Rotation(lrng.uniform(-0.03, 0.03), 3, "Y"))
                count += 1
        # Second tier lying across on top, fewer bales, centred.
        n_top = load["count"] - count
        tier_y = floor_y + bh + (bw - 0.03) / 2
        zt0 = -(n_top * bd) / 2 + bd / 2
        for k in range(max(0, n_top)):
            c = (lrng.uniform(-0.03, 0.03), tier_y, zt0 + k * bd)
            body.box(c, (bh, bw - 0.03, bd - 0.03), "load", bevel=0.05,
                     rotation=Matrix.Rotation(lrng.uniform(-0.04, 0.04), 3, "Y"))
        top = tier_y + bw / 2
        # Two ropes over the load, tied down to the solebars.
        for z in (-inner_l * 0.28, inner_l * 0.28):
            pts = [(-W / 2 - 0.02, sole_y + 0.05, z), (-W / 2 + 0.05, floor_y + side_h, z),
                   (-bh / 2 - 0.02, top - 0.12, z), (0, top + 0.012, z), (bh / 2 + 0.02, top - 0.12, z),
                   (W / 2 - 0.05, floor_y + side_h, z), (W / 2 + 0.02, sole_y + 0.05, z)]
            body.tube(pts, 0.012, 5, "rope", smooth=True)
    elif kind == "grain":
        sw, sl, sh = load["sack"]  # across, along, thickness lying down
        courses = load["courses"]
        for c in range(courses):
            shrink = c * load.get("crownStep", 0.0)
            nx = max(1, int((inner_w - 2 * shrink) // sw))
            nz = max(1, int((inner_l - 2 * shrink) // sl))
            x0 = -(nx * sw) / 2 + sw / 2
            z0 = -(nz * sl) / 2 + sl / 2 + (sl / 2 if c % 2 else 0) * (1 if nz * sl + sl / 2 < inner_l else 0)
            y = floor_y + sh * (c + 0.5)
            for i in range(nx):
                for j in range(nz):
                    centre = (x0 + i * sw + lrng.uniform(-0.03, 0.03), y, z0 + j * sl + lrng.uniform(-0.04, 0.04))
                    body.ellipsoid(centre, (sw / 2 - 0.01, sh / 2 + 0.02, sl / 2 - 0.01), 7, 4, "load", smooth=True,
                                   rotation=Matrix.Rotation(lrng.uniform(-0.12, 0.12), 3, "Y"))
        top = floor_y + sh * courses
    elif kind == "coal":
        heap = load["heapHeight"]
        n = 9
        grid = []
        for i in range(n):
            row = []
            u = i / (n - 1)
            for j in range(n):
                v = j / (n - 1)
                hump = math.sin(math.pi * u) * math.sin(math.pi * v)
                y = floor_y + side_h * 0.75 + heap * hump + lrng.uniform(-0.04, 0.04) * hump
                row.append(((u - 0.5) * inner_w, y, (v - 0.5) * inner_l))
            grid.append(row)
        body.sheet(grid, 0.05, "load", smooth=False)
        body.box((0, floor_y + side_h * 0.37, 0), (inner_w, side_h * 0.74, inner_l), "load")
        top = floor_y + side_h * 0.75 + heap

    objs = [body.to_object()]
    for i, z in enumerate(axle_z):
        ws = wheelset(f"axle_{i}", mats, hg, R, d["wheelTread"], d["spokes"], "iron", "iron", seed=1930 + i,
                      segments=d.get("wheelSegments", 20))
        objs.append(placed(ws, (0, R, z)))
    lift_to_flange(objs)
    return objs
