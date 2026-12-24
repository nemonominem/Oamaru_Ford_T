#!/usr/bin/env python3
"""Draws the two plans of the world-plan folder from data, so they can be redrawn when a number changes.

  now.svg / now.png        the world as it is on main 300474e, from evidence/world-now.json
  target.svg / target.png  the target of plan.md, from target.json over the same base
  target-tables.md         the roads, landmarks and areas of target.json as tables
  plan.md                  plan.src.md with those tables put in at its marker (edit plan.src.md, never plan.md)

Run:  python3 maps.py      (needs Pillow for the PNGs; the SVGs need nothing)
Axes as in the game: +x east (sea), -z north. One unit is one metre.
"""
import json, math, os, html

HERE = os.path.dirname(os.path.abspath(__file__))
NOW = json.load(open(os.path.join(HERE, 'evidence', 'world-now.json')))
TARGET = json.load(open(os.path.join(HERE, 'target.json')))

try:
    from PIL import Image, ImageDraw, ImageFont
    FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    FONT_B = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
except Exception:  # the SVGs are still written
    Image = None


class Sheet:
    """One drawing, kept as a list of shapes in world metres and written out as SVG and as PNG."""

    def __init__(self, x0, z0, x1, z1, scale, title):
        self.x0, self.z0, self.x1, self.z1, self.s = x0, z0, x1, z1, scale
        self.top = 46
        self.w = int((x1 - x0) * scale)
        self.h = int((z1 - z0) * scale) + self.top
        self.title = title
        self.shapes = []

    def px(self, x, z):
        return ((x - self.x0) * self.s, (z - self.z0) * self.s + self.top)

    def rect(self, xa, za, xb, zb, fill=None, stroke=None, width=1, dash=None, opacity=1.0):
        self.poly([(xa, za), (xb, za), (xb, zb), (xa, zb)], fill, stroke, width, dash, True, opacity)

    def poly(self, pts, fill=None, stroke=None, width=1, dash=None, closed=False, opacity=1.0):
        self.shapes.append(('poly', [self.px(*p) for p in pts], fill, stroke, width, dash, closed, opacity))

    def circle(self, x, z, r_px, fill=None, stroke=None, width=1):
        self.shapes.append(('circle', self.px(x, z), r_px, fill, stroke, width))

    def text(self, x, z, s, size=11, fill='#222', bold=False, anchor='start', dx=0, dy=0):
        px, pz = self.px(x, z)
        self.shapes.append(('text', (px + dx, pz + dy), s, size, fill, bold, anchor))

    def label_px(self, px, pz, s, size=11, fill='#222', bold=False, anchor='start'):
        self.shapes.append(('text', (px, pz), s, size, fill, bold, anchor))

    # ---- output -------------------------------------------------------------------------------------------
    def svg(self, path):
        out = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="DejaVu Sans, Arial, sans-serif">' % (self.w, self.h, self.w, self.h),
               '<rect width="100%" height="100%" fill="#f4f1e8"/>']
        for sh in self.shapes:
            if sh[0] == 'poly':
                _, pts, fill, stroke, width, dash, closed, op = sh
                tag = 'polygon' if closed else 'polyline'
                out.append('<%s points="%s" fill="%s" stroke="%s" stroke-width="%s"%s%s/>' % (
                    tag, ' '.join('%.1f,%.1f' % p for p in pts), fill or 'none', stroke or 'none', width,
                    ' stroke-dasharray="%s"' % dash if dash else '', ' opacity="%s"' % op if op < 1 else ''))
            elif sh[0] == 'circle':
                _, (cx, cy), r, fill, stroke, width = sh
                out.append('<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="%s"/>' % (cx, cy, r, fill or 'none', stroke or 'none', width))
            else:
                _, (tx, ty), s, size, fill, bold, anchor = sh
                out.append('<text x="%.1f" y="%.1f" font-size="%s" fill="%s"%s text-anchor="%s">%s</text>' % (
                    tx, ty, size, fill, ' font-weight="bold"' if bold else '', anchor, html.escape(s)))
        out.append('<text x="10" y="20" font-size="15" font-weight="bold" fill="#111">%s</text>' % html.escape(self.title))
        out.append('</svg>')
        open(path, 'w').write('\n'.join(out))

    def png(self, path, k=2):
        if Image is None:
            return
        img = Image.new('RGB', (self.w * k, self.h * k), '#f4f1e8')
        base = img
        fonts = {}

        def font(size, bold):
            key = (size, bold)
            if key not in fonts:
                fonts[key] = ImageFont.truetype(FONT_B if bold else FONT, int(size * k))
            return fonts[key]

        for sh in self.shapes:
            d = ImageDraw.Draw(base, 'RGBA')
            if sh[0] == 'poly':
                _, pts, fill, stroke, width, dash, closed, op = sh
                P = [(x * k, y * k) for x, y in pts]
                a = int(255 * op)
                if fill and closed:
                    d.polygon(P, fill=_rgba(fill, a))
                if stroke:
                    Q = P + [P[0]] if closed else P
                    if dash:
                        _dashed(d, Q, _rgba(stroke, a), max(1, int(width * k)), [float(v) * k for v in dash.split(',')])
                    else:
                        d.line(Q, fill=_rgba(stroke, a), width=max(1, int(width * k)), joint='curve')
            elif sh[0] == 'circle':
                _, (cx, cy), r, fill, stroke, width = sh
                box = [(cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k]
                d.ellipse(box, fill=fill, outline=stroke, width=max(1, int(width * k)))
            else:
                _, (tx, ty), s, size, fill, bold, anchor = sh
                f = font(size, bold)
                wpx = d.textlength(s, font=f)
                x = tx * k - (wpx if anchor == 'end' else wpx / 2 if anchor == 'middle' else 0)
                d.text((x, ty * k - size * k * 0.9), s, fill=fill, font=f)
        d = ImageDraw.Draw(base)
        d.text((10 * k, 6 * k), self.title, fill='#111', font=font(15, True))
        img.save(path, optimize=True)


def _rgba(c, a):
    c = c.lstrip('#')
    if len(c) == 3:
        c = ''.join(ch * 2 for ch in c)
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


def _dashed(d, pts, fill, width, pattern):
    on, off = pattern[0], pattern[1] if len(pattern) > 1 else pattern[0]
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        L = math.hypot(xb - xa, yb - ya)
        if L == 0:
            continue
        ux, uy = (xb - xa) / L, (yb - ya) / L
        t = 0
        while t < L:
            e = min(L, t + on)
            d.line([(xa + ux * t, ya + uy * t), (xa + ux * e, ya + uy * e)], fill=fill, width=width)
            t += on + off


def arc(cx, cz, r, a0, a1, n=16):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


# ---- the world as it is --------------------------------------------------------------------------------
MAIN_LINE = ([(30, -198), (75, -198)] + arc(75, -178, 20, -math.pi / 2, 0) + [(95, -129)]
             + arc(70, -129, 25, 0, math.pi / 2) + [(-196, -104)] + arc(-196, -74, 30, -math.pi / 2, -math.pi) + [(-226, -20)])
HARBOUR_LINK = [(95, -140), (97.75, -125.4), (100.5, -110.85), (100.5, -35.5)]
HARBOUR_LINE = [(14, -52), (84, -52)] + arc(84, -35.5, 16.5, -math.pi / 2, 0) + [(100.5, -10)] + arc(107.5, -10, 7, math.pi, math.pi / 2) + [(164, -3)]
STREET_NAMES = [(-56, 0, 'Harbour St'), (95, 60, 'Quay road'), (-28, 196, 'Summit road'), (-152, 60, 'Severn St'),
                (-104, 60, 'Thames St'), (-24, 70, 'Tyne St'), (-28, -68, 'Itchen St'), (-28, 118, 'Wansbeck St'), (-128, -148, 'North loop')]


def base(sh, grid_step=100, fine=True, faded=False, target=False):
    ext = NOW['extent']
    g = ext['groundMesh']['bounds']
    we = ext['drivableBounds']['worldEdge']
    land = '#dfe3c8' if not faded else '#e6e6d6'
    # sea first (x > 107 at every z), then the land
    if not target:
        sh.rect(107, sh.z0, sh.x1, sh.z1, fill='#cfe0e8')
    sh.rect(g['minX'], g['minZ'], 107, g['maxZ'], fill=None if target else land, stroke='#8a8f6a', width=1, dash='6,4')
    # grid
    for x in range(int(math.ceil(sh.x0 / grid_step)) * grid_step, int(sh.x1) + 1, grid_step):
        sh.poly([(x, sh.z0), (x, sh.z1)], stroke='#b9b6a8', width=0.4)
        sh.label_px(sh.px(x, 0)[0] + 2, sh.top + 10, 'x %d' % x, 8, '#77746a')
    for z in range(int(math.ceil(sh.z0 / grid_step)) * grid_step, int(sh.z1) + 1, grid_step):
        sh.poly([(sh.x0, z), (sh.x1, z)], stroke='#b9b6a8', width=0.4)
        sh.label_px(3, sh.px(0, z)[1] - 2, 'z %d' % z, 8, '#77746a')
    # roads
    for r in NOW['streets']['roadRibbonSpecs']:
        col = {'macadam': '#c9c4b4', 'cobbles': '#a9a59a', 'mud': '#b39f84'}.get(r['materialKind'], '#c9c4b4')
        if r['id'] in ('wanbrow-summit',) or (r['id'] == 'quay-main'):
            col = '#c9c4b4'
        sh.rect(r['xMin'], r['zMin'], r['xMax'], r['zMax'], fill=col)
    # blocks and buildings
    for b in ext['staticColliders']['buildingBlocks']:
        sh.rect(b['minX'], b['minZ'], b['maxX'], b['maxZ'], fill='#ece6d4', stroke='#9a917a', width=0.6)
    if fine:
        for b in NOW['buildings']['facadeBuildings']:
            r = b['footprintRect_computed']
            sh.rect(r['xMin'], r['zMin'], r['xMax'], r['zMax'], fill='#d9c9a3', stroke='#7d6f4f', width=0.5)
    # seawall, wharf, breakwater, steamer
    sh.rect(103, -172.5, 108, 222.5, fill='#b7b2a6')
    sh.rect(103, -7.2, 168, 7.2, fill='#a58d6b', stroke='#6e5b3f', width=0.5)
    sh.poly([(104.5, 126.3), (206.5, 55.7)], stroke='#8f8a7e', width=max(2, 9.6 * sh.s))
    sh.rect(129, -16.7, 168, -7.75, fill='#5b5b5b')
    # rails
    kept = [(95, -178), (95, -129)] + arc(70, -129, 25, 0, math.pi / 2) + [(-196, -104)]
    for line in ((kept if target else MAIN_LINE), HARBOUR_LINK, HARBOUR_LINE):
        sh.poly(line, stroke='#2b2b2b', width=1.6, dash='7,3')
    # circuit
    c = [(p['x'], p['z']) for p in NOW['streets']['circuit']['loopPoints']]
    sh.poly(c, stroke='#c0392b', width=2.2, closed=True, opacity=0.85)
    # fence and the car's stop
    f = ext['boundaryFence']['line']
    if not target:
        sh.poly([(p['x'], p['z']) for p in f], stroke='#4b6b2f', width=1.4)
        sh.rect(we['minX'], we['minZ'], we['maxX'], we['maxZ'], stroke='#1f4e8c', width=1, dash='3,3')
    return g, we


def draw_now():
    sh = Sheet(-300, -290, 380, 330, 1.6, 'Oamaru 1914: the world as it is (main 300474e). 1 grid square = 100 m; north is up, the sea is on the right.')
    g, we = base(sh)
    for x, z, name in STREET_NAMES:
        sh.text(x, z, name, 9, '#333', anchor='middle', dy=3)
    for b in NOW['extent']['staticColliders']['blockades_raceOnly']:
        sh.rect(b['minX'], b['minZ'], b['maxX'], b['maxZ'], fill='#e08e2b', opacity=0.8)
    for name, x, z in (('Post Office', -126, -20), ('Opera House', -126, 18), ('Mill', -77, -124), ('Signal hut', 42, 174)):
        sh.text(x, z, name, 7.5, '#5a4a22', anchor='middle', dy=2)
    sh.circle(-104, -134, 3, fill='#444'); sh.text(-104, -134, 'Memorial', 7.5, '#333', dx=5, dy=3)
    sh.circle(-56, 0, 3, fill='#c0392b'); sh.text(-56, 0, 'Start', 8, '#c0392b', dx=-4, dy=-6, anchor='end')
    for x, z, t in ((-104, -104, 'crossing'), (-152, -104, 'crossing')):
        sh.circle(x, z, 3.5, stroke='#000', width=1.2)
    sh.text(-128, -104, 'level crossings', 7.5, '#000', anchor='middle', dy=-5)
    # shelter belts that hide the ends of the line
    sh.poly([(22, -184), (86, -184)], stroke='#2f5d2f', width=4, opacity=0.8)
    sh.poly([(-196.5, -98), (-196.5, -18)], stroke='#2f5d2f', width=4, opacity=0.8)
    sh.text(30, -198, 'rails stop here (30, -198)', 8, '#000', dy=14)
    sh.text(-226, -20, 'rails stop here (-226, -20)', 8, '#000', dy=14, anchor='middle')
    # edge distances
    notes = [
        (-128, -162, 'north: circuit to the stop line 24 m; streets end z -156; fence z -173.8; ground ends z -256 (82 m on)', 'middle'),
        (-28, 214, 'south: circuit to the stop line 26 m; fence z 223.8; level grass to z 304; no sea to the south', 'middle'),
    ]
    for x, z, t, a in notes:
        sh.text(x, z, t, 8.5, '#1f4e8c', anchor=a, bold=True)
    sh.text(-296, 14, 'west: circuit to the', 8.5, '#1f4e8c', bold=True)
    sh.text(-296, 14, 'stop line 38 m; fence', 8.5, '#1f4e8c', bold=True, dy=11)
    sh.text(-296, 14, 'x -191.8; ground ends', 8.5, '#1f4e8c', bold=True, dy=22)
    sh.text(-296, 14, 'x -255 (63 m on)', 8.5, '#1f4e8c', bold=True, dy=33)
    sh.text(215, -230, 'east: the coast is the straight line', 8.5, '#1f4e8c', bold=True)
    sh.text(215, -230, 'x 107 for the whole 560 m; one wharf;', 8.5, '#1f4e8c', bold=True, dy=11)
    sh.text(215, -230, 'open water to x 356, no far shore', 8.5, '#1f4e8c', bold=True, dy=22)
    # longest sight lines
    for (xa, za, xb, zb, t) in ((-152, 204, -152, -156, 'Severn St: 360 m straight'), (95, 204, 95, -95, 'Quay road: 299 m'), (-104, 125, -104, -156, 'Thames St: 281 m')):
        sh.poly([(xa + 5, za), (xb + 5, zb)], stroke='#7a3fa0', width=1, dash='2,3')
    sh.text(-147, 150, '360 m', 8, '#7a3fa0'); sh.text(100, 150, '299 m', 8, '#7a3fa0', dx=6); sh.text(-99, 95, '281 m', 8, '#7a3fa0')
    legend(sh, [('#c0392b', 'race circuit, 1,161 m (must not change)'), ('#1f4e8c', 'where the car is stopped (WORLD_EDGE), dotted'),
                ('#4b6b2f', 'boundary fence, no gate or opening'), ('#2b2b2b', 'railway, dashed'), ('#e08e2b', 'the 14 street-end barricades'),
                ('#7a3fa0', 'longest straight views'), ('#8a8f6a', 'end of the drawn ground, dashed'), ('#2f5d2f', 'tree rows that hide where trains appear')], 230, 150)
    sh.svg(os.path.join(HERE, 'now.svg')); sh.png(os.path.join(HERE, 'now.png'))


def legend(sh, rows, x, z, size=8.5):
    px, pz = sh.px(x, z)
    for i, (col, t) in enumerate(rows):
        y = pz + i * (size + 5)
        sh.shapes.append(('poly', [(px, y - 3), (px + 16, y - 3)], None, col, 3, None, False, 1.0))
        sh.label_px(px + 21, y, t, size, '#222')


# ---- the target ------------------------------------------------------------------------------------------
SLICE_COL = {1: '#6d8f3a', 2: '#d97b0f', 3: '#b03a8c', 4: '#0e6b5c', 5: '#111111', 6: '#2a7f9e', 7: '#1f4e8c', 8: '#111111', 9: '#111111', 10: '#6d8f3a', 11: '#8a5a2b', 12: '#555555', 13: '#555555'}


def draw_target():
    sh = Sheet(-700, -780, 600, 560, 0.86, 'Oamaru 1914: the target. Colours = the slice that adds each piece. 1 square = 100 m, north up.')
    T = TARGET
    # far land first, then today's world faded on top
    n = T['coast']['north']['pts']; s = T['coast']['south']['pts']
    sh.rect(sh.x0, sh.z0, sh.x1, sh.z1, fill='#cfe0e8')
    land = [(-700, -780), (266, -780)] + n[::-1] + [(107, 222.5)] + s + [(-700, 560)]
    sh.poly(land, fill='#e9ecd4', closed=True)
    g = NOW['extent']['groundMesh']['bounds']
    sh.rect(g['minX'], g['minZ'], 107, 222.5, fill='#e2e2d2')
    sh.poly(n, stroke='#1f4e8c', width=1.6); sh.poly(s, stroke='#1f4e8c', width=1.6)
    for pd in T['paddocks']:
        xa, za, xb, zb = pd['rect']
        fill = '#d9cf9a' if 'stubble' in pd['use'] else '#cfdcae' if 'pasture' in pd['use'] else '#d4d2b0'
        sh.rect(xa, za, xb, zb, fill=fill, stroke='#6b7a4a', width=0.7, dash='4,2')
        sh.text((xa + xb) / 2, (za + zb) / 2, pd['use'].split(';')[0].split(',')[0], 7.5, '#4b5a2f', anchor='middle')
    for bl in T['belts']:
        sh.poly(bl['pts'], stroke='#2f5d2f', width=3.5, opacity=0.85)
    for pl in T.get('plots', []):
        if 'rect' in pl:
            xa, za, xb, zb = pl['rect']
            fill = {'horse paddock': '#c9b98a', 'grazing reserve': '#c9b98a', 'orchard': '#9dbb7d', 'market garden': '#b8a070', 'plantation': '#7fae6a'}.get(pl['kind'], '#cccccc')
            sh.rect(xa, za, xb, zb, fill=fill, stroke='#6b4a2a', width=0.9)
            sh.text((xa + xb) / 2, (za + zb) / 2, {'horse paddock': 'H', 'grazing reserve': 'cows', 'orchard': 'O', 'market garden': 'veg', 'plantation': 'P'}.get(pl['kind'], ''), 7.5, '#3d2a12', bold=True, anchor='middle', dy=3)
        else:
            sh.circle(pl['at'][0], pl['at'][1], max(pl['r'], 6), fill='#6fa8d6', stroke='#1f4e8c', width=1)
    for a in T['areas']:
        xa, za, xb, zb = a['rect']
        col = SLICE_COL[a['slice']]
        sh.rect(xa, za, xb, zb, fill=col, stroke=col, width=0.8, opacity=0.13)
    base(sh, fine=False, faded=True, target=True)
    # creek
    sh.poly(T['creek']['pts'], stroke='#3b8fc4', width=2)
    # roads
    for r in T['roads']:
        col = SLICE_COL[r['slice']]
        sh.poly(r['pts'], stroke='#fff', width=max(2.5, r['width'] * sh.s * 0.9))
        sh.poly(r['pts'], stroke=col, width=1.4)
    # rails
    for key in ('north', 'southWest'):
        sh.poly(T['rail'][key]['pts'], stroke=SLICE_COL[T['rail'][key]['slice']], width=1.8, dash='7,3')
    for t in T['rail']['loops']['tracks']:
        sh.poly([(t['x'], t['z1']), (t['x'], t['z2'])], stroke='#111', width=1, dash='5,3')
    sh.poly(T['coast']['mole']['pts'], stroke='#8f8a7e', width=6)
    # world edges
    w = T['worldEdgeTarget']
    sh.rect(w['minX'], w['minZ'], w['maxX'], w['maxZ'], stroke='#1f4e8c', width=1, dash='3,3')
    # gates
    for g in T['gates']:
        x, z = g['at']
        sh.circle(x, z, 5, fill='#fff', stroke=SLICE_COL[g['slice']], width=2)
        sh.poly([(x - 4, z - 4), (x + 4, z + 4)], stroke=SLICE_COL[g['slice']], width=1.6)
    # landmarks, numbered
    for i, m in enumerate(T['landmarks'], 1):
        x, z = m['at']
        col = SLICE_COL[m['slice']]
        sh.circle(x, z, 6.5, fill=col, stroke='#fff', width=1)
        sh.text(x, z, str(i), 7.5, '#fff', bold=True, anchor='middle', dy=2.8)
    # road names
    names = [(-104, -246, 'Thames St', 'end', -9), (-112, -500, 'North Road', 'start', 10), (-150, -214, 'Eden St', 'middle', 0), (-10, -280, 'Ribble St', 'middle', 0),
             (-10, -346, 'Dee St', 'middle', 0), (-170, -412, 'Usk St', 'middle', 0), (48, -380, 'Humber St', 'end', -9), (-350, -250, 'back road', 'end', -8),
             (-420, 128, 'inland road (Weston)', 'middle', 0), (-250, 300, 'main south road', 'middle', 0), (10, -148, 'Coquet St', 'middle', 0)]
    for x, z, t, a, dx in names:
        sh.text(x, z, t, 8.5, '#222', anchor=a, dx=dx, dy=-4)
    for a in T['areas']:
        xa, za, xb, zb = a['rect']
        sh.text((xa + xb) / 2, zb, a['name'].split(':')[0], 8.5, SLICE_COL[a['slice']], bold=True, anchor='middle', dy=-4)
    sh.text(-430, -8, 'Oamaru Creek', 8, '#3b8fc4', dy=-5)
    sh.text(150, -640, 'main line north', 8, '#111', dx=10); sh.text(-470, 44, 'main line south', 8, '#111', dy=14)
    sh.text(60, 345, 'sea south of the cape', 9, '#1f4e8c', bold=True, anchor='middle')
    sh.text(-690, 540, 'Behind everything: a far band of ranges on the horizon (slice 1), drawn with the sky. Dashed boxes: paddocks. H: horse paddock; veg: market garden; O: orchard; P: plantation; blue dots: ponds.', 9, '#444')
    rows = [(SLICE_COL[2], 'slice 2: roads out and back, paddocks, two farms (slice 1 is the far land and horizon)'),
            (SLICE_COL[3], 'slice 3: North End streets, cottages and villas, two churches, brewery'),
            (SLICE_COL[4], 'slice 4: the north shore becomes land; old woollen factory'), (SLICE_COL[5], 'slices 5, 8, 9: station, yard, both ends of the line, trains'),
            (SLICE_COL[6], 'slice 6: Gardens, creek, St Luke\u2019s, the Public Baths'), (SLICE_COL[7], 'slice 7: sea south of the cape, the mole, boats'),
            (SLICE_COL[11], 'slice 11: the south road and Newborough'), ('#c0392b', 'race circuit (frozen)'), ('#1f4e8c', 'last-guard stop line, dotted')]
    legend(sh, rows, 150, 400, 8.5)
    # key to the numbers, on the sea
    px, pz = sh.px(300, -770)
    for i, m in enumerate(T['landmarks'], 1):
        sh.label_px(px, pz + i * 11.5, '%d  %s' % (i, m['name'].split(' (')[0]), 7.6, '#222')
    sh.svg(os.path.join(HERE, 'target.svg')); sh.png(os.path.join(HERE, 'target.png'))


def tables():
    T = TARGET
    out = ['<!-- generated by maps.py from target.json; edit target.json, not this -->', '',
           '| # | Landmark | Game position (x, z) | Height | That it existed in 1914 | Its place in the game | Slice | Closes the view from |', '|---|---|---|---|---|---|---|---|']
    for i, m in enumerate(T['landmarks'], 1):
        out.append('| %d | %s | %g, %g | %g m | %s | %s | %d | %s |' % (i, m['name'], m['at'][0], m['at'][1], m['h'], src(m['exists']), src(m['place']), m['slice'], m['seenFrom']))
    out += ['', '| Road | Name on a sign | From, to (x, z) | Length | Width, surface | That it existed | Its line in the game | Slice |', '|---|---|---|---|---|---|---|---|']
    for r in T['roads']:
        L = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(r['pts'], r['pts'][1:]))
        out.append('| `%s` | %s | %g, %g to %g, %g (%d points) | %d m | %g m, %s | %s | %s | %d |' % (
            r['id'], r['name'], r['pts'][0][0], r['pts'][0][1], r['pts'][-1][0], r['pts'][-1][1], len(r['pts']), round(L), r['width'], r['surface'], src(r['exists']), src(r['place']), r['slice']))
    out += ['', '| Area | Rectangle (x, z) | Size | That it existed | Its place in the game | Slice |', '|---|---|---|---|---|---|']
    for a in T['areas']:
        xa, za, xb, zb = a['rect']
        out.append('| %s | x %g to %g, z %g to %g | %d x %d m | %s | %s | %d |' % (a['name'], xa, xb, za, zb, xb - xa, zb - za, src(a['exists']), src(a['place']), a['slice']))
    out += ['', '| Paddock | Rectangle (x, z) | Use | Slice |', '|---|---|---|---|']
    for pd in T['paddocks']:
        xa, za, xb, zb = pd['rect']
        out.append('| `%s` | x %g to %g, z %g to %g | %s | %d |' % (pd['id'], xa, xb, za, zb, pd['use'], pd['slice']))
    out += ['', 'Shelter belts and tree rows: ' + '; '.join('`%s` from %g, %g to %g, %g' % (b['id'], b['pts'][0][0], b['pts'][0][1], b['pts'][-1][0], b['pts'][-1][1]) for b in T['belts']) + '.',
            '', T['paddockNote']]
    out += ['', '| Horse paddock, garden or pond | Where (x, z) | Size | That it existed | Its place in the game | Slice |', '|---|---|---|---|---|---|']
    for pl in T.get('plots', []):
        if 'rect' in pl:
            xa, za, xb, zb = pl['rect']
            where = 'x %g to %g, z %g to %g' % (xa, xb, za, zb); size = '%d x %d m' % (xb - xa, zb - za)
        else:
            where = '%g, %g' % tuple(pl['at']); size = 'about %d m across' % (2 * pl['r'])
        out.append('| %s (`%s`) | %s | %s | %s | %s | %d |' % (pl['name'], pl['id'], where, size, src(pl['exists']), src(pl['place']), pl['slice']))
    out += ['', T.get('plotNote', '')]
    total = sum(sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(r['pts'], r['pts'][1:])) for r in T['roads'])
    out += ['', 'New road in all: %d m (today: about 2,220 m of streets, 1,161 m of them the circuit).' % round(total)]
    open(os.path.join(HERE, 'target-tables.md'), 'w').write('\n'.join(out) + '\n')


def src(s):
    parts = []
    for part in s.split('; '):
        if part.startswith('R '):
            parts.append('repo: ' + part[2:])
        elif part.startswith('T '):
            parts.append('today: file ' + part[2:])
        elif part.startswith('A'):
            parts.append('assumed' + part[1:])
        else:
            parts.append(part)
    return '; '.join(parts)


def plan():
    src_md = open(os.path.join(HERE, 'plan.src.md')).read()
    tab = open(os.path.join(HERE, 'target-tables.md')).read()
    assert '<!-- TARGET-TABLES -->' in src_md
    open(os.path.join(HERE, 'plan.md'), 'w').write(src_md.replace('<!-- TARGET-TABLES -->', tab.strip()))


if __name__ == '__main__':
    draw_now(); draw_target(); tables(); plan()
    print('written')
