// C-199: figures that are not drawn rest; one that comes back is drawn exactly as if it never had (sharedSkeleton.ts, render/figuresAtRest.ts).
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { createSharedSkeleton } = await import('../src/sim/sharedSkeleton.ts');
const { createFiguresAtRest } = await import('../src/sim/render/figuresAtRest.ts');
const { createStreetPeople } = await import('../src/sim/people/streetPerson.ts');

function town() {
  const scene = new THREE.Scene();
  const shared = createSharedSkeleton();
  const sun = new THREE.DirectionalLight();
  sun.position.set(0, 50, 0);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 100 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const figure = (x, z) => {
    const group = new THREE.Group();
    const hip = new THREE.Bone();
    const hand = new THREE.Bone();
    hand.position.y = 1;
    hip.add(hand);
    group.add(hip);
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1);
    mesh.castShadow = true;
    group.add(mesh);
    const first = shared.enlist([hip, hand], [new THREE.Matrix4(), new THREE.Matrix4()]);
    shared.wear(mesh, first, new THREE.Matrix4());
    group.position.set(x, 0, z);
    scene.add(group);
    return { group, hip, hand, mesh, first };
  };
  // Looks from z 40 along +z: what stands before z 40 is behind it.
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
  camera.position.set(0, 1, 40);
  camera.lookAt(0, 1, 100);
  const atRest = createFiguresAtRest(shared, sun);
  const picture = () => {
    atRest(camera, 1, false);
    scene.updateMatrixWorld();
    shared.skeleton.update();
  };
  const handOf = (f) => [...shared.skeleton.boneMatrices.slice((f.first + 1) * 16 + 12, (f.first + 1) * 16 + 15)].map((v) => +v.toFixed(4));
  return { scene, shared, sun, camera, figure, picture, handOf };
}

test('C-199: only a figure in the picture or in the shadow map is worked out', () => {
  const t = town();
  const seen = t.figure(0, 80);
  const casts = t.figure(0, 0); // behind the camera, under the sun's shadow camera
  const far = t.figure(200, 0);
  t.picture();
  assert.deepEqual(t.shared.counts(), { figures: 3, resting: 1 });
  assert.deepEqual(t.handOf(seen), [0, 1, 80]);
  assert.deepEqual(t.handOf(casts), [0, 1, 0]);
  assert.deepEqual(t.handOf(far), [0, 0, 0]);
  t.sun.castShadow = false;
  casts.mesh.castShadow = false;
  seen.group.visible = false;
  t.picture();
  assert.equal(t.shared.counts().resting, 3);
});

test('C-199: a figure that moved and bent while it rested is drawn right in the first picture that shows it', () => {
  const t = town();
  const f = t.figure(0, 80);
  t.picture();
  f.group.position.set(200, 0, 0);
  t.picture();
  assert.equal(t.shared.counts().resting, 1);
  f.hip.position.y = 0.5;
  f.hand.position.set(0.25, 1, 0);
  t.picture();
  f.group.position.set(1, 0, 70);
  t.picture();
  assert.deepEqual(t.handOf(f), [1.25, 1.5, 70]);
  // The place of a bone can be asked at any time, resting or not (a dog's bark comes from its mouth).
  f.group.position.set(200, 0, 0);
  t.picture();
  assert.deepEqual(f.hand.getWorldPosition(new THREE.Vector3()).toArray(), [200.25, 1.5, 0]);
});

test('C-199: a figure with something in its hand never rests, and what it holds is drawn', () => {
  const t = town();
  const f = t.figure(200, 0);
  t.picture();
  assert.equal(f.hip.visible, false, 'bones are not searched for something to draw');
  const flag = new THREE.Mesh();
  f.hand.add(flag);
  t.picture();
  assert.equal(t.shared.counts().resting, 0);
  assert.equal(f.hip.visible, true);
  assert.deepEqual(flag.getWorldPosition(new THREE.Vector3()).toArray(), [200, 1, 0]);
  flag.removeFromParent();
  t.picture();
  assert.equal(t.shared.counts().resting, 1);
});

test('C-204: whoever is on foot is posed once for each picture that shows them, and loses no step on the way', () => {
  const people = (shared) => createStreetPeople((x) => x, shared, { load: () => new Promise(() => {}) });
  const t = town();
  const free = people(createSharedSkeleton()).create('worker', 3); // no pictures: posed at every step, as in the tests of the walk
  const shown = people(t.shared).create('worker', 3);
  shown.group.position.set(0, 0, 80);
  t.scene.add(shown.group);
  t.picture();
  const joints = (p) => [p.leftLeg, p.rightKnee, p.leftArm, p.headPivot].flatMap((j) => [j.rotation.x, j.rotation.y, j.rotation.z]).map((v) => +v.toFixed(5));
  let elapsed = 0;
  const walk = (ticks) => {
    for (let k = 0; k < ticks; k++) for (const p of [free, shown]) p.act({ action: 'walk', dt: 1 / 120, elapsed, movedM: 1.3 / 120, speedMps: 1.3 }, k === ticks - 1 ? 0 : 5);
    elapsed += ticks / 120;
  };
  walk(120);
  t.picture();
  const before = joints(shown);
  walk(2);
  assert.deepEqual(joints(shown), before, 'nothing is turned until a picture asks');
  t.picture();
  assert.notDeepEqual(joints(shown), before);
  assert.ok(Math.abs(shown.motion.phase - free.motion.phase) < 1e-9, 'the feet are as far along the walk as with a pose at every step');
  assert.deepEqual(joints(shown), joints(free));

  shown.group.position.set(200, 0, 0);
  const asItLeft = joints(shown);
  walk(60);
  t.picture();
  assert.deepEqual(joints(shown), asItLeft, 'out of the picture nobody is posed');
  shown.group.position.set(0, 0, 80);
  t.picture();
  assert.ok(Math.abs(shown.motion.phase - free.motion.phase) < 1e-9);
  assert.deepEqual(joints(shown), joints(free), 'back in the picture the pose is that of now');
});
