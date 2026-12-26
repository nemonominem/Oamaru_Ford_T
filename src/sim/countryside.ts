import * as THREE from 'three';
import {
  BOUNDARY_FENCE_EAST_END_X,
  BOUNDARY_FENCE_OFFSET,
  BOUNDARY_FENCE_POST_SPACING,
  BOUNDARY_FENCE_WIRE_HEIGHTS,
  FENCE_LOOK,
  postGeometry,
  wirePieces,
} from './boundaryFence';
import { COUNTRY_HOUSES, PAINT, PaintKey, houseClusters, houseFootprint, houseTriangles } from './countryHouses';
import { COUNTRY_ROADS, CountryRoad, RoadKind, gateHalfWidth, pointOnRoad } from './countryRoads';
import { DRAW_RULES } from './render/drawBudget';
import { fieldGrass, type GrassSite } from './render/grass';
import { WORLD_EDGE, getTerrainHeightAndSurface } from './terrain';

// C-157 (Gilles, 24 Dec 2026: "The city is rather small and boxed in right now"): what lies beyond the boundary
// fence. Before this, the ground stopped 63 to 82 m past the fence and nothing stood on it.
//
// One table per kind of thing, one builder that reads them:
//   GROUND_MESH          the detailed ground of oamaruWorld.ts (it reads these numbers)
//   farGround()          the far ground, FAR_COUNTRY_REACH_M past the detailed ground, joined to its edge
//                        vertex for vertex: paddocks in three colours and the through roads
//   countryRoads.ts      where the roads run (the boundary fence opens at each one's mouth)
//   countryFenceRuns()   post-and-wire paddock fences (MOOD.md section 3; Gilles 15 Dec: wire fences, not walls)
//   COUNTRY_HEDGES       lengths of gorse hedge along the roads (H-057)
//   countryHouses.ts     the cottages, villas and the homestead (H-085, H-031)
// Everything is outside the boundary fence, so the car cannot reach it: no colliders, no physics, no Rapier bodies.
// The car still stops at WORLD_EDGE. Drawing only (docs/TECHNICAL.md section 4.1): repeated things are instanced
// and tiled by the world's own tileInstances() call; what is under a pixel from where the car can be is left out.

/** The detailed ground mesh: 480 x 560 m about (-15, 24), one vertex every 2 m. oamaruWorld.ts builds it from these. */
export const GROUND_MESH = { minX: -255, maxX: 225, minZ: -256, maxZ: 304 } as const;
export const GROUND_MESH_STEP_M = 2;
/** How far the far ground reaches past the detailed ground. Fog (FogExp2 0.0042) hides it well before the end. */
export const FAR_COUNTRY_REACH_M = 480;
/** East of this the land is the harbour seawall and the sea; the far ground ends here and dips under the water. */
export const FAR_COUNTRY_EAST_X = 105;
const COAST_Y = -2.2;
/** The downs: the far ground rises this much over this distance from the detailed ground, so it shows over the brow north of the town. */
const FAR_RISE_M = 30;
const FAR_RISE_OVER_M = 300;
/**
 * Where things a few centimetres across stop being drawn: the first distance tier of DRAW_RULES (TECHNICAL 4.1).
 * It holds for fence wires (PADDOCK_WIRE_M thick) and for a window's glazing bars and sill.
 */
export const SMALL_PARTS_DRAW_DISTANCE_M = DRAW_RULES.tiers[0].fromM;
/** Thickness of a paddock fence wire as drawn: thicker than the real 4 mm so that it shows at all. */
export const PADDOCK_WIRE_M = 0.022;

const G = GROUND_MESH;
const FENCE_W = WORLD_EDGE.minX - BOUNDARY_FENCE_OFFSET;
const FENCE_N = WORLD_EDGE.minZ - BOUNDARY_FENCE_OFFSET;
const FENCE_S = WORLD_EDGE.maxZ + BOUNDARY_FENCE_OFFSET;
/** The back fence of the first row of paddocks, 9 m inside the edge of the detailed ground. */
const BACK_INSET_M = 9;
const BACK_W = G.minX + BACK_INSET_M;
const BACK_N = G.minZ + BACK_INSET_M;
const BACK_S = G.maxZ - BACK_INSET_M;
/** Fences stop short of the seawall, as the boundary fence does. */
const FENCE_EAST_END_X = BOUNDARY_FENCE_EAST_END_X - 4;
/** Road-side fences carry on this far past the back fence, across the far ground: further out a post is under a pixel wide. */
const ROAD_FENCE_FAR_M = 60;

type P3 = [number, number, number];
type Track = <T extends { dispose: () => void }>(item: T) => T;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const terrainHeight = (x: number, z: number) => getTerrainHeightAndSurface(x, z, true, true).height;
const onDetailedGround = (x: number, z: number) => x > G.minX && x < G.maxX && z > G.minZ && z < G.maxZ;

/** Distance from a point to the detailed ground (0 on it). */
export function distanceFromDetailedGround(x: number, z: number): number {
  return Math.hypot(Math.max(G.minX - x, 0, x - G.maxX), Math.max(G.minZ - z, 0, z - G.maxZ));
}

