// One copy of a skinned figure (GLB) for the scene. SkeletonUtils.clone gives every skinned mesh of the figure a
// skeleton of its own, although they hang on the same bones; three.js keeps one bone texture for each skeleton and
// fills it again every frame. Here the meshes of one figure share one skeleton, so a figure costs one bone texture
// however many pieces it has (the drivers have up to twelve). Use this for every skinned figure.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export function cloneFigure(source: THREE.Object3D): THREE.Object3D {
  const root = cloneSkinned(source);
  shareSkeletons(root);
  return root;
}

/** Give meshes whose skeletons have the same bones in the same rest pose one skeleton. */
export function shareSkeletons(root: THREE.Object3D): void {
  const kept: THREE.Skeleton[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const own = mesh.skeleton;
    const same = kept.find(
      (s) =>
        s.bones.length === own.bones.length &&
        s.bones.every((b, i) => b === own.bones[i] && s.boneInverses[i].equals(own.boneInverses[i]))
    );
    if (same) mesh.skeleton = same;
    else kept.push(own);
  });
}
