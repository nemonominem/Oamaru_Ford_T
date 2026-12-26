// C-014 and C-015: a slide never adds speed, and no corner is taken harder than the road's grip allows (src/sim/tyres.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slide, flatSpots, MPH } from '../tools/tyreGrip/slides.mjs';

const physics = await import('../src/sim/physics.ts');
const { solveTyres } = await import('../src/sim/tyres.ts');
const spots = flatSpots(await import('../src/sim/terrain.ts'), await import('../src/sim/propColliders.ts'));
const run = (o) => slide(physics, { spot: spots.macadam, ...o });
const WEATHERS = ['dry', 'rain', 'snow'];
/** Rounding only, J in one tick. The fault added up to 414 J a tick. */
const NO_GAIN_J = 1e-6;

test('the slides are measured on flat ground of each surface', () => {
  for (const s of ['macadam', 'cobbles', 'gravel', 'grass', 'wharf']) assert.ok(spots[s], `no flat spot of ${s}`);
});

test('C-014: coasting at full lock only ever loses energy, and ends slower than coasting straight', () => {
  for (const surface of ['macadam', 'cobbles', 'grass'])
    for (const weather of WEATHERS)
      for (const mph of [15, 25, 34]) {
        const name = `${surface} ${weather} ${mph} mph`;
        const straight = run({ spot: spots[surface], weather, mph });
        const lock = run({ spot: spots[surface], weather, mph, controls: { steer: 1 } });
        assert.ok(lock.maxGainJ <= NO_GAIN_J, `${name}: a tick added ${lock.maxGainJ.toFixed(1)} J`);
        assert.ok(lock.endMph < straight.endMph - 0.3, `${name}: ${lock.endMph.toFixed(1)} mph at full lock, ${straight.endMph.toFixed(1)} straight`);
      }
});

test('C-015: no corner is harder than the grip, and less grip turns the car less', () => {
  for (const surface of ['macadam', 'cobbles'])
    for (const mph of [20, 25, 34]) {
      const [dry, rain, snow] = WEATHERS.map((weather) => run({ spot: spots[surface], weather, mph, controls: { steer: 1 } }));
      for (const [i, r] of [dry, rain, snow].entries())
        assert.ok(r.maxCornerG <= r.grip * 1.02, `${surface} ${WEATHERS[i]} ${mph} mph: ${r.maxCornerG.toFixed(2)} g on grip ${r.grip.toFixed(2)}`);
      const [d, r, s] = [dry, rain, snow].map((x) => Math.abs(x.headingDeg));
      assert.ok(d > r * 1.1 && r > s * 1.1, `${surface} ${mph} mph: ${d.toFixed(0)}, ${r.toFixed(0)}, ${s.toFixed(0)} degrees on dry, rain, snow`);
      // The row's own acceptance: at least 40% less yaw on snow than on dry.
      if (mph === 25) assert.ok(snow.seen.at(-1).yawRate / dry.seen.at(-1).yawRate <= 0.6, `${surface}: yaw rate on snow`);
    }
});

test('C-015: more steering never turns the car less', () => {
  for (const weather of WEATHERS)
    for (const mph of [12, 20, 24]) {
      let last = 0;
      for (const steer of [0.25, 0.5, 0.75, 1]) {
        const turned = Math.abs(run({ weather, mph, controls: { steer } }).travelDeg);
        assert.ok(turned > last - 0.5, `${weather} ${mph} mph steer ${steer}: ${turned.toFixed(1)} after ${last.toFixed(1)} degrees`);
        last = turned;
      }
    }
});

test('C-014, C-015: neither fault from 600 random starts, spinning, sideways, backwards or braking', () => {
  let seed = 1914;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const surfaces = ['macadam', 'cobbles', 'grass'];
  for (let k = 0; k < 600; k++) {
    const [first, then, brakePedal] = [rnd() < 0.3 ? 0 : rnd() * 2 - 1, rnd() * 2 - 1, rnd() < 0.3];
    const start = {
      spot: spots[surfaces[k % 3]], weather: WEATHERS[Math.floor(k / 3) % 3], mph: -12 + rnd() * 52,
      sideMps: rnd() < 0.5 ? 0 : (rnd() * 2 - 1) * 7, yawRate: rnd() < 0.5 ? 0 : (rnd() * 2 - 1) * 2.5,
    };
    const r = run({ ...start, secs: 1.5, controls: (t) => ({ steer: t < 0.7 ? first : then, brakePedal }) });
    const name = JSON.stringify({ surface: surfaces[k % 3], ...start, spot: undefined, first, then, brakePedal });
    assert.ok(Number.isFinite(r.endJ), name);
    assert.ok(r.maxGainJ <= NO_GAIN_J, `${r.maxGainJ.toFixed(1)} J added in a tick: ${name}`);
    assert.ok(r.maxCornerG <= r.grip * 1.02, `${r.maxCornerG.toFixed(2)} g on grip ${r.grip.toFixed(2)}: ${name}`);
  }
});

