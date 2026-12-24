#!/usr/bin/env python3
"""Paints the foliage atlas: every tree and shrub picture of the game in one file (docs/TECHNICAL.md, section 4.5).

    python3 tools/assets/foliage/build_atlas.py [--sheet out.png]

Reads   sources/cabbage-tree.png, sources/macrocarpa.png (the two painted cards the game began with)
Writes  src/assets/foliage/foliage-atlas.webp and src/sim/foliageCells.ts (where each picture lies in it)

Everything else is drawn here from the numbers in PICTURES, so a tree is changed by changing its row and running this
again. The same seed gives the same picture. Needs Python 3 with Pillow and numpy; nothing is needed to run the game.
"""
import argparse
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
ATLAS = (2048, 1024)
PAD = 6  # clear pixels round every picture, so the smaller mip levels do not mix neighbours
SS = 3  # drawn this many times larger, then reduced

LEAF = {
    # base colours as (r, g, b): dark inside, middle, lit; all well below pure green (MOOD: no uniform green)
    'plane': [(58, 72, 30), (98, 115, 46), (150, 160, 78)],
    'plane-autumn': [(104, 78, 32), (152, 120, 52), (190, 162, 88)],
    'broad': [(38, 54, 27), (70, 90, 40), (116, 132, 66)],
    'broad-autumn': [(90, 66, 32), (134, 104, 50), (170, 142, 78)],
    'pine': [(28, 44, 28), (52, 74, 40), (92, 112, 62)],
    'cypress': [(26, 42, 30), (46, 68, 44), (82, 104, 66)],
    'shrub-dark': [(34, 50, 26), (60, 82, 38), (104, 122, 62)],
    'shrub-olive': [(66, 70, 34), (104, 106, 54), (146, 146, 86)],
    'flax': [(56, 64, 32), (98, 104, 50), (150, 150, 84)],
}
BARK = {
    'plane': [(92, 84, 66), (140, 130, 106), (178, 168, 142)],
    'broad': [(52, 43, 33), (84, 71, 56), (118, 103, 84)],
    'pine': [(52, 39, 30), (84, 64, 48), (118, 94, 72)],
}

# name: (cell x, y, w, h), what to draw, its numbers
PICTURES = {
    'plane-leaf': ((0, 0, 320, 640), 'young', dict(leaf='plane', seed=11, leaves=.94)),
    'plane-autumn': ((320, 0, 320, 640), 'young', dict(leaf='plane-autumn', seed=11, leaves=0.62)),
    'plane-bare': ((640, 0, 320, 640), 'young', dict(leaf=None, seed=11, leaves=0)),
    'cabbage-tree': ((960, 0, 320, 640), 'painted', dict(file='cabbage-tree.png')),
    'pine': ((1280, 0, 448, 640), 'pine', dict(seed=5)),
    'cypress': ((1728, 0, 320, 640), 'cypress', dict(seed=8)),
    'macrocarpa': ((0, 640, 768, 384), 'painted', dict(file='macrocarpa.png')),
    'broadleaf-leaf': ((768, 640, 320, 384), 'broad', dict(leaf='broad', seed=21, leaves=.95)),
    'broadleaf-autumn': ((1088, 640, 320, 384), 'broad', dict(leaf='broad-autumn', seed=21, leaves=0.7)),
    'broadleaf-bare': ((1408, 640, 320, 384), 'broad', dict(leaf=None, seed=21, leaves=0)),
    'native-shrubs': ((1728, 640, 320, 224), 'shrubs', dict(seed=3)),
    'flax': ((1728, 864, 192, 160), 'flax', dict(seed=4)),
    'shade': ((1920, 864, 128, 128), 'shade', dict()),
}


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def tone(ramp, t):
    t = max(0.0, min(1.0, t))
    return mix(ramp[0], ramp[1], t * 2) if t < 0.5 else mix(ramp[1], ramp[2], t * 2 - 1)