/** Distance from a point to the ground the car can reach (0 inside WORLD_EDGE). */
export function distanceFromDrivable(x: number, z: number): number {
  const dx = Math.max(WORLD_EDGE.minX - x, 0, x - WORLD_EDGE.maxX);
  const dz = Math.max(WORLD_EDGE.minZ - z, 0, z - WORLD_EDGE.maxZ);
  return Math.hypot(dx, dz);
}

// ---------------------------------------------------------------------------------------------------------
// The far ground
// ---------------------------------------------------------------------------------------------------------

/**
 * Height of the detailed ground's own edge at a point on it: a straight line between its 2 m vertices, exactly
 * as the terrain mesh draws it. The far ground starts from these heights, so the two meet with no gap and no step.
 */
export function seamHeight(x: number, z: number): number {
  const step = GROUND_MESH_STEP_M;
  if (Math.abs(x - G.minX) < 1e-6) {
    const j = clamp(Math.floor((z - G.minZ) / step + 1e-9), 0, (G.maxZ - G.minZ) / step - 1);
    const z0 = G.minZ + j * step;
    const a = terrainHeight(x, z0);
    return a + (terrainHeight(x, z0 + step) - a) * clamp((z - z0) / step, 0, 1);
  }
  const i = clamp(Math.floor((x - G.minX) / step + 1e-9), 0, (G.maxX - G.minX) / step - 1);
  const x0 = G.minX + i * step;
  const a = terrainHeight(x0, z);
  return a + (terrainHeight(x0 + step, z) - a) * clamp((x - x0) / step, 0, 1);
}

/** The far ground as a formula, for its grid corners: the edge height of the detailed ground plus the downs. */
function farFormulaHeight(x: number, z: number): number {
  const cx = clamp(x, G.minX, FAR_COUNTRY_EAST_X);
  const cz = clamp(z, G.minZ, G.maxZ);
  const d = Math.hypot(x - cx, z - cz);
  // d is 0 only on the seam itself (grid corners inside the detailed ground are never drawn).
  const edge = seamHeight(cx, cz);
  const wave = Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.009 - 0.4);
  const land = edge + FAR_RISE_M * smooth(d / FAR_RISE_OVER_M) * (0.7 + 0.3 * wave);
  // The coast: away from the seam the land dips under the water at the far ground's east end.
  return land + (COAST_Y - land) * smooth((x - (FAR_COUNTRY_EAST_X - 9)) / 9) * smooth(d / 40);
}

function gridLines(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.round(Math.abs(to - from) / step));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(from + ((to - from) * i) / n);
  return out;
}
const sortedUnique = (values: number[]) =>
  [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || Math.abs(v - all[i - 1]) > 1e-6);
const throughRoads = (side: CountryRoad['side']) => COUNTRY_ROADS.filter((r) => r.through && r.side === side);

