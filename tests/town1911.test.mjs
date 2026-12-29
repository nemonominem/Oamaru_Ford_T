// The town of 1911 behind ?town=1911 (plans/town-layout/PLAN.md, step 3a): its streets lie where the plan has them, and the town of now is untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townFrom } from '../src/sim/town.ts';
import { roads1911, walks1911, CIRCUIT_1911 } from '../src/sim/town1911.ts';
import { ROAD_RIBBON_SPECS, FOOTPATH_RECTS, CIRCUIT_LOOP_POINTS } from '../src/sim/terrain.ts';
import { groundHas, worldX, worldZ } from '../src/sim/streetFrame.ts';
import { PLAN_STREETS, toGame } from '../src/sim/townPlan.ts';

const roads = roads1911(ROAD_RIBBON_SPECS);
const walks = walks1911(FOOTPATH_RECTS);

test('the town of now is what the game shows unless 1911 is asked for', () => {
  assert.equal(townFrom('', undefined), 'now');
  assert.equal(townFrom('?town=old', undefined), 'now');
  assert.equal(townFrom('?qa=1&town=1911', undefined), '1911');
  assert.equal(townFrom('', '1911'), '1911');
});

test('the town of now keeps its roads, footpaths and circuit', () => {
  assert.ok(ROAD_RIBBON_SPECS.some((r) => r.id === 'north-civic'));
  assert.deepEqual(CIRCUIT_LOOP_POINTS.at(-1), [-104, -148]);
  assert.equal(CIRCUIT_1911.length, CIRCUIT_LOOP_POINTS.length);
  assert.ok(!FOOTPATH_RECTS.some((w) => w.frame && w.zMin < -200));
});

test('every street of the plan north of Itchen Street is a road along its whole line', () => {
  for (const s of PLAN_STREETS.filter((p) => p.part === 'thames')) {
    for (let i = 1; i < s.line.length; i++) for (const t of [0.02, 0.5, 0.98]) {
      const at = toGame(s.part, s.line[i - 1][0] + (s.line[i][0] - s.line[i - 1][0]) * t, s.line[i - 1][1] + (s.line[i][1] - s.line[i - 1][1]) * t);
      assert.ok(roads.some((r) => groundHas(r, at.x, at.z)), `${s.id}, piece ${i}, at ${t}: no road at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
    }
  }
});

test('every street of the plan south of Itchen Street is a road along its whole line (3a-2 slice 2)', () => {
  for (const s of PLAN_STREETS.filter((p) => p.part === 'old')) {
    for (let i = 1; i < s.line.length; i++) for (const t of [0.02, 0.5, 0.98]) {
      const at = toGame(s.part, s.line[i - 1][0] + (s.line[i][0] - s.line[i - 1][0]) * t, s.line[i - 1][1] + (s.line[i][1] - s.line[i - 1][1]) * t);
      assert.ok(roads.some((r) => groundHas(r, at.x, at.z)), `${s.id}, piece ${i}, at ${t}: no road at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
    }
  }
});

test('no footpath lies on a road of the plan, and every road has its own name', () => {
  assert.equal(new Set(roads.map((r) => r.id)).size, roads.length);
  for (const w of walks.filter((p) => p.frame)) for (let z = w.zMin + 0.5; z < w.zMax; z += 2) {
    const x = (w.xMin + w.xMax) / 2;
    const at = { x: worldX(w.frame, x, z), z: worldZ(w.frame, x, z) };
    const on = roads.find((r) => groundHas(r, at.x, at.z));
    assert.ok(!on, `a footpath lies on ${on?.id} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
  }
});
