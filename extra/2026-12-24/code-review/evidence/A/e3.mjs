const S = '/home/user/review-main/src/sim/';
const { createFixedTicker, SIM_TICK_SEC: T } = await import(S + 'fixedTicker.ts');
let seed = 11; const u = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
// Frames locked to the display; only the moment the callback reads performance.now() wobbles (sigma ms). Ticker reset at frame 0 (unpause / scene load).
function run(hz, sigmaMs, frames = 6000) {
  const tk = createFixedTicker(); const hist = {}; let prev = gauss() * sigmaMs / 1000, el = 0, runsOff = 0;
  const nominal = Math.round(120 / hz);
  for (let f = 1; f <= frames; f++) {
    const now = f / hz + gauss() * sigmaMs / 1000;
    const dt = Math.min(0.08, Math.max(0.001, now - prev)); prev = now; el += dt;
    const n = tk.advance(dt, el, () => {}); hist[n] = (hist[n] || 0) + 1; if (n !== nominal) runsOff++;
  }
  return `${hz} Hz display, callback wobble sigma ${sigmaMs} ms: frames with the wrong number of ticks ${(100 * runsOff / frames).toFixed(1)}%  ${JSON.stringify(hist)}`;
}
for (const hz of [60, 120, 30]) for (const s of [0.05, 0.2, 0.5, 1.0]) console.log(run(hz, s));
