// Places on the circuit are said by street and share of its length, not in metres: they stay where they belong when the circuit changes.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { CIRCUIT_LEGS, CIRCUIT_LOOP_POINTS, CIRCUIT_CHECKPOINTS } = await import('../src/sim/terrain.ts');
const { circuitDist, metresFromStart, sampleCircuitLoop, START_LINE_DIST } = await import('../src/sim/circuitPath.ts');
const { TOUR_LAP_BEATS, beatDueM } = await import('../src/sim/arthurTour.ts');

test('every corner of the circuit begins one leg, and the middle of a leg lies half-way between its corners', () => {
  assert.equal(CIRCUIT_LEGS.length, CIRCUIT_LOOP_POINTS.length);
  CIRCUIT_LEGS.forEach((leg, i) => {
    const [[x1, z1], [x2, z2]] = [CIRCUIT_LOOP_POINTS[i], CIRCUIT_LOOP_POINTS[(i + 1) % CIRCUIT_LOOP_POINTS.length]];
    const at = sampleCircuitLoop(circuitDist(leg, 0.5), 0);
    assert.ok(Math.hypot(at.x - (x1 + x2) / 2, at.z - (z1 + z2) / 2) < 0.01, leg);
  });
});

test('the start line is where the banner stands', () => {
  const at = sampleCircuitLoop(START_LINE_DIST, 0);
  assert.ok(Math.hypot(at.x - CIRCUIT_CHECKPOINTS[0].x, at.z - CIRCUIT_CHECKPOINTS[0].z) < 0.01);
  assert.equal(metresFromStart(START_LINE_DIST), 0);
});

test("Arthur's remarks come in the order of the lap, with time to speak between them", () => {
  const due = TOUR_LAP_BEATS.map(beatDueM);
  assert.equal(due[0], 0);
  for (let i = 1; i < due.length; i++) assert.ok(due[i] > due[i - 1] + 30, `${TOUR_LAP_BEATS[i].id}: ${due[i].toFixed(1)} m after ${due[i - 1].toFixed(1)} m`);
});
