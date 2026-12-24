// Lines 50-61 of tests/sheepFlock.test.mjs, copied, against the real (or mutated) src/sim/sheepFlock.ts given as argv[2].
import assert from 'node:assert/strict';
const { SHEEP_SPOTS, sheepPose, SHEEP_GALLOP_FROM_MPS } = await import(process.argv[2]);
try {
  assert.equal(sheepPose(5.3, 0, 1, 'graze'), 'gallop');
  assert.equal(sheepPose(1.1, 0, 1, 'graze'), 'walk');
  assert.equal(sheepPose(1.5, 0, 1, 'walk'), 'walk');
  assert.equal(sheepPose(1.5, 0, 1, 'gallop'), 'gallop', 'no flicker on the line');
  assert.ok(SHEEP_GALLOP_FROM_MPS > 1.1, 'the walk home stays a walk');
  assert.equal(sheepPose(0, 1, 1, 'gallop'), 'idle', 'looks about after a fright');
  for (let t = 0; t < 60; t++) assert.equal(sheepPose(0, t, 11, 'idle', false), 'idle');
  const grazing = [];
  for (let t = 60; t < 240; t += 1) grazing.push(SHEEP_SPOTS.filter((_, i) => sheepPose(0, t + i * 7, i, 'graze') === 'graze').length);
  const mean = grazing.reduce((a, b) => a + b) / grazing.length / 11;
  assert.ok(mean > 0.6 && mean < 0.88, `share grazing ${mean.toFixed(2)}`);
  assert.ok(new Set(grazing).size > 2, 'heads do not go up together');
  console.log('PASS', 'share grazing', mean.toFixed(2), 'distinct counts', new Set(grazing).size);
} catch (e) { console.log('FAIL', e.message); }
