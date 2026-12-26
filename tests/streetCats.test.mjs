// The town's cats (src/sim/streetCats.ts, animalFigures.ts): one model and one picture for all, a coat each; they walk, bound and sit.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { CAT_COATS, CAT_SPOTS, RACE_CAT } = await import('../src/sim/streetCats.ts');
const { createAnimalFigures } = await import('../src/sim/animalFigures.ts');
const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { GALLOPS, makeGallop } = await import('../src/sim/quadrupedGallop.ts');

const load = async (id) => {
  const gltf = await loadGlb(`public/models/${id}.glb`);
  // Node has no pictures: a texture without one stands in, so that the figure is treated as one that has a picture.
  gltf.scene.traverse((o) => o.isSkinnedMesh && (o.material.map ??= new THREE.Texture()));
  return { scene: gltf.scene, animations: gltf.animations };
};
const once = new Map();
const loadOnce = (id) => once.get(id) ?? once.set(id, load(id)).get(id);
const p = () => new THREE.Group();
const buildStandIn = () => ({ group: p(), headPivot: p(), tailPivot: p(), legPivots: [p(), p(), p(), p()], kneePivots: [] });
const looks = [...CAT_SPOTS.map((c) => c.look), RACE_CAT];

test('no two street cats wear the same coat, and each keeps to its own strip', () => {
  assert.equal(new Set(CAT_SPOTS.map((c) => c.look.coat)).size, CAT_SPOTS.length);
  assert.ok(Object.values(CAT_COATS).length >= CAT_SPOTS.length);
  for (const c of CAT_SPOTS) {
    assert.ok(c.x >= c.minX && c.x <= c.maxX && c.z >= c.minZ && c.z <= c.maxZ, c.id);
    assert.equal(c.look.rest, c.sit ? 'sitUp' : 'idle', c.id);
  }
});

test('all cats hang on one skeleton and share one picture; a coat is a material', async () => {
  const shared = createSharedSkeleton();
  const skins = [];
  const figures = createAnimalFigures({ shared, skins, load: loadOnce });
  const cats = looks.map((l) => figures.add(l, buildStandIn()));
  for (let i = 0; i < 400 && figures.report().some((r) => !r.skinned); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(figures.report().every((r) => r.skinned));
  assert.equal(new Set(skins.map((s) => s.mesh.skeleton)).size, 1);
  assert.equal(new Set(skins.map((s) => s.mesh.material.map)).size, 1);
  assert.equal(new Set(skins.map((s) => s.mesh.material)).size, new Set(looks.map((l) => l.coat)).size);
  skins.forEach((s, i) => assert.equal(s.mesh.material.color.getHex(), looks[i].coat));

  const camera = new THREE.PerspectiveCamera();
  const clipOf = (i) => figures.report()[i].clip;
  const go = (speed, frames) => {
    for (let k = 0; k < frames; k++) {
      cats.forEach((c) => c.move(1 / 60, speed / 60));
      figures.drawFrame(camera);
    }
  };
  go(0, 30);
  looks.forEach((l, i) => assert.equal(clipOf(i), l.rest ?? 'idle'));
  go(0.38, 10);
  assert.equal(clipOf(0), 'walk');
  go(3.3, 10);
  assert.equal(clipOf(0), 'gallop');
  go(1.3, 5);
  assert.equal(clipOf(0), 'gallop', 'it does not flicker between two gaits');
  go(0, 30);
  assert.equal(clipOf(0), 'sitUp', 'the danger over, it sits down again');
  figures.dispose();
  shared.dispose();
});

test('the cat bounds: paws on the ground, off it once a stride, and bearing paws swept back at the pace of the ground', async () => {
  const { scene } = await load('cat-tabby');
  const mixer = new THREE.AnimationMixer(scene);
  const { clip, strideM } = makeGallop(scene, GALLOPS.cat);
  mixer.clipAction(clip).play();
  const legs = ['front_L', 'front_R', 'hind_L', 'hind_R'].map((l) => scene.getObjectByName(`${l}_pastern`));
  const at = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  scene.updateMatrixWorld(true);
  const rest = legs.map((l) => at(l).y);
  const samples = [];
  for (let t = 0; t < 1; t += 0.02) {
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    samples.push(legs.map((l, i) => ({ up: at(l).y - rest[i], z: at(l).z })));
  }
  const low = samples.map((s) => Math.min(...s.map((l) => l.up)));
  assert.ok(Math.min(...low) > -0.006, `a paw sinks ${Math.min(...low).toFixed(3)} m`);
  assert.ok(Math.max(...low) > 0.015, 'off the ground once a stride');
  const back = [];
  for (let k = 1; k < samples.length; k++) for (let i = 0; i < 4; i++) {
    const v = (samples[k - 1][i].z - samples[k][i].z) / 0.02;
    if (samples[k][i].up < 0.006 && samples[k - 1][i].up < 0.006 && v > 0) back.push(v);
  }
  const mean = back.reduce((a, b) => a + b, 0) / back.length;
  assert.ok(Math.abs(mean - strideM) < 0.1, `bearing paws sweep back ${mean.toFixed(2)} m a stride, ${strideM.toFixed(2)} told`);
});
