import * as THREE from 'three';
import { WORLD_EDGE, getTerrainHeightAndSurface } from './terrain';

// C-156 (Gilles, 24 Dec 2026: "The city is rather small and boxed in right now"): what lies beyond the boundary
// fence. Before this, the ground stopped 63 to 82 m past the fence and nothing stood on it.
//
// One table per kind of thing, one builder that reads them:
//   GROUND_MESH       the detailed ground of oamaruWorld.ts (it reads these numbers)
//   farCountryCells() the far ground, out to FAR_COUNTRY_REACH_M: paddocks in three colours and two roads
//   COUNTRY_ROADS     the roads that carry on from the town's streets (H-058: the inland road; Thames St north)
//   COUNTRY_FENCES    post-and-wire paddock fences (MOOD.md section 3; Gilles 15 Dec: wire fences, not walls)
//   COUNTRY_HEDGES    lengths of gorse hedge along the roads (H-057)
//   COUNTRY_HOUSES    generic unnamed cottages and one homestead (MOOD.md 2.5; colours H-031)
// Everything is outside the boundary fence, so the car cannot reach it: no colliders, no physics, no Rapier bodies.
// The car still stops at WORLD_EDGE. Drawing only (docs/TECHNICAL.md section 4.1): instanced, tiled by the world's
// own tileInstances() call, wires left out where they are under a pixel.

/** The detailed ground mesh: 480 x 560 m about (-15, 24). oamaruWorld.ts builds its heightfield from these. */
export const GROUND_MESH = { minX: -255, maxX: 225, minZ: -256, maxZ: 304 } as const;
/** How far the far ground reaches past the detailed ground. Fog (FogExp2 0.0042) hides it well before the end. */
export const FAR_COUNTRY_REACH_M = 480;
/** The far ground starts this far inside the detailed ground and this far below it, so no gap can show. */
const SEAM_OVERLAP_M = 8;
const SEAM_DROP_M = 0.6;
/** East of this the land is the harbour seawall and the sea; the far ground ends here and dips under the water. */
const FAR_COUNTRY_EAST_X = 105;
/** Fence wires are 1.8 cm thick: under half a pixel past 45 m (the far-actor line of DRAW_RULES). */
export const WIRE_DRAW_DISTANCE_M = 45;
const FENCE_OFFSET = 1.8; // the boundary fence stands this far outside WORLD_EDGE (boundaryFence.ts)
const POST_SPACING = 3;
const WIRE_HEIGHTS = [0.22, 0.4, 0.58, 0.76, 0.93, 1.07] as const;

const INNER = {
  minX: GROUND_MESH.minX + SEAM_OVERLAP_M,
  minZ: GROUND_MESH.minZ + SEAM_OVERLAP_M,
  maxZ: GROUND_MESH.maxZ - SEAM_OVERLAP_M,
} as const;
const FENCE_W = WORLD_EDGE.minX - FENCE_OFFSET;
const FENCE_N = WORLD_EDGE.minZ - FENCE_OFFSET;
const FENCE_S = WORLD_EDGE.maxZ + FENCE_OFFSET;
/** The back fence of the first row of paddocks, just inside the edge of the detailed ground. */
const BACK_W = INNER.minX + 1;
const BACK_N = INNER.minZ + 1;
const BACK_S = INNER.maxZ - 1;

export type RoadKind = 'gravel' | 'earth';
export interface CountryRoad {
  id: string;
  /** Centre line, axis-aligned, from the boundary fence outward. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
  kind: RoadKind;
  /** True: the road carries on across the far ground to its end. */
  through: boolean;
}

export const COUNTRY_ROADS: readonly CountryRoad[] = [
  // Thames Street carries on north as the main road out of town.
  { id: 'north-road', ax: -104, az: FENCE_N, bx: -104, bz: INNER.minZ, width: 7, kind: 'gravel', through: true },
  // Wansbeck Street carries on west as the inland road (H-058: stone from Weston came in on the inland road).
  { id: 'inland-road', ax: FENCE_W, az: 118, bx: INNER.minX, bz: 118, width: 7, kind: 'gravel', through: true },
  // A farm track from the end of Severn Street to the homestead.
  { id: 'homestead-track', ax: -152, az: FENCE_N, bx: -152, bz: -230, width: 2.8, kind: 'earth', through: false },
];

