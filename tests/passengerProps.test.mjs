// What a passenger holds (C-173, C-195): Captain Pike's telescope lies in his closed right hand, ends at his eye and points at the horizon; his tobacco pipe
// lies in the left, comes to his lips, and stands upright wherever he holds it.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FIGURES, withoutCanvas } from '../tools/assets/figureCheck/poses.mjs';
import { BARREL_RADIUS, EYE_M, TELESCOPE } from '../src/sim/telescope.ts';
import { BIT, IN_HAND } from '../src/sim/tobaccoPipe.ts';
import { readFileSync } from 'node:fs';

const ID = 'passenger-captain-1914';
const spec = JSON.parse(readFileSync(new URL(`../tools/assets/specs/${ID}.json`, import.meta.url), 'utf8')).organic;

test('the parts of the telescope join, and its barrel is the bar the hand was closed round', () => {
  assert.equal(BARREL_RADIUS, spec.driver.gripBarRadius);
  const tube = TELESCOPE.slice(1);
  for (let i = 1; i < tube.length; i++) assert.ok(Math.abs(tube[i].from - tube[i - 1].to) < 1e-9);
  assert.equal(tube.at(-1).to, EYE_M);
});

test('with sitSpyglass the eyepiece is at the right eye and the telescope level', async () => {
  const putBack = withoutCanvas();
  const poses = await FIGURES[ID].poses[0](ID);
  const { root } = poses['seated front, sitSpyglass']();
  putBack();
  const grip = root.getObjectByName('grip_R');
  const head = root.getObjectByName('head');
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const eyepiece = new THREE.Vector3(0, EYE_M, 0).applyMatrix4(grip.matrixWorld).applyMatrix4(toRoot);
  const ahead = new THREE.Vector3(0, -1, 0).transformDirection(grip.matrixWorld).transformDirection(toRoot);
  let skin;
  root.traverse((o) => o.isSkinnedMesh && (skin ??= o));
  const headNow = head.matrixWorld.clone().multiply(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(head)]).premultiply(toRoot);
  const [eyeHeight] = spec.driver.eyes;
  const eye = new THREE.Vector3(-0.033, eyeHeight * spec.height, 0.1).applyMatrix4(headNow);
  assert.ok(Math.hypot(eyepiece.x - eye.x, eyepiece.y - eye.y) < 0.02, `eyepiece ${eyepiece.toArray()} beside the eye ${eye.toArray()}`);
  assert.ok(Math.abs(eyepiece.z - eye.z) < 0.03, `eyepiece ${((eyepiece.z - eye.z) * 1000).toFixed(0)} mm from the eye`);
  assert.ok(ahead.z > 0.99 && Math.abs(ahead.y) < 0.08, `it points ${ahead.toArray()}`);
});

test('with sitPipe the bit is at his lips, and the bowl never tips its tobacco out', async () => {
  const putBack = withoutCanvas();
  const poses = await FIGURES[ID].poses[0](ID);
  const held = new THREE.Matrix4().compose(IN_HAND.position, IN_HAND.quaternion, new THREE.Vector3(1, 1, 1));
  const inRoot = (root, p, turnOnly = false) => {
    const pipe = root.getObjectByName('grip_L').matrixWorld.clone().multiply(held).premultiply(root.matrixWorld.clone().invert());
    return turnOnly ? p.clone().transformDirection(pipe) : p.clone().applyMatrix4(pipe);
  };
  const up = new THREE.Vector3(0, 1, 0);
  const inLap = inRoot(poses['seated front']().root, up, true);
  assert.ok(inLap.y > 0.8, `in his lap the bowl points ${inLap.toArray().map((n) => n.toFixed(2))}`);
  const { root } = poses['seated front, sitPipe']();
  putBack();
  const smoking = inRoot(root, up, true);
  assert.ok(smoking.y > 0.9, `at his lips the bowl points ${smoking.toArray().map((n) => n.toFixed(2))}`);
  const bit = inRoot(root, BIT);
  const toRoot = root.matrixWorld.clone().invert();
  let near = Infinity;
  const p = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    const { skinIndex, skinWeight, position } = o.geometry.attributes;
    const head = o.skeleton.bones.findIndex((b) => b.name === 'head');
    for (let i = 0; i < position.count; i++) {
      if (![0, 1, 2, 3].some((k) => skinIndex.getComponent(i, k) === head && skinWeight.getComponent(i, k) > 0.5)) continue;
      near = Math.min(near, o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).applyMatrix4(toRoot).distanceTo(bit));
    }
  });
  const eyes = root.getObjectByName('head').getWorldPosition(new THREE.Vector3()).applyMatrix4(toRoot).y;
  console.log(`# lap ${inLap.y.toFixed(2)} lips ${smoking.y.toFixed(2)} bit ${bit.toArray().map((n) => n.toFixed(3))} skin ${(near * 1000).toFixed(0)} mm, head joint at ${eyes.toFixed(3)}`);
  // To the nearest corner of his face, not to the skin between the corners.
  assert.ok(near < 0.02, `the bit is ${(near * 1000).toFixed(0)} mm from his face`);
  assert.ok(Math.abs(bit.x) < 0.035, `the bit is ${(bit.x * 1000).toFixed(0)} mm to the side`);
});
