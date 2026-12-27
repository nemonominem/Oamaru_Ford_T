// Sitting dogs (C-207): the breast stands out ahead of the fore legs no more than on the same dog standing (src/sim/quadrupedSit.ts).
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
const { breastAhead, easeSit } = await import('../src/sim/quadrupedSit.ts');

/** Edges between shoulder, breast and neck in the pose the model is in, m. A knob or a shelf at the shoulder shows as stretched ones. */
const shoulderEdges = (scene, skin) => {
  scene.updateMatrixWorld(true);
  skin.skeleton.update();
  const g = skin.geometry;
  const [index, weight] = [g.getAttribute('skinIndex'), g.getAttribute('skinWeight')];
  const near = new Set(skin.skeleton.bones.flatMap((b, i) => (/^(chest|neck1|front_[LR]_upper)$/.test(b.name) ? [i] : [])));
  const at = Array.from({ length: index.count }, (_, i) => skin.getVertexPosition(i, new THREE.Vector3()));
  const counts = Array.from({ length: index.count }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + (near.has(index.getComponent(i, k)) ? weight.getComponent(i, k) : 0), 0) > 0.9);
  const edges = [];
  for (let t = 0; t < g.index.count; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [g.index.getX(t + i), g.index.getX(t + j)])) if (counts[a] && counts[b]) edges.push(at[a].distanceTo(at[b]));
  return edges;
};

for (const model of ['dog-teddy', 'dog-bibi', 'dog-chloe', 'dog-lili', 'dog-satchi', 'dog-farm', 'cat-tabby'])
  test(`${model} sits with its breast over its fore legs, paws on the ground`, async () => {
    const { scene, animations } = await loadGlb(`public/models/${model}.glb`);
    let skin;
    scene.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
    scene.updateMatrixWorld(true);
    const standing = breastAhead(scene, skin);
    const rest = shoulderEdges(scene, skin);
    const own = animations.find((a) => a.name === 'sitUp');
    const pose = (clip) => {
      const mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(clip).play();
      mixer.setTime(0);
      const [ahead, paw] = [breastAhead(scene, skin), scene.getObjectByName('front_L_pastern').getWorldPosition(new THREE.Vector3())];
      // Mean of how much each edge differs from the standing dog, as a share of its length.
      const pulled = shoulderEdges(scene, skin).reduce((sum, e, i) => sum + Math.abs(e - rest[i]), 0) / rest.reduce((a, b) => a + b, 0);
      mixer.stopAllAction();
      scene.updateMatrixWorld(true);
      return { ahead, paw, pulled };
    };
    const before = pose(own);
    const after = pose(easeSit(scene, skin, own));
    console.log(`# ${model}: standing ${standing.toFixed(3)}, sitting ${before.ahead.toFixed(3)} -> ${after.ahead.toFixed(3)} m; shoulder skin pulled ${(before.pulled * 100).toFixed(1)} -> ${(after.pulled * 100).toFixed(1)} %`);
    assert.ok(after.ahead < standing + 0.015, `breast ${after.ahead.toFixed(3)} m ahead of the fore legs, ${standing.toFixed(3)} standing`);
    assert.ok(after.pulled <= before.pulled + 1e-6, 'the shoulders are pulled out of shape no more than before');
    assert.ok(Math.abs(after.paw.y - before.paw.y) < 0.001, 'the paws stay on the ground');
    assert.ok(Math.abs(breastAhead(scene, skin) - standing) < 1e-6, 'the shared model is left as it was');
  });
