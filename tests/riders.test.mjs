// C-167, C-172: the men in the other motor cars, on the bicycles and on the race horse: hands on the wheel, the bars and the reins, feet on
// the pedals and in the irons, at any speed.
import { withTraffic } from './trafficHarness.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUILDS } from '../src/sim/people/builds.ts';
import { RIDERS } from '../src/sim/people/riding.ts';
import { FIST_M } from '../src/sim/people/seatedLimbs.ts';
import { createStreetPeople } from '../src/sim/people/streetPerson.ts';
import { putRiderOn } from '../src/sim/mountedRider.ts';
import { CAR_CONTROLS, RIVAL_CAR, WHEEL_LIMIT, wheelTurn } from '../src/sim/rivalCar.ts';
import { BICYCLE, BICYCLE_CONTROLS, pedalAt } from '../src/sim/safetyBicycle.ts';
import { HORSEBACK, HORSEBACK_CONTROLS } from '../src/sim/ridingTack.ts';
import { STANDING_CARTS, standingCartPlace, standingMotorcyclePlace } from '../src/sim/standingCarts.ts';
import { STREET_TREES, TREE_GUARD } from '../src/sim/vegetation.ts';
import { STATIC_PROP_COLLIDERS, isOnFootpath } from '../src/sim/terrain.ts';
import { TRIUMPH, TRIUMPH_CONTROLS, TRIUMPH_RUNNING, triumphGeometry } from '../src/sim/vehicles/triumph.ts';

const IDS = Object.keys(RIDERS);
const onBike = (id) => id.startsWith('bike-');
const onHorse = (id) => id === 'race-horse';
const inCar = (id) => id.startsWith('car-');
const people = createStreetPeople((x) => x);

/** Rides `sec` seconds; `at(t)` gives the speed, the wheel, whether he was struck. */
function ride(id, sec, at, each, parked = false) {
  const vehicle = new THREE.Group();
  const controls = id === 'triumph' ? (parked ? TRIUMPH_CONTROLS : TRIUMPH_RUNNING) : onBike(id) ? BICYCLE_CONTROLS : onHorse(id) ? HORSEBACK_CONTROLS : CAR_CONTROLS;
  const rider = putRiderOn(vehicle, id, controls, people);
  const { joints, build } = rider.person.motion;
  const k = BUILDS[RIDERS[id].dress.build].height / 1.73;
  const bone = (name) => rider.person.group.getObjectByName(name);
  let metres = 3;
  for (let i = 0; i <= sec * 60; i++) {
    const { speed, wheel = 0, rock = 0, alarmed = false } = at(i / 60);
    metres += speed / 60;
    const now = { wheel, rock, crank: metres * BICYCLE.crankPerM };
    rider.ride({ dt: 1 / 60, elapsed: i / 60, movedM: speed / 60, speedMps: speed, alarmed, parked, ...now }, 5);
    vehicle.updateMatrixWorld(true);
    each?.({
      t: i / 60, now, rider, controls, joints, build, speed,
      fist: [0, 1].map((s) => bone(`hand-${s}`).localToWorld(new THREE.Vector3(0, -FIST_M * k, 0))),
      ball: [0, 1].map((s) => bone(`ankle-${s}`).localToWorld(new THREE.Vector3(0, -joints.ankleY, joints.ball))),
      knee: [0, 1].map((s) => bone(`knee-${s}`).getWorldPosition(new THREE.Vector3())),
      head: bone('head').getWorldPosition(new THREE.Vector3()),
    });
  }
}
const off = (p, v) => p.distanceTo(new THREE.Vector3(...v));

test('C-167: every hand stays on the wheel or the bars and every foot on its pedal, slow, fast, braking, turning and struck', () => {
  for (const id of IDS) {
    const top = onBike(id) ? 13.6 : 14.1;
    const road = (t) => ({ speed: t < 6 ? 2 + (top - 2) * (t / 6) : t < 7.5 ? top - (top - 2) * ((t - 6) / 1.5) : 4.5, wheel: WHEEL_LIMIT * Math.sin(t * 1.3), rock: 0.12 * Math.sin(t * 12), alarmed: t > 8 && t < 8.6 });
    let worst = [0, 0];
    ride(id, 10, road, ({ now, controls, fist, ball }) => {
      for (const s of [0, 1]) {
        worst[0] = Math.max(worst[0], off(fist[s], controls.hand(s, now)));
        worst[1] = Math.max(worst[1], off(ball[s], controls.foot(s, now).ball));
      }
    });
    assert.ok(worst[0] < 0.012, `${id}: a hand is ${(worst[0] * 100).toFixed(1)} cm off`);
    assert.ok(worst[1] < 0.02, `${id}: a foot is ${(worst[1] * 100).toFixed(1)} cm off`);
  }
});

