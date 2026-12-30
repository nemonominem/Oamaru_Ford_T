import json, math
from collections import Counter, defaultdict
from lidar_common import OUT_ROOT as ROOT, geometry_hash, GEOMETRY_HASH_WARNING
raw = {layout: json.loads((ROOT / f'raw-{layout}.json').read_text()) for layout in ('1911', 'now')}
place = raw['1911']['place']
assert place == raw['now']['place']
assert place['northScale'] == 1 and place['southScale'] == 1, place
assert raw['1911']['sourced'] == raw['now']['sourced'], 'sourced tables differ between layouts'

cx, cz = place['corner']['x'], place['corner']['z']
lean = math.radians(place['thamesLeanDeg'])
cos, sin = math.cos(lean), math.sin(lean)

def inverse(world):
    dx, dz = world[0] - cx, world[1] - cz
    return [cos * dx + sin * dz, sin * dx - cos * dz]

def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])

targets = []
def add(key, kind, ident, point, owner, focus, plan=None, worlds=None, basis=None, extra=None, plan_is_sourced=True):
    row = {
        'key': key, 'kind': kind, 'id': ident, 'point': point, 'owner': owner,
        'focus': sorted(set(focus)),
        'planSourced': plan if plan_is_sourced else None,
        'planConstructed': None if plan_is_sourced else plan,
        'worldByLayout': {layout: (worlds or {}).get(layout) for layout in ('1911', 'now')},
        'planBasisByLayout': {}, 'extra': extra or {},
    }
    for layout in ('1911', 'now'):
        w = row['worldByLayout'][layout]
        if w is None:
            row['planBasisByLayout'][layout] = None
        elif plan is not None:
            row['planBasisByLayout'][layout] = basis or 'sourced table; inverse TOWN_PLACE checked'
        else:
            row['planBasisByLayout'][layout] = 'inverse TOWN_PLACE anchor-equivalent; not a sourced plan position'
    targets.append(row)

# One common datum target.
thames0 = raw['1911']['sourced']['streets'][0]['points'][0]
assert raw['1911']['sourced']['streets'][0]['id'] == 'thames'
add('datum-corner', 'datum', 'thames-itchen-corner', 'centre', 'PLAN_STREETS / TOWN_PLACE', ['datum'], [0, 0],
    {layout: thames0['world'] for layout in ('1911', 'now')})

s = raw['1911']['sourced']
for street in s['streets']:
    for p in street['points']:
        focus = ['sourced-roads', 'layout-roads']
        if street['id'] == 'thames': focus.append('above-bridge')
        add(f"sourced-street:{street['id']}:{p['point']}", 'street', street['id'], p['point'], 'PLAN_STREETS', focus,
            p['plan'], {layout: p['world'] for layout in ('1911', 'now')},
            extra={'name': street['name'], 'part': street['part'], 'wide': street['wide'], 'basis': street['basis']})
for plot in s['plots']:
    for p in plot['points']:
        focus = ['sourced-plots', 'sourced-frontages']
        if plot['id'] in ('bank-nsw', 'national-bank', 'empire-hotel'): focus.append('empire-banks')
        add(f"sourced-plot:{plot['id']}:{p['point']}", 'plot', plot['id'], p['point'], 'PLAN_PLOTS', focus,
            p['plan'], {layout: p['world'] for layout in ('1911', 'now')},
            extra={k: plot[k] for k in ('name', 'trade', 'side', 'from', 'to', 'deepM', 'backM', 'sheet')})
for m in s['memorial']:
    constructed = m['id'] == 'centreline-489.6'
    prefix = 'comparison-memorial' if constructed else 'sourced-memorial'
    owner = m.get('owner') or ('constructed comparison only; not PLAN_MEMORIAL or the REF-094 OSM node' if constructed else 'PLAN_MEMORIAL / REF-094')
    basis = m.get('basis') or ('constructed centred comparison; not a sourced position' if constructed else 'sourced table; inverse TOWN_PLACE checked')
    add(f"{prefix}:{m['id']}", 'memorial', m['id'], 'centre', owner, ['memorial'],
        m['plan'], {layout: m['world'] for layout in ('1911', 'now')}, basis=basis,
        extra={'coordinateStatus': basis}, plan_is_sourced=not constructed)
for p in s['railway']:
    add(f"sourced-railway:{p['point']}", 'railway', 'PLAN_RAILWAY', p['point'], 'PLAN_RAILWAY', ['railway', 'above-bridge'],
        p['plan'], {layout: p['world'] for layout in ('1911', 'now')})
for side in ('creekWest', 'creekEast'):
    for p in s[side]:
        add(f"sourced-{side}:{p['point']}", 'creek', side, p['point'], 'PLAN_CREEK', ['creek', 'above-bridge'],
            p['plan'], {layout: p['world'] for layout in ('1911', 'now')})