class Brush:
    """Draws in units of the finished cell; keeps everything as (depth, call) and paints from the back to the front."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.todo = []

    def poly(self, z, pts, col):
        self.todo.append((z, 'p', [(x * SS, y * SS) for x, y in pts], col + (255,)))

    def limb(self, z, a, b, ra, rb, ramp):
        """A tapering branch, lit from the upper left."""
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        nx, ny = -math.sin(ang), math.cos(ang)
        if nx > 0:
            nx, ny = -nx, -ny
        for k in range(4):
            t0, t1 = 1 - k / 2, 1 - (k + 1) / 2
            quad = [(a[0] + nx * ra * t0, a[1] + ny * ra * t0), (b[0] + nx * rb * t0, b[1] + ny * rb * t0),
                    (b[0] + nx * rb * t1, b[1] + ny * rb * t1), (a[0] + nx * ra * t1, a[1] + ny * ra * t1)]
            self.poly(z + k * 1e-4, quad, tone(ramp, 0.95 - 0.27 * k))

    def done(self):
        for z, _, pts, col in sorted(self.todo, key=lambda r: r[0]):
            self.d.polygon(pts, fill=col)
        return self.im.resize((self.w, self.h), Image.LANCZOS)


def leaf_shape(x, y, size, ang, lobed):
    if lobed:  # a plane leaf: five points
        pts = []
        for k, r in zip(range(10), [1, .45, .86, .42, .62, .30, .62, .42, .86, .45]):
            a = ang + k * math.pi / 5
            pts.append((x + math.cos(a) * r * size, y + math.sin(a) * r * size * 0.86))
        return pts
    ca, sa = math.cos(ang), math.sin(ang)
    return [(x + ca * u * size - sa * v * size, y + sa * u * size + ca * v * size)
            for u, v in [(1, 0), (.35, .42), (-.45, .38), (-1, 0), (-.45, -.38), (.35, -.42)]]


def clump(b, rnd, cx, cy, cz, r, n, size, ramp, lobed=False, flat=0.8, light=0.0):
    """A ball of leaves: lit on its upper left, dark inside and below."""
    for _ in range(n):
        th, u = rnd.uniform(0, 2 * math.pi), rnd.uniform(-1, 1)
        rr = r * (0.55 + 0.45 * math.sqrt(rnd.random()))
        s = math.sqrt(1 - u * u)
        dx, dy, dz = math.cos(th) * s, math.sin(th) * s, u
        lit = 0.42 - 0.30 * dx - 0.46 * dy + 0.20 * dz + light + rnd.gauss(0, 0.10)
        x, y = cx + dx * rr, cy + dy * rr * flat
        b.poly(cz + dz * r, leaf_shape(x, y, size * rnd.uniform(.75, 1.2), rnd.uniform(0, 6.3), lobed), tone(ramp, lit))


def branch(b, rnd, x, y, z, ang, length, r, depth, ramp, spread, up, head):
    """A bough and its twigs; none grows out of `head`, the ellipse (cx, cy, rx, ry) of the crown."""
    for _ in range(3):
        a2 = ang + rnd.gauss(0, 0.10)
        a2 += (-math.pi / 2 - a2) * up
        nx, ny = x + math.cos(a2) * length / 3, y + math.sin(a2) * length / 3
        if (y < head[1] + head[3] * .8 or abs(nx - head[0]) > head[2] * .55) and ((nx - head[0]) / head[2]) ** 2 + ((ny - head[1]) / head[3]) ** 2 > .92:
            return
        b.limb(z, (x, y), (nx, ny), r, r * 0.86, ramp)
        x, y, ang, r = nx, ny, a2, r * 0.86
    if depth == 0:
        return
    kids = 3 if rnd.random() < 0.45 else 2
    for k in range(kids):
        side = (k - (kids - 1) / 2) * spread * rnd.uniform(.8, 1.25) + rnd.gauss(0, .08)
        branch(b, rnd, x, y, z + rnd.uniform(-1, 1) * length * 0.55, ang + side, length * rnd.uniform(.66, .84), r * 0.72,
               depth - 1, ramp, spread, up, head)


def crown(b, rnd, head, clumps, r, n, size, ramp, lobed, share):
    """Leaves in balls over the whole head, thickest at its edge, so the tree reads as a round mass with a few gaps."""
    cx, cy, rx, ry = head
    for i in range(clumps):
        u = 1 - 2 * (i + .5) / clumps
        th = i * 2.399963 + rnd.gauss(0, .25)
        k = rnd.uniform(.62, .94)
        s = math.sqrt(1 - u * u)
        dx, dy, dz = math.cos(th) * s * k, u * k, math.sin(th) * s * k
        if rnd.random() > share:
            continue
        clump(b, rnd, cx + dx * (rx - r * .6), cy + dy * (ry - r * .5), dz * rx, r * rnd.uniform(.8, 1.2), n, size, ramp, lobed,
              light=-.26 * dy - .16 * dx + .10 * dz - .03)


def young(w, h, leaf, seed, leaves):
    """A street tree planted that winter: a straight pole and a small upright head."""
    rnd = random.Random(seed)
    b = Brush(w, h)
    ramp, x0, base = BARK['plane'], w / 2, h - PAD
    head = (x0, h * .245, w * .33, h * .215)
    fork = base - h * .53
    b.limb(-50, (x0, base), (x0 - 1, base - h * .28), 6.2, 5.2, ramp)
    b.limb(-50, (x0 - 1, base - h * .28), (x0 + 1, fork), 5.2, 4.4, ramp)
    b.limb(-50, (x0 + 1, fork), (x0, h * .06), 4.4, 1.0, ramp)
    for k in range(11):
        t = k / 10
        y = fork - (fork - h * .12) * t * .94
        ang = -math.pi / 2 + (-1 if k % 2 else 1) * (.74 - .28 * t) * rnd.uniform(.85, 1.15)
        branch(b, rnd, x0, y, rnd.uniform(-22, 22), ang, h * (.10 - .045 * t), 2.7 - 1.4 * t, 2, ramp, .60, .12, head)
    if leaf:
        crown(b, rnd, head, 54, 21, 30, 6.4, LEAF[leaf], True, leaves)
    return b.done()


def broad(w, h, leaf, seed, leaves):
    """Elm, oak, ash or sycamore about twenty years planted, drawn as one general tree."""
    rnd = random.Random(seed)
    b = Brush(w, h)
    ramp, x0, base = BARK['broad'], w / 2, h - PAD
    head = (x0, h * .40, w * .465, h * .375)
    b.limb(-60, (x0 - 1, base), (x0, base - h * .20), 11, 8, ramp)
    for k, a in enumerate([-.86, -.58, -.27, .04, .33, .62, .92]):
        branch(b, rnd, x0, base - h * (.17 + .013 * k), rnd.uniform(-35, 35), -math.pi / 2 + a, h * .20, 5.8, 4, ramp, .58, .05, head)
    if leaf:
        crown(b, rnd, head, 96, 27, 52, 4.1, LEAF[leaf], False, leaves)
    return b.done()


def pine(w, h, seed):
    """Pinus insignis about twenty years old: a mast with rising whorls and dark tufts, open below."""
    rnd = random.Random(seed)
    b = Brush(w, h)
    x0, base, top = w / 2, h - PAD, h * .055
    pts = [(x0 + 5 * math.sin(k * .7), base + (top - base) * k / 10) for k in range(11)]
    for k in range(10):
        b.limb(0, pts[k], pts[k + 1], 11 * (1 - k / 11), 11 * (1 - (k + 1) / 11), BARK['pine'])
    whorls = 15
    for i in range(whorls):
        t = .17 + .81 * i / (whorls - 1)
        y = base + (top - base) * t
        reach = w * .47 * (1 - t) ** .72 * (0.72 if i < 2 else 1) + 11
        for _ in range(7):
            u = rnd.uniform(-1, 1)
            z = math.sqrt(1 - u * u) * (1 if rnd.random() < .55 else -1)
            ln = reach * rnd.uniform(.66, 1.04)
            ex, ey = x0 + u * ln, y - ln * rnd.uniform(.10, .34) + abs(u) * ln * .06
            b.limb(z * ln, (x0, y), (ex, ey), 3.0 * (1 - t) + 1, 1, BARK['pine'])
            n = 2 + int(ln / 22)
            for s in range(n):
                f = .36 + .64 * s / max(1, n - 1)
                tx, ty = x0 + (ex - x0) * f, y + (ey - y) * f
                light = .02 + .22 * (t - .4) - .20 * u * f + .13 * z
                for _ in range(52):
                    a = rnd.uniform(-math.pi, math.pi)
                    a = a - .55 * math.sin(a + math.pi / 2)
                    ln2 = rnd.uniform(9, 19)
                    ox, oy = tx + rnd.gauss(0, 8), ty + rnd.gauss(0, 6)
                    qx, qy = ox + math.cos(a) * ln2, oy + math.sin(a) * ln2 * .8
                    nx, ny = -math.sin(a) * 1.15, math.cos(a) * 1.15
                    lit = .40 - .42 * math.sin(a) - .12 * math.cos(a) + light + rnd.gauss(0, .09)
                    b.poly(z * ln * f + rnd.uniform(-6, 6), [(ox - nx, oy - ny), (qx, qy), (ox + nx, oy + ny)], tone(LEAF['pine'], lit))
    return b.done()


def cypress(w, h, seed):
    """Lawson's cypress: a dense narrow cone of drooping sprays."""
    rnd = random.Random(seed)
    b = Brush(w, h)
    x0, base, top = w / 2, h - PAD, h * .03
    b.limb(-200, (x0, base), (x0, base - h * .12), 8, 7, BARK['pine'])
    for k in range(60):  # the dark inside, so no sky shows through
        t = k / 60
        y, half = base - h * .07 + (top - base + h * .07) * t, w * .30 * (1 - t) ** .82
        b.poly(-150, [(x0 - half, y + 8), (x0 - half * .97, y - 12), (x0 + half * .97, y - 12), (x0 + half, y + 8)], LEAF['cypress'][0])
    for i in range(3000):
        t = rnd.random() ** 1.25
        y = base - h * .045 + (top - base + h * .045) * t
        half = w * .36 * (1 - t) ** .82 * (0.90 + .10 * math.sin(t * 40 + rnd.random())) + 3
        u = rnd.uniform(-1, 1)
        z = math.sqrt(1 - u * u) * (1 if rnd.random() < .7 else -1)
        x = x0 + u * half
        droop = rnd.uniform(.5, 1.25)
        a = math.pi / 2 - u * droop * .9 + rnd.gauss(0, .2)
        ln = rnd.uniform(10, 22) * (1 - .45 * t)
        lit = .42 - .30 * u + .20 * z + .10 * (t - .5) + rnd.gauss(0, .12)
        for k in (-.45, 0, .45):
            ex, ey = x + math.cos(a + k) * ln, y + math.sin(a + k) * ln
            nx, ny = -math.sin(a + k) * 1.9, math.cos(a + k) * 1.9
            b.poly(z * half + t * 3, [(x - nx, y - ny), (ex, ey), (x + nx, y + ny)], tone(LEAF['cypress'], lit - abs(k) * .16))
    return b.done()


