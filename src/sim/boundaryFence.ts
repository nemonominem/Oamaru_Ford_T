import * as THREE from 'three';
import { WORLD_EDGE, getTerrainHeightAndSurface } from './terrain';

// U-056 (Gilles 15 Dec, on C-102): the world edge stops the car like a wall but nothing showed there.
// Where the edge runs through open country (north, west and south; the east edge is harbour) it is drawn
// as a 1914 farm boundary fence: split timber posts with plain wire, strainer posts at the corners and ends.
// The collider stays the WORLD_EDGE stop in physics.ts; the fence sits just past the car's bumper at the stop.

/** Distance from the WORLD_EDGE stop line to the fence line: the car's hull reaches ~1.7 m past its centre. */
export const BOUNDARY_FENCE_OFFSET = 1.8;
/** The fence ends where it meets the harbour seawalls (water starts at about x 107.5 on both ends). */
export const BOUNDARY_FENCE_EAST_END_X = 104;
export const BOUNDARY_FENCE_POST_SPACING = 3.0;
export const BOUNDARY_FENCE_WIRE_HEIGHTS = [0.22, 0.4, 0.58, 0.76, 0.93, 1.07] as const;
const POST_TOP = 1.12;
const STRAINER_TOP = 1.32;

export interface BoundaryFencePost {
  x: number;
  z: number;
  y: number;
  strainer: boolean;
  /** Small fixed lean and twist so the line does not look ruled. */
  lean: number;
  twist: number;
}

/** The fence line: from the north seawall west along the north edge, down the west edge, east along the south edge. */
export function boundaryFenceLine(): [number, number][] {
  const o = BOUNDARY_FENCE_OFFSET;
  const north = WORLD_EDGE.minZ - o;
  const south = WORLD_EDGE.maxZ + o;
  const west = WORLD_EDGE.minX - o;
  return [
    [BOUNDARY_FENCE_EAST_END_X, north],
    [west, north],
    [west, south],
    [BOUNDARY_FENCE_EAST_END_X, south],
  ];
}

/** Posts along the fence line, ground heights from the same terrain sampler that builds the terrain mesh. */
export function boundaryFencePosts(): BoundaryFencePost[] {
  const line = boundaryFenceLine();
  const posts: BoundaryFencePost[] = [];
  let seed = 9173;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s];
    const [bx, bz] = line[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / BOUNDARY_FENCE_POST_SPACING));
    // Corner posts belong to the segment that starts there; the last segment also takes its end post.
    const last = s === line.length - 2 ? n : n - 1;
    for (let i = 0; i <= last; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const strainer = i === 0 || i === n || i % 33 === 0;
      posts.push({
        x,
        z,
        y: getTerrainHeightAndSurface(x, z, true, true).height,
        strainer,
        lean: strainer ? 0 : rand() * 0.05,
        twist: rand() * 0.3,
      });
    }
  }
  return posts;
}

/** Builds the fence meshes (three instanced meshes). `track` registers geometry and materials for disposal. */
export function buildBoundaryFence(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'boundary-fence';
  const posts = boundaryFencePosts();
  const postMat = track(new THREE.MeshStandardMaterial({ color: 0x6f5d48, roughness: 0.96 }));
  const wireMat = track(new THREE.MeshStandardMaterial({ color: 0x8d908a, roughness: 0.45, metalness: 0.4 }));
  const postGeo = track(new THREE.BoxGeometry(0.12, POST_TOP + 0.2, 0.1));
  const strainerGeo = track(new THREE.CylinderGeometry(0.1, 0.12, STRAINER_TOP + 0.25, 7));
  // Three-sided and open at the ends: a wire is a pixel wide at 10 m, and there are six to a span all round the town.
  const wireGeo = track(new THREE.CylinderGeometry(0.0105, 0.0105, 1, 3, 1, true));
  wireGeo.rotateZ(Math.PI / 2);

  const plain = posts.filter((p) => !p.strainer);
  const strainers = posts.filter((p) => p.strainer);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, plain.length);
  const strainerInst = new THREE.InstancedMesh(strainerGeo, postMat, strainers.length);
  const spans = posts.length - 1;
  const wireInst = new THREE.InstancedMesh(wireGeo, wireMat, spans * BOUNDARY_FENCE_WIRE_HEIGHTS.length);
  const dummy = new THREE.Object3D();

  plain.forEach((p, i) => {
    dummy.position.set(p.x, p.y + (POST_TOP - 0.2) / 2, p.z);
    dummy.rotation.set(p.lean, p.twist, -p.lean * 0.6);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  });
  strainers.forEach((p, i) => {
    dummy.position.set(p.x, p.y + (STRAINER_TOP - 0.25) / 2, p.z);
    dummy.rotation.set(0, p.twist, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    strainerInst.setMatrixAt(i, dummy.matrix);
  });
  let w = 0;
  for (let i = 0; i < spans; i++) {
    const a = posts[i];
    const b = posts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const flat = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    for (const h of BOUNDARY_FENCE_WIRE_HEIGHTS) {
      const ya = a.y + h;
      const yb = b.y + h;
      dummy.position.set((a.x + b.x) / 2, (ya + yb) / 2 - 0.012, (a.z + b.z) / 2);
      // Euler XYZ with x = 0 applies the pitch (z) first, then the yaw (y): the wire follows the slope.
      dummy.rotation.set(0, yaw, Math.atan2(yb - ya, flat));
      dummy.scale.set(Math.hypot(flat, yb - ya), 1, 1);
      dummy.updateMatrix();
      wireInst.setMatrixAt(w++, dummy.matrix);
    }
  }
  postInst.castShadow = true;
  strainerInst.castShadow = true;
  wireInst.castShadow = false;
  postInst.computeBoundingSphere();
  strainerInst.computeBoundingSphere();
  wireInst.computeBoundingSphere();
  group.add(postInst, strainerInst, wireInst);
  return group;
}
