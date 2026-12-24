const { solveTyres } = await import(process.argv[2] + '/src/sim/tyres.ts');
const car = { massKg: 580, yawInertia: 580 * 1.27 ** 2 * 0.88, frontArm: 2.54 * 0.52, rearArm: 2.54 * 0.48, maxCurvature: Math.tan(0.56) / 2.54, spinDamping: 3.4 };
const dt = 1 / 120, W = 580 * 9.81, mu = 0.84;
const E = (s) => 0.5 * 580 * (s.u ** 2 + s.v ** 2) + 0.5 * car.yawInertia * s.yawRate ** 2;
// 34 mph, sliding 7.5 m/s to the left, nose swinging left at 2.7 rad/s, wheel at full lock (0.56 rad) to the left, coasting, dry macadam
const u = 15.2, v = 7.5, yawRate = 2.7, ks = (Math.tan(0.56) * (1 - u * 0.014)) / 2.54;
const t = { u, v, yawRate, steerCurvature: ks, sideForce: 0, frontMax: mu * W * 0.48, rearMax: mu * W * 0.52, rearLong: 0, lockedRear: null,
  wantedV: v * (1 - 5.4 * mu * dt), wantedYawRate: Math.min(u * ks, yawRate + 8.5 * dt) };
const o = solveTyres(car, t, dt);
console.log('before J', E(t).toFixed(1), 'after J', E(o).toFixed(1), 'gain', (E(o) - E(t)).toFixed(2), 'frontUse', o.frontUse.toFixed(2), 'rearUse', o.rearUse.toFixed(2), 'frontSlide', o.frontSlide.toFixed(2), 'rearSlide', o.rearSlide.toFixed(2), 'u*ks', (u * ks).toFixed(3));
