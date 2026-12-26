// C-206: the man who sits, for vehicles: the file is what its spec builds, he has two heads of which one is worn, no hair on his neck and no
// skin through his collar, and he stays himself with distance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { seatedFrom } from '../tools/assets/seatedBodies/build.mjs';
import { BONE } from '../src/sim/people/builds.ts';
import { BODY_PARTS } from '../src/sim/people/generatedBody.ts';

const spec = JSON.parse(readFileSync(new URL('../tools/assets/specs/seated-man-1914.json', import.meta.url), 'utf8'));
const built = Object.fromEntries(await seatedFrom(spec));
const { scene } = await loadGlb('public/models/seated-man-1914.glb');

test('C-206: the file is what its spec builds now: rebuild with npx tsx tools/assets/seatedBodies/build.mjs', () => {
  assert.deepEqual(Object.keys(built), ['body', 'head-gentleman', 'head-worker']);
  for (const [name, now] of Object.entries(built)) {
    const mesh = scene.getObjectByName(name);
    assert.ok(mesh, name);
    assert.equal(mesh.geometry.index.count, now.indices.length, name);
    const is = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
    const want = new THREE.Box3().setFromArray(now.positions);
    assert.ok(is.min.distanceTo(want.min) < 2e-3 && is.max.distanceTo(want.max) < 2e-3, `${name}: ${is.min.toArray()} ${want.min.toArray()}`);
  }
});

test('C-206: no hair below the hairline behind, and the cut edge of the neck lies inside the collar', () => {
  for (const name of ['head-gentleman', 'head-worker']) {
    const b = built[name];
    const joint = [0, 1, 2].map((c) => b.rest[BONE.head * 3 + c]);
    const collar = [];
    for (let i = 0; i < b.parts.length; i++) {
      const [x, y, z] = [0, 1, 2].map((c) => b.positions[i * 3 + c] - joint[c]);
      const part = BODY_PARTS[b.parts[i]];
      if (part === 'hair') assert.ok(z > 0 || y > -0.004, `${name}: hair ${y.toFixed(3)} below the joint behind`);
      if (part === 'skin' && y < -0.056 && z < -0.02) assert.ok(Math.hypot(x / 0.06, (z + 0.008) / 0.065) < 1, `${name}: skin through the collar at ${[x, y, z].map((v) => v.toFixed(3))}`);
      if (part === 'shirt') collar.push(y);
    }
    assert.ok(collar.length > 20, `${name} has no collar`);
  }
});
