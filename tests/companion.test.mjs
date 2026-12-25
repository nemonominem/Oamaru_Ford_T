// U-072: Gilles at the wheel and Amanda beside him: where she sits, what she says, and what the two cost to draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { COMPANION_LINES, companionSeat, pickCompanionLine } from '../src/sim/companion.ts';
import { CAR_SEATS, seatFigure } from '../src/sim/carSeats.ts';
import { cloneFigure } from '../src/sim/figureClone.ts';
import { attachSkinnedFigure } from '../src/sim/skinnedFigure.ts';
import { createRiderTiers } from '../src/sim/render/riderTiers.ts';
import { DRAW_RULES } from '../src/sim/render/drawBudget.ts';

const AMANDA = 'public/models/passenger-amanda-1914.glb';
const GILLES = 'public/models/driver-gilles-1914.glb';
const skins = (root) => {
  const out = [];
  root.traverse((o) => o.isSkinnedMesh && out.push(o));
  return out;
};

test('U-072 she sits beside him, on the rear bench when a fare is in front, and never in the Race', () => {
  assert.equal(companionSeat('pre-race', false), 'front');
  assert.equal(companionSeat('pre-race', true), 'rear');
  assert.equal(companionSeat('race', false), null);
  assert.equal(companionSeat('race', true), null);
});

test('U-072 her lines: a pool for each event, none twice running', () => {
  for (const [event, pool] of Object.entries(COMPANION_LINES)) {
    assert.ok(pool.length >= 4 && new Set(pool).size === pool.length, `${event}: ${pool.length} lines`);
    let last = '';
    for (let i = 0; i < 40; i++) {
      const line = pickCompanionLine(event, i % 2);
      assert.notEqual(line, last, `${event}: twice running`);
      last = line;
    }
  }
});

test('U-072 the pieces of one figure share one skeleton; two copies do not', async () => {
  const gltf = await loadGlb('public/models/driver-mechanic-1914.glb'); // Arthur: body and arms are pieces
  const a = skins(cloneFigure(gltf.scene));
  const b = skins(cloneFigure(gltf.scene));
  assert.ok(a.length >= 2);
  assert.equal(new Set(a.map((m) => m.skeleton)).size, 1);
  assert.notEqual(a[0].skeleton, b[0].skeleton);
});

test('U-072 sitting still for a minute she keeps her pose, and changing seats puts her on the other bench', async () => {
  const gltf = await loadGlb(AMANDA);
  const group = new THREE.Group();
  const headPivot = new THREE.Object3D();
  group.add(headPivot);
  const figure = attachSkinnedFigure({ group, headPivot }, gltf, 'sitLap', seatFigure(1.62, 'front'));
  headPivot.rotation.y = 0.3;
  const bones = ['head', 'thigh_L', 'shin_L', 'foot_L'].map((n) => figure.root.getObjectByName(n));
  figure.update(1 / 60);
  const first = bones.map((b) => b.quaternion.clone());
  for (let i = 0; i < 3600; i++) figure.update(1 / 60);
  bones.forEach((b, i) => assert.ok(b.quaternion.angleTo(first[i]) < 0.02, `${b.name} drifted ${b.quaternion.angleTo(first[i]).toFixed(3)} rad`));
  for (const seat of ['rear', 'front']) {
    group.position.copy(CAR_SEATS[seat].at);
    figure.place(seatFigure(1.62, seat));
    figure.update(0);
    group.updateMatrixWorld(true);
    const foot = figure.root.getObjectByName('foot_L').getWorldPosition(new THREE.Vector3());
    const floor = CAR_SEATS[seat].at.y + CAR_SEATS[seat].floorY;
    assert.ok(foot.y > floor && foot.y < floor + 0.16, `${seat}: ankle ${(foot.y - floor).toFixed(3)} m over the floor`);
  }
});

test('U-072 from the chase camera about half the triangles; near and in photo mode the full figure', async () => {
  for (const file of [GILLES, AMANDA]) {
    const root = cloneFigure((await loadGlb(file)).scene);
    const meshes = skins(root);
    const seen = () => meshes.reduce((n, m) => n + (m.geometry.userData.seenIndices ?? m.geometry.index.count) / 3, 0);
    const shadow = () => meshes.reduce((n, m) => n + (m.geometry.index.count - m.geometry.userData.seenIndices) / 3, 0);
    const full = seen();
    const tiers = createRiderTiers();
    tiers.add(root);
    root.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    const look = (z, all = false) => {
      camera.position.set(0, 0, z);
      camera.updateMatrixWorld(true);
      tiers.follow(camera, 1, all);
      return seen();
    };
    assert.equal(look(1.5), full);
    const far = look(DRAW_RULES.riders.fromM + 2);
    assert.ok(far < 0.55 * full, `${file}: ${far} of ${full}`);
    assert.ok(shadow() < 0.12 * full, `${file}: shadow ${shadow()}`);
    assert.equal(look(DRAW_RULES.riders.fromM + 2, true), full);
    // The shadow pass drops the picture, or it needs a shader program of its own.
    const depth = { map: {} };
    meshes[0].onBeforeShadow(null, meshes[0], null, null, meshes[0].geometry, depth, null);
    assert.equal(depth.map, null);
  }
});
