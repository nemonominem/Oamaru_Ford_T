// Headless checks on the pure simulation code (no browser, no WebGL).
// Run with: npm test   (uses tsx so the TypeScript sources load directly)
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');
const { createDefaultGameState, validateAndNormalizeGameState } = await import('../src/sim/gameState.ts');

const ENV = {
  weather: 'clear',
  autoWeather: false,
  dayOfYear: 100,
  seasonName: 'Autumn',
  dateLabel: 'test',
  temperatureC: 14,
  sunriseHour: 7,
  sunsetHour: 18,
  timePreset: 'noon',
  timeHour: 12,
  windMps: 2,
  wetness: 0,
  snowCover: 0,
  visibilityMeters: 5000,
};

function controls(throttle, steer = 0, brake = 0) {
  return {
    steer,
    horn: false,
    throttleInput: throttle,
    brakeInput: brake,
    reverseInput: false,
    handThrottle: 0.14,
    sparkAdvance: 0.6,
    lowPedal: false,
    reversePedal: false,
    brakePedal: brake > 0.3,
    handbrakePos: 0,
  };
}

/** Drive for `secs` at `hz` with a control function of time; returns the final state and a 1 Hz trace. */
function drive(secs, hz, ctlAt) {
  const s = createInitialVehicleState();
  const dt = 1 / hz;
  const n = Math.round(secs * hz);
  const trace = [];
  for (let i = 1; i <= n; i++) {
    stepVehiclePhysics(s, ctlAt(i * dt), 'standard', ENV, dt);
    if (i % hz === 0) trace.push({ t: i * dt, x: s.x, z: s.z, mph: s.speedMph });
  }
  return { s, trace };
}

const finiteNumbers = (obj) =>
  Object.entries(obj).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k);

test('physics is deterministic: two identical 30 s runs end in identical states', () => {
  const a = drive(30, 120, () => controls(1));
  const b = drive(30, 120, () => controls(1));
  assert.equal(JSON.stringify(a.s), JSON.stringify(b.s));
});

test('full throttle from the start line gets the car moving at a Model T pace', () => {
  const { trace } = drive(10, 120, () => controls(1));
  const at10 = trace.at(-1);
  assert.ok(at10.mph > 20, `expected > 20 mph after 10 s, got ${at10.mph.toFixed(1)}`);
  assert.ok(at10.mph < 50, `expected < 50 mph after 10 s, got ${at10.mph.toFixed(1)}`);
});

test('braking from speed brings the car to a stop', () => {
  const { s } = drive(14, 120, (t) => (t < 8 ? controls(1) : controls(0, 0, 1)));
  assert.ok(s.speedMph < 1, `expected stopped, got ${s.speedMph.toFixed(1)} mph`);
});

test('60 s of weaving keeps every numeric state field finite', () => {
  const { s } = drive(60, 120, (t) => controls(0.8, Math.sin(t * 0.7)));
  assert.deepEqual(finiteNumbers(s), []);
});

test('circuit sampling and projection agree (lane offsets within the road)', () => {
  for (let d = 5; d < TOTAL_CIRCUIT_LEN; d += 37) {
    for (const lane of [-1.6, 0, 1.6]) {
      const p = sampleCircuitLoop(d, lane);
      const q = projectToCircuitLoop(p.x, p.z);
      let dd = Math.abs(q.dist - d) % TOTAL_CIRCUIT_LEN;
      dd = Math.min(dd, TOTAL_CIRCUIT_LEN - dd);
      assert.ok(dd < 0.5, `distance mismatch at d=${d} lane=${lane}: ${q.dist.toFixed(2)}`);
      assert.ok(Math.abs(q.laneOffset - lane) < 0.2, `lane mismatch at d=${d} lane=${lane}: ${q.laneOffset.toFixed(2)}`);
    }
  }
});

test('the default game state passes its own validator', () => {
  const res = validateAndNormalizeGameState(JSON.parse(JSON.stringify(createDefaultGameState())));
  assert.equal(res.ok, true, res.ok ? '' : JSON.stringify(res));
});