test('U-055: a car thrown sideways on grass stops sliding as fast as the grip allows, and in dry weather within a second', () => {
  for (const vehicle of ['model-t', 'searle-bus'])
    for (const weather of WEATHERS)
      for (const mph of [0, 7, 14.5]) {
        const r = run({ spot: spots.grass, vehicle, weather, mph, sideMps: 3, secs: 3 });
        const still = r.seen.findLast((s) => Math.abs(s.side) > 0.3).t;
        const name = `${vehicle} ${weather} ${mph} mph: ${still.toFixed(2)} s`;
        // 3 m/s at grip x g, plus the last tenths, where the tyres no longer slide over their full grip.
        assert.ok(still * r.grip * 9.81 < 3 * 1.65, name);
        if (weather === 'dry') assert.ok(still < 1, name);
      }
});

test('dry driving within the grip is as it was before the fix (main 6092e67), and silent', () => {
  // [mph, steer, degrees turned, mph at the end]: 1 s of steering, 1 s straight, throttle 0.45, dry macadam.
  const BEFORE = [
    [8, 0.25, 13.2, 13.1], [8, 0.5, 27.2, 13.1], [8, 1, 59.7, 13.1], [12, 0.25, 16.4, 14.5], [12, 0.5, 33.6, 14.5],
    [16, 0.25, 21.0, 18.4], [16, 0.5, 43.0, 18.4], [20, 0.25, 25.4, 22.1],
  ];
  for (const [mph, steer, deg, end] of BEFORE) {
    const r = run({ mph, secs: 2, controls: (t) => ({ steer: t < 1 ? steer : 0, throttleInput: 0.45 }) });
    const name = `${mph} mph steer ${steer}`;
    assert.ok(Math.abs(Math.abs(r.headingDeg) - deg) <= Math.max(0.5, deg * 0.02), `${name}: turned ${r.headingDeg.toFixed(1)}, was ${deg}`);
    assert.ok(Math.abs(r.endMph - end) <= 0.2, `${name}: ${r.endMph.toFixed(1)} mph, was ${end}`);
    assert.ok(r.seen.every((s) => s.front === 0 && s.rear === 0), `${name}: a skid is shown`);
  }
});

test('braking hard in a bend still brings the tail round, and the car stops', () => {
  for (const [weather, mph] of [['dry', 25], ['snow', 20]]) {
    const r = run({ weather, mph, secs: 4, controls: { steer: 0.6, brakePedal: true } });
    const nose = Math.abs(r.headingDeg);
    assert.ok(nose > Math.abs(r.travelDeg) + 20 && nose < 180, `${weather}: nose turned ${nose.toFixed(0)} degrees`);
    assert.ok(r.endMph < 1, `${weather}: still at ${r.endMph.toFixed(1)} mph`);
    assert.ok(r.seen.some((s) => s.rear > 0.4), `${weather}: the slide is not shown`);
  }
});

test('grip decides how short the car stops', () => {
  const stop = (weather) => {
    const r = run({ weather, mph: 20, secs: 8, controls: { brakePedal: true } });
    return r.seen.reduce((m, s) => m + s.mph / MPH / 120, 0);
  };
  const [dry, rain, snow] = WEATHERS.map(stop);
  assert.ok(rain > dry * 1.1 && snow > rain * 1.2, `stops in ${dry.toFixed(1)}, ${rain.toFixed(1)}, ${snow.toFixed(1)} m`);
});

