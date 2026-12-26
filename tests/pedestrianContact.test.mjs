// U-054: grudge chasers stop at the car's side, walk back instead of jumping, and never push the car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PEDESTRIAN_STANDOFF_M,
  PERSON_GAP_M,
  keepOutsideCar,
  sidestep,
  softContactCarPush,
  stepChaserInCrowd,
  stepChaserTowardCar,
  stepWalkerToward,
} from '../src/sim/pedestrianContact.ts';
import { VEHICLE_SPECS } from '../src/sim/vehicles/vehicleSpecs.ts';

const BODY = VEHICLE_SPECS['model-t'].footprint;
const HERE = { x: 0, z: 0, yaw: 0, vehicle: 'model-t' };

// The soft-contact test in OamaruViewport.tsx fires inside car radius 0.94 + walker radius 0.42.
const SOFT_CONTACT_M = 0.94 + 0.42;

test('a chaser running at a stopped car stops at its side and never reaches soft contact', () => {
  const car = { x: -105, z: -60, yaw: Math.PI, vehicle: 'model-t' };
  for (const start of [
    { x: -105, z: -80 }, // ahead of the car (it faces -z)
    { x: -105, z: -40 }, // behind
    { x: -120, z: -60 }, // left
    { x: -92, z: -58 }, // right
    { x: -112, z: -70 }, // corner
  ]) {
    let p = { ...start };
    let minDist = Infinity;
    for (let i = 0; i < 60 * 15; i += 1) {
      const prev = p;
      const st = stepChaserTowardCar(p.x, p.z, car, 4.6, 1 / 60);
      p = { x: st.x, z: st.z };
      const stepM = Math.hypot(p.x - prev.x, p.z - prev.z);
      assert.ok(stepM <= 4.6 / 60 + 1e-9 || st.atCar, `step ${stepM.toFixed(3)} m is faster than running`);
      minDist = Math.min(minDist, Math.hypot(p.x - car.x, p.z - car.z));
    }
    assert.ok(minDist > SOFT_CONTACT_M, `from ${JSON.stringify(start)} got within ${minDist.toFixed(2)} m`);
    assert.ok(minDist < 3.0, `from ${JSON.stringify(start)} stayed ${minDist.toFixed(2)} m away`);
  }
});

test('keepOutsideCar leaves outside points alone and pushes inside points to the nearest side', () => {
  const out = keepOutsideCar(0, 5, HERE);
  assert.equal(out.moved, false);
  // Car faces +z (yaw 0); a point just left of the bonnet goes out sideways, not to the front.
  const side = keepOutsideCar(0.5, 1.0, HERE);
  assert.equal(side.moved, true);
  assert.ok(Math.abs(Math.abs(side.x) - (BODY.halfWidth + PEDESTRIAN_STANDOFF_M)) < 1e-9);
  assert.ok(Math.abs(side.z - 1.0) < 1e-9);
  // A point on the centre line just inside the front goes out the front.
  const front = keepOutsideCar(0, 2.0, HERE);
  assert.ok(Math.abs(front.z - (BODY.front + PEDESTRIAN_STANDOFF_M)) < 1e-9);
});

test('a chaser leaving walks back at walking speed instead of jumping to the footpath', () => {
  let p = { x: -100, z: -60 };
  const home = { x: -95.5, z: -88 };
  let steps = 0;
  let arrived = false;
  while (!arrived && steps < 60 * 60) {
    const prev = p;
    const r = stepWalkerToward(p.x, p.z, home.x, home.z, 1.4, 1 / 60);
    p = { x: r.x, z: r.z };
    arrived = r.arrived;
    const stepM = Math.hypot(p.x - prev.x, p.z - prev.z);
    assert.ok(stepM <= 0.31, `jumped ${stepM.toFixed(2)} m in one frame`);
    steps += 1;
  }
  assert.ok(arrived, 'never got home');
  assert.ok(steps > 60 * 15, `took only ${steps} frames for ~28 m`);
});

test('people on foot move the car only while the car moves into them', () => {
  // Stopped car, walker pressing in: the car stays put.
  assert.equal(softContactCarPush('pedestrian', 0, 0), 0);
  assert.equal(softContactCarPush('pedestrian', -0.02, 0.01), 0);
  // Walker moving away from a stopped car: nothing either.
  assert.equal(softContactCarPush('pedestrian', 0.4, 0), 0);
  // Car driving into a person: still a solid, bouncing obstacle.
  assert.ok(softContactCarPush('pedestrian', -1.5, 4) > 0);
  assert.ok(softContactCarPush('pedestrian', -0.2, 0.2) > 0);
  // Cyclists and animals keep their shares.
  assert.equal(softContactCarPush('cyclist', 0, 0), 0.58);
  assert.equal(softContactCarPush('animal', 0, 0), 0.36);
});

test('C-186: a crowd that runs at a stopped car spreads round it, nobody on anybody else, and then stands', () => {
  const people = Array.from({ length: 14 }, (_, i) => ({ x: -6 + (i % 4) * 0.7, z: -14 - Math.floor(i / 4) * 0.7 }));
  people.push({ ...people[0] }); // two on the very same spot
  const dt = 1 / 60;
  let moved = 0;
  for (let k = 0; k < 60 * 14; k++) {
    moved = 0;
    for (const p of people) {
      const kept = stepChaserInCrowd(p, HERE, 4, dt, people, 6 * dt);
      assert.ok(Math.hypot(kept.x - p.x, kept.z - p.z) < 0.25, 'nobody jumps');
      moved = Math.max(moved, Math.hypot(kept.x - p.x, kept.z - p.z));
      p.x = kept.x;
      p.z = kept.z;
    }
    if (k < 60 * 4) continue;
    for (const [i, a] of people.entries()) for (const b of people.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.8 * PERSON_GAP_M, `${k}: ${Math.hypot(a.x - b.x, a.z - b.z)}`);
  }
  assert.ok(moved < 1e-6, `they come to rest: ${moved}`);
});

test('C-187: on a footpath one steps aside by as little as it takes, keeps to that side, and not into a wall', () => {
  const free = () => true;
  const at = (x, z) => ({ x, z });
  // He faces +z, so his right is -x.
  assert.equal(sidestep(0, 0, 0, 1, [at(2, 2), at(0, -3), at(0, 9)], null, free, 0), 0);
  const right = sidestep(0, 0, 0, 1, [at(0, 2)], null, free, 0);
  assert.ok(right > 0.6 && right < 0.65, 'two who meet both go right');
  assert.ok(sidestep(0, 0, 0, 1, [at(-0.2, 2)], null, free, 0) < -0.35, 'past the shorter side');
  assert.ok(sidestep(0, 0, 0, 1, [at(0.1, 2)], null, free, -0.6) < -0.6, 'does not change sides halfway');
  assert.ok(sidestep(0, 0, 0, 1, [at(0, 2)], null, (x) => x >= 0, 0) < -0.6, 'a wall on the right');
  assert.ok(Math.abs(sidestep(0, 0, 0, 1, [at(-0.5, 2), at(0.5, 2)], null, free, 0)) > 1.1, 'round both');
});
