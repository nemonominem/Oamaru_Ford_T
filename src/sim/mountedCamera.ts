// A camera that is fixed to the car: the driver's eyes and the view over the bonnet (U-092).
//
// Its place is held in the car's own frame and goes wherever the car's body goes, so it is the same standing and at any speed. It used to be
// eased towards its place in the world, which a moving car leaves behind: at 30 mph the driver's eye hung 30 cm behind his head, and he looked
// at the back of his own neck. Easing happens in the car's frame only (a nod, the way in from another place). Which way it looks is the
// caller's: steadier than the body, and eased a little so that a bump in the road is not a jerk of the picture.
import * as THREE from 'three';

/** How fast place and gaze follow, a second (THREE.MathUtils.damp). */
const FOLLOWS = 34;

export interface MountedCamera {
  /**
   * `eye` and `gaze` say what is wanted: the eye in the car's frame, the gaze (any length, kept for `lookAt`) in the world's.
   * `body` is the car's drawn place this frame.
   */
  hold: (camera: THREE.Object3D, lookAt: THREE.Vector3, body: { position: THREE.Vector3; quaternion: THREE.Quaternion }, eye: THREE.Vector3, gaze: THREE.Vector3, dt: number, snap: boolean) => void;
  /** The camera is somewhere else for now; the next hold() eases in from there. */
  leave: () => void;
}

export function createMountedCamera(): MountedCamera {
  const at = new THREE.Vector3();
  const looks = new THREE.Vector3();
  const turnBack = new THREE.Quaternion();
  let held = false;
  return {
    hold: (camera, lookAt, body, eye, gaze, dt, snap) => {
      if (!held) {
        at.copy(camera.position).sub(body.position).applyQuaternion(turnBack.copy(body.quaternion).invert());
        looks.copy(lookAt).sub(camera.position);
      }
      held = true;
      const share = snap ? 1 : 1 - Math.exp(-FOLLOWS * dt);
      at.lerp(eye, share);
      looks.lerp(gaze, share);
      camera.position.copy(at).applyQuaternion(body.quaternion).add(body.position);
      lookAt.copy(camera.position).add(looks);
    },
    leave: () => {
      held = false;
    },
  };
}
