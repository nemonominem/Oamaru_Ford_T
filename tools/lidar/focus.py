import csv, json
from collections import Counter, defaultdict
from lidar_common import OUT_ROOT as ROOT
data = json.loads((ROOT / 'elevation-join.json').read_text())
rows = data['rows']
focus_names = {'above-bridge','empire-banks','memorial','live-crossing','planned-crossing','narrowed-frontages','frontage-control'}
focus = [r for r in rows if focus_names.intersection(r['focus'])]
fields = ['key','layout','kind','id','point','owner','focus','plan','planBasis','world','nztm','demHeight','demRelativeToCorner',
          'gameHeight','gameRelativeToCorner','baseRelativeToCorner','renderedMinusBase','deltaGameMinusDemRelative',
          'baseDeltaGameMinusDemRelative','margin','marginComponents','withinMargin','classification','flags','surface',
          'outsideWorldEdge','demSlopeGradient','slopeNote','centredMinusHeld','nearestMinusHeld']
with open(ROOT / 'focus-table.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    for r in focus:
        w.writerow({k: (json.dumps(r.get(k), separators=(',', ':')) if isinstance(r.get(k), (list, dict)) else r.get(k)) for k in fields})
summary = {
    'rows': len(focus),
    'byFocus': dict(Counter(name for r in focus for name in r['focus'] if name in focus_names)),
    'byClassification': dict(Counter(r['classification'] for r in focus)),
    'note': 'Full point-level required focus table; printed log shows decisive rows and aggregates. Holds are not accepted corrections.',
}
(ROOT / 'focus-summary.json').write_text(json.dumps(summary, indent=1))

print('LINE 6 — required focus table')
print('full table', ROOT / 'focus-table.csv', 'bytes', (ROOT / 'focus-table.csv').stat().st_size)
print('summary', json.dumps(summary, sort_keys=True))

def val(v):
    return 'None' if v is None else format(v, '.6f')
def show(r):
    print(r['key'], '|', r['layout'], '| plan', [round(v, 6) for v in r['plan']],
          '| DEM', val(r['demHeight']), 'rel', val(r['demRelativeToCorner']),
          '| game', val(r['gameHeight']), 'rel', val(r['gameRelativeToCorner']),
          '| baseRel', val(r['baseRelativeToCorner']), '| delta', val(r['deltaGameMinusDemRelative']),
          '| margin', val(r['margin']), '|', r['classification'], '| flags', ','.join(r['flags']),
          '| surface', r['surface'], 'outside', r['outsideWorldEdge'])
def selected(keys):
    for key in keys:
        for r in rows:
            if r['key'] == key:
                show(r)

print('\nMEMORIAL — PLAN, centred comparison, actual OSM node and current centre')
selected(['sourced-memorial:plan-508','comparison-memorial:centreline-489.6','sourced-memorial:osm-node-489.6','current-memorial:centre'])
print('\nRAILWAY CROSSINGS — planned and live')
selected(['sourced-railway-thames-crossing','current-mainline-sourced-thames','current-crossing:thames:centre','current-crossing:severn:centre'])
print('\nEMPIRE HOTEL AND BANKS — sourced plot and current building front/middle')
for r in rows:
    if 'empire-banks' in r['focus'] and r['point'] in ('front','middle'):
        show(r)
print('\nNARROWED FRONTAGES AND HARBOUR BOARD CONTROL — exact footprint centres')
for r in rows:
    if r['kind'] == 'frontage' and r['point'] == 'centre' and ('narrowed-frontages' in r['focus'] or r['id'] == 'harbour-board'):
        print('scale', format(r['extra']['scale'], '.12f'), end=' ')
        show(r)
print('\nABOVE-BRIDGE CURRENT ROAD SUMMARIES — centre delta and range over centre/corners')
groups = defaultdict(list)
for r in rows:
    if r['kind'] == 'road' and 'above-bridge' in r['focus']:
        groups[(r['id'], r['layout'])].append(r)
for (ident, layout), rs in sorted(groups.items()):
    centre = next(r for r in rs if r['point'] == 'centre')
    deltas = [r['deltaGameMinusDemRelative'] for r in rs if r['deltaGameMinusDemRelative'] is not None]
    flags = sorted({f for r in rs for f in r['flags']})
    print(ident, layout, 'centreDelta', val(centre['deltaGameMinusDemRelative']),
          'range', val(min(deltas)), val(max(deltas)), 'centreMargin', val(centre['margin']),
          'class', centre['classification'], 'flags', ','.join(flags))
print('\nABOVE-BRIDGE SOURCED STREET SUMMARIES — range over exported vertices')
groups = defaultdict(list)
for r in rows:
    if r['kind'] == 'street' and 'above-bridge' in r['focus']:
        groups[(r['id'], r['layout'])].append(r)
for (ident, layout), rs in sorted(groups.items()):
    deltas = [r['deltaGameMinusDemRelative'] for r in rs if r['deltaGameMinusDemRelative'] is not None]
    flags = sorted({f for r in rs for f in r['flags']})
    print(ident, layout, 'range', val(min(deltas)), val(max(deltas)), 'flags', ','.join(flags))
print('LINE 6 PASS — focus table complete; classifications and holds unchanged')
