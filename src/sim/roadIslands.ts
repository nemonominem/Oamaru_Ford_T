/**
 * C-065: things that stand in the middle of the carriageway, with traffic passing on both sides, and the rule that takes
 * everyone who follows the circuit round them. Add an island to ROAD_ISLANDS and the drays, rival cars, cyclists, racing
 * animals and Arthur's demo lap all pass it; it needs its own solid block in terrain.ts.
 *
 * Works in circuit coordinates (distance along the loop, lane offset). Plain numbers: no DOM, no three.js.
 */
import { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } from './circuitPath';
import { THAMES_CENTRE_X, THAMES_TREE_ROW } from './thamesStreet';
import { MEMORIAL_PLACE_NOW, TROOPERS_MEMORIAL } from './troopersMemorial';
import { STREET_TREES, TREE_GUARD } from './vegetation';

export interface RoadIsland {
  id: string;
  x: number;
  z: number;
  /** Half of its foot across the road, and along it where that is longer. */
  half: number;
  halfAlong?: number;
  /** Outside the Race everybody passes it on the left, whatever side his lane is on. */
  keepLeft?: boolean;
}

/** The last tree of the stretch before the corner with the wharf road, where the circuit leaves Thames Street. */
const AVENUE_SOUTH = Math.max(...STREET_TREES.filter((t) => t.site === 'thames-post-office').map((t) => t.z)) + TREE_GUARD.baseHalf;
/** The trees of 1911 still end where the town of now has its memorial, until they are planted along the true street (plans/town-layout/PLAN.md, 3f). */
const AVENUE_NORTH = MEMORIAL_PLACE_NOW.z + TROOPERS_MEMORIAL.half;
/**
 * The ground of the two rows of trees down the middle of Thames Street, from the memorial to the wharf road. It is closed to the traffic all
 * year, with trees or before they were planted, and across its gaps too: who drives here keeps left of the middle.
 */
export const THAMES_AVENUE: RoadIsland = {
  id: 'thames-avenue',
  x: THAMES_CENTRE_X,
  z: (AVENUE_NORTH + AVENUE_SOUTH) / 2,
  half: THAMES_TREE_ROW + TREE_GUARD.baseHalf,
  halfAlong: (AVENUE_SOUTH - AVENUE_NORTH) / 2,
  keepLeft: true,
};

export const ROAD_ISLANDS: readonly RoadIsland[] = [TROOPERS_MEMORIAL, THAMES_AVENUE];

const ON_CIRCUIT = ROAD_ISLANDS.map((island) => {
  const p = projectToCircuitLoop(island.x, island.z);
  return { island, dist: p.dist, lane: p.laneOffset, along: island.halfAlong ?? island.half };
});

/** Those the circuit really passes. In the layout of 1911 it does not reach the memorial before step 3f (CIRCUIT_1911). */
const IN_THE_WAY = ON_CIRCUIT.filter(({ island, lane }) => Math.abs(lane) < 20 + island.half);

/** Drivers start to move over this far before the island. */
export const ISLAND_SIGHT_M = 30;
/** Outside the Race, where some have the whole road to cross to its left side. */
export const KEEP_LEFT_SIGHT_M = 60;
/** From here to the island the side is settled: nobody crosses in front of it. */
const ISLAND_SETTLED_M = 7;
/** Room left between a vehicle's side and the lowest step. */
const ISLAND_SIDE_GAP_M = 0.55;
/** Nose of the longest vehicle on the circuit, a dray with its horse. */
const LONGEST_REACH_M = 3.1;
/** How far a road user reaches behind its middle: beside the island until that is past. */
const tailOf = (radius: number): number => (radius > 1.6 ? 2.4 : radius > 1 ? 1.9 : 1.2);

/** Half the width of whoever follows the circuit: the round bodies of vehicles are far wider than the vehicles. */
const halfWidthOf = (radius: number): number => Math.min(radius, 1);

export interface LaneKeepOut {
  id: string;
  /** Lanes strictly between these two are closed. */
  lo: number;
  hi: number;
  /** Metres from the driver's centre to the island's near edge (0 beside it). */
  gap: number;
  /** Too near to change sides any more. */
  settled: boolean;
  /** To be passed on the left, except in the Race. */
  keepLeft: boolean;
}

const wrap = (d: number): number =>
  d > TOTAL_CIRCUIT_LEN / 2 ? d - TOTAL_CIRCUIT_LEN : d < -TOTAL_CIRCUIT_LEN / 2 ? d + TOTAL_CIRCUIT_LEN : d;

/**
 * The lanes closed by the islands ahead to a driver at `progress` with a round body of `radius` who minds them from `sightM` on, or null.
 * Two in sight at once count as one, as wide as the wider and as near as the nearer: nobody swings in between them.
 */
