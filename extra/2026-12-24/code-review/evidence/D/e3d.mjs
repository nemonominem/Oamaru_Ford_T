const { solveTyres } = await import(process.argv[2] + '/src/sim/tyres.ts');
const m = 580, L = 2.54, I = m * 1.27 * 1.27 * 0.88, a = L * 0.52, b = L * 0.48, kmax = Math.tan(0.56) / L, W = m * 9.81;
let seed = 999; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const about = (x) => (rnd() * 2 - 1) * x;
const approach = (c, t, rate, dt) => { const d = t - c, s = rate * dt; return Math.abs(d) <= s ? t : c + Math.sign(d) * s; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const E = (u, v, r) => 0.5 * m * (u * u + v * v) + 0.5 * I * r * r;
const car = { massKg: m, yawInertia: I, frontArm: a, rearArm: b, maxCurvature: kmax, spinDamping: 3.4 };
function trial(name, mk, n = 1500000) {
  const dt = 1 / 120; let count = 0, worst = { gain: 0 }, hist = {};
  for (let k = 0; k < n; k++) {
    const s = mk(); const { mu, u, v, r, delta, transfer, rearLong } = s;
    const scale = clamp(1 - Math.abs(u) * 0.014, 0.48, 1), ks = Math.tan(delta) * scale / L;
    const frontMax = mu * W * clamp(0.48 - transfer, 0.24, 0.72), rearMax = mu * W * clamp(0.52 + transfer, 0.28, 0.76);
    const rl = clamp(rearLong, -rearMax, rearMax);
    const t = { u, v, yawRate: r, steerCurvature: ks, sideForce: 0, frontMax, rearMax, rearLong: rl, lockedRear: null, wantedV: v * (1 - 5.4 * mu * dt), wantedYawRate: approach(r, u * ks, 8.5, dt) };
    const o = solveTyres(car, t, dt);
    const u0 = u - rl * dt / m;
    const gain = E(o.u, o.v, o.yawRate) - Math.max(E(u, v, r), E(u0, v, r));
    if (gain > 1e-6) { count++; const key = (o.frontUse < 0.9999 && o.rearUse < 0.9999) ? 'bothWithin' : 'atLimit'; hist[key] = (hist[key] ?? 0) + 1; if (gain > worst.gain) worst = { gain, s, t, o }; }
  }
  console.log(name, 'violations', count, 'of', n, JSON.stringify(hist), 'worst J', worst.gain.toFixed(3)); if (worst.gain > 0) console.log('  ', JSON.stringify(worst.s), JSON.stringify(worst.o));
}
const mus = [0.84, 0.74, 0.6, 0.76, 0.5, 0.34, 0.68, 0.466, 0.444, 0.33, 0.27];
const base = () => ({ mu: mus[Math.floor(rnd() * mus.length)], u: -4 + rnd() * 25, v: rnd() < 0.4 ? about(0.5) : about(8), r: rnd() < 0.4 ? about(0.6) : about(3.5), delta: about(0.56) });
trial('coasting loads (transfer -0.02..0)', () => ({ ...base(), transfer: -0.02 * rnd(), rearLong: 0 }));
trial('partial brake (transfer from demand, rearLong=brake)', () => { const s = base(); s.u = Math.abs(s.u) + 1; const brake = rnd() * 3450; const transfer = clamp((-brake / m / 9.81) * (0.66 / L), -0.24, 0.24); return { ...s, transfer, rearLong: -brake }; });
trial('drive (transfer from drive)', () => { const s = base(); s.u = Math.abs(s.u) + 0.5; const drive = rnd() * 2600; const transfer = clamp((drive / m / 9.81) * (0.66 / L), -0.24, 0.24); return { ...s, transfer, rearLong: drive }; });
trial('reverse coasting', () => ({ ...base(), u: -rnd() * 8, transfer: 0, rearLong: 0 }));
