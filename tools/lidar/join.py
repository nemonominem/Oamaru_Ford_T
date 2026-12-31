import csv, json, math
from collections import Counter
from lidar_common import (
    OUT_ROOT as ROOT, assert_same_keys, within_margin, margin_excess,
)
dem = json.loads((ROOT / 'dem-samples.json').read_text())
current = json.loads((ROOT / 'current-heights.json').read_text())
raw = json.loads((ROOT / 'raw-1911.json').read_text())

# REF-094 primary fit: 11 named streets; Thames is excluded and Itchen's two
# polylines together form one named street. Distance is measured in plan metres.
fitted_lines = []
for street in raw['sourced']['streets']:
    if street['id'] == 'thames':
        continue
    fitted_lines.append((street['id'], [p['plan'] for p in street['points']]))

def point_segment_distance(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dy * dy
    if length2 == 0:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))

def anchor_distance(plan):
    return min(point_segment_distance(plan, line[i], line[i + 1])
               for _, line in fitted_lines for i in range(len(line) - 1))

height_rows = {(layout, r['key']): r for layout, d in current['layouts'].items() for r in d['rows']}
dem_key_rows = [(r['layout'], r['key']) for r in dem['rows']]
dem_keys = set(dem_key_rows)
assert_same_keys(set(height_rows), dem_key_rows, 'DEM/current join')

rows = []
for d in dem['rows']:
    key = (d['layout'], d['key'])
    h = height_rows[key]
    assert d['world'] == h['world']
    flags = []
    if h['outsideWorldEdge']: flags.append('extrapolated-outside-WORLD_EDGE')
    if h['onWater'] or h['surface'] == 'water': flags.append('water')
    if h['surface'] == 'wharf': flags.append('wharf-deck')
    if d['demHeight'] is None: flags.append('dem-no-data')
    if d['slopeNote'] != '2 m central differences': flags.append('slope-fallback')
    if d['layout'] == '1911': flags.append('hybrid-1911-height-function')
    if d['centredMinusHeld'] is not None and abs(d['centredMinusHeld']) > 0.2: flags.append('pixel-centre-method-over-0.2m')
    if d['nearestMinusHeld'] is not None and abs(d['nearestMinusHeld']) > 0.2: flags.append('steep-nearest-control-over-0.2m')
    if abs(h['renderedMinusBase']) > 0.2: flags.append('rendered-base-lift-over-0.2m')

    distance = anchor_distance(d['plan'])
    anchor_horizontal = 0.5 if distance <= 0.05 else 3.0
    horizontal_dem = 1.0
    slope = d['demSlopeGradient']
    method_margin = abs(d['centredMinusHeld']) if d['centredMinusHeld'] is not None else None
    slope_margin = slope * (horizontal_dem + anchor_horizontal) if slope is not None else None
    margin = (0.2 + slope_margin + method_margin) if slope_margin is not None and method_margin is not None else None
    delta = h['gameRelativeToCorner'] - d['demRelativeToCorner'] if d['demRelativeToCorner'] is not None else None
    base_delta = h['baseRelativeToCorner'] - d['demRelativeToCorner'] if d['demRelativeToCorner'] is not None else None
    within = within_margin(delta, margin)
    if flags:
        classification = 'evidence insufficient'
    elif within is True:
        classification = 'within baseline margin'
    else:
        classification = 'evidence insufficient'
        flags.append('outside-margin-2021-discrepancy')
    rows.append({
        **d,
        'gameHeight': h['height'], 'gameRelativeToCorner': h['gameRelativeToCorner'],
        'baseHeight': h['baseHeight'], 'baseRelativeToCorner': h['baseRelativeToCorner'],
        'renderedMinusBase': h['renderedMinusBase'], 'surface': h['surface'],
        'outsideWorldEdge': h['outsideWorldEdge'], 'onWater': h['onWater'],
        'gameGradient': h['gameGradient'],
        'deltaGameMinusDemRelative': delta, 'baseDeltaGameMinusDemRelative': base_delta,
        'withinMargin': within, 'margin': margin,
        'marginComponents': {
            'demVertical95': 0.2, 'demHorizontal95': horizontal_dem,
            'anchorHorizontal': anchor_horizontal, 'anchorDistanceToFittedStreetM': distance,
            'anchorRule': '0.5 m only within 0.05 m of a primary-fit street centreline; otherwise 3 m',
            'demSlopeGradient': slope, 'slopeTimesHorizontal': slope_margin,
            'absolutePixelCentreMethodDifference': method_margin,
        },
        'classification': classification, 'flags': flags,
        'acceptedDepartureRecord': None, 'registeredOpenGuessRecord': None,
    })

