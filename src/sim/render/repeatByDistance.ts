import * as THREE from 'three';
import { DRAW_RULES, type DrawFollower } from './drawBudget';
import { throwSimpleShadow } from './shadowShape';

/** A thing this many times its height out of view may still throw its shadow into it: the sun 20 degrees up. */
const SHADOW_REACH = 2.75;

/**
 * C-208: a thing that stands many times in the town (lamps, poles), drawn with the shape its distance asks for. All that share a shape are
 * one draw call. `shapes`: near first, then one per DRAW_RULES.tiers, each within that tier's limits; null where nothing is worth drawing.
 * What is out of the camera's view is left out, unless its shadow may fall into the picture. With `castShadow` every shape holds a shape for
 * its shadow too (setShadowShape).
 *
 * What stands in very different sizes says which size its far shapes were made for (`madeForM`, the smaller of width and height): one that is
 * larger looks as if it stood nearer by as much, and changes later.
 *
 * `follow` goes to createDistanceTiers().follow(). Until its first call every one stands there in its near shape, for whoever reads the built
 * world (propColliders.ts).
 */
export function repeatByDistance(
  name: string,
  shapes: readonly (THREE.BufferGeometry | null)[],
  material: THREE.Material,
  at: readonly THREE.Matrix4[],
  { castShadow = false, madeForM }: { castShadow?: boolean; madeForM?: number } = {}
): { group: THREE.Group; follow: DrawFollower } {
  if (shapes.length !== DRAW_RULES.tiers.length + 1 || !shapes[0]) throw new Error(`repeatByDistance: ${name} needs ${DRAW_RULES.tiers.length + 1} shapes, the first not empty`);
  const group = new THREE.Group();
  group.name = name;
  // Neighbouring tiers may share one shape: they share its mesh too.
  const distinct = [...new Set(shapes.filter((s) => s !== null))];
  const meshes = distinct.map((shape) => {
    const mesh = new THREE.InstancedMesh(shape, material, at.length);
    mesh.name = name;
    if (castShadow) throwSimpleShadow(mesh);
    mesh.frustumCulled = false; // done here, one by one
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });
  const meshOf = shapes.map((s) => (s ? distinct.indexOf(s) : -1));
  if (!distinct[0].boundingSphere) distinct[0].computeBoundingSphere();
  const spheres = at.map((m) => distinct[0].boundingSphere!.clone().applyMatrix4(m));
  const reach = spheres.map((s) => (castShadow ? new THREE.Sphere(s.center, s.radius * (1 + 2 * SHADOW_REACH)) : s));
  const nearer = at.map((m) => {
    if (!madeForM) return 1;
    const e = m.elements;
    return Math.max(1, Math.min(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6])) / madeForM);
  });
  const tier: number[] = at.map(() => 0);
  /** What each mesh holds now, to send the graphics card only what changed. */
  const held = meshes.map(() => '');
  const lists: number[][] = meshes.map(() => []);

  const show = () =>
    meshes.forEach((mesh, k) => {
      const key = lists[k].join();
      if (key === held[k]) return;
      held[k] = key;
      lists[k].forEach((from, to) => mesh.setMatrixAt(to, at[from]));
      mesh.count = lists[k].length;
      mesh.instanceMatrix.needsUpdate = true;
    });
  at.forEach((_, i) => lists[0].push(i));
  show();

  const frustum = new THREE.Frustum();
  const toClip = new THREE.Matrix4();
  const follow: DrawFollower = (camera, zoom, full, picked) => {
    const e = camera.matrixWorld.elements;
    frustum.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
    const whole = full || (picked?.(meshes[0]) ?? false);
    for (const list of lists) list.length = 0;
    spheres.forEach((sphere, i) => {
      const { x, y, z } = sphere.center;
      const d = Math.hypot(x - e[12], y - e[13], z - e[14]);
      let now = 0;
      DRAW_RULES.tiers.forEach((t, k) => {
        if ((d * zoom) / nearer[i] >= t.fromM * (tier[i] > k ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis)) now = k + 1;
      });
      tier[i] = now;
      const k = meshOf[whole ? 0 : now];
      const seen = d < DRAW_RULES.behindBuildings.fromM ? reach[i] : sphere; // the shadow map ends before that distance
      if (k >= 0 && frustum.intersectsSphere(seen)) lists[k].push(i);
    });
    show();
  };
  return { group, follow };
}
