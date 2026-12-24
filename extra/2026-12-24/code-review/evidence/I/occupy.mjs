const H = await import('./repo/src/sim/harbourRail.ts');
const { SHUNTER_BOXES, SHUNTER_OFFSETS } = await import('./repo/src/sim/railStock.ts');
// where the walker's line x = 86.2 meets the track
let sX = 0, best = 1e9;
for (let s = 0; s <= H.HARBOUR_RAIL_LENGTH; s += 0.01) { const p = H.harbourRailAt(s); if (p.z < -40 && Math.abs(p.x - 86.2) < best) { best = Math.abs(p.x - 86.2); sX = s; } }
const P = H.harbourRailAt(sX);
const { sMin, sMax } = H.shunterRange(false);
const amp = (sMax - sMin) / 2, period = 2 * Math.PI / (1.5 / Math.max(1, amp));
let occ = 0, n = 0, passes = 0, was = false;
for (let t = 0; t < period; t += 0.05) { const s = H.shunterArcLength(t, false); n++;
  // vehicle i centre at s - offset (engine first, wagons behind): offsets from railStock
  const on = SHUNTER_BOXES.some((b, i) => { const c = s - SHUNTER_OFFSETS[i]; return sX <= c + b.front + 0.42 && sX >= c - b.rear - 0.42; });
  if (on) occ++; if (on && !was) passes++; was = on; }
console.log('crossing at s', sX.toFixed(1), 'point', P.x.toFixed(2), P.z.toFixed(2), 'range', sMin.toFixed(1), sMax.toFixed(1), 'offsets', SHUNTER_OFFSETS.map((o) => o.toFixed(2)).join(','), 'period s', period.toFixed(0), 'occupied share', (occ / n).toFixed(3), 'seconds', (occ * 0.05).toFixed(0), 'passes', passes);
// walker: 48 m route at 1.44 m/s, crosses twice per there-and-back
const lap = 2 * 48 / 1.44; console.log('walker there-and-back s', lap.toFixed(0), 'expected walk-throughs per hour ~', (3600 / lap * 2 * (occ / n)).toFixed(1));