# The join is complete; classification remains deliberately conservative.
counts = Counter(r['classification'] for r in rows)
flag_counts = Counter(f for r in rows for f in r['flags'])
layout_counts = {layout: dict(Counter(r['classification'] for r in rows if r['layout'] == layout)) for layout in ('1911', 'now')}
kind_counts = {kind: dict(Counter(r['classification'] for r in rows if r['kind'] == kind)) for kind in sorted({r['kind'] for r in rows})}
numeric_by_layout = {}
datum_corner_keys = {'datum-corner', 'sourced-street:thames:p0', 'sourced-street:itchen-east:p0', 'sourced-street:itchen-west:p0'}
for layout in ('1911', 'now'):
    rs = [r for r in rows if r['layout'] == layout]
    beyond = [r for r in rs if (margin_excess(r['deltaGameMinusDemRelative'], r['margin']) is not None
                                and margin_excess(r['deltaGameMinusDemRelative'], r['margin']) > 0)]
    numeric_within = [r for r in rs if within_margin(r['deltaGameMinusDemRelative'], r['margin']) is True]
    no_numeric = [r for r in rs if within_margin(r['deltaGameMinusDemRelative'], r['margin']) is None]
    only_outside = [r for r in beyond if r['flags'] == ['outside-margin-2021-discrepancy']]
    numeric_by_layout[layout] = {
        'rows': len(rs), 'beyondMargin': len(beyond), 'numericWithinMargin': len(numeric_within),
        'noNumericMargin': len(no_numeric), 'beyondOnlyOutsideMarginFlag': len(only_outside),
        'beyondWithOtherFlags': len(beyond) - len(only_outside),
        'numericWithinUniquePlanCoordinates': len({tuple(r['plan']) for r in numeric_within}),
        'numericWithinDatumCornerKeys': sorted(r['key'] for r in numeric_within if r['key'] in datum_corner_keys),
        'noNumericMarginKeys': sorted(r['key'] for r in no_numeric),
    }
rendered_corners = {layout: current['layouts'][layout]['cornerHeight'] for layout in ('1911', 'now')}
base_corners = {layout: current['layouts'][layout]['cornerBase'] for layout in ('1911', 'now')}
summary = {
    'rows': len(rows), 'classifications': dict(counts), 'flags': dict(flag_counts),
    'byLayout': layout_counts, 'byKind': kind_counts,
    'numericMarginComparison': {
        'rule': 'numeric comparison only: abs(deltaGameMinusDemRelative) <= margin; a null margin is neither within nor beyond',
        'byLayout': numeric_by_layout,
        'classificationScope': 'The final within baseline margin classification additionally requires no flags and the now layout. Numeric-within rows are not independent confirmations: datum-corner rows are zero by construction and shared vertices repeat points.',
    },
    'confirmedElevationErrors': 0,
    'acceptedDeparturesApplied': 0,
    'registeredOpenGuessesApplied': 0,
    'note': 'No altitude-correction-specific Gilles acceptance or open-guess record was applied. Gilles’s C-253 ruling accepts REF-104 only as read-only research evidence and resolves no row or correction group. A 2021 delta alone is not a confirmed 1914 error. Recipe 15 horizontal classifications are unchanged. Eight slope-fallback rows have no numeric margin and remain held; they are not counted as within or beyond.',
    'datum': 'rendered delta = (game height - same-layout rendered game corner 1.078 m) - (DEM height - DEM corner 8.427712949573618 m NZVD2016); baseRelativeToCorner separately uses the same-layout base corner 1.05 m, not the rendered corner',
    'renderedCornerByLayout': rendered_corners, 'baseCornerByLayout': base_corners,
}
(ROOT / 'elevation-join.json').write_text(json.dumps({'summary': summary, 'rows': rows}, indent=1))
(ROOT / 'elevation-summary.json').write_text(json.dumps(summary, indent=1))
fields = ['key','layout','kind','id','point','owner','plan','world','nztm','demHeight','demRelativeToCorner',
          'gameHeight','gameRelativeToCorner','baseRelativeToCorner','renderedMinusBase','deltaGameMinusDemRelative',
          'baseDeltaGameMinusDemRelative','margin','withinMargin','classification','flags','surface','outsideWorldEdge',
          'demSlopeGradient','slopeNote','centredMinusHeld','nearestMinusHeld','planBasis']
