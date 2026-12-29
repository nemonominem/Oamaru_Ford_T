#!/usr/bin/env python3
"""Generate manual street-snapshot targets from PLAN_STREETS and REF-094 only.

No network, no Google Maps Content and no Street View metadata are read. Coordinates
are plan-derived targets for a person using interactive Street View; they are not
panorama positions. Run with .vibe/env python3 (pyproj is required).
"""
import argparse
import math
import re
from functools import lru_cache
from pathlib import Path
from pyproj import Transformer, Geod

ROOT = Path(__file__).resolve().parents[2]
TRANSFORM = Transformer.from_crs(2193, 4326, always_xy=True)
GEOD = Geod(ellps="WGS84")


@lru_cache(maxsize=1)
def anchor():
    """Read the one recorded REF-094 transform; no copied scale, rotation or corner."""
    path = ROOT / "docs/history/streets/thames-itchen-anchor-2026.md"
    text = path.read_text()
    match = re.search(r"real = ([\d.]+) · R\((-?[\d.]+)°\) · plan \+ \(([\d.]+), ([\d.]+)\)", text)
    if not match:
        raise ValueError(f"REF-094 transform not found in {path}")
    scale, rotation_deg, x, y = (float(value) for value in match.groups())
    return scale, rotation_deg, (x, y)

# id, group, place, requested plan point, look-toward plan point
VIEWS = [
    ("thames-ref-north", "core", "Thames Street reference, north", (0, 200), (0, 260)),
    ("thames-ref-south", "core", "Thames Street reference, south", (0, 200), (0, 140)),
    ("itchen-east-west", "core", "Itchen Street east, west along the street", (90, 9.0), (16, 1.2)),
    ("itchen-east-east", "core", "Itchen Street east, east along the street", (90, 9.0), (111, 6.8)),
    ("itchen-west-west", "core", "Itchen Street west, west along the street", (-74, 10), (-137, 25.2)),
    ("itchen-west-east", "core", "Itchen Street west, east along the street", (-74, 10), (-26, -2.4)),
    ("tees-south", "core", "Tees Street, south", (-1, -69.7), (21.6, -241)),
    ("tees-north", "core", "Tees Street, north", (-1, -69.7), (-10.6, -2.2)),
    ("tyne-south", "core", "Tyne Street north segment, south", (114.6, -27.8), (136.2, -187.8)),
    ("tyne-north", "core", "Tyne Street north segment, north", (114.6, -27.8), (110.8, 6.8)),
    ("harbour-south", "core", "Harbour Street, south", (171.6, -110.9), (187.6, -220.2)),
    ("harbour-north", "core", "Harbour Street, north", (171.6, -110.9), (162.7, -47.7)),
    ("wharfe-south", "core", "Wharfe Street, south", (-117.05, -116.95), (-97.1, -259.1)),
    ("wharfe-north", "core", "Wharfe Street, north", (-117.05, -116.95), (-136.6, 25.2)),
    ("wansbeck-east", "core", "Wansbeck Street, east", (102, -231.6), (187.6, -220.2)),
    ("wansbeck-west", "core", "Wansbeck Street, west", (102, -231.6), (21.6, -241)),
    ("thames-itchen-corner-west", "junction", "Thames/Itchen, west back to the corner", (15, 1.1), (0, 0)),
    ("thames-itchen-thames-north", "junction", "Thames/Itchen, north along Thames", (15, 1.1), (0, 200)),
    ("itchen-tees-tees-south", "junction", "Itchen/Tees, south along Tees", (-10.71, -0.99), (-1, -69.7)),
    ("itchen-tees-itchen-east", "junction", "Itchen/Tees, east back toward Thames", (-10.71, -0.99), (0, 0)),
    ("itchen-tyne-tyne-south", "junction", "Itchen/Tyne, south along Tyne", (110.9, 6.8), (114.6, -27.8)),
    ("itchen-tyne-itchen-west", "junction", "Itchen/Tyne, west along Itchen", (110.9, 6.8), (68, 8.3)),
    ("itchen-wharfe-wharfe-south", "junction", "Itchen/Wharfe, south along Wharfe", (-136.59, 25.10), (-117.05, -116.95)),
    ("itchen-wharfe-itchen-east", "junction", "Itchen/Wharfe, east along Itchen", (-136.59, 25.10), (-74, 10)),
    ("tees-wansbeck-tees-north", "junction", "Tees/Wansbeck, north along Tees", (21.6, -241), (-1, -69.7)),
    ("tees-wansbeck-wansbeck-east", "junction", "Tees/Wansbeck, east along Wansbeck", (21.6, -241), (102, -231.6)),
    ("tyne-wansbeck-gap", "junction", "Tyne/Wansbeck, across the measured gap", (144.7, -221.3), (145.3, -225.83)),
    ("tyne-wansbeck-tyne-north", "junction", "Tyne/Wansbeck, north along Tyne", (144.7, -221.3), (136.2, -187.8)),
    ("harbour-wansbeck-harbour-north", "junction", "Harbour/Wansbeck, north along Harbour", (187.6, -220.2), (171.6, -110.9)),
    ("harbour-wansbeck-wansbeck-west", "junction", "Harbour/Wansbeck, west along Wansbeck", (187.6, -220.2), (102, -231.6)),
    ("wharfe-wansbeck-wharfe-north", "junction", "Wharfe/Wansbeck, north along Wharfe", (-97.1, -259.1), (-136.6, 25.2)),
    ("wharfe-wansbeck-wansbeck-east", "junction", "Wharfe/Wansbeck, east along Wansbeck", (-97.1, -259.1), (21.6, -241)),
]


