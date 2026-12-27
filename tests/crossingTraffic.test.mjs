// C-026 part 2: the street traffic at the level crossings, with trains passing: everyone waits, nobody is run over,
// and the road clears afterwards. Runs the real traffic on the fixed tick, in Pre-Race and in the Race.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { createRailway, KEEPER_POST, KEEPER_REST, MAIN_LINE_Z } = await import('../src/sim/railway.ts');
const { planTourTraffic, TOUR_BASE_LANE_OFFSET } = await import('../src/sim/arthurTour.ts');
const { projectToCircuitLoop } = await import('../src/sim/circuitPath.ts');
const { simRng } = await import('../src/sim/seededRng.ts');

const ctx = new Proxy({}, {
  get: (t, k) => {
    if (k in t) return t[k];
    if (k === 'getImageData' || k === 'createImageData')
      return (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) });
    if (k === 'measureText') return () => ({ width: 10 });
    return () => ({ addColorStop() {} });
  },
  set: (t, k, v) => ((t[k] = v), true),
});

/** Runs the traffic for `sec` seconds with a train sent every 45 s. Returns what happened at the crossings. */
async function runTraffic(mode, sec, tellTraffic) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? { width: 64, height: 64, getContext: () => ctx } : {}) },
  });
  simRng.setSeed(1914);
  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  const railway = createRailway();
  const NOSE = { car: 1.9, van: 1.9, dray: 3.0, cyclist: 0.9, animal: 0.8 };
  const out = { struck: new Set(), waited: new Set(), stuck: new Set(), keeperOut: 0, keeperIn: 0 };
  const waitingSince = new Map();
  try {
    traffic.setTrialMode(mode);
    if (mode === 'race') {
      traffic.stageRaceGrid();
      traffic.setRaceCountdownHold(false, 1);
    }
    const dt = 1 / 120;
    for (let i = 0; i < sec * 120; i++) {
      const t = i * dt;
      if (i % (45 * 120) === 10 * 120) railway.runForQa(i % (90 * 120) === 10 * 120 ? 'goods-pm' : 'goods-up', 110);
      railway.step(dt, { hour: 12, weekday: 'Sunday', car: { x: 0, z: 60 } });
      if (i % 12 === 0) traffic.beginFrame();
      traffic.update(dt, t, 2, false, {
        x: 0, z: 60, yaw: 0, speedMps: 0, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'macadam',
        trialMode: mode, nightFactor: 0, lapCount: 0, crossings: tellTraffic ? railway.crossings : undefined,
      });
      if (i % 6) continue;
      const vehicles = railway.vehicles();
      const people = traffic.getPeopleAuditPoints().filter((p) => p.category === 'walker');
      const movers = [
        ...traffic.getDynamicDebugStates().map((m) => ({ ...m, nose: NOSE[m.kind] * Math.abs(Math.cos(m.yaw)) + 0.3 })),
        ...people.map((p) => ({ ...p, speed: 1, nose: 0.25 })),
      ];
      for (const m of movers) {
        // Moving again once its own crossing is open, however far it has driven since: no longer waiting.
        const waiting = waitingSince.get(m.id);
        if (waiting) {
          if (!waiting.crossing.closed && m.speed > 1) waitingSince.delete(m.id);
          else Object.assign(waiting, { x: m.x, z: m.z, speed: m.speed });
        }
        const c = railway.crossings.find((k) => Math.abs(k.x - m.x) < k.halfWidth);
        const off = Math.abs(m.z - MAIN_LINE_Z);
        if (!c || off > 40) continue;
        for (const v of vehicles) {
          if (Math.abs(m.x - v.x) < v.box.front + 0.5 && off < v.box.halfWidth + m.nose) out.struck.add(m.id);
        }
        if (c.closed && m.speed < 0.3 && off < 16) {
          out.waited.add(m.id);
          waitingSince.set(m.id, { t, crossing: c, x: m.x, z: m.z, speed: m.speed });
        }
      }
      const keeper = traffic.getObstacles().find((o) => o.kind === 'pedestrian' && Math.abs(o.z + 107.4) < 0.01);
      if (keeper && railway.crossings[0].closed && keeper.x < KEEPER_POST.x + 0.1) out.keeperOut++;
      if (keeper && !railway.crossings[0].closed && keeper.x > KEEPER_REST.x - 0.1) out.keeperIn++;
    }
    for (const [id, w] of waitingSince) {
      if (sec - w.t > 12) out.stuck.add(`${id} at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}, ${w.speed.toFixed(2)} m/s, ${w.crossing.id}, since ${w.t.toFixed(0)} s`);
    }
    return out;
  } finally {
    traffic.dispose();
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  }
}

for (const mode of ['pre-race', 'race']) {
  test(`C-026: ${mode} traffic waits for the train and drives on`, async () => {
    const told = await runTraffic(mode, 230, true);
    assert.deepEqual([...told.struck], [], 'someone was under the train');
    assert.ok(told.waited.size >= 2, `only ${[...told.waited]} waited`);
    assert.deepEqual([...told.stuck], [], 'still standing after the road opened');
    assert.ok(told.keeperOut > 0 && told.keeperIn > 0, 'the keeper did not walk out and back');
    console.log(`# C-026 ${mode}: waited ${[...told.waited].join(', ')}`);
  });
}

test('C-026: without the crossing the same traffic drives into the train', async () => {
  const blind = await runTraffic('pre-race', 230, false);
  assert.ok(blind.struck.size > 0);
});

test('C-026: Arthur stops his lap short of a closed crossing and does not try to pass round it', () => {
  const at = projectToCircuitLoop(-104 + 1.6, MAIN_LINE_Z - 22);
  const plan = planTourTraffic(at.dist, TOUR_BASE_LANE_OFFSET, [{ x: -104, z: MAIN_LINE_Z, radius: 4 }], 6);
  assert.ok(plan.targetLane < -5 && plan.targetLane > -5.4, `beside the trees, not out round the train: ${plan.targetLane}`);
  assert.ok(plan.speedCapMps < 8, `cap ${plan.speedCapMps}`);
  const near = projectToCircuitLoop(-104 + 1.6, MAIN_LINE_Z - 9);
  assert.equal(planTourTraffic(near.dist, TOUR_BASE_LANE_OFFSET, [{ x: -104, z: MAIN_LINE_Z, radius: 4 }], 0).speedCapMps, 0);
});
