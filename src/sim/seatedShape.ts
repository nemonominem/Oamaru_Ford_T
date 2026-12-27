// The shape a figure's lower body takes when it sits (U-074). A figure in a long coat comes from Blender with two: the skirt and legs that
// stand and, as the morph target "seated", those that sit (tools/assets/builders/organic_lap.py). In either shape the faces of the other are
// drawn together into a point. The back pressed flat for the seat is part of "seated" too (U-090), for some figures the only part. A figure in the car sits for good and a walker never does, so the shape is written into the figure's own
// vertices once and the faces without an area are dropped: no morphing per frame, no extra shader program, nothing drawn in vain.
import * as THREE from 'three';

/** Settled shapes by model: figures of one model in the car and in the street share them. */
const settledShapes = new WeakMap<THREE.BufferGeometry, Partial<Record<'seated' | 'standing', THREE.BufferGeometry>>>();

/** Gives every skinned mesh of `figure` its seated or its standing shape for good. Copies of one model in the same shape share it. */
export function settleShape(figure: THREE.Object3D, seated: boolean): void {
  figure.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.geometry.morphAttributes.position) return;
    const slot = mesh.morphTargetDictionary?.seated;
    const from = mesh.geometry;
    mesh.morphTargetInfluences = undefined;
    mesh.morphTargetDictionary = undefined;
    const known = settledShapes.get(from) ?? {};
    const shape = seated ? 'seated' : 'standing';
    settledShapes.set(from, known);
    if (known[shape]) {
      mesh.geometry = known[shape];
      return;
    }
    const settled = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(from.attributes)) {
      const change = seated && slot !== undefined ? (from.morphAttributes as Record<string, THREE.BufferAttribute[]>)[name]?.[slot] : undefined;
      if (!change) {
        settled.setAttribute(name, attribute);
        continue;
      }
      const own = attribute.clone() as THREE.BufferAttribute;
      for (let i = 0; i < own.count; i++) for (let c = 0; c < own.itemSize; c++) own.setComponent(i, c, own.getComponent(i, c) + change.getComponent(i, c));
      settled.setAttribute(name, own);
    }
    settled.setIndex(facesWithArea(settled.getAttribute('position'), from.index!));
    known[shape] = settled;
    mesh.geometry = settled;
  });
}

function facesWithArea(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | THREE.GLBufferAttribute, index: THREE.BufferAttribute): number[] {
  const at = position as THREE.BufferAttribute;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    [a, b, c].forEach((p, k) => p.fromBufferAttribute(at, face[k]));
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-16) kept.push(...face);
  }
  return kept;
}
