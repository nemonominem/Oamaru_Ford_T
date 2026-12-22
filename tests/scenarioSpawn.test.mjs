// C-135: when the traffic is put back on its starting marks around a standing car (a QA scenario jump), no dray or car
// may stand on it. The milk dray's mark, circuit 90 m in lane 4.2, is where piper-knockdown puts the player's car.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { clearCircuitDistance, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');

const gap = (dist, lane, car) => {
  const p = sampleCircuitLoop(dist, lane);
  return Math.hypot(p.x - car.x, p.z - car.z);
};

test('C-135: a vehicle whose start mark is under the car starts further back in its lane', () => {
  const car = { x: -13, z: 4.2 };
  assert.ok(gap(90, 4.2, car) < 2, 'the milk dray mark is on the scenario car: the case this test guards');
  const dist = clearCircuitDistance(90, 4.2, [car], 7);
  assert.ok(gap(dist, 4.2, car) >= 7);
  assert.ok(dist < 90 && dist > 80, `moved to ${dist}: back along the lane, no further than needed`);
  assert.ok(sampleCircuitLoop(dist, 4.2).x < car.x, 'behind the car, not ahead of it');
});

test('C-135: marks that are already clear do not move', () => {
  assert.equal(clearCircuitDistance(128, -4.2, [{ x: -13, z: 4.2 }], 7), 128);
  assert.equal(clearCircuitDistance(90, 4.2, [], 7), 90);
});
