const S = '/home/user/review-main/src/sim/';
const { createFixedTicker, SIM_TICK_SEC: T } = await import(S + 'fixedTicker.ts');
// a) ticks per frame at steady and jittered frame rates (live loop: frameDt = min(0.08, wall))
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
for (const [name, gen] of [
  ['60 Hz exact', () => 1 / 60],
  ['60 Hz +-1.5 ms jitter', () => 1 / 60 + (rnd() - 0.5) * 0.003],
  ['59.94 Hz', () => 1 / 59.94],
  ['75 Hz', () => 1 / 75],
  ['90 Hz', () => 1 / 90],
  ['120 Hz exact', () => 1 / 120],
  ['120 Hz +-0.5 ms jitter', () => 1 / 120 + (rnd() - 0.5) * 0.001],
  ['144 Hz', () => 1 / 144],
  ['30 Hz', () => 1 / 30],
  ['10 Hz (100 ms frames, capped 0.08)', () => Math.min(0.08, 0.1)],
]) {
  const tk = createFixedTicker(); const hist = {}; let el = 0, ticks = 0, wall = 0;
  for (let f = 0; f < 6000; f++) { const dt = gen(); el += dt; wall += name.startsWith('10 Hz') ? 0.1 : dt; const n = tk.advance(dt, el, () => {}); ticks++; hist[n] = (hist[n] || 0) + 1; ticks += n - 1; }
  const tot = Object.entries(hist).reduce((a, [k, v]) => a + k * v, 0);
  console.log(name.padEnd(36), 'ticks/frame histogram', JSON.stringify(hist), 'sim/wall', (tot * T / wall).toFixed(4));
}
// b) what a pause costs: reset drops the owed part of a tick, elapsed keeps it
{ const tk = createFixedTicker(); let el = 0, n = 0; for (let i = 0; i < 100; i++) { for (let f = 0; f < 7; f++) { el += 1 / 144; n += tk.advance(1 / 144, el, () => {}); } tk.reset(); }
  console.log('100 pauses at 144 Hz: elapsed', el.toFixed(4), 'ticks*T', (n * T).toFixed(4), 'lost s', (el - n * T).toFixed(4)); }
// c) stepSim(dt) with stepDt 1/240 after an odd leftover; stepSim(1, 0.1); speech-audit 0.25 s steps
{ const tk = createFixedTicker(); console.log('stepDt 1/240 x5 ticks per call', [1,2,3,4,5].map(() => tk.advance(1/240, 0, () => {})).join(','));
  const t2 = createFixedTicker(); t2.advance(0.006, 0, () => {}); console.log('after a 6 ms live frame, stepSim(1,1/240) runs', t2.advance(1/240, 0, () => {}), 'tick(s); fresh ticker runs', createFixedTicker().advance(1/240, 0, () => {}));
  const t3 = createFixedTicker(); const times = []; let el = 10; for (let i = 0; i < 2; i++) { el += 0.25; t3.advance(0.25, el, (dt, t) => times.push(+t.toFixed(4))); } console.log('0.25 s steps: tick times', times.join(' ')); }
// d) float: do tick times agree bit for bit between 30/60/144?
{ const run = (hz) => { const tk = createFixedTicker(); const out = []; let el = 0; for (let f = 1; f <= hz * 20; f++) { el += 1 / hz; tk.advance(1 / hz, el, (dt, t) => out.push(t)); } return out; };
  const a = run(60), b = run(144), c = run(30); let diffB = 0, diffC = 0, maxB = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { if (a[i] !== b[i]) { diffB++; maxB = Math.max(maxB, Math.abs(a[i]-b[i])); } } for (let i = 0; i < Math.min(a.length, c.length); i++) if (a[i] !== c[i]) diffC++;
  console.log('20 s: ticks', a.length, b.length, c.length, 'tick times not bit-equal 60 vs 144:', diffB, 'max diff', maxB, '; 60 vs 30:', diffC); }
