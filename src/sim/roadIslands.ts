/**
 * C-065: things that stand in the middle of the carriageway, with traffic passing on both sides, and the rule that takes
 * everyone who follows the circuit round them. Add an island to ROAD_ISLANDS and the drays, rival cars, cyclists, racing
 * animals and Arthur's demo lap all pass it; it needs its own solid block in terrain.ts.
 *
 * Works in circuit coordinates (distance along the loop, lane offset). Plain numbers: no DOM, no three.js.
 */
import { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } from './circuitPath';
import { TROOPERS_MEMORIAL } from './troopersMemorial';

export interface RoadIsland {
  id: string;
  x: number;
  z: number;
  /** Half the side of its square foot. */
  half: number;
}

export const ROAD_ISLANDS: readonly RoadIsland[] = [TROOPERS_MEMORIAL];

const ON_CIRCUIT = ROAD_ISLANDS.map((island) => {
  const p = projectToCircuitLoop(island.x, island.z);
  return { island, dist: p.dist, lane: p.laneOffset };
});

/** Drivers start to move over this far before the island. */
export const ISLAND_SIGHT_M = 30;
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
}

const wrap = (d: number): number =>
  d > TOTAL_CIRCUIT_LEN / 2 ? d - TOTAL_CIRCUIT_LEN : d < -TOTAL_CIRCUIT_LEN / 2 ? d + TOTAL_CIRCUIT_LEN : d;

/** The lanes closed by an island to a driver at `progress` with a round body of `radius` who minds it from `sightM` on, or null. */
export function laneKeepOut(progress: number, radius: number, sightM = ISLAND_SIGHT_M): LaneKeepOut | null {
  for (const { island, dist, lane } of ON_CIRCUIT) {
    const ahead = wrap(dist - progress);
    if (ahead > sightM || ahead < -(island.half + tailOf(radius))) continue;
    const clear = island.half + halfWidthOf(radius) + ISLAND_SIDE_GAP_M;
    const gap = Math.max(0, ahead - island.half);
    return { id: island.id, lo: lane - clear, hi: lane + clear, gap, settled: gap < ISLAND_SETTLED_M };
  }
  return null;
}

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
  return ON_CIRCUIT.some(
    ({ island, dist, lane: at }) =>
      Math.abs(wrap(dist - progress)) < island.half + reach && Math.abs(lane - at) < island.half + halfWidth
  );
}

/** For someone pushed sideways or put on a mark: the nearest lane beside the island, or the same lane where there is none. */
export function laneBesideIsland(progress: number, lane: number, radius: number): number {
  const halfWidth = halfWidthOf(radius);
  for (const { island, dist, lane: at } of ON_CIRCUIT) {
    if (Math.abs(wrap(dist - progress)) >= island.half + LONGEST_REACH_M) continue;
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
