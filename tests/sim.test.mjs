// Headless checks on the pure simulation code (no browser, no WebGL).
// Run with: npm test   (uses tsx so the TypeScript sources load directly)
import { FORD, halfAt } from '../src/sim/vehicles/fordTable.ts';
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
const { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');
const { createDefaultGameState, validateAndNormalizeGameState } = await import('../src/sim/gameState.ts');
const { ModelTAudioEngine } = await import('../src/sim/audio.ts');
const { createArthurTourController } = await import('../src/sim/arthurTour.ts');
const { getSeasonClimateInfo, computeCelestialLight } = await import('../src/sim/climate.ts');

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

test('U-025 & U-008: facade geometry clears columns, exceeds 250 m depth step, and closes balcony side ends', async () => {
  const THREE = await import('three');
  const { buildOamaruWorld } = await import('../src/sim/oamaruWorld.ts');

  const prevDocDesc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const stubCanvas = () => {
    const el = {
      width: 256,
      height: 256,
      getContext: () => ({
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        fillRect: () => {},
        strokeRect: () => {},
        clearRect: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arc: () => {},
        ellipse: () => {},
        quadraticCurveTo: () => {},
        clip: () => {},
        rect: () => {},
        roundRect: () => {},
        bezierCurveTo: () => {},
        setLineDash: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        scale: () => {},
        stroke: () => {},
        fill: () => {},
        fillText: () => {},
        drawImage: () => {},
        measureText: (t) => ({ width: String(t).length * 8 }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        createLinearGradient: () => ({ addColorStop: () => {} }),
        getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
      }),
    };
    return el;
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: {
      createElement: (tag) => (tag === 'canvas' ? stubCanvas() : {}),
    },
  });

  const makeTex = (label) => {
    const t = new THREE.Texture();
    t.name = label;
    return t;
  };
  const mockTextures = {
    limestone: makeTex('limestone'),
    limestoneBump: makeTex('limestoneBump'),
    limestoneWeathered: makeTex('limestoneWeathered'),
    limestoneRusticated: makeTex('limestoneRusticated'),
    limestoneRusticatedBump: makeTex('limestoneRusticatedBump'),
    polychromeStone: makeTex('polychromeStone'),
    castIronLace: makeTex('castIronLace'),
    balustradeStone: makeTex('balustradeStone'),
    stripedAwning: makeTex('stripedAwning'),
    footpathStone: makeTex('footpathStone'),
    timberDoors: makeTex('timberDoors'),
    posterCollage: makeTex('posterCollage'),
    cobbles: makeTex('cobbles'),
    cobblesBump: makeTex('cobblesBump'),
    cobblesNormal: makeTex('cobblesNormal'),
    macadam: makeTex('macadam'),
    mud: makeTex('mud'),
    wharfTimber: makeTex('wharfTimber'),
    corrugatedIron: makeTex('corrugatedIron'),
    weatherboard: makeTex('weatherboard'),
    grass: makeTex('grass'),
    wornEarth: makeTex('wornEarth'),
    foliage: makeTex('foliage'),
    radiatorHoneycomb: makeTex('radiatorHoneycomb'),
    clockFace: makeTex('clockFace'),
    createSignTexture: (title) => makeTex(`sign:${title}`),
    createVintageAdTexture: (h) => makeTex(`ad:${h}`),
    createPeelingPosterTexture: (h) => makeTex(`poster:${h}`),
    dispose: () => {},
  };

  // Match OamaruViewport.tsx main & recording camera planes (near=0.12, far=520, 24-bit depth buffer)
  const DEPTH_STEP_250M = (250 ** 2 * (520 - 0.12)) / (0.12 * 520 * (2 ** 24 - 1));
  const localBoxInParent = (obj, parent) => {
    const invParent = new THREE.Matrix4().copy(parent.matrixWorld).invert();
    const rel = new THREE.Matrix4().multiplyMatrices(invParent, obj.matrixWorld);
    obj.geometry.computeBoundingBox();
    const box = obj.geometry.boundingBox.clone();
    box.applyMatrix4(rel);
    return box;
  };
  const boxesOverlap = (a, b, tol = 1e-4) =>
    a.max.x > b.min.x + tol &&
    a.min.x < b.max.x - tol &&
    a.max.y > b.min.y + tol &&
    a.min.y < b.max.y - tol &&
    a.max.z > b.min.z + tol &&
    a.min.z < b.max.z - tol;

  const world = buildOamaruWorld(mockTextures, false);
  try {
    world.group.updateMatrixWorld(true);
    const entries = world.getFootprintEntries();
    const buildings = entries.filter((e) => e.id.startsWith('building-'));
    assert.ok(buildings.length >= 30, `expected >= 30 town buildings, got ${buildings.length}`);

    const { frontLayout, PANE_AIR_M } = await import('../src/sim/frontLayout.ts');
    const { TOWN_BUILDINGS } = await import('../src/sim/townBuildings.ts');
    const layouts = TOWN_BUILDINGS.filter((b) => b.row).map((b) => ({ id: b.row.id, ...frontLayout(b) }));
    const violations = [];
    let balconyBuildings = 0;
    let windowMeshes = 0;

    for (const entry of buildings) {
      const bGroup = entry.group;
      bGroup.updateMatrixWorld(true);
      const halfW = entry.width * 0.5;
      const frontZ = entry.depth * 0.5;

      const signBoxes = [];
      const columnBoxes = [];
      const canopyBoxes = [];
      const porticoBoxes = [];
      const pierBoxes = [];
      const parapetBals = [];
      const balconyFloors = [];
      const balconyLaces = [];
      const verandahPosts = [];
      const kiosks = [];

      bGroup.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        const box = localBoxInParent(child, bGroup);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const mapName = child.material?.map?.name ?? '';

        if (mapName.startsWith('sign:')) {
          if (size.x > entry.width * 0.5) signBoxes.push({ child, box, size, center });
        }
        // Round columns, square pilasters, column capitals, portico roofs & canopies
        if (child.geometry.type === 'CylinderGeometry' && size.y >= 7.0 && center.z > frontZ - 0.1) {
          columnBoxes.push({ child, box, kind: 'round-column' });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - 0.46) < 0.03 &&
          size.y >= 7.0 &&
          center.z > frontZ - 0.1
        ) {
          columnBoxes.push({ child, box, kind: 'pilaster' });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - 0.76) < 0.03 &&
          Math.abs(size.y - 0.14) < 0.03 &&
          center.z > frontZ - 0.1
        ) {
          columnBoxes.push({ child, box, kind: 'capital-abacus' });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - 8.6) < 0.1 &&
          Math.abs(size.z - 2.4) < 0.1
        ) {
          porticoBoxes.push({ child, box });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          size.z > 2.8 &&
          Math.abs(size.y - 0.12) < 0.6 &&
          size.x > entry.width * 0.8 &&
          center.y > 3.5 &&
          center.y < 5.0 &&
          center.z > frontZ
        ) {
          canopyBoxes.push({ child, box });
        }

        // Parapet balustrades & stone piers
        if (mapName === 'balustradeStone') {
          parapetBals.push({ child, box, center });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - 0.68) < 0.03 &&
          Math.abs(size.z - 0.56) < 0.03 &&
          center.y > 8.0
        ) {
          pierBoxes.push({ child, box });
        }

        // Balcony floors, cast-iron lace railings, verandah posts
        if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - entry.width) < 0.2 &&
          Math.abs(size.y - 0.16) < 0.03 &&
          Math.abs(size.z - 3.35) < 0.1 &&
          center.z > frontZ
        ) {
          balconyFloors.push({ child, box });
        }
        if (mapName === 'castIronLace' && center.y > 4.15) {
          balconyLaces.push({ child, box, size, center });
        }
        if (
          child.geometry.type === 'CylinderGeometry' &&
          center.z > frontZ + 2.5 &&
          size.y >= 1.5 &&
          Math.max(size.x, size.z) < 0.3
        ) {
          verandahPosts.push({ child, box });
        }

        // Doors and windows (U-041): the drawn rectangles stand clear of the wall. Their places are held by openings.test.mjs.
        if (child.name.endsWith(': openings')) {
          windowMeshes++;
          const at = child.geometry.getAttribute('position');
          const n = child.geometry.getAttribute('normal');
          // A front with a wall that is pierced has its openings that far behind its face (C-211): it is measured from there.
          // Behind a portico the wall itself stands further back (C-200).
          const { reveal, fore = 0, faces = [], plan } = layouts.find((l) => entry.id.endsWith(`-${l.id}`)) ?? {};
          const back = reveal ? reveal + fore + PANE_AIR_M : 0;
          const sides = { '-1': 'left', 1: 'right' };
          for (let i = 0; i < at.count; i++) {
            const [nx, nz] = [n.getX(i), n.getZ(i)];
            // A side wall as rich as the front is pierced as deep.
            const rich = nx && faces.some((f) => f.name === sides[Math.round(nx)]);
            // A building that is no rectangle is measured from its own outline (planShape.ts): the wall with this normal that lies nearest.
            const outline = (plan ?? []).filter((p) => p.n[0] * nx + p.n[1] * nz > 0.999).map((p) => (at.getX(i) - p.from[0]) * nx + (at.getZ(i) - p.from[1]) * nz + (reveal ?? 0) + PANE_AIR_M);
            const proud = plan ? Math.min(...outline.filter((d) => d > -0.5)) : at.getX(i) * nx + at.getZ(i) * nz - (nx ? halfW - (rich ? back : 0) : frontZ - back);
            if (proud < DEPTH_STEP_250M * 1.5) violations.push(`${entry.id}: opening proud ${proud.toFixed(4)}m < 1.5*depthStep`);
          }
        }
        if (mapName === 'posterCollage') {
          kiosks.push({ kind: 'face', box });
        } else if (
          child.geometry.type === 'BoxGeometry' &&
          Math.abs(size.x - 2.6) < 0.05 &&
          Math.abs(size.y - 1.45) < 0.05
        ) {
          kiosks.push({ kind: 'frame', box });
        }
      });

      // U-025 (1): Sign boxes must never intersect columns, capitals, portico roof, or verandah canopies
      for (const s of signBoxes) {
        const proud = s.box.max.z - frontZ;
        if (proud < DEPTH_STEP_250M * 1.5) {
          violations.push(`${entry.id}: sign box proud ${proud.toFixed(4)}m < 1.5*depthStep`);
        }
        for (const col of columnBoxes) {
          if (boxesOverlap(s.box, col.box)) {
            violations.push(`${entry.id}: sign box intersects ${col.kind}`);
          }
        }
        for (const p of porticoBoxes) {
          if (boxesOverlap(s.box, p.box)) {
            violations.push(`${entry.id}: sign box intersects portico roof`);
          }
        }
        for (const c of canopyBoxes) {
          if (boxesOverlap(s.box, c.box)) {
            violations.push(`${entry.id}: sign box intersects verandah canopy`);
          }
        }
      }

      // U-025 (2): Parapet balustrades sit proud of wall plane by >= 1.5 * depthStep and never intersect piers
      for (const bal of parapetBals) {
        const isFront = bal.center.z > 0;
        const proud = isFront ? bal.center.z - frontZ : -frontZ - bal.center.z;
        if (proud < Math.max(DEPTH_STEP_250M * 1.5, 0.05)) {
          violations.push(`${entry.id}: parapet balustrade proud ${proud.toFixed(4)}m < 0.05m`);
        }
        for (const pier of pierBoxes) {
          if (boxesOverlap(bal.box, pier.box)) {
            violations.push(`${entry.id}: parapet balustrade intersects stone pier`);
          }
        }
      }

      // Noticeboards: poster face must sit >= DEPTH_STEP_250M proud of frame and frame must clear columns
      const kFrame = kiosks.find((k) => k.kind === 'frame');
      const kFace = kiosks.find((k) => k.kind === 'face');
      if (kFrame && kFace) {
        const sep = kFace.box.min.z - kFrame.box.max.z;
        if (sep < DEPTH_STEP_250M) {
          violations.push(`${entry.id}: noticeboard poster sep ${sep.toFixed(4)}m < depthStep`);
        }
        for (const col of columnBoxes) {
          if (boxesOverlap(kFrame.box, col.box)) {
            violations.push(`${entry.id}: noticeboard frame intersects ${col.kind}`);
          }
        }
      }

      // U-008: Every first-floor balcony has front, left side-end, and right side-end railings + clears posts
      if (balconyFloors.length > 0) {
        balconyBuildings += 1;
        const floorBox = balconyFloors[0].box;
        const hasFront = balconyLaces.some(
          (l) => l.size.x > entry.width * 0.7 && l.center.z > floorBox.max.z - 0.4
        );
        const hasLeft = balconyLaces.some(
          (l) => l.size.z > 2.2 && l.center.x < -halfW + 0.5
        );
        const hasRight = balconyLaces.some(
          (l) => l.size.z > 2.2 && l.center.x > halfW - 0.5
        );
        if (!hasFront || !hasLeft || !hasRight) {
          violations.push(
            `${entry.id}: balcony missing railing(s) front=${hasFront} left=${hasLeft} right=${hasRight}`
          );
        }
        for (const lace of balconyLaces) {
          for (const post of verandahPosts) {
            if (boxesOverlap(lace.box, post.box)) {
              violations.push(`${entry.id}: balcony railing intersects verandah post`);
            }
          }
        }
      }
    }

    assert.equal(windowMeshes, buildings.length, 'one mesh of doors and windows a building');
    const withBalcony = TOWN_BUILDINGS.filter((b) => b.variant === 'italianate-verandah').length;
    assert.ok(withBalcony > 0 && balconyBuildings === withBalcony, `expected ${withBalcony} first-floor balcony buildings, got ${balconyBuildings}`);

    // Also audit Cape Wanbrow Signal Hut & Flag Shed window/door depth offsets at 250 m
    for (const id of ['wanbrow-signal-hut', 'wanbrow-flag-shed']) {
      const e = entries.find((x) => x.id === id);
      assert.ok(e, `missing ${id}`);
      e.group.updateMatrixWorld(true);
      const boxes = [];
      e.group.traverse((child) => {
        if (child.isMesh && child.geometry) {
          boxes.push({
            child,
            box: localBoxInParent(child, e.group),
            mapName: child.material?.map?.name ?? '',
          });
        }
      });
      // Door slab vs door frame (centered on x = 0 so corner battens are excluded)
      const isCenterFrontDoor = (b) => {
        const c = new THREE.Vector3();
        b.box.getCenter(c);
        return b.child.geometry.type === 'BoxGeometry' && Math.abs(c.x) < 0.2 && b.box.min.z < -1.1;
      };
      const door = boxes.find((b) => isCenterFrontDoor(b) && b.box.max.z - b.box.min.z < 0.12 && b.box.max.y - b.box.min.y > 1.5);
      const doorFrame = boxes.find((b) => b !== door && isCenterFrontDoor(b) && b.box.max.y - b.box.min.y > 1.7);
      if (door && doorFrame) {
        const sep = Math.abs(doorFrame.box.min.z - door.box.min.z);
        if (sep < DEPTH_STEP_250M) {
          violations.push(`${id}: door face separation from frame ${sep.toFixed(4)}m < depthStep`);
        }
      }
    }

    assert.deepEqual(violations, []);

    // C-117: joined, the town draws the same triangles in a fraction of the meshes, and the post office clock still turns.
    // C-196: the stores of a joined row are joined together, in the group that holds the row.
    const roots = new Set(buildings.map(({ group }) => (group.parent === world.group ? group : group.parent)));
    const drawn = () => {
      const sum = { meshes: 0, triangles: 0, hands: 0 };
      for (const group of roots) {
        group.traverse((o) => {
          // The carved fronts change their shape with the distance; they are no hands (C-211).
          if (o.userData.moves && o.name !== 'front') sum.hands++;
          if (!o.isMesh) return;
          sum.meshes++;
          sum.triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3;
        });
      }
      return sum;
    };
    const before = drawn();
    world.joinBuildingParts();
    const after = drawn();
    assert.equal(after.triangles, before.triangles);
    assert.equal(after.hands, 8, 'two hands on each of the four clocks of the post office');
    assert.ok(after.meshes < before.meshes / 2.5, `${before.meshes} meshes became ${after.meshes}`);

  } finally {
    world.dispose();
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc);
    else delete globalThis.document;
  }
});

