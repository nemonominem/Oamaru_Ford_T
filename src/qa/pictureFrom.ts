import * as THREE from 'three';

/** Where to photograph the game from, for reference shots: yaw 0 faces south (+z), pitch up is positive. */
export interface EyeSpec {
  x: number;
  z: number;
  /** Above the ground there. */
  height: number;
  yaw: number;
  pitch?: number;
  fov?: number;
  /** Every part in its near shape: a wide angle makes a wall close by small in the picture, but whoever stands there sees all of it. */
  full?: boolean;
  /** Kinds of things (`userData.kind`, as in renderBreakdown) left out of this one picture: what stands before a front that is to be judged. */
  without?: readonly string[];
}

/** A copy of the game's camera at that place. */
export function aimEye(camera: THREE.PerspectiveCamera, spec: EyeSpec, groundY: number): THREE.PerspectiveCamera {
  const eye = camera.clone();
  eye.position.set(spec.x, groundY + spec.height, spec.z);
  eye.rotation.set(spec.pitch ?? 0, spec.yaw + Math.PI, 0, 'YXZ');
  eye.fov = spec.fov ?? 50;
  eye.near = 0.1;
  eye.updateProjectionMatrix();
  eye.updateMatrixWorld(true);
  return eye;
}
