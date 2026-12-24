import * as THREE from 'three';

/**
 * A figure whose shadow is thrown by a simpler shape than the one you see (C-141, U-062): a cell of the shadow map is several
 * centimetres wide, so finer corners cost triangles twice and show once. Both shapes use the same vertices. The simpler one lies
 * behind the visible one in the index; three.js calls the mesh round each draw into the shadow map, and there only that part is drawn.
 */
export function setShadowShape(geo: THREE.BufferGeometry, shadowIndex: ArrayLike<number>): void {
  const seen = geo.index!;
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