function installMockAudioContext() {
  const prevAudioCtxDesc = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let simTimeSec = 0;
  const scheduledParams = [];

  const advanceTargets = (dt) => {
    for (const p of scheduledParams) {
      if (p.mode === 'target' && p.tau > 0) {
        p.value += (p.target - p.value) * (1 - Math.exp(-dt / p.tau));
      } else if (p.mode === 'ramp' && p.endTime > p.startTime) {
        const t = Math.min(1, Math.max(0, (simTimeSec - p.startTime) / (p.endTime - p.startTime)));
        p.value = p.startValue + (p.target - p.startValue) * t;
        if (t >= 1) p.mode = 'static';
      }
    }
  };

  const makeParam = (initial = 0) => {
    const param = {
      value: initial,
      mode: 'static',
      target: initial,
      startValue: initial,
      startTime: 0,
      endTime: 0,
      tau: 0.05,
      setValueAtTime(v) {
        this.value = v;
        this.target = v;
        this.mode = 'static';
      },
      setTargetAtTime(target, _startTime, tau) {
        this.target = target;
        this.tau = Math.max(1e-4, tau);
        this.mode = 'target';
      },
      linearRampToValueAtTime(target, endTime) {
        this.startValue = this.value;
        this.target = target;
        this.startTime = simTimeSec;
        this.endTime = endTime;
        this.mode = 'ramp';
      },
      exponentialRampToValueAtTime(target, endTime) {
        this.linearRampToValueAtTime(target, endTime);
      },
      cancelScheduledValues() {
        this.mode = 'static';
      },
      cancelAndHoldAtTime() {
        this.mode = 'static';
      },
    };
    scheduledParams.push(param);
    return param;
  };

  const nodeBase = () => ({ connect: () => {}, disconnect: () => {} });

  class MockAudioContext {
    constructor() {
      this.sampleRate = 48000;
      this.state = 'running';
      this.destination = nodeBase();
    }
    get currentTime() {
      return simTimeSec;
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
    createGain() {
      return { ...nodeBase(), gain: makeParam(1) };
    }
    createOscillator() {
      return {
        ...nodeBase(),
        type: 'sine',
        frequency: makeParam(440),
        start: () => {},
        stop: () => {},
      };
    }
    createBiquadFilter() {
      return {
        ...nodeBase(),
        type: 'lowpass',
        frequency: makeParam(350),
        Q: makeParam(1),
        gain: makeParam(0),
      };
    }
    createStereoPanner() {
      return { ...nodeBase(), pan: makeParam(0) };
    }
    createChannelSplitter() {
      return nodeBase();
    }
    createAnalyser() {
      return {
        ...nodeBase(),
        fftSize: 1024,
        getFloatTimeDomainData: (arr) => arr.fill(0),
      };
    }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        sampleRate,
        length,
        numberOfChannels: channels,
        getChannelData: (ch) => data[ch],
      };
    }
    createBufferSource() {
      return {
        ...nodeBase(),
        buffer: null,
        loop: false,
        playbackRate: makeParam(1),
        start: () => {},
        stop: () => {},
      };
    }
  }

  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    writable: true,
    value: MockAudioContext,
  });

  const advanceSec = (dt) => {
    simTimeSec += dt;
    advanceTargets(dt);
  };

  const restore = () => {
    if (prevAudioCtxDesc) Object.defineProperty(globalThis, 'AudioContext', prevAudioCtxDesc);
    else delete globalThis.AudioContext;
  };

  return { advanceSec, now: () => simTimeSec, restore };
}

