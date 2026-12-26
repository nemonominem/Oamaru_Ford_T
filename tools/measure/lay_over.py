"""Lays the game's drawing of a thing over the photograph it is measured on (C-203). Needs numpy and Pillow.

    python3 tools/measure/lay_over.py photograph.jpg game.png sheet.jpg ["title"]

`game.png` is drawn by tools/visual/vehiclebench through the camera that camera.py found (`solved=`), with the ground and sky in one plain
colour. Sheet: the photograph; the photograph with the game's outlines in red; the game. Where the red lines leave the photograph's edges,
the game is wrong. Photographs without a free licence, and sheets made from them, stay out of this public repository.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


def lay_over(photo, game, title=""):
    photo = photo.convert("RGB")
    k = max(1, round(900 / photo.width))
    photo = photo.resize((photo.width * k, photo.height * k), Image.LANCZOS)
    game = game.convert("RGB").resize(photo.size, Image.LANCZOS)
    g = np.asarray(game.filter(ImageFilter.GaussianBlur(1)), np.int16)
    step = np.maximum(np.abs(np.diff(g, axis=1, append=g[:, -1:])).max(-1), np.abs(np.diff(g, axis=0, append=g[-1:])).max(-1))
    line = Image.fromarray(((step > 14) * 255).astype(np.uint8))
    pale = Image.blend(photo, Image.new("RGB", photo.size, "white"), 0.25)
    pale.paste((225, 20, 20), mask=line)
    w, h = photo.size
    sheet = Image.new("RGB", (w * 3 + 40, h + 70), "white")
    d = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(30)
    for i, (im, text) in enumerate([(photo, "Photograph"), (pale, "The game's outlines on it, in red"), (game, "The game, same camera")]):
        sheet.paste(im, (i * (w + 20), 70))
        d.text((i * (w + 20) + 8, 18), f"{title}: {text}" if i == 0 and title else text, "black", font=font)
    return sheet


if __name__ == "__main__":
    lay_over(Image.open(sys.argv[1]), Image.open(sys.argv[2]), " ".join(sys.argv[4:])).save(sys.argv[3], quality=88)
