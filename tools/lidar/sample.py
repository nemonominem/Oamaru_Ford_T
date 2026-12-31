import glob, json, math, os
from functools import lru_cache
import numpy as np
import rasterio
from rasterio.windows import Window
from lidar_common import OUT_ROOT as ROOT, DEM_DIR as D, assert_output_outside_dem

assert_output_outside_dem()
S = 1.00106
TH = math.radians(-17.671)
T = np.array([1440192.58, 5003699.73])
R = np.array([[math.cos(TH), -math.sin(TH)], [math.sin(TH), math.cos(TH)]])
def fwd(pt):
    return S * (R @ np.array(pt, dtype=float)) + T

print('LINE 4 — DEM sampling and independent controls')
# Tile index and a direct world-file/GeoTIFF transform check. World-file C,F name
# the centre of the upper-left pixel; GeoTIFF c,f name its outer corner.
tiles = []
tfw_max = 0.0
tfw_bad = []
for path in sorted(glob.glob(os.path.join(D, '*.tif'))):
    name = os.path.basename(path)
    with rasterio.open(path) as ds:
        b = ds.bounds
        gt = ds.transform
        vals = [float(v) for v in open(path.replace('.tif', '.tfw')).read().split()]
        a, d, bcoef, e, c, f = vals
        expected = [gt.a, gt.d, gt.b, gt.e, gt.c + 0.5 * gt.a + 0.5 * gt.b, gt.f + 0.5 * gt.d + 0.5 * gt.e]
        err = max(abs(x - y) for x, y in zip(vals, expected))
        tfw_max = max(tfw_max, err)
        if err > 1e-6:
            tfw_bad.append((name, err, vals, expected))
        tiles.append((name, b.left, b.bottom, b.right, b.top))
print('tiles indexed', len(tiles), 'tfw max coefficient error', tfw_max, 'mismatches', len(tfw_bad))
assert len(tiles) == 1251 and not tfw_bad, tfw_bad[:3]

def find_tile(x, y):
    cands = [t for t in tiles if t[1] <= x <= t[3] and t[2] <= y <= t[4]]
    if not cands:
        return None
    for t in cands:
        if t[1] + 0.5 < x < t[3] - 0.5 and t[2] + 0.5 < y < t[4] - 0.5:
            return t
    return cands[0]

datasets = {}
def dataset(name):
    if name not in datasets:
        datasets[name] = rasterio.open(os.path.join(D, name))
    return datasets[name]

def nearest_valid(ds, row, col):
    r1, c1 = int(round(row)), int(round(col))
    rstart, cstart = max(0, r1 - 2), max(0, c1 - 2)
    rend, cend = min(ds.height, r1 + 3), min(ds.width, c1 + 3)
    if rend <= rstart or cend <= cstart:
        return None, None
    arr = ds.read(1, window=Window(cstart, rstart, cend - cstart, rend - rstart))
    best = None
    for rr in range(rstart, rend):
        for cc in range(cstart, cend):
            v = float(arr[rr - rstart, cc - cstart])
            if ds.nodata is not None and v == ds.nodata:
                continue
            d2 = (rr - row) ** 2 + (cc - col) ** 2
            if best is None or d2 < best[0]:
                best = (d2, v, rr, cc)
    return (best[1], (best[2], best[3])) if best else (None, None)

@lru_cache(maxsize=None)
def sample_cached(x, y, centred):
    t = find_tile(x, y)
    if t is None:
        return {'height': None, 'tile': None, 'note': 'outside tile coverage', 'nearest': None}
    name = t[0]
    ds = dataset(name)
    col, row = (~ds.transform) * (x, y)
    qcol, qrow = (col - 0.5, row - 0.5) if centred else (col, row)
    r0, c0 = math.floor(qrow), math.floor(qcol)
    fr, fc = qrow - r0, qcol - c0
    coords = [(r0, c0), (r0, c0 + 1), (r0 + 1, c0), (r0 + 1, c0 + 1)]
    if all(0 <= rr < ds.height and 0 <= cc < ds.width for rr, cc in coords):
        arr = ds.read(1, window=Window(c0, r0, 2, 2))
        vals = [float(arr[0, 0]), float(arr[0, 1]), float(arr[1, 0]), float(arr[1, 1])]
        if all(ds.nodata is None or v != ds.nodata for v in vals):
            h = vals[0] * (1 - fr) * (1 - fc) + vals[1] * (1 - fr) * fc + vals[2] * fr * (1 - fc) + vals[3] * fr * fc
            nearest = float(list(ds.sample([(x, y)]))[0][0])
            if ds.nodata is not None and nearest == ds.nodata:
                nearest = None
            return {'height': float(h), 'tile': name, 'note': 'pixel-centre bilinear' if centred else 'REF-095 bilinear', 'nearest': nearest}
    value, pixel = nearest_valid(ds, row, col)
    return {'height': value, 'tile': name, 'note': f'nearest valid pixel {pixel} (bilinear had nodata/edge)', 'nearest': value}