test('C-046: Mechanic Arthur and Captain Pike have distinct voices and engine ducks under speech', () => {
  // 1a. Multi-voice browser where Daniel Enhanced outscores Oliver standard (> 35 pts gap)
  {
    const mockAudio = installMockAudioContext();
    const mock = installMockSpeech({
      voices: [
        { name: 'Daniel (Enhanced)', lang: 'en-GB', localService: false },
        { name: 'Oliver', lang: 'en-GB', localService: true },
        { name: 'Karen', lang: 'en-AU', localService: true },
        { name: 'Kate', lang: 'en-GB', localService: true },
      ],
    });
    const audio = new ModelTAudioEngine();
    try {
      audio.init();
      audio.speakStreetLine('Steady as she goes, helmsman.', 'Captain', false, 1.0, {
        priority: 'passenger',
        subtitleShown: true,
      });
      mock.advanceTo(10);
      audio.speakStreetLine('Ease off the spark before cranking.', 'Mechanic', false, 1.0, {
        priority: 'passenger',
        subtitleShown: true,
      });
      mock.advanceTo(20);
      const log = audio.getQaSpeechLog();
      const cap = log.find((e) => e.who === 'Captain');
      const mech = log.find((e) => e.who === 'Mechanic');
      assert.ok(cap && mech);
      assert.notEqual(cap.voice, mech.voice, 'Captain and Mechanic must use different voiceName when >1 en-* voice exists');
      // C-099: Arthur is cast first (most lines), so he takes the best voice and Pike the next.
      assert.equal(mech.voice, 'Daniel (Enhanced)');
      assert.equal(cap.voice, 'Oliver');
    } finally {
      audio.dispose();
      mock.restore();
      mockAudio.restore();
    }
  }

  // 1b. Single en-* voice fallback: pitch and rate clearly separate Captain and Mechanic
  {
    const mockAudio = installMockAudioContext();
    const mock = installMockSpeech({
      voices: [{ name: 'Daniel', lang: 'en-GB', localService: true }],
    });
    const audio = new ModelTAudioEngine();
    try {
      audio.init();
      audio.speakStreetLine('Mind the leeward kerb, lad.', 'Captain', false, 1.0, {
        priority: 'passenger',
        subtitleShown: true,
      });
      mock.advanceTo(10);
      audio.speakStreetLine('Halfway down on the left pedal is neutral.', 'Mechanic', false, 1.0, {
        priority: 'passenger',
        subtitleShown: true,
      });
      mock.advanceTo(20);
      const log = audio.getQaSpeechLog();
      const cap = log.find((e) => e.who === 'Captain');
      const mech = log.find((e) => e.who === 'Mechanic');
      assert.ok(cap && mech);
      assert.ok(mech.pitch - cap.pitch >= 0.14, `expected clear pitch split, got cap=${cap.pitch} mech=${mech.pitch}`);
      assert.ok(mech.rate - cap.rate >= 0.07, `expected clear rate split, got cap=${cap.rate} mech=${mech.rate}`);
    } finally {
      audio.dispose();
      mock.restore();
      mockAudio.restore();
    }
  }

  // 2. Engine bed ducks (~ -6 dB) while speechBusy and recovers within ~0.5 s afterwards
  {
    const mockSpeech = installMockSpeech({
      voices: [
        { name: 'Daniel', lang: 'en-GB', localService: true },
        { name: 'Oliver', lang: 'en-GB', localService: true },
      ],
    });
    const mockAudio = installMockAudioContext();
    const audio = new ModelTAudioEngine();
    try {
      audio.init();
      const state = createInitialVehicleState();
      state.engineRunning = true;
      state.ignitionOn = true;
      state.rpm = 780;
      state.handThrottle = 0.15;

      // Settle baseline running engine gain (no speech)
      for (let i = 0; i < 20; i++) {
        audio.update(state, ENV);
        mockAudio.advanceSec(0.05);
      }
      const idleSnap = audio.getQaAudioSnapshot();
      assert.equal(idleSnap.speechBusy, false);
      const idleEng = idleSnap.gains.engine;
      assert.ok(idleEng > 0.2, `expected running baseline engine gain > 0.2, got ${idleEng}`);

      // Trigger passenger speech and verify ducking
      audio.speakStreetLine('Right down on the left pedal engages Low gear for pulling away.', 'Mechanic', false, 1.0, {
        priority: 'passenger',
        subtitleShown: true,
      });
      for (let i = 0; i < 6; i++) {
        audio.update(state, ENV);
        mockAudio.advanceSec(0.05);
      }
      const duckSnap = audio.getQaAudioSnapshot();
      assert.equal(duckSnap.speechBusy, true);
      const duckDb = 20 * Math.log10(duckSnap.gains.engine / idleEng);
      assert.ok(duckDb <= -4.5 && duckDb >= -7.5, `expected ~ -6 dB duck, got ${duckDb.toFixed(2)} dB`);

      // Finish speech and verify engine gain recovers within 0.5 s
      mockSpeech.advanceTo(20);
      assert.equal(audio.isSpeechBusy(), false);
      for (let i = 0; i < 10; i++) {
        audio.update(state, ENV);
        mockAudio.advanceSec(0.05); // 0.50 s total
      }
      const restoredEng = audio.getQaAudioSnapshot().gains.engine;
      assert.ok(
        restoredEng >= idleEng * 0.9,
        `expected engine gain restored >= 90% within 0.5 s (${restoredEng.toFixed(4)} vs idle ${idleEng.toFixed(4)})`
      );
    } finally {
      audio.dispose();
      mockAudio.restore();
      mockSpeech.restore();
    }
  }
});

