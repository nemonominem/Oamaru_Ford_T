// Angus MacLeod's figure (src/sim/piperFigure.ts, C-182): the clip that goes with what he does, his place on the shared skeleton, his lighter shapes, and
// that he plays: both fists on the chanter, the blowpipe at his lips, on the march too; on the ground he lies on it, plaid and all.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';

const { createPiperFigure } = await import('../src/sim/piperFigure.ts');
const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');

const load = async (id) => {
  const gltf = await loadGlb(`public/models/${id}.glb`);
  return { scene: gltf.scene, animations: gltf.animations };
};
async function make(loader = load) {
  const group = new THREE.Group();
  const standIn = new THREE.Group();
  group.add(standIn);
  const shared = createSharedSkeleton();
  const skins = [];
  const figure = createPiperFigure({ group, shared, skins, load: loader });
  for (let i = 0; i < 400 && loader === load && !figure.report().skinned; i++) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 0));
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.5, 4);
  /** `n` frames of him doing `state` at a speed. */
  const go = (state, mps, n = 60, each = () => {}) => {
    for (let i = 0; i < n; i++) {
      figure.move(1 / 60, mps / 60, state);
      group.position.z += mps / 60;
      group.updateMatrixWorld(true);
      figure.drawFrame(camera);
      group.updateMatrixWorld(true);
      each(i);
    }
    return figure.report().clip;
  };
  const bone = (name) => {
    let found = null;
    group.traverse((o) => { if (o.isBone && o.name === name) found = o; });
    return found;
  };
  return { group, standIn, skins, shared, figure, go, bone };
}
const at = (o) => o.getWorldPosition(new THREE.Vector3());

test('what he does says which clip he wears', async () => {
  const { figure, go, standIn } = await make();
  assert.ok(figure.report().skinned);
  assert.equal(standIn.visible, false);
  assert.equal(go('playing', 0), 'idle');
  assert.equal(go('playing', 0.9), 'walk');
  assert.equal(go('fleeing', 4.8), 'run');
  assert.equal(go('down', 0), 'down');
  assert.equal(go('playing', 0), 'idle');
});

test('without his model the stand-in stays', async () => {
  const { figure, go, standIn } = await make(() => Promise.reject(new Error('no file')));
  go('playing', 0.9, 5);
  assert.equal(figure.report().skinned, false);
  assert.equal(standIn.visible, true);
});

test('one mesh on the shared skeleton, lighter with distance, his shadow without a picture', async () => {
  const { skins, shared } = await make();
  assert.equal(skins.length, 1);
  const { mesh, shapes } = skins[0];
  assert.equal(mesh.skeleton, shared.skeleton);
  const tris = shapes.map((g) => (Number.isFinite(g.drawRange.count) ? g.drawRange.count : g.index.count) / 3);
  assert.equal(tris.length, DRAW_RULES.skinTiers.length + 1);
  const most = [8400, 5000, 2600, 1300, 800, 500]; // the first is `maxTriangles` of his spec, with the rounder elbows (C-195)
  tris.forEach((n, i) => assert.ok(n <= most[i], `shape ${i} has ${n} triangles, at most ${most[i]}`));
  assert.ok(!mesh.customDepthMaterial?.map);
});

test('the pipes stay in both fists and at his lips while he plays, standing and marching', async () => {
  const { go, bone } = await make();
  const inHead = (p) => bone('head').worldToLocal(p.clone());
  /** The far end of the blowpipe, given in the frame of its bone, is learned from the standing figure. */
  go('playing', 0, 30);
  const own = (name, of) => bone(of).worldToLocal(at(bone(name)));
  const hands = { hand_L: own('hand_L', 'chanter'), hand_R: own('hand_R', 'chanter') };
  const lips = new THREE.Vector3(0.01, 1.55, 0.13);
  const pipeEnd = bone('blowpipe').worldToLocal(lips.clone());
  const mouth = inHead(lips);
  let slip = 0, off = 0;
  const watch = () => {
    for (const [name, rest] of Object.entries(hands)) slip = Math.max(slip, own(name, 'chanter').distanceTo(rest));
    off = Math.max(off, inHead(bone('blowpipe').localToWorld(pipeEnd.clone())).distanceTo(mouth));
  };
  go('playing', 0, 240, watch);
  go('playing', 0.9, 60);
  go('playing', 0.9, 180, watch);
  assert.ok(slip < 0.03, `a hand slips ${(slip * 1000).toFixed(0)} mm along the chanter`);
  assert.ok(off < 0.03, `the blowpipe leaves his mouth by ${(off * 1000).toFixed(0)} mm`);
});

