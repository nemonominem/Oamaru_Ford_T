// What a passenger holds (C-173): Captain Pike's telescope lies in his closed hand, ends at his eye and points at the horizon.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FIGURES, withoutCanvas } from '../tools/assets/figureCheck/poses.mjs';
import { BARREL_RADIUS, EYE_M, TELESCOPE } from '../src/sim/telescope.ts';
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