test('C-035: Oamaru 1914 NZMT (GMT+11:30) solar noon is ~12.1 h across the year', () => {
  for (const day of [80, 172, 265, 355]) {
    const info = getSeasonClimateInfo(day);
    const solarNoon = (info.sunriseHour + info.sunsetHour) / 2;
    assert.ok(
      Math.abs(solarNoon - 12.1) < 0.02,
      `day ${day}: expected 1914 NZMT solar noon ~12.1 h, got ${solarNoon.toFixed(4)} h`
    );
    const peak = computeCelestialLight(day, 12.1);
    assert.ok(peak.sunSin > 0.999, `day ${day}: expected sunSin ~ 1.0 at 12.1 h, got ${peak.sunSin}`);
  }
});

test('U-044: no untextured crate or barrel is visible outside Race mode', async () => {
  const prevDocDesc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const stubCanvas = () => ({
    width: 128,
    height: 128,
    getContext: () => ({
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      fillRect: () => {},
      strokeRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      ellipse: () => {},
      quadraticCurveTo: () => {},
      clip: () => {},
      rect: () => {},
      roundRect: () => {},
      bezierCurveTo: () => {},
      setLineDash: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      drawImage: () => {},
      measureText: (t) => ({ width: String(t).length * 8 }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
    }),
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: {
      createElement: (tag) => (tag === 'canvas' ? stubCanvas() : {}),
    },
  });

  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  const isEffectivelyVisible = (obj) => {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };
  const collectCrateAndBarrel = () => {
    const out = [];
    traffic.group.traverse((child) => {
      if (!child.isMesh) return;
      if (/crate|barrel/i.test(child.name)) {
        out.push(child);
      }
    });
    return out;
  };

  // C-159: cases are drawn board by board with painted colours (streetGoods.ts), so they need no picture on them.
  const hasLook = (m) => Boolean(m.material?.map) || (m.material?.vertexColors && new Set(m.geometry.getAttribute('color')?.array).size > 6);

  try {
    // 1. Default / Pre-Race: blockade wing crates & barrels must be hidden; any visible crate/barrel must be textured or painted
    traffic.setTrialMode('pre-race');
    const preMeshes = collectCrateAndBarrel();
    const visibleWingPre = preMeshes.filter(
      (m) => m.name.startsWith('blockade-wing-') && isEffectivelyVisible(m)
    );
    assert.equal(visibleWingPre.length, 0, 'expected 0 blockade wing crates/barrels visible outside Race');
    for (const m of preMeshes.filter(isEffectivelyVisible)) {
      assert.ok(hasLook(m), `visible ${m.name} outside Race must have a texture map or painted boards`);
    }

    // 2. Race: blockade wings visible and textured
    traffic.setTrialMode('race');
    const visibleWingRace = collectCrateAndBarrel().filter(
      (m) => m.name.startsWith('blockade-wing-') && isEffectivelyVisible(m)
    );
    assert.equal(visibleWingRace.length, 28, `expected 28 blockade wing barrels/crates in Race, got ${visibleWingRace.length}`);
    for (const m of visibleWingRace) {
      assert.ok(hasLook(m), `Race ${m.name} must have a texture map or painted boards`);
    }

    // 3. Return to Pre-Race hides blockade wings again
    traffic.setTrialMode('pre-race');
    const visibleAfterReset = collectCrateAndBarrel().filter(
      (m) => m.name.startsWith('blockade-wing-') && isEffectivelyVisible(m)
    );
    assert.equal(visibleAfterReset.length, 0);
  } finally {
    traffic.dispose();
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc);
    else delete globalThis.document;
  }
});

