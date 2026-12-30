import json
from lidar_common import OUT_ROOT, assert_same_keys, GEOMETRY_HASH_WARNING
root = OUT_ROOT
targets=json.loads((root/'targets.json').read_text())['targets']
heights={layout:json.loads((root/f'heights-{layout}.json').read_text()) for layout in ('1911','now')}
merged={'datum':'game-relative per layout; DEM comparison will separately use NZVD2016 relative to its own corner','layouts':heights}
(root/'current-heights.json').write_text(json.dumps(merged,indent=1))
print('LINE 3 — current game heights at the exported ids')
print('merged path',root/'current-heights.json','bytes',(root/'current-heights.json').stat().st_size)
allkeys={t['key'] for t in targets}
seen=set()
print('GEOMETRY HASH WARNING', GEOMETRY_HASH_WARNING)
for layout,d in heights.items():
    expected={t['key'] for t in targets if t['worldByLayout'][layout] is not None}
    got={r['key'] for r in d['rows']}
    assert_same_keys(expected, [r['key'] for r in d['rows']], layout)
    seen|=got
    outside=[r for r in d['rows'] if r['outsideWorldEdge']]
    print(layout,'rows',len(d['rows']),'expected',len(expected),'cornerWorld',d['cornerWorld'],'cornerHeight_m_game',d['cornerHeight'],'cornerBase',d['cornerBase'])
    print(layout,'datum',d['datum'])
    print(layout,'baseDatum',d['baseDatum'])
    print(layout,'outside WORLD_EDGE',len(outside),'water',sum(r['onWater'] for r in d['rows']))
    print(layout,'caveats',json.dumps(d['caveats']))
missing=allkeys-seen
print('targets with no current height in either layout',len(missing),sorted(missing)[:10])
assert not missing
print('selected rows: layout | key | rendered m game | rel corner | base rel corner | rendered-base | surface | outside')
selected=['datum-corner','sourced-memorial:plan-508','comparison-memorial:centreline-489.6','sourced-memorial:osm-node-489.6','current-memorial:centre',
          'sourced-railway-thames-crossing','current-mainline-sourced-thames','current-crossing:thames:centre',
          'current-building:empire-hotel:front','current-building:bank-nsw:front','current-building:national-bank:front']
for key in selected:
    for layout,d in heights.items():
        r=next((r for r in d['rows'] if r['key']==key),None)
        if r: print(layout,'|',key,'|',format(r['height'],'.6f'),'|',format(r['gameRelativeToCorner'],'.6f'),'|',format(r['baseRelativeToCorner'],'.6f'),'|',format(r['renderedMinusBase'],'.6f'),'|',r['surface'],'|',r['outsideWorldEdge'])
print('narrowed/frontage control centre heights and computed scales:')
for t in targets:
    if t['kind']=='frontage' and t['point']=='centre' and (abs(t['extra']['scale']-1)>1e-9 or t['id']=='harbour-board'):
        vals=[]
        for layout,d in heights.items():
            r=next(r for r in d['rows'] if r['key']==t['key'])
            vals.append(f"{layout} rel {r['gameRelativeToCorner']:.6f} base {r['baseRelativeToCorner']:.6f} {r['surface']}")
        print(t['id'],'scale',format(t['extra']['scale'],'.12f'),'; '.join(vals))
print('largest local game gradients (0.5 m finite differences; edges may be discontinuous):')
grads=sorted(((r['gameGradient'],layout,r['key'],r['surface']) for layout,d in heights.items() for r in d['rows']),reverse=True)
for g,layout,key,surface in grads[:10]: print(layout,key,surface,format(g,'.6f'))
print('LINE 3 PASS')
