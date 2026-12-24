import './repo/tests/setup-node.mjs';
const T = await import('./repo/src/sim/terrain.ts');
const R = await import('./repo/src/sim/railway.ts');
const H = await import('./repo/src/sim/harbourRail.ts');
const LH = await import('./repo/src/sim/looseHorses.ts');
const pts = [...R.MAIN_LINE.points(0.25), ...R.HARBOUR_LINK.points(0.25), ...H.harbourRailPoints(0.25)];
const d = (x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));
const lists = { STATIC_PROP_COLLIDERS: T.STATIC_PROP_COLLIDERS, ROAD_OBSTRUCTIONS: T.ROAD_OBSTRUCTIONS, WHARF_MOORING_BOLLARDS: T.WHARF_MOORING_BOLLARDS, TELEGRAPH_POLE_SPECS: T.TELEGRAPH_POLE_SPECS, TREE_GUARD_COORDS: T.TREE_GUARD_COORDS, LOOSE_HORSE_SPOTS: LH.LOOSE_HORSE_SPOTS, RADIATOR_STANDPIPE: [T.RADIATOR_STANDPIPE], OAMARU_LANDMARKS: T.OAMARU_LANDMARKS };
for (const [n, list] of Object.entries(lists)) {
  let c = 0;
  for (const o of list) {
    const x = o.x ?? o[0], z = o.z ?? o[1];
    if (x === undefined) continue;
    const r = o.radius ?? 0.3;
    const gap = d(x, z) - R.TRAIN_HALF_WIDTH - r;
    if (gap < 0.6) { c++; console.log(n, JSON.stringify(o).slice(0, 150), 'gap to train side', gap.toFixed(2), 'isNearAnyTrack', R.isNearAnyTrack(x, z)); }
  }
  console.log(n, list.length, 'items;', c, 'within 0.6 m of a train side');
}
// scenario start points
const S = await import('./repo/src/qa/scenarios/index.ts').catch((e) => (console.log('scenarios not loadable:', String(e).slice(0, 200)), null));
if (S) for (const sc of S.QA_SCENARIOS) { const c = sc.state?.car; if (c && R.isNearAnyTrack(c.x, c.z, 2.2)) console.log('scenario on/near rails:', sc.id, c.x, c.z, 'dist', d(c.x, c.z).toFixed(2)); }