test('U-035 driver and Arthur hands grip steering rim within 2 cm at 0 and +-90 deg without clipping', async () => {
  const prevDocDesc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const stubCanvas = () => ({
    width: 128,
    height: 128,
    style: {},
    getContext: () => ({
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      fillRect: () => {},
      strokeRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      ellipse: () => {},
      quadraticCurveTo: () => {},
      bezierCurveTo: () => {},
      clip: () => {},
      rect: () => {},
      roundRect: () => {},
      bezierCurveTo: () => {},
      setLineDash: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      drawImage: () => {},
      measureText: (t) => ({ width: String(t).length * 8 }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
    }),
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: {
      createElement: (tag) => (tag === 'canvas' ? stubCanvas() : {}),
    },
  });

  const THREE = await import('three');
  const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
  const { RIM_RADIUS } = await import('../src/sim/steeringWheel.ts');
  const modelT = buildFordModelT();

  try {
    const MAX_RIM_ERROR_M = 0.02; // 2 cm tolerance
    const { occupants } = modelT.getSeatAuditRefs();
    const invWheel = new THREE.Matrix4();
    const invChassis = new THREE.Matrix4();
    const wheelTiltQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(modelT.steeringWheel.rotation.x, 0, 0)
    );
    const invWheelPlane = new THREE.Matrix4()
      .compose(modelT.steeringWheel.position.clone().add(modelT.cab.position), wheelTiltQuat, new THREE.Vector3(1, 1, 1))
      .invert();
    const matToChassis = new THREE.Matrix4();
    const pWheelLocal = new THREE.Vector3();
    const pPlane = new THREE.Vector3();
    const v = new THREE.Vector3();

    for (const [mode, occId] of [
      ['player-driver', 'driverRig'],
      ['arthur-driver', 'arthurDriverRig'],
    ]) {
      modelT.setOccupantMode(mode, false);
      const occ = occupants.find((o) => o.id === occId);
      assert.ok(occ, `expected occupant ${occId}`);

      const anchorRight = occ.group.getObjectByName('driver-hand-grip-right');
      const anchorLeft = occ.group.getObjectByName('driver-hand-grip-left');
      assert.ok(anchorRight && anchorLeft, `${mode} must expose both steering hand grip anchors`);

      const clockAngles = {};
      for (const deg of [0, 90, -90]) {
        const wheelRot = (deg * Math.PI) / 180;
        modelT.steeringWheel.rotation.y = wheelRot;
        modelT.updateOccupants(6, 0, wheelRot / 2.2, 1.0, 0, 0, 0);
        modelT.chassisGroup.updateMatrixWorld(true);
        invWheel.copy(modelT.steeringWheel.matrixWorld).invert();
        invChassis.copy(modelT.chassisGroup.matrixWorld).invert();

        for (const [handName, anchor] of [
          ['right', anchorRight],
          ['left', anchorLeft],
        ]) {
          anchor.getWorldPosition(pWheelLocal).applyMatrix4(invWheel);
          const rimErr = Math.hypot(Math.hypot(pWheelLocal.x, pWheelLocal.z) - RIM_RADIUS, pWheelLocal.y);
          assert.ok(
            rimErr <= MAX_RIM_ERROR_M,
            `${mode} ${handName} hand at ${deg} deg drifted ${(rimErr * 100).toFixed(2)} cm from rim`
          );
        }

        // Check ~10 and 2 o'clock grip + non-crossing wheel-plane follow
        anchorRight.getWorldPosition(pPlane).applyMatrix4(invChassis).applyMatrix4(invWheelPlane);
        const rightDeg = (Math.atan2(pPlane.x, pPlane.z) * 180) / Math.PI;
        const rightX = pPlane.x;
        anchorLeft.getWorldPosition(pPlane).applyMatrix4(invChassis).applyMatrix4(invWheelPlane);
        const leftDeg = (Math.atan2(pPlane.x, pPlane.z) * 180) / Math.PI;
        const leftX = pPlane.x;
        clockAngles[deg] = { rightDeg, leftDeg };

        assert.ok(leftX > rightX + 0.08, `${mode} arms crossed at ${deg} deg (L=${leftX}, R=${rightX})`);
        if (deg === 0) {
          assert.ok(leftDeg >= 40 && leftDeg <= 70, `${mode} left hand not at ~10 o'clock: ${leftDeg}`);
          assert.ok(rightDeg <= -40 && rightDeg >= -70, `${mode} right hand not at ~2 o'clock: ${rightDeg}`);
        }

        // Verify no arm/elbow/body vertex clips outside the sides of the body, to a hand above the rail
        occ.group.traverse((obj) => {
          if (!obj.isMesh) return;
          const posAttr = obj.geometry.getAttribute('position');
          if (!posAttr) return;
          matToChassis.multiplyMatrices(invChassis, obj.matrixWorld);
          for (let i = 0; i < posAttr.count; i++) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(matToChassis);
            if (v.y >= FORD.floor && v.y <= FORD.rail + 0.1 && v.z >= -1.4 && v.z <= FORD.dash.back) {
              assert.ok(
                Math.abs(v.x) <= halfAt(v.z) - 0.035,
                `${mode} vertex outside cab side at ${deg} deg: x=${v.x.toFixed(4)}`
              );
            }
          }
        });
      }

      assert.ok(
        clockAngles[90].rightDeg > clockAngles[0].rightDeg &&
          clockAngles[0].rightDeg > clockAngles[-90].rightDeg,
        `${mode} right hand did not follow wheel turn`
      );
      assert.ok(
        clockAngles[90].leftDeg > clockAngles[0].leftDeg &&
          clockAngles[0].leftDeg > clockAngles[-90].leftDeg,
        `${mode} left hand did not follow wheel turn`
      );
    }
  } finally {
    modelT.dispose();
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc);
    else delete globalThis.document;
  }
});






test('C-091: no owner screenshots or recordings ship under public/', async () => {
  const { readdirSync, statSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('../public', import.meta.url).pathname;
  assert.equal(existsSync(join(root, 'assets', 'aistudio')), false, 'public/assets/aistudio must not exist');
  const offenders = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(mov|mp4|webm)$/i.test(name) || /^(image|screen[_ ]?shot|screen[_ ]?recording)/i.test(name)) offenders.push(p);
    }
  };
  walk(root);
  assert.deepEqual(offenders, [], 'feedback uploads belong in docs/feedback/, not public/');
});