def sample(x, y, centred=False):
    # Six decimals are far below the DEM's 1 m horizontal accuracy and only merge duplicate export rows.
    return sample_cached(round(float(x), 6), round(float(y), 6), bool(centred))

@lru_cache(maxsize=None)
def slope_cached(x, y):
    pts = [sample(x - 2, y), sample(x + 2, y), sample(x, y - 2), sample(x, y + 2)]
    if any(p['height'] is None or p['note'] != 'REF-095 bilinear' for p in pts):
        return {'gradient': None, 'dx': None, 'dy': None, 'note': 'slope neighbour no-data/fallback', 'neighbours': pts}
    dx = (pts[1]['height'] - pts[0]['height']) / 4.0
    dy = (pts[3]['height'] - pts[2]['height']) / 4.0
    return {'gradient': math.hypot(dx, dy), 'dx': dx, 'dy': dy, 'note': '2 m central differences', 'neighbours': pts}

def slope(x, y):
    return slope_cached(round(float(x), 6), round(float(y), 6))

# The five held controls, plus the actual OSM memorial node as an additional control.
controls = [
    ('corner (0,0)', (0, 0), None),
    ('memorial PLAN (0,508)', (0, 508), None),
    ('memorial OSM node (3,489.6)', (3.0, 489.6), None),
    ('cape NZTM', None, (1440644.3, 5002450.1)),
    ('wharfe south (-97.1,-259.1)', (-97.1, -259.1), None),
    ('creek west pt4 (-87,84.5)', (-87, 84.5), None),
]
control_rows = []
for name, plan, nztm in controls:
    x, y = fwd(plan) if plan is not None else nztm
    held, centred = sample(x, y), sample(x, y, True)
    row = {'name': name, 'plan': plan, 'nztm': [float(x), float(y)], 'held': held, 'centred': centred}
    if held['height'] is not None and held['nearest'] is not None:
        row['nearestMinusHeld'] = held['nearest'] - held['height']
    if held['height'] is not None and centred['height'] is not None:
        row['centredMinusHeld'] = centred['height'] - held['height']
    control_rows.append(row)
    print('CONTROL', name, 'held', held['height'], 'nearest', held['nearest'],
          'nearest-held', row.get('nearestMinusHeld'), 'centred-held', row.get('centredMinusHeld'), held['note'])
# The original five controls (cape included, additional OSM node excluded) hold the REF-095 0.12 m check.
original_five = [control_rows[i] for i in (0, 1, 3, 4, 5)]
max_nearest_control = max(abs(r['nearestMinusHeld']) for r in original_five)
print('maximum nearest-held on original five controls', max_nearest_control)
assert max_nearest_control <= 0.120001, max_nearest_control

data = json.loads((ROOT / 'targets.json').read_text())
rows = []
for t in data['targets']:
    for layout in ('1911', 'now'):
        plan = t['planByLayout'][layout]
        world = t['worldByLayout'][layout]
        if plan is None or world is None:
            continue
        x, y = fwd(plan)
        held, centred = sample(float(x), float(y)), sample(float(x), float(y), True)
        sl = slope(float(x), float(y)) if held['height'] is not None else {'gradient': None, 'dx': None, 'dy': None, 'note': 'point no data', 'neighbours': []}
        rows.append({
            'key': t['key'], 'layout': layout, 'kind': t['kind'], 'id': t['id'], 'point': t['point'],
            'owner': t['owner'], 'focus': t['focus'], 'extra': t['extra'],
            'plan': plan, 'planBasis': t['planBasisByLayout'][layout], 'world': world,
            'nztm': [float(x), float(y)], 'demHeight': held['height'], 'tile': held['tile'], 'note': held['note'],
            'nearestHeight': held['nearest'],
            'nearestMinusHeld': (held['nearest'] - held['height']) if held['nearest'] is not None and held['height'] is not None else None,
            'centredHeight': centred['height'],
            'centredMinusHeld': (centred['height'] - held['height']) if centred['height'] is not None and held['height'] is not None else None,
            'demSlopeGradient': sl['gradient'], 'demSlopeX': sl['dx'], 'demSlopeY': sl['dy'], 'slopeNote': sl['note'],
        })