test('C-167: the cyclists look ahead and their knees keep clear of the bars', () => {
  for (const id of IDS.filter(onBike)) {
    ride(id, 4, () => ({ speed: 5 }), ({ knee, head }) => {
      for (const s of [0, 1]) assert.ok(Math.abs(knee[s].x) < BICYCLE.grip.out - 0.07 && knee[s].z < BICYCLE.head[2] + 0.1, `${id}: a knee meets the bars at ${knee[s].toArray().map((v) => v.toFixed(2))}`);
      assert.ok(head.y > 1.35 && Math.abs(head.x) < 0.08, `${id}: head at ${head.toArray().map((v) => v.toFixed(2))}`);
    });
  }
});

test('C-167: a knee in a motor car stays behind the dashboard and off the floor of the wheel', () => {
  for (const id of IDS.filter(inCar)) {
    ride(id, 2, () => ({ speed: 8 }), ({ knee, ball }) => {
      for (const s of [0, 1]) {
        assert.ok(knee[s].z < RIVAL_CAR.dashZ - 0.1, `${id}: knee at z ${knee[s].z.toFixed(2)}`);
        assert.ok(ball[s].y > RIVAL_CAR.floorY, `${id}: a foot is through the floor`);
      }
    });
  }
});

test('C-167: a cyclist who stops leans over and puts his left foot on the road, and rides off again', () => {
  for (const id of IDS.filter(onBike)) {
    ride(id, 9, (t) => ({ speed: t < 1 ? 4 : t < 5 ? 0 : 4 }), ({ t, rider, ball, now, controls }) => {
      if (t > 3 && t < 5) {
        assert.ok(rider.tilt() > 0.12);
        const lean = new THREE.Matrix4().makeRotationZ(-rider.tilt());
        const y = ball[1].clone().applyMatrix4(lean).y;
        assert.ok(Math.abs(y - 0.012) < 0.02, `${id}: his foot is ${(y * 100).toFixed(1)} cm above the road`);
      }
      if (t > 6.5) assert.ok(rider.tilt() < 0.001 && off(ball[1], controls.foot(1, now).ball) < 0.02);
    });
  }
});

test('C-172: the farmer sits in the saddle at the start, stands up in the irons at a gallop, leans over the withers and keeps his trunk still on a rocking horse', () => {
  const id = 'race-horse';
  const at = (speed, rock) => {
    const seen = [];
    ride(id, 3, (t) => ({ speed, rock: rock(t) }), ({ t, rider, head, knee }) => {
      if (t < 1) return;
      const hips = rider.person.group.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3());
      // In the street's frame: the horse's back tips with the gallop.
      const lean = Math.atan2(head.z - hips.z, head.y - hips.y) + rock(t);
      seen.push({ lean, up: hips.y - HORSEBACK.seat[1], knee });
    });
    return seen;
  };
  const mean = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;
  const still = at(0, () => 0);
  const fast = at(8, (t) => 0.12 * Math.sin(t * 12));
  assert.ok(mean(still, (x) => x.up) < 0.17 && mean(fast, (x) => x.up) - mean(still, (x) => x.up) > 0.03, 'he rises out of the saddle');
  assert.ok(mean(still, (x) => x.lean) < 0.2 && mean(fast, (x) => x.lean) > 0.3, `leans ${mean(still, (x) => x.lean).toFixed(2)}, then ${mean(fast, (x) => x.lean).toFixed(2)}`);
  const leans = fast.map((x) => x.lean);
  assert.ok(Math.max(...leans) - Math.min(...leans) < 0.24 * 0.7, `his trunk swings ${(Math.max(...leans) - Math.min(...leans)).toFixed(2)} rad on a back that swings 0.24`);
  // Astride: a knee clear of the saddle flap, on its own side.
  for (const { knee } of [...still, ...fast]) assert.ok(-knee[0].x > 0.3 && knee[1].x > 0.3, `knees at ${knee.map((k) => k.x.toFixed(2))}`);
});

