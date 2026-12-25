// C-167: the men in the other motor cars and on the bicycles: hands on the wheel and the bars, feet on the pedals, at any speed.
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

const IDS = Object.keys(RIDERS);
const onBike = (id) => id.startsWith('bike-');
const people = createStreetPeople((x) => x);

/** Rides `sec` seconds; `at(t)` gives the speed, the wheel, whether he was struck. */
function ride(id, sec, at, each) {
  const vehicle = new THREE.Group();
  const controls = onBike(id) ? BICYCLE_CONTROLS : CAR_CONTROLS;
  const rider = putRiderOn(vehicle, id, controls, people);
  const { joints, build } = rider.person.motion;
  const k = BUILDS[RIDERS[id].dress.build].height / 1.73;
  const bone = (name) => rider.person.group.getObjectByName(name);
  let metres = 3;
  for (let i = 0; i <= sec * 60; i++) {
    const { speed, wheel = 0, alarmed = false } = at(i / 60);
    metres += speed / 60;
    const now = { wheel, crank: metres * BICYCLE.crankPerM };
    rider.ride({ dt: 1 / 60, elapsed: i / 60, movedM: speed / 60, speedMps: speed, alarmed, ...now }, 5);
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
    const road = (t) => ({ speed: t < 6 ? 2 + (top - 2) * (t / 6) : t < 7.5 ? top - (top - 2) * ((t - 6) / 1.5) : 4.5, wheel: WHEEL_LIMIT * Math.sin(t * 1.3), alarmed: t > 8 && t < 8.6 });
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
  for (const id of IDS.filter((i) => !onBike(i))) {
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
      traffic.group.traverse((o) => o.name === `rider-${id}` && men.push(o));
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