def blades(b, rnd, cx, cy, z, n, ln, width, ramp, fan=1.15, droop=.55):
    for _ in range(n):
        a = -math.pi / 2 + rnd.uniform(-fan, fan)
        l1 = ln * rnd.uniform(.62, 1.05)
        x, y, r = cx + rnd.gauss(0, width * 2.0), cy, width * rnd.uniform(.8, 1.2)
        zz = z + rnd.uniform(-12, 12)
        for k in range(6):
            a2 = a + (a + math.pi / 2) * droop * (k / 5) ** 2
            nx, ny = x + math.cos(a2) * l1 / 6, y + math.sin(a2) * l1 / 6
            b.limb(zz, (x, y), (nx, ny), r * (1 - k / 6.4), r * (1 - (k + 1) / 6.4), [mix(c, ramp[2], .10 * k / 5) for c in ramp])
            x, y = nx, ny


def flax(w, h, seed):
    rnd = random.Random(seed)
    b = Brush(w, h)
    blades(b, rnd, w / 2, h - PAD, 0, 84, h * .84, 3.2, LEAF['flax'], fan=.80, droop=.42)
    return b.done()


def shrubs(w, h, seed):
    """The bank planted with native shrubs: rounded bushes of several greens with flax between (82 kinds in life)."""
    rnd = random.Random(seed)
    b = Brush(w, h)
    base = h - PAD
    for x, y, z, r, key in [(.23, .47, -30, 48, 'shrub-dark'), (.72, .42, -34, 54, 'shrub-olive'), (.50, .36, -44, 50, 'broad'),
                            (.17, .70, 10, 36, 'shrub-olive'), (.42, .66, 6, 46, 'shrub-dark'), (.83, .70, 8, 36, 'shrub-dark'),
                            (.62, .74, 22, 34, 'broad')]:
        for i in range(34):
            k, th = math.sqrt((i + .5) / 34) * .82, i * 2.399963
            dx, dy = math.cos(th) * k * r, math.sin(th) * k * r * .84
            clump(b, rnd, x * w + dx, min(y * h + dy, base - 10), z + (1 - k) * 14, r * .34, 44, 3.4, LEAF[key], light=-dy / r * .34 - dx / r * .14 - .02)
        stem = min(y * h + r * .5, base - 14)
        clump(b, rnd, x * w, (stem + base) / 2, z - 3, r * .7, 150, 4.2, LEAF[key], flat=(base - stem) / r / 1.5, light=-.34)
    for x in (.32, .74):
        blades(b, rnd, x * w, base, 34, 30, h * .40, 2.4, LEAF['flax'], fan=.95)
    im = b.done()
    cut = ImageDraw.Draw(im)
    cut.rectangle([0, h - PAD + 1, w, h], fill=(0, 0, 0, 0))
    return im