test('no axle ever gives more than its grip x load, sideways and along the car together', () => {
  // solveTyres alone, 20,000 random moments: any speed, slip, spin, steering, drive, brake, locked or not, tick 1/240 to 1/30.
  const car = { massKg: 580, yawInertia: 823, frontArm: 1.32, rearArm: 1.22, maxCurvature: 0.247, spinDamping: 0 };
  let seed = 1914;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const about = (x) => (rnd() * 2 - 1) * x;
  let atLimit = 0;
  for (let k = 0; k < 20000; k++) {
    const dt = 1 / (30 + rnd() * 210);
    const [frontMax, rearMax] = [300 + rnd() * 3000, 300 + rnd() * 3000];
    const t = { u: about(17), v: about(rnd() < 0.5 ? 0.2 : 7), yawRate: about(rnd() < 0.5 ? 0.8 : 3), steerCurvature: about(0.247), sideForce: 0, frontMax, rearMax,
      rearLong: about(rearMax), lockedRear: rnd() < 0.3 ? { drag: 0.82 * rearMax, sideHold: 0.24 * rearMax } : null };
    t.wantedV = t.v * (1 - 4.5 * dt);
    t.wantedYawRate = t.yawRate + Math.max(-8.5 * dt, Math.min(8.5 * dt, t.u * t.steerCurvature - t.yawRate));
    const r = solveTyres(car, t, dt);
    const name = JSON.stringify({ dt, ...t });
    assert.ok(r.frontUse <= 1 + 1e-9 && r.rearUse <= 1 + 1e-9, `front ${r.frontUse.toFixed(3)}, rear ${r.rearUse.toFixed(3)}: ${name}`);
    if (r.frontUse > 0.999 && r.rearUse > 0.999) atLimit += 1;
    // The same limit read from the motion, not from the solver's own books: the push on the whole car. Drive or brake the caller
    // has already put into u is taken back out first. The allowance is the half turn between a tick's sideways and forward push.
    const cos = Math.cos(r.yawRate * dt);
    const sin = Math.sin(r.yawRate * dt);
    const du = r.u * cos - r.v * sin - (t.u - (t.rearLong * dt) / car.massKg);
    const dv = r.v * cos + r.u * sin - t.v;
    const push = (Math.hypot(du, dv) * car.massKg) / dt;
    assert.ok(push <= (frontMax + rearMax) * (1 + Math.abs(r.yawRate * dt) / 2 + 1e-9), `pushed with ${push.toFixed(0)} N on ${(frontMax + rearMax).toFixed(0)} N of grip: ${name}`);
  }
  assert.ok(atLimit > 500, `only ${atLimit} moments had both axles at the limit`);
});

test('a coasting car comes to rest with the wheel held over, both ways', () => {
  for (const surface of ['macadam', 'cobbles'])
    for (const weather of WEATHERS)
      for (const [mph, steer] of [[0.5, 1], [1, 0.9], [4, 0.8], [4, 1], [-1, -0.9], [-3, 0.6]]) {
        const r = run({ spot: spots[surface], weather, mph, secs: 14, controls: { steer } });
        assert.ok(Math.abs(r.endMph) < 0.01, `${surface} ${weather} from ${mph} mph, steer ${steer}: still creeping at ${r.endMph.toFixed(2)} mph`);
      }
});

test('the street sees a slide at either end: a corner taken too fast is a skid (front tyres), as the sound already says', async () => {
  const { classifyBadDriving } = await import('../src/sim/badDriving.ts');
  for (const [weather, mph] of [['dry', 25], ['rain', 20], ['snow', 20]]) {
    const r = run({ weather, mph, secs: 3, controls: { steer: 1 } });
    const seen = r.seen.filter((s) => classifyBadDriving({ impactStrength: 0, trialMode: 'race', nearestCrowdDist: 10, speedMph: s.mph, speedMps: s.mph / 2.23694,
      surface: 'macadam', tyreSlip: s.slide, hornFired: false, sheepPanicIntensity: 0, badDrivingMomentum: 0 }) === 'skid');
    assert.ok(seen.length > r.seen.length * 0.2, `${weather} at ${mph} mph: a skid in ${seen.length} of ${r.seen.length} ticks`);
  }
  assert.match(readFileSync(new URL('../src/components/OamaruViewport.tsx', import.meta.url), 'utf8'), /tyreSlip: state\.slideIntensity\b/, 'the game asks with the same number');
});

test('C-185: a full start straight ahead spins the wheels and earns no shout; locked wheels do', async () => {
  const { classifyBadDriving } = await import('../src/sim/badDriving.ts');
  const shouts = (r) => r.seen.filter((s) => classifyBadDriving({ impactStrength: 0, trialMode: 'pre-race', nearestCrowdDist: 10, speedMph: s.mph, speedMps: s.mph / 2.23694,
    surface: 'macadam', tyreSlip: s.slide, hornFired: false, sheepPanicIntensity: 0, badDrivingMomentum: 0 }) === 'skid').length;
  for (const weather of WEATHERS) {
    const start = run({ weather, mph: 0, secs: 4, controls: { throttleInput: 1 } });
    assert.equal(shouts(start), 0, `${weather}: shouted at for pulling away`);
    if (weather === 'dry') assert.ok(start.seen.some((s) => s.skid > 0.4), 'the spinning wheels are still seen and heard');
  }
  assert.ok(shouts(run({ weather: 'rain', mph: 18, secs: 1, controls: { handbrakePos: 1, brakeInput: 1 } })) > 0, 'wheels locked in the wet');
});
