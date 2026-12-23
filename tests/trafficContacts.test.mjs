// C-092: what the car runs into, on the fixed tick, in plain Node: no renderer, no canvas, no DOM.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

assert.equal(typeof globalThis.document, 'undefined');
const { resolveTrafficContacts } = await import('../src/sim/trafficContacts.ts');
const { createFixedTicker } = await import('../src/sim/fixedTicker.ts');
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { carPenetration } = await import('../src/sim/carFootprint.ts');

const CONTROLS = {
  steer: 0, horn: false, throttleInput: 0.6, brakeInput: 0, reverseInput: false, handThrottle: 0.4, sparkAdvance: 0.6,
  lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};
const ENV = {
  weather: 'sunny', autoWeather: false, dayOfYear: 45, seasonName: 'Summer', dateLabel: '14 Feb', temperatureC: 18,
  sunriseHour: 6, sunsetHour: 20, timePreset: 'noon', timeHour: 12, windMps: 2, wetness: 0, snowCover: 0,
  visibilityMeters: 1000,
};
const TOURER = { halfWidth: 0.88, front: 1.68, rear: 1.62 };
const parked = () => ({ x: -33, z: 2.4, radius: 1.55, kind: 'parked-car', restitution: 0.38, box: TOURER, yaw: Math.PI / 2 });

/** Drive along Harbour Street at `mph` into `obs`, drawn at `hz` frames a second. */
function drive(obs, mph, hz, secs = 3, controls = CONTROLS) {
  const car = createInitialVehicleState({ bestLapSec: null });
  const v = mph / 2.23694;
  Object.assign(car, { x: -40, z: 2, yaw: Math.PI / 2, vx: v, vz: 0, speedMps: v, speedMph: mph, engineRunning: true });
  const seen = { deepest: 0, impact: 0, struck: 0, living: 0 };
  const ticker = createFixedTicker();
  for (let f = 1; f <= secs * hz; f++) {
    ticker.advance(1 / hz, f / hz, (dt) => {
      stepVehiclePhysics(car, { ...controls }, 'standard', ENV, dt, 'pre-race', false);
      resolveTrafficContacts(car, [obs], {
        strikeActor: () => (seen.struck += 1),
        onLivingHit: () => (seen.living += 1),
      });
      if (obs.box) {
        const left = carPenetration(car, { kind: 'box', x: obs.x, z: obs.z, yaw: obs.yaw, shape: obs.box });
        seen.deepest = Math.max(seen.deepest, left.depth);
      }
      seen.impact = Math.max(seen.impact, car.impactStrength);
    });
  }
  return { car, ...seen };
}

test('C-092: a crash into a parked car ends the same at 30, 60 and 144 frames a second', () => {
  for (const mph of [6, 14, 24]) {
    const at60 = drive(parked(), mph, 60);
    assert.ok(at60.impact > 0.37, `${mph} mph into a parked car is felt`);
    for (const hz of [30, 144]) {
      const other = drive(parked(), mph, hz);
      assert.ok(Math.hypot(other.car.x - at60.car.x, other.car.z - at60.car.z) < 0.01, `${mph} mph at ${hz} fps`);
    }
  }
});

test('C-092: the car does not end a tick inside a parked car, nor pass through it', () => {
  for (const mph of [6, 14, 24]) {
    const r = drive(parked(), mph, 60);
    assert.ok(r.deepest < 0.02, `${mph} mph: ${r.deepest.toFixed(3)} m inside`);
  }
});

test('U-054: a walker who steps into a standing car staggers back and the car stays put', () => {
  const walker = { x: -40, z: 2.9, radius: 0.42, kind: 'pedestrian', restitution: 0.92, actorType: 'walker', actorIdx: 0, vx: 0, vz: -1.2 };
  const r = drive(walker, 0, 60, 0.5, { ...CONTROLS, throttleInput: 0, handThrottle: 0, handbrakePos: 1 });
  assert.ok(r.struck > 0);
  assert.equal(r.living, 0);
  assert.ok(Math.hypot(r.car.x + 40, r.car.z - 2) < 0.02);
});
