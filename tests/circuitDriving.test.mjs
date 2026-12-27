// C-092: how the traffic drives the circuit, in plain Node (no renderer, no canvas).
import test from 'node:test';
import assert from 'node:assert/strict';

const { advanceAlongCircuit, chooseLaneAndSpeed, noteRoadUser, shortestAngleDiff } = await import(
  '../src/sim/circuitDriving.ts'
);
const { TOTAL_CIRCUIT_LEN, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');

const CAR = { progress: 100, curLane: -2, baseLane: -2, baseSpeed: 7, radius: 1.55, lookAhead: 16.5, maxLaneHalf: 4.6, idx: 0, lowSpeedSec: 0 };

test('an empty road: keep the own lane and cruising speed', () => {
  assert.deepEqual(chooseLaneAndSpeed(CAR, []), { targetLane: -2, targetSpeed: 7 });
});

test('who counts: ahead within sight, also across the start line, not behind or beyond', () => {
  const seen = (progress, dist) => {
    const out = [];
    noteRoadUser(out, { ...CAR, progress }, dist, -2, 1.55, 0);
    return out.map((u) => Number(u.fwdArc.toFixed(3)));
  };
  assert.deepEqual(seen(100, 110), [10]);
  assert.deepEqual(seen(100, 120), []);
  assert.deepEqual(seen(100, 95), []);
  assert.deepEqual(seen(TOTAL_CIRCUIT_LEN - 4, 6), [10]);
});

test('a parked cart in the lane is passed with room to spare', () => {
  let me = { ...CAR };
  let yaw = sampleCircuitLoop(me.progress, me.curLane).yaw;
  const cart = { dist: 125, lane: -2.4, r: 1.75 };
  let closest = Infinity;
  for (let t = 0; t < 8 * 120; t++) {
    const users = [];
    noteRoadUser(users, me, cart.dist, cart.lane, cart.r, 0, false, false, true);
    const aim = chooseLaneAndSpeed(me, users);
    const s = advanceAlongCircuit(me.progress, me.curLane, aim.targetLane, yaw, aim.targetSpeed, 1.7, 2.6, 1 / 120);
    me = { ...me, progress: s.nextProgress, curLane: s.nextLane };
    yaw = s.yaw;
    if (Math.abs(me.progress - cart.dist) < 1) closest = Math.min(closest, Math.abs(me.curLane - cart.lane));
  }
  assert.ok(me.progress > cart.dist + 10, 'it got past');
  assert.ok(closest > CAR.radius + cart.r - 0.6, `passed ${closest.toFixed(2)} m from the cart's lane`);
});

test('C-233: no way between a thing that stands and the kerb: he crosses over before it, also with his nose at it, and never waits there', () => {
  // The milk churns on the Cape Wanbrow road, where a cyclist of the Race stood for good.
  const churns = (fwdArc) => [{ fwdArc, lane: -4.4, r: 0.65, speed: 0, clearLat: 1.98, isPlayer: false, isYielding: false, isStatic: true }];
  const cyclist = { ...CAR, progress: 524, curLane: -5.2, baseLane: -3.7, radius: 0.68, maxLaneHalf: 5.2, racing: true };
  for (const fwdArc of [0.9, 1.3, 3, 8]) {
    const { targetLane, targetSpeed } = chooseLaneAndSpeed(cyclist, churns(fwdArc));
    assert.ok(targetLane > -4.4 + 0.65 + 0.68 && targetSpeed > 0, `${fwdArc} m before them: lane ${targetLane}`);
  }
  // With room at the kerb he may stay on his side.
  assert.ok(chooseLaneAndSpeed(cyclist, churns(1.3).map((o) => ({ ...o, lane: -2.4 }))).targetLane < -2.4);
});

test('behind the stopped player it stops, and does not push past', () => {
  const users = [];
  noteRoadUser(users, CAR, 104.5, -2, 1.55, 0, true);
  assert.equal(chooseLaneAndSpeed({ ...CAR, lowSpeedSec: 5 }, users).targetSpeed, 0);
});

test('angles turn the short way round', () => {
  assert.ok(Math.abs(shortestAngleDiff(3.1, -3.1) - (2 * Math.PI - 6.2)) < 1e-9);
  assert.ok(Math.abs(shortestAngleDiff(-3.1, 3.1) + (2 * Math.PI - 6.2)) < 1e-9);
});
