// U-078: the drivers who talk to themselves: what they say, when, and how far Archie's car wanders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, MPH, flatSpots, slide } from '../tools/tyreGrip/slides.mjs';

const { DRIVER_LINES, LONGEST_LINE } = await import('../src/sim/driverLines.ts');
const { PASS_AGAIN_M, PASS_WITHIN_M, TALK_PAUSE_SEC, createPassWatch, drivingLine, passingLine, talkEvent } = await import('../src/sim/driverTalk.ts');
const { forgetLines } = await import('../src/sim/linePools.ts');
const { WANDERING, hasWandered, wander } = await import('../src/sim/steeringManner.ts');
const physics = await import('../src/sim/physics.ts');
const spot = flatSpots(await import('../src/sim/terrain.ts'), await import('../src/sim/propColliders.ts')).macadam;

const RIDE_EVENTS = ['bump', 'speeding', 'horn', 'skid', 'near_piper', 'slow_cruise'];
const pools = Object.entries(DRIVER_LINES).flatMap(([who, { driving, passing }]) => [
  ...Object.entries(driving).map(([event, lines]) => [`${who} ${event}`, lines]),
  ...Object.entries(passing).map(([other, lines]) => [`${who} past ${other}`, lines]),
]);

test('U-078 every pool has lines enough, each said in one breath and found once only', () => {
  for (const { driving } of Object.values(DRIVER_LINES)) for (const event of RIDE_EVENTS) assert.ok(driving[event]?.length, event);
  for (const [name, lines] of pools) {
    assert.ok(lines.length >= (/slow_cruise|past/.test(name) ? 12 : 4), `${name}: ${lines.length} lines`);
    for (const line of lines) assert.ok(line.length <= LONGEST_LINE, `${name}: ${line.length} characters: ${line}`);
  }
  const all = pools.flatMap(([, lines]) => lines);
  assert.equal(new Set(all).size, all.length);
});

test('U-078 Miss Upperlip uses no contractions, and nobody names a hotel or a place of 1914 Oamaru', () => {
  for (const [name, lines] of pools)
    for (const line of lines) {
      if (name.startsWith('upperlip')) assert.doesNotMatch(line, /n’t|’ll|’re|’ve|\bI’m\b|\b(it|he|she|that|there)’s\b/i, line);
      assert.doesNotMatch(line, /Criterion|Star and Garter|Kurow|Greer|Collett|\bpub\b/i, line);
    }
});

test('U-078 a line never comes twice running, and the two speak of each other only', () => {
  forgetLines();
  for (const say of [(n) => drivingLine('archie', 'drift', n), (n) => passingLine('archie', 'upperlip', n), (n) => passingLine('upperlip', 'archie', n >> 1)]) {
    let last = null;
    for (let n = 0; n < 60; n++) {
      const line = say(n);
      assert.ok(line && line !== last, line);
      last = line;
    }
  }
  assert.equal(passingLine('archie', 'archie', 0), null);
  assert.equal(drivingLine('upperlip', 'drift', 0), null, 'her car does not wander');
});

test('U-078 one line for one pass: not when parked, again only after going away', () => {
  const watch = createPassWatch();
  assert.equal(watch.due(PASS_AGAIN_M + 1, 5), false);
  assert.equal(watch.due(PASS_WITHIN_M - 1, 0.2), false, 'parked beside them');
  assert.equal(watch.due(PASS_WITHIN_M - 1, 5), true);
  assert.equal(watch.due(PASS_WITHIN_M - 2, 5), true, 'still due while somebody else speaks');
  assert.equal(watch.due(PASS_AGAIN_M - 1, 5), true, 'and until out of earshot');
  watch.spoken();
  assert.equal(watch.due(PASS_WITHIN_M - 3, 5), false);
  assert.equal(watch.due(PASS_AGAIN_M - 1, 5), false, 'not far enough away');
  assert.equal(watch.due(PASS_WITHIN_M - 1, 5), false);
  watch.due(PASS_AGAIN_M + 1, 5);
  assert.equal(watch.due(PASS_WITHIN_M - 1, -5), true, 'backwards is a pass too');
});

