// Headless checks on the pure simulation code (no browser, no WebGL).
// Run with: npm test   (uses tsx so the TypeScript sources load directly)
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');
const { createDefaultGameState, validateAndNormalizeGameState } = await import('../src/sim/gameState.ts');
const { ModelTAudioEngine } = await import('../src/sim/audio.ts');
const { createArthurTourController } = await import('../src/sim/arthurTour.ts');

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

function installMockSpeech({ voices, startDelaySec = 0 }) {
  const prevWinDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevSynthDesc = Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis');
  const prevUttDesc = Object.getOwnPropertyDescriptor(globalThis, 'SpeechSynthesisUtterance');

  let activeUtt = null;
  let pendingStartUtt = null;
  let activeStartAtSec = Infinity;
  let activeEndAtSec = Infinity;
  const uttQueue = [];
  let simSec = 0;

  class MockSpeechSynthesisUtterance {
    constructor(text) {
      this.text = text;
      this.lang = 'en-GB';
      this.pitch = 1;
      this.rate = 1;
      this.volume = 1;
      this.voice = null;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const beginUtt = (utt) => {
    const dur = Math.max(0.8, Math.min(30, utt.text.length / (15.2 * (utt.rate || 0.96))));
    if (startDelaySec > 0) {
      pendingStartUtt = utt;
      activeUtt = utt;
      activeStartAtSec = simSec + startDelaySec;
      activeEndAtSec = activeStartAtSec + dur;
    } else {
      pendingStartUtt = null;
      activeUtt = utt;
      activeStartAtSec = simSec;
      activeEndAtSec = simSec + dur;
      utt.onstart?.({ type: 'start' });
    }
  };

  const mockSynth = {
    get speaking() {
      return activeUtt !== null && pendingStartUtt === null;
    },
    get pending() {
      return pendingStartUtt !== null || uttQueue.length > 0;
    },
    paused: false,
    getVoices: () => voices,
    speak: (utt) => {
      if (activeUtt) uttQueue.push(utt);
      else beginUtt(utt);
    },
    cancel: () => {
      activeUtt = null;
      pendingStartUtt = null;
      activeStartAtSec = Infinity;
      activeEndAtSec = Infinity;
      uttQueue.length = 0;
    },
    pause: () => {},
    resume: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: globalThis });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
    configurable: true,
    writable: true,
    value: MockSpeechSynthesisUtterance,
  });
  Object.defineProperty(globalThis, 'speechSynthesis', {
    configurable: true,
    writable: true,
    value: mockSynth,
  });

  const advanceTo = (sec) => {
    simSec = sec;
    if (pendingStartUtt && simSec >= activeStartAtSec) {
      const starting = pendingStartUtt;
      pendingStartUtt = null;
      starting.onstart?.({ type: 'start' });
    }
    let guard = 0;
    while (activeUtt && !pendingStartUtt && simSec >= activeEndAtSec && guard < 16) {
      guard += 1;
      const finished = activeUtt;
      activeUtt = null;
      activeStartAtSec = Infinity;
      activeEndAtSec = Infinity;
      finished.onend?.({ type: 'end' });
      if (!activeUtt && uttQueue.length > 0) {
        beginUtt(uttQueue.shift());
        if (pendingStartUtt && simSec >= activeStartAtSec) {
          const starting = pendingStartUtt;
          pendingStartUtt = null;
          starting.onstart?.({ type: 'start' });
        }
      }
    }
  };

  const restore = () => {
    if (prevWinDesc) Object.defineProperty(globalThis, 'window', prevWinDesc);
    else delete globalThis.window;
    if (prevSynthDesc) Object.defineProperty(globalThis, 'speechSynthesis', prevSynthDesc);
    else delete globalThis.speechSynthesis;
    if (prevUttDesc) Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', prevUttDesc);
    else delete globalThis.SpeechSynthesisUtterance;
  };

  return { advanceTo, restore, getActiveUtt: () => activeUtt, isStarted: () => activeUtt !== null && pendingStartUtt === null };
}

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