test('H-123: the man on the Triumph sits with his feet on its pedals and one forearm over the other', () => {
  ride('triumph', 3, () => ({ speed: 0 }), ({ controls, now, ball, fist, rider }) => {
    for (const s of [0, 1]) assert.ok(off(ball[s], controls.foot(s, now).ball) < 0.02);
    const hips = rider.person.group.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3());
    assert.ok(hips.y > TRIUMPH.seat.y + 0.05 && hips.y < TRIUMPH.seat.y + 0.2, `hips at ${hips.y.toFixed(2)}`);
    // Each fist beyond the middle, on the other side; the right arm lies clear above the left.
    assert.ok(fist[0].x > 0.03 && fist[1].x < -0.03 && fist[0].distanceTo(fist[1]) > 0.12, fist.map((f) => f.toArray().map((v) => v.toFixed(2))).join(' '));
  }, true);
});

test('H-123: the Triumph stands: front tyre and stand on the road, rear wheel off it', () => {
  const p = triumphGeometry().attributes.position;
  const low = (from, to) => {
    let y = Infinity;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) >= from && p.getZ(i) < to) y = Math.min(y, p.getY(i));
    return y;
  };
  const half = TRIUMPH.wheelbase / 2;
  assert.ok(Math.abs(low(half - 0.15, half + 0.15)) < 0.006, `front tyre at ${low(half - 0.15, half + 0.15)}`);
  assert.ok(Math.abs(low(-half - 0.2, -half + 0.2)) < 0.012, `stand at ${low(-half - 0.2, -half + 0.2)}`);
  assert.ok(low(-half + 0.03, -half + 0.06) > 0.012, `rear tyre at ${low(-half + 0.03, -half + 0.06)}`);
});

test('C-167: the pedals go down in front and come up behind, half a turn apart', () => {
  const quarter = pedalAt(0, 0);
  assert.ok(quarter[2] > BICYCLE.bracket[2] && pedalAt(0, 0.1)[1] < quarter[1]);
  const [a, b] = [pedalAt(0, 1), pedalAt(1, 1)];
  assert.ok(Math.abs(a[1] + b[1] - 2 * BICYCLE.bracket[1]) < 1e-9 && Math.abs(a[2] + b[2] - 2 * BICYCLE.bracket[2]) < 1e-9);
});

test('C-167: the wheel goes the way the road goes, never further than his hands do', () => {
  assert.ok(wheelTurn(0.05) > 0.2 && wheelTurn(-0.05) < -0.2 && wheelTurn(5) === WHEEL_LIMIT && wheelTurn(0) === 0);
});

test('C-167: in the traffic each car and bicycle has its own man on the one skeleton, drawn in one call', async () => {
  await withTraffic((traffic) => {
    for (let i = 1; i <= 120; i++) traffic.update(1 / 60, i / 60, 0, false);
    const bodies = IDS.map((id) => {
      const men = [];
      // The Triumph's man is there twice, at the Post Office and in the Race, and never both at once (tests/triumphRace.test.mjs).
      traffic.group.traverse((o) => o.name === `rider-${id}` && o.parent.name !== 'triumph-standing' && men.push(o));
      assert.equal(men.length, 1, id);
      const meshes = [];
      men[0].traverse((o) => o.isMesh && meshes.push(o));
      assert.equal(meshes.length, 1, 'one draw call');
      return meshes[0];
    });
    assert.equal(new Set(bodies.map((b) => b.skeleton)).size, 1);
    assert.equal(new Set(bodies.map((b) => b.geometry.getAttribute('position').count)).size > 2, true, 'no two dressed alike');
  });
});

test('the waiting Triumph stands in the roadway at the kerb, clear of the carts, the trees and the posts', () => {
  const at = standingMotorcyclePlace();
  for (const end of [-1, 0, 1]) assert.ok(!isOnFootpath(at.x, at.z + end * (TRIUMPH.wheelbase / 2 + TRIUMPH.wheel.radius)));
  assert.ok(isOnFootpath(at.x - 1.6, at.z), 'the footpath is within a step');
  const off = (p) => Math.hypot(p.x - at.x, p.z - at.z);
  for (const c of STANDING_CARTS) assert.ok(off(standingCartPlace(c)) > 5, c.id);
  for (const s of STREET_TREES) assert.ok(off(s) > TREE_GUARD.radius + 0.4 + 1.8, 'a car passes between him and the tree');
  for (const o of STATIC_PROP_COLLIDERS) assert.ok(off(o) > o.radius + 1.5, o.label);
});
