"""What is modelled and added to a generated figure whose colours are a picture: more surface, and a strip of picture for it (C-173).

A strip on top of the figure's own picture holds, side by side, a length of tartan and a row of patches (Strip). Parts then only name the
patch they wear. Everything stays one mesh with one picture, so a plaid and a set of pipes cost the game no draw and no texture.
"""

from __future__ import annotations

import math
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from . import rig


def _rgb(hex_colour: str) -> np.ndarray:
    return np.array([int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def tartan(wide: int, high: int, mm: float, sett: dict) -> np.ndarray:
    """high x wide x 3. sett["threads"] = [[colour, millimetres], ...] from the middle of one band to the middle of another; it is woven there and
    back again, the same across and along, and where two colours cross half of each is seen, as in a twill."""
    colours = {k: _rgb(v) for k, v in sett["colours"].items()}
    ends = np.cumsum([t[1] for t in sett["threads"]])
    names = [t[0] for t in sett["threads"]]

    def threads(count):
        fine = 8  # samples to a dot, so that a thread thinner than a dot still tints it
        at = (np.arange(count * fine) + 0.5) / fine * mm % (2 * ends[-1])
        at = np.where(at > ends[-1], 2 * ends[-1] - at, at)
        row = np.stack([colours[n] for n in names])[np.minimum(np.searchsorted(ends, at), len(names) - 1)]
        return row.reshape(count, fine, 3).mean(1)

    warp, weft = threads(wide), threads(high)
    rng = np.random.default_rng(1914)
    weave = 0.5 + 0.10 * np.where((np.add.outer(np.arange(high), np.arange(wide)) % 4) < 2, 1, -1)[..., None]
    cloth = warp[None] * weave + weft[:, None] * (1 - weave)
    return np.clip(cloth * (1 + 0.05 * rng.standard_normal((high, wide, 1))), 0, 1).astype(np.float32)


def brooch(size: int) -> np.ndarray:
    """A round plaid brooch of silver: a rim, a ring of worked knots, a dome with a stone."""
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    r, a = np.hypot(x, y), np.arctan2(y, x)
    light = 0.52 + 0.20 * np.clip((y - 0.6 * x) / np.maximum(r, 0.2), -1, 1) * np.sin(np.clip(r, 0, 1) * math.pi * 3)
    light += np.where((r > 0.52) & (r < 0.84), 0.13 * np.sign(np.sin(a * 16)) * np.sin((r - 0.52) / 0.32 * math.pi), 0)
    light = np.where(np.abs(r - 0.5) < 0.03, 0.22, np.where(np.abs(r - 0.87) < 0.025, 0.25, light))
    out = np.repeat(light[..., None], 3, 2) * np.array([1.0, 0.99, 0.95])
    out[r < 0.2] = np.array([0.36, 0.20, 0.07]) * (1.1 + 0.8 * (y - x)[r < 0.2])[:, None]
    return np.clip(out, 0, 1).astype(np.float32)


class Strip:
    HIGH = 256
    PATCH = 64

    def __init__(self, figure_wide: int, sett: dict, patches: dict[str, str], cloth_share: float = 0.6875):
        """`patches`: {name: colour}. The brooch has a patch of its own size."""
        self.wide = figure_wide
        self.cloth = int(figure_wide * cloth_share)
        self.mm = sett["mmPerDot"]
        self.pixels = np.zeros((self.HIGH, figure_wide, 3), np.float32)
        self.pixels[:, :self.cloth] = tartan(self.cloth, self.HIGH, self.mm, sett)
        x = self.cloth
        self.pixels[:128, x:x + 128] = brooch(128)
        self.at = {"brooch": (x + 64, 64, 60)}
        rng = np.random.default_rng(7)
        for n, (name, colour) in enumerate(patches.items()):
            col, row = divmod(n, 2)
            cx, cy = x + (col % 5) * self.PATCH, 128 + row * self.PATCH
            assert cx + self.PATCH <= figure_wide, "the strip has no room for more patches"
            grain = 1 + 0.06 * np.repeat(rng.standard_normal((1, self.PATCH, 1)), self.PATCH, 0)
            self.pixels[cy:cy + self.PATCH, cx:cx + self.PATCH] = np.clip(_rgb(colour) * grain, 0, 1)
            self.at[name] = (cx + self.PATCH / 2, cy + self.PATCH / 2, self.PATCH / 2 - 6)

    def join(self, obj) -> None:
        """Puts the strip on top of the figure's picture and moves the figure's own places in it down."""
        node = next(n for n in obj.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image)
        w, high = node.image.size
        assert w == self.wide
        old = np.empty(w * high * 4, np.float32)
        node.image.pixels.foreach_get(old)
        strip = np.ones((self.HIGH, w, 4), np.float32)
        strip[..., :3] = self.pixels
        new = bpy.data.images.new("cloth", w, high + self.HIGH)
        new.pixels.foreach_set(np.concatenate([old.reshape(high, w, 4), strip]).ravel())
        path = Path(tempfile.mkdtemp()) / "picture.jpg"
        new.file_format = "JPEG"
        new.save(filepath=str(path), quality=85)
        bpy.data.images.remove(new)
        joined = bpy.data.images.load(str(path))
        joined.pack()
        mat = obj.data.materials[0].copy()  # whoever keeps the source keeps its picture too (figure_stamp.py)
        obj.data.materials[0] = mat
        next(n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE").image = joined
        self.high, self.below = high + self.HIGH, high
        for corner in obj.data.uv_layers.active.data:
            corner.uv.y *= high / self.high

    def patch(self, name: str, x: float = 0.0, y: float = 0.0) -> tuple[float, float]:
        """A place in a patch, x and y from -1 to 1."""
        cx, cy, half = self.at[name]
        return (cx + x * half) / self.wide, (self.below + cy + y * half) / self.high

    def tartan(self, along_m: float, across_m: float) -> tuple[float, float]:
        """A place in the cloth, in metres from its corner."""
        x = min(self.cloth - 3, max(2, along_m * 1000 / self.mm))
        return x / self.wide, (self.below + min(self.HIGH - 3, max(2, across_m * 1000 / self.mm))) / self.high


class Parts:
    """Gathers new surface and its weights, and adds it to the figure in one go."""

    def __init__(self):
        self.verts: list[tuple[Vector, dict]] = []
        self.faces: list[tuple[tuple, tuple]] = []  # vertex numbers, places in the picture

    def grid(self, rows: list[list[Vector]], uv, weigh, closed: bool = False, both_sides: bool = False) -> None:
        """uv(i, j) and weigh(p, i, j) for row i, column j. Seen from the side on which the rows run down and the columns to the right; `both_sides`
        gives it a back of its own."""
        for back in ((False, True) if both_sides else (False,)):
            first, cols = len(self.verts), len(rows[0])
            for i, row in enumerate(rows):
                self.verts += [(p, weigh(p, i, j)) for j, p in enumerate(row)]
            for i in range(len(rows) - 1):
                for j in range(cols if closed else cols - 1):
                    a, b, c, d = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
                    pts = [first + r * cols + k % cols for r, k in (a, b, c, d)]
                    p = [self.verts[n][0] for n in pts]
                    split = ((0, 1, 2), (0, 2, 3)) if (p[0] - p[2]).length < (p[1] - p[3]).length else ((0, 1, 3), (1, 2, 3))
                    for tri in split:
                        tri = tri[::-1] if back else tri
                        if len({pts[k] for k in tri}) == 3:
                            self.faces.append((tuple(pts[k] for k in tri), tuple(uv(*(a, b, c, d)[k]) for k in tri)))

    def turned(self, path: list[tuple[Vector, float, str]], sides: int, strip: Strip, weigh, shut: bool = True) -> None:
        """A turned piece of wood or a pipe: rounds of a radius along a line, each wearing the patch named with it down to the next one."""
        places = [p for p, _, _ in path]
        across = None
        rows = []
        for i, (p, r, _) in enumerate(path):
            way = (places[min(i + 1, len(places) - 1)] - places[max(i - 1, 0)]).normalized()
            across = (across or way.orthogonal()) - way * (across or way.orthogonal()).dot(way)
            across.normalize()
            up = way.cross(across)
            rows.append([p + (across * math.cos(t) + up * math.sin(t)) * r for t in (2 * math.pi * k / sides for k in range(sides))])
        for i in range(len(path) - 1):
            name = path[i][2]
            self.grid([rows[i + 1], rows[i]], lambda r, k, name=name: strip.patch(name, -0.8 + 1.6 * abs(((2 * k / sides) % 2) - 1), 0.8 - 1.6 * r),
                      lambda p, r, k, i=i: weigh(places[i + 1 - r]), closed=True)
        if shut:
            for end, ring in ((0, rows[0]), (-1, rows[-1])):
                if path[end][1] > 1e-4:
                    mid = [places[end]] * sides
                    name = path[end][2]
                    self.grid([ring, mid] if end == 0 else [mid, ring], lambda r, k, name=name: strip.patch(name, 0, 0), lambda p, r, k, end=end: weigh(places[end]), closed=True)

    def add_to(self, obj) -> int:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        old, uv = len(bm.verts), bm.loops.layers.uv.active
        made = [bm.verts.new(rig.g2b(p)) for p, _ in self.verts]
        used = set()
        for corners, places in self.faces:
            f = bm.faces.new([made[i] for i in corners])
            f.smooth, f.material_index = True, 0
            used.update(corners)
            for loop, at in zip(f.loops, places):
                loop[uv].uv = at
        bm.normal_update()
        bm.verts.index_update()
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
        for n, (_, shares) in enumerate(self.verts):
            for name, w in shares.items():
                if w > 1e-4:
                    (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([old + n], w, "REPLACE")
        return len(self.faces)