def real(point):
    x, y = point
    scale, rotation_deg, corner = anchor()
    rotation = math.radians(rotation_deg)
    c, s = math.cos(rotation), math.sin(rotation)
    X = corner[0] + scale * (c * x - s * y)
    Y = corner[1] + scale * (s * x + c * y)
    lon, lat = TRANSFORM.transform(X, Y)
    return lat, lon


def heading(from_point, to_point):
    lat1, lon1 = real(from_point)
    lat2, lon2 = real(to_point)
    azimuth, _, _ = GEOD.inv(lon1, lat1, lon2, lat2)
    return azimuth % 360


def sub(a, b):
    return a[0] - b[0], a[1] - b[1]


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1]


def cross(a, b):
    return a[0] * b[1] - a[1] * b[0]


def point_segment_distance(p, a, b):
    r = sub(b, a)
    t = max(0, min(1, dot(sub(p, a), r) / dot(r, r)))
    q = a[0] + t * r[0], a[1] + t * r[1]
    return math.dist(p, q), q


def segment_intersection(a, b, c, d):
    r, s = sub(b, a), sub(d, c)
    denominator = cross(r, s)
    if abs(denominator) < 1e-9:
        return None
    ca = sub(c, a)
    t, u = cross(ca, s) / denominator, cross(ca, r) / denominator
    if -1e-9 <= t <= 1 + 1e-9 and -1e-9 <= u <= 1 + 1e-9:
        return a[0] + t * r[0], a[1] + t * r[1]
    return None


def street_lines():
    text = (ROOT / "src/sim/townPlan.ts").read_text()
    pattern = re.compile(r"\{ id: '([^']+)', name: '([^']+)'.*?line: \[(.*?)\], basis:", re.S)
    result = {}
    for match in pattern.finditer(text):
        sid, _, body = match.groups()
        if sid in result:
            raise ValueError(f"duplicate PLAN_STREETS id {sid}")
        points = [(float(x), float(y)) for x, y in re.findall(r"\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]", body)]
        if len(points) < 2:
            raise ValueError(f"PLAN_STREETS id {sid} has no readable line")
        result[sid] = points
    expected = {"thames", "itchen-east", "itchen-west", "tees", "tyne", "harbour", "wharfe", "wansbeck", "medway", "steward", "wear", "coquet", "severn"}
    missing = expected - result.keys()
    if missing:
        raise ValueError(f"PLAN_STREETS parser missed: {', '.join(sorted(missing))}; check the table format, not just the numbers")
    return result


def segments(points):
    return list(zip(points, points[1:]))


def minimum_gap(a_points, b_points):
    best = (float("inf"), None, None)
    for a, b in segments(a_points):
        for c, d in segments(b_points):
            for i in range(101):
                t = i / 100
                p = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
                distance, q = point_segment_distance(p, c, d)
                if distance < best[0]:
                    best = distance, p, q
    return best


def shared_vertex(a_points, b_points, label):
    hits = []
    for p in a_points:
        for q in b_points:
            if math.dist(p, q) < 1e-9:
                hits.append(p)
    if len(hits) != 1:
        raise ValueError(f"{label}: expected one shared vertex, found {len(hits)}")
    return hits[0]