test('C-085: Arthur tour completes all 16 lines on speech end with 0 drops, 0 overlaps, and startAtMs subtitle sync', () => {
  const mock = installMockSpeech({
    voices: [{ name: 'Daniel', lang: 'en-GB', localService: true, default: true, voiceURI: 'Daniel' }],
    startDelaySec: 0.25,
  });
  const audio = new ModelTAudioEngine();
  try {
    audio.initialized = true;
    audio.setSimClockMs(0);

    const tour = createArthurTourController();
    const s = createInitialVehicleState();
    const c = controls(0, 0, 0);
    tour.startTour(s, c);

    const emitted = [];
    const dt = 1 / 60;
    for (let f = 0; f < 60 * 300; f++) {
      const simSec = f * dt;
      audio.setSimClockMs(simSec * 1000);
      mock.advanceTo(simSec);

      const res = tour.step(dt, dt, s, c, false);
      if (res.spokenLine) {
        const snap = tour.captureState();
        emitted.push({
          beatId: snap.activeBeatId ?? res.phase,
          t: simSec,
          dist: snap.traveledMeters,
          text: res.spokenLine.text,
        });
        audio.speakStreetLine(res.spokenLine.text, res.spokenLine.speaker, false, 0.98, {
          priority: 'queue',
          protectDemo: true,
        });
      }
      if (res.hud?.speakerLine) {
        assert.equal(mock.isStarted(), true, 'subtitle appeared before utterance onstart');
      }
      for (let k = 0; k < 2; k++) {
        stepVehiclePhysics(s, c, 'standard', ENV, dt / 2, 'free', false);
      }
      if (res.justCompleted || !tour.isActive()) break;
    }

    assert.equal(tour.getPhase(), 'complete', 'tour should complete full lap and handover');
    assert.equal(emitted.length, 16, `expected 16 tour lines (5 intro + 10 lap + 1 handover), got ${emitted.length}`);

    const log = audio.getQaSpeechLog();
    assert.equal(log.length, 16);
    assert.equal(log.filter((e) => e.status === 'ended').length, 16, 'every tour line must finish speaking');
    assert.equal(log.filter((e) => e.status === 'cancelled').length, 0, 'zero lines may be cancelled');
    for (const entry of log) {
      assert.notEqual(entry.startAtMs, null);
      assert.ok(entry.startAtMs - entry.queuedAtMs <= 1500, `excessive queue delay: ${entry.startAtMs - entry.queuedAtMs}`);
      assert.equal(entry.subtitleShown, true, 'subtitleShown must become true at onstart');
    }

    // Zero overlaps between consecutive spoken intervals
    for (let i = 0; i < log.length; i++) {
      for (let j = i + 1; j < log.length; j++) {
        const overlap = Math.min(log[i].endAtMs, log[j].endAtMs) - Math.max(log[i].startAtMs, log[j].startAtMs);
        assert.ok(overlap <= 1, `overlapping speech between lines ${i} and ${j}: ${overlap} ms`);
      }
    }

    // Place lines trigger cleanly before passing their landmarks
    const byId = Object.fromEntries(emitted.map((e) => [e.beatId, e]));
    assert.ok(byId['lap-bagpiper'].dist <= 90, `bagpiper line too late: ${byId['lap-bagpiper'].dist}`);
    assert.ok(byId['lap-severn'].dist <= 766, `severn line too late: ${byId['lap-severn'].dist}`);
    assert.ok(byId['lap-thames'].dist <= 965, `thames line too late: ${byId['lap-thames'].dist}`);
  } finally {
    audio.dispose();
    mock.restore();
  }
});

