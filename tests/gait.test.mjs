// P-14 gait: walks are driven by distance (src/sim/gait.ts) and every built walk clip carries the stride it was
// built with, plus the build's own measurement that its planted feet stay on their ground path
// (tools/assets/builders/organic_quadruped.py _check_planted).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { walkClipAdvance, readGait } from '../src/sim/gait.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const specDir = join(ROOT, 'tools/assets/specs');

function readGlbJson(path) {
  const buf = readFileSync(path);
  const n = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + n).toString('utf8'));
}

test('walk clip advances one cycle per stride, scaled, both ways', () => {
  assert.equal(walkClipAdvance(1.2, 1.2, 1.5), 1.5);
  assert.equal(walkClipAdvance(0.6, 1.2, 1.5), 0.75);
  assert.equal(walkClipAdvance(1.2, 1.2, 1.5, 0.5), 3.0); // half-size model: twice the cycles for the same ground
  assert.equal(walkClipAdvance(-0.6, 1.2, 1.5), -0.75);
  assert.equal(walkClipAdvance(1, 0, 1.5), 0);
  assert.equal(walkClipAdvance(0, 1.2, 1.5), 0); // standing still: the clip does not run on
});

test('readGait finds the gait on any node and ignores bad data', () => {
  const tree = (nodes) => ({ traverse: (fn) => nodes.forEach((n) => fn(n)) });
  assert.equal(readGait(tree([{ userData: {} }])), null);
  assert.equal(readGait(tree([{ userData: { gait: { walk: { strideM: 0 } } } }])), null);
  const g = { walk: { strideM: 1.19, duty: 0.62 } };
  assert.deepEqual(readGait(tree([{ userData: {} }, { userData: { gait: g } }])), g);
});

const quadrupeds = readdirSync(specDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(specDir, f), 'utf8')))
  .filter((s) => s.builder === 'organic' && s.organic?.kind === 'quadruped');

for (const spec of quadrupeds) {
  test(`${spec.id}: walk clip carries its stride and planted feet stay put`, () => {
    const gltf = readGlbJson(join(ROOT, spec.output));
    assert.ok(gltf.animations.some((a) => a.name === 'walk'), 'has a walk clip');
    const gait = gltf.nodes.map((n) => n.extras?.gait).find(Boolean);
    assert.ok(gait, 'rig node carries extras.gait');
    const hw = spec.organic.withersHeight;
    // A walking stride is between half and one withers height for these builds (horse 1.19 m at 1.65 m).
    assert.ok(gait.walk.strideM > 0.5 * hw && gait.walk.strideM < 1.0 * hw, `stride ${gait.walk.strideM}`);
    assert.ok(gait.walk.duty > 0.5 && gait.walk.duty < 0.75, 'walk duty factor: more than two feet down');
    assert.ok(gait.walk.plantedErrM <= 0.01 * hw + 0.005, `planted foot error ${gait.walk.plantedErrM} m`);
    // The walk's rise and fall stays a walk's: under 4% of the withers height.
    assert.ok(gait.walk.bodyDropM < 0.04 * hw, `body drop ${gait.walk.bodyDropM} m`);
  });
}
