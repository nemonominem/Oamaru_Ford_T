import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * C-117: parts of a building that never move are joined into one mesh per material, once the town stands. Same triangles
 * in the same places with the same materials, so the same picture; a building goes from some 100 draw calls and scene
 * nodes to about ten. The builders keep adding part by part: they need to know nothing about this.
 *
 * A part stays by itself when it moves (`userData.moves` on it or on a group above it), when it is walked on or asked
 * for by name of its surface (`userData.surfaceLabel`), when it is see-through (three.js sorts those one by one, by
 * distance), or when it is of a kind that is not plain triangles (instances, skins, several materials).
 *
 * Call it after everything that reads the parts one by one, such as the post colliders (propColliders.ts). The QA audit
 * that measures parts asks `partsOf()`.
 */
const PARTS = new WeakMap<THREE.Object3D, readonly { mesh: THREE.Mesh; toRoot: THREE.Matrix4 }[]>();

/** The parts a joined mesh was made of; any other mesh is its own only part. Their world matrices are those of the moment they were joined. */
export function partsOf(mesh: THREE.Mesh): readonly THREE.Mesh[] {
  return PARTS.get(mesh)?.map((p) => p.mesh) ?? [mesh];
}

/** The joined mesh made again with another shape for each part, or without it (`null`): what drawBudget.ts draws from far off. Null when nothing is left. */
export function joinedWith(mesh: THREE.Mesh, shapeOf: (part: THREE.Mesh) => THREE.BufferGeometry | null): THREE.BufferGeometry | null {
  const pieces = PARTS.get(mesh)!.flatMap(({ mesh: part, toRoot }) => {
    const shape = shapeOf(part);
    return shape ? [placed(shape, toRoot)] : [];
  });
  return pieces.length ? merged(pieces, mesh.name) : null;
}

export interface JoinRule {
  /** For parts spread over the town: only those whose middles lie in the same square of this side are joined, so three.js can still leave out what is not in view. */
  tileM?: number;
  /** Join what is walked on too. The parts keep their place in the world, so whoever holds them can go on asking them for the ground. */
  walkedOn?: boolean;
}

function stays(mesh: THREE.Mesh, { walkedOn = false }: JoinRule): boolean {
  const material = mesh.material;
  const kind = mesh as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
  return (
    Array.isArray(material) || material.transparent || kind.isInstancedMesh === true || kind.isSkinnedMesh === true ||
    mesh.children.length > 0 || (!walkedOn && mesh.userData.surfaceLabel !== undefined) || mesh.geometry.morphAttributes.position !== undefined ||
    mesh.geometry.drawRange.start !== 0 || mesh.geometry.drawRange.count !== Infinity ||
    mesh.customDepthMaterial !== undefined || mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
    mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow
  );
}

/** Meshes with the same key can be one mesh. */
function keyOf(mesh: THREE.Mesh): string {
  const attributes = Object.entries(mesh.geometry.attributes)
    .map(([name, a]) => `${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`)
    .sort();
  return [(mesh.material as THREE.Material).uuid, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, mesh.layers.mask, mesh.frustumCulled, ...attributes].join('|');
}

const middle = new THREE.Vector3();
function tileOf(mesh: THREE.Mesh, toRoot: THREE.Matrix4, { tileM }: JoinRule): string {
  if (tileM === undefined) return '';
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  middle.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(toRoot);
  return `|${Math.floor(middle.x / tileM)},${Math.floor(middle.z / tileM)}`;
}

/** The part's triangles where they stand in the building. */
function placed(from: THREE.BufferGeometry, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(from.attributes)) geo.setAttribute(name, a.clone() as THREE.BufferAttribute);
  const index = from.index ? Array.from(from.index.array) : Array.from({ length: from.attributes.position.count }, (_, i) => i);
  // A mirrored part is drawn by three.js with its triangles the other way round; joined, they have to be turned.
  if (toRoot.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  geo.setIndex(index);
  return geo.applyMatrix4(toRoot);
}

function merged(pieces: THREE.BufferGeometry[], of: string): THREE.BufferGeometry {
  const geometry = mergeGeometries(pieces);
  pieces.forEach((p) => p.dispose());
  if (!geometry) throw new Error(`joinStillParts: parts of ${of} do not fit together`);
  return geometry;
}

/** Joins the still parts under `root`. Returns the new geometries, which the caller disposes. */
export function joinStillParts(root: THREE.Object3D, rule: JoinRule = {}): THREE.BufferGeometry[] {
  root.updateWorldMatrix(true, true);
  const alike = new Map<string, { mesh: THREE.Mesh; toRoot: THREE.Matrix4 }[]>();
  const walk = (o: THREE.Object3D, toParent: THREE.Matrix4 | null) => {
    if (!o.visible || o.userData.moves) return;
    const toRoot = toParent ? toParent.clone().multiply(o.matrix) : new THREE.Matrix4();
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && toParent && !stays(mesh, rule)) {
      const key = keyOf(mesh) + tileOf(mesh, toRoot, rule);
      const list = alike.get(key);
      if (list) list.push({ mesh, toRoot });
      else alike.set(key, [{ mesh, toRoot }]);
    }
    for (const child of o.children) walk(child, toRoot);
  };
  walk(root, null);

  const made: THREE.BufferGeometry[] = [];
  for (const list of alike.values()) {
    if (list.length < 2) continue;
    const geometry = merged(list.map(({ mesh, toRoot }) => placed(mesh.geometry, toRoot)), root.userData.subject ?? root.name);
    const first = list[0].mesh;
    const joined = new THREE.Mesh(geometry, first.material);
    joined.name = 'joined-parts';
    joined.castShadow = first.castShadow;
    joined.receiveShadow = first.receiveShadow;
    joined.renderOrder = first.renderOrder;
    joined.layers.mask = first.layers.mask;
    joined.frustumCulled = first.frustumCulled;
    PARTS.set(joined, list);
    const gone = new Set<THREE.Object3D>(list.map(({ mesh }) => mesh));
    // The parts keep their `parent`, so that an audit can still say where in the building they belong.
    for (const parent of new Set(list.map(({ mesh }) => mesh.parent!))) parent.children = parent.children.filter((c) => !gone.has(c));
    root.add(joined);
    made.push(geometry);
  }
  return made;
}