const FREE = { trialMode: 'pre-race', lesson: false };
/** How far to the side of a straight line the car gets, metres, with `answer(offM, headRad)` as the player's steering a third of a second late. */
function strays(mph, secs, startAt, answer = () => 0) {
  const LATE = Math.round(0.33 / DT);
  let [off, head, furthest] = [0, 0, 0];
  const seen = [];
  slide(physics, {
    spot, mph, secs,
    controls: (t, car) => {
      const speed = Math.hypot(car.vx, car.vz);
      head = Math.atan2(Math.sin(Math.atan2(car.vx, car.vz) - spot.yaw), Math.cos(Math.atan2(car.vx, car.vz) - spot.yaw));
      off += speed * Math.sin(head) * DT;
      furthest = Math.max(furthest, Math.abs(off));
      seen.push([off, head]);
      const [o, h] = seen[Math.max(0, seen.length - 1 - LATE)];
      return { steer: Math.max(-1, Math.min(1, answer(o, h) + wander(WANDERING, startAt + t, speed, FREE))), throttleInput: speed * MPH < mph ? 0.6 : 0 };
    },
  });
  return furthest;
}
const STARTS = [0, 3, 7, 12, 18, 25];

test('U-078 left alone the car wanders where one sees it, but not off the road before one can answer', () => {
  for (const mph of [12, 18, 25]) {
    const inFour = STARTS.map((s) => strays(mph, 4, s));
    if (process.env.SHOW) console.log(mph, 'mph, after 4 s:', inFour.map((m) => m.toFixed(2)).join(' '));
    assert.ok(Math.max(...inFour) > 0.4, `${mph} mph: ${Math.max(...inFour).toFixed(2)} m, nobody would notice`);
    assert.ok(Math.max(...inFour) < 2.5, `${mph} mph: ${Math.max(...inFour).toFixed(2)} m`);
  }
});

test('U-078 a player who steers a third of a second late keeps him within half a metre', () => {
  // A positive heading is to the left (+X); steering to the right is positive.
  const player = (off, head) => 0.05 * off + 0.6 * head;
  for (const mph of [12, 18, 25]) {
    const held = STARTS.map((s) => strays(mph, 20, s, player));
    if (process.env.SHOW) console.log(mph, 'mph, steered:', held.map((m) => m.toFixed(2)).join(' '));
    assert.ok(Math.max(...held) < 0.5, `${mph} mph: ${Math.max(...held).toFixed(2)} m`);
  }
});

test('U-078 no wander in the Race, in the lesson, standing still, or for anybody else', () => {
  for (let t = 0; t < 30; t += 0.37) {
    assert.equal(wander(WANDERING, t, 8, { ...FREE, trialMode: 'race' }), 0);
    assert.equal(wander(WANDERING, t, 8, { ...FREE, lesson: true }), 0);
    assert.equal(Math.abs(wander(WANDERING, t, 0, FREE)), 0);
    assert.equal(wander(undefined, t, 8, FREE), 0);
    assert.ok(Math.abs(wander(WANDERING, t, 30, FREE)) <= WANDERING.reach);
  }
  assert.ok(Array.from({ length: 300 }, (_, i) => wander(WANDERING, i / 10, 8, FREE)).some((s) => hasWandered(WANDERING, s)), 'he never gets to explain');
});

test('U-078 a driver speaks of what happened first, then of a wander, then of nothing, and never without a pause', () => {
  const now = (more) => talkEvent({ silentSec: 60, happened: null, wandered: false, rolling: true, ...more });
  assert.equal(now({ happened: 'bump', wandered: true }), 'bump');
  assert.equal(now({ wandered: true }), 'drift');
  assert.equal(now({}), 'slow_cruise');
  assert.equal(now({ rolling: false }), null);
  assert.equal(now({ silentSec: TALK_PAUSE_SEC.event - 1, happened: 'bump', wandered: true }), null);
  assert.equal(now({ silentSec: TALK_PAUSE_SEC.drift - 1, wandered: true }), null);
});

test('U-078 everybody who talks at the wheel is in the cast with lines, and only Archie wanders', async () => {
  const { COMPANY } = await import('../src/sim/roster.ts');
  const atWheel = COMPANY.filter((row) => row.drives); // finished or not: their lines are ready either way
  const talkers = atWheel.filter((row) => row.drives.talks);
  assert.deepEqual(talkers.map((row) => row.drives.talks).sort(), Object.keys(DRIVER_LINES).sort());
  assert.deepEqual(atWheel.filter((row) => row.drives.manner).map((row) => row.id), ['archie']);
});
