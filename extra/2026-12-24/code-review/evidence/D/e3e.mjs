const { solveTyres } = await import(process.argv[2] + '/src/sim/tyres.ts');
const m = 580, L = 2.54, I = m * 1.27 * 1.27 * 0.88, a = L * 0.52, b = L * 0.48, kmax = Math.tan(0.56) / L, W = m * 9.81;
let seed = 31337; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const about = (x) => (rnd() * 2 - 1) * x;
const approach = (c, t, rate, dt) => { const d = t - c, s = rate * dt; return Math.abs(d) <= s ? t : c + Math.sign(d) * s; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const E = (u, v, r) => 0.5 * m * (u * u + v * v) + 0.5 * I * r * r;
const car = { massKg: m, yawInertia: I, frontArm: a, rearArm: b, maxCurvature: kmax, spinDamping: 3.4 };
const dt = 1 / 120;
// tyres only, no drag, no engine: coasting car, steering wheel moved at 2.8 rad/s toward a target
function coast(s, secs = 3, log = false) {
  let { u, v, r, delta, target, mu } = s; let sum = 0, maxTick = 0, ticks = 0; const e0 = E(u, v, r);
  for (let i = 0; i < secs * 120; i++) {
    delta = approach(delta, target, 2.8, dt);
    const scale = clamp(1 - Math.abs(u) * 0.014, 0.48, 1), ks = Math.tan(delta) * scale / L;
    const t = { u, v, yawRate: r, steerCurvature: ks, sideForce: 0, frontMax: mu * W * 0.48, rearMax: mu * W * 0.52, rearLong: 0, lockedRear: null, wantedV: v * (1 - 5.4 * mu * dt), wantedYawRate: approach(r, u * ks, 8.5, dt) };
    const o = solveTyres(car, t, dt); const g = E(o.u, o.v, o.yawRate) - E(u, v, r);
    if (g > 1e-6) { sum += g; ticks++; maxTick = Math.max(maxTick, g); }
    if (log && i % 12 === 0) console.log((i / 120).toFixed(2), 'u', u.toFixed(2), 'v', v.toFixed(2), 'r', r.toFixed(2), 'E', E(u, v, r).toFixed(0), 'tickGain', g.toFixed(2), 'use', o.frontUse.toFixed(2), o.rearUse.toFixed(2));
    u = o.u; v = o.v; r = o.yawRate;
  }
  return { sum, maxTick, ticks, e0, e1: E(u, v, r) };
}
console.log('directed:', JSON.stringify(coast({ u: 18, v: 7.8, r: 2.6, delta: 0.4625, target: 0.4625, mu: 0.76 }, 2, true)));
let worst = { sum: 0 }, n = 0, N = 200000;
for (let k = 0; k < N; k++) {
  const s = { mu: [0.84, 0.74, 0.6, 0.76, 0.5, 0.68, 0.466, 0.444, 0.33][k % 9], u: 2 + rnd() * 19, v: about(8), r: about(3.5), delta: about(0.56), target: about(0.56) };
  const o = coast(s, 1.5); if (o.sum > 1e-3) n++; if (o.sum > worst.sum) worst = { ...o, s };
}
console.log('tyre-only coasting runs with any gaining tick:', n, 'of', N, 'worst cumulative', JSON.stringify(worst));
