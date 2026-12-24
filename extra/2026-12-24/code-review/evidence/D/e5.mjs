const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
const f = (x, d = 1) => x.toFixed(d);
const row = (name, r) => console.log(name.padEnd(58), 'nose', f(Math.abs(r.headingDeg), 0).padStart(4), 'path', f(Math.abs(r.travelDeg), 0).padStart(4), 'endMph', f(r.endMph).padStart(5), 'maxSide', f(r.maxSideMps, 2), 'maxYaw', f(r.maxYawRate, 2), 'maxG', f(r.maxCornerG, 2), 'skidF/R max', f(Math.max(...r.seen.map(s => s.front)), 2), f(Math.max(...r.seen.map(s => s.rear)), 2), 'endYaw', f(r.seen.at(-1).yawRate, 2), 'endSide', f(r.seen.at(-1).side, 2));
for (const [w, surf] of [['dry', 'macadam'], ['rain', 'macadam'], ['rain', 'cobbles'], ['rain', 'grass']]) {
  const sp = spots[surf];
  row(`${surf} ${w}: W+full lock from 3 mph, 8 s`, run({ spot: sp, weather: w, mph: 3, secs: 8, controls: { steer: 1, throttleInput: 1 } }));
  row(`${surf} ${w}: W straight from 3 mph, 8 s`, run({ spot: sp, weather: w, mph: 3, secs: 8, controls: { throttleInput: 1 } }));
  row(`${surf} ${w}: 30 mph flick L .35s, R .35s, straight, W held`, run({ spot: sp, weather: w, mph: 30, secs: 4, controls: (t) => ({ steer: t < 0.35 ? 1 : t < 0.7 ? -1 : 0, throttleInput: 1 }) }));
  row(`${surf} ${w}: 25 mph handbrake + full lock 3 s`, run({ spot: sp, weather: w, mph: 25, secs: 3, controls: { steer: 1, handbrakePos: 1 } }));
  row(`${surf} ${w}: 20 mph, knocked to yaw 3 rad/s, hands off 3 s`, run({ spot: sp, weather: w, mph: 20, yawRate: 3, secs: 3 }));
  row(`${surf} ${w}: 20 mph, knocked sideways 5 m/s, hands off 3 s`, run({ spot: sp, weather: w, mph: 20, sideMps: 5, secs: 3 }));
  row(`${surf} ${w}: 0 mph, knocked to yaw 3 rad/s, 3 s`, run({ spot: sp, weather: w, mph: 0, yawRate: 3, secs: 3 }));
  row(`${surf} ${w}: 0 mph, knocked sideways 5 m/s, 3 s`, run({ spot: sp, weather: w, mph: 0, sideMps: 5, secs: 3 }));
  row(`${surf} ${w}: reverse full lock, 6 s`, run({ spot: sp, weather: w, mph: 0, secs: 6, controls: { steer: 1, reverseInput: true } }));
  row(`${surf} ${w}: 30 mph sliding 2 m/s, brakeInput .45 (not locked) 1 s`, run({ spot: sp, weather: w, mph: 30, sideMps: 2, secs: 1, controls: { brakeInput: 0.45 } }));
  row(`${surf} ${w}: 30 mph sliding 2 m/s, coasting 1 s`, run({ spot: sp, weather: w, mph: 30, sideMps: 2, secs: 1 }));
  row(`${surf} ${w}: 30 mph straight, brakeInput .45 1 s`, run({ spot: sp, weather: w, mph: 30, secs: 1, controls: { brakeInput: 0.45 } }));
  row(`${surf} ${w}: 30 mph steer .3 + brakeInput .45, 1.5 s`, run({ spot: sp, weather: w, mph: 30, secs: 1.5, controls: { steer: 0.3, brakeInput: 0.45 } }));
}
