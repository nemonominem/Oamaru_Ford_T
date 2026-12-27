// U-092 (Gilles, 27 Dec 2026: "Is that part of the head. From the viewer angle you can't see your own head"): the driver's camera was eased
// towards its place in the world, so at 30 mph it hung 30 cm behind his head and showed him the back of his own neck. It is fixed to the car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMountedCamera } from '../src/sim/mountedCamera.ts';

const EYE = new THREE.Vector3(-0.28, 1.72, -0.39);
const inCar = (camera, body) => camera.position.clone().sub(body.position).applyQuaternion(body.quaternion.clone().invert());
/** A car that drives, climbs, leans and turns for three seconds; calls back with every frame. */
function drive({ mps, fps }, each) {
  const body = { position: new THREE.Vector3(12, 1, -30), quaternion: new THREE.Quaternion() };
  for (let i = 1; i <= 3 * fps; i++) {
    const t = i / fps;
    body.quaternion.setFromEuler(new THREE.Euler(-0.12 * Math.sin(t), 0.4 * t, 0.05 * Math.sin(3 * t), 'YXZ'));
    body.position.add(new THREE.Vector3(0, 0, mps / fps).applyQuaternion(body.quaternion));
    each(body, t);
  }
}

test('the eye keeps its place in the car at any speed, frame rate and slope', () => {
  for (const mps of [0, 6, 14, 20]) {
    for (const fps of [20, 60, 144]) {
      const mount = createMountedCamera();
      const camera = new THREE.PerspectiveCamera();
      const lookAt = new THREE.Vector3();
      let first = true;
      drive({ mps, fps }, (body) => {
        mount.hold(camera, lookAt, body, EYE, new THREE.Vector3(0, -1, 14).applyQuaternion(body.quaternion), 1 / fps, first);
        first = false;
        const off = inCar(camera, body).distanceTo(EYE);
        assert.ok(off < 1e-6, `${(off * 1000).toFixed(0)} mm from its place at ${mps} m/s, ${fps} frames a second`);
      });
    }
  }
});

test('the gaze follows a turn within a few degrees, and a nod or the way in from another place is eased, not jumped', () => {
  const mount = createMountedCamera();
  const camera = new THREE.PerspectiveCamera();
  const lookAt = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  let first = true;
  drive({ mps: 14, fps: 60 }, (body) => {
    wanted.set(0, -1, 14).applyQuaternion(body.quaternion);
    mount.hold(camera, lookAt, body, EYE, wanted, 1 / 60, first);
    first = false;
    const deg = THREE.MathUtils.radToDeg(lookAt.clone().sub(camera.position).angleTo(wanted));
    assert.ok(deg < 2, `gaze ${deg.toFixed(1)} degrees behind`);
  });
  // From a place 2 m to the side: nearer every frame, there within a third of a second, though the car drives on.
  mount.leave();
  let left = 2;
  let start = true;
  drive({ mps: 14, fps: 60 }, (body, t) => {
    if (start) camera.position.copy(EYE).add(new THREE.Vector3(2, 0, 0)).applyQuaternion(body.quaternion).add(body.position);
    start = false;
    mount.hold(camera, lookAt, body, EYE, wanted.set(0, -1, 14).applyQuaternion(body.quaternion), 1 / 60, false);
    const off = inCar(camera, body).distanceTo(EYE);
    assert.ok(off <= left + 1e-9 && off > 0 === left > 0);
    if (left === 2) assert.ok(off > 0.8, 'jumped');
    left = off;
    if (t > 0.34) assert.ok(off < 0.001, `${off} m after ${t} s`);
  });
});
