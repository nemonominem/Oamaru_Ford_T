// Half-way bones (U-074). Skin that is shared between the two bones of a joint collapses when the joint bends far. The
// figures of tools/assets/builders/organic_arms.py and organic_coat.py have a third bone at the hip ("seat_L") and the knee
// ("knee_L") that lies along the thigh or the shin and does half of what it does. Clips carry it; code that turns the legs
// itself (driverRig.ts, skinnedFigure.ts) calls the function made here after each turn. The elbow's is driverRig.ts's own.
import * as THREE from 'three';

const HALF_OF: ReadonlyArray<[half: string, limb: string]> = [
  ['seat_L', 'thigh_L'],
  ['seat_R', 'thigh_R'],
  ['knee_L', 'shin_L'],
  ['knee_R', 'shin_R'],
];

/** Call it in the rest pose. Gives back what makes the half-way bones follow; it does nothing on a figure without them. */
export function halfBones(figure: THREE.Object3D): () => void {
  const pairs = HALF_OF.flatMap(([halfName, limbName]) => {
    const half = figure.getObjectByName(halfName);
    const limb = figure.getObjectByName(limbName);
    return half && limb ? [{ half, limb, rest: limb.quaternion.clone() }] : [];
  });
  return () => {
    for (const { half, limb, rest } of pairs) {
      half.quaternion.slerpQuaternions(rest, limb.quaternion, 0.5);
      half.scale.copy(limb.scale).addScalar(1).multiplyScalar(0.5);
    }
  };
}
