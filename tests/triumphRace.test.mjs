// C-206: the Triumph in the Race: out in the Race only, upright at the start, leaning into the bends, hit by what touches it and by no more,
// and nobody in the field left behind for good.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTraffic } from './trafficHarness.mjs';
import { balancedLean, LEAN, RACE_ENTRANTS, RIVAL_VEHICLES, rockAfterBlow } from '../src/sim/rivalVehicles.ts';
import { noWayBetween } from '../src/sim/circuitDriving.ts';
import { roadEdgeLane } from '../src/sim/roadIslands.ts';
import { sampleCircuitLoop } from '../src/sim/circuitPath.ts';
import { standingMotorcyclePlace } from '../src/sim/standingCarts.ts';
import { createTriumphModel, triumphGeometry } from '../src/sim/vehicles/triumph.ts';

const TICK = 1 / 120;
const ID = 'triumph';
/** Everybody, by id; the player drives round at an easy pace. */
function race(traffic, sec, each) {
  traffic.setTrialMode('race');
  traffic.stageRaceGrid();
  traffic.setRaceCountdownHold(false, 1);
  for (let i = 0; i < sec / TICK; i++) {
    const p = sampleCircuitLoop(44.6 + 7 * i * TICK, -1.35);
    if (i % 2 === 0) traffic.beginFrame();
    traffic.update(TICK, i * TICK, 2, false, {
      x: p.x, z: p.z, yaw: p.yaw, speedMps: 7, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'macadam', trialMode: 'race', nightFactor: 0, lapCount: 1,
    });
    each?.(i * TICK);
  }
}
const machine = (traffic) => {
  let man;
  traffic.group.traverse((o) => { if (o.name === `rider-${ID}` && o.parent.name !== 'triumph-standing') man = o; });
  let g = man;
  while (g.parent !== traffic.group) g = g.parent;
  return g;
};
const state = (traffic, id = ID) => traffic.getDynamicDebugStates().find((d) => d.id === id);
const player = { x: 0, z: 0, yaw: 0, normProg: 0, lapCount: 1, speedMps: 0 };

test('C-206: outside the Race it is not there: not drawn, not heard, not met, not on the map', async () => {
  await withTraffic((traffic) => {
    const out = () => ({
      drawn: machine(traffic).visible, states: !!state(traffic), map: traffic.getRivalMapPoints().some((r) => r.category === 'motorcycle'),
      heard: !!traffic.getSpatialAudioHints(0, 0, 0).motorCycle, solid: traffic.getObstacles().some((o) => o.roadUser === 'motorCycle' && o.radius > 0),
    });
    for (let i = 0; i < 30; i++) traffic.update(TICK, i * TICK, 2, false);
    assert.deepEqual(new Set(Object.values(out())), new Set([false]), JSON.stringify(out()));
    race(traffic, 1);
    assert.deepEqual(new Set(Object.values(out())), new Set([true]), JSON.stringify(out()));
    assert.equal(traffic.getRivalMapPoints().length + 1, RACE_ENTRANTS);
    traffic.setTrialMode('pre-race');
    assert.deepEqual(new Set(Object.values(out())), new Set([false]), JSON.stringify(out()));
  });
});

test('C-218: it waits on its stand by the Post Office, and is gone and not solid while the Race runs', async () => {
  await withTraffic((traffic) => {
    const at = standingMotorcyclePlace();
    const there = () => [traffic.group.getObjectByName('triumph-standing').visible, traffic.getObstacles().some((o) => o.x === at.x && o.z === at.z && o.radius > 0)];
    for (let i = 0; i < 30; i++) traffic.update(TICK, i * TICK, 2, false);
    assert.deepEqual(there(), [true, true]);
    race(traffic, 1);
    assert.deepEqual(there(), [false, false]);
    traffic.setTrialMode('pre-race');
    assert.deepEqual(there(), [true, true]);
  });
});