export interface FenceRun {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

const NORTH_ROAD_W = -104 - 5;
const NORTH_ROAD_E = -104 + 5;
const INLAND_ROAD_N = 118 - 5;
const INLAND_ROAD_S = 118 + 5;
const FAR_FENCE_END = 170; // road-side fences carry on this far across the far ground

export const COUNTRY_FENCES: readonly FenceRun[] = [
  // North of the town: paddocks between the boundary fence and the back fence.
  { id: 'n-road-west', ax: NORTH_ROAD_W, az: FENCE_N - 0.3, bx: NORTH_ROAD_W, bz: BACK_N - FAR_FENCE_END },
  { id: 'n-road-east', ax: NORTH_ROAD_E, az: FENCE_N - 0.3, bx: NORTH_ROAD_E, bz: BACK_N - FAR_FENCE_END },
  { id: 'n-corner-north', ax: FENCE_W, az: FENCE_N - 0.3, bx: FENCE_W, bz: BACK_N },
  { id: 'n-corner-west', ax: FENCE_W - 0.3, az: FENCE_N, bx: BACK_W, bz: FENCE_N },
  { id: 'n-track', ax: -147, az: FENCE_N - 0.3, bx: -147, bz: BACK_N },
  { id: 'n-a', ax: -50, az: FENCE_N - 0.3, bx: -50, bz: BACK_N },
  // Nothing between x 20 and the seawall: the main line runs there (railway.ts, z -198 and x 95).
  { id: 'n-b', ax: 12, az: FENCE_N - 0.3, bx: 12, bz: BACK_N },
  { id: 'n-back-west', ax: BACK_W, az: BACK_N, bx: NORTH_ROAD_W, bz: BACK_N },
  { id: 'n-back-east', ax: NORTH_ROAD_E, az: BACK_N, bx: 100, bz: BACK_N },
  // West of the town.
  { id: 'w-road-north', ax: FENCE_W - 0.3, az: INLAND_ROAD_N, bx: BACK_W - FAR_FENCE_END, bz: INLAND_ROAD_N },
  { id: 'w-road-south', ax: FENCE_W - 0.3, az: INLAND_ROAD_S, bx: BACK_W - FAR_FENCE_END, bz: INLAND_ROAD_S },
  { id: 'w-a', ax: FENCE_W - 0.3, az: -110, bx: BACK_W, bz: -110 },
  // The main line leaves the map between z -104 and z -20 (x -226): no fence crosses it.
  { id: 'w-b', ax: FENCE_W - 0.3, az: -2, bx: BACK_W, bz: -2 },
  { id: 'w-c', ax: FENCE_W - 0.3, az: 50, bx: BACK_W, bz: 50 },
  { id: 'w-d', ax: FENCE_W - 0.3, az: 180, bx: BACK_W, bz: 180 },
  { id: 'w-back-north', ax: BACK_W, az: BACK_N, bx: BACK_W, bz: INLAND_ROAD_N },
  { id: 'w-back-south', ax: BACK_W, az: INLAND_ROAD_S, bx: BACK_W, bz: BACK_S },
  // South of the town, on the cape.
  { id: 's-corner-west', ax: FENCE_W - 0.3, az: FENCE_S, bx: BACK_W, bz: FENCE_S },
  { id: 's-corner-south', ax: FENCE_W, az: FENCE_S + 0.3, bx: FENCE_W, bz: BACK_S },
  { id: 's-a', ax: -110, az: FENCE_S + 0.3, bx: -110, bz: BACK_S },
  { id: 's-b', ax: -30, az: FENCE_S + 0.3, bx: -30, bz: BACK_S },
  { id: 's-c', ax: 40, az: FENCE_S + 0.3, bx: 40, bz: BACK_S },
  { id: 's-back', ax: BACK_W, az: BACK_S, bx: 100, bz: BACK_S },
];

export interface HedgeRun {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

/** Gorse hedges stand in lengths along the roads, just inside the road-side fences (H-057). */
export const COUNTRY_HEDGES: readonly HedgeRun[] = [
  { id: 'north-road-west', ax: NORTH_ROAD_W - 1.1, az: -236, bx: NORTH_ROAD_W - 1.1, bz: -247 },
  { id: 'north-road-east', ax: NORTH_ROAD_E + 1.1, az: -178, bx: NORTH_ROAD_E + 1.1, bz: -186 },
  { id: 'north-road-far', ax: NORTH_ROAD_E + 1.1, az: -262, bx: NORTH_ROAD_E + 1.1, bz: -310 },
  { id: 'inland-road-north', ax: -226, az: INLAND_ROAD_N - 1.1, bx: -246, bz: INLAND_ROAD_N - 1.1 },
  { id: 'inland-road-south', ax: -196, az: INLAND_ROAD_S + 1.1, bx: -206, bz: INLAND_ROAD_S + 1.1 },
  { id: 'inland-road-far', ax: -262, az: INLAND_ROAD_S + 1.1, bx: -318, bz: INLAND_ROAD_S + 1.1 },
];

/** H-031: rendered and weatherboard walls cream, dark cream, fawn, pale green or beige. */
export const HOUSE_WALL_COLOURS = { cream: 0xd8cfae, fawn: 0xb9a37e, paleGreen: 0xa8b396 } as const;
/** H-031: corrugated iron roofs unpainted or red oxide. */
export const HOUSE_ROOF_COLOURS = { redOxide: 0x7e4336, iron: 0x8c9192 } as const;
export type WallColour = keyof typeof HOUSE_WALL_COLOURS;
export type RoofColour = keyof typeof HOUSE_ROOF_COLOURS;

export interface CountryHouse {
  id: string;
  x: number;
  z: number;
  /** 0: the ridge runs east-west (the house faces a north-south road); 1: the ridge runs north-south. */
  ridgeNorthSouth: 0 | 1;
  w: number;
  d: number;
  wallH: number;
  wall: WallColour;
  roof: RoofColour;
  /** A shed or a lean-to has no chimney. */
  chimney: boolean;
}

/** Generic unnamed houses (MOOD.md 2.5: nothing named until the old photographs are reviewed). */
export const COUNTRY_HOUSES: readonly CountryHouse[] = [
  // The last houses of the town, along the north road.
  { id: 'north-1', x: -119, z: -186, ridgeNorthSouth: 1, w: 6.2, d: 8.4, wallH: 2.9, wall: 'cream', roof: 'redOxide', chimney: true },
  { id: 'north-2', x: -89, z: -198, ridgeNorthSouth: 1, w: 6, d: 7.8, wallH: 2.9, wall: 'fawn', roof: 'iron', chimney: true },
  { id: 'north-3', x: -119, z: -210, ridgeNorthSouth: 1, w: 6.4, d: 8.8, wallH: 3, wall: 'paleGreen', roof: 'redOxide', chimney: true },
  { id: 'north-4', x: -89, z: -226, ridgeNorthSouth: 1, w: 5.8, d: 7.4, wallH: 2.8, wall: 'cream', roof: 'iron', chimney: true },
  // Along the inland road.
  { id: 'inland-1', x: -204, z: 104, ridgeNorthSouth: 0, w: 8.4, d: 6.2, wallH: 2.9, wall: 'fawn', roof: 'redOxide', chimney: true },
  { id: 'inland-2', x: -222, z: 132, ridgeNorthSouth: 0, w: 7.8, d: 6, wallH: 2.9, wall: 'cream', roof: 'iron', chimney: true },
  { id: 'inland-3', x: -240, z: 104, ridgeNorthSouth: 0, w: 8, d: 5.8, wallH: 2.8, wall: 'paleGreen', roof: 'iron', chimney: true },
  // The homestead at the end of the farm track, with its shed.
  { id: 'homestead', x: -160, z: -236, ridgeNorthSouth: 0, w: 10.5, d: 6.8, wallH: 3, wall: 'cream', roof: 'redOxide', chimney: true },
  { id: 'homestead-shed', x: -141, z: -239, ridgeNorthSouth: 1, w: 5, d: 8, wallH: 2.6, wall: 'fawn', roof: 'iron', chimney: false },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** The far ground as a formula: the detailed ground's own edge height, rising gently into downs, higher inland. */
function farFormulaHeight(x: number, z: number): number {
  const cx = clamp(x, GROUND_MESH.minX + 2, FAR_COUNTRY_EAST_X - 1);
  const cz = clamp(z, GROUND_MESH.minZ + 2, GROUND_MESH.maxZ - 2);
  const d = Math.hypot(x - cx, z - cz);
  let edge = getTerrainHeightAndSurface(cx, cz, true, true).height;
  if (d < 60) {
    // Next to the detailed ground: the lowest ground within one cell, so the straight lines between the far ground's
    // corners can never rise through the detailed ground where the two overlap.
    for (let ox = -48; ox <= 48; ox += 8) {
      for (let oz = -48; oz <= 48; oz += 8) {
        const sx = clamp(cx + ox, GROUND_MESH.minX + 1, FAR_COUNTRY_EAST_X);
        const sz = clamp(cz + oz, GROUND_MESH.minZ + 1, GROUND_MESH.maxZ - 1);
        edge = Math.min(edge, getTerrainHeightAndSurface(sx, sz, true, true).height);
      }
    }
  }
  const t = smooth(d / 400);
  const downs = 14 * t * (0.55 + 0.45 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.009 - 0.4));
  const inland = 22 * smooth((GROUND_MESH.minX - x) / FAR_COUNTRY_REACH_M);
  const land = edge * (1 - 0.5 * t) + downs + inland - SEAM_DROP_M;
  // The coast: the land dips under the water (-1.3) at the far ground's east end.
  return land + (-2.2 - land) * smooth((x - (FAR_COUNTRY_EAST_X - 9)) / 9);
}

function gridLines(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.round(Math.abs(to - from) / step));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(from + ((to - from) * i) / n);
  return out;
}
const sortedUnique = (values: number[]) =>
  [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || Math.abs(v - all[i - 1]) > 1e-6);

/** Grid lines of the far ground. The two through roads are whole columns and rows of it, so they need no mesh of their own. */
export function farCountryGrid(): { xs: number[]; zs: number[] } {
  const reach = FAR_COUNTRY_REACH_M;
  const xs = sortedUnique([
    ...gridLines(INNER.minX - reach, INNER.minX, 48),
    ...gridLines(INNER.minX, FAR_COUNTRY_EAST_X, 44),
    -104 - 3.5,
    -104 + 3.5,
  ]);
  const zs = sortedUnique([
    ...gridLines(INNER.minZ - reach, INNER.minZ, 48),
    ...gridLines(INNER.minZ, INNER.maxZ, 34),
    ...gridLines(INNER.maxZ, INNER.maxZ + reach, 48),
    118 - 3.5,
    118 + 3.5,
  ]);
  return { xs, zs };
}

export type FieldKind = 'pasture' | 'stubble' | 'rough' | 'road';
export interface FarCell {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  kind: FieldKind;
}

const isInsideInner = (x: number, z: number) => x > INNER.minX && z > INNER.minZ && z < INNER.maxZ;

/** The cells of the far ground: everything outside the detailed ground, each a paddock or a piece of road. */
export function farCountryCells(): FarCell[] {
  const { xs, zs } = farCountryGrid();
  const cells: FarCell[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const z0 = zs[j];
      const z1 = zs[j + 1];
      if (isInsideInner((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      const northRoad = Math.abs(x0 - (-104 - 3.5)) < 1e-6 && z1 <= INNER.minZ + 1e-6;
      const inlandRoad = Math.abs(z0 - (118 - 3.5)) < 1e-6 && x1 <= INNER.minX + 1e-6;
      let kind: FieldKind = 'road';
      if (!northRoad && !inlandRoad) {
        // Paddocks are two cells long, so the fields are not all one size. A fixed pattern, not random.
        const a = Math.floor(i / 2);
        const pick = (((a * 7 + j * 13 + (a ^ j) * 5) % 9) + 9) % 9;
        kind = pick < 5 ? 'pasture' : pick < 7 ? 'stubble' : 'rough';
      }
      cells.push({ x0, x1, z0, z1, kind });
    }
  }
  return cells;
}

let cachedGrid: { xs: number[]; zs: number[]; h: Float64Array } | null = null;
function farGridHeights() {
  if (cachedGrid) return cachedGrid;
  const { xs, zs } = farCountryGrid();
  const h = new Float64Array(xs.length * zs.length);
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < zs.length; j++) h[i * zs.length + j] = farFormulaHeight(xs[i], zs[j]);
  cachedGrid = { xs, zs, h };
  return cachedGrid;
}

function cellIndex(lines: number[], v: number): number {
  let lo = 0;
  let hi = lines.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Height of the far ground's own triangles (each cell is cut from its (x0, z0) corner to its (x1, z1) corner). */
export function farGroundHeight(x: number, z: number): number {
  const { xs, zs, h } = farGridHeights();
  if (x < xs[0] || x > xs[xs.length - 1] || z < zs[0] || z > zs[zs.length - 1]) return farFormulaHeight(x, z);
  const i = cellIndex(xs, x);
  const j = cellIndex(zs, z);
  const u = (x - xs[i]) / (xs[i + 1] - xs[i]);
  const v = (z - zs[j]) / (zs[j + 1] - zs[j]);
  const n = zs.length;
  const h00 = h[i * n + j];
  const h10 = h[(i + 1) * n + j];
  const h01 = h[i * n + j + 1];
  const h11 = h[(i + 1) * n + j + 1];
  return u >= v ? h00 + u * (h10 - h00) + v * (h11 - h10) : h00 + v * (h01 - h00) + u * (h11 - h01);
}

/**
 * Height of the ground as it is drawn, anywhere outside the boundary fence: the detailed ground where it exists,
 * the far ground beyond it. Posts, hedges, houses and roads all stand on this one function.
 */
export function countryGroundHeight(x: number, z: number): number {
  const onDetailedGround = x > GROUND_MESH.minX && x < GROUND_MESH.maxX && z > GROUND_MESH.minZ && z < GROUND_MESH.maxZ;
  return onDetailedGround ? getTerrainHeightAndSurface(x, z, true, true).height : farGroundHeight(x, z);
}

/** True on a country road or under a house (with a small margin): the world's grass clumps keep off these. */
export function isCountrysideBuilt(x: number, z: number): boolean {
  for (const r of COUNTRY_ROADS) {
    const m = r.width / 2 + 0.6;
    if (x >= Math.min(r.ax, r.bx) - m && x <= Math.max(r.ax, r.bx) + m && z >= Math.min(r.az, r.bz) - m && z <= Math.max(r.az, r.bz) + m) return true;
  }
  for (const h of COUNTRY_HOUSES) {
    if (Math.abs(x - h.x) <= h.w / 2 + 0.8 && Math.abs(z - h.z) <= h.d / 2 + 0.8) return true;
  }
  return false;
}

/** Distance from a point to the ground the car can reach (0 inside WORLD_EDGE). */
export function distanceFromDrivable(x: number, z: number): number {
  const dx = Math.max(WORLD_EDGE.minX - x, 0, x - WORLD_EDGE.maxX);
  const dz = Math.max(WORLD_EDGE.minZ - z, 0, z - WORLD_EDGE.maxZ);
  return Math.hypot(dx, dz);
}

export interface CountryPost {
  x: number;
  z: number;
  y: number;
  /** True: the span from this post to the next one of its run carries wires. */
  wired: boolean;
  /** True: the last post of its run. */
  last: boolean;
  twist: number;
}

/** Every post of every paddock fence, run after run, standing on the drawn ground. */
export function countryFencePosts(): CountryPost[] {
  const posts: CountryPost[] = [];
  let seed = 4421;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  for (const run of COUNTRY_FENCES) {
    const len = Math.hypot(run.bx - run.ax, run.bz - run.az);
    const n = Math.max(1, Math.round(len / POST_SPACING));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = run.ax + (run.bx - run.ax) * t;
      const z = run.az + (run.bz - run.az) * t;
      const tm = (i + 0.5) / n;
      const mx = run.ax + (run.bx - run.ax) * tm;
      const mz = run.az + (run.bz - run.az) * tm;
      posts.push({
        x,
        z,
        y: countryGroundHeight(x, z),
        wired: i < n && distanceFromDrivable(mx, mz) <= WIRE_DRAW_DISTANCE_M,
        last: i === n,
        twist: rand() * 0.3,
      });
    }
  }
  return posts;
}

/** The gorse bushes of every hedge: one about every 1.3 m, of uneven size. */
export function countryHedgeBushes(): { x: number; z: number; y: number; sx: number; sy: number; sz: number; turn: number }[] {
  const bushes: { x: number; z: number; y: number; sx: number; sy: number; sz: number; turn: number }[] = [];
  let seed = 7717;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const run of COUNTRY_HEDGES) {
    const len = Math.hypot(run.bx - run.ax, run.bz - run.az);
    const n = Math.max(1, Math.round(len / 1.3));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = run.ax + (run.bx - run.ax) * t + (rand() - 0.5) * 0.3;
      const z = run.az + (run.bz - run.az) * t + (rand() - 0.5) * 0.3;
      const sy = 0.75 + rand() * 0.45;
      bushes.push({ x, z, y: countryGroundHeight(x, z) + sy * 0.55, sx: 0.85 + rand() * 0.35, sy, sz: 0.85 + rand() * 0.35, turn: rand() * Math.PI });
    }
  }
  return bushes;
}