test('knocked over he lies on the ground, no more than a tassel of the plaid in it', async () => {
  const { group, go, skins } = await make();
  go('down', 0, 120);
  const { mesh } = skins[0];
  mesh.skeleton.update();
  const v = new THREE.Vector3();
  let low = Infinity, high = -Infinity;
  const index = mesh.geometry.index;
  for (let i = 0; i < index.count; i++) {
    mesh.getVertexPosition(index.getX(i), v).applyMatrix4(mesh.matrixWorld);
    low = Math.min(low, v.y - group.position.y);
    high = Math.max(high, v.y - group.position.y);
  }
  assert.ok(low > -0.06 && low < 0.02, `lowest place at ${low.toFixed(3)} m`);
  assert.ok(high < 1.1, `highest place at ${high.toFixed(2)} m`);
});

test('his plaid hangs from the shoulder, on the run too, and its sash stays on him', async () => {
  const { group, go, skins } = await make();
  const { mesh } = skins[0];
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const share = (n, of) => [0, 1, 2, 3].reduce((sum, k) => sum + (names[skinIndex.getComponent(n, k)].startsWith(of) ? skinWeight.getComponent(n, k) : 0), 0);
  const corners = [...new Set(mesh.geometry.index.array)];
  const hanging = corners.filter((n) => share(n, 'plaid') > 0.5);
  const sash = corners.filter((n) => share(n, 'plaid') > 0 && share(n, 'plaid') < 0.02 && share(n, 'chest') < 0.985);
  assert.ok(hanging.length > 100 && sash.length > 40, `${hanging.length} corners hang, ${sash.length} go round him`);
  const v = new THREE.Vector3();
  const reach = (some, to) => some.forEach((n) => to(group.worldToLocal(mesh.getVertexPosition(n, v).applyMatrix4(mesh.matrixWorld))));
  let out = 0, behind = 0, away = 0;
  const watch = (i) => {
    if (i % 4) return;
    mesh.skeleton.update();
    reach(hanging, (p) => { out = Math.max(out, p.x); behind = Math.max(behind, -p.z); });
    reach(sash, (p) => { away = Math.max(away, Math.hypot(p.x, p.z)); });
  };
  go('playing', 0, 40);
  go('playing', 0, 40, watch);
  assert.ok(out < 0.36 && behind < 0.36, `standing: ${out.toFixed(2)} m to his left, ${behind.toFixed(2)} m behind him`);
  go('fleeing', 4.8, 40);
  go('fleeing', 4.8, 60, watch);
  assert.ok(out < 0.5 && behind < 0.75, `running: ${out.toFixed(2)} m to his left, ${behind.toFixed(2)} m behind him`);
  assert.ok(away < 0.36, `the sash is ${away.toFixed(2)} m from the middle of him`);
  console.log(`# out ${out.toFixed(2)} behind ${behind.toFixed(2)} sash ${away.toFixed(2)}`);
});

test('he has his plaid on in the cold and in bad weather, and takes it off on a warm day when nobody looks', async () => {
  const { group, figure, skins } = await make();
  const { mesh, shapes } = skins[0];
  const seen = () => shapes.map((g) => g.drawRange.count / 3);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const look = (weather, temperatureC, { autoWeather = false, away = false } = {}) => {
    camera.position.set(0, 1.5, 4);
    camera.rotation.y = away ? Math.PI : 0;
    figure.drawFrame(camera, { weather, temperatureC, autoWeather });
    return figure.report().plaid;
  };
  assert.equal(look('sunny', 8), true);
  const dressed = seen();
  assert.equal(look('sunny', 20), false);
  const bare = seen();
  dressed.forEach((n, i) => assert.ok(bare[i] < n, `shape ${i} loses nothing without the plaid`));
  const names = mesh.skeleton.bones.map((b) => b.name);
  for (const { index, drawRange, attributes } of shapes) {
    for (let i = 0; i < drawRange.count; i++) {
      const n = index.getX(i);
      for (let k = 0; k < 4; k++) assert.ok(!(attributes.skinWeight.getComponent(n, k) > 0 && names[attributes.skinIndex.getComponent(n, k)].startsWith('plaid')), 'a piece of the plaid is left');
    }
  }
  assert.equal(look('sunny', 15), false, 'between the two temperatures nothing changes');
  assert.equal(look('rainy', 18), true);
  assert.equal(look('cloudy', 15), true);
  assert.equal(look('sunny', 20, { autoWeather: true }), true, 'he is being looked at');
  assert.equal(look('sunny', 20, { autoWeather: true, away: true }), false);
  assert.ok(group);
});