test('C-090: no tour, street or passenger line places drinkers at a hotel (dry Oamaru, H-010)', async () => {
  const { readFileSync } = await import('node:fs');
  const files = ['arthurTour.ts', 'streetVoices.ts', 'passengers.ts'];
  const drink = /\b(patrons?|wobbl\w*|tipsy|drunk\w*|ales?|beer|pints?|stout|whisk(?:e)?y|grog|tavern|saloon bar|public bar)\b/i;
  const offenders = [];
  for (const f of files) {
    const src = readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8');
    for (const line of src.split('\n')) {
      if (/hotel/i.test(line) && drink.test(line)) offenders.push(`${f}: ${line.trim().slice(0, 120)}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('C-089: the kiwi grudge is shouting and the constable only: no shots, lances or rifles', async () => {
  const { readFileSync } = await import('node:fs');
  // 1. No weapon left in the tour, voice, traffic, car, audio or viewport code for this mechanic.
  const weapon = /\b(lances?|lanceJustHit|stuckLance\w*|skewer\w*|spears?|pitchforks?|gunshot\w*|rifle\w*|birdshot|warning shots?|playRifleCrack|playLanceImpact)\b/i;
  const files = [
    'src/sim/arthurTour.ts',
    'src/sim/streetVoices.ts',
    'src/sim/oamaruTraffic.ts',
    'src/sim/modelTGeometry.ts',
    'src/sim/audio.ts',
    'src/components/OamaruViewport.tsx',
  ];
  const offenders = [];
  for (const f of files) {
    readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (weapon.test(line)) offenders.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
      });
  }
  assert.deepEqual(offenders, []);

  // 2. The grudge still starts, makes passers-by shout while the car moves, and clears.
  const prevDocDesc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const ctx2d = new Proxy(
    {
      measureText: (t) => ({ width: String(t).length * 8 }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createPattern: () => ({}),
      getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (target, key) => (key in target ? target[key] : () => {}), set: () => true }
  );
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? { width: 128, height: 128, getContext: () => ctx2d } : {}) },
  });
  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  try {
    traffic.setTrialMode('pre-race');
    traffic.applyState({ ...traffic.captureState(), kiwiGrudgeActive: true });
    assert.equal(traffic.captureState().kiwiGrudgeActive, true);
    const hintsKeys = Object.keys(traffic.getSpatialAudioHints(0, 0, 0));
    assert.ok(hintsKeys.includes('grudgeShoutJustNow'));
    assert.equal(hintsKeys.filter((k) => weapon.test(k)).length, 0, 'no weapon fields in the audio hints');

    let shouts = 0;
    let x = -60;
    const dt = 1 / 30;
    for (let f = 0; f < 30 * 20; f++) {
      x += 6 * dt;
      traffic.beginFrame();
      traffic.update(dt, f * dt, 2, true, {
        x, z: 2.5, yaw: Math.PI / 2, speedMps: 6, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false,
        surface: 'macadam', trialMode: 'pre-race', nightFactor: 0.9, lapCount: 0,
      });
      if (traffic.getSpatialAudioHints(x, 2.5, Math.PI / 2).grudgeShoutJustNow) shouts += 1;
    }
    assert.ok(shouts >= 2 && shouts <= 6, `expected a few shouts in 20 s, got ${shouts}`);

    traffic.clearKiwiGrudge();
    assert.equal(traffic.captureState().kiwiGrudgeActive, false);
  } finally {
    traffic.dispose();
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc);
    else delete globalThis.document;
  }
});

test('C-099: on a macOS voice list the engine never speaks Arthur in en-IN or a street line with Wobble', () => {
  const mockAudio = installMockAudioContext();
  const mock = installMockSpeech({
    voices: [
      { name: 'Daniel', lang: 'en-GB', localService: true },
      { name: 'Rishi', lang: 'en-IN', localService: true },
      { name: 'Wobble', lang: 'en-US', localService: true },
      { name: 'Karen', lang: 'en-AU', localService: true },
      { name: 'Moira', lang: 'en-IE', localService: true },
      { name: 'Samantha', lang: 'en-US', localService: true },
      { name: 'Alex', lang: 'en-US', localService: true },
      { name: 'Fred', lang: 'en-US', localService: true },
    ],
  });
  const audio = new ModelTAudioEngine();
  try {
    audio.init();
    const lines = [
      ['Captain', 'Steady as she goes, helmsman.'],
      ['Mechanic', 'Ease off the spark before cranking.'],
      ['Constable', 'Keep to the left, sir.'],
      ['Dockworker', 'Mind the wool bales!'],
      ['Gentleman', 'Good afternoon.'],
      ['Lady', 'Do mind the hollows, driver.'],
      ['Schoolboy', 'Give her the hooter, mister!'],
      ['Newsboy', 'Oamaru Mail, latest!'],
    ];
    let t = 0;
    for (const [who, text] of lines) {
      audio.speakStreetLine(text, who, false, 1.0, { priority: 'passenger', subtitleShown: true });
      t += 10;
      mock.advanceTo(t);
    }
    const log = audio.getQaSpeechLog().filter((e) => e.voice);
    assert.equal(log.length, lines.length);
    for (const e of log) {
      assert.ok(/^en-(GB|AU|IE|NZ)$/.test(e.lang), `${e.who} spoke ${e.voice} ${e.lang}`);
      assert.notEqual(e.voice, 'Wobble');
    }
    const cap = log.find((e) => e.who === 'Captain');
    const mech = log.find((e) => e.who === 'Mechanic');
    assert.equal(mech.voice, 'Daniel');
    // One period male voice only: Arthur and Pike share Daniel, kept apart by pitch and rate (C-046 fallback).
    assert.ok(mech.voice !== cap.voice || (mech.pitch - cap.pitch >= 0.14 && mech.rate - cap.rate >= 0.07));
  } finally {
    audio.dispose();
    mock.restore();
    mockAudio.restore();
  }
});

test('C-100 reopened (pm3): a live verge warning is not dropped by a skid line or grudge shouts; an impact still cuts in', () => {
  const mockAudio = installMockAudioContext();
  // Mac Chrome starts an utterance a few hundred ms after speak(); the warning is still "queued" then.
  const mock = installMockSpeech({ voices: [{ name: 'Daniel', lang: 'en-GB', localService: true }], startDelaySec: 0.3 });
  const audio = new ModelTAudioEngine();
  try {
    audio.init();
    const at = (sec) => {
      audio.setSimClockMs(1000 + sec * 1000);
      mock.advanceTo(sec);
    };
    at(0);
    // pm3, kiwi-grudge-night on the grass: Dockworker verge warning, then a Newsboy skid line,
    // then Gentleman grudge shouts, all while the first warning is queued or speaking.
    audio.speakStreetLine("Wrong way, driver! You're tearing up the tussock and mud siding!", 'Dockworker', true, 0.95, { category: 'offroad' });
    at(0.2);
    assert.equal(audio.canInterruptNow('skid'), false, 'skid may not cut a queued verge warning');
    audio.speakStreetLine('Mind the fishtailing, motorist! You will have her in the gutter!', 'Newsboy', true, 0.95, { category: 'skid' });
    at(1.5);
    assert.equal(audio.canInterruptNow('grudge'), false);
    audio.speakStreetLine('There goes the kiwi-chaser! Shame on that motor!', 'Gentleman', true, 0.96, { category: 'grudge' });
    at(3.0);
    audio.speakStreetLine('We know that motor, driver! The whole street saw the kiwi!', 'Gentleman', true, 0.96, { category: 'grudge' });
    at(9);
    const log = audio.getQaSpeechLog();
    const verge = log.find((e) => e.category === 'offroad');
    assert.equal(verge.status, 'ended', `verge warning ${verge.status} (${verge.cancelReason})`);
    assert.ok(verge.startAtMs !== null, 'verge warning started');
    assert.equal(log.filter((e) => e.cancelReason === 'preempted-by-interrupt').length, 0);
    assert.equal(log.filter((e) => e.cancelReason === 'warning-protected').length, 3);

    // Grudge shouts do not cut each other off either.
    audio.speakStreetLine('Kiwi-chaser! Off with you!', 'Gentleman', true, 0.96, { category: 'grudge' });
    at(9.5);
    assert.equal(audio.canInterruptNow('grudge'), false);
    audio.speakStreetLine('Shame, motorist, shame on Thames Street!', 'Dockworker', true, 0.96, { category: 'grudge' });
    const shouts = audio.getQaSpeechLog().filter((e) => e.category === 'grudge');
    assert.notEqual(shouts.at(-2).cancelReason, 'preempted-by-interrupt');
    assert.equal(shouts.at(-1).cancelReason, 'category-cooldown');

    // A higher rank still cuts in: an impact over a verge warning.
    at(20);
    audio.speakStreetLine('Keep off the grass verge and footpaths! Back onto the macadam road immediately!', 'Constable', true, 0.95, { category: 'offroad' });
    at(20.5);
    assert.equal(audio.canInterruptNow('impact'), true);
    audio.speakStreetLine('Good heavens, you have struck the lamp post!', 'Gentleman', true, 0.95, { category: 'impact' });
    const after = audio.getQaSpeechLog();
    assert.equal(after.filter((e) => e.category === 'offroad').at(-1).cancelReason, 'preempted-by-interrupt');
    assert.equal(after.at(-1).category, 'impact');
  } finally {
    audio.dispose();
    mock.restore();
    mockAudio.restore();
  }
});

test('C-100: a warning that never starts (stalled > 2.5 s) does not block later warnings', () => {
  const mockAudio = installMockAudioContext();
  const mock = installMockSpeech({ voices: [{ name: 'Daniel', lang: 'en-GB', localService: true }], startDelaySec: 30 });
  const audio = new ModelTAudioEngine();
  try {
    audio.init();
    audio.setSimClockMs(1000);
    audio.speakStreetLine("Wrong way, driver! You're tearing up the tussock and mud siding!", 'Dockworker', true, 0.95, { category: 'offroad' });
    audio.setSimClockMs(2000);
    mock.advanceTo(1);
    assert.equal(audio.canInterruptNow('skid'), false);
    audio.setSimClockMs(1000 + 2600);
    mock.advanceTo(2.6);
    assert.equal(audio.canInterruptNow('skid'), true, 'stalled warning still blocks');
  } finally {
    audio.dispose();
    mock.restore();
    mockAudio.restore();
  }
});

test('C-100: repeated off-road warnings finish instead of cutting each other off; an impact still pre-empts', () => {
  const mockAudio = installMockAudioContext();
  const mock = installMockSpeech({ voices: [{ name: 'Daniel', lang: 'en-GB', localService: true }] });
  const audio = new ModelTAudioEngine();
  try {
    audio.init();
    let clock = 1000;
    audio.setSimClockMs(clock);
    const verge = 'Keep off the grass verge and footpaths! Back onto the macadam road immediately!';
    const tussock = 'Wrong way, driver! You are tearing up the tussock and mud siding!';
    // The game asks every ~0.85 s while the car stays on the verge (14 Dec QA run).
    assert.ok(audio.isInterruptCategoryReady('offroad'));
    audio.speakStreetLine(verge, 'Constable', true, 0.95, { category: 'offroad' });
    for (let i = 1; i <= 4; i++) {
      clock += 850;
      audio.setSimClockMs(clock);
      mock.advanceTo(i * 0.85);
      assert.equal(audio.isInterruptCategoryReady('offroad'), false, `ready again after ${i * 0.85} s`);
      audio.speakStreetLine(tussock, 'Dockworker', true, 0.95, { category: 'offroad' });
    }
    // Let the first line end (mock: ~5.5 s), then wait out the cooldown.
    mock.advanceTo(8);
    clock = 1000 + 6600;
    audio.setSimClockMs(clock);
    assert.ok(audio.isInterruptCategoryReady('offroad'));
    const log = audio.getQaSpeechLog();
    const first = log.find((e) => e.text.startsWith('Keep off the grass'));
    assert.equal(first.status, 'ended', `first warning ${first.status} (${first.cancelReason})`);
    assert.equal(log.filter((e) => e.cancelReason === 'preempted-by-interrupt').length, 0);
    assert.equal(log.filter((e) => e.cancelReason === 'category-cooldown').length, 4);

    // A different category (impact) still cuts in at once.
    audio.speakStreetLine(tussock, 'Dockworker', true, 0.95, { category: 'offroad' });
    mock.advanceTo(9);
    audio.speakStreetLine('Good heavens, you have struck the lamp post!', 'Gentleman', true, 0.95, { category: 'impact' });
    const after = audio.getQaSpeechLog();
    const cut = after.filter((e) => e.text.startsWith('Wrong way')).at(-1);
    assert.equal(cut.cancelReason, 'preempted-by-interrupt');
    assert.equal(after.at(-1).category, 'impact');
  } finally {
    audio.dispose();
    mock.restore();
    mockAudio.restore();
  }
});

// C-102: the hidden Pre-Race barrier wings (U-044) must not stay solid, and every static stop is named.
test('C-102: Pre-Race car passes the hidden barrier wing and stops at the visible dray; world edge is a named stop', async () => {
  const { getActiveWorldColliders, SIDE_STREET_BLOCKADES, blockadeLocalToWorld, blockadeOpenDrayPose } = await import('../src/sim/terrain.ts');
  const idx = SIDE_STREET_BLOCKADES.findIndex((b) => b.id === 'thames-north-end');
  const pose = blockadeOpenDrayPose(SIDE_STREET_BLOCKADES[idx], idx);
  const dray = blockadeLocalToWorld(SIDE_STREET_BLOCKADES[idx], pose.localX, pose.localZ);
  const run = (x, mode) => {
    const s = createInitialVehicleState();
    s.x = x; s.z = -140; s.yaw = Math.PI; s.vx = 0; s.vz = -10; s.speedMps = 10; s.forwardSpeedMps = 10;
    let first = null;
    for (let i = 0; i < 120 * 6; i++) {
      stepVehiclePhysics(s, controls(1), 'standard', ENV, 1 / 120, mode);
      if (s.staticContactSeq > 0 && !first) first = { z: s.z, label: s.staticContactLabel };
    }
    return { s, first };
  };
  const pre = run(dray.x, 'pre-race');
  assert.equal(pre.first?.label, 'thames-north-end parked dray');
  assert.ok(pre.s.z < -157, `Pre-Race car stopped at z ${pre.s.z.toFixed(2)}, short of the visible dray`);
  const edge = run(-104, 'pre-race');
  assert.equal(edge.first?.label, 'World edge');
  assert.ok(edge.s.z >= -172.001);
  const race = run(-108.9, 'race');
  assert.equal(race.first?.label, 'Thames North End Barrier');
  for (const box of getActiveWorldColliders('pre-race').filter((b) => b.isBlockade)) {
    assert.match(box.label ?? '', /parked dray$/, `Pre-Race blockade collider "${box.label}" has nothing visible behind it`);
  }
});

// U-056: the world edge is drawn as a farm fence on land, just past the car's bumper at the stop.
test('U-056: boundary fence runs along the land edges, outside the stop line and never in the water', async () => {
  const { boundaryFencePosts, BOUNDARY_FENCE_OFFSET, BOUNDARY_FENCE_POST_SPACING } = await import('../src/sim/boundaryFence.ts');
  const { WORLD_EDGE, getTerrainHeightAndSurface } = await import('../src/sim/terrain.ts');
  const posts = boundaryFencePosts();
  assert.ok(posts.length > 300, `only ${posts.length} posts`);
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    assert.notEqual(getTerrainHeightAndSurface(p.x, p.z, true, true).surface, 'water', `post ${i} in the water`);
    const outside =
      Math.abs(p.z - (WORLD_EDGE.minZ - BOUNDARY_FENCE_OFFSET)) < 1e-6 ||
      Math.abs(p.z - (WORLD_EDGE.maxZ + BOUNDARY_FENCE_OFFSET)) < 1e-6 ||
      Math.abs(p.x - (WORLD_EDGE.minX - BOUNDARY_FENCE_OFFSET)) < 1e-6;
    assert.ok(outside, `post ${i} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) is off the fence line`);
    if (i > 0) {
      const gap = Math.hypot(p.x - posts[i - 1].x, p.z - posts[i - 1].z);
      // C-157: the fence opens only at a country road's mouth, from the strainer marked gateAfter to the next post.
      if (posts[i - 1].gateAfter) assert.ok(gap > BOUNDARY_FENCE_POST_SPACING && gap < 9 && p.strainer, `gate of ${gap.toFixed(2)} m after post ${i - 1}`);
      else assert.ok(gap <= BOUNDARY_FENCE_POST_SPACING + 0.1, `gap ${gap.toFixed(2)} m after post ${i - 1}`);
    }
  }
  // The wires: straight pieces that together pass every span once, none across a gate, none off its staples.
  const { wirePieces } = await import('../src/sim/boundaryFence.ts');
  const pieces = wirePieces(posts, (i) => !posts[i].gateAfter);
  const carried = pieces.flatMap(([a, b]) => Array.from({ length: b - a }, (_, k) => a + k));
  assert.deepEqual(carried, posts.slice(0, -1).flatMap((p, i) => (p.gateAfter ? [] : [i])), 'every span has its wires');
  assert.ok(pieces.length < carried.length / 3, `${pieces.length} pieces for ${carried.length} spans`);
  for (const [a, b] of pieces) for (let k = a + 1; k < b; k++) {
    const t = Math.hypot(posts[k].x - posts[a].x, posts[k].z - posts[a].z) / Math.hypot(posts[b].x - posts[a].x, posts[b].z - posts[a].z);
    const off = Math.abs(posts[a].y + (posts[b].y - posts[a].y) * t - posts[k].y);
    assert.ok(off <= 0.02 + 1e-9, `the wire misses post ${k} by ${off.toFixed(3)} m`);
  }
  // The car stopped at the north edge keeps its bumper short of the fence.
  const s = createInitialVehicleState();
  s.x = -40; s.z = -165; s.yaw = Math.PI; s.vz = -8; s.speedMps = 8; s.forwardSpeedMps = 8;
  for (let i = 0; i < 120 * 4; i++) stepVehiclePhysics(s, controls(1), 'standard', ENV, 1 / 120, 'pre-race');
  assert.equal(s.staticContactLabel, 'World edge');
  const bumperZ = s.z - (0.84 + 0.86);
  assert.ok(bumperZ > WORLD_EDGE.minZ - BOUNDARY_FENCE_OFFSET, `bumper at z ${bumperZ.toFixed(2)} is through the fence`);
});

// C-125: road obstructions match their place. A fallen branch lies only on a country road (no trees in town);
// every kind on the list has an allowed-surface row, so a new kind cannot ship without one.
test('C-125: each road obstruction lies on a surface its kind allows; no branch in town', async () => {
  const { ROAD_OBSTRUCTIONS, OBSTRUCTION_SURFACES, getTerrainHeightAndSurface } = await import('../src/sim/terrain.ts');
  const ids = new Set();
  for (const obs of ROAD_OBSTRUCTIONS) {
    assert.ok(!ids.has(obs.id), `duplicate id ${obs.id}`);
    ids.add(obs.id);
    const allowed = OBSTRUCTION_SURFACES[obs.kind];
    assert.ok(allowed, `${obs.id}: kind '${obs.kind}' has no OBSTRUCTION_SURFACES row`);
    const surface = getTerrainHeightAndSurface(obs.x, obs.z, true).surface;
    assert.ok(allowed.includes(surface), `${obs.id}: a ${obs.kind} on ${surface} (allowed: ${allowed.join(', ')})`);
  }
  assert.deepEqual([...OBSTRUCTION_SURFACES.branch].sort(), ['grass', 'gravel', 'mud']);
});

test('U-053: no railway overbridge anywhere (H-017: lower Thames St crossed the railway on the level)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { WORLD_COLLIDERS, OAMARU_LANDMARKS } = await import('../src/sim/terrain.ts');
  const { OAMARU_HISTORICAL_BUILDINGS: HISTORICAL_BUILDINGS } = await import('../src/sim/historicalBuildings.ts');
  for (const dir of ['src/sim', 'src/components']) {
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url))) {
      if (!/\.(ts|tsx)$/.test(f)) continue;
      const text = readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8');
      assert.ok(!/overbridge/i.test(text), `${dir}/${f} still mentions the overbridge`);
    }
  }
  assert.ok(!OAMARU_LANDMARKS.some((l) => /overbridge/i.test(`${l.id} ${l.name}`)));
  assert.ok(!HISTORICAL_BUILDINGS.some((b) => /overbridge/i.test(`${b.id} ${b.name}`)));
  // Severn St (x -152), the gap between, and Thames St (x -104) are open at z -124.
  for (const x of [-164, -152, -128, -104]) {
    const hit = WORLD_COLLIDERS.find((c) => x >= c.minX && x <= c.maxX && -124 >= c.minZ && -124 <= c.maxZ);
    assert.equal(hit, undefined, `collider ${hit?.label} still blocks x ${x}, z -124`);
  }
});