/** Grid lines of the far ground. Each through road is a whole column or row of it, so it needs no mesh of its own. */
export function farCountryGrid(): { xs: number[]; zs: number[] } {
  const reach = FAR_COUNTRY_REACH_M;
  const xs = sortedUnique([
    ...gridLines(G.minX - reach, G.minX, 48),
    ...gridLines(G.minX, FAR_COUNTRY_EAST_X, 40),
    ...throughRoads('north').flatMap((r) => [r.centre - r.width / 2, r.centre + r.width / 2]),
  ]);
  const zs = sortedUnique([
    ...gridLines(G.minZ - reach, G.minZ, 48),
    ...gridLines(G.minZ, G.maxZ, 40),
    ...gridLines(G.maxZ, G.maxZ + reach, 48),
    ...throughRoads('west').flatMap((r) => [r.centre - r.width / 2, r.centre + r.width / 2]),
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
  /** The cell as drawn: triangles facing up, three points each. A cell on the seam has one per 2 m of it. */
  tris: P3[];
}

interface FarGround {
  xs: number[];
  zs: number[];
  cells: FarCell[];
  byIndex: Map<number, FarCell>;
}
let cachedFarGround: FarGround | null = null;

/** The far ground: every cell outside the detailed ground, each a paddock or a piece of road, with its triangles. */
export function farGround(): FarGround {
  if (cachedFarGround) return cachedFarGround;
  const { xs, zs } = farCountryGrid();
  const nz = zs.length;
  const node = new Float64Array(xs.length * nz);
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < nz; j++) node[i * nz + j] = farFormulaHeight(xs[i], zs[j]);
  const at = (i: number, j: number): P3 => [xs[i], node[i * nz + j], zs[j]];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const up = (out: P3[], a: P3, b: P3, c: P3) => {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) out.push(a, b, c);
    else out.push(a, c, b);
  };
  // A cell whose inner edge lies on the seam: a fan from its two outer corners to every 2 m vertex of that edge.
  const fan = (out: P3[], outerA: P3, outerB: P3, inner: P3[]) => {
    const mid = Math.floor((inner.length - 1) / 2);
    for (let k = 0; k < inner.length - 1; k++) up(out, k < mid ? outerA : outerB, inner[k], inner[k + 1]);
    up(out, outerA, inner[mid], outerB);
  };
  const seamPoints = (fixed: 'x' | 'z', value: number, from: number, to: number): P3[] => {
    const step = GROUND_MESH_STEP_M;
    const origin = fixed === 'x' ? G.minZ : G.minX;
    const along = [from];
    for (let v = origin + Math.ceil((from - origin) / step + 1e-9) * step; v < to - 1e-9; v += step) along.push(v);
    along.push(to);
    return along.map((v): P3 => (fixed === 'x' ? [value, seamHeight(value, v), v] : [v, seamHeight(v, value), value]));
  };
  const cells: FarCell[] = [];
  const byIndex = new Map<number, FarCell>();
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < nz - 1; j++) {
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const z0 = zs[j];
      const z1 = zs[j + 1];
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (mx > G.minX && mz > G.minZ && mz < G.maxZ) continue;
      const northRoad = mz < G.minZ && throughRoads('north').some((r) => near(x0, r.centre - r.width / 2) && near(x1, r.centre + r.width / 2));
      const westRoad = mx < G.minX && throughRoads('west').some((r) => near(z0, r.centre - r.width / 2) && near(z1, r.centre + r.width / 2));
      let kind: FieldKind = 'road';
      if (!northRoad && !westRoad) {
        // Paddocks are two cells long, so the fields are not all one size. A fixed pattern, not random.
        const a = Math.floor(i / 2);
        const pick = (((a * 7 + j * 13 + (a ^ j) * 5) % 9) + 9) % 9;
        kind = pick < 5 ? 'pasture' : pick < 7 ? 'stubble' : 'rough';
      }
      const tris: P3[] = [];
      if (mx > G.minX && near(z1, G.minZ)) fan(tris, at(i, j), at(i + 1, j), seamPoints('z', G.minZ, x0, x1));
      else if (mx > G.minX && near(z0, G.maxZ)) fan(tris, at(i, j + 1), at(i + 1, j + 1), seamPoints('z', G.maxZ, x0, x1));
      else if (mz > G.minZ && mz < G.maxZ && near(x1, G.minX)) fan(tris, at(i, j), at(i, j + 1), seamPoints('x', G.minX, z0, z1));
      else {
        up(tris, at(i, j), at(i + 1, j + 1), at(i + 1, j));
        up(tris, at(i, j), at(i, j + 1), at(i + 1, j + 1));
      }
      const cell: FarCell = { x0, x1, z0, z1, kind, tris };
      cells.push(cell);
      byIndex.set(i * nz + j, cell);
    }
  }
  cachedFarGround = { xs, zs, cells, byIndex };
  return cachedFarGround;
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

/** Height of the far ground as drawn: on the triangle of its cell that the point lies over. */
export function farGroundHeight(x: number, z: number): number {
  const { xs, zs, byIndex } = farGround();
  if (x < xs[0] || x > xs[xs.length - 1] || z < zs[0] || z > zs[zs.length - 1]) return farFormulaHeight(x, z);
  const cell = byIndex.get(cellIndex(xs, x) * zs.length + cellIndex(zs, z));
  if (!cell) return terrainHeight(x, z);
  let best = 0;
  let bestInside = -Infinity;
  for (let t = 0; t < cell.tris.length; t += 3) {
    const a = cell.tris[t];
    const b = cell.tris[t + 1];
    const c = cell.tris[t + 2];
    const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(det) < 1e-12) continue;
    const wa = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det;
    const wb = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det;
    const wc = 1 - wa - wb;
    const inside = Math.min(wa, wb, wc);
    if (inside > bestInside) {
      bestInside = inside;
      best = wa * a[1] + wb * b[1] + wc * c[1];
    }
    if (inside >= 0) break;
  }
  return best;
}

/**
 * Height of the ground as it is drawn, anywhere outside the boundary fence: the detailed ground where it exists,
 * the far ground beyond it. Posts, hedges, houses, gates and roads all stand on this one function.
 */
export function countryGroundHeight(x: number, z: number): number {
  return onDetailedGround(x, z) ? terrainHeight(x, z) : farGroundHeight(x, z);
}

// ---------------------------------------------------------------------------------------------------------
// Roads, fences, hedges and gates: all placed from countryRoads.ts
// ---------------------------------------------------------------------------------------------------------

/** How far past the boundary fence a road's ribbon runs on the detailed ground: to its edge, or to the road's end. */
export function nearRoadLength(road: CountryRoad): number {
  if (!road.through) return road.reach;
  return road.side === 'north' ? FENCE_N - G.minZ : FENCE_W - G.minX;
}

