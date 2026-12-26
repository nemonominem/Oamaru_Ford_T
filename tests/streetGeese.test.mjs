// The town's geese (src/sim/streetGeese.ts, animalFigures.ts, tools/assets/builders/organic_bird.py): one model for all; they stand, waddle
// and run with their wings out, on feet that stay where they are put.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { GOOSE_SPOTS, GOOSE_WAYS, RACE_GOOSE } = await import('../src/sim/streetGeese.ts');
const { createAnimalFigures } = await import('../src/sim/animalFigures.ts');
const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { readGait } = await import('../src/sim/gait.ts');

const load = async (id) => {
  const gltf = await loadGlb(`public/models/${id}.glb`);
  // Node has no pictures: a texture without one stands in, so that the figure is treated as one that has a picture.
  gltf.scene.traverse((o) => o.isSkinnedMesh && (o.material.map ??= new THREE.Texture()));
  return { scene: gltf.scene, animations: gltf.animations };
};
const p = () => new THREE.Group();
const standIn = () => ({ group: p(), headPivot: p(), tailPivot: p(), legPivots: [], kneePivots: [] });

test('each goose starts on its own strip, and no two are alike', () => {
  for (const g of GOOSE_SPOTS) assert.ok(g.x >= g.minX && g.x <= g.maxX && g.z >= g.minZ && g.z <= g.maxZ, g.id);
  assert.equal(new Set(GOOSE_SPOTS.map((g) => g.look.scale)).size, GOOSE_SPOTS.length);
});

test('geese share one skeleton and one material, one draw call each; they stand, walk, run from a car, and the one in the Race beats its wings', async () => {
  const shared = createSharedSkeleton();
  const skins = [];
  const model = load('goose-grey');
  const figures = createAnimalFigures({ shared, skins, load: () => model });
  const looks = [...GOOSE_SPOTS.map((g) => g.look), RACE_GOOSE];
  const geese = looks.map((l) => figures.add(l, standIn()));
  for (let i = 0; i < 400 && figures.report().some((r) => !r.skinned); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(figures.report().every((r) => r.skinned));
  assert.equal(new Set(skins.map((s) => s.mesh.skeleton)).size, 1);
  assert.equal(new Set(skins.map((s) => s.mesh.material)).size, 1);
  for (const g of geese) {
    let meshes = 0;
    g.group.traverse((o) => (meshes += o.isMesh ? 1 : 0));
    assert.equal(meshes, 1);
  }
  const camera = new THREE.PerspectiveCamera();
  const go = (mps, ticks) => {
    for (let k = 0; k < ticks; k++) {
      geese.forEach((g) => g.move(1 / 60, mps / 60));
      figures.drawFrame(camera);
    }
    return figures.report().map((r) => r.clip);
  };
  assert.deepEqual(go(0, 30), looks.map((l) => l.rest));
  assert.ok(go(GOOSE_WAYS.walkMps, 20).every((c) => c === 'walk'));
  assert.ok(go(GOOSE_WAYS.runMps, 20).every((c) => c === 'run'));
  assert.equal(go(0, 30).at(-1), 'flap');
  figures.dispose();
  shared.dispose();
});

test('walking and running, a foot on the ground stays there; the wings are inside the bird until it runs', async () => {
  const { scene, animations } = await load('goose-grey');
  const gait = readGait(scene);
  const mixer = new THREE.AnimationMixer(scene);
  const toes = new THREE.Vector3();
  let skin;
  scene.traverse((o) => o.isSkinnedMesh && (skin = o));
  const halfWidth = () => {
    let most = 0;
    for (let i = 0; i < skin.geometry.attributes.position.count; i++) most = Math.max(most, Math.abs(skin.getVertexPosition(i, toes).applyMatrix4(skin.matrixWorld).x));
    return most;
  };
  for (const name of ['walk', 'run']) {
    const clip = animations.find((a) => a.name === name);
    const action = mixer.clipAction(clip).play();
    for (const [side, start] of [['L', 0], ['R', 0.5]]) {
      const foot = scene.getObjectByName(`leg_${side}_foot`);
      // The toe tips, in the foot's own frame, from where they stand on the ground at mid stance.
      const at = (share) => {
        action.time = ((start + share * gait[name].duty) % 1) * clip.duration;
        mixer.update(0);
        scene.updateMatrixWorld(true);
        return foot.getWorldPosition(new THREE.Vector3());
      };
      const early = at(0.1);
      const late = at(0.6); // before the heel comes up
      assert.ok(Math.abs(early.z - late.z - 0.5 * gait[name].duty * gait[name].strideM) < 0.004, `${name} ${side}: ${early.z - late.z}`);
      assert.ok(Math.abs(early.y - late.y) < 0.003, `${name} ${side}`);
    }
    action.time = 0.13 * clip.duration;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    if (name === 'walk') assert.ok(halfWidth() < 0.2, 'closed wings do not show');
    else assert.ok(halfWidth() > 0.45, 'open wings do');
    action.stop();
  }
});

test('running with its wings out, its back stays level and the closed wings are drawn in', async () => {
  const { scene, animations } = await load('goose-grey');
  const mixer = new THREE.AnimationMixer(scene);
  let skin;
  scene.traverse((o) => o.isSkinnedMesh && (skin = o));
  const v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  // The rump: behind the legs, over the tail, and of the bird itself, not of the open wings that lie folded in it.
  const bones = skin.skeleton.bones.map((b) => b.name);
  const { position, skinIndex, skinWeight } = skin.geometry.attributes;
  const rump = [];
  for (let i = 0; i < position.count; i++) {
    const isWing = [0, 1, 2, 3].some((k) => skinWeight.getComponent(i, k) > 0.01 && bones[skinIndex.getComponent(i, k)].startsWith('wing'));
    skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
    if (!isWing && v.z < -0.12 && v.z > -0.3 && v.y > 0.27) rump.push(i);
  }
  const reach = () => {
    let [high, wide] = [0, 0];
    for (const i of rump) {
      skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
      high = Math.max(high, v.y);
      wide = Math.max(wide, Math.abs(v.x));
    }
    return { high, wide };
  };
  const still = reach();
  const clip = animations.find((a) => a.name === 'run');
  const action = mixer.clipAction(clip).play();
  for (let k = 0; k < 12; k++) {
    action.time = (k / 12) * clip.duration;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    assert.ok(reach().high < still.high + 0.04, `its back rises ${(reach().high - still.high).toFixed(3)} m`);
  }
  mixer.stopAllAction();
  const flap = animations.find((a) => a.name === 'flap');
  mixer.clipAction(flap).play().time = 0.45 * flap.duration;
  mixer.update(0);
  scene.updateMatrixWorld(true);
  assert.ok(reach().wide < still.wide * 0.93, `closed wings ${reach().wide.toFixed(3)} m out, ${still.wide.toFixed(3)} when they are all it has`);
});
