import * as THREE from 'three';
import { coarserIndices } from './coarserSkin';

/**
 * A figure whose shadow is thrown by a simpler shape than the one you see (C-141, U-062): a cell of the shadow map is several
 * centimetres wide, so finer corners cost triangles twice and show once. Both shapes use the same vertices. The simpler one lies
 * behind the visible one in the index; three.js calls the mesh round each draw into the shadow map, and there only that part is drawn.
 */
export function setShadowShape(geo: THREE.BufferGeometry, shadowIndex: ArrayLike<number>): void {
  const seen = geo.index ?? new THREE.BufferAttribute(Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i), 1);
  const both = new Uint32Array(seen.count + shadowIndex.length);
  both.set(seen.array);
  both.set(shadowIndex, seen.count);
  geo.setIndex(new THREE.BufferAttribute(geo.attributes.position.count > 65535 ? both : new Uint16Array(both), 1));
  markSeen(geo, seen.count);
}

/** For a geometry whose index already holds both: the first `seen` corners are the visible shape. */
export function markSeen(geo: THREE.BufferGeometry, seen: number): void {
  geo.setDrawRange(0, seen);
  geo.userData.seenIndices = seen;
}

/** Hands the index of `from`, with its two parts, to `to`. */
export function shareIndex(from: THREE.BufferGeometry, to: THREE.BufferGeometry): void {
  to.setIndex(from.index);
  if (from.userData.seenIndices !== undefined) markSeen(to, from.userData.seenIndices);
}

const before = (_r: unknown, _o: unknown, _c: unknown, _s: unknown, geo: THREE.BufferGeometry) => geo.setDrawRange(geo.userData.seenIndices ?? 0, Infinity);
const after = (_r: unknown, _o: unknown, _c: unknown, _s: unknown, geo: THREE.BufferGeometry) => geo.setDrawRange(0, geo.userData.seenIndices ?? Infinity);

export function throwSimpleShadow(mesh: THREE.Mesh): void {
  mesh.castShadow = true;
  mesh.onBeforeShadow = before;
  mesh.onAfterShadow = after;
}

/**
 * For a thing of open skins (a hood, a mudguard): its shadow shape is there twice, the second time turned over. The shadow map is drawn
 * from the backs of surfaces only, so without this a skin that faces the sun throws none. (`shadowSide: DoubleSide` would do the same for
 * one more shader program.) Not for what shadows fall on: it would stripe itself.
 */
export function shadowFromBothSides(geo: THREE.BufferGeometry): void {
  const index = geo.index?.array ?? Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i);
  const seen = geo.userData.seenIndices as number | undefined;
  const thrown = Array.from(index.slice(seen ?? 0));
  const turned = thrown.map((_, i) => thrown[i - (i % 3) + (2 - (i % 3))]);
  if (seen !== undefined) geo.setIndex(Array.from(index.slice(0, seen)));
  setShadowShape(geo, [...thrown, ...turned]);
}

/**
 * The shadow of a figure with a picture needs no picture; with it three.js would compile one more shadow program, and the limit is
 * full (tools/visual/budget-baseline.json). Call it last: it wraps what the mesh already does before its shadow is drawn.
 */
export function shadowWithoutPicture(mesh: THREE.Mesh): void {
  const first = mesh.onBeforeShadow;
  mesh.onBeforeShadow = (renderer, object, camera, shadowCamera, geometry, depthMaterial, group) => {
    (depthMaterial as THREE.MeshDepthMaterial).map = null;
    first.call(mesh, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
  };
}

/**
 * Gives everything under `root` that throws a shadow a simpler shape to throw it with, no corner moved by more than `errorM`; what is
 * smaller than that throws none. For things built once and always near, like the player's car. Shapes are in metres of the world, so
 * place and scale `root` first. A mesh with several materials keeps its own shape.
 */
export function simplifyShadows(root: THREE.Object3D, errorM: number): void {
  const scale = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow || Array.isArray(mesh.material)) return;
    const geo = mesh.geometry;
    if (geo.userData.seenIndices === undefined) {
      mesh.getWorldScale(scale);
      const size = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      if (!(mesh as THREE.InstancedMesh).isInstancedMesh && geo.boundingSphere!.radius * size < errorM) {
        mesh.castShadow = false;
        return;
      }
      const index = geo.index?.array ?? Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i);
      const simple = coarserIndices(geo.attributes.position.array, index, [errorM / size])[0];
      if (simple.length > index.length * 0.8) return;
      setShadowShape(geo, simple);
    }
    throwSimpleShadow(mesh);
  });
}