/** A gable roof: 1 wide (x), 1 deep (z), 1 high, the ridge along x. Six flat faces, no bottom. */
function gableRoofGeometry(): THREE.BufferGeometry {
  const A = [-0.5, 0, -0.5];
  const B = [0.5, 0, -0.5];
  const C = [0.5, 0, 0.5];
  const D = [-0.5, 0, 0.5];
  const E = [-0.5, 1, 0];
  const F = [0.5, 1, 0];
  const tris = [D, C, F, D, F, E, B, A, E, B, E, F, A, D, E, C, B, F];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  geo.computeVertexNormals();
  return geo;
}

const FIELD_COLOURS: Record<FieldKind, number> = {
  pasture: 0x6c7748, // grazed grass, close to the detailed ground's own green
  stubble: 0x9c8f5e, // cut crop and dry summer grass (H-066: harvest in February and March)
  rough: 0x7d7a52, // tussock and rough grazing
  road: 0xa89a80, // gravel, close to the town's macadam
};
const EARTH_COLOUR = 0x6b5a44;
const GORSE_COLOUR = 0x47522e;
const CHIMNEY_COLOUR = 0x8a5846;

/** The far ground: one mesh per colour, sharing nothing with the detailed ground but its edge heights. */
function buildFarGround(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'far-country-ground';
  const cells = farCountryCells();
  const eps = 30; // slopes over 60 m: the downs shade as downs, not as facets
  (Object.keys(FIELD_COLOURS) as FieldKind[]).forEach((kind) => {
    const mine = cells.filter((c) => c.kind === kind);
    if (!mine.length) return;
    const positions: number[] = [];
    const normals: number[] = [];
    const corner = (x: number, z: number) => {
      positions.push(x, farGroundHeight(x, z), z);
      const nx = farGroundHeight(x - eps, z) - farGroundHeight(x + eps, z);
      const nz = farGroundHeight(x, z - eps) - farGroundHeight(x, z + eps);
      const len = Math.hypot(nx, 2 * eps, nz);
      normals.push(nx / len, (2 * eps) / len, nz / len);
    };
    for (const c of mine) {
      // Two triangles, cut from (x0, z0) to (x1, z1), wound to face up.
      corner(c.x0, c.z0);
      corner(c.x1, c.z1);
      corner(c.x1, c.z0);
      corner(c.x0, c.z0);
      corner(c.x0, c.z1);
      corner(c.x1, c.z1);
    }
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    const mesh = new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ color: FIELD_COLOURS[kind], roughness: 1 })));
    mesh.name = `far-country-${kind}`;
    group.add(mesh);
  });
  return group;
}

