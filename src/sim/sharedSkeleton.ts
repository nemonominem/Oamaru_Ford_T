import * as THREE from 'three';
import { shareIndex } from './render/shadowShape';

/**
 * One THREE.Skeleton for many skinned figures (horses, dogs, everybody in the street), each on its own stretch of it. three.js keeps a skeleton's bones in a texture, so a
 * figure with a skeleton of its own costs a texture and one that joins here costs none (C-164: 259 textures to 100 on Thames Street).
 * So every new skinned figure that stands in the street for good joins the traffic's one (oamaruTraffic.ts).
 */
export interface SharedSkeleton {
  skeleton: THREE.Skeleton;
  /** Adds one figure's bones and says where they start; its shapes then go through onBones() with that number. */
  enlist: (bones: readonly THREE.Bone[], inverses: readonly THREE.Matrix4[]) => number;
  dispose: () => void;
}

export function createSharedSkeleton(): SharedSkeleton {
  const skeleton = new THREE.Skeleton([], []);
  return {
    skeleton,
    enlist: (bones, inverses) => {
      const first = skeleton.bones.length;
      skeleton.bones.push(...bones);
      skeleton.boneInverses.push(...inverses);
      skeleton.boneMatrices = new Float32Array(skeleton.bones.length * 16);
      skeleton.boneTexture?.dispose();
      skeleton.boneTexture = null; // three.js makes a new one at the next frame
      return first;
    },
    dispose: () => skeleton.dispose(),
  };
}

/** The same shapes on another stretch of the shared skeleton: everything but the bone numbers is shared. */
export function onBones(shapes: readonly THREE.BufferGeometry[], firstBone: number): THREE.BufferGeometry[] {
  const from = shapes[0].getAttribute('skinIndex');
  const joints = new Uint16Array(from.count * 4);
  for (let i = 0; i < from.count; i++) for (let k = 0; k < 4; k++) joints[i * 4 + k] = from.getComponent(i, k) + firstBone;
  const skinIndex = new THREE.BufferAttribute(joints, 4);
  return shapes.map((g) => {
    const own = new THREE.BufferGeometry();
    for (const n of Object.keys(g.attributes)) own.setAttribute(n, n === 'skinIndex' ? skinIndex : g.attributes[n]);
    shareIndex(g, own);
    return own;
  });
}
