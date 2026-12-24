const R = await import('/home/user/review-main/src/sim/railway.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const flush = (s) => ['cobbles','macadam','wharf','gravel'].includes(s);
const top = (x, z) => { const s = T.getTerrainHeightAndSurface(x, z, true).surface; return flush(s) ? T.getRenderedGroundHeight(x, z) + 0.012 : T.getTerrainHeightAndSurface(x, z, false).height + 0.052; };
let prevSurf = null, minH = 1e9, maxH = -1e9, maxSlope = 0, maxSlopeAt = 0, maxStep = 0, maxStepAt = null;
const L = R.MAIN_LINE.length;
let prevTop = null;
for (let s = 0; s <= L; s += 0.5) {
  const p = R.MAIN_LINE.at(s);
  const surf = T.getTerrainHeightAndSurface(p.x, p.z, true).surface;
  const h = top(p.x, p.z);
  if (surf !== prevSurf) { console.log('s', s.toFixed(1), 'x', p.x.toFixed(1), 'z', p.z.toFixed(1), surf, 'top', h.toFixed(3), 'footpath', T.isOnFootpath(p.x, p.z)); prevSurf = surf; }
  if (prevTop !== null && Math.abs(h - prevTop) > maxStep) { maxStep = Math.abs(h - prevTop); maxStepAt = [s, p.x, p.z]; }
  prevTop = h;
  minH = Math.min(minH, h); maxH = Math.max(maxH, h);
}
console.log('rail top range', minH.toFixed(2), maxH.toFixed(2), 'max step over 0.5 m', maxStep.toFixed(3), maxStepAt);
// train pitch: difference between vehicle ends
let worst = 0, worstAt = 0;
for (let s = 4; s <= L - 4; s += 0.5) {
  const a = R.MAIN_LINE.at(s - 3.55), b = R.MAIN_LINE.at(s + 3.55), c = R.MAIN_LINE.at(s);
  const mid = top(c.x, c.z); const ea = top(a.x, a.z), eb = top(b.x, b.z);
  const float = Math.max(Math.abs(mid - ea), Math.abs(mid - eb));
  if (float > worst) { worst = float; worstAt = s; }
}
const w = R.MAIN_LINE.at(worstAt);
console.log('engine end vs rail top worst', worst.toFixed(3), 'm at s', worstAt, w.x.toFixed(1), w.z.toFixed(1));
// crossing profile along the road through Thames
for (const x of [-104, -100, -108, -152]) {
  const row = [];
  for (let z = -106; z <= -102.001; z += 0.25) row.push(`${z.toFixed(2)}:${T.getRenderedGroundHeight(x, z).toFixed(3)}/${T.getTerrainHeightAndSurface(x, z).bumpAmplitude?.toFixed(3)}`);
  console.log('x', x, row.join(' '));
}
// across the walk gap
for (const x of [-113, -112, -111.4, -96.6, -96, -95, -94]) console.log('x', x, 'z-104', T.getRenderedGroundHeight(x, -104).toFixed(3), T.getTerrainHeightAndSurface(x, -104, true).surface, 'z-106', T.getRenderedGroundHeight(x, -106).toFixed(3), T.isOnFootpath(x, -106), 'z-105', T.getRenderedGroundHeight(x, -105).toFixed(3), T.isOnFootpath(x,-105));
console.log('edge', T.WORLD_EDGE);