def painted(w, h, file):
    src = Image.open(HERE / 'sources' / file).convert('RGBA')
    src = src.crop(src.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())
    s = min((w - 2 * PAD) / src.width, (h - 2 * PAD) / src.height)
    small = premultiplied_resize(src, (round(src.width * s), round(src.height * s)))
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(small, ((w - small.width) // 2, h - PAD - small.height))
    return out


def shade(w, h):
    """Soft dark patch: even in the middle, fading out before the edge. Its colour is that of the car's own contact shadow."""
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1) / (1 - PAD / w * 2)
    t = np.clip((r - .5) / .5, 0, 1)
    a = 1 - t * t * (3 - 2 * t)
    px = np.zeros((h, w, 4), np.uint8)
    px[..., 0:3] = (15, 17, 22)
    px[..., 3] = np.round(a * 255)
    return Image.fromarray(px, 'RGBA')


def premultiplied_resize(im, size):
    a = np.asarray(im).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]
    chans = [Image.fromarray(a[..., k]).resize(size, Image.LANCZOS) for k in range(4)]
    out = np.stack([np.asarray(c) for c in chans], -1).clip(0, 1)
    out[..., :3] = np.where(out[..., 3:] > 1e-3, out[..., :3] / np.maximum(out[..., 3:], 1e-3), 0)
    return Image.fromarray((out.clip(0, 1) * 255).round().astype(np.uint8), 'RGBA')