def build():
    streets = street_lines()
    scale, rotation_deg, corner = anchor()
    tees_gap, tees_projection = point_segment_distance(streets["tees"][0], streets["itchen-west"][0], streets["itchen-west"][1])
    itchen_end, tyne_start = streets["itchen-east"][-1], streets["tyne"][0]
    itchen_tyne_endpoint_gap = math.dist(itchen_end, tyne_start)
    tyne_gap, tyne_point, wansbeck_point = minimum_gap(streets["tyne"], streets["wansbeck"])
    tees_wansbeck = shared_vertex(streets["tees"], streets["wansbeck"], "Tees/Wansbeck")
    harbour_wansbeck = shared_vertex(streets["harbour"], streets["wansbeck"], "Harbour/Wansbeck")
    wharfe_wansbeck = shared_vertex(streets["wharfe"], streets["wansbeck"], "Wharfe/Wansbeck")
    wharfe_itchen = None
    for a, b in segments(streets["wharfe"]):
        for c, d in segments(streets["itchen-west"]):
            wharfe_itchen = segment_intersection(a, b, c, d) or wharfe_itchen
    harbour_crossings = []
    for other in ("tees", "tyne"):
        for a, b in segments(streets["harbour"]):
            for c, d in segments(streets[other]):
                hit = segment_intersection(a, b, c, d)
                if hit:
                    harbour_crossings.append((other, hit))

    out = [
        "# Manual modern-street snapshot targets — plan-derived, 30 Dec 2026",
        "",
        "Made for the game from `PLAN_STREETS` (H-163) and the REF-094 anchor only. **No Google Maps Content, Street View imagery or Street View metadata is read or republished by the generator.** Manual captures remain local project files under the open acceptance in `harden/modern-street-snapshots.json`; modern observations and named guesses for 1914 are not verified historical facts.",
        "",
        "## Method and accuracy",
        "",
        f"Plan metres become NZTM2000 through REF-094 (scale {scale:.5f}, rotation {rotation_deg:.3f} degrees, corner {corner[0]:.1f}, {corner[1]:.1f}), then WGS84 through pyproj EPSG:2193 to EPSG:4326. Headings are true bearings from the requested plan point to the look-toward point, computed with pyproj Geod. Digits are for reproducibility, not accuracy: REF-094 is good to about 0.5 m on fitted streets and about 3 m at unchecked points. An interactive pegman may snap elsewhere; the capturer rotates to the named street and records the actual place, imagery date and copyright shown by the browser.",
        "",
        "Regenerate with `.vibe/env python3 tools/measure/snapshot_targets.py --write docs/history/streets/modern-snapshot-targets-2026.md`; check this file with `.vibe/env python3 tools/measure/snapshot_targets.py --check docs/history/streets/modern-snapshot-targets-2026.md`.",
        "",
        "## Plan connections checked (H-177; plan-table geometry only)",
        "",
        f"- Tees Street starts {tees_gap:.2f} m from Itchen Street west; its projection is plan ({tees_projection[0]:.2f}, {tees_projection[1]:.2f}).",
        f"- Itchen Street east ends {itchen_tyne_endpoint_gap:.2f} m from Tyne Street's start (endpoints {itchen_end[0]:.2f}, {itchen_end[1]:.2f} and {tyne_start[0]:.2f}, {tyne_start[1]:.2f}).",
        f"- Wharfe Street meets Itchen Street west at plan ({wharfe_itchen[0]:.2f}, {wharfe_itchen[1]:.2f}) and Wansbeck Street at its shared vertex ({wharfe_wansbeck[0]:.2f}, {wharfe_wansbeck[1]:.2f}).",
        f"- Tyne Street's south end is {tyne_gap:.2f} m from Wansbeck Street by segmented sampling: Tyne point ({tyne_point[0]:.2f}, {tyne_point[1]:.2f}), nearest Wansbeck point ({wansbeck_point[0]:.2f}, {wansbeck_point[1]:.2f}). No exact junction is asserted.",
        f"- Harbour Street has {len(harbour_crossings)} proper polyline intersections with Tees or Tyne in the table; it is treated as roughly parallel, not as crossing them.",
        f"- Tees/Wansbeck ({tees_wansbeck[0]:.2f}, {tees_wansbeck[1]:.2f}), Harbour/Wansbeck ({harbour_wansbeck[0]:.2f}, {harbour_wansbeck[1]:.2f}) and Wharfe/Wansbeck ({wharfe_wansbeck[0]:.2f}, {wharfe_wansbeck[1]:.2f}) are shared vertices in the table. Real-world and 1914 connections remain unverified.",
        "",
    ]
    for group, title in (("core", "Core width pairs — 16 manual views"), ("junction", "Junction and cross-street pairs — 16 manual views")):
        out += [f"## {title}", "", "| View ID | Place | Requested plan x, y | Requested WGS84 lat, lon | Look toward plan x, y | True heading |", "|---|---|---|---|---|---:|"]
        for vid, view_group, label, point, target in VIEWS:
            if view_group != group:
                continue
            lat, lon = real(point)
            out.append(f"| `{vid}` | {label} | {point[0]:.2f}, {point[1]:.2f} | {lat:.9f}, {lon:.9f} | {target[0]:.2f}, {target[1]:.2f} | {heading(point, target):.1f}° |")
        out.append("")
    out += [
        "## Capture rule",
        "",
        "Capture interactively, one view at a time, with both kerbs and both footpaths in the foreground where present. Save each image and a sidecar naming the view ID, actual place and direction, browser-shown imagery date and copyright, and any obstruction. Inspect every frame before measuring; mark partial or rejected frames and replace them. Do not use bulk API downloads or promote modern measurements to verified 1914 facts.",
        "",
    ]
    return "\n".join(out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", type=Path)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    text = build()
    if args.write:
        args.write.write_text(text)
        print(f"wrote {args.write} ({len(VIEWS)} plan-derived views; no Google content)")
    elif args.check:
        expected = args.check.read_text()
        if expected != text:
            print(f"snapshot targets check FAIL: {args.check} differs from the generator")
            raise SystemExit(1)
        print(f"snapshot targets check PASS: {len(VIEWS)} views; plan-only coordinates and headings")
    else:
        print(text, end="")


if __name__ == "__main__":
    main()
