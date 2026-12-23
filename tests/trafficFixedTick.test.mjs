// C-092: the car and the traffic move in whole 1/120 s ticks, so a run does not depend on the frame rate.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { createFixedTicker, SIM_TICK_SEC } = await import('../src/sim/fixedTicker.ts');
const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { simRng } = await import('../src/sim/seededRng.ts');

const CONTROLS = {
  steer: 0, horn: false, throttleInput: 0.5, brakeInput: 0, reverseInput: false, handThrottle: 0.4, sparkAdvance: 0.6,
  lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};
const ENV = {
  weather: 'sunny', autoWeather: false, dayOfYear: 45, seasonName: 'Summer', dateLabel: '14 Feb', temperatureC: 18,
  sunriseHour: 6, sunsetHour: 20, timePreset: 'noon', timeHour: 12, windMps: 2, wetness: 0, snowCover: 0,
  visibilityMeters: 1000,
};

// The traffic still draws its canvases while it builds (its state is not split from its meshes yet).
const ctx = new Proxy(
  {},
  {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'getImageData' || k === 'createImageData')
        return (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => ({ addColorStop() {} });
    },
    set: (t, k, v) => ((t[k] = v), true),
  }
);

async function withTraffic(run) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? { width: 64, height: 64, getContext: () => ctx } : {}) },
  });
  simRng.setSeed(1914);
  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  try {
    return run(traffic);
  } finally {
    traffic.dispose();
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  }
}

test('C-092: the ticker owes the same ticks at any frame rate', () => {
  for (const hz of [12.5, 30, 60, 144, 240]) {
    const ticker = createFixedTicker();
    const times = [];
    const frames = Math.round(hz * 10);
    for (let f = 1; f <= frames; f++) {
      ticker.advance(1 / hz, f / hz, (dt, t) => {
        assert.equal(dt, SIM_TICK_SEC);
        times.push(t);
      });
    }
    assert.equal(times.length, 1200, `${hz} frames a second gave ${times.length} ticks in 10 s`);
    for (let i = 0; i < times.length; i++) assert.ok(Math.abs(times[i] - (i + 1) * SIM_TICK_SEC) < 1e-6);
  }
  assert.equal(createFixedTicker().advance(0, 5, () => assert.fail('a still frame owes no tick')), 0);
});

test('C-092: car and traffic end in the same place at 30, 60 and 144 frames a second', async () => {
  const runAt = (hz, mode) =>
    withTraffic((traffic) => {
      traffic.setTrialMode(mode);
      if (mode === 'race') {
        traffic.stageRaceGrid();
        traffic.setRaceCountdownHold(false, 1);
      }
      const car = createInitialVehicleState({ bestLapSec: null, bestCourtesy: 0, errandsCompleted: 0 });
      Object.assign(car, { engineRunning: true, x: -20, z: 2.5, yaw: Math.PI / 2 });
      const controls = { ...CONTROLS };
      const env = { ...ENV };
      const ticker = createFixedTicker();
      const secs = 8;
      for (let f = 1; f <= secs * hz; f++) {
        traffic.beginFrame();
        ticker.advance(1 / hz, f / hz, (dt, t) => {
          controls.steer = Math.sin(t * 0.7) * 0.15;
          stepVehiclePhysics(car, controls, 'standard', env, dt, mode, false);
          traffic.update(dt, t, 2, false, {
            x: car.x, z: car.z, yaw: car.yaw, speedMps: car.speedMps, badDrivingIntensity: 0, hornJustFired: false,
            surface: car.currentSurface, trialMode: mode, nightFactor: 0, lapCount: car.lapCount,
          });
        });
      }
      return [{ id: 'player', x: car.x, z: car.z }, ...traffic.getDynamicDebugStates(), ...traffic.getPeopleAuditPoints()];
    });
  for (const mode of ['pre-race', 'race']) {
    const [at30, at60, at144] = [await runAt(30, mode), await runAt(60, mode), await runAt(144, mode)];
    assert.ok(Math.hypot(at60[0].x + 20, at60[0].z - 2.5) > 8, 'the car drove');
    for (const [hz, other] of [[30, at30], [144, at144]]) {
      for (let i = 0; i < at60.length; i++) {
        const off = Math.hypot(other[i].x - at60[i].x, other[i].z - at60[i].z);
        assert.ok(off < 0.01, `${mode}: ${at60[i].id} is ${off.toFixed(3)} m off at ${hz} frames a second`);
      }
    }
  }
});

test('C-092: an event is told once, to the frame it happened in', async () => {
  await withTraffic((traffic) => {
    traffic.setTrialMode('race');
    const cask = traffic.getObstacles().find((o) => o.actorType === 'barrel');
    const heard = () => traffic.getSpatialAudioHints(0, 0, 0).barrelHitJustNow;
    traffic.beginFrame();
    traffic.notifyActorCollision(cask, 1, 0, 5);
    // The rest of the frame's ticks must not swallow the hit (they did: the cask thump was never heard).
    traffic.update(SIM_TICK_SEC, 1, 0, false);
    traffic.update(SIM_TICK_SEC, 1 + SIM_TICK_SEC, 0, false);
    assert.equal(heard(), true);
    traffic.beginFrame();
    assert.equal(heard(), false);
  });
});