def box_mean(a, r):
    """Mean over a square of 2r + 1 pixels."""
    for axis in (0, 1):
        n = a.shape[axis]
        total = np.concatenate([np.zeros_like(np.take(a, [0], axis)), np.cumsum(a, axis, dtype=np.float64)], axis)
        hi, lo = np.minimum(np.arange(n) + r + 1, n), np.maximum(np.arange(n) - r, 0)
        a = (np.take(total, hi, axis) - np.take(total, lo, axis)) / (2 * r + 1)
    return a


def bleed(im):
    """Fills the clear pixels with the colour of the nearest leaves, so no dark or light rim shows round a tree far off."""
    px = np.asarray(im).copy()
    known = px[..., 3] > 100
    rgb = np.where(known[..., None], px[..., :3], 0).astype(np.float32)
    weight = known.astype(np.float32)
    fill, got = rgb.copy(), known.copy()
    for radius in (2, 6, 18, 60):
        w, c = box_mean(weight, radius), box_mean(rgb, radius)
        use = ~got & (w > 1e-3)
        fill[use] = (c / np.maximum(w, 1e-3)[..., None])[use]
        got |= use
    px[..., :3] = np.where(known[..., None], px[..., :3], fill.clip(0, 255).astype(np.uint8))
    return Image.fromarray(px, 'RGBA')


