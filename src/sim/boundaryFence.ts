import * as THREE from 'three';
import { COUNTRY_ROADS, gateHalfWidth } from './countryRoads';
import { WORLD_EDGE, getTerrainHeightAndSurface } from './terrain';

// U-056 (Gilles 15 Dec, on C-102): the world edge stops the car like a wall but nothing showed there.
// Where the edge runs through open country (north, west and south; the east edge is harbour) it is drawn
// as a 1914 farm boundary fence: split timber posts with plain wire, strainer posts at the corners and ends.
// The collider stays the WORLD_EDGE stop in physics.ts; the fence sits just past the car's bumper at the stop.
// C-157: where a country road leaves the town (countryRoads.ts) the fence opens: a strainer post each side of
// the road's mouth and no wire across it. countryside.ts hangs the gate there.

/** Distance from the WORLD_EDGE stop line to the fence line: the car's hull reaches ~1.7 m past its centre. */
export const BOUNDARY_FENCE_OFFSET = 1.8;
/** The fence ends where it meets the harbour seawalls (water starts at about x 107.5 on both ends). */
export const BOUNDARY_FENCE_EAST_END_X = 104;
export const BOUNDARY_FENCE_POST_SPACING = 3.0;
export const BOUNDARY_FENCE_WIRE_HEIGHTS = [0.22, 0.4, 0.58, 0.76, 0.93, 1.07] as const;
/** How a post-and-wire fence looks. countryside.ts draws the paddock fences from the same numbers. */
export const FENCE_LOOK = {
  postTopM: 1.12,
  postBuriedM: 0.2,
  postWidthM: 0.12,
  postDepthM: 0.1,
  postColour: 0x6f5d48,
  postRoughness: 0.96,
  wireColour: 0x8d908a,
  wireRoughness: 0.45,
  wireMetalness: 0.4,
  /** A wire's centre hangs this far below its staple. */
  wireDropM: 0.012,
} as const;
const POST_TOP = FENCE_LOOK.postTopM;
const STRAINER_TOP = 1.32;

export interface BoundaryFencePost {
  x: number;
  z: number;
  y: number;
  strainer: boolean;
  /** Small fixed lean and twist so the line does not look ruled. */
  lean: number;
  twist: number;
  /** C-157: true on the post at the near side of a road's mouth: no wire runs from it to the next post. */
  gateAfter?: boolean;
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
  const sides = ['north', 'west', 'south'] as const;
  for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s];
    const [bx, bz] = line[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / BOUNDARY_FENCE_POST_SPACING));
    const side = sides[s];
    // `along` is x on the north and south lines, z on the west line (countryRoads.ts).
    const alongOf = (x: number, z: number) => (side === 'west' ? z : x);
    // Corner posts belong to the segment that starts there; the last segment also takes its end post.
    const last = s === line.length - 2 ? n : n - 1;
    const row: { t: number; strainer: boolean; gateAfter: boolean }[] = [];
    for (let i = 0; i <= last; i++) {
      const t = i / n;
      const along = alongOf(ax + (bx - ax) * t, az + (bz - az) * t);
      // No post in a road's mouth, and none within 0.6 m of its gate posts.
      if (COUNTRY_ROADS.some((r) => r.side === side && Math.abs(along - r.centre) < gateHalfWidth(r) + 0.6)) continue;
      row.push({ t, strainer: i === 0 || i === n || i % 33 === 0, gateAfter: false });
    }
    // A strainer each side of every road mouth on this line; the first one met carries no wire onward.
    for (const road of COUNTRY_ROADS) {
      if (road.side !== side) continue;
      const a0 = alongOf(ax, az);
      const a1 = alongOf(bx, bz);
      const tOf = (along: number) => (along - a0) / (a1 - a0);
      const ts = [tOf(road.centre - gateHalfWidth(road)), tOf(road.centre + gateHalfWidth(road))].sort((p, q) => p - q);
      if (ts[0] <= 0 || ts[1] >= 1) continue;
      row.push({ t: ts[0], strainer: true, gateAfter: true }, { t: ts[1], strainer: true, gateAfter: false });
    }
    row.sort((p, q) => p.t - q.t);
    // Beside a gate post the next post can be up to 3.6 m off: one more post half way keeps every span within the spacing.
    for (let i = row.length - 1; i > 0; i--) {
      if (row[i - 1].gateAfter || (row[i].t - row[i - 1].t) * len <= BOUNDARY_FENCE_POST_SPACING + 0.05) continue;
      row.splice(i, 0, { t: (row[i].t + row[i - 1].t) / 2, strainer: false, gateAfter: false });
    }
    for (const r of row) {
      const x = ax + (bx - ax) * r.t;
      const z = az + (bz - az) * r.t;
      posts.push({
        x,
        z,
        y: getTerrainHeightAndSurface(x, z, true, true).height,
        strainer: r.strainer,
        lean: r.strainer ? 0 : rand() * 0.05,
        twist: rand() * 0.3,
        ...(r.gateAfter ? { gateAfter: true } : {}),
      });
    }
  }
  return posts;
}

/** A wire stays one straight piece past posts that it would miss by no more than this: its own thickness. */
const WIRE_MISS_M = 0.02;
/** Longest straight piece: short enough to be left out with its tile when out of view (DRAW_RULES.instanceTileM). */
const WIRE_PIECE_M = 40;

