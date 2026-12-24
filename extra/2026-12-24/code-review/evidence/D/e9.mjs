const { solveTyres } = await import(process.argv[2] + '/src/sim/tyres.ts');
const m = 580, L = 2.54, I = m * 1.27 * 1.27 * 0.88, a = L * 0.52, b = L * 0.48, kmax = Math.tan(0.56) / L, W = m * 9.81, dt = 1 / 120;
const car = { massKg: m, yawInertia: I, frontArm: a, rearArm: b, maxCurvature: kmax, spinDamping: 3.4 };
const approach = (c, t, rate) => { const d = t - c, s = rate * dt; return Math.abs(d) <= s ? t : c + Math.sign(d) * s; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// tyre-only time runs (no drag): a car knocked into a slide, driver holds a steady wheel. How long do sliding tyres idle?
function runOne(s, secs = 3) {
  let { u, v, r, delta, mu } = s, limp = 0, slideTicks = 0;
  for (let i = 0; i < secs * 120; i++) {
    const ks = Math.tan(delta) * clamp(1 - Math.abs(u) * 0.014, 0.48, 1) / L;
    const t = { u, v, yawRate: r, steerCurvature: ks, sideForce: 0, frontMax: mu * W * 0.48, rearMax: mu * W * 0.52, rearLong: 0, lockedRear: null, wantedV: v * (1 - 5.4 * mu * dt), wantedYawRate: approach(r, u * ks, 8.5) };
    const o = solveTyres(car, t, dt);
    if (o.frontSlide > 1 && o.rearSlide > 1) { slideTicks++; if (o.frontUse < 0.25 && o.rearUse < 0.25) limp++; }
    u = o.u; v = o.v; r = o.yawRate;
  }
  return { limp, slideTicks };
}
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const about = (x) => (rnd() * 2 - 1) * x;
let runs = 0, withLimp = 0, limpTicks = 0, slideTicks = 0, maxLimp = 0;
for (let k = 0; k < 20000; k++) {
  const o = runOne({ mu: [0.84, 0.68, 0.444][k % 3], u: 6 + rnd() * 12, v: about(6), r: about(3), delta: about(0.56) });
  runs++; if (o.limp > 0) withLimp++; limpTicks += o.limp; slideTicks += o.slideTicks; maxLimp = Math.max(maxLimp, o.limp);
}
console.log('runs', runs, 'runs with ticks where both axles slide > 1 m/s but each gives < 25% of its grip:', withLimp, '| such ticks:', limpTicks, 'of', slideTicks, 'ticks with both axles sliding > 1 m/s (' + (100 * limpTicks / slideTicks).toFixed(1) + '%) | longest in one run:', (maxLimp / 120).toFixed(2), 's');
