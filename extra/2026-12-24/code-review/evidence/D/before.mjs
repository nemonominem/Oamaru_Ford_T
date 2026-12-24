const root = process.argv[2];
const { slide, flatSpots } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const BEFORE = [[8, 0.25, 13.2, 13.1], [8, 0.5, 27.2, 13.1], [8, 1, 59.7, 13.1], [12, 0.25, 16.4, 14.5], [12, 0.5, 33.6, 14.5], [16, 0.25, 21.0, 18.4], [16, 0.5, 43.0, 18.4], [20, 0.25, 25.4, 22.1]];
for (const [mph, steer, deg, end] of BEFORE) {
  const r = slide(physics, { spot: spots.macadam, mph, secs: 2, controls: (t) => ({ steer: t < 1 ? steer : 0, throttleInput: 0.45 }) });
  console.log(mph, steer, 'table', deg, end, '| this code: turned', Math.abs(r.headingDeg).toFixed(2), 'end', r.endMph.toFixed(2), 'maxSkid f/r', Math.max(...r.seen.map(s => s.front)).toFixed(2), Math.max(...r.seen.map(s => s.rear)).toFixed(2), 'maxSide', r.maxSideMps.toFixed(3), 'maxG', r.maxCornerG.toFixed(2));
}
// rows the table leaves out: the faster and harder ones
for (const [mph, steer] of [[12, 1], [16, 1], [20, 0.5], [20, 1], [25, 0.5], [25, 1], [30, 0.25], [30, 0.5]]) {
  const r = slide(physics, { spot: spots.macadam, mph, secs: 2, controls: (t) => ({ steer: t < 1 ? steer : 0, throttleInput: 0.45 }) });
  console.log('extra', mph, steer, 'turned', Math.abs(r.headingDeg).toFixed(1), 'path', Math.abs(r.travelDeg).toFixed(1), 'end', r.endMph.toFixed(1), 'maxSkid f/r', Math.max(...r.seen.map(s => s.front)).toFixed(2), Math.max(...r.seen.map(s => s.rear)).toFixed(2), 'maxSide', r.maxSideMps.toFixed(2), 'maxG', r.maxCornerG.toFixed(2), 'grip', r.grip.toFixed(2));
}
