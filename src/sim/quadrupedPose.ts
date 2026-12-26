import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0);

export interface QuadrupedPoser {
  /** Bones this model lacks. */
  missing: (names: readonly string[]) => string[];
  /** Turns a bone from its rest pose about an axis of the model's frame (its left-right one unless told; + takes a hanging leg back), on top of what its parents do. */
  turn: (name: string, angle: number, axis?: THREE.Vector3) => void;
  bone: (name: string) => THREE.Object3D;
  /** Where a bone's joint is now, in the model's frame. */
  placeOf: (name: string) => THREE.Vector3;
  /** Bones turned so far. */
  turned: () => string[];
  /** The root's place at rest, raised by `h` in the model's frame. */
  rootAt: (h: number) => THREE.Vector3;
  update: () => void;
  reset: () => void;
}

/**
 * Poses the skeleton of a model of tools/assets/builders/organic_quadruped.py in code, for the clips made here and not in Blender: the gallop
 * (quadrupedGallop.ts) and lying down to chew (quadrupedChew.ts). The model is shared: call reset() when done.
 */
export function poseQuadruped(scene: THREE.Object3D): QuadrupedPoser {
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const bones = new Map<string, { bone: THREE.Object3D; restWorld: THREE.Quaternion; restLocal: THREE.Quaternion }>();
  scene.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const restWorld = new THREE.Quaternion();
    new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).decompose(new THREE.Vector3(), restWorld, new THREE.Vector3());
    bones.set(o.name, { bone: o, restWorld, restLocal: o.quaternion.clone() });
  });
  const root = bones.get('root');
  if (!root) throw new Error('poseQuadruped: the model has no root bone');
  const rootRest = root.bone.position.clone();
  const up = new THREE.Vector3(0, 1, 0).transformDirection(new THREE.Matrix4().multiplyMatrices(inv, root.bone.parent!.matrixWorld).invert());
  const turned = new Set<string>();
  const update = () => scene.updateMatrixWorld(true);
  return {
    missing: (names) => names.filter((n) => !bones.has(n)),
    turn: (name, angle, axis = X) => {
      const b = bones.get(name)!;
      // A turn in the model's frame, in the bone's own frame: inverse(rest) x turn x rest, after the rest pose.
      const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
      b.bone.quaternion.copy(b.restLocal).multiply(b.restWorld.clone().invert().multiply(q).multiply(b.restWorld));
      turned.add(name);
    },
    bone: (name) => bones.get(name)!.bone,
    placeOf: (name) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, bones.get(name)!.bone.matrixWorld)),
    turned: () => [...turned],
    rootAt: (h) => rootRest.clone().addScaledVector(up, h),
    update,
    reset: () => {
      for (const name of turned) bones.get(name)!.bone.quaternion.copy(bones.get(name)!.restLocal);
      root.bone.position.copy(rootRest);
      update();
    },
  };
}
