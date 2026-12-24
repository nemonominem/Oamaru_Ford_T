const R = await import('/home/user/review-main/src/sim/railway.ts');
const H = await import('/home/user/review-main/src/sim/harbourRail.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
console.log('QUAY_TRACK_X', H.QUAY_TRACK_X, 'link segs', JSON.stringify(R.HARBOUR_LINK_SEGMENTS.map(s => s.kind === 'line' ? [s.x0, s.z0, s.x1, s.z1] : [s.cx, s.cz, s.r])));
const L = R.HARBOUR_LINK.length; let prev = null;
for (let s = 0; s <= L; s += 0.5) { const p = R.HARBOUR_LINK.at(s); const sf = T.getTerrainHeightAndSurface(p.x, p.z, true).surface; if (sf !== prev) { console.log('link s', s, p.x.toFixed(1), p.z.toFixed(1), sf, 'bump', R.railwayBumpAt(p.x + H.NZR_HALF_GAUGE, p.z)); prev = sf; } }
// colliders near the link and main line: nearest
let near = [];
for (const path of [R.MAIN_LINE, R.HARBOUR_LINK]) for (const p of path.points(0.5)) for (const b of T.WORLD_COLLIDERS) { const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX), dz = Math.max(b.minZ - p.z, 0, p.z - b.maxZ); const d = Math.hypot(dx, dz); if (d < 2.2) near.push([path === R.MAIN_LINE ? 'main' : 'link', b.label, d.toFixed(2), p.x.toFixed(1), p.z.toFixed(1)].join(' ')); }
console.log([...new Set(near.map((n) => n.split(' ').slice(0, 2).join(' ')))].slice(0, 20), near.slice(0, 5));
// props/obstructions/potholes/blockades near the tracks
for (const [nm, list] of [['pothole', T.ROAD_POTHOLES], ['obstruction', T.ROAD_OBSTRUCTIONS], ['prop', T.STATIC_PROP_COLLIDERS], ['blockade', T.SIDE_STREET_BLOCKADES]]) for (const o of list) { let dmin = 1e9; for (const path of [R.MAIN_LINE, R.HARBOUR_LINK]) for (const p of path.points(0.5)) dmin = Math.min(dmin, Math.hypot(p.x - o.x, p.z - o.z) - (o.radius ?? 0)); if (dmin < 1.6) console.log(nm, o.id ?? o.label ?? '', o.x, o.z, 'edge to track centre', dmin.toFixed(2)); }
