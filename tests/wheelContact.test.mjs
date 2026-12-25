// U-077: the wheels of whatever the player drives stand on the road: on the flat, on a slope either way, and rolling over hills.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './setup-node.mjs';
import { COAST, WEATHER } from '../tools/tyreGrip/slides.mjs';
const { hubHeight, WHEEL_CONTACT } = await import('../src/sim/vehicles/wheelContact.ts');
const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { getRenderedGroundHeight } = await import('../src/sim/terrain.ts');

/** Metres between each tyre's lowest point and the ground under it, worked out by three.js, not by the code under test. */
function gaps(car, chassis, ground) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(car.pitch, car.yaw, car.roll, 'YXZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(car.x, car.y, car.z), q, new THREE.Vector3(1, 1, 1));
  const axle = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([s, f]) => {
    const [side, ahead] = [s * chassis.halfTrack, (f * chassis.wheelbase) / 2];
    const hub = new THREE.Vector3(side, hubHeight(car, chassis.wheelRadius, side, ahead, ground), ahead).applyMatrix4(m);
    return hub.y - chassis.wheelRadius * Math.sqrt(1 - axle.y ** 2) - ground(hub.x, hub.z);
  });
}

// Slope and lean together stay within the springs' travel here.
test('U-077: tyres touch a slope whichever way the car stands on it', () => {
  const { chassis } = VEHICLE_SPECS['searle-bus'];
  const ground = (x, z) => 3 + 0.02 * x - 0.04 * z;
  for (let yaw = 0; yaw < 6.28; yaw += 0.4)
    for (const [pitch, roll] of [[0, 0], [0.02, -0.02], [-0.02, 0.02]])
      for (const g of gaps({ x: 10, y: ground(10, 20) + 0.036, z: 20, yaw, pitch, roll }, chassis, ground)) assert.ok(Math.abs(g) < 0.015, `yaw ${yaw}: ${g}`);
});

test('U-077: a wheel climbs a kerb before its hub is over it, and hangs no further than its spring lets it', () => {
  const car = { x: 0, y: 0.036, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const at = (edge) => hubHeight(car, 0.4, 0.7, 0, (x, z) => (z > edge ? 0.12 : 0));
  assert.ok(at(1) < at(0.15) && at(0.15) < at(-0.3), `${at(1)} ${at(0.15)} ${at(-0.3)}`);
  assert.equal(hubHeight(car, 0.4, 0.7, 0, () => -5), 0.4 - WHEEL_CONTACT.droop);
});

for (const vehicle of Object.keys(VEHICLE_SPECS))
  test(`U-077: ${vehicle} on the Cape Wanbrow road leans with the road and stays on it, up and down`, () => {
    const { chassis } = VEHICLE_SPECS[vehicle];
    for (const [name, x, z, yaw, mps] of [['ridge, standing', -52, 191.6, Math.PI / 2, 0], ['climb', 95, 80, 0, 8], ['down', 95, 150, Math.PI, 8]]) {
      const s = Object.assign(createInitialVehicleState({ bestLapSec: null }, vehicle), { x, z, yaw, y: getRenderedGroundHeight(x, z), speedMps: mps, vx: Math.sin(yaw) * mps, vz: Math.cos(yaw) * mps });
      for (let i = 0; i < 360; i++) {
        stepVehiclePhysics(s, { ...COAST, handbrakePos: mps ? 0 : 1 }, 'standard', WEATHER.dry, 1 / 120, 'pre-race');
        if (i < 240) continue;
        for (const g of gaps(s, chassis, getRenderedGroundHeight)) assert.ok(Math.abs(g) < 0.03, `${name}: ${(g * 1000).toFixed(0)} mm at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
      }
      const left = getRenderedGroundHeight(s.x + 0.7 * Math.cos(s.yaw), s.z - 0.7 * Math.sin(s.yaw));
      const right = getRenderedGroundHeight(s.x - 0.7 * Math.cos(s.yaw), s.z + 0.7 * Math.sin(s.yaw));
      if (Math.abs(left - right) > 0.02) assert.equal(Math.sign(s.roll), Math.sign(left - right), `${name}: leans against the slope`);
    }
  });
