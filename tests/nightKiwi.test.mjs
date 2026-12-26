// The kiwi of a Pre-Race night (src/sim/nightKiwi.ts, animalFigures.ts, tools/assets/builders/organic_bird.py): it walks, feels about in the
// ground with its bill, and runs from the car.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { KIWI_IN_LAMPS, KIWI_WAYS, NIGHT_KIWI, kiwiInLamps } = await import('../src/sim/nightKiwi.ts');
const { createAnimalFigures } = await import('../src/sim/animalFigures.ts');
const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { readGait } = await import('../src/sim/gait.ts');

const load = async (id) => {
  const gltf = await loadGlb(`public/models/${id}.glb`);
  gltf.scene.traverse((o) => o.isSkinnedMesh && (o.material.map ??= new THREE.Texture()));
  return { scene: gltf.scene, animations: gltf.animations };
};
const p = () => new THREE.Group();

test('it probes when it stands, walks at its own pace and runs from the car', async () => {
  const shared = createSharedSkeleton();
  const model = load(NIGHT_KIWI.model);
  const figures = createAnimalFigures({ shared, skins: [], load: () => model });
  const kiwi = figures.add(NIGHT_KIWI, { group: p(), headPivot: p(), tailPivot: p(), legPivots: [], kneePivots: [] });
  kiwi.bring();
  for (let i = 0; i < 400 && !figures.report()[0].skinned; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(figures.report()[0].skinned);
  const camera = new THREE.PerspectiveCamera();
  const go = (mps, ticks) => {
    for (let k = 0; k < ticks; k++) {
      kiwi.move(1 / 60, mps / 60);
      figures.drawFrame(camera);
    }
    return figures.report()[0].clip;
  };
  assert.equal(go(0, 30), 'probe');
  assert.equal(go(KIWI_WAYS.walkMps, 30), 'walk');
  assert.equal(go(KIWI_WAYS.dodgeMps, 20), 'run');
  figures.dispose();
  shared.dispose();
});

test('probing, the bill comes down to the ground and not through it; walking, a foot on the ground stays there', async () => {
  const { scene, animations } = await load(NIGHT_KIWI.model);
  const gait = readGait(scene);
  const mixer = new THREE.AnimationMixer(scene);
  let skin;
  scene.traverse((o) => o.isSkinnedMesh && (skin = o));
  const at = new THREE.Vector3();
  const lowestAhead = () => {
    const all = Array.from({ length: skin.geometry.attributes.position.count }, (_, i) => skin.getVertexPosition(i, at).applyMatrix4(skin.matrixWorld).clone());
    const front = Math.max(...all.map((v) => v.z));
    return Math.min(...all.filter((v) => v.z > front - 0.03).map((v) => v.y));
  };
  const probe = animations.find((a) => a.name === 'probe');
  const probing = mixer.clipAction(probe).play();
  const bill = [];
  for (let k = 0; k < 24; k++) {
    probing.time = (k / 24) * probe.duration;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    bill.push(lowestAhead());
  }
  assert.ok(Math.min(...bill) < 0.02 && Math.min(...bill) > -0.02, `bill down to ${Math.min(...bill)}`);
  assert.ok(Math.max(...bill) > 0.03, `bill up to ${Math.max(...bill)}`);
  probing.stop();

  const walk = animations.find((a) => a.name === 'walk');
  const walking = mixer.clipAction(walk).play();
  for (const [side, start] of [['L', 0], ['R', 0.5]]) {
    const foot = scene.getObjectByName(`leg_${side}_foot`);
    const [early, late] = [0.1, 0.6].map((share) => {
      walking.time = ((start + share * gait.walk.duty) % 1) * walk.duration;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      return foot.getWorldPosition(new THREE.Vector3());
    });
    assert.ok(Math.abs(early.z - late.z - 0.5 * gait.walk.duty * gait.walk.strideM) < 0.004, side);
    assert.ok(Math.abs(early.y - late.y) < 0.003, side);
  }
});

test('the driver can make it out: more light where the lamps point, none by the car, behind it or far off, and never a jump', () => {
  assert.equal(kiwiInLamps(24, 1), KIWI_IN_LAMPS.times);
  assert.equal(kiwiInLamps(14.5, 1), KIWI_IN_LAMPS.times);
  for (const [m, ahead] of [[4, 1], [60, 1], [20, 0], [20, -1]]) assert.equal(kiwiInLamps(m, ahead), 1);
  for (let m = 0; m < 60; m += 0.1) assert.ok(Math.abs(kiwiInLamps(m + 0.1, 1) - kiwiInLamps(m, 1)) < 0.2);
});