export function laneKeepOut(progress: number, radius: number, sightM = ISLAND_SIGHT_M): LaneKeepOut | null {
  let out = null as LaneKeepOut | null;
  for (const { island, dist, lane, along } of IN_THE_WAY) {
    const ahead = wrap(dist - progress);
    if (ahead - along > sightM - island.half || ahead < -(along + tailOf(radius))) continue;
    const clear = island.half + halfWidthOf(radius) + ISLAND_SIDE_GAP_M;
    const gap = Math.max(0, ahead - along);
    out = {
      id: out && out.gap <= gap ? out.id : island.id,
      lo: Math.min(lane - clear, out?.lo ?? Infinity),
      hi: Math.max(lane + clear, out?.hi ?? -Infinity),
      gap: Math.min(gap, out?.gap ?? Infinity),
      settled: gap < ISLAND_SETTLED_M || !!out?.settled,
      keepLeft: !!island.keepLeft || !!out?.keepLeft,
    };
  }
  return out;
}

/** How far from the middle anybody may be pushed where the road is no wider than elsewhere, m. */
const ROAD_EDGE_LANE = 5.6;
/** The same beside the trees: clear of the carts at the kerb, and of the rope in the Race. */
const AVENUE_EDGE_LANE = 9.2;
/** Over this distance the traffic draws in again before the corner. */
const AVENUE_TAPER_M = 45;
/** How far from the middle anybody may be pushed at this place on the circuit, m. */
export function roadEdgeLane(progress: number): number {
  const { dist, along } = ON_CIRCUIT.find((i) => i.island === THAMES_AVENUE)!;
  const ahead = wrap(dist - progress);
  // From the memorial's far side on: the street is as wide there.
  if (ahead > along + 2 * TROOPERS_MEMORIAL.half || ahead < -along) return ROAD_EDGE_LANE;
  return ROAD_EDGE_LANE + (AVENUE_EDGE_LANE - ROAD_EDGE_LANE) * Math.min(1, (ahead + along) / AVENUE_TAPER_M);
}
/** Whether the driver is beside the trees, where the slow keep to the kerb and the quick pass between them and the trees. */
export const isBesideAvenue = (progress: number): boolean => roadEdgeLane(progress) > ROAD_EDGE_LANE;

/** `lane` moved out of the closed lanes, to the side it is on (or, while undecided, the nearer one). */
export function openLane(lane: number, k: LaneKeepOut): number {
  if (lane <= k.lo || lane >= k.hi) return lane;
  return lane < (k.lo + k.hi) / 2 ? k.lo : k.hi;
}

/**
 * Highest speed at which a driver in `lane` is still out of the closed lanes when its nose reaches the island, moving
 * over at `sideMps`. Infinity once it is clear.
 */
export function islandSpeedCap(lane: number, targetLane: number, k: LaneKeepOut, sideMps = 1.1): number {
  const need = targetLane < (k.lo + k.hi) / 2 ? lane - k.lo : k.hi - lane;
  if (need <= 0.15) return Infinity;
  return Math.max(0, k.gap - LONGEST_REACH_M) / (need / sideMps);
}

/** Metres along the circuit from `progress` to the middle of an island: negative once past it. */
export function islandAhead(progress: number, id: string): number {
  const at = ON_CIRCUIT.find((i) => i.island.id === id)!;
  return wrap(at.dist - progress);
}

/** True when a vehicle at this place on the circuit would stand in an island's foot. */
export function insideIsland(progress: number, lane: number, halfWidth = 1, reach = 2.2): boolean {
  return IN_THE_WAY.some(
    ({ island, dist, lane: at, along }) =>
      Math.abs(wrap(dist - progress)) < along + reach && Math.abs(lane - at) < island.half + halfWidth
  );
}

/** For someone pushed sideways or put on a mark: the nearest lane beside the island, or the same lane where there is none. */
export function laneBesideIsland(progress: number, lane: number, radius: number): number {
  const halfWidth = halfWidthOf(radius);
  for (const { island, dist, lane: at, along } of IN_THE_WAY) {
    if (Math.abs(wrap(dist - progress)) >= along + LONGEST_REACH_M) continue;
    const least = island.half + halfWidth + 0.25; // a shaken car stands askew: room for its corners
    if (Math.abs(lane - at) < least) return at + (lane < at ? -least : least);
  }
  return lane;
}

/** Where the islands are, for tests and telemetry. */
export const islandsOnCircuit = (): { id: string; x: number; z: number; dist: number; lane: number }[] =>
  ON_CIRCUIT.map(({ island, dist, lane }) => {
    const p = sampleCircuitLoop(dist, lane);
    return { id: island.id, x: p.x, z: p.z, dist, lane };
  });
