/** C-098: stands the drawn street props where a contact world has knocked them. */
import * as THREE from 'three';
import type { LoosePropPose } from '../contacts/contactWorld';
import { LOOSE_PROP_PARTS, LOOSE_PROPS } from '../contacts/looseProps';

export interface LoosePropMeshes {
  update: (poses: readonly LoosePropPose[]) => void;
  /** Every prop back as the world drew it. */
  putBack: () => void;
}

export function createLoosePropMeshes(groups: ReadonlyMap<string, THREE.Group>): LoosePropMeshes {
  const parts = new Map<string, { node: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  for (const o of LOOSE_PROPS) {
    const drawn = groups.get(o.id);
    if (!drawn) continue;
    const specs = LOOSE_PROP_PARTS[o.kind];
    const children = [...drawn.children];
    specs.forEach((spec, i) => {
      let node: THREE.Object3D = drawn;
      if (spec.meshes !== 'all') {
        // This part comes loose on its own: its meshes get a group of their own, standing exactly where the prop stood.
        node = new THREE.Group();
        node.position.copy(drawn.position);
        node.quaternion.copy(drawn.quaternion);
        for (const m of spec.meshes) node.add(children[m]);
        drawn.parent?.add(node);
      }
      parts.set(`${o.id}/${i}`, { node, position: node.position.clone(), quaternion: node.quaternion.clone() });
    });
  }
  return {
    putBack: () => {
      for (const part of parts.values()) {
        part.node.position.copy(part.position);
        part.node.quaternion.copy(part.quaternion);
      }
    },
    update: (poses) => {
      for (const p of poses) {
        const part = parts.get(`${p.id}/${p.part}`);
        if (!part) continue;
        if (p.moved) {
          part.node.position.set(p.x, p.y, p.z);
          part.node.quaternion.set(p.qx, p.qy, p.qz, p.qw);
        } else {
          part.node.position.copy(part.position);
          part.node.quaternion.copy(part.quaternion);
        }
      }
    },
  };
}
