// The shape a figure's clothes take when it sits (U-074). A figure in a long coat comes from Blender with the morph target "seated",
// the coat's skirt laid on the thighs (tools/assets/builders/organic_coat.py). A figure in the car sits for good and a walker never does, so the
// shape is written into the figure's own vertices once: no morphing per frame, no extra shader program.
import * as THREE from 'three';

/** Gives every skinned mesh of `figure` its seated or its standing shape for good. Copies share nothing they change. */
export function settleShape(figure: THREE.Object3D, seated: boolean): void {
  figure.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.geometry.morphAttributes.position) return;
    const slot = mesh.morphTargetDictionary?.seated;
    const from = mesh.geometry;
    const settled = new THREE.BufferGeometry();
    settled.setIndex(from.index);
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
    mesh.geometry = settled;
    mesh.morphTargetInfluences = undefined;
    mesh.morphTargetDictionary = undefined;
  });
}