/** True on a country road or under a house (with a small margin): fences, hedges and the world's grass clumps keep off these. */
export function isCountrysideBuilt(x: number, z: number): boolean {
  for (const road of COUNTRY_ROADS) {
    const m = road.width / 2 + 0.3;
    const a = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, -0.6);
    const b = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, road.through ? FAR_COUNTRY_REACH_M + 200 : road.reach + 0.6);
    const inX = road.side === 'north' ? Math.abs(x - road.centre) <= m : x <= a.x && x >= b.x;
    const inZ = road.side === 'north' ? z <= a.z && z >= b.z : Math.abs(z - road.centre) <= m;
    if (inX && inZ) return true;
  }
  for (const house of COUNTRY_HOUSES) {
    const c = houseFootprint(house);
    const xsOf = c.map((p) => p[0]);
    const zsOf = c.map((p) => p[1]);
    if (x >= Math.min(...xsOf) - 0.8 && x <= Math.max(...xsOf) + 0.8 && z >= Math.min(...zsOf) - 0.8 && z <= Math.max(...zsOf) + 0.8) return true;
  }
  return false;
}

/** The streets end up to this far short of the fence. */
const GATE_TRACK_M = 34;
/**
 * How worn the grass is between a street's end and the gate where the road carries on, 0 to 1: carts have made a track of it.
 * oamaruWorld.ts puts it in the ground's `worn` attribute. Drawing only: the surface under the wheels is still grass.
 */
export function gateTrackWear(x: number, z: number): number {
  let wear = 0;
  for (const road of COUNTRY_ROADS) {
    const inside = road.side === 'north' ? z - FENCE_N : x - FENCE_W;
    if (inside < -1 || inside > GATE_TRACK_M) continue;
    const aside = Math.abs((road.side === 'north' ? x : z) - road.centre) - road.width / 2;
    wear = Math.max(wear, clamp(1 - (aside + 0.8) / 2, 0, 1));
  }
  return wear;
}

export interface FenceRun {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** True: the run starts at a post the boundary fence already has (a corner or a gate post), so its first post is not drawn twice. */
  sharesFirstPost: boolean;
}

/** Paddock fences that are not tied to a road: [id, ax, az, bx, bz, shares its first post]. Cross fences stop one post short of the back fence. */
const PADDOCK_FENCES: readonly [string, number, number, number, number, boolean][] = [
  // North of the town. Nothing between x -50 and the seawall: the main line runs out there (railway.ts).
  ['n-corner-north', FENCE_W, FENCE_N, FENCE_W, BACK_N + BOUNDARY_FENCE_POST_SPACING, true],
  ['n-corner-west', FENCE_W, FENCE_N, BACK_W + BOUNDARY_FENCE_POST_SPACING, FENCE_N, true],
  ['n-yard', -134, FENCE_N, -134, BACK_N + BOUNDARY_FENCE_POST_SPACING, false],
  ['n-a', -50, FENCE_N, -50, BACK_N + BOUNDARY_FENCE_POST_SPACING, false],
  // West of the town. Nothing between z -104 and z 40: the main line leaves the map there (x -226).
  ['w-a', FENCE_W, -116, BACK_W + BOUNDARY_FENCE_POST_SPACING, -116, false],
  ['w-b', FENCE_W, 50, BACK_W + BOUNDARY_FENCE_POST_SPACING, 50, false],
  ['w-c', FENCE_W, 180, BACK_W + BOUNDARY_FENCE_POST_SPACING, 180, false],
  // South of the town, on the cape.
  ['s-corner-west', FENCE_W, FENCE_S, BACK_W + BOUNDARY_FENCE_POST_SPACING, FENCE_S, true],
  ['s-corner-south', FENCE_W, FENCE_S, FENCE_W, BACK_S - BOUNDARY_FENCE_POST_SPACING, true],
  ['s-a', -110, FENCE_S, -110, BACK_S - BOUNDARY_FENCE_POST_SPACING, false],
  ['s-b', -30, FENCE_S, -30, BACK_S - BOUNDARY_FENCE_POST_SPACING, false],
  ['s-c', 40, FENCE_S, 40, BACK_S - BOUNDARY_FENCE_POST_SPACING, false],
];

/** A straight fence line cut where through roads cross it. */
function cutAtRoads(id: string, side: CountryRoad['side'], fixed: number, from: number, to: number): FenceRun[] {
  const cuts = throughRoads(side)
    .filter((r) => r.centre > from && r.centre < to)
    .sort((a, b) => a.centre - b.centre);
  const runs: FenceRun[] = [];
  let start = from;
  const push = (end: number) => {
    // 'north' roads cross lines of constant z; 'west' roads cross lines of constant x.
    runs.push(
      side === 'north'
        ? { id: `${id}-${runs.length + 1}`, ax: start, az: fixed, bx: end, bz: fixed, sharesFirstPost: false }
        : { id: `${id}-${runs.length + 1}`, ax: fixed, az: start, bx: fixed, bz: end, sharesFirstPost: false }
    );
  };
  // A run ends one post spacing short of the road-side fence, which owns the post on its own line there.
  for (const r of cuts) {
    push(r.centre - gateHalfWidth(r) - BOUNDARY_FENCE_POST_SPACING);
    start = r.centre + gateHalfWidth(r) + BOUNDARY_FENCE_POST_SPACING;
  }
  push(to);
  return runs;
}