with open(ROOT / 'elevation-join.csv', 'w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=fields)
    writer.writeheader()
    for r in rows:
        writer.writerow({k: (json.dumps(r.get(k), separators=(',', ':')) if isinstance(r.get(k), (list, dict)) else r.get(k)) for k in fields})

print('LINE 5 — datum-aligned DEM/current-game join')
print('datum formula', summary['datum'])
print('rows joined', len(rows), 'DEM rows', len(dem['rows']), 'current rows', len(height_rows))
print('classifications', json.dumps(dict(counts), sort_keys=True))
print('by layout', json.dumps(layout_counts, sort_keys=True))
print('numeric margin comparison (not final classifications)', json.dumps(numeric_by_layout, sort_keys=True))
print('datum corners rendered', json.dumps(rendered_corners, sort_keys=True), 'base', json.dumps(base_corners, sort_keys=True))
print('datum-corner keys are zero by construction; shared vertices repeat points; numeric-within is not independent confirmation')
print('flags', json.dumps(dict(flag_counts), sort_keys=True))
print('accepted departures applied', summary['acceptedDeparturesApplied'], 'registered open guesses applied', summary['registeredOpenGuessesApplied'], 'confirmed elevation errors', summary['confirmedElevationErrors'])
print('note', summary['note'])
print('outputs', ROOT / 'elevation-join.json', ROOT / 'elevation-join.csv', ROOT / 'elevation-summary.json')
print('largest absolute datum-relative deltas:')
for r in sorted((r for r in rows if r['deltaGameMinusDemRelative'] is not None), key=lambda r: abs(r['deltaGameMinusDemRelative']), reverse=True)[:20]:
    print(r['key'], r['layout'], 'delta', format(r['deltaGameMinusDemRelative'], '.6f'), 'margin', None if r['margin'] is None else format(r['margin'], '.6f'),
          'baseDelta', None if r['baseDeltaGameMinusDemRelative'] is None else format(r['baseDeltaGameMinusDemRelative'], '.6f'),
          'class', r['classification'], 'flags', ','.join(r['flags']))
print('largest margin excesses (absolute delta minus margin):')
valid = [r for r in rows if margin_excess(r['deltaGameMinusDemRelative'], r['margin']) is not None]
for r in sorted(valid, key=lambda r: margin_excess(r['deltaGameMinusDemRelative'], r['margin']), reverse=True)[:20]:
    excess = margin_excess(r['deltaGameMinusDemRelative'], r['margin'])
    print(r['key'], r['layout'], 'excess', format(excess, '.6f'), 'delta', format(r['deltaGameMinusDemRelative'], '.6f'),
          'margin', format(r['margin'], '.6f'), 'class', r['classification'], 'flags', ','.join(r['flags']))
print('LINE 5 PASS — join complete; holds remain and no layout implementation is authorised')
