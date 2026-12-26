// C-123: nothing stands, parks or pokes inside the player's Model T.
// One footprint (src/sim/carFootprint.ts) for every contact; these checks hold it to the rendered body.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { carPenetration, keepFigureOutsideCar, aabbFootprint } = await import('../src/sim/carFootprint.ts');
const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const { FORD } = await import('../src/sim/vehicles/fordTable.ts');
const MODEL_T_FOOTPRINT = VEHICLE_SPECS['model-t'].footprint;
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { registerPropColliders, clearDerivedPropColliders, getStaticPropCollidersNear } = await import('../src/sim/propColliders.ts');

const ENV = {
  weather: 'clear', autoWeather: false, dayOfYear: 100, seasonName: 'Autumn', dateLabel: 'test',
  temperatureC: 14, sunriseHour: 7, sunsetHour: 18, timePreset: 'noon', timeHour: 12, windMps: 0,
  wetness: 0, snowCover: 0, visibilityMeters: 5000,
};
const controls = (throttle, steer = 0) => ({
  steer, horn: false, throttleInput: throttle, brakeInput: 0, reverseInput: false, handThrottle: 0.14,
  sparkAdvance: 0.6, lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
});

/** World point at (side, along) in the car's frame (right = +side, forward = +along). */
function carPoint(car, side, along) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  return { x: car.x + fx * along + fz * side, z: car.z + fz * along - fx * side };
}

test('the footprint is read from the table of the car: tyres and mudguards, and the folded hood behind', () => {
  assert.ok(MODEL_T_FOOTPRINT.halfWidth > FORD.mudguard.outer && MODEL_T_FOOTPRINT.halfWidth < FORD.mudguard.outer + 0.03);
  assert.ok(MODEL_T_FOOTPRINT.front > 1.65 && MODEL_T_FOOTPRINT.front < 1.68);
  assert.ok(MODEL_T_FOOTPRINT.rear > 2.11 && MODEL_T_FOOTPRINT.rear < 2.14);
});

test('a post by the front mudguard touches the car (the old three-circle hull missed it)', () => {
  const car = { x: 10, z: -4, yaw: 0.7, vehicle: 'model-t' };
  // The tree-guard post in Gilles's 17 Dec screenshot: just inside the body's front corner.
  for (const [side, along] of [[0.75, 1.5], [-0.75, -1.55], [0.7, 1.62], [-0.78, 1.2]]) {
    const p = carPoint(car, side, along);
    const pen = carPenetration(car, { kind: 'circle', x: p.x, z: p.z, r: 0.04 });
    if (side === 0.75) {
      // Old hull: circles of 0.86-0.88 m at 0.84 m, 0 and -0.82 m along the spine.
      const oldHit = [[0.84, 0.86], [0, 0.88], [-0.82, 0.86]].some(([o, r]) => Math.hypot(side, along - o) < r + 0.04);
      assert.equal(oldHit, false, 'the old hull already caught this post');
    }
    assert.ok(pen.depth > 0.03, `post at side ${side}, along ${along} gave depth ${pen.depth}`);
    // Pushing the car by the depth along the normal clears it.
    const moved = { ...car, x: car.x + pen.nx * (pen.depth + 1e-6), z: car.z + pen.nz * (pen.depth + 1e-6) };
    assert.equal(carPenetration(moved, { kind: 'circle', x: p.x, z: p.z, r: 0.04 }).depth, 0);
  }
  // And one clear of the body does not.
  const clear = carPoint(car, 0.98, 1.5);
  assert.equal(carPenetration(car, { kind: 'circle', x: clear.x, z: clear.z, r: 0.1 }).depth, 0);
});

test('a dray drawn up behind the car meets the car with its full length, not a circle round its middle', () => {
  const car = { x: 0, z: 0, yaw: 0, vehicle: 'model-t' };
  // Dray behind the car, facing the same way: its horse's nose (3.05 m ahead of the dray's origin)
  // reaches 0.3 m into the car's rear. A 1.75 m circle at the dray's origin would stay well short.
  const dray = { kind: 'box', x: 0, z: -(MODEL_T_FOOTPRINT.rear + 3.05 - 0.3), yaw: 0, shape: { halfWidth: 0.95, front: 3.05, rear: 2.15 } };
  const pen = carPenetration(car, dray);
  assert.ok(Math.abs(pen.depth - 0.3) < 1e-6, `depth ${pen.depth}`);
  assert.ok(pen.nz > 0.99, 'car is pushed forward, away from the dray');
  const old = Math.hypot(dray.x - car.x, dray.z - car.z) - 1.75 - 0.94;
  assert.ok(old > 1, 'the old circles would not have touched');
});

test('every figure the car pulls up against ends outside the body, on the nearest side', () => {
  const car = { x: 84, z: 8, yaw: -Math.PI / 2, vehicle: 'model-t' };
  for (let i = 0; i < 400; i++) {
    const side = -1.2 + (i % 20) * 0.12;
    const along = -2.1 + Math.floor(i / 20) * 0.21;
    const p = carPoint(car, side, along);
    const k = keepFigureOutsideCar(p.x, p.z, 0.34, car);
    const after = carPenetration(car, { kind: 'circle', x: k.x, z: k.z, r: 0.34 });
    assert.ok(after.depth < 1e-6, `figure at side ${side.toFixed(2)} along ${along.toFixed(2)} still ${after.depth} m in`);
    // Never thrown across: the move is at most the body's half width plus radius and gap.
    assert.ok(Math.hypot(k.x - p.x, k.z - p.z) <= MODEL_T_FOOTPRINT.halfWidth + 0.34 + 0.12 + 1e-6);
  }
});

test('walls are met by the full body: a building corner cannot sit inside a front corner', () => {
  const car = { x: 0, z: 0, yaw: Math.PI / 4, vehicle: 'model-t' };
  const corner = carPoint(car, 0.7, 1.6);
  const box = aabbFootprint(corner.x - 0.05, corner.x + 3, corner.z - 0.05, corner.z + 3);
  assert.ok(carPenetration(car, box).depth > 0);
});

test('the car driven at a lone post stops at it: physics uses the registered post collider', () => {
  clearDerivedPropColliders();
  // A gas-lamp post on open road (Harbour St, x 40, z -2), registered as the browser registers derived posts.
  registerPropColliders([{ x: 40, z: -2.6, radius: 0.12, label: 'test lamp post' }]);
  assert.ok(getStaticPropCollidersNear(40, -2).some((c) => c.label === 'test lamp post'));
  const s = createInitialVehicleState();
  // Heading +x (yaw pi/2) along Harbour St, offset so the post meets the right front corner.
  s.x = 30; s.z = -2 + 0.0; s.yaw = Math.PI / 2; s.vx = 4; s.vz = 0; s.speedMps = 4; s.forwardSpeedMps = 4;
  let worst = 0;
  for (let i = 0; i < 120 * 6; i++) {
    stepVehiclePhysics(s, controls(0.6), 'standard', ENV, 1 / 120, 'free');
    worst = Math.max(worst, carPenetration({ x: s.x, z: s.z, yaw: s.yaw, vehicle: s.vehicle }, { kind: 'circle', x: 40, z: -2.6, r: 0.12 }).depth);
  }
  assert.ok(worst < 0.06, `post reached ${worst.toFixed(3)} m into the car`);
  assert.equal(s.staticContactLabel, 'test lamp post');
  clearDerivedPropColliders();
});
