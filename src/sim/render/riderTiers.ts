import * as THREE from 'three';
import { coarserIndices } from './coarserSkin';
import { DRAW_RULES, type DrawFollower } from './drawBudget';
import { simplifyMesh } from './meshSimplify';
import { setShadowShape, shadowWithoutPicture, throwSimpleShadow } from './shadowShape';

/**
 * Near and far shapes of what is in the player's car: its two people and the steering wheel.
 *
 * The people are those whose colours are a picture (organic.py, spec "texture"): Gilles and Amanda (U-072), also while they wait in the street. Close to they are the
 * full model. From DRAW_RULES.riders.fromM on, in the chase view above all, fewer triangles join the same vertices: finest on the head,
 * coarsest on the hands and on the legs, which are down in the footwell; on foot legs and coat tails are seen, and cost more (`onFootErrorM`). The picture stays: a colour on each corner instead smeared the print of her dress.
 * Its seams are open edges of the mesh, which simplifyMesh() holds in place.
 */
export interface RiderTiers {
  /** Give every skinned mesh under `figure` its far shape and a simple shadow. Once, after settleShape(). `onFoot`: the legs are in sight. */
  add: (figure: THREE.Object3D, onFoot?: boolean) => void;
  /** Takes a figure out again, when another driver takes the wheel. */
  remove: (figure: THREE.Object3D) => void;
  /** The same for something plain of one material that is only looked at from the driver's seat, such as the steering wheel. */
  addFitting: (root: THREE.Object3D) => void;
  /** For createDistanceTiers().follow(). */
  follow: DrawFollower;
}

type Part = keyof typeof DRAW_RULES.riders.errorM;
const PART_BONES: readonly [Part, RegExp][] = [
  ['head', /^head/],
  ['legs', /^(thigh|knee|shin|foot)/],
  ['hands', /^(hand|grip|index|middle|ring|pinky|thumb)/],
];

/** The triangles of each part: those whose three corners hang mainly on its bones; the rest is `body`. */
function partsOf(mesh: THREE.SkinnedMesh): Record<Part, number[]> {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const on = (v: number, bones: RegExp) => {
    let weight = 0;
    for (let k = 0; k < 4; k++) if (bones.test(names[skinIndex.getComponent(v, k)])) weight += skinWeight.getComponent(v, k);
    return weight > 0.5;
  };
  const out: Record<Part, number[]> = { head: [], legs: [], hands: [], body: [] };
  const index = mesh.geometry.index!.array;
  for (let i = 0; i < index.length; i += 3) {
    const face = [index[i], index[i + 1], index[i + 2]];
    out[PART_BONES.find(([, bones]) => face.every((v) => on(v, bones)))?.[0] ?? 'body'].push(...face);
  }
  return out;
}

/** The same vertex buffers with another index, and `shadow` as the shape that throws the shadow. */
function shapeOf(from: THREE.BufferGeometry, index: number[], shadow: ArrayLike<number>): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(from.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(index);
  setShadowShape(geometry, shadow);
  return geometry;
}

/** The two shapes of a figure's mesh: worked out once for a model, whatever the number of its copies. */
type Shapes = WeakMap<THREE.BufferGeometry, { near: THREE.BufferGeometry; far: THREE.BufferGeometry }>;
const seatedShapes: Shapes = new WeakMap();
const walkingShapes: Shapes = new WeakMap();
function riderShapes(mesh: THREE.SkinnedMesh, onFoot: boolean) {
  const shapesOf = onFoot ? walkingShapes : seatedShapes;
  let shapes = shapesOf.get(mesh.geometry);
  if (!shapes) {
    const full = Array.from(mesh.geometry.index!.array);
    const positions = mesh.geometry.getAttribute('position').array;
    const shadow = coarserIndices(positions, full, [DRAW_RULES.carShadowErrorM])[0];
    const normal = mesh.geometry.getAttribute('normal');
    const colours = Float32Array.from({ length: normal.count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3)); // see normalMetres
    const colourMetres = DRAW_RULES.riders.normalMetres;
    const errorM = { ...DRAW_RULES.riders.errorM, ...(onFoot && DRAW_RULES.riders.onFootErrorM) };
    const lighter = (Object.entries(partsOf(mesh)) as [Part, number[]][]).flatMap(([part, index]) =>
      index.length ? Array.from(simplifyMesh({ positions, index, colours, colourMetres }, [errorM[part]])[0]) : []
    );
    shapes = { near: shapeOf(mesh.geometry, full, shadow), far: shapeOf(mesh.geometry, lighter, shadow) };
    shapesOf.set(mesh.geometry, shapes);
  }
  return shapes;
}

const plainShapes: Shapes = new WeakMap();
function fittingShapes(from: THREE.BufferGeometry, errorM: number) {
  let shapes = plainShapes.get(from);
  if (!shapes) {
    const positions = from.getAttribute('position').array;
    const full = from.index ? Array.from(from.index.array) : Array.from({ length: positions.length / 3 }, (_, i) => i);
    const [lighter, shadow] = coarserIndices(positions, full, [errorM, DRAW_RULES.carShadowErrorM]);
    shapes = { near: shapeOf(from, full, shadow), far: shapeOf(from, lighter, shadow) };
    plainShapes.set(from, shapes);
  }
  return shapes;
}

export function createRiderTiers(): RiderTiers {
  const tiered: { mesh: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];

  const add: RiderTiers['add'] = (figure, onFoot = false) => {
    figure.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isMesh && !mesh.isSkinnedMesh) return tierFitting(mesh, 'rider'); // a hat (headgear.ts)
      if (!mesh.isSkinnedMesh) return;
      const { near, far } = riderShapes(mesh, onFoot);
      mesh.geometry = near;
      throwSimpleShadow(mesh);
      shadowWithoutPicture(mesh);
      mesh.userData.layer = 'rider';
      tiered.push({ mesh, near, far });
    });
  };

  const remove: RiderTiers['remove'] = (figure) => {
    figure.traverse((o) => {
      const at = tiered.findIndex((t) => t.mesh === o);
      if (at >= 0) tiered.splice(at, 1);
    });
  };

  const tierFitting = (mesh: THREE.Mesh, layer: 'rider' | 'fitting') => {
    const { near, far } = fittingShapes(mesh.geometry, layer === 'rider' ? DRAW_RULES.riders.hatErrorM : DRAW_RULES.riders.fittingErrorM);
    mesh.geometry = near;
    throwSimpleShadow(mesh);
    mesh.userData.layer = layer;
    tiered.push({ mesh, near, far });
  };
  const addFitting: RiderTiers['addFitting'] = (root) => root.traverse((o) => (o as THREE.Mesh).isMesh && tierFitting(o as THREE.Mesh, 'fitting'));

  const follow: DrawFollower = (camera, zoom, full, picked) => {
    const e = camera.matrixWorld.elements;
    for (const { mesh, near, far } of tiered) {
      // The camera is where it is now, and three.js moves the car's meshes only while it draws: without this they stand where the last picture
      // left them, and after a long frame at speed the driver's own wheel counts as far off and shows its corners (C-226).
      mesh.updateWorldMatrix(true, false);
      const m = mesh.matrixWorld.elements;
      const d = Math.hypot(m[12] - e[12], m[13] - e[13], m[14] - e[14]) * zoom;
      const line = DRAW_RULES.riders.fromM * (mesh.geometry === far ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis);
      mesh.geometry = !full && !picked?.(mesh) && d >= line ? far : near;
    }
  };
  return { add, remove, addFitting, follow };
}