/** Every paddock fence: the table above, the back fences (open at the through roads) and a fence each side of every through road. */
export function countryFenceRuns(): FenceRun[] {
  const runs: FenceRun[] = PADDOCK_FENCES.map(([id, ax, az, bx, bz, sharesFirstPost]) => ({ id, ax, az, bx, bz, sharesFirstPost }));
  runs.push(...cutAtRoads('n-back', 'north', BACK_N, BACK_W, FENCE_EAST_END_X));
  // The west back fence starts and ends one post short of the corners, which the north and south back fences own.
  runs.push(...cutAtRoads('w-back', 'west', BACK_W, BACK_N + BOUNDARY_FENCE_POST_SPACING, BACK_S - BOUNDARY_FENCE_POST_SPACING));
  runs.push({ id: 's-back', ax: BACK_W, az: BACK_S, bx: FENCE_EAST_END_X, bz: BACK_S, sharesFirstPost: false });
  for (const road of COUNTRY_ROADS.filter((r) => r.through)) {
    const length = nearRoadLength(road) - BACK_INSET_M + ROAD_FENCE_FAR_M;
    for (const side of [-1, 1]) {
      const a = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, 0, side * gateHalfWidth(road));
      const b = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, length, side * gateHalfWidth(road));
      runs.push({ id: `${road.id}-${side < 0 ? 'a' : 'b'}`, ax: a.x, az: a.z, bx: b.x, bz: b.z, sharesFirstPost: true });
    }
  }
  return runs;
}

/** Long grass reaches this far either side of a fence; at half of it the seed heads are thickest. */
const LONG_GRASS_M = 3.2;
/** The slope is taken over twice this; two steps of the detailed ground's mesh, so its corners' heights can be reused. */
const SLOPE_STEP_M = 2 * GROUND_MESH_STEP_M;
let cachedFenceLines: { ax: number; az: number; bx: number; bz: number }[] | null = null;

/** The lie of the land for the grass (render/grass.ts), the same on both sides of the detailed ground's edge. `height`: a quicker way to the same heights. */
export function grassSite(x: number, z: number, height: (x: number, z: number) => number = countryGroundHeight): GrassSite {
  const h = (dx: number, dz: number) => height(x + dx, z + dz);
  const slope = Math.hypot(h(SLOPE_STEP_M, 0) - h(-SLOPE_STEP_M, 0), h(0, SLOPE_STEP_M) - h(0, -SLOPE_STEP_M)) / (2 * SLOPE_STEP_M);
  // The far ground's cells are far wider than a strip of long grass.
  if (!onDetailedGround(x, z)) return { slope, long: 0 };
  cachedFenceLines ??= [
    ...countryFenceRuns(),
    { ax: FENCE_W, az: FENCE_N, bx: FENCE_EAST_END_X, bz: FENCE_N },
    { ax: FENCE_W, az: FENCE_S, bx: FENCE_EAST_END_X, bz: FENCE_S },
    { ax: FENCE_W, az: FENCE_N, bx: FENCE_W, bz: FENCE_S },
  ];
  let nearest = Infinity;
  for (const { ax, az, bx, bz } of cachedFenceLines) {
    const [ux, uz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - ax - t * ux, z - az - t * uz));
  }
  return { slope, long: smooth((2 * (LONG_GRASS_M - nearest)) / LONG_GRASS_M) };
}

export interface CountryPost {
  x: number;
  z: number;
  y: number;
  /** False: the boundary fence already draws a post here. */
  drawn: boolean;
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
  for (const run of countryFenceRuns()) {
    const len = Math.hypot(run.bx - run.ax, run.bz - run.az);
    const n = Math.max(1, Math.round(len / BOUNDARY_FENCE_POST_SPACING));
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
        drawn: !(i === 0 && run.sharesFirstPost),
        wired: i < n && distanceFromDrivable(mx, mz) <= SMALL_PARTS_DRAW_DISTANCE_M,
        last: i === n,
        twist: rand() * 0.3,
      });
    }
  }
  return posts;
}

export interface HedgeRun {
  id: string;
  road: string;
  /** Which side of the road (-1: smaller x or z), and from where to where along it, metres past the boundary fence. */
  side: -1 | 1;
  from: number;
  to: number;
}

/** Gorse hedges stand in lengths along the roads, just behind the road-side fences (H-057), clear of the house fronts. */
export const COUNTRY_HEDGES: readonly HedgeRun[] = [
  { id: 'north-road-east', road: 'north-road', side: 1, from: 3, to: 17 },
  { id: 'north-road-west', road: 'north-road', side: -1, from: 47, to: 72 },
  { id: 'north-road-far', road: 'north-road', side: 1, from: 92, to: 140 },
  { id: 'inland-road-south', road: 'inland-road', side: 1, from: 3, to: 20 },
  { id: 'inland-road-north', road: 'inland-road', side: -1, from: 22, to: 37 },
  { id: 'inland-road-far', road: 'inland-road', side: 1, from: 70, to: 125 },
];
/** The middle of a hedge is this far behind the road-side fence, so the fence stands clear in front of it. */
const HEDGE_BEHIND_FENCE_M = 1.6;

