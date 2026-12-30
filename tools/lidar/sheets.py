import json, sys
from types import SimpleNamespace
from PIL import Image
from lidar_common import REPO, OUT_ROOT as ROOT, margin_excess
from sheet_runtime import load_check_sheet_renderer

sys.path.insert(0, str(REPO / 'tools/measure'))
# Legacy custom elevation sheets reuse the checked renderer's definitions without
# executing its CLI. Recipe 17 uses the check_sheet.py CLI for its required sheets.
ns = load_check_sheet_renderer(REPO)
checked_table, sheet = ns['table'], ns['sheet']
def ascii_text(value):
    text = str(value).replace('—', '-').replace('–', '-').replace('×', 'x').replace('→', '->').replace('±', '+/-').replace('’', "'")
    return text.encode('ascii', 'replace').decode('ascii')
def table(rows, head, wide, size=20):
    safe_rows = [([ascii_text(cell) for cell in cells], wrong) for cells, wrong in rows]
    safe_head = [(ascii_text(name), share) for name, share in head]
    return checked_table(safe_rows, safe_head, wide, size)

rows = json.loads((ROOT / 'elevation-join.json').read_text())['rows']
correction = json.loads((ROOT / 'correction-register.json').read_text())['summary']
join_summary = json.loads((ROOT / 'elevation-summary.json').read_text())

def f(v, n=2):
    return '—' if v is None else f'{v:.{n}f}'
def short(key):
    return (key.replace('sourced-memorial:', 'M:').replace('comparison-memorial:', 'constructed M:').replace('current-memorial:', 'current M:')
            .replace('sourced-railway-thames-crossing', 'plan rail crossing')
            .replace('current-mainline-sourced-thames', 'live rail × sourced Thames')
            .replace('current-crossing:', 'live crossing:').replace('sourced-plot:', 'plot:')
            .replace('current-building:', 'built:').replace('current-road:', 'road:')
            .replace('current-footpath:', 'walk:').replace('current-frontage:', 'frontage:'))
def flagshort(r):
    mapping = {'extrapolated-outside-WORLD_EDGE':'outside edge','hybrid-1911-height-function':'hybrid 1911',
               'outside-margin-2021-discrepancy':'outside margin','pixel-centre-method-over-0.2m':'method>0.2',
               'steep-nearest-control-over-0.2m':'nearest>0.2','slope-fallback':'slope fallback',
               'rendered-base-lift-over-0.2m':'lift>0.2','water':'water','wharf-deck':'wharf'}
    return ','.join(mapping.get(x, x) for x in r['flags']) or '—'
def hold(r):
    return r['classification'] != 'within baseline margin' or bool(r['flags'])

def numeric_table(rs, kind='focus'):
    if kind == 'margin':
        head = [('id',.25),('lay',.05),('vert',.06),('anchor',.07),('slope',.07),('slope×H',.08),('method',.08),('margin',.08),('flags',.26)]
        data = [([short(r['key']), r['layout'], f(r['marginComponents']['demVertical95']), f(r['marginComponents']['anchorHorizontal']),
                  f(r['marginComponents']['demSlopeGradient'],3), f(r['marginComponents']['slopeTimesHorizontal']),
                  f(r['marginComponents']['absolutePixelCentreMethodDifference']), f(r['margin']), flagshort(r)], hold(r)) for r in rs]
    else:
        head = [('id',.28),('lay',.05),('plan x,y',.15),('DEM rel',.08),('game rel',.08),('delta',.08),('margin',.08),('flags / class',.20)]
        data = [([short(r['key']), r['layout'], f'{r["plan"][0]:.1f},{r["plan"][1]:.1f}', f(r['demRelativeToCorner']),
                  f(r['gameRelativeToCorner']), f(r['deltaGameMinusDemRelative']), f(r['margin']),
                  (flagshort(r) + ' / ' + ('within' if not hold(r) else 'HOLD'))], hold(r)) for r in rs]
    return table(data, head, 2400 - 48, 16)

