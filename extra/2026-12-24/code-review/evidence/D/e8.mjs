const root = process.argv[2];
const { slide, flatSpots, MPH } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const spots = flatSpots(await import(root + '/src/sim/terrain.ts'), await import(root + '/src/sim/propColliders.ts'));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
for (const mph of [20, 25, 34]) console.log(mph, 'mph full lock 1 s: nose', ['dry', 'rain', 'snow'].map((w) => Math.abs(run({ mph, weather: w, controls: { steer: 1 } }).headingDeg).toFixed(0)).join(' / '), '| end mph', ['dry', 'rain', 'snow'].map((w) => run({ mph, weather: w, controls: { steer: 1 } }).endMph.toFixed(1)).join(' / '), '| max g', ['dry', 'rain', 'snow'].map((w) => run({ mph, weather: w, controls: { steer: 1 } }).maxCornerG.toFixed(2)).join(' / '), '| straight end', ['dry', 'rain', 'snow'].map((w) => run({ mph, weather: w }).endMph.toFixed(1)).join(' / '));
const snow = run({ mph: 34, weather: 'snow', controls: { steer: 1 } }); console.log('34 snow J', snow.startJ.toFixed(0), '->', snow.endJ.toFixed(0));
console.log('launch full throttle full lock 6 s dry from rest:', run({ mph: 0, secs: 6, controls: { steer: 1, throttleInput: 1 } }).endMph.toFixed(1));
console.log('24 mph dry 1 s: steer .75 turned', Math.abs(run({ mph: 24, controls: { steer: 0.75 } }).travelDeg).toFixed(0), 'nose', Math.abs(run({ mph: 24, controls: { steer: 0.75 } }).headingDeg).toFixed(0), '; steer 1 turned', Math.abs(run({ mph: 24, controls: { steer: 1 } }).travelDeg).toFixed(0), 'nose', Math.abs(run({ mph: 24, controls: { steer: 1 } }).headingDeg).toFixed(0));
for (const [w, mph] of [['dry', 25], ['snow', 20]]) { const r = run({ weather: w, mph, secs: 6, controls: { steer: 0.6, brakePedal: true } }); let d = 0; for (const s of r.seen) d += s.mph / MPH / 120; console.log('brake hard in bend', w, mph, 'nose', Math.abs(r.headingDeg).toFixed(0), 'path', Math.abs(r.travelDeg).toFixed(0), 'distance', d.toFixed(1), 'm, end', r.endMph.toFixed(1)); }
// 1,500 random slides as the notes describe
let seed = 1914; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const surfaces = ['macadam', 'cobbles', 'grass']; const W = ['dry', 'rain', 'snow']; let n = 0;
for (let k = 0; k < 1500; k++) { const [first, then, brakePedal] = [rnd() < 0.3 ? 0 : rnd() * 2 - 1, rnd() * 2 - 1, rnd() < 0.3]; const start = { spot: spots[surfaces[k % 3]], weather: W[Math.floor(k / 3) % 3], mph: -12 + rnd() * 52, sideMps: rnd() < 0.5 ? 0 : (rnd() * 2 - 1) * 7, yawRate: rnd() < 0.5 ? 0 : (rnd() * 2 - 1) * 2.5 }; const r = run({ ...start, secs: 1.5, controls: (t) => ({ steer: t < 0.7 ? first : then, brakePedal }) }); if (r.maxGainJ > 1e-6) n++; }
console.log('1,500 random slides (the test\'s recipe): runs with a gaining tick', n);
