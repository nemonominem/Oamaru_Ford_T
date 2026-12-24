// usage: bun e1.mjs <repoRoot>
const root = process.argv[2];
const { slide, flatSpots, MPH, WEATHER, COAST, DT } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
console.log('spots', JSON.stringify(spots));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
// top speed
for (const w of ['dry','rain']) {
  const r = run({ mph: 20, weather: w, secs: 90, controls: { throttleInput: 1 } });
  console.log('top speed', w, r.endMph.toFixed(2), 'mph grip', r.grip.toFixed(3));
}
const dist = (r) => r.seen.reduce((m, s) => m + s.mph / MPH / 120, 0);
const stopT = (r) => (r.seen.find((s) => s.mph < 0.05)?.t ?? NaN);
for (const surf of ['macadam','cobbles','gravel','grass','wharf'])
for (const w of ['dry','rain','snow']) for (const mph of [20, 30, 41]) {
  const full = run({ spot: spots[surf], mph, weather: w, secs: 20, controls: { brakePedal: true } });
  const half = run({ spot: spots[surf], mph, weather: w, secs: 20, controls: { brakeInput: 0.5 } });
  const b07 = run({ spot: spots[surf], mph, weather: w, secs: 20, controls: { brakeInput: 0.62 } });
  const v = mph / MPH;
  const g = (r) => (v*v/(2*dist(r))/9.81).toFixed(3);
  console.log(surf.padEnd(8), w.padEnd(5), mph, 'full pedal: ', dist(full).toFixed(1), 'm', stopT(full).toFixed(2), 's avg g', g(full), 'locked?', full.seen.slice(0,60).some(s=>s.rear>0.6), '| brakeInput .5:', dist(half).toFixed(1), 'm g', g(half), '| .62:', dist(b07).toFixed(1), 'm g', g(b07), ' grip', full.grip.toFixed(3));
}
// cornering
for (const surf of ['macadam','cobbles','gravel','grass'])
for (const w of ['dry','rain','snow']) for (const mph of [10, 15, 20, 25, 34]) for (const steer of [0.3, 1]) {
  const r = run({ spot: spots[surf], mph, weather: w, secs: 2, controls: { steer } });
  const last = r.seen.at(-1);
  console.log('corner', surf.padEnd(8), w.padEnd(5), String(mph).padStart(3), steer, 'grip', r.grip.toFixed(2), 'maxG', r.maxCornerG.toFixed(2), 'nose', r.headingDeg.toFixed(0), 'path', r.travelDeg.toFixed(0), 'maxSide', r.maxSideMps.toFixed(2), 'endMph', r.endMph.toFixed(1), 'gainJ', r.maxGainJ.toFixed(2), 'skidEnd', last.front.toFixed(2), last.rear.toFixed(2), 'maxYaw', r.maxYawRate.toFixed(2));
}
