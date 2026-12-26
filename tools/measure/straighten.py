#!/usr/bin/env python3
"""Lays the pictures of a record straight and shows them with a grid in fractions, to read measures off (README.md).

  python3 tools/measure/straighten.py <id> --pictures <folder> --out sheet.png [--box u0,v0,u1,v1] [--scale 1600] [--marks] [--plain]
  python3 tools/measure/straighten.py <id> --at <view> x y [x y ...]     picture points as fractions
"""
import argparse

import flat

ask = argparse.ArgumentParser()
ask.add_argument("id")
ask.add_argument("--pictures")
ask.add_argument("--out")
ask.add_argument("--box")
ask.add_argument("--scale", type=float, default=1600)
ask.add_argument("--marks", action="store_true", help="draw the record's marks")
ask.add_argument("--plain", action="store_true", help="no grid")
ask.add_argument("--at", nargs="+")
a = ask.parse_args()
record = flat.load(a.id)
if a.at:
    m = flat.matrix(next(v for v in record["views"] if v["name"] == a.at[0]))
    points = list(map(float, a.at[1:]))
    for x, y in zip(points[::2], points[1::2]):
        print(f"{x:g},{y:g} -> u {flat.apply(m, x, y)[0]:.4f}  v {flat.apply(m, x, y)[1]:.4f}")
if a.out:
    box = flat.box_of(a.box, record)
    sheet = flat.straighten(record, a.pictures, a.scale, box)
    if not a.plain:
        flat.draw_grid(sheet, a.scale, box)
    if a.marks:
        flat.draw_marks(sheet, record["marks"], a.scale, box, (0, 220, 60))
    sheet.save(a.out)
    print(a.out, sheet.size)
