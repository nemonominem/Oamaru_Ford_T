const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const sums = (r) => { let total = 0, ticks = 0, lastJ = r.startJ; for (const s of r.seen) { const d = s.j - lastJ; if (d > 1e-6) { total += d; ticks++; } lastJ = s.j; } return { total, ticks }; };
for (const [surf, mph, side, yr, sa] of [['wharf', 40.3, 7.8, 2.6, 0.4625], ['macadam', 34, 7.5, 2.7, 0.52], ['macadam', 30, 6, 2.2, 0.5], ['macadam', 25, 5, 1.9, 0.5], ['cobbles', 20, 4, 1.5, 0.5]]) {
  const r = slide(physics, { spot: spots[surf], mph, sideMps: side, yawRate: yr, steerAngle: sa, secs: 2, controls: { steer: -sa / 0.56 } });
  const s = sums(r);
  console.log(surf, { mph, side, yr, sa }, 'max gain in a tick J', r.maxGainJ.toFixed(2), 'gaining ticks', s.ticks, 'sum J', s.total.toFixed(1), 'of start J', r.startJ.toFixed(0));
}
let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = Number(process.argv[3] ?? 6000); let bad = 0, worst = { g: 0 }, worstSum = { s: 0 };
const surfaces = ['macadam', 'cobbles', 'wharf']; const W = ['dry', 'rain', 'snow'];
for (let k = 0; k < N; k++) {
  const first = rnd() * 2 - 1, then = rnd() * 2 - 1, tSwitch = rnd() * 1.2;
  const start = { spot: spots[surfaces[k % 3]], weather: W[Math.floor(k / 3) % 3], mph: 5 + rnd() * 40, sideMps: (rnd() * 2 - 1) * 8, yawRate: (rnd() * 2 - 1) * 3, steerAngle: (rnd() * 2 - 1) * 0.56 };
  const r = slide(physics, { ...start, secs: 1.5, controls: (t) => ({ steer: t < tSwitch ? first : then }) });
  if (r.maxGainJ > 1e-6) { bad++; const s = sums(r); const rec = { g: +r.maxGainJ.toFixed(2), sum: +s.total.toFixed(1), ticks: s.ticks, start: { ...start, spot: surfaces[k % 3] }, first, then, tSwitch };
    if (r.maxGainJ > worst.g) worst = rec; if (s.total > worstSum.s) worstSum = { s: s.total, rec }; }
}
console.log('random coasting runs', N, 'with a tick where the tyres added energy:', bad, '\nworst tick', JSON.stringify(worst), '\nworst sum', JSON.stringify(worstSum.rec));