export interface HedgeBush {
  x: number;
  z: number;
  y: number;
  sx: number;
  sy: number;
  sz: number;
  turn: number;
}

/** The gorse bushes of every hedge: one about every 1.3 m, of uneven size. */
export function countryHedgeBushes(): HedgeBush[] {
  const bushes: HedgeBush[] = [];
  let seed = 7717;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const run of COUNTRY_HEDGES) {
    const road = COUNTRY_ROADS.find((r) => r.id === run.road);
    if (!road) continue;
    const n = Math.max(1, Math.round((run.to - run.from) / 1.3));
    for (let i = 0; i <= n; i++) {
      const out = run.from + ((run.to - run.from) * i) / n;
      const p = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, out + (rand() - 0.5) * 0.3, run.side * (gateHalfWidth(road) + HEDGE_BEHIND_FENCE_M + (rand() - 0.5) * 0.3));
      const sy = 0.75 + rand() * 0.45;
      bushes.push({ x: p.x, z: p.z, y: countryGroundHeight(p.x, p.z) + sy * 0.55, sx: 0.85 + rand() * 0.35, sy, sz: 0.85 + rand() * 0.35, turn: rand() * Math.PI });
    }
  }
  return bushes;
}

export interface GateBar {
  /**
   * Centre, length, height and thickness of one timber of a gate. The timber's length lies along
   * (cos yaw, 0, -sin yaw), lifted by `tilt` (the brace's slope; 0 for the rest). `brace` marks the brace.
   */
  x: number;
  y: number;
  z: number;
  length: number;
  height: number;
  thick: number;
  yaw: number;
  tilt: number;
  brace: boolean;
}
const GATE_BAR_HEIGHTS = [0.25, 0.47, 0.69, 0.91, 1.13] as const;
const GATE_MID_HEIGHT = GATE_BAR_HEIGHTS[2];

/**
 * A five-bar timber gate across each road's mouth, hung on the boundary fence's two strainers (MOOD.md section 3).
 * Two leaves on a road, one on a track. Closed: it is what the car's stop at WORLD_EDGE looks like there.
 */
export function countryGateBars(): GateBar[] {
  const bars: GateBar[] = [];
  for (const road of COUNTRY_ROADS) {
    const half = gateHalfWidth(road);
    const leaves = road.width > 5 ? 2 : 1;
    const leafLen = (2 * half - 0.2) / leaves;
    const alongX = road.side === 'north';
    // A timber's length runs toward greater x on a north road and toward greater z on a west road.
    const yaw = alongX ? 0 : -Math.PI / 2;
    for (let l = 0; l < leaves; l++) {
      const mid = -half + 0.1 + leafLen * (l + 0.5);
      const c = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, 0, mid);
      const y = countryGroundHeight(c.x, c.z);
      const put = (offset: number, yy: number, length: number, height: number, thick: number, tilt = 0, brace = false) =>
        bars.push({ x: c.x + (alongX ? offset : 0), y: y + yy, z: c.z + (alongX ? 0 : offset), length, height, thick, yaw, tilt, brace });
      for (const h of GATE_BAR_HEIGHTS) put(0, h, leafLen - 0.04, 0.09, 0.03);
      put(-leafLen / 2 + 0.05, GATE_MID_HEIGHT, 0.09, 1.0, 0.05);
      put(leafLen / 2 - 0.05, GATE_MID_HEIGHT, 0.09, 1.0, 0.05);
      // The brace runs from the foot of the hinge stile to the top of the latch stile.
      const rise = GATE_BAR_HEIGHTS[4] - GATE_BAR_HEIGHTS[0];
      const hingeAtLow = leaves === 1 || l === 0;
      put(0, GATE_MID_HEIGHT, Math.hypot(leafLen - 0.2, rise), 0.07, 0.025, (hingeAtLow ? 1 : -1) * Math.atan2(rise, leafLen - 0.2), true);
    }
  }
  return bars;
}

// ---------------------------------------------------------------------------------------------------------
// Meshes
// ---------------------------------------------------------------------------------------------------------

/** A paddock has its own colour this far from the detailed ground, and the town's grass at its edge. */
const FIELD_BLEND_M = 60;
/** Gravel is a shade darker than the town's macadam. */
const ROAD_COLOURS: Record<RoadKind, number> = { gravel: 0x9c8f76, earth: 0x6b5a44 };
/** How white full snow makes a thing lying open to the sky, the town's own figures (setAtmosphereVisuals). Walls, posts and gates stay as they are. */
export const SNOW = { colour: 0xe9eff5, roof: 0.85, road: 0.8, hedge: 0.5 } as const;
const GORSE_COLOUR = 0x47522e;
const GATE_COLOUR = 0x8b7c66;
/** Paints that are big enough to throw a shadow worth drawing. */
const SHADOW_PAINTS: readonly PaintKey[] = ['cream', 'darkCream', 'fawn', 'paleGreen', 'shedWall', 'redOxide', 'iron'];

