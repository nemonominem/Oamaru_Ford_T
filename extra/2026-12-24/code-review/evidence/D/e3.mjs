const { solveTyres } = await import(process.argv[2] + '/src/sim/tyres.ts');
const m = 580, L = 2.54, I = m * 1.27 * 1.27 * 0.88, a = L * 0.52, b = L * 0.48, kmax = Math.tan(0.56) / L;
const W = m * 9.81;
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const about = (x) => (rnd() * 2 - 1) * x;
const approach = (c, t, rate, dt) => { const d = t - c, s = rate * dt; return Math.abs(d) <= s ? t : c + Math.sign(d) * s; };
const E = (u, v, r) => 0.5 * m * (u * u + v * v) + 0.5 * I * r * r;
function trial(opts) {
  const dt = 1 / 120;
  let worst = { gain: -Infinity }, count = 0, n = opts.n ?? 400000, nan = 0, over = 0;
  for (let k = 0; k < n; k++) {
    const mu = 0.15 + rnd() * 0.7;
    const u = opts.u ? opts.u() : about(21), v = rnd() < 0.5 ? about(0.3) : about(8), r = rnd() < 0.5 ? about(0.5) : about(4);
    const ks = about(kmax);
    const frontMax = mu * W * (0.48 + about(0.2)), rearMax = mu * W * (0.52 + about(0.2));
    const locked = opts.locked && rnd() < 0.3;
    const rearLong = opts.long ? about(rearMax) : 0;
    const rate = opts.rate ?? 8.5;
    const t = { u, v, yawRate: r, steerCurvature: ks, sideForce: 0, frontMax, rearMax, rearLong,
      lockedRear: locked ? { drag: 0.82 * rearMax, sideHold: 0.24 * rearMax } : null,
      wantedV: v * (1 - 5.4 * mu * dt), wantedYawRate: approach(r, u * ks, rate, dt) };
    const car = { massKg: m, yawInertia: I, frontArm: a, rearArm: b, maxCurvature: kmax, spinDamping: opts.damp ?? 3.4 };
    const o = solveTyres(car, t, dt);
    if (![o.u, o.v, o.yawRate, o.frontUse, o.rearUse, o.frontSlide, o.rearSlide].every(Number.isFinite)) { nan++; continue; }
    if (o.frontUse > 1 + 1e-9 || o.rearUse > 1 + 1e-9) over++;
    const u0 = u - (rearLong * dt) / m;
    const ref = locked ? E(u0, v, r) : Math.max(E(u, v, r), E(u0, v, r));
    const gain = E(o.u, o.v, o.yawRate) - ref;
    if (gain > 1e-6) count++;
    if (gain > worst.gain) worst = { gain, t, o };
  }
  console.log(JSON.stringify(opts, (k, v) => typeof v === 'function' ? 'fn' : v), 'violations', count, 'of', n, 'nan', nan, 'overUse', over, 'worst gain J', worst.gain.toFixed(4));
  if (worst.gain > 1e-6) console.log('   worst', JSON.stringify(worst.t), JSON.stringify(worst.o));
}
trial({});
trial({ damp: 0 });
trial({ locked: true });
trial({ long: true });
trial({ long: true, locked: true });
trial({ u: () => about(0.3) });
trial({ u: () => about(0.3), long: true, locked: true });
trial({ u: () => about(2), long: true, locked: true });
trial({ rate: 5 });
trial({ rate: 3 });
trial({ rate: 20 });
