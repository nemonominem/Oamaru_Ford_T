const R = await import('/home/user/review-main/src/sim/railway.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const { SHUNTER_CONSIST, SHUNTER_OFFSETS } = await import('/home/user/review-main/src/sim/railStock.ts');
const flush = (s) => ['cobbles','macadam','wharf','gravel'].includes(s);
const top = (x, z) => { const s = T.getTerrainHeightAndSurface(x, z, true).surface; return flush(s) ? T.getRenderedGroundHeight(x, z) + 0.012 : T.getTerrainHeightAndSurface(x, z, false).height + 0.052; };
const at = (s) => { const p = R.MAIN_LINE.at(s); return top(p.x, p.z); };
const L = R.MAIN_LINE.length;
const rows = [];
for (let s = 0; s <= L; s += 10) { const p = R.MAIN_LINE.at(s); rows.push(`${s}:(${p.x.toFixed(0)},${p.z.toFixed(0)}) ${at(s).toFixed(2)} g${(((at(Math.min(L, s + 5)) - at(Math.max(0, s - 5))) / 10) * 100).toFixed(1)}%`); }
console.log(rows.join('\n'));
// worst end error per vehicle inside the drivable map
const E = T.WORLD_EDGE; let worst = { err: 0 };
for (let s = 25; s <= L - 25; s += 0.25) for (let i = 0; i < SHUNTER_CONSIST.length; i++) {
  const c = s - SHUNTER_OFFSETS[i]; const h = SHUNTER_CONSIST[i].halfLength; const p = R.MAIN_LINE.at(c);
  if (p.x < E.minX || p.z < E.minZ || p.x > E.maxX) continue;
  const err = Math.max(Math.abs(at(c + h) - at(c)), Math.abs(at(c - h) - at(c)));
  if (err > worst.err) worst = { err, s: c, x: p.x, z: p.z, i };
}
console.log('worst vehicle end float/sink inside map', worst);
for (const x of [-104, -152]) { const s = 164.6858347057704 + (70 - x); console.log('at crossing x', x, 'engine ends', (at(s + 3.55) - at(s)).toFixed(3), (at(s - 3.55) - at(s)).toFixed(3), 'wagon ends', (at(s + 2.665) - at(s)).toFixed(3), (at(s - 2.665) - at(s)).toFixed(3)); }