p = s['planRailwayThames']
add('sourced-railway-thames-crossing', 'railway-crossing', 'plan-thames', 'intersection', 'PLAN_RAILWAY x PLAN_STREETS.thames',
    ['railway', 'planned-crossing', 'above-bridge'], p['plan'], {layout: p['world'] for layout in ('1911', 'now')},
    extra={'segment': p['segment']})

# Current buildings, matched by id across layouts.
building_ids = list(dict.fromkeys([b['id'] for layout in ('1911', 'now') for b in raw[layout]['current']['buildings']]))
for ident in building_ids:
    rows = {layout: next((b for b in raw[layout]['current']['buildings'] if b['id'] == ident), None) for layout in ('1911', 'now')}
    for point in ('front', 'middle', 'corner0', 'corner1', 'corner2', 'corner3'):
        worlds = {}
        for layout, b in rows.items():
            if b is None: continue
            worlds[layout] = b['front'] if point == 'front' else b['middle'] if point == 'middle' else b['box'][int(point[-1])]
        focus = ['current-buildings', 'layout-buildings']
        if ident in ('bank-nsw', 'national-bank', 'empire-hotel'): focus.append('empire-banks')
        if ident in ('national-mortgage-store', 'darling-1', 'darling-3', 'lane-emulsion', 'harbour-board',
                     'exchange', 'dalgety', 'oamaru-mail', 'union-company', 'criterion-store'): focus.append('narrowed-frontages')
        add(f'current-building:{ident}:{point}', 'building', ident, point, 'TOWN_BUILDINGS', focus, None, worlds,
            extra={'name': next((b['name'] for b in rows.values() if b), None)})

# Current roads, matched by id; a missing layout stays null.
road_ids = list(dict.fromkeys([r['id'] for layout in ('1911', 'now') for r in raw[layout]['current']['roads']]))
for ident in road_ids:
    rows = {layout: next((r for r in raw[layout]['current']['roads'] if r['id'] == ident), None) for layout in ('1911', 'now')}
    for point in ('centre', 'corner0', 'corner1', 'corner2', 'corner3'):
        worlds = {layout: (r['centre'] if point == 'centre' else r['box'][int(point[-1])])
                  for layout, r in rows.items() if r is not None}
        focus = ['current-roads', 'layout-roads']
        if not ident.startswith(('quay', 'wanbrow', 'wansbeck')): focus.append('above-bridge')
        add(f'current-road:{ident}:{point}', 'road', ident, point, 'ROAD_RIBBON_SPECS', focus, None, worlds)

# Footpaths have no stable id: match identical geometry by a hash of their four corners.
foot = {}
for layout in ('1911', 'now'):
    for f in raw[layout]['current']['footpaths']:
        h = geometry_hash(f['box'])
        entry = foot.setdefault(h, {'worlds': {}, 'indices': {}, 'kerbEdge': f['kerbEdge'], 'boxes': {}})
        entry['worlds'][layout] = f
        entry['indices'][layout] = f['index']
        entry['boxes'][layout] = f['box']
for h, entry in foot.items():
    for point in ('centre', 'corner0', 'corner1', 'corner2', 'corner3'):
        worlds = {layout: (f['centre'] if point == 'centre' else f['box'][int(point[-1])])
                  for layout, f in entry['worlds'].items()}
        add(f'current-footpath:{h}:{point}', 'footpath', h, point, 'FOOTPATH_RECTS', ['current-footpaths', 'layout-footpaths'],
            None, worlds, extra={'indices': entry['indices'], 'kerbEdge': entry['kerbEdge']})

# Current memorial and live/plan crossing comparisons.
for layout in ('1911', 'now'):
    assert raw[layout]['current']['memorial'] == raw['1911']['current']['memorial']
m = raw['1911']['current']['memorial']
for point in ('centre', 'corner0', 'corner1', 'corner2', 'corner3'):
    w = m['centre'] if point == 'centre' else m['box'][int(point[-1])]
    add(f'current-memorial:{point}', 'memorial', m['id'], point, 'TROOPERS_MEMORIAL', ['memorial'], None,
        {layout: w for layout in ('1911', 'now')}, extra={'half': m['half'], 'heightM': m['heightM']})
for layout in ('1911', 'now'):
    assert raw[layout]['current']['crossings'] == raw['1911']['current']['crossings']
for c in raw['1911']['current']['crossings']:
    for p in c['points']:
        add(f"current-crossing:{c['id']}:{p['point']}", 'railway-crossing', c['id'], p['point'], 'LEVEL_CROSSING_ROADS / MAIN_LINE_Z',
            ['railway', 'live-crossing'], None, {layout: p['world'] for layout in ('1911', 'now')}, extra={'halfWidth': c['halfWidth']})
p = raw['1911']['current']['liveMainlineSourcedThames']
add('current-mainline-sourced-thames', 'railway-crossing', 'live-mainline-x-sourced-thames', 'intersection',
    'MAIN_LINE_Z x transformed PLAN_STREETS.thames', ['railway', 'live-crossing', 'above-bridge'], None,
    {layout: p['world'] for layout in ('1911', 'now')}, extra={'segment': p['segment']})