/** The roads on the detailed ground: a ribbon that follows the ground every 2 m, as the town's road ribbons do. */
function buildNearRoads(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'country-roads';
  const lift = 0.06;
  (['gravel', 'earth'] as RoadKind[]).forEach((kind) => {
    const positions: number[] = [];
    for (const road of COUNTRY_ROADS.filter((r) => r.kind === kind)) {
      const len = Math.hypot(road.bx - road.ax, road.bz - road.az);
      const n = Math.max(1, Math.round(len / 2));
      const dx = (road.bx - road.ax) / len;
      const dz = (road.bz - road.az) / len;
      // Left of the direction of travel is (dz, -dx).
      const lx = dz * (road.width / 2);
      const lz = -dx * (road.width / 2);
      const at = (i: number, side: number): [number, number, number] => {
        const x = road.ax + (road.bx - road.ax) * (i / n) + lx * side;
        const z = road.az + (road.bz - road.az) * (i / n) + lz * side;
        return [x, countryGroundHeight(x, z) + lift, z];
      };
      for (let i = 0; i < n; i++) {
        const l0 = at(i, 1);
        const r0 = at(i, -1);
        const l1 = at(i + 1, 1);
        const r1 = at(i + 1, -1);
        // Wound to face up: direction x left points up.
        positions.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1);
      }
    }
    if (!positions.length) return;
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const colour = kind === 'gravel' ? FIELD_COLOURS.road : EARTH_COLOUR;
    const mesh = new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ color: colour, roughness: 1 })));
    mesh.name = `country-road-${kind}`;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