test('C-085: tour/demo lines never expire as queue-expired while ambient lines expire after 12 s', () => {
  const mock = installMockSpeech({
    voices: [{ name: 'Daniel', lang: 'en-GB', localService: true, default: true, voiceURI: 'Daniel' }],
    startDelaySec: 0,
  });
  const audio = new ModelTAudioEngine();
  try {
    audio.initialized = true;
    audio.setSimClockMs(0);

    // Hold channel busy for ~19 s with a long active line
    const blockerText = 'A'.repeat(280);
    audio.speakStreetLine(blockerText, 'Mechanic', false, 0.98, { priority: 'queue', protectDemo: true });
    audio.speakStreetLine('Core tour lesson line that must never expire while waiting over 15 s in queue.', 'Mechanic', false, 0.98, {
      priority: 'queue',
      protectDemo: true,
    });
    // Also enqueue an ambient entry on pendingSpeechQueue to verify stepSpeechQueue still expires stale ambient
    const ambientEntry = {
      id: 999,
      who: 'Lady',
      text: 'Stale ambient line',
      voice: null,
      lang: null,
      priority: 'ambient',
      status: 'queued',
      queuedAtMs: 0,
      startAtMs: null,
      endAtMs: null,
      cancelAtMs: null,
      cancelReason: null,
      subtitleShown: false,
    };
    audio.pendingSpeechQueue.push({
      rawText: 'Stale ambient line',
      formatted: 'Stale ambient line',
      role: 'Lady',
      isScolding: false,
      volumeScale: 0.8,
      priority: 'ambient',
      protectDemo: false,
      subtitleShown: false,
      logEntry: ambientEntry,
      queuedAtMs: 0,
    });

    // Advance 30 s on the sim clock so blocker (~19 s) finishes and queued items drain
    for (let sec = 0.5; sec <= 30; sec += 0.5) {
      audio.setSimClockMs(sec * 1000);
      mock.advanceTo(sec);
      audio.stepSpeechQueue();
    }

    const log = audio.getQaSpeechLog();
    assert.equal(log.length, 2);
    assert.equal(log[0].status, 'ended');
    assert.equal(log[1].priority, 'queue');
    assert.equal(log[1].status, 'ended', `tour line should not expire, got ${log[1].status} (${log[1].cancelReason})`);
    assert.equal(log[1].cancelReason, null);
    assert.ok(log[1].startAtMs - log[1].queuedAtMs > 12000, 'tour line waited >12 s in queue without expiring');
    assert.equal(ambientEntry.status, 'cancelled');
    assert.equal(ambientEntry.cancelReason, 'queue-expired');
  } finally {
    audio.dispose();
    mock.restore();
  }
});

test('C-085: silent/muted Arthur tour paces intro and lap on realistic reading durations on stepSim clock', () => {
  const mock = installMockSpeech({ voices: [] });
  const audio = new ModelTAudioEngine();
  try {
    audio.initialized = false;
    const tour = createArthurTourController();
    const s = createInitialVehicleState();
    const c = controls(0, 0, 0);
    tour.startTour(s, c);

    const emitted = [];
    let drivingEnteredAtSec = null;
    const dt = 1 / 60;
    for (let f = 0; f < 60 * 300; f++) {
      const simSec = f * dt;
      const prevPhase = tour.getPhase();
      const res = tour.step(dt, dt, s, c, false);
      if (prevPhase === 'intro' && res.phase === 'driving' && drivingEnteredAtSec === null) {
        drivingEnteredAtSec = simSec;
      }
      if (res.spokenLine) {
        emitted.push({ phase: res.phase, t: simSec });
      }
      for (let k = 0; k < 2; k++) {
        stepVehiclePhysics(s, c, 'standard', ENV, dt / 2, 'free', false);
      }
      if (res.justCompleted || !tour.isActive()) break;
    }

    assert.equal(tour.getPhase(), 'complete');
    assert.equal(emitted.length, 16);
    assert.ok(drivingEnteredAtSec >= 38, `intro finished unrealistically fast (${drivingEnteredAtSec}s)`);
  } finally {
    audio.dispose();
    mock.restore();
  }
});