DRAW = {'young': young, 'broad': broad, 'pine': pine, 'cypress': cypress, 'shrubs': shrubs, 'flax': flax, 'painted': painted, 'shade': shade}


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--sheet', help='also write the pictures on a grey-blue ground, to look at')
    opt = args.parse_args()
    atlas = Image.new('RGBA', ATLAS, (0, 0, 0, 0))
    rows = []
    for name, ((x, y, w, h), how, numbers) in PICTURES.items():
        im = DRAW[how](w, h, **numbers)
        # What the picture really covers, so a card is as tall and wide as the tree on it.
        box = im.getchannel('A').point(lambda a: 255 if a > 60 else 0).getbbox()
        # Where it stands: the middle of what touches the ground. A card turns to the camera about this line.
        foot = np.nonzero(np.asarray(im.getchannel('A'))[box[3] - 8:box[3] - 1].max(0) > 60)[0]
        atlas.paste(im if how == 'shade' else bleed(im), (x, y))
        rows.append(f"  '{name}': {{ x: {x}, y: {y}, w: {w}, h: {h}, seen: [{box[0]}, {box[1]}, {box[2]}, {box[3]}], foot: {round((foot[0] + foot[-1]) / 2)} }},")
    out = ROOT / 'src/assets/foliage/foliage-atlas.webp'
    atlas.save(out, 'WEBP', quality=88, alpha_quality=95, method=6, exact=True)
    (ROOT / 'src/sim/foliageCells.ts').write_text(
        '// Written by tools/assets/foliage/build_atlas.py. Do not edit: change the picture there and run it again.\n\n'
        '/** Where each picture lies in src/assets/foliage/foliage-atlas.webp, in pixels from the top left; `seen` is the part the tree covers, `foot` how far from the left edge it stands. */\n'
        f'export const FOLIAGE_ATLAS = {{ width: {ATLAS[0]}, height: {ATLAS[1]} }} as const;\n\n'
        'export interface FoliageCell { x: number; y: number; w: number; h: number; seen: readonly [left: number, top: number, right: number, bottom: number]; foot: number }\n\n'
        'export const FOLIAGE_CELLS = {\n' + '\n'.join(rows) + '\n} as const satisfies Record<string, FoliageCell>;\n\n'
        'export type FoliagePicture = keyof typeof FOLIAGE_CELLS;\n')
    if opt.sheet:
        sheet = Image.new('RGBA', ATLAS, (150, 172, 190, 255))
        sheet.alpha_composite(Image.open(out).convert('RGBA'))
        sheet.convert('RGB').save(opt.sheet)
    print(f'{out.relative_to(ROOT)}: {out.stat().st_size // 1024} KB, {len(rows)} pictures')


if __name__ == '__main__':
    main()