function buildFences(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'paddock-fences';
  const posts = countryFencePosts();
  const postMat = track(new THREE.MeshStandardMaterial({ color: 0x6f5d48, roughness: 0.96 }));
  const wireMat = track(new THREE.MeshStandardMaterial({ color: 0x8d908a, roughness: 0.45, metalness: 0.4 }));
  const postGeo = track(new THREE.BoxGeometry(0.12, 1.32, 0.1));
  // A three-sided wire, 1 m long along x: half the triangles of a box, and nobody can tell at 2 cm.
  const wireGeo = track(new THREE.CylinderGeometry(0.011, 0.011, 1, 3, 1, true));
  wireGeo.rotateZ(Math.PI / 2);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, posts.length);
  postInst.name = 'paddock-fence-posts';
  const wiredSpans = posts.filter((p) => p.wired).length;
  const wireInst = new THREE.InstancedMesh(wireGeo, wireMat, Math.max(1, wiredSpans * WIRE_HEIGHTS.length));
  wireInst.name = 'paddock-fence-wires';
  const dummy = new THREE.Object3D();
  let w = 0;
  posts.forEach((p, i) => {
    dummy.position.set(p.x, p.y + 0.46, p.z);
    dummy.rotation.set(0, p.twist, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
    if (!p.wired || p.last) return;
    const b = posts[i + 1];
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const flat = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    for (const h of WIRE_HEIGHTS) {
      const ya = p.y + h;
      const yb = b.y + h;
      dummy.position.set((p.x + b.x) / 2, (ya + yb) / 2 - 0.012, (p.z + b.z) / 2);
      dummy.rotation.set(0, yaw, Math.atan2(yb - ya, flat));
      dummy.scale.set(Math.hypot(flat, yb - ya), 1, 1);
      dummy.updateMatrix();
      wireInst.setMatrixAt(w++, dummy.matrix);
    }
  });
  wireInst.count = w;
  postInst.computeBoundingSphere();
  wireInst.computeBoundingSphere();
  group.add(postInst, wireInst);
  return group;
}

