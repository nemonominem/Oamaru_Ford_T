import { readFileSync } from 'node:fs';
const src = readFileSync('/home/user/review-evening/src/sim/oamaruWorld.ts', 'utf8').split('\n').slice(2505, 2938).join('\n');
const blocks = src.split(/\n    \{\n/).slice(1);
const specs = blocks.map((b) => {
  const num = (k) => { const m = b.match(new RegExp(`\\b${k}: (-?[0-9.]+)`)); return m ? Number(m[1]) : NaN; };
  const str = (k) => { const m = b.match(new RegExp(`\\b${k}: ['"]([^'"]+)['"]`)); return m ? m[1] : ''; };
  return { x: num('x'), z: num('z'), w: num('w'), d: num('d'), floors: num('floors'), facing: str('facing'), variant: str('variant'), title: (b.match(/title: (?:'([^']*)'|"([^"]*)")/) || []).slice(1).find(Boolean) };
});
console.log('specs', specs.length, 'bad', specs.filter((s) => [s.x, s.z, s.w, s.d, s.floors].some(Number.isNaN)).length);
const { HEARTH_BY_TITLE, flueSmoke, SMOKE_RANGE_M } = await import('/home/user/review-scratch/H/copy/src/sim/render/chimneySmoke.ts');
const chimneys = [];
for (const s of specs) {
  if (s.variant === 'clocktower-civic') continue;
  const yaw = s.facing === 'north' ? Math.PI : s.facing === 'west' ? -Math.PI / 2 : s.facing === 'east' ? Math.PI / 2 : 0;
  [-s.w * 0.28, s.w * 0.28].forEach((cx, flue) => {
    const lz = -s.d * 0.22;
    // rotate about Y: x' = x cos + z sin ; z' = -x sin + z cos
    const x = cx * Math.cos(yaw) + lz * Math.sin(yaw), z = -cx * Math.sin(yaw) + lz * Math.cos(yaw);
    chimneys.push({ building: s.title, flue, x: s.x + x, y: 1 + s.floors * 4.15 + 1 + 3.74, z: s.z + z });
  });
}
console.log('chimneys', chimneys.length);
const kinds = {}; for (const c of chimneys) { const k = HEARTH_BY_TITLE[c.building] ?? 'shop'; kinds[k] = (kinds[k] ?? 0) + 1; } console.log(kinds);
const views = [
  { name: 'thames-n-0900', x: -105, z: -26 + 6, yaw: Math.PI, hour: 9, day: 45 },
  { name: 'thames-n-1300', x: -105, z: -26 + 6, yaw: Math.PI, hour: 13, day: 45 },
  { name: 'thames-n-1900', x: -105, z: -26 + 6, yaw: Math.PI, hour: 19, day: 45 },
  { name: 'thames-rain-1500 (June)', x: -105, z: -26 + 6, yaw: Math.PI, hour: 15, day: 173 },
  { name: 'harbour-1700', x: 96 - 6 * Math.sin(1.48), z: 4.5 - 6 * Math.cos(1.48), yaw: 1.48, hour: 17, day: 45 },
  { name: 'winter 18:00 thames', x: -105, z: -20, yaw: Math.PI, hour: 18, day: 172 },
  { name: 'winter 18:00 harbour', x: 90, z: 4, yaw: 1.48, hour: 18, day: 172 },
];
for (const v of views) {
  const eye = { x: v.x, y: 3.5, z: v.z }; const f = { x: Math.sin(v.yaw), z: Math.cos(v.yaw) };
  let inRange = 0, lit = 0, litInView = 0, litBehind = 0;
  for (const c of chimneys) {
    const dx = c.x - eye.x, dy = c.y - eye.y, dz = c.z - eye.z; const d = Math.hypot(dx, dy, dz);
    if (d > SMOKE_RANGE_M) continue; inRange++;
    if (flueSmoke(c, v.hour, v.day) <= 0) continue; lit++;
    ((dx * f.x + dz * f.z) / d > 0.6 ? litInView++ : litBehind++);
  }
  console.log(v.name, 'chimneys in 220 m', inRange, 'lit', lit, 'lit in view cone', litInView, 'lit outside', litBehind);
}
