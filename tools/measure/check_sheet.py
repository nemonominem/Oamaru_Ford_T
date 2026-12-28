#!/usr/bin/env python3
"""The sheet Gilles judges, made by command and not by taste (handover/mistral-new-town/SHEETS.md, STANDARDS.md §7).

  front   a measured front: photograph, game from the same stand, both laid over, red lines with the measured and the built size
    npx tsx tools/measure/built.mts front <id> > built.json
    python3 tools/measure/check_sheet.py front built.json --view <view> --game game.jpg [--before old.jpg] [--pictures folder] --ref REF-000 --out sheet.jpg
  plan    the layout: the plan of 1911 in red, what the game has now filled, every distance off
    npx tsx tools/measure/built.mts plan > built.json
    python3 tools/measure/check_sheet.py plan built.json --expect thames,bank-nsw [--before old.json] --ref REF-030 --out sheet.jpg
  views   pictures of the game before and after, with what changed marked, and a reference beside them
    python3 tools/measure/check_sheet.py views --before a.png b.png --after c.png d.png [--photo p.jpg] [--same] --ref REF-000 --out sheet.jpg

Every sheet: --title, --guess "..." (once for each guess), --open "..." (once for each difference that is left and why).
Written across the top: PASS, or FAIL and why. Exit code 1 on FAIL: such a sheet is not shown, the fault is mended first.
A sheet with a photograph we may not publish stays out of this repository (STANDARDS.md §6).
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

import flat

# What counts as right. Shares are of the front's main width.
FRONT_SHARE = 0.02
PLACE_M = 1.0
SIZE_SHARE = 0.02
SIZE_M = 0.3
CHANGED_PIXEL = 24
RED, BLUE, GREEN, INK, PALE = (214, 30, 30), (20, 90, 220), (20, 130, 60), (30, 30, 30), (120, 120, 120)
WIDE = 2400
GAP = 24


def font(size):
    return ImageFont.load_default(size)


def wrapped(pen, text, size, wide):
    lines, line = [], ""
    for word in text.split():
        longer = f"{line} {word}".strip()
        if line and pen.textlength(longer, font=font(size)) > wide:
            lines.append(line)
            line = word
        else:
            line = longer
    return [*lines, line]


def label(pen, x, y, text, colour, size=20):
    box = pen.textbbox((x, y), text, font=font(size))
    pen.rectangle([box[0] - 3, box[1] - 2, box[2] + 3, box[3] + 2], fill="white")
    pen.text((x, y), text, fill=colour, font=font(size))


def table(rows, head, wide, size=20):
    """Rows of (cells, wrong), the wrong ones red."""
    high = size + 10
    image = Image.new("RGB", (wide, high * (len(rows) + 1) + 8), "white")
    pen = ImageDraw.Draw(image)
    at = [round(wide * sum(w for _, w in head[:i])) for i in range(len(head))]
    for x, (name, _) in zip(at, head):
        pen.text((x + 6, 4), name, fill=PALE, font=font(size))
    for i, (cells, wrong) in enumerate(rows):
        for x, cell in zip(at, cells):
            pen.text((x + 6, 4 + (i + 1) * high), cell, fill=RED if wrong else INK, font=font(size))
    return image


def sheet(a, panels, faults, tables=(), passed="PASS"):
    """Panels are rows of (caption, picture); each row is laid out over the whole width."""
    blank = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    verdict = passed if not faults else "FAIL, not to be shown: " + "; ".join(faults[:6]) + (f" and {len(faults) - 6} more" if len(faults) > 6 else "")
    texts = [(a.title, 38, INK), (verdict, 28, RED if faults else GREEN if passed == "PASS" else INK), (f"Reference: {a.ref}", 22, INK)]
    texts += [(f"Guess: {g}", 22, BLUE) for g in a.guess] or [("Guesses: none named", 22, BLUE)]
    texts += [(f"Still different: {o}", 22, RED) for o in a.open]
    lines = [(line, size, colour) for text, size, colour in texts for line in wrapped(blank, text, size, WIDE - 2 * GAP)]
    laid, y = [], GAP + sum(size + 12 for _, size, _ in lines) + GAP
    for row in panels:
        shares = [p.width / p.height for _, p in row]
        high = min(1500, round((WIDE - GAP * (len(row) + 1)) / sum(shares)))
        x = GAP
        for (caption, picture), share in zip(row, shares):
            laid.append((x, y, caption, picture.convert("RGB").resize((round(high * share), high), Image.LANCZOS)))
            x += round(high * share) + GAP
        y += high + 34 + GAP
    for t in tables:
        laid.append((GAP, y - 34, "", t))
        y += t.height + GAP
    out = Image.new("RGB", (WIDE, y), "white")
    pen = ImageDraw.Draw(out)
    top = GAP
    for line, size, colour in lines:
        pen.text((GAP, top), line, fill=colour, font=font(size))
        top += size + 12
    for x, at, caption, picture in laid:
        pen.text((x, at), caption, fill=INK, font=font(24))
        out.paste(picture, (x, at + 34))
    out.save(a.out, quality=88)
    print(f"{a.out} {out.size[0]}x{out.size[1]} {verdict}")
    raise SystemExit(1 if faults else 0)


def front(a):
    built = json.load(open(a.built, encoding="utf-8"))
    record = flat.load(a.record or built["id"])
    view = next((v for v in record["views"] if v["name"] == a.view), None)
    if not view:
        raise SystemExit(f"no view {a.view}; there are {[v['name'] for v in record['views']]}")
    photo = Image.open(flat.find_picture(view, a.pictures)).convert("RGB")
    if photo.size != tuple(view["size"]):
        raise SystemExit(f"the photograph is {photo.size}, the record was measured on {view['size']}")
    game = Image.open(a.game).convert("RGB")
    if abs(game.width / game.height - photo.width / photo.height) > 0.01:
        raise SystemExit(f"the game picture is {game.size}, no picture from the photograph's own stand: make it with tools/visual/frontviews.mjs")
    game = game.resize(photo.size, Image.LANCZOS)
    back = np.linalg.inv(flat.matrix(view))
    along, up, away = flat.stand(view) if "camera" in view else (0, 0, math.inf)

    def on_photo(box, behind):
        """A box of the record as a four-sided figure on the photograph; what lies back in the wall is moved as the eye sees it."""
        near = away / (away + behind) if math.isfinite(away) else 1
        u0, v0, u1, v1 = box
        return [flat.apply(back, along + (u - along) * near, up + (v - up) * near) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]

    unit = built["unitM"]
    faults, rows, lined = [], [], photo.copy()
    pen = ImageDraw.Draw(lined)
    thick = max(2, photo.width // 700)
    tell = []
    for r in built["rows"]:
        pen.polygon(on_photo(r["measured"], r["behind"]), outline=RED, width=thick)
        if not r["built"]:
            faults.append(f"{r['name']} is measured and not built")
            rows.append((math.inf, ([r["name"], "", "not built", "", ""], True)))
            continue
        pen.polygon(on_photo(r["built"], r["behind"]), outline=BLUE, width=max(1, thick // 2))
        off = max(abs(m - b) for m, b in zip(r["measured"], r["built"]))
        if off > FRONT_SHARE:
            faults.append(f"{r['name']} {off * 100:.1f} % off")
        (mw, mh), (bw, bh) = (((b[2] - b[0]) * unit, (b[3] - b[1]) * unit) for b in (r["measured"], r["built"]))
        rows.append((off, ([r["name"], f"{mw:.2f} x {mh:.2f} m", f"{bw:.2f} x {bh:.2f} m", f"{(bw - mw) * 100:+.0f} x {(bh - mh) * 100:+.0f} cm", f"{off * 100:.1f} %"], off > FRONT_SHARE)))
        tell.append((off, r, mw, bw))
    # Every box carries its number in the table; the sizes are written out for the widest part and the three worst.
    order = [name for _, ((name, *_), _) in sorted(rows, key=lambda r: -r[0])]
    size = max(18, photo.width // 90)
    spelt = {t[1]["name"] for t in [max(tell, key=lambda t: t[2]), *sorted(tell, key=lambda t: -t[0])[:3]]}
    for off, r, mw, bw in tell:
        x, y = on_photo(r["measured"], r["behind"])[0]
        number = str(order.index(r["name"]) + 1)
        label(pen, x + 4, y - size - 4, f"{number}: {mw:.2f} m, built {bw:.2f}" if r["name"] in spelt else number, RED, size)
    panels = [[("Photograph", photo), ("Game, from the photograph's own stand", game)], [("Both, half and half", Image.blend(photo, game, 0.5)), ("Red: measured. Blue: built", lined)]]
    if a.before:
        old = Image.open(a.before).convert("RGB").resize(photo.size, Image.LANCZOS)
        panels.append([("Game before this change", old), ("Game now", game)])
    rows = [([f"{i + 1}  {name}", *cells], wrong) for i, (_, ((name, *cells), wrong)) in enumerate(sorted(rows, key=lambda r: -r[0]))]
    head = [("part, worst first", 0.3), ("measured, wide x high", 0.21), ("built", 0.21), ("difference", 0.16), ("worst edge, share of the front", 0.12)]
    sheet(a, panels, faults, [table(rows, head, WIDE - 2 * GAP)])


def plan(a):
    built = json.load(open(a.built, encoding="utf-8"))
    expect = [e for e in a.expect.split(",") if e]
    plots, streets = ({q["id"]: q for q in built[k]} for k in ("plots", "streets"))
    unknown = [e for e in expect if e not in plots and e not in streets]
    if unknown:
        raise SystemExit(f"neither a plot nor a street of the plan: {unknown}")

    def outside(p, box):
        """Metres from a point to a four-sided figure, 0 inside."""
        turns, far = [], math.inf
        for (ax, az), (bx, bz) in zip(box, box[1:] + box[:1]):
            dx, dz = bx - ax, bz - az
            turns.append(dx * (p[1] - az) - dz * (p[0] - ax))
            t = min(1, max(0, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz or 1)))
            far = min(far, math.hypot(p[0] - ax - t * dx, p[1] - az - t * dz))
        return 0 if all(t >= 0 for t in turns) or all(t <= 0 for t in turns) else far

    faults, rows = [], []
    have = {b["id"]: b for b in built["built"]}
    for e in expect:
        if e in streets:
            line, allowed = streets[e]["line"], streets[e]["allowedM"]
            steps = [(a0 + (b0 - a0) * t / 20, a1 + (b1 - a1) * t / 20) for (a0, a1), (b0, b1) in zip(line, line[1:]) for t in range(21)]
            off = max(min(outside(p, r["box"]) for r in built["roads"]) for p in steps)
            wrong = off > allowed
            rows.append(([f"{e} (street)", "", "", f"{off:.1f} m off the road", f"{allowed:g} m allowed"], wrong))
        elif e not in have:
            wrong = True
            rows.append(([e, f"{plots[e]['widthM']:.1f} x {plots[e]['deepM']:.1f} m", "not built", "", ""], True))
        else:
            p, b = plots[e], have[e]
            off = math.dist(p["at"], b["at"])
            dw, dd = b["widthM"] - p["widthM"], b["deepM"] - p["deepM"]
            wrong = off > PLACE_M or not b["measured"] and (abs(dw) > max(SIZE_M, SIZE_SHARE * p["widthM"]) or abs(dd) > max(1.5, 0.1 * p["deepM"]))
            rows.append(([e, f"{p['widthM']:.1f} x {p['deepM']:.1f} m", f"{b['widthM']:.1f} x {b['deepM']:.1f} m", f"{dw:+.1f} x {dd:+.1f} m", f"{off:.1f} m off its place" + (", size by photograph" if b["measured"] else "")], wrong))
        if wrong:
            faults.append(f"{e}: {rows[-1][0][4] or rows[-1][0][2]}" if e not in streets else f"{e}: {rows[-1][0][3]}")

    def drawn(now):
        points = [p for q in [*built["plots"], *built["built"], *now["built"]] for p in q["box"]] + [p for s in built["streets"] for p in s["line"]]
        (x0, x1), (z0, z1) = ((min(c) - 12, max(c) + 12) for c in zip(*points))
        scale = 2600 / (z1 - z0)
        at = lambda p: ((p[0] - x0) * scale, (p[1] - z0) * scale)
        image = Image.new("RGB", (round((x1 - x0) * scale), 2600), (246, 243, 236))
        pen = ImageDraw.Draw(image)
        for r in now["roads"]:
            pen.polygon([at(p) for p in r["box"]], fill=(216, 203, 176))
        for line in built["creek"]:
            pen.line([at(p) for p in line], fill=(111, 168, 201), width=round(7 * scale))
        for b in now["built"]:
            pen.polygon([at(p) for p in b["box"]], fill=(150, 150, 150), outline=INK)
        pen.line([at(p) for p in built["railway"]], fill=INK, width=4)
        for s in built["streets"]:
            pen.line([at(p) for p in s["line"]], fill=RED, width=3)
        for q in built["plots"]:
            pen.polygon([at(p) for p in q["box"]], outline=RED, width=4 if q["id"] in expect else 2)
        for e in expect:
            if e in plots:
                x, y = at(plots[e]["at"])
                label(pen, x + 8, y - 12, e, RED, 26)
                if e in have and math.dist(plots[e]["at"], have[e]["at"]) > PLACE_M:
                    pen.line([at(plots[e]["at"]), at(have[e]["at"])], fill=BLUE, width=4)
        return image

    row = [("Red: plan of 1911. Grey and sand: the game now. Blue: how far off", drawn(built))]
    if a.before:
        row.insert(0, ("The game before this change", drawn(json.load(open(a.before, encoding="utf-8")))))
    if a.photo:
        row.append(("The plan itself", ImageOps.exif_transpose(Image.open(a.photo))))
    head = [("plot or street", 0.24), ("plan, wide x deep", 0.18), ("built", 0.18), ("difference", 0.2), ("place", 0.2)]
    sheet(a, [row], faults, [table(rows, head, WIDE - 2 * GAP)])


def views(a):
    if len(a.before or []) != len(a.after):
        raise SystemExit("as many pictures before as after, in the same order")
    panels, faults = [], []
    if a.photo:
        panels.append([("Reference", ImageOps.exif_transpose(Image.open(a.photo)))])
    for old, new in zip(a.before, a.after):
        b, c = (Image.open(p).convert("RGB") for p in (old, new))
        if b.size != c.size:
            raise SystemExit(f"{old} is {b.size}, {new} is {c.size}: not the same camera")
        worst = np.asarray(ImageChops.difference(b, c)).max(axis=2)
        changed = int((worst > (0 if a.same else CHANGED_PIXEL)).sum())
        if a.same and changed:
            faults.append(f"{new}: {changed} pixels changed, none may")
        if not a.same and not changed:
            faults.append(f"{new}: nothing changed, so the new game was not in the picture")
        marked = Image.blend(c, Image.new("RGB", c.size, "white"), 0.6)
        marked.paste(RED, mask=Image.fromarray(((worst > (0 if a.same else CHANGED_PIXEL)) * 255).astype("uint8")))
        name = Path(new).stem
        panels.append([(f"{name}: before", b), ("After", c), (f"Red: changed, {changed / worst.size * 100:.2f} %", marked)])
    sheet(a, panels, faults, passed="PASS" if a.same else "For the eye: nothing is measured on this sheet")


ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
kinds = ask.add_subparsers(dest="kind", required=True)
for kind in ("front", "plan", "views"):
    k = kinds.add_parser(kind)
    for name in ("--title", "--ref", "--out"):
        k.add_argument(name, required=True)
    k.add_argument("--guess", action="append", default=[])
    k.add_argument("--open", action="append", default=[])
    if kind != "views":
        k.add_argument("built")
        k.add_argument("--before")
    if kind != "front":
        k.add_argument("--photo")
    if kind == "front":
        for name in ("--view", "--game"):
            k.add_argument(name, required=True)
        k.add_argument("--record")
        k.add_argument("--pictures")
    if kind == "plan":
        k.add_argument("--expect", required=True)
    if kind == "views":
        k.add_argument("--before", nargs="+", required=True)
        k.add_argument("--after", nargs="+", required=True)
        k.add_argument("--same", action="store_true", help="the change is meant to show nothing")
a = ask.parse_args()
{"front": front, "plan": plan, "views": views}[a.kind](a)
