import './repo/tests/setup-node.mjs';
const T = await import('./repo/src/sim/terrain.ts');
const F = await import('./repo/src/sim/sheepFlock.ts');
const R = await import('./repo/src/sim/railway.ts');
const rects = new Map();
for (const s of F.SHEEP_SPOTS) rects.set(`${s.minX},${s.maxX},${s.minZ},${s.maxZ}`, s);
const cols = T.getActiveWorldColliders('pre-race');
for (const [k, r] of rects) {
  console.log('== paddock', k);
  const surf = {};
  let minH = 1e9, maxH = -1e9, maxSlope = 0, foot = 0, n = 0;
  for (let x = r.minX; x <= r.maxX; x += 0.5) for (let z = r.minZ; z <= r.maxZ; z += 0.5) {
    const s = T.getTerrainHeightAndSurface(x, z);
    surf[s.surface] = (surf[s.surface] ?? 0) + 1; n++;
    const h = T.getRenderedGroundHeight(x, z);
    minH = Math.min(minH, h); maxH = Math.max(maxH, h);
    const hx = T.getRenderedGroundHeight(x + 0.5, z), hz = T.getRenderedGroundHeight(x, z + 0.5);
    maxSlope = Math.max(maxSlope, Math.abs(hx - h) / 0.5, Math.abs(hz - h) / 0.5);
    if (T.isOnFootpath(x, z)) foot++;
  }
  console.log(' surfaces', JSON.stringify(surf), 'height', minH.toFixed(2), maxH.toFixed(2), 'max slope (rise/run)', maxSlope.toFixed(2), 'footpath samples', foot, 'of', n);
  for (const c of cols) {
    if (c.maxX > r.minX && c.minX < r.maxX && c.maxZ > r.minZ && c.minZ < r.maxZ) console.log(' collider inside/overlapping:', c.label, JSON.stringify({ minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ }));
  }
  for (const [n2, list] of [['STATIC_PROP', T.STATIC_PROP_COLLIDERS], ['ROAD_OBSTRUCTION', T.ROAD_OBSTRUCTIONS], ['POLE', T.TELEGRAPH_POLE_SPECS], ['TREE_GUARD', T.TREE_GUARD_COORDS], ['LANDMARK', T.OAMARU_LANDMARKS]]) {
    for (const o of list ?? []) {
      const x = o.x ?? o[0], z = o.z ?? o[1];
      if (x > r.minX - 1 && x < r.maxX + 1 && z > r.minZ - 1 && z < r.maxZ + 1) console.log(' ', n2, JSON.stringify(o).slice(0, 140));
    }
  }
  for (const rr of T.ROAD_RIBBON_SPECS ?? []) { /* skip */ }
}
console.log('road ribbons', JSON.stringify(T.ROAD_RIBBON_SPECS).slice(0, 1500));
console.log('scenario car surface', JSON.stringify(T.getTerrainHeightAndSurface(35, 118)), T.getTerrainHeightAndSurface(20,118).surface, T.getTerrainHeightAndSurface(0,118).surface);
for (const s of F.SHEEP_SPOTS) console.log('spot', s.x, s.z, T.getTerrainHeightAndSurface(s.x, s.z).surface, T.getRenderedGroundHeight(s.x, s.z).toFixed(2));
