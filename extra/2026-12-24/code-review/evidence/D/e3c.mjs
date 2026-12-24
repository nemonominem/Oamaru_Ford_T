const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = Number(process.argv[3] ?? 6000);
let bad = 0, worst = { g: 0 }, sumWorst = { s: 0 };
const surfaces = ['macadam', 'cobbles', 'grass', 'gravel', 'wharf']; const W = ['dry', 'rain', 'snow'];
for (let k = 0; k < N; k++) {
  const first = rnd() * 2 - 1, then = rnd() * 2 - 1, tSwitch = rnd() * 1.2, brake = 0.06 + rnd() * 0.94;
  const start = { spot: spots[surfaces[k % 5]], weather: W[Math.floor(k / 5) % 3], mph: 5 + rnd() * 40, sideMps: (rnd() * 2 - 1) * 8, yawRate: (rnd() * 2 - 1) * 3, steerAngle: (rnd() * 2 - 1) * 0.56 };
  const r = run({ ...start, secs: 1.5, controls: (t, car) => ({ steer: t < tSwitch ? first : then, brakeInput: (car.vx * Math.sin(car.yaw) + car.vz * Math.cos(car.yaw)) > 1.0 ? brake : 0 }) });
  let total = 0, lastJ = r.startJ; for (const s of r.seen) { const d = s.j - lastJ; if (d > 1e-6) total += d; lastJ = s.j; }
  if (r.maxGainJ > 1e-6) { bad++; const rec = { g: r.maxGainJ, sum: total, start: { ...start, spot: surfaces[k % 5] }, first, then, tSwitch, brake };
    if (r.maxGainJ > worst.g) worst = rec; if (total > sumWorst.s) sumWorst = { s: total, rec }; }
}
console.log('random full-physics partial-brake runs', N, 'with a gaining tick:', bad, '\nworst tick', JSON.stringify(worst), '\nworst sum', JSON.stringify(sumWorst));
