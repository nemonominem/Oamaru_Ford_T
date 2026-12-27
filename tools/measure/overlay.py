#!/usr/bin/env python3
"""The game's flat view over the straightened photograph at one scale: photograph, game, and both half and half, with the marks (README.md).

  python3 tools/measure/overlay.py <id> <game picture> --pictures <folder> --out sheet.jpg [--box u0,v0,u1,v1] [--game-box u0,v0,u1,v1]

The game picture is taken straight on without perspective and shows exactly --game-box (left out: the same box as the photograph).
"""
import argparse

from PIL import Image, ImageDraw

import flat

ask = argparse.ArgumentParser()
ask.add_argument("id")
ask.add_argument("game")
ask.add_argument("--pictures")
ask.add_argument("--out", required=True)
ask.add_argument("--box")
ask.add_argument("--game-box")
ask.add_argument("--scale", type=float, default=1400)
a = ask.parse_args()
record = flat.load(a.id)
box = flat.box_of(a.box, record)
photo = flat.straighten(record, a.pictures, a.scale, box)
g = flat.box_of(a.game_box, {"box": box})
game = Image.new("RGB", photo.size, (120, 120, 120))
game.paste(
    Image.open(a.game).convert("RGB").resize((round((g[2] - g[0]) * a.scale), round((g[3] - g[1]) * a.scale)), Image.LANCZOS),
    (round((g[0] - box[0]) * a.scale), round((box[3] - g[3]) * a.scale)),
)
both = Image.blend(photo, game, 0.5)
flat.draw_marks(both, record["marks"], a.scale, box, (0, 220, 60))
sheet = Image.new("RGB", (photo.width, photo.height * 3 + 78), "white")
pen = ImageDraw.Draw(sheet)
for i, (name, picture) in enumerate([("photograph, straightened", photo), ("game", game), ("both; green: what was measured", both)]):
    y = i * (photo.height + 26)
    pen.text((8, y + 6), f"{record['id']}: {name}", fill="black", font_size=15)
    sheet.paste(picture, (0, y + 26))
sheet.save(a.out, quality=90)
print(a.out, sheet.size)