# Exact harbour/Tyne frontage footprints and their computed scales.
for layout in ('1911', 'now'):
    assert raw[layout]['frontages'] == raw['1911']['frontages']
for f in raw['1911']['frontages']:
    box = [[f['footprint']['minX'], f['footprint']['minZ']], [f['footprint']['maxX'], f['footprint']['minZ']],
           [f['footprint']['maxX'], f['footprint']['maxZ']], [f['footprint']['minX'], f['footprint']['maxZ']]]
    centre = [sum(p[0] for p in box) / 4, sum(p[1] for p in box) / 4]
    narrowed = abs(f['scale'] - 1) > 1e-9
    for point in ('centre', 'corner0', 'corner1', 'corner2', 'corner3'):
        w = centre if point == 'centre' else box[int(point[-1])]
        focus = ['current-frontages', 'narrowed-frontages' if narrowed else 'frontage-control']
        add(f"current-frontage:{f['id']}:{point}", 'frontage', f['id'], point, 'harbourStreet.ts footprint()', focus, None,
            {layout: w for layout in ('1911', 'now')},
            extra={k: f[k] for k in ('occupant', 'row', 'sourceAlongM', 'builtAlongM', 'scale')})

# Verify sourced and explicitly constructed coordinates separately; neither is eyeballed.
max_inverse_error = 0.0
max_constructed_inverse_error = 0.0
worst = None
worst_constructed = None
for t in targets:
    coordinate = t['planSourced'] if t['planSourced'] is not None else t['planConstructed']
    if coordinate is None: continue
    for layout, w in t['worldByLayout'].items():
        if w is None: continue
        inv = inverse(w)
        e = dist(inv, coordinate)
        if t['planSourced'] is not None:
            if e > max_inverse_error: max_inverse_error, worst = e, (t['key'], layout, inv, coordinate)
        else:
            if e > max_constructed_inverse_error: max_constructed_inverse_error, worst_constructed = e, (t['key'], layout, inv, coordinate)
assert max_inverse_error < 1e-6, (max_inverse_error, worst)
assert max_constructed_inverse_error < 1e-6, (max_constructed_inverse_error, worst_constructed)

# Materialise plan coordinates per layout for the sampler; current rows use the labelled inverse anchor.
for t in targets:
    t['planByLayout'] = {}
    coordinate = t['planSourced'] if t['planSourced'] is not None else t['planConstructed']
    for layout, w in t['worldByLayout'].items():
        t['planByLayout'][layout] = list(coordinate) if coordinate is not None and w is not None else (inverse(w) if w is not None else None)

print('GEOMETRY HASH WARNING', GEOMETRY_HASH_WARNING)
keys = [t['key'] for t in targets]
assert len(keys) == len(set(keys)), 'duplicate target key'
out = {
    'method': 'REF-094 plan anchor; current-world plan coordinates are inverse TOWN_PLACE anchor-equivalents, not sourced positions; comparison-memorial:centreline-489.6 is an explicitly constructed centred comparison, not planSourced',
    'place': place, 'targets': targets,
    'frontages': raw['1911']['frontages'],
    'counts': {'targets': len(targets), 'byKind': dict(Counter(t['kind'] for t in targets)),
               'rowsByLayout': {layout: sum(t['worldByLayout'][layout] is not None for t in targets) for layout in ('1911', 'now')},
               'uniqueFootpathGeometries': len(foot)},
}
(ROOT / 'targets.json').write_text(json.dumps(out, indent=1))
print('LINE 2 — affected ids and coordinates exported')
print('targets path', ROOT / 'targets.json', 'bytes', (ROOT / 'targets.json').stat().st_size)
print('counts', json.dumps(out['counts'], sort_keys=True))
print('max sourced world->plan inverse error_m', format(max_inverse_error, '.12g'), 'worst', worst)
print('max constructed world->plan inverse error_m', format(max_constructed_inverse_error, '.12g'), 'worst', worst_constructed)
print('memorial coordinate labels', json.dumps([{ 'key': t['key'], 'owner': t['owner'], 'planSourced': t['planSourced'], 'planConstructed': t['planConstructed'], 'planBasisByLayout': t['planBasisByLayout'] } for t in targets if 'memorial' in t['key'] and t['point'] == 'centre'], sort_keys=True))
print('focus counts', json.dumps(dict(Counter(f for t in targets for f in t['focus'])), sort_keys=True))
print('frontage scales', json.dumps({f['id']: f['scale'] for f in raw['1911']['frontages'] if f['id'] in ('national-mortgage-store','darling-1','darling-3','lane-emulsion','harbour-board','exchange','dalgety','oamaru-mail','union-company','criterion-store')}, sort_keys=True))
print('plan railway/Thames', s['planRailwayThames'])
print('live mainline/sourced Thames', p)
print('LINE 2 PASS')
