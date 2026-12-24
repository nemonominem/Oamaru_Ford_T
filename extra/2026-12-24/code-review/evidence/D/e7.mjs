const root = process.argv[2];
const { slide, flatSpots } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const { classifyBadDriving } = await import(root + '/src/sim/badDriving.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
for (const [w, mph, steer, thr] of [['dry', 20, 1, 0], ['dry', 25, 1, 0], ['dry', 25, 1, 1], ['dry', 30, 0.6, 1], ['rain', 20, 1, 0], ['rain', 25, 1, 1], ['snow', 20, 1, 0]]) {
  const r = slide(physics, { spot: spots.macadam, weather: w, mph, secs: 3, controls: { steer, throttleInput: thr } });
  const n = r.seen.length; let frontT = 0, rearT = 0, skid = 0;
  for (const s of r.seen) { if (s.front > 0.4) frontT++; if (s.rear > 0.4) rearT++; if (classifyBadDriving({ impactStrength: 0, trialMode: 'race', nearestCrowdDist: 10, speedMph: s.mph, speedMps: s.mph / 2.23694, surface: 'macadam', rearSlip: s.rear, hornFired: false, sheepPanicIntensity: 0, badDrivingMomentum: 0 }) === 'skid') skid++; }
  console.log(w, mph, 'mph steer', steer, 'throttle', thr, '| seconds with front slip > 0.4:', (frontT / 120).toFixed(2), '| rear > 0.4:', (rearT / 120).toFixed(2), "| seconds classifyBadDriving says 'skid':", (skid / 120).toFixed(2), '| max g', r.maxCornerG.toFixed(2), 'grip', r.grip.toFixed(2));
}