def render(name, title, tables, opens):
    out = ROOT / name
    a = SimpleNamespace(title=ascii_text(title), ref=ascii_text('REF-094 / REF-095 / REF-099 / REF-104 / C-253; recipe 16 local numeric join'), out=str(out),
                        guess=[ascii_text('Raw DEM is 2021 NZVD2016, not 1914 ground'), ascii_text('No altitude-correction acceptance; C-253 read-only research baseline only')],
                        open=[ascii_text(text) for text in opens])
    try:
        sheet(a, [], [], tables, passed='For the eye: nothing is measured on this sheet')
    except SystemExit as e:
        if e.code not in (0, None):
            raise
    with Image.open(out) as im:
        print('RENDERED', out, im.size, im.mode)

memorial_keys = ['sourced-memorial:plan-508','comparison-memorial:centreline-489.6','sourced-memorial:osm-node-489.6','current-memorial:centre',
                 'sourced-railway-thames-crossing','current-mainline-sourced-thames','current-crossing:thames:centre','current-crossing:severn:centre']
focus_rows = [r for key in memorial_keys for r in rows if r['key'] == key]
bank_rows = [r for r in rows if 'empire-banks' in r['focus'] and r['point'] in ('front','middle')]
assert len(focus_rows) == 16 and len(bank_rows) == 24
assert all(r['demHeight'] is not None for r in focus_rows + bank_rows)
render('elevation-focus.jpg', 'LiDAR elevation baseline — memorial, crossings, banks and hotel (2021 comparison, not corrections)',
       [numeric_table(focus_rows), numeric_table(bank_rows)],
       ['647 of 662 required-focus rows are held; 15 are within margin', 'Memorial target is held for 2008 relocation evidence (C-253); no move is authorised', 'No layout implementation is authorised'])

now_rows = [r for r in rows if r['layout'] == 'now' and r['deltaGameMinusDemRelative'] is not None]
largest = sorted(now_rows, key=lambda r: abs(r['deltaGameMinusDemRelative']), reverse=True)[:30]
def excess(row):
    return margin_excess(row['deltaGameMinusDemRelative'], row['margin'])
margin_rows = sorted((r for r in now_rows if excess(r) is not None), key=excess, reverse=True)[:12]
summary_rows = [
    ('Joined point/layout rows', str(join_summary['rows']), 'DEM and current game joined by id and layout'),
    ('Within baseline margin', str(join_summary['classifications'].get('within baseline margin', 0)), 'Numeric comparison only; still not implementation acceptance'),
    ('Evidence-insufficient holds', str(join_summary['classifications'].get('evidence insufficient', 0)), 'Includes hybrid, extrapolated, method and correction holds'),
    ('Outside-margin 2021 discrepancies', str(join_summary['flags'].get('outside-margin-2021-discrepancy', 0)), 'Not confirmed 1914 errors'),
    ('Correction-register owner ids', str(correction['groups']), 'Every owner-id group remains unresolved'),
    ('Numeric corrections derived', str(correction['corrected']), 'No correction factor invented'),
    ('Altitude-correction acceptances found', str(correction['altitudeSpecificAcceptancesFound']), 'C-253 accepts read-only research baseline only; no correction or altitude guess accepted'),
]
summary_table = table([([a,b,c], False) for a,b,c in summary_rows], [('measure',.30),('value',.12),('meaning',.58)], 2400-48, 17)
render('elevation-discrepancies.jpg', 'LiDAR elevation baseline — largest now-layout discrepancies and margin budget',
       [numeric_table(largest), numeric_table(margin_rows, 'margin'), summary_table],
       ['Largest deltas include horizontal-placement and landform questions; altitude alone is not diagnosed', 'All 1911 rows are held because the current height function is hybrid', '229 owner-id correction groups unresolved; dependent slices blocked'])
print('LINE 8 RENDER PASS — numeric tables and eye-only elevation sheets rendered; inspection still required')
