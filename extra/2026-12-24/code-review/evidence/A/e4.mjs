const S = '/home/user/review-main/src/sim/';
const { createFixedTicker, SIM_TICK_SEC: T } = await import(S + 'fixedTicker.ts');
let seed = 11; const u = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
function run(hz, sigmaMs, secs = 300) {
  const tk = createFixedTicker(); let prev = gauss() * sigmaMs / 1000, el = 0, off = 0, bursts = 0, lastOff = -1e9; const frames = Math.round(hz * secs);
  const nominal = Math.round(120 / hz);
  for (let f = 1; f <= frames; f++) {
    const now = f / hz + gauss() * sigmaMs / 1000; const dt = Math.min(0.08, Math.max(0.001, now - prev)); prev = now; el += dt;
    const n = tk.advance(dt, el, () => {});
    if (n !== nominal) { off++; if (f - lastOff > hz) bursts++; lastOff = f; }
  }
  return `${hz} Hz, wobble sigma ${sigmaMs} ms, ${secs} s: ${(100 * off / frames).toFixed(1)}% of frames off the usual tick count, in ${bursts} bursts`;
}
for (const hz of [60, 59.94, 60.02, 120, 119.88]) for (const s of [0.1, 0.5]) console.log(run(hz, s));