function buildHedges(track: <T extends { dispose: () => void }>(item: T) => T): THREE.InstancedMesh {
  const bushes = countryHedgeBushes();
  const geo = track(new THREE.IcosahedronGeometry(1, 0));
  const mat = track(new THREE.MeshStandardMaterial({ color: GORSE_COLOUR, roughness: 1, flatShading: false }));
  const inst = new THREE.InstancedMesh(geo, mat, bushes.length);
  inst.name = 'gorse-hedges';
  const dummy = new THREE.Object3D();
  bushes.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.turn, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.computeBoundingSphere();
  return inst;
}

function buildHouses(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'country-houses';
  const wallGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const roofGeo = track(gableRoofGeometry());
  const dummy = new THREE.Object3D();
  const place = (inst: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, turn: number) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  };
  // The floor is level with the highest ground under the house; the walls reach 0.6 m below it.
  const floorOf = (h: CountryHouse) =>
    Math.max(
      countryGroundHeight(h.x - h.w / 2, h.z - h.d / 2),
      countryGroundHeight(h.x + h.w / 2, h.z - h.d / 2),
      countryGroundHeight(h.x - h.w / 2, h.z + h.d / 2),
      countryGroundHeight(h.x + h.w / 2, h.z + h.d / 2)
    );
  (Object.keys(HOUSE_WALL_COLOURS) as WallColour[]).forEach((colour) => {
    const mine = COUNTRY_HOUSES.filter((h) => h.wall === colour);
    if (!mine.length) return;
    const inst = new THREE.InstancedMesh(wallGeo, track(new THREE.MeshStandardMaterial({ color: HOUSE_WALL_COLOURS[colour], roughness: 0.9 })), mine.length);
    inst.name = `country-house-walls-${colour}`;
    mine.forEach((h, i) => place(inst, i, h.x, floorOf(h) + (h.wallH - 0.6) / 2, h.z, h.w, h.wallH + 0.6, h.d, 0));
    inst.castShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });
  (Object.keys(HOUSE_ROOF_COLOURS) as RoofColour[]).forEach((colour) => {
    const mine = COUNTRY_HOUSES.filter((h) => h.roof === colour);
    if (!mine.length) return;
    const inst = new THREE.InstancedMesh(roofGeo, track(new THREE.MeshStandardMaterial({ color: HOUSE_ROOF_COLOURS[colour], roughness: 0.7, metalness: 0.15 })), mine.length);
    inst.name = `country-house-roofs-${colour}`;
    mine.forEach((h, i) => {
      // The roof geometry's ridge runs along x: turned a quarter for a north-south ridge. Eaves overhang 0.35 m.
      const along = (h.ridgeNorthSouth ? h.d : h.w) + 0.7;
      const across = (h.ridgeNorthSouth ? h.w : h.d) + 0.7;
      place(inst, i, h.x, floorOf(h) + h.wallH, h.z, along, across * 0.36, across, h.ridgeNorthSouth ? Math.PI / 2 : 0);
    });
    inst.castShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });
  const withChimney = COUNTRY_HOUSES.filter((h) => h.chimney);
  const chimneys = new THREE.InstancedMesh(wallGeo, track(new THREE.MeshStandardMaterial({ color: CHIMNEY_COLOUR, roughness: 0.95 })), withChimney.length);
  chimneys.name = 'country-house-chimneys';
  withChimney.forEach((h, i) => {
    const across = (h.ridgeNorthSouth ? h.w : h.d) + 0.7;
    const top = floorOf(h) + h.wallH + across * 0.36 + 0.9;
    const off = (h.ridgeNorthSouth ? h.d : h.w) * 0.28;
    place(chimneys, i, h.x + (h.ridgeNorthSouth ? 0 : off), top - 1.2, h.z + (h.ridgeNorthSouth ? off : 0), 0.62, 2.4, 0.62, 0);
  });
  chimneys.computeBoundingSphere();
  group.add(chimneys);
  return group;
}

/** Everything beyond the boundary fence. `track` registers geometry and materials for disposal. */
export function buildCountryside(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const group = new THREE.Group();
  group.name = 'countryside';
  group.add(buildFarGround(track), buildNearRoads(track), buildFences(track), buildHedges(track), buildHouses(track));
  return group;
}

/** Triangles of the whole countryside, for the test that keeps it cheap. */
export function countrysideTriangles(group: THREE.Object3D): number {
  let total = 0;
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry;
    const tris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    total += tris * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return total;
}