test('C-206: at the start it stands upright and touches nobody; under way it leans into the bend, both wheels on the road', async () => {
  await withTraffic((traffic) => {
    traffic.setTrialMode('race');
    traffic.stageRaceGrid();
    const at = state(traffic);
    assert.ok(Math.abs(machine(traffic).rotation.z) < 0.15, `leans ${machine(traffic).rotation.z}`);
    const box = RIVAL_VEHICLES.triumph.box;
    for (const d of traffic.getDynamicDebugStates()) if (d.id !== ID) assert.ok(Math.hypot(d.x - at.x, d.z - at.z) > box.front + 0.9, `${d.id} stands in it`);
    let [most, wrong, turning, prev] = [0, 0, 0, null];
    race(traffic, 60, () => {
      const s = state(traffic);
      if (prev && s.speed > 4) {
        const rate = Math.atan2(Math.sin(s.yaw - prev), Math.cos(s.yaw - prev)) / TICK;
        const lean = -machine(traffic).rotation.z;
        most = Math.max(most, Math.abs(lean));
        if (Math.abs(rate) > 0.25) {
          turning++;
          if (lean * rate < 0) wrong++;
        }
      }
      prev = s.yaw;
    });
    assert.ok(turning > 60, `${turning} moments in a bend`);
    assert.ok(wrong < turning * 0.25, `leans the wrong way in ${wrong} of ${turning} moments`);
    assert.ok(most > 0.05 && most <= LEAN.max + LEAN.rockRad + 0.05, `leans up to ${most.toFixed(2)}`);
  });
});

test('C-206: nobody in the field is wedged or follows a dray at a walk for good (boxed in by the field passing him, a cyclist waits some 16 s)', async () => {
  await withTraffic((traffic) => {
    const slow = {};
    const worst = {};
    const from = {};
    race(traffic, 120, (t) => {
      if (Math.round(t / TICK) % 12) return;
      for (const d of traffic.getDynamicDebugStates()) {
        if (d.id.startsWith('dray') || d.progress === undefined) continue;
        const went = (d.progress - (from[d.id] ?? d.progress) + 2000) % 1000;
        from[d.id] = d.progress;
        slow[d.id] = t > 3 && (went < 0.3 || went > 900) ? (slow[d.id] ?? 0) + 0.1 : 0;
        worst[d.id] = Math.max(worst[d.id] ?? 0, slow[d.id]);
      }
    });
    assert.ok(Object.keys(worst).length >= RACE_ENTRANTS - 1);
    for (const [id, sec] of Object.entries(worst)) assert.ok(sec < 25, `${id} below 3 m/s for ${sec.toFixed(1)} s on end`);
  });
});

test('C-206: no room between a thing near the kerb and the kerb: he goes round the other side', () => {
  const at = 400; // away from the wide sides of Thames Street
  assert.ok(noWayBetween(5.6, 3.8, 2.4, at) && noWayBetween(-5, -4, 2.4, at));
  assert.ok(!noWayBetween(2, 3.8, 2.4, at), 'he is on the open side');
  assert.ok(!noWayBetween(4, 1, 2.4, at) && roadEdgeLane(at) > 3.4, 'room enough');
});

test('C-206: lean by speed and bend, rocking that dies away', () => {
  assert.equal(balancedLean(10, 0), 0);
  assert.ok(Math.abs(balancedLean(8, 0.2) - Math.atan(1.6 / 9.81)) < 1e-9 && balancedLean(8, -0.2) < 0);
  assert.equal(balancedLean(14, 3), LEAN.max);
  assert.equal(rockAfterBlow(0, 0.5, 1.23), 0);
  for (let t = 0; t < 2; t += 0.05) assert.ok(Math.abs(rockAfterBlow(0.1, 0.5, t)) <= LEAN.rockRad * 0.2 + 1e-9);
});

test('C-206: the crash box holds the machine and little air; the lighter shapes get lighter', () => {
  const g = triumphGeometry();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const { halfWidth, front, rear } = RIVAL_VEHICLES.triumph.box;
  assert.ok(front >= max.z - 0.02 && front < max.z + 0.1 && rear >= -min.z - 0.04 && rear < -min.z + 0.15, `z ${min.z.toFixed(2)} to ${max.z.toFixed(2)}`);
  assert.ok(halfWidth >= max.x - 0.03 && halfWidth < max.x + 0.12, `x to ${max.x.toFixed(2)}`);
  const { triangles } = createTriumphModel((x) => x);
  assert.ok(triangles[1] < triangles[0] * 0.5 && triangles[2] < triangles[1] * 0.2 && triangles[3] < triangles[2], triangles.join(' '));
});
