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

// U-075: the seated skirt is a shape of its own (tools/assets/builders/organic_skirt.py). Bent out of the standing one it lay
// rolled up over the knees and ended in spikes; the hands went through it.
for (const [name, id, tall] of [['Amanda', 'passenger-amanda-1914', 1.62], ['Mrs Kensington', 'passenger-lady-1914', 1.65]])
  test(`U-075 ${name}'s skirt: no cloth pulled out when she sits, knees covered, hands on it; one shape drawn at a time`, async () => {
    const gltf = await loadGlb(`public/models/${id}.glb`);
    const pose = (clip) => {
      const group = new THREE.Group();
      const headPivot = new THREE.Object3D();
      group.add(headPivot);
      const figure = attachSkinnedFigure({ group, headPivot }, gltf, clip, seatFigure(tall, 'front'));
      figure.update(1 / 60);
      group.updateMatrixWorld(true);
      return { figure, mesh: skins(figure.root)[0] };
    };
    const { figure, mesh } = pose('sitLap');
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    assert.ok(!mesh.morphTargetInfluences?.length, 'the seated shape should be settled into the mesh');
    const boneOf = (k) => {
      let best = 0;
      for (let j = 1; j < 4; j++) if (skinWeight.getComponent(k, j) > skinWeight.getComponent(k, best)) best = j;
      return mesh.skeleton.bones[skinIndex.getComponent(k, best)].name;
    };
    const at = (k) => mesh.getVertexPosition(k, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const scale = figure.root.getWorldScale(new THREE.Vector3()).x;
    const own = (k) => new THREE.Vector3().fromBufferAttribute(position, k);
    const LEGS = /^(seat_|thigh_|knee_|shin_)/;
    const ARM = /^(elbow|forearm|twist|cuff|hand|index|middle|ring|pinky|thumb)/;
    let worst = 0;
    const used = new Set();
    for (let i = 0; i < index.count; i++) {
      const [k, l] = [index.getX(i), index.getX(i % 3 === 2 ? i - 2 : i + 1)];
      used.add(k);
      // Behind the legs the cloth is drawn together on purpose and hidden by the seat.
      const cloth = LEGS.test(boneOf(k)) && LEGS.test(boneOf(l)) && Math.min(position.getZ(k), position.getZ(l)) >= 0;
      if (!cloth && !ARM.test(boneOf(k)) && !ARM.test(boneOf(l))) continue;
      worst = Math.max(worst, at(k).distanceTo(at(l)) - own(k).distanceTo(own(l)) * scale);
    }
    assert.ok(worst < 0.06, `skirt or arm pulled out by ${(worst * 1000).toFixed(0)} mm`);

    // The cloth over the knees is higher than the knee joints, and the hands lie on the lap, not in it.
    const knee = figure.root.getObjectByName('shin_L').getWorldPosition(new THREE.Vector3());
    const points = [...used].map((k) => ({ p: at(k), bone: boneOf(k) }));
    const cloth = points.filter(({ bone }) => LEGS.test(bone)).map(({ p }) => p);
    assert.ok(Math.max(...cloth.map((p) => p.y)) > knee.y + 0.03, 'her knees are bare');
    const HAND = /^(hand|index|middle|ring|pinky|thumb)/;
    const lap = [];
    for (let i = 0; i < index.count; i += 3) {
      const f = [0, 1, 2].map((c) => index.getX(i + c));
      if (f.every((k) => LEGS.test(boneOf(k)))) lap.push(f.map(at));
    }
    const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)).ray;
    const hit = new THREE.Vector3();
    let deepest = 0;
    for (const { p, bone } of points) {
      if (!HAND.test(bone)) continue;
      down.origin.set(p.x, 3, p.z);
      for (const [a, b, c] of lap) if (down.intersectTriangle(a, b, c, false, hit)) deepest = Math.max(deepest, hit.y - p.y);
    }
    assert.ok(deepest < 0.02, `a hand lies ${(deepest * 1000).toFixed(0)} mm in the skirt`);

    const walker = pose('walk').mesh;
    const all = gltf.scene.getObjectByProperty('isSkinnedMesh', true).geometry.index.count / 3;
    const [sits, stands] = [index.count / 3, walker.geometry.index.count / 3];
    assert.ok(sits < all - 1500 && stands < all - 1500, `${sits} seated and ${stands} standing of ${all} triangles`);
    console.log(id, JSON.stringify({ stretchMm: Math.round(worst * 1000), handMm: Math.round(deepest * 1000), sits, stands, all }));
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
