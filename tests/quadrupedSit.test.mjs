// Sitting dogs (C-207): the breast stands out ahead of the fore legs no more than on the same dog standing (src/sim/quadrupedSit.ts).
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
const { breastAhead, easeSit } = await import('../src/sim/quadrupedSit.ts');

for (const model of ['dog-teddy', 'dog-bibi', 'dog-chloe', 'dog-lili', 'dog-satchi', 'dog-farm', 'cat-tabby'])
  test(`${model} sits with its breast over its fore legs, paws on the ground`, async () => {
    const { scene, animations } = await loadGlb(`public/models/${model}.glb`);
    let skin;
    scene.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
    scene.updateMatrixWorld(true);
    const standing = breastAhead(scene, skin);
    const own = animations.find((a) => a.name === 'sitUp');
    const pose = (clip) => {
      const mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(clip).play();
      mixer.setTime(0);
      const [ahead, paw] = [breastAhead(scene, skin), scene.getObjectByName('front_L_pastern').getWorldPosition(new THREE.Vector3())];
      mixer.stopAllAction();
      scene.updateMatrixWorld(true);
      return { ahead, paw };
    };
    const before = pose(own);
    const after = pose(easeSit(scene, skin, own));
    console.log(`# ${model}: standing ${standing.toFixed(3)}, sitting ${before.ahead.toFixed(3)} -> ${after.ahead.toFixed(3)} m`);
    assert.ok(after.ahead < standing + 0.015, `breast ${after.ahead.toFixed(3)} m ahead of the fore legs, ${standing.toFixed(3)} standing`);
    assert.ok(Math.abs(after.paw.y - before.paw.y) < 0.001, 'the paws stay on the ground');
    assert.ok(Math.abs(breastAhead(scene, skin) - standing) < 1e-6, 'the shared model is left as it was');
  });