# Complete current-road id partition for the line-04 evidence log (B7).
road_ids = {layout: {r['id'] for r in rows if r['layout'] == layout and r['kind'] == 'road'} for layout in ('1911', 'now')}
road_partition = {
    'nowOnly': sorted(road_ids['now'] - road_ids['1911']),
    '1911Only': sorted(road_ids['1911'] - road_ids['now']),
    'shared': sorted(road_ids['now'] & road_ids['1911']),
}
print('ROAD ID PARTITION', json.dumps(road_partition, sort_keys=True))
print('ROAD ID COUNTS now-only 1911-only shared', len(road_partition['nowOnly']), len(road_partition['1911Only']), len(road_partition['shared']))

corner = next(r for r in rows if r['key'] == 'datum-corner' and r['layout'] == '1911')
corner_h = corner['demHeight']
assert corner_h is not None
for r in rows:
    r['demRelativeToCorner'] = r['demHeight'] - corner_h if r['demHeight'] is not None else None

nodata = [r for r in rows if r['demHeight'] is None]
required_focus = {'memorial', 'empire-banks', 'narrowed-frontages', 'live-crossing', 'planned-crossing'}
required_nodata = [r for r in nodata if required_focus.intersection(r['focus'])]
method_flags = [r for r in rows if r['centredMinusHeld'] is not None and abs(r['centredMinusHeld']) > 0.2]
slope_fallback = [r for r in rows if r['slopeNote'] != '2 m central differences']
summary = {
    'rows': len(rows), 'withData': len(rows) - len(nodata), 'noData': len(nodata),
    'requiredNoData': len(required_nodata), 'cornerHeight': corner_h,
    'cornerCentredHeight': corner['centredHeight'], 'maxNearestControl': max_nearest_control,
    'tfwMaxCoefficientError': tfw_max, 'methodFlagsOver0.2m': len(method_flags),
    'slopeFallbackRows': len(slope_fallback), 'uniqueCachedSamples': sample_cached.cache_info().currsize,
}
out = {'method': 'REF-095 held bilinear primary; pixel-centre bilinear control; REF-094 transform; NZVD2016 relative to own corner',
       'cornerHeight': corner_h, 'summary': summary, 'roadIdPartition': road_partition, 'controls': control_rows, 'rows': rows}
(ROOT / 'dem-samples.json').write_text(json.dumps(out, indent=1))
print('summary', json.dumps(summary, sort_keys=True))
print('output', ROOT / 'dem-samples.json', 'bytes', (ROOT / 'dem-samples.json').stat().st_size)
print('no-data keys (first 30)', [r['key'] + '@' + r['layout'] for r in nodata[:30]])
print('required no-data keys', [r['key'] + '@' + r['layout'] for r in required_nodata])
print('largest absolute pixel-centre method differences:')
for r in sorted((r for r in rows if r['centredMinusHeld'] is not None), key=lambda r: abs(r['centredMinusHeld']), reverse=True)[:10]:
    print(r['key'], r['layout'], r['centredMinusHeld'], r['tile'], r['note'])
print('largest absolute nearest-held differences across all rows:')
for r in sorted((r for r in rows if r['nearestMinusHeld'] is not None), key=lambda r: abs(r['nearestMinusHeld']), reverse=True)[:10]:
    print(r['key'], r['layout'], r['nearestMinusHeld'], r['tile'], r['note'])
if required_nodata:
    print('LINE 4 FAIL — required focus rows have no DEM data')
    raise SystemExit(1)
print('LINE 4 PASS')
for ds in datasets.values():
    ds.close()