/** Colours that snow changes: `paint()` a material here and `set()` moves it between its own colour and white. */
export class SnowPaint {
  private readonly mats: { mat: THREE.MeshStandardMaterial; own: THREE.Color; weight: number }[] = [];
  private readonly white = new THREE.Color(SNOW.colour);
  paint(mesh: THREE.Mesh, weight: number): void {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    this.mats.push({ mat, own: mat.color.clone(), weight });
  }
  set(cover: number): void {
    for (const { mat, own, weight } of this.mats) mat.color.copy(own).lerp(this.white, cover * weight);
  }
}

function meshOf(track: Track, positions: number[], colour: number, name: string, normals?: number[]): THREE.Mesh {
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ color: colour, roughness: 1 })));
  mesh.name = name;
  return mesh;
}

/**
 * The far ground: the paddocks in one mesh on the town ground's material (its attributes: uv, colour, `worn`), the through roads in
 * another. Normals come from the ground's own slope over 60 m, so the downs shade as downs.
 */
function buildFarGround(track: Track, snow: SnowPaint, groundMaterial?: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  group.name = 'far-country-ground';
  const { cells } = farGround();
  const eps = 30;
  for (const part of ['paddocks', 'road'] as const) {
    const positions: number[] = [];
    const normals: number[] = [];
    const colours: number[] = [];
    const uvs: number[] = [];
    for (const cell of cells) {
      if ((cell.kind === 'road') !== (part === 'road')) continue;
      const field = cell.kind === 'road' ? null : cell.kind;
      for (const p of cell.tris) {
        positions.push(p[0], p[1], p[2]);
        if (field) {
          colours.push(...fieldGrass(field, p[0], p[2], grassSite(p[0], p[2]), smooth(distanceFromDetailedGround(p[0], p[2]) / FIELD_BLEND_M)));
          // The detailed ground's own mapping, carried on past its edge.
          uvs.push((p[0] - G.minX) / (G.maxX - G.minX), 1 - (p[2] - G.minZ) / (G.maxZ - G.minZ));
        }
        const nx = countryGroundHeight(p[0] - eps, p[2]) - countryGroundHeight(p[0] + eps, p[2]);
        const nz = countryGroundHeight(p[0], p[2] - eps) - countryGroundHeight(p[0], p[2] + eps);
        const len = Math.hypot(nx, 2 * eps, nz);
        normals.push(nx / len, (2 * eps) / len, nz / len);
      }
    }
    const mesh = meshOf(track, positions, part === 'road' ? ROAD_COLOURS.gravel : 0xffffff, `far-country-${part}`, normals);
    if (part === 'road') snow.paint(mesh, SNOW.road);
    else {
      mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      mesh.geometry.setAttribute('worn', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3), 1));
      if (groundMaterial) mesh.material = groundMaterial;
      else (mesh.material as THREE.MeshStandardMaterial).vertexColors = true;
    }
    group.add(mesh);
  }
  return group;
}

/** A road ribbon on the detailed ground as triangles: it follows the ground every 2 m, as the town's road ribbons do. */
export function nearRoadTriangles(road: CountryRoad): number[] {
  const lift = 0.06;
  const positions: number[] = [];
  const length = nearRoadLength(road);
  const n = Math.max(1, Math.round(length / 2));
  const at = (i: number, side: number): P3 => {
    const p = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, (length * i) / n, (side * road.width) / 2);
    return [p.x, countryGroundHeight(p.x, p.z) + lift, p.z];
  };
  for (let i = 0; i < n; i++) {
    const quad = [at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1)];
    for (const [a, b, c] of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) {
      const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      positions.push(...a, ...(ny >= 0 ? b : c), ...(ny >= 0 ? c : b));
    }
  }
  return positions;
}

function buildNearRoads(track: Track, snow: SnowPaint): THREE.Group {
  const group = new THREE.Group();
  group.name = 'country-roads';
  (Object.keys(ROAD_COLOURS) as RoadKind[]).forEach((kind) => {
    const positions = COUNTRY_ROADS.filter((r) => r.kind === kind).flatMap((r) => nearRoadTriangles(r));
    if (!positions.length) return;
    const mesh = meshOf(track, positions, ROAD_COLOURS[kind], `country-road-${kind}`);
    mesh.receiveShadow = true;
    snow.paint(mesh, SNOW.road);
    group.add(mesh);
  });
  return group;
}

