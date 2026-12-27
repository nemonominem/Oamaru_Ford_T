// The figure check (tools/assets/figureCheck/) on the committed models, posed by today's game code: what the build wrote in the
// manifest must still hold, so a change to a seat, a clip or a leg solver that tears somebody's clothes fails here without a rebuild.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { armProblems, checkFigure, wheelArmProblems } from '../tools/assets/figureCheck/check.mjs';
import { armBuild, foldedFaces, jointAngles, looks, pulledSkin } from '../tools/assets/figureCheck/measure.mjs';
import { FIGURES, withoutCanvas } from '../tools/assets/figureCheck/poses.mjs';
import { readLedger } from './ledgers.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (file) => JSON.parse(readFileSync(ROOT + file, 'utf8'));
const { assets } = read('tools/assets/manifest.json');
const generated = readdirSync(`${ROOT}tools/assets/specs`)
  .map((f) => read(`tools/assets/specs/${f}`))
  .filter((s) => s.builder === 'organic');

after(withoutCanvas());

/** A closed box, its bones named by the caller; `without` leaves faces out. */
function box({ without = [], move = (p) => p } = {}) {
  const corners = [];
  for (const x of [0, 0.2]) for (const y of [0, 0.2]) for (const z of [0, 0.2]) corners.push([x, y, z]);
  const quads = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const index = quads.flatMap(([a, b, c, d], i) => (without.includes(i) ? [] : [a, b, c, a, c, d]));
  return { rest: Float64Array.from(corners.flat()), posed: Float64Array.from(corners.flatMap((p) => move(p))), index, bone: () => 'box', joints: {}, scale: 1 };
}

test('the measures find a hole, a pulled seam, a crumpled face and a knee that bends the wrong way, and nothing on a sound box', () => {
  const sound = box();
  assert.ok(looks(sound).inside.cm2 < 1, 'a pixel or two along an edge at most');
  assert.deepEqual([looks(sound).crumpled.cm2, pulledSkin(sound).m, foldedFaces(sound).size], [0, 0, 0]);
  assert.ok(looks(box({ without: [3] })).inside.cm2 > 300, 'a box without its lid shows its inside');
  assert.ok(Math.abs(pulledSkin(box({ move: ([x, y, z]) => [x, y > 0.1 ? y + 0.3 : y, z] })).m - 0.3) < 0.02);
  const doubled = box({ move: ([x, y, z]) => (!x && y && z ? [0.18, 0.21, 0.02] : [x, y, z]) });
  assert.ok(foldedFaces(doubled).size > 0, 'a lid with one corner turned over to the other lies double');
  const knee = { bones: ['a', 'b', 'c'], folds: 1 };
  const leg = (z) => jointAngles({ a: [0, 1, 0], b: [0, 0.5, 0], c: [0, 0.1, z] }, { knee }).knee;
  assert.ok(leg(-0.4) > 40 && leg(0.4) < -40);
});

test('arms too long, with too long a forearm, or of two lengths are found', () => {
  const arms = (upper, fore, other = 0) => {
    const side = (more) => [[0, 1.42, 0], [0, 1.42 - upper, 0], [0, 1.42 - upper - fore - more, 0]];
    const joints = Object.fromEntries(['L', 'R'].flatMap((s, i) => ['upperarm', 'forearm', 'hand'].map((b, k) => [`${b}_${s}`, side(i * other)[k]])));
    return armProblems(armBuild({ rest: [0, 0, 0, 0, 1.78, 0], index: [0, 1], bone: () => 'head', restJoints: joints })).length;
  };
  assert.equal(arms(0.31, 0.25), 0);
  assert.equal(arms(0.3, 0.3), 1, 'an elbow halfway');
  assert.equal(arms(0.37, 0.29), 1, 'wrists too low');
  assert.equal(arms(0.31, 0.24, 0.02), 1, 'one arm longer');
});

test('U-078 a driver whose elbows fold too far, stand out sideways or lose their shape is found', () => {
  const his = { bend: 41, sideways: 22, forearm: 0.79, elbowKept: 0.96 }; // Gilles, accepted
  assert.deepEqual(wheelArmProblems(his), []);
  assert.equal(wheelArmProblems({ ...his, bend: 82, sideways: 42 }).length, 2, 'Archie as he was rejected');
  assert.equal(wheelArmProblems({ ...his, bend: 65, sideways: 35 }).length, 2, 'Miss Upperlip on the same day');
  assert.equal(wheelArmProblems({ ...his, forearm: 1.05 }).length, 1);
  assert.equal(wheelArmProblems({ ...his, elbowKept: 0.7 }).length, 1, 'pinched at the bend');
});

test('every generated figure is checked, and what is known to be wrong with it has a row in the ledger', () => {
  const ledger = readLedger('ISSUES.md');
  for (const spec of generated) {
    assert.ok(FIGURES[spec.id], `${spec.id}: no row in tools/assets/figureCheck/poses.mjs`);
    assert.ok(assets[spec.id].figureCheck, `${spec.id}: built without the figure check`);
    for (const row of spec.figureCheck?.known ?? []) {
      const issue = /^[UCG]-\d+/.exec(row.why)?.[0];
      assert.ok(issue && ledger.includes(`| ${issue} |`), `${spec.id}: "${row.why}" does not start with an open row of ISSUES.md`);
    }
  }
});

test('U-090 whoever stands has the trunk and head of the source model: only the seated shape is pressed for the car', () => {
  for (const spec of generated.filter((s) => FIGURES[s.id].kind === 'person')) {
    const { moved } = assets[spec.id].figureCheck;
    const allowed = (spec.figureCheck?.moved ?? []).flatMap((row) => row.bones);
    const pushed = Object.entries(moved).filter(([bone]) => !allowed.some((b) => bone.startsWith(b)));
    assert.ok(pushed.reduce((sum, [, cm2]) => sum + cm2, 0) <= 12, `${spec.id}: ${JSON.stringify(moved)} cm2 lie more than 2 cm forward or back of their place`);
  }
});

for (const spec of generated) {
  test(`${spec.id} in every pose of the game: nothing torn, crumpled or bent wrong that is not known`, async () => {
    const known = (spec.figureCheck?.known ?? []).flatMap((row) => row.poses);
    const poses = await checkFigure(spec.id);
    const { figureCheck } = assets[spec.id];
    assert.deepEqual(Object.keys(poses), Object.keys(figureCheck.poses), 'other poses than at the last build: rebuild the figure');
    for (const [name, pose] of Object.entries(poses)) {
      const waits = known.some((k) => name.startsWith(k));
      if (!waits) assert.deepEqual(pose.problems, [], name);
      assert.equal(figureCheck.poses[name].ok, pose.problems.length === 0, `${name}: the manifest says otherwise; rebuild the figure`);
    }
    for (const k of known) assert.ok(Object.entries(poses).some(([n, p]) => n.startsWith(k) && p.problems.length), `"${k}" is mended: take it out of the spec's figureCheck.known`);
    assert.equal(figureCheck.passed, Object.values(poses).every((p) => !p.problems.length));
  });
}
