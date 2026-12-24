import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const S = '/home/user/review-scratch/D';
const P = `${S}/mut/src/sim/physics.ts`, T = `${S}/mut/src/sim/tyres.ts`;
const origP = readFileSync(`${S}/repo/src/sim/physics.ts`, 'utf8'), origT = readFileSync(`${S}/repo/src/sim/tyres.ts`, 'utf8');
const rep = (src, a, b) => { if (!src.includes(a)) throw new Error('pattern not found: ' + a); return src.replace(a, b); };
const M = {
  'baseline': {},
  'a1 grip x2 everywhere (table)': { p: (s) => rep(s, 'const cornerMu = surfCfg.muDry * gripMult;', 'const cornerMu = surfCfg.muDry * gripMult * 2;') },
  'a2 grip x2 to tyres only (reported grip unchanged)': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 2 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 2 * rearPeakForce,') },
  'b1 grip x0.5 everywhere (table)': { p: (s) => rep(s, 'const cornerMu = surfCfg.muDry * gripMult;', 'const cornerMu = surfCfg.muDry * gripMult * 0.5;') },
  'b2 grip x0.5 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 0.5 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 0.5 * rearPeakForce,') },
  'a3 grip x1.15 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 1.15 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 1.15 * rearPeakForce,') },
  'b3 grip x0.8 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 0.8 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 0.8 * rearPeakForce,') },
  'c1 no friction circle: rear side limit independent of drive/brake, drive not reduced': { t: (s) => rep(rep(s, 'Math.hypot(t.rearLong + side * b * rearCurvature, side)', 'Math.abs(side)'), ': asked * share;', ': asked;') },
  'c2 front limit ignores its along-car part': { t: (s) => rep(s, 'const frontMax = t.frontMax / Math.hypot(1, a * t.steerCurvature);', 'const frontMax = t.frontMax;') },
  'd1 wet and snow grip = dry (frost factor kept)': { p: (s) => rep(rep(s, 'const wetFactor = 1.0 - cfg.wetDrop * wet;', 'const wetFactor = 1.0;'), 'const snowFactor = 1.0 - cfg.snowDrop * snow;', 'const snowFactor = 1.0;') },
  'd2 wet grip = dry, snow kept': { p: (s) => rep(s, 'const wetFactor = 1.0 - cfg.wetDrop * wet;', 'const wetFactor = 1.0;') },
  'd3 wet drop halved': { p: (s) => rep(s, 'const wetFactor = 1.0 - cfg.wetDrop * wet;', 'const wetFactor = 1.0 - 0.5 * cfg.wetDrop * wet;') },
  'e spin damping off': { p: (s) => rep(s, 'spinDamping: TRACTION_BRAKE_TABLE.skidYawDamping,', 'spinDamping: 0,') },
  'e2 spin damping x5': { p: (s) => rep(s, 'spinDamping: TRACTION_BRAKE_TABLE.skidYawDamping,', 'spinDamping: 5 * TRACTION_BRAKE_TABLE.skidYawDamping,') },
  'e3 spin damping not capped by grip': { t: (s) => rep(s, 'yawRate -= limit(excess * (1 - Math.exp(-car.spinDamping * dt)), (dt * (a * frontMax + b * t.rearMax)) / I);', 'yawRate -= excess * (1 - Math.exp(-car.spinDamping * dt));') },
  'g locked rear never told to tyres': { p: (s) => rep(s, 'lockedRear: rearLocked\n', 'lockedRear: false\n') },
  'h skid never shown': { p: (s) => rep(rep(s, 'state.wheels[2].slipRatio = rearSlip;', 'state.wheels[2].slipRatio = 0;'), 'state.wheels[3].slipRatio = rearSlip;', 'state.wheels[3].slipRatio = 0;') },
  'h2 front skid never shown': { p: (s) => rep(rep(s, 'state.wheels[0].slipRatio = frontSlip;', 'state.wheels[0].slipRatio = 0;'), 'state.wheels[1].slipRatio = frontSlip;', 'state.wheels[1].slipRatio = 0;') },
  'j cornering costs no speed (along-car part of side forces dropped)': { t: (s) => rep(s, 'const along = given - asked - front * a * t.steerCurvature + rear * b * rearCurvature;', 'const along = given - asked;') },
  'k load transfer sign flipped': { p: (s) => rep(rep(s, 'TRACTION_BRAKE_TABLE.frontWeightShare - transferRatio', 'TRACTION_BRAKE_TABLE.frontWeightShare + transferRatio'), 'TRACTION_BRAKE_TABLE.rearWeightShare + transferRatio', 'TRACTION_BRAKE_TABLE.rearWeightShare - transferRatio') },
  'k2 no load transfer': { p: (s) => rep(s, 'const transferRatio = clamp(', 'const transferRatio = 0 * clamp(') },
  'l brakes x2 force (as if on four wheels)': { p: (s) => rep(rep(s, 'serviceBrakeMaxN: 3450,', 'serviceBrakeMaxN: 6900,'), 'lockedSlideMuScale: 0.82,', 'lockedSlideMuScale: 1.64,') },
  'm yaw approach rate 8.5 -> 3': { p: (s) => rep(s, 'approach(state.yawRate, desiredYawRate, 8.5, dt)', 'approach(state.yawRate, desiredYawRate, 3, dt)') },
  'n sliding branch never entered (forces only clamped)': { t: (s) => rep(s, 'if (lockedRear || spinning || Math.abs(front) > frontMax || share < 1) {', 'front = limit(front, frontMax); rear = rear * share;\n  if (false) {') },
  'o rear tyre always castors (spinning never)': { t: (s) => rep(s, 'const spinning = !lockedRear && Math.abs(t.yawRate) > Math.abs(u) * car.maxCurvature + 1e-3;', 'const spinning = false;') },
  'p sweeps 4 -> 1': { t: (s) => rep(s, 'sweep < 4', 'sweep < 1') },
  'q locked rear slide scale 0.82 -> 1.0 and side hold 0.24 -> 0.9': { p: (s) => rep(rep(s, 'lockedSlideMuScale: 0.82,', 'lockedSlideMuScale: 1.0,'), 'lockedLateralBudgetRatio: 0.24,', 'lockedLateralBudgetRatio: 0.9,') },
  'r steering at speed not reduced (speedSteerScale = 1)': { p: (s) => rep(s, 'const speedSteerScale = clamp(1 - Math.abs(newForwardVel) * 0.014, 0.48, 1.0);', 'const speedSteerScale = 1;') },

  't1 grip x0.9 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 0.9 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 0.9 * rearPeakForce,') },
  't2 grip x0.95 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 0.95 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 0.95 * rearPeakForce,') },
  't3 grip x1.05 to tyres only': { p: (s) => rep(rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 1.05 * muFront * fzFront,'), 'rearMax: rearPeakForce,', 'rearMax: 1.05 * rearPeakForce,') },
  't4 front grip x1.3 only': { p: (s) => rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 1.3 * muFront * fzFront,') },
  't5 front grip x0.7 only': { p: (s) => rep(s, 'frontMax: muFront * fzFront,', 'frontMax: 0.7 * muFront * fzFront,') },
  't6 rear grip x1.3 only (side only; brake/lock unchanged)': { p: (s) => rep(s, 'rearMax: rearPeakForce,', 'rearMax: 1.3 * rearPeakForce,') },
  't7 rear grip x0.7 only (side only)': { p: (s) => rep(s, 'rearMax: rearPeakForce,', 'rearMax: 0.7 * rearPeakForce,') },
  't8 macadam muDry 0.84 -> 0.70': { p: (s) => rep(s, 'macadam: { muDry: 0.84,', 'macadam: { muDry: 0.70,') },
  't9 macadam muDry 0.84 -> 1.0': { p: (s) => rep(s, 'macadam: { muDry: 0.84,', 'macadam: { muDry: 1.0,') },
  't10 cobbles wetDrop 0.37 -> 0.15': { p: (s) => rep(s, 'cobbles: { muDry: 0.74, wetDrop: 0.37,', 'cobbles: { muDry: 0.74, wetDrop: 0.15,') },
  't11 gravel, wharf, grass, mud muDry all = 0.84': { p: (s) => s.replace('gravel: { muDry: 0.60', 'gravel: { muDry: 0.84').replace('wharf: { muDry: 0.76', 'wharf: { muDry: 0.84').replace('grass: { muDry: 0.50', 'grass: { muDry: 0.84').replace('mud: { muDry: 0.34', 'mud: { muDry: 0.84') },
  't12 unknown-surface fallback and weather: frost factor removed': { p: (s) => rep(s, 'const frostDewFactor = env.temperatureC <= 1.5 ? 0.88 : isColdNight ? 0.94 : 1.0;', 'const frostDewFactor = 1.0;') },
  't13 service brake 3450 -> 1700 N': { p: (s) => rep(s, 'serviceBrakeMaxN: 3450,', 'serviceBrakeMaxN: 1700,') },
  't14 rear lock threshold never (no lockup)': { p: (s) => rep(s, "const rearLocked = !holdOnGrid &&", "const rearLocked = false && !holdOnGrid &&") },
  't15 wantedV decay off (side slip within grip never taken out by request)': { p: (s) => rep(s, 'wantedV: lateralVel + (-lateralVel * corneringStiffness + windLat / MASS_KG) * dt,', 'wantedV: lateralVel + (windLat / MASS_KG) * dt,') },

  'u1 tyres push the car forward with 100 N whenever it rolls forward': { t: (s) => rep(s, 'const uPushed = u + (along * dt) / m;', 'const uPushed = u + ((along + (u > 0.5 ? 100 : 0)) * dt) / m;') },
  'u2 no air or rolling drag (tyres left alone in the energy books)': { p: (s) => rep(rep(s, 'const aeroDrag = -0.5 *', 'const aeroDrag = 0 * -0.5 *'), 'const rollingDrag = Math.abs(forwardVel) > 0.03 ?', 'const rollingDrag = 0 * Math.abs(forwardVel) > 0.03 ?') },
  'u3 front force may push with the slip: x1.3 beyond the wanted force when within limits': { t: (s) => rep(s, '  const tail = v - b * t.yawRate;', '  if (Math.abs(front * 1.3) < t.frontMax * 0.9) front *= 1.3;\n  const tail = v - b * t.yawRate;') },

  'v1 no air drag, rolling drag or slope force': { p: (s) => rep(rep(rep(s, 'const aeroDrag = -0.5 *', 'const aeroDrag = 0 * -0.5 *'), 'const rollingDrag = Math.abs(forwardVel) > 0.03 ?', 'const rollingDrag = 0 * Math.abs(forwardVel) > 0.03 ?'), 'const gravitySlopeForce = MASS_KG * GRAVITY * slopeCos;', 'const gravitySlopeForce = 0 * MASS_KG * GRAVITY * slopeCos;') },
  's SLIDE_SHOWN threshold 0.35 -> 0.05': { p: (s) => rep(s, 'fromMps: 0.35', 'fromMps: 0.05') },
};
const only = process.argv[2];
for (const [name, m] of Object.entries(M)) {
  if (only && !name.startsWith(only)) continue;
  writeFileSync(P, m.p ? m.p(origP) : origP); writeFileSync(T, m.t ? m.t(origT) : origT);
  let out = '';
  try { out = execSync(`cd ${S}/mut && timeout 250 bun test tests/tyreGrip.test.mjs 2>&1`, { encoding: 'utf8' }); } catch (e) { out = (e.stdout ?? '') + (e.stderr ?? ''); }
  const fails = [...out.matchAll(/^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$/gm)].map((x) => x[1]);
  const msgs = [...out.matchAll(/^\s*(?:AssertionError|error): (.*)$/gm)].map((x) => x[1].slice(0, 150));
  const summary = out.match(/(\d+) pass\s+(\d+) fail/);
  console.log(`\n### ${name}: ${summary ? summary[1] + ' pass, ' + summary[2] + ' fail' : 'NO SUMMARY ' + out.slice(-300)}`);
  fails.forEach((f, i) => console.log('   FAIL: ' + f.slice(0, 90) + (msgs[i] ? '\n         -> ' + msgs[i] : '')));
}
writeFileSync(P, origP); writeFileSync(T, origT);
