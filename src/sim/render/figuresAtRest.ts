import * as THREE from 'three';
import type { DrawFollower } from './drawBudget';
import type { SharedSkeleton } from '../sharedSkeleton';

/**
 * C-199: before every picture, says which figures of the shared skeleton are about to be drawn, by the camera or into the sun's shadow map.
 * The others rest (sharedSkeleton.ts). The questions are three.js's own, asked early: shown, on the camera's layers, sphere in the frustum.
 * So a figure can never be drawn from bones that rested. Follow it last (`DistanceTiers.follow`): the tiers decide the layers first.
 */
export function createFiguresAtRest(shared: Pick<SharedSkeleton, 'rest'>, sun: THREE.DirectionalLight): DrawFollower {
  const view = new THREE.Frustum();
  const m = new THREE.Matrix4();
  return (camera) => {
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let shade: THREE.Frustum | null = null;
    if (sun.castShadow) {
      sun.updateWorldMatrix(true, false);
      sun.target.updateWorldMatrix(true, false);
      sun.shadow.updateMatrices(sun);
      shade = sun.shadow.getFrustum();
    }
    shared.rest((mesh) => {
      if (!mesh.layers.test(camera.layers)) return false;
      let top: THREE.Object3D = mesh;
      for (; top.visible; top = top.parent) if (!top.parent) break;
      if (!top.visible || !(top as THREE.Scene).isScene) return false;
      if (!mesh.frustumCulled) return true;
      mesh.updateWorldMatrix(true, false);
      return view.intersectsObject(mesh) || (shade !== null && mesh.castShadow && shade.intersectsObject(mesh));
    });
  };
}
