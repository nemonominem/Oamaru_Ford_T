const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const stop = (o) => { const r = slide(physics, { spot: spots.macadam, secs: 30, ...o }); let d = 0, t = 0; for (const s of r.seen) { if (s.mph < 1.9) break; d += s.mph / MPH / 120; t = s.t; } const v = o.mph / MPH; return `${d.toFixed(1)} m in ${t.toFixed(1)} s, mean ${(v * v / (2 * d) / 9.81).toFixed(3)} g (to 1.9 mph)`; };
for (const w of ['dry', 'rain', 'snow']) for (const mph of [20, 30, 46.4]) {
  console.log(w, mph, 'mph | pedal to the floor (locks):', stop({ weather: w, mph, controls: { brakePedal: true } }), '| best steady pedal found:', [0.3, 0.35, 0.4, 0.45, 0.5, 0.55].map((b) => [b, stop({ weather: w, mph, controls: { brakeInput: b } })]).sort((x, y) => parseFloat(x[1]) - parseFloat(y[1]))[0].join(' -> '));
}
