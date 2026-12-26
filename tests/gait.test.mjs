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
    // The barrel between elbows and stifles moves as one piece (22 Dec: legs dragged the belly like jelly).
    assert.ok(gait.walk.barrelWobbleM <= 0.02 * hw, `barrel wobble ${gait.walk.barrelWobbleM} m`);
  });
}

test('code-built walkers: legs advance by distance, stop when the walker stops, cadence capped', async () => {
  const { pivotGaitPhase, pivotStrideM, PIVOT_GAITS } = await import('../src/sim/gait.ts');
  const g = PIVOT_GAITS.human;
  const stride = pivotStrideM(g);
  assert.ok(stride > 1.3 && stride < 1.8, `human stride ${stride}`); // two steps of an adult walk
  const w = {};
  const p0 = pivotGaitPhase(w, 0, 1 / 60, g, 1, 0.5);
  assert.equal(p0, 0.5, 'standing still: no leg motion');
  // One stride walked in 1 s, in 60 frames: exactly one cycle, whatever the frame split.
  let p = p0;
  for (let k = 0; k < 60; k++) p = pivotGaitPhase(w, stride / 60, 1 / 60, g);
  assert.ok(Math.abs(p - p0 - 2 * Math.PI) < 1e-9, 'one stride = one cycle');
  // Half the speed, same distance: same leg travel (the old clock-driven gait skated here).
  const v = {};
  let q = pivotGaitPhase(v, 0, 0, g, 1, 0);
  for (let k = 0; k < 120; k++) q = pivotGaitPhase(v, stride / 120, 1 / 60, g);
  assert.ok(Math.abs(q - 2 * Math.PI) < 1e-9);
  // A 10 m/s dash is capped at maxHz.
  const r = {};
  const r1 = pivotGaitPhase(r, 10 / 60, 1 / 60, g, 1, 0);
  assert.ok(Math.abs(r1 - (2 * Math.PI * g.maxHz) / 60) < 1e-9);
  // A half-size walker takes twice the cycles for the same ground.
  assert.ok(Math.abs(pivotStrideM(g, 0.5) - stride / 2) < 1e-12);
});

const walkers = readdirSync(specDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(specDir, f), 'utf8')))
  .filter((s) => s.organic?.strideM);

for (const spec of walkers) {
  test(`C-163 ${spec.id}: walking, a foot that is down stays where it is`, async () => {
    const THREE = await import('three');
    const { loadGlb } = await import('./loadGlb.mjs');
    const { attachSkinnedFigure } = await import('../src/sim/skinnedFigure.ts');
    const group = new THREE.Group();
    const headPivot = new THREE.Object3D();
    group.add(headPivot);
    const figure = attachSkinnedFigure({ group, headPivot }, await loadGlb(spec.output), 'idle', { offset: new THREE.Vector3(), scale: 1, layer: ['head'] });
    figure.walk(1e-6);
    figure.update(1); // past the change from standing to walking
    const STEPS = 64;
    const step = spec.organic.strideM / STEPS;
    const foot = { L: figure.root.getObjectByName('foot_L'), R: figure.root.getObjectByName('foot_R') };
    const at = new THREE.Vector3();
    const seen = [];
    for (let i = 0; i <= STEPS; i++) {
      group.position.z = i * step;
      if (i) figure.walk(step);
      figure.update(0);
      group.updateMatrixWorld(true);
      seen.push({ L: foot.L.getWorldPosition(at).clone(), R: foot.R.getWorldPosition(at).clone() });
    }
    // The ankle of a foot that lies flat keeps its resting height; one foot or the other always does.
    const flat = Math.min(...seen.map((s) => s.L.y));
    let flatSteps = 0;
    let slide = 0;
    for (let i = 1; i <= STEPS; i++)
      for (const side of ['L', 'R']) {
        const [a, b] = [seen[i - 1][side], seen[i][side]];
        if (Math.max(a.y, b.y) > flat + 0.001) continue; // higher, it rolls over heel or ball
        flatSteps++;
        slide = Math.max(slide, Math.abs(b.z - a.z));
      }
    assert.ok(flatSteps > STEPS * 0.4, `a foot lies flat in ${flatSteps} of ${2 * STEPS} steps`);
    assert.ok(slide < 0.05 * step, `a foot on the ground slides ${((100 * slide) / step).toFixed(0)}% of the way`);
    const travel = Math.max(...seen.map((s, i) => Math.abs(s.L.z - i * step))); // before and behind the body
    assert.ok(travel > 0.2 * spec.organic.strideM, 'the legs stand still');
  });
}
