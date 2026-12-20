// C-092 (part 1 slice): the physics step persists nothing. Lap records are read by the caller and passed to
// createInitialVehicleState, and saved by the caller when lapCount rises, so physics runs the same in Node, on a
// server or in a replay. Fails on the old code, where crossing the start line wrote window.localStorage.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { CIRCUIT_CHECKPOINTS } = await import('../src/sim/terrain.ts');

const ENV = {
  weather: 'clear', autoWeather: false, dayOfYear: 100, seasonName: 'Autumn', dateLabel: 'test',
  temperatureC: 14, sunriseHour: 7, sunsetHour: 18, timePreset: 'noon', timeHour: 12, windMps: 0,
  wetness: 0, snowCover: 0, visibilityMeters: 5000,
};
const CONTROLS = {
  steer: 0, horn: false, throttleInput: 0, brakeInput: 0, reverseInput: false, handThrottle: 0.14,
  sparkAdvance: 0.6, lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};

test('C-092: physics.ts has no storage calls', () => {
  const src = readFileSync(new URL('../src/sim/physics.ts', import.meta.url), 'utf8');
  for (const word of ['localStorage', 'loadTrialRecords(', 'saveTrialRecords(']) {
    assert.ok(!src.includes(word), `physics.ts still calls ${word}`);
  }
});

test('C-092: the saved best lap comes in through createInitialVehicleState', () => {
  assert.equal(createInitialVehicleState().bestLapSec, null);
  assert.equal(createInitialVehicleState({ bestLapSec: 61.2 }).bestLapSec, 61.2);
});

test('C-092: finishing a lap counts it and writes no storage', () => {
  const writes = [];
  const spy = {
    getItem: () => null,
    setItem: (k, v) => writes.push([k, v]),
    removeItem: () => {},
    clear: () => {},
  };
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: { localStorage: spy }, configurable: true, writable: true });
  try {
    const s = createInitialVehicleState();
    const start = CIRCUIT_CHECKPOINTS[0];
    s.x = start.x;
    s.z = start.z;
    s.nextSector = 0;
    s.currentLapSec = 95;
    const laps = s.lapCount;
    stepVehiclePhysics(s, CONTROLS, 'standard', ENV, 1 / 120);
    assert.equal(s.lapCount, laps + 1, 'lap not counted at the start line');
    assert.ok(s.bestLapSec !== null && s.bestLapSec > 90, `best lap ${s.bestLapSec}`);
    assert.deepEqual(writes, [], 'physics wrote to localStorage');
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete globalThis.window;
  }
});
