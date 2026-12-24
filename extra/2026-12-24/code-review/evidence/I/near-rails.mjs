import './repo/tests/setup-node.mjs';
const T = await import('./repo/src/sim/terrain.ts');
const R = await import('./repo/src/sim/railway.ts');
const H = await import('./repo/src/sim/harbourRail.ts');
const { SHUNTER_BOXES, SHUNTER_REAR_REACH } = await import('./repo/src/sim/railStock.ts');
const LH = await import('./repo/src/sim/looseHorses.ts');
const HALF = R.TRAIN_HALF_WIDTH;
function tracks(race) {
  const { sMin, sMax } = H.shunterRange(race);
  const harbour = [];
  for (let s = sMin - SHUNTER_REAR_REACH; s <= sMax + SHUNTER_BOXES[0].front; s += 0.25) harbour.push(H.harbourRailAt(s));
  return { main: R.MAIN_LINE.points(0.25), link: R.HARBOUR_LINK.points(0.25), harbour };
}
const toRect = (p, c) => Math.hypot(Math.max(c.minX - p.x, 0, p.x - c.maxX), Math.max(c.minZ - p.z, 0, p.z - c.maxZ));
const toPoint = (pts, x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));
console.log('SHUNTER_BOXES', JSON.stringify(SHUNTER_BOXES), 'HALF', HALF);
for (const mode of ['pre-race', 'race']) {
  const tr = tracks(mode === 'race');
  console.log('== mode', mode);
  for (const c of T.getActiveWorldColliders(mode)) {
    for (const [name, pts] of Object.entries(tr)) {
      const gap = Math.min(...pts.map((p) => toRect(p, c))) - HALF;
      if (gap < 0.5) console.log('collider', name, (c.label ?? '?'), JSON.stringify({minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ}), 'gap', gap.toFixed(2));
    }
  }
}
const tr = tracks(false);
for (const [n, list] of [['ROAD_OBSTRUCTIONS', T.ROAD_OBSTRUCTIONS], ['STATIC_PROP_COLLIDERS', T.STATIC_PROP_COLLIDERS], ['LOOSE_HORSE_SPOTS', LH.LOOSE_HORSE_SPOTS], ['LANDMARKS', T.LANDMARKS ?? []]]) {
  console.log('==', n, list?.length);
  for (const o of list ?? []) for (const [name, pts] of Object.entries(tr)) {
    const d = toPoint(pts, o.x, o.z) - HALF;
    if (d < 1.2) console.log(n, name, JSON.stringify(o).slice(0, 160), 'centre gap', d.toFixed(2));
  }
}
console.log(Object.keys(T).join(' '));
