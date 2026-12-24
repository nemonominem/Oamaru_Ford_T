import { readFileSync } from 'node:fs';
const R = await import('./repo/src/sim/railway.ts');
const H = await import('./repo/src/sim/harbourRail.ts');
const pts = [...R.MAIN_LINE.points(0.25), ...R.HARBOUR_LINK.points(0.25), ...H.harbourRailPoints(0.25)];
const d = (x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));
const src = readFileSync('./repo/src/qa/scenarios/index.ts', 'utf8');
const ids = [...src.matchAll(/^\s{4}id: '([^']+)'/gm)].map((m) => [m.index, m[1]]);
let n = 0;
for (const m of src.matchAll(/car: \{\s*x: (-?[\d.]+),\s*z: (-?[\d.]+)/g)) {
  n++;
  const id = ids.filter(([i]) => i < m.index).at(-1)?.[1];
  const dist = d(+m[1], +m[2]);
  if (dist < 3.2) console.log(id, m[1], m[2], 'centre to track', dist.toFixed(2));
}
console.log(n, 'scenario car starts parsed;', ids.length, 'ids');
