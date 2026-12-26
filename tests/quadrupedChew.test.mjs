// Lying down to chew (U-087), measured on Teddy's own skin: src/sim/quadrupedChew.ts.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
const { makeChew } = await import('../src/sim/quadrupedChew.ts');
const { underTheNose } = await import('../src/sim/animalFigures.ts');

test('Teddy lies on his belly, elbows and paws on the ground, the ball between his paws', async () => {
  const { scene } = await loadGlb('public/models/dog-teddy.glb');
  let skin;
  scene.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
  scene.updateMatrixWorld(true);
  const mouth = underTheNose(skin);
  const head = scene.getObjectByName('head');
  const inHead = head.worldToLocal(mouth.clone());
  const clip = makeChew(scene, skin, mouth);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(scene.getObjectByName(n).matrixWorld);
  const v = new THREE.Vector3();
  let [least, most] = [Infinity, -Infinity];
  for (const t of [0, 0.5, 1, 1.6, 2.1, 3]) {
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    skin.skeleton.update();
    const ys = [];
    const box = new THREE.Box3();
    for (let i = 0; i < skin.geometry.getAttribute('position').count; i++) {
      skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
      ys.push(v.y);
      box.expandByPoint(v);
    }
    ys.sort((a, b) => a - b);
    if (t === 0) {
      console.log('# skin', box.min.toArray().map((n) => n.toFixed(3)), box.max.toArray().map((n) => n.toFixed(3)), 'under ground', ys.filter((y) => y < -0.02).length, 'of', ys.length);
      for (const n of ['front_L_upper', 'front_L_lower', 'front_L_cannon', 'front_L_pastern', 'hind_L_upper', 'hind_L_lower', 'hind_L_cannon', 'hind_L_pastern', 'neck1', 'head']) console.log('#', n, at(n).toArray().map((x) => x.toFixed(3)).join(' '));
    }
    assert.ok(ys[0] > -0.05 && ys.filter((y) => y < -0.02).length < 0.03 * ys.length, `skin ${ys[0].toFixed(3)} m under the ground`);
    assert.ok(box.max.y < 0.55, `${box.max.y.toFixed(2)} m high`);
    const ball = head.localToWorld(inHead.clone());
    least = Math.min(least, ball.y);
    most = Math.max(most, ball.y);
    const paws = (at('front_L_pastern').z + at('front_R_pastern').z) / 2;
    assert.ok(Math.abs(ball.z - paws) < 0.13, `the ball is at ${ball.z.toFixed(2)}, his paws at ${paws.toFixed(2)}`);
  }
  assert.ok(least > 0.02 && most < 0.12 && most - least > 0.008, `the ball from ${least.toFixed(3)} to ${most.toFixed(3)} m`);
  mixer.stopAllAction();
});