/**
 * The straight pieces that the wires of a row of posts are made of, as pairs of post numbers. On level ground one piece passes many
 * posts: the same line on screen for a fraction of the triangles. `carries(i)` says whether wires run from post i to the next.
 */
export function wirePieces(posts: readonly { x: number; y: number; z: number }[], carries: (i: number) => boolean): [number, number][] {
  const pieces: [number, number][] = [];
  const straight = (from: number, to: number): boolean => {
    const [a, b] = [posts[from], posts[to]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const len = Math.hypot(dx, dz);
    if (len > WIRE_PIECE_M) return false;
    for (let k = from + 1; k < to; k++) {
      const p = posts[k];
      const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (len * len);
      if (!(t > 0 && t < 1)) return false;
      if (Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) > WIRE_MISS_M || Math.abs(a.y + (b.y - a.y) * t - p.y) > WIRE_MISS_M) return false;
    }
    return true;
  };
  for (let i = 0; i < posts.length - 1; ) {
    if (!carries(i)) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < posts.length - 1 && carries(end) && straight(i, end + 1)) end++;
    pieces.push([i, end]);
    i = end;
  }
  return pieces;
}

/** A fence post's box without the face in the ground. */
export function postGeometry(): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(FENCE_LOOK.postWidthM, POST_TOP + FENCE_LOOK.postBuriedM, FENCE_LOOK.postDepthM);
  // BoxGeometry's faces are +x, -x, +y, -y, +z, -z, six corners each.
  geo.setIndex(Array.from(geo.index!.array).filter((_, i) => i < 18 || i >= 24));
  geo.clearGroups();
  return geo;
}

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** Posts round a fenced rectangle, a strainer at each corner. The last post stands on the first, to close the wire. */
export function plotFencePosts(plot: { minX: number; maxX: number; minZ: number; maxZ: number }): BoundaryFencePost[] {
  const corners = [[plot.minX, plot.minZ], [plot.maxX, plot.minZ], [plot.maxX, plot.maxZ], [plot.minX, plot.maxZ], [plot.minX, plot.minZ]];
  const posts: BoundaryFencePost[] = [];
  const add = (x: number, z: number, strainer: boolean) => {
    const wobble = strainer ? 0 : Math.sin(x * 12.9 + z * 78.2);
    posts.push({ x, z, y: getTerrainHeightAndSurface(x, z, true, true).height, strainer, lean: wobble * 0.025, twist: wobble * 0.15 });
  };
  for (let s = 0; s < 4; s++) {
    const [ax, az] = corners[s];
    const [bx, bz] = corners[s + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / BOUNDARY_FENCE_POST_SPACING));
    for (let i = 0; i < n; i++) add(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, i === 0);
  }
  add(corners[4][0], corners[4][1], true);
  return posts;
}

/** Builds the boundary fence. `track` registers geometry and materials for disposal. */
export function buildBoundaryFence(track: Track): THREE.Group {
  const group = buildWireFence(track, boundaryFencePosts());
  group.name = 'boundary-fence';
  return group;
}

/** A row of posts with its wires, as three instanced meshes. */
export function buildWireFence(track: Track, posts: readonly BoundaryFencePost[]): THREE.Group {
  const group = new THREE.Group();
  const postMat = track(new THREE.MeshStandardMaterial({ color: FENCE_LOOK.postColour, roughness: FENCE_LOOK.postRoughness }));
  const wireMat = track(new THREE.MeshStandardMaterial({ color: FENCE_LOOK.wireColour, roughness: FENCE_LOOK.wireRoughness, metalness: FENCE_LOOK.wireMetalness }));
  const postGeo = track(postGeometry());
  const strainerGeo = track(new THREE.CylinderGeometry(0.1, 0.12, STRAINER_TOP + 0.25, 7));
  // Three-sided and open at the ends: a wire is a pixel wide at 10 m, and there are six to a span all round the town.
  const wireGeo = track(new THREE.CylinderGeometry(0.0105, 0.0105, 1, 3, 1, true));
  wireGeo.rotateZ(Math.PI / 2);

  const plain = posts.filter((p) => !p.strainer);
  const strainers = posts.filter((p) => p.strainer);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, plain.length);
  const strainerInst = new THREE.InstancedMesh(strainerGeo, postMat, strainers.length);
  const pieces = wirePieces(posts, (i) => !posts[i].gateAfter); // C-157: no wire across a road's mouth
  const wireInst = new THREE.InstancedMesh(wireGeo, wireMat, pieces.length * BOUNDARY_FENCE_WIRE_HEIGHTS.length);
  const dummy = new THREE.Object3D();

  plain.forEach((p, i) => {
    dummy.position.set(p.x, p.y + (POST_TOP - FENCE_LOOK.postBuriedM) / 2, p.z);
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
  for (const [from, to] of pieces) {
    const a = posts[from];
    const b = posts[to];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const flat = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    for (const h of BOUNDARY_FENCE_WIRE_HEIGHTS) {
      const ya = a.y + h;
      const yb = b.y + h;
      dummy.position.set((a.x + b.x) / 2, (ya + yb) / 2 - FENCE_LOOK.wireDropM, (a.z + b.z) / 2);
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
