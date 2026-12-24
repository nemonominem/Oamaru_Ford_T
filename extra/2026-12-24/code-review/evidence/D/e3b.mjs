const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
// directed: sliding right, yawing right, steering right (catching a slide)
for (const [mph, side, yr, sa] of [[38.5, -7.55, -2.62, -0.481], [30, -6, -2.0, -0.5], [25, -5, -1.5, -0.56], [20, -4, -1.2, -0.56], [30, -3, -1.0, -0.3]]) {
  const r = run({ mph, sideMps: side, yawRate: yr, steerAngle: sa, secs: 2, controls: { steer: -sa / 0.56 } });
  let total = 0, ticks = 0, lastJ = r.startJ;
  for (const s of r.seen) { const d = s.j - lastJ; if (d > 1e-6) { total += d; ticks++; } lastJ = s.j; }
  console.log({ mph, side, yr, sa }, 'maxGainJ/tick', r.maxGainJ.toFixed(2), 'ticks gaining', ticks, 'sum of gains J', total.toFixed(1), 'startJ', r.startJ.toFixed(0), 'endJ', r.endJ.toFixed(0));
}
// big random search with correlated steering incl. initial steerAngle
let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = Number(process.argv[3] ?? 6000);
let bad = 0, worst = { g: 0 };
const surfaces = ['macadam', 'cobbles', 'grass', 'gravel', 'wharf']; const W = ['dry', 'rain', 'snow'];
for (let k = 0; k < N; k++) {
  const first = rnd() * 2 - 1, then = rnd() * 2 - 1, tSwitch = rnd() * 1.2;
  const start = { spot: spots[surfaces[k % 5]], weather: W[Math.floor(k / 5) % 3], mph: -5 + rnd() * 50, sideMps: (rnd() * 2 - 1) * 8, yawRate: (rnd() * 2 - 1) * 3, steerAngle: (rnd() * 2 - 1) * 0.56 };
  const r = run({ ...start, secs: 1.5, controls: (t) => ({ steer: t < tSwitch ? first : then }) });
  if (r.maxGainJ > 1e-6) { bad++; if (r.maxGainJ > worst.g) worst = { g: r.maxGainJ, start: { ...start, spot: surfaces[k % 5] }, first, then, tSwitch }; }
}
console.log('random full-physics coasting runs', N, 'with a gaining tick:', bad, 'worst', JSON.stringify(worst));
