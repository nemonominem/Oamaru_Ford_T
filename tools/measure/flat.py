"""Pictures of flat things made straight, in fractions of the thing's own main width (README.md).

A record (tools/measure/<id>.json) says what is measured. Its flat parts are seen in `views`, each placed in one of three ways:
  corners   four picture points of a rectangle whose size is known: any picture
  points    four or more picture points whose places another view has measured already: an old photograph taken along the street
  camera    focal length and pitch are known (Street View): two points of one level line give the turn, two known places the scale
All end in one 3 x 3 matrix from picture points to (u, v): u to the right, v up from the ground, 1 = the main width.
"""
import json
import math
import pathlib

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


def load(id_):
    return json.loads((HERE / f"{id_}.json").read_text(encoding="utf-8"))


def _homography(src, dst):
    # Both sides near 1, or the least squares weigh the products of large numbers.
    big = np.diag([1 / np.abs(src).max()] * 2 + [1])
    rows = []
    for (x, y), (u, v) in zip(np.asarray(src, float) * big[0, 0], dst):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y, -u])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y, -v])
    h = np.linalg.svd(np.array(rows, float))[2][-1].reshape(3, 3) @ big
    return h / h[2, 2]


def _from_corners(view):
    u, v = view.get("at", [0, 0])
    w, h = view["w"], view["h"]
    return _homography(view["corners"], [(u, v), (u + w, v), (u + w, v + h), (u, v + h)])


def _turn(a, b):
    """How far the camera is turned from square to the wall, if two sight lines meet one level line of it."""
    turn = math.atan2(b[1] * a[2] - a[1] * b[2], a[1] * b[0] - b[1] * a[0])
    # The wall lies before the camera, not behind it.
    return (turn + math.pi / 2) % math.pi - math.pi / 2


def _from_camera(view):
    w, h = view["size"]
    f, pitch = view["camera"]["focal"], math.radians(view["camera"]["pitch"])
    centre = np.array([[1, 0, -w / 2], [0, -1, h / 2], [0, 0, f]], float)
    tilt = np.array([[1, 0, 0], [0, math.cos(pitch), math.sin(pitch)], [0, -math.sin(pitch), math.cos(pitch)]])
    upright = tilt @ centre
    turn = math.radians(view["camera"]["turn"]) if "turn" in view["camera"] else _turn(*(upright @ [*p, 1] for p in view["level"]))
    wall = np.array([[math.cos(turn), 0, -math.sin(turn)], [0, 1, 0], [math.sin(turn), 0, math.cos(turn)]]) @ upright
    (p, (u0, v0)), (q, (u1, _)) = view["places"]
    p, q = (apply(wall, *at) for at in (p, q))
    s = (u1 - u0) / (q[0] - p[0])
    return np.array([[s, 0, u0 - s * p[0]], [0, s, v0 - s * p[1]], [0, 0, 1]]) @ wall


def matrix(view):
    if "points" in view:
        return _homography(*zip(*view["points"]))
    return _from_corners(view) if "corners" in view else _from_camera(view)


def apply(m, x, y):
    a = m @ [x, y, 1]
    return a[0] / a[2], a[1] / a[2]


def find_picture(view, pictures):
    """A picture of ours lies in the repository; one we may not store is given by --pictures and the name in `file`."""
    for base in [HERE.parent.parent, *([pathlib.Path(pictures)] if pictures else [])]:
        path = base / view["file"]
        if path.is_file():
            return path
    raise SystemExit(f"no picture {view['file']}: fetch it from {view.get('link', 'its source')} and name its folder with --pictures")


def straighten(record, pictures, scale, box):
    """All views laid on one sheet, `scale` points to the main width, showing the box u0, v0, u1, v1."""
    from PIL import Image

    u0, v0, u1, v1 = box
    w, h = round((u1 - u0) * scale), round((v1 - v0) * scale)
    sheet = Image.new("RGB", (w, h), (120, 120, 120))
    to_uv = np.array([[1 / scale, 0, u0], [0, -1 / scale, v1], [0, 0, 1]])
    for view in record["views"]:
        back = np.linalg.inv(matrix(view)) @ to_uv
        back /= back[2, 2]
        picture = Image.open(find_picture(view, pictures)).convert("RGB")
        if picture.size != tuple(view["size"]):
            raise SystemExit(f"{view['file']} is {picture.size}, the record was measured on {view['size']}")
        flat = picture.transform((w, h), Image.PERSPECTIVE, back.flatten()[:8], Image.BICUBIC, fillcolor=(120, 120, 120))
        c0, d0, c1, d1 = view.get("shows", box)
        part = [round((max(c0, u0) - u0) * scale), round((v1 - min(d1, v1)) * scale), round((min(c1, u1) - u0) * scale), round((v1 - max(d0, v0)) * scale)]
        if part[2] > part[0] and part[3] > part[1]:
            sheet.paste(flat.crop(part), part[:2])
    return sheet


def draw_grid(sheet, scale, box, step=0.05):
    from PIL import ImageDraw

    pen = ImageDraw.Draw(sheet)
    u0, v0, u1, v1 = box
    for i in range(math.ceil(u0 / step), math.floor(u1 / step) + 1):
        x = (i * step - u0) * scale
        pen.line([x, 0, x, sheet.height], fill=(255, 0, 0) if i % 2 == 0 else (255, 170, 0))
        pen.text((x + 2, 2), f"{i * step:.2f}", fill=(255, 0, 0))
    for i in range(math.ceil(v0 / step), math.floor(v1 / step) + 1):
        y = (v1 - i * step) * scale
        pen.line([0, y, sheet.width, y], fill=(0, 90, 255) if i % 2 == 0 else (0, 200, 255))
        pen.text((2, y + 1), f"{i * step:.2f}", fill=(0, 0, 255))


def draw_marks(sheet, marks, scale, box, colour):
    from PIL import ImageDraw

    pen = ImageDraw.Draw(sheet)
    for a, b, c, d in marks.values():
        pen.rectangle([(a - box[0]) * scale, (box[3] - d) * scale, (c - box[0]) * scale, (box[3] - b) * scale], outline=colour, width=2)


def box_of(text, record):
    if text:
        return [float(n) for n in text.split(",")]
    return record.get("box", [-0.03, -0.03, 1.03, 0.75])