function buildFences(track: Track): THREE.Group {
  const group = new THREE.Group();
  group.name = 'paddock-fences';
  const posts = countryFencePosts();
  // The same posts and wire as the boundary fence (FENCE_LOOK): one look for every fence of the countryside.
  const L = FENCE_LOOK;
  const postMat = track(new THREE.MeshStandardMaterial({ color: L.postColour, roughness: L.postRoughness }));
  const wireMat = track(new THREE.MeshStandardMaterial({ color: L.wireColour, roughness: L.wireRoughness, metalness: L.wireMetalness }));
  const postGeo = track(postGeometry());
  // A three-sided wire, 1 m long along x: half the triangles of a box, and nobody can tell at 2 cm.
  const wireGeo = track(new THREE.CylinderGeometry(PADDOCK_WIRE_M / 2, PADDOCK_WIRE_M / 2, 1, 3, 1, true));
  wireGeo.rotateZ(Math.PI / 2);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, posts.filter((p) => p.drawn).length);
  postInst.name = 'paddock-fence-posts';
  const pieces = wirePieces(posts, (i) => posts[i].wired && !posts[i].last);
  const wireInst = new THREE.InstancedMesh(wireGeo, wireMat, Math.max(1, pieces.length * BOUNDARY_FENCE_WIRE_HEIGHTS.length));
  wireInst.name = 'paddock-fence-wires';
  const dummy = new THREE.Object3D();
  let w = 0;
  let drawn = 0;
  for (const p of posts) {
    if (p.drawn) {
      dummy.position.set(p.x, p.y + (L.postTopM - L.postBuriedM) / 2, p.z);
      dummy.rotation.set(0, p.twist, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(drawn++, dummy.matrix);
    }
  }
  for (const [from, to] of pieces) {
    const p = posts[from];
    const b = posts[to];
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const flat = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    for (const h of BOUNDARY_FENCE_WIRE_HEIGHTS) {
      const ya = p.y + h;
      const yb = b.y + h;
      dummy.position.set((p.x + b.x) / 2, (ya + yb) / 2 - L.wireDropM, (p.z + b.z) / 2);
      dummy.rotation.set(0, yaw, Math.atan2(yb - ya, flat));
      dummy.scale.set(Math.hypot(flat, yb - ya), 1, 1);
      dummy.updateMatrix();
      wireInst.setMatrixAt(w++, dummy.matrix);
    }
  }
  wireInst.count = w;
  postInst.computeBoundingSphere();
  wireInst.computeBoundingSphere();
  group.add(postInst, wireInst);
  return group;
}

function buildHedges(track: Track, snow: SnowPaint): THREE.InstancedMesh {
  const bushes = countryHedgeBushes();
  // Shaded as a round thing: with a normal per face a bush of 20 triangles looks like a cut stone.
  const geo = track(new THREE.IcosahedronGeometry(1, 0));
  geo.setAttribute('normal', geo.attributes.position.clone());
  const mat = track(new THREE.MeshStandardMaterial({ color: GORSE_COLOUR, roughness: 1 }));
  const inst = new THREE.InstancedMesh(geo, mat, bushes.length);
  inst.name = 'gorse-hedges';
  snow.paint(inst, SNOW.hedge);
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

function buildGates(track: Track): THREE.InstancedMesh {
  const bars = countryGateBars();
  const inst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(1, 1, 1)),
    track(new THREE.MeshStandardMaterial({ color: GATE_COLOUR, roughness: 0.95 })),
    bars.length
  );
  inst.name = 'road-gates';
  const dummy = new THREE.Object3D();
  bars.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    // Euler XYZ: the tilt (about z) is applied first, then the turn about y that lays the timber along its gate.
    dummy.rotation.set(0, b.yaw, b.tilt);
    dummy.scale.set(b.length, b.height, b.thick);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.computeBoundingSphere();
  return inst;
}

/** Houses: one mesh per cluster and paint, so a cluster out of view is not drawn and no shader program is new. */
function buildHouses(track: Track, snow: SnowPaint): THREE.Group {
  const group = new THREE.Group();
  group.name = 'country-houses';
  for (const cluster of houseClusters()) {
    const byPaint = new Map<PaintKey, number[]>();
    for (const house of COUNTRY_HOUSES.filter((h) => h.cluster === cluster)) {
      const c = houseFootprint(house);
      const nearest = Math.min(...c.map((p) => distanceFromDrivable(p[0], p[1])));
      for (const [paint, positions] of houseTriangles(house, countryGroundHeight, nearest <= SMALL_PARTS_DRAW_DISTANCE_M)) {
        const list = byPaint.get(paint);
        if (list) for (const v of positions) list.push(v);
        else byPaint.set(paint, [...positions]);
      }
    }
    for (const [paint, positions] of byPaint) {
      const mesh = meshOf(track, positions, PAINT[paint], `country-houses-${cluster}-${paint}`);
      mesh.castShadow = SHADOW_PAINTS.includes(paint);
      mesh.receiveShadow = true;
      if (paint === 'redOxide' || paint === 'iron') snow.paint(mesh, SNOW.roof);
      group.add(mesh);
    }
  }
  return group;
}

export interface Countryside {
  group: THREE.Group;
  /** 0 to 1: how much snow lies on roofs, roads and hedges. The paddocks take theirs from the town ground's material. */
  setSnow: (cover: number) => void;
}

/**
 * Everything beyond the boundary fence. `track` registers geometry and materials for disposal; `groundMaterial` is the detailed
 * ground's, which the paddocks share.
 */
export function buildCountryside(track: Track, groundMaterial?: THREE.Material): Countryside {
  const snow = new SnowPaint();
  const group = new THREE.Group();
  group.name = 'countryside';
  group.add(buildFarGround(track, snow, groundMaterial), buildNearRoads(track, snow), buildFences(track), buildHedges(track, snow), buildGates(track), buildHouses(track, snow));
  return { group, setSnow: (cover) => snow.set(cover) };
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
