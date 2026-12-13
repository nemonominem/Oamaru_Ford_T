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
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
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
    archedWindow: makeTex('archedWindow'),
    openSashWindow: makeTex('openSashWindow'),
    shopfrontWindow: makeTex('shopfrontWindow'),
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
    cabbageTree: makeTex('cabbageTree'),
    macrocarpa: makeTex('macrocarpa'),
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

    const violations = [];
    let balconyBuildings = 0;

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

        // Window parts & front noticeboards (check proud distance >= DEPTH_STEP_250M)
        const isFrontPlaneDetail =
          center.z > frontZ - 0.05 && center.z < frontZ + 0.5 && Math.abs(center.x) < halfW - 0.2;
        const isSidePlaneDetail =
          Math.abs(Math.abs(center.x) - halfW) < 0.5 && Math.abs(center.z) < frontZ - 0.2;

        if (isFrontPlaneDetail && (mapName === 'archedWindow' || mapName === 'openSashWindow' || mapName === 'shopfrontWindow')) {
          const proud = box.max.z - frontZ;
          if (proud < DEPTH_STEP_250M * 1.5) {
            violations.push(`${entry.id}: front window glass proud ${proud.toFixed(4)}m < 1.5*depthStep`);
          }
        }
        if (isSidePlaneDetail && (mapName === 'archedWindow' || mapName === 'openSashWindow')) {
          const sideSign = center.x > 0 ? 1 : -1;
          const proud = sideSign > 0 ? box.max.x - halfW : -halfW - box.min.x;
          if (proud < DEPTH_STEP_250M * 1.5) {
            violations.push(`${entry.id}: side window glass proud ${proud.toFixed(4)}m < 1.5*depthStep`);
          }
        }
        if (isFrontPlaneDetail && child.geometry.type === 'BoxGeometry') {
          const isWinTrim =
            Math.abs(size.x - 1.82) < 0.05 ||
            Math.abs(size.x - 2.14) < 0.05 ||
            Math.abs(size.x - 0.18) < 0.03 ||
            Math.abs(size.x - 2.12) < 0.05 ||
            Math.abs(size.x - 0.32) < 0.03;
          if (isWinTrim && box.max.z - frontZ < DEPTH_STEP_250M * 1.5) {
            violations.push(`${entry.id}: window trim proud ${(box.max.z - frontZ).toFixed(4)}m`);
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

    assert.equal(balconyBuildings, 6, `expected 6 first-floor balcony buildings, got ${balconyBuildings}`);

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
      const glasses = boxes.filter(
        (b) => b.mapName === 'openSashWindow' || b.mapName === 'archedWindow'
      );
      for (const g of glasses) {
        const gCenter = new THREE.Vector3();
        g.box.getCenter(gCenter);
        // Find matching backing frame behind this glass
        const frame = boxes.find((b) => {
          if (b === g || b.child.geometry.type !== 'BoxGeometry') return false;
          const bCenter = new THREE.Vector3();
          b.box.getCenter(bCenter);
          return Math.abs(bCenter.y - gCenter.y) < 0.25 && bCenter.distanceTo(gCenter) < 0.4;
        });
        if (frame) {
          const gSize = new THREE.Vector3();
          g.box.getSize(gSize);
          const sep =
            gSize.z < gSize.x
              ? Math.abs(g.box.max.z - frame.box.max.z)
              : Math.abs(g.box.min.x - frame.box.min.x);
          if (sep < DEPTH_STEP_250M) {
            violations.push(`${id}: window glass separation from frame ${sep.toFixed(4)}m < depthStep`);
          }
        }
      }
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

    // C-064: At night Opera House windows glow electric-white while every other building window stays warm gas light
    world.setAtmosphereVisuals(
      0,
      0,
      1,
      new THREE.Color(0x0b1220),
      new THREE.Vector3(0, -1, 0),
      new THREE.Color(0x223344)
    );
    const windowTexNames = new Set(['archedWindow', 'openSashWindow', 'shopfrontWindow']);
    let operaWinCount = 0;
    let gasWinCount = 0;
    for (const entry of buildings) {
      const isOpera = entry.title.includes('Opera House');
      entry.group.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mapName = child.material.map?.name ?? '';
        if (!windowTexNames.has(mapName)) return;
        const em = child.material.emissive;
        assert.ok(child.material.emissiveIntensity >= 0.7, `${entry.id} window should glow at night`);
        if (isOpera) {
          operaWinCount += 1;
          assert.ok(em.b >= 0.9 && em.r >= 0.9, `${entry.id} window must glow electric-white`);
        } else {
          gasWinCount += 1;
          assert.ok(em.r > em.b * 1.4, `${entry.id} window must stay warm gas light`);
        }
      });
    }
    assert.ok(operaWinCount > 0 && gasWinCount > 0);
  } finally {
    world.dispose();
    if (prevDocDesc) Object.defineProperty(globalThis, 'document', prevDocDesc);
    else delete globalThis.document;
  }
});


