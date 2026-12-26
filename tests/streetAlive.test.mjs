// The street as a whole: people who chase the car do not stand in one another (C-186), and before a race the onlookers leave their places,
// walk along the footpath and come back (C-187).
import { withTraffic } from './trafficHarness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { getActiveWorldColliders } = await import('../src/sim/terrain.ts');
const { behindKerb } = await import('../src/sim/thamesStreet.ts');
const { courseCrowdX } = await import('../src/sim/raceCourse.ts');

const DT = 1 / 30;
const player = (x, z, mode) => ({
  x, z, yaw: 0, speedMps: 0, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'macadam', trialMode: mode, nightFactor: 0, lapCount: 0,
});
const run = (traffic, from, sec, car, each) => {
  for (let f = 0; f < sec / DT; f++) {
    traffic.beginFrame();
    traffic.update(DT, from + f * DT, 1, true, car);
    each?.(from + f * DT);
  }
};
const people = (traffic) => traffic.getPeopleAuditPoints().filter((p) => /^(walker|spectator|constable)/.test(p.id));

test('C-186: in the chase nobody stands in anybody else, where Gilles saw two people as one', async () => {
  await withTraffic((traffic) => {
    traffic.setTrialMode('pre-race');
    traffic.applyState({ ...traffic.captureState(), kiwiGrudgeActive: true });
    const at = behindKerb('east', -3.5);
    const car = player(at, 18, 'pre-race');
    run(traffic, 0, 12, car);
    let near = 0;
    run(traffic, 12, 6, car, () => {
      const there = people(traffic).filter((p) => Math.hypot(p.x - at, p.z - 18) < 12);
      near = Math.max(near, there.length);
      for (const [i, a] of there.entries()) for (const b of there.slice(i + 1)) {
        const m = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(m > 0.4, `${a.id} and ${b.id} are ${m.toFixed(2)} m apart`);
      }
    });
    assert.ok(near >= 4, `only ${near} came`);
  });
});

test('C-187: before a race many onlookers go for a walk, on foot and clear of the walls; for the race they are back at their places or at the rope', async () => {
  await withTraffic((traffic) => {
    traffic.setTrialMode('pre-race');
    const car = player(60, 60, 'pre-race');
    run(traffic, 0, 0.1, car);
    const home = new Map(people(traffic).filter((p) => p.id.startsWith('spectator')).map((p) => [p.id, p]));
    const last = new Map();
    const went = new Set();
    let mostAway = 0;
    const walls = getActiveWorldColliders('pre-race');
    const oneInAnother = new Map();
    run(traffic, 0.1, 150, car, () => {
      let away = 0;
      const all = people(traffic);
      for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (Math.abs(a.x - b.x) < 0.42 && Math.hypot(a.x - b.x, a.z - b.z) < 0.42) {
        const pair = `${a.id} and ${b.id}`;
        oneInAnother.set(pair, (oneInAnother.get(pair) ?? 0) + DT);
      }
      for (const p of people(traffic)) {
        const h = home.get(p.id);
        if (!h) continue;
        const was = last.get(p.id) ?? h;
        assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 2.3 * DT, `${p.id} jumps`);
        last.set(p.id, p);
        if (Math.hypot(p.x - h.x, p.z - h.z) < 1.5) continue;
        went.add(p.id);
        away++;
        for (const b of walls) assert.ok(p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ, `${p.id} in ${b.label}`);
      }
      mostAway = Math.max(mostAway, away);
    });
    // They may brush past each other on a full footpath, no more.
    for (const [pair, sec] of oneInAnother) assert.ok(sec < 2.5, `${pair} are one for ${sec.toFixed(1)} s`);
    assert.ok([...oneInAnother.values()].reduce((a, b) => a + b, 0) < 30);
    assert.ok(went.size >= 15, `${went.size} of ${home.size} went, at most ${mostAway} at once`);
    traffic.setTrialMode('race');
    const race = player(60, 60, 'race');
    run(traffic, 150, 16, race);
    for (const p of people(traffic)) {
      const h = home.get(p.id);
      if (!h || !went.has(p.id)) continue;
      // Those who watch along the course stand at its rope for the race (A-031), level with their old place.
      const atRope = ['west', 'east'].some((side) => Math.abs(p.x - courseCrowdX(side)) < 1.2) && Math.abs(p.z - h.z) < 0.3;
      assert.ok(atRope || Math.hypot(p.x - h.x, p.z - h.z) < 0.3, `${p.id} is not back: ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, home ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`);
    }
  });
});
