// C-195: the other motorists' Buick Model 25 (src/sim/vehicles/buick25.ts): the sizes of the 1914 catalogue, one picture, one set of
// shapes for every car, and few enough triangles for a street of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './setup-node.mjs';
import { stubDocument } from './stub-document.mjs';

stubDocument();
const { createBuickModel } = await import('../src/sim/vehicles/buick25.ts');
const { BUICK, BUICK_COATS, BUICK_STEERING } = await import('../src/sim/vehicles/buickTable.ts');
const { ACTOR_BOX_SHAPES } = await import('../src/sim/oamaruTraffic.ts');
const { createDistanceTiers, DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');
const { shadowFromBothSides } = await import('../src/sim/render/shadowShape.ts');

const IN = 0.0254;
const model = createBuickModel((x) => x, new THREE.MeshStandardMaterial());
const drawn = (o) => {
  const out = [];
  o.traverse((m) => m.isMesh && out.push(m));
  return out;
};
const near = (is, says, by, what) => assert.ok(Math.abs(is - says) <= by, `${what}: ${is.toFixed(3)}, catalogue ${says.toFixed(3)}`);

test('C-195: the drawn car has the sizes the maker prints: wheelbase 105 in, track 56 in, tyres 32 x 3 1/2 in, steering wheel 17 in', () => {
  const { group, wheels } = model.car('blue', 'down');
  group.updateMatrixWorld(true);
  assert.equal(wheels.length, 4);
  near(wheels[0].position.z - wheels[2].position.z, 105 * IN, 0.002, 'wheelbase');
  near(wheels[0].position.x - wheels[1].position.x, 56 * IN, 0.002, 'track');
  for (const w of wheels) {
    const box = new THREE.Box3().setFromObject(w);
    near(box.max.y - box.min.y, 32 * IN, 0.012, 'tyre');
    near(box.min.y, 0, 0.012, 'the tyre stands on the road');
  }
  near(2 * BUICK_STEERING.radius, 17 * IN, 0.002, 'steering wheel');
  assert.ok(BUICK_STEERING.at[0] < 0, 'right-hand drive: +x is the car\'s left');
});

test('C-195: the box it is struck by is the car that is drawn, but for the bag of the folded hood', () => {
  const { halfWidth, front, rear } = ACTOR_BOX_SHAPES.motorCar;
  const { partBounds } = model;
  const box = new THREE.Box3();
  for (const [part, b] of Object.entries(partBounds)) if (!part.startsWith('hood')) box.union(b);
  near(box.max.z, front, 0.06, 'front');
  near(-box.min.z, rear, 0.09, 'rear');
  near(Math.max(box.max.x, BUICK.trackHalf + 0.11), halfWidth, 0.04, 'half width');
});

test('C-195: one picture, one kind of material and one set of shapes for every car; only the coach paint differs', () => {
  const [a, b] = [drawn(model.car('blue', 'down').group), drawn(model.car('grey', 'down').group)];
  assert.deepEqual(a.map((m) => m.geometry.uuid), b.map((m) => m.geometry.uuid));
  assert.deepEqual(a.filter((m, i) => m.material !== b[i].material).map((m) => m.name), ['buick-coach']);
  assert.equal(Object.keys(BUICK_COATS).length, 2, 'the catalogue has two colours: blue and black, gray and black');
  const dressed = a.filter((m) => m.name !== 'buick-glass' && m.name !== 'buick-lens');
  assert.equal(new Set(dressed.map((m) => m.material.map)).size, 1, 'pictures');
  for (const m of dressed) {
    assert.ok(m.material.type === 'MeshStandardMaterial' && m.material.vertexColors && m.material.shadowSide === THREE.BackSide, `${m.name} would take a shader program of its own`);
    const { position, normal, uv, color } = m.geometry.attributes;
    for (const at of [position, normal, uv, color]) assert.ok(at.array.every(Number.isFinite), `${m.name}: a corner that is no number`);
    assert.ok(uv.array.every((x) => x >= 0 && x <= 1), `${m.name}: outside the picture`);
  }
  assert.ok(a.length <= 12, `${a.length} draw calls`);
});

test('C-195: it stays within its triangles, and each distance draws fewer', () => {
  for (const hood of ['down', 'up']) {
    const [t0, ...far] = model.triangles(hood);
    assert.ok(t0 < 6600, `${hood}: ${t0} near by`);
    assert.equal(far.length, DRAW_RULES.tiers.length);
    far.reduce((before, n) => (assert.ok(n < 0.75 * before, `${n} after ${before}`), n), t0);
  }
  const tiers = createDistanceTiers();
  const holder = new THREE.Group();
  const { group } = model.car('blue', 'up');
  holder.add(group);
  tiers.addActors(holder);
  const camera = new THREE.PerspectiveCamera(50);
  const shapes = () => new Set(drawn(group).map((m) => m.geometry.uuid));
  const seen = [20, 60, 130, 200].map((z) => {
    camera.position.z = z;
    tiers.update(camera);
    return shapes();
  });
  for (let i = 1; i < seen.length; i++) assert.ok([...seen[i]].some((u) => !seen[i - 1].has(u)), `nothing changes at step ${i}`);
});

test('C-195: a skin that faces the sun throws a shadow too', () => {
  const g = new THREE.PlaneGeometry(1, 1);
  shadowFromBothSides(g);
  const index = Array.from(g.index.array);
  assert.equal(g.drawRange.count, 6, 'seen as before');
  assert.deepEqual(index.slice(6), [...index.slice(0, 6), index[2], index[1], index[0], index[5], index[4], index[3]]);
});
