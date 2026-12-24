const R = await import('/home/user/review-main/src/sim/railway.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const seen = new Map();
for (const [nm, path] of [['main', R.MAIN_LINE], ['link', R.HARBOUR_LINK]]) for (const p of path.points(0.5)) for (const b of T.WORLD_COLLIDERS) { const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX), dz = Math.max(b.minZ - p.z, 0, p.z - b.maxZ); const d = Math.hypot(dx, dz); const k = nm + ' | ' + b.label; if (d < 3 && (!seen.has(k) || seen.get(k).d > d)) seen.set(k, { d, x: p.x, z: p.z, box: [b.minX, b.maxX, b.minZ, b.maxZ], blockade: !!b.isBlockade }); }
for (const [k, v] of seen) console.log(k, v.d.toFixed(2), 'at', v.x.toFixed(1), v.z.toFixed(1), JSON.stringify(v.box), v.blockade ? 'BLOCKADE' : '');
// the test only checks MAIN_LINE against colliders; check the LINK the same way (1.4 m)
let linkBad = 0; for (const p of R.HARBOUR_LINK.points(0.5)) for (const b of T.WORLD_COLLIDERS) if (p.x > b.minX - 1.4 && p.x < b.maxX + 1.4 && p.z > b.minZ - 1.4 && p.z < b.maxZ + 1.4) { linkBad++; if (linkBad < 4) console.log('LINK within 1.4 of', b.label, p.x.toFixed(1), p.z.toFixed(1)); }
console.log('link pts inside collider+1.4:', linkBad, 'on footpath:', R.HARBOUR_LINK.points(0.5).filter((p) => T.isOnFootpath(p.x, p.z)).length);
for (const mode of ['pre-race', 'race']) { const act = T.getActiveWorldColliders(mode); let n = 0; for (const path of [R.MAIN_LINE, R.HARBOUR_LINK]) for (const p of path.points(0.5)) for (const b of act) if (p.x > b.minX - 1.15 && p.x < b.maxX + 1.15 && p.z > b.minZ - 1.15 && p.z < b.maxZ + 1.15) n++; console.log(mode, 'track points within train half-width of an active collider:', n); }
for (const o of T.SIDE_STREET_BLOCKADES) { let dmin = 1e9; for (const path of [R.MAIN_LINE, R.HARBOUR_LINK]) for (const p of path.points(0.5)) dmin = Math.min(dmin, Math.hypot(p.x - o.x, p.z - o.z)); if (dmin < 8) console.log('blockade', JSON.stringify(o).slice(0, 160), 'dist to track', dmin.toFixed(1)); }
