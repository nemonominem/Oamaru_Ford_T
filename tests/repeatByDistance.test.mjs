import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

const { repeatByDistance } = await import('../src/sim/render/repeatByDistance.ts');
const { DRAW_RULES } = await import('../src/sim/render/drawBudget.ts');
const { STREET_LAMP, TELEGRAPH_POLE, lampShapes, poleShapes } = await import('../src/sim/streetLamp.ts');
const { derivePostColliders } = await import('../src/sim/propColliders.ts');

const eye = (yaw = 0, z = 0) => {
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 1000);
  camera.position.set(0, 1.6, z);
  camera.rotation.y = yaw;
  camera.updateMatrixWorld();
  return camera;
};
const row = [20, 60, 120, 300].map((d) => new THREE.Matrix4().makeTranslation(0, 0, -d));

test('C-208: lamps take the shape of their distance, and those behind the camera are not drawn', () => {
  const { iron } = lampShapes();
  const { group, follow } = repeatByDistance('gas-lamp', iron, new THREE.MeshStandardMaterial(), row, { castShadow: true });
  const drawn = () => group.children.map((m) => m.count);
  assert.deepEqual(drawn(), [4, 0], 'all there in the near shape until a camera asks');
  follow(eye(), 1, false);
  assert.deepEqual(drawn(), [2, 2]);
  const m = new THREE.Matrix4();
  group.children[1].getMatrixAt(0, m);
  assert.equal(m.elements[14], -120);
  follow(eye(), 1, true);
  assert.deepEqual(drawn(), [4, 0], 'full: every part');
  follow(eye(Math.PI), 1, false);
  assert.deepEqual(drawn(), [0, 0], 'all behind');
  follow(eye(Math.PI, -10), 1, false);
  assert.deepEqual(drawn(), [1, 0], '10 m behind: its shadow may reach into the picture');
});

test('C-208: what is too small from far off is left out', () => {
  const { insulators } = poleShapes();
  const { group, follow } = repeatByDistance('telegraph-insulators', insulators, new THREE.MeshStandardMaterial(), row);
  follow(eye(), 1, false);
  assert.deepEqual(group.children.map((m) => m.count), [1, 1]);
  assert.ok(TELEGRAPH_POLE.insulators.high / 2 < DRAW_RULES.tiers[1].hiddenRadiusM);
});

test('C-208: a car meets the plinth of a lamp, not the lantern over it', () => {
  const root = new THREE.Group();
  const { group } = repeatByDistance('gas-lamp', lampShapes().iron, new THREE.MeshStandardMaterial(), row, { castShadow: true });
  group.userData.postRadiusM = STREET_LAMP.post[0][1] * STREET_LAMP.high;
  root.add(group);
  const posts = derivePostColliders(root, () => 0);
  assert.equal(posts.length, row.length);
  assert.ok(posts.every((p) => p.label === 'gas-lamp' && p.radius > 0.18 && p.radius < 0.21));
});
