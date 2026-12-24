import { WORLD_EDGE } from './terrain';

// C-157: the roads that carry on from the town's streets past the boundary fence. This table is the one place
// that says where they run. Read by boundaryFence.ts (the fence opens at each road's mouth), countryside.ts
// (ribbons, far-ground road cells, gates, road-side fences, hedges) and countryHouses.ts (houses face a road).
// It imports nothing but the world's limits, so all three can import it.

export type RoadKind = 'gravel' | 'earth';
/** The side of the town a road leaves by. A north road runs along -z at a fixed x; a west road along -x at a fixed z. */
export type TownSide = 'north' | 'west';

export interface CountryRoad {
  id: string;
  side: TownSide;
  /** x of a north road's centre line, z of a west road's. */
  centre: number;
  width: number;
  kind: RoadKind;
  /** True: the road runs on across the far ground to its end. False: it stops `reach` metres past the boundary fence. */
  through: boolean;
  reach: number;
}

export const COUNTRY_ROADS: readonly CountryRoad[] = [
  // Thames Street carries on north as the main road out of town.
  { id: 'north-road', side: 'north', centre: -104, width: 7, kind: 'gravel', through: true, reach: 0 },
  // Wansbeck Street carries on west as the inland road (H-058: stone from Weston came in on the inland road).
  { id: 'inland-road', side: 'west', centre: 118, width: 7, kind: 'gravel', through: true, reach: 0 },
  // A farm track from the end of Severn Street to the homestead.
  { id: 'homestead-track', side: 'north', centre: -152, width: 2.8, kind: 'earth', through: false, reach: 56 },
];

export const countryRoad = (id: string): CountryRoad => {
  const road = COUNTRY_ROADS.find((r) => r.id === id);
  if (!road) throw new Error(`no country road ${id}`);
  return road;
};

/** Half the clear width of the gate at a road's mouth: the road and 0.4 m of verge each side. */
export const gateHalfWidth = (road: CountryRoad): number => road.width / 2 + 0.4;

/**
 * The road whose mouth opens the boundary fence at this point of it, or null. `along` is x on the north fence
 * and z on the west fence. The south fence has no road: the cape ends in the sea.
 */
export function roadMouthAt(side: 'north' | 'west' | 'south', along: number): CountryRoad | null {
  for (const road of COUNTRY_ROADS) {
    if (road.side === side && Math.abs(along - road.centre) < gateHalfWidth(road) - 1e-6) return road;
  }
  return null;
}

/** A point `out` metres past the boundary fence line along a road, `lateral` metres to the side (+x or +z). */
export function pointOnRoad(road: CountryRoad, fenceOffset: number, out: number, lateral = 0): { x: number; z: number } {
  return road.side === 'north'
    ? { x: road.centre + lateral, z: WORLD_EDGE.minZ - fenceOffset - out }
    : { x: WORLD_EDGE.minX - fenceOffset - out, z: road.centre + lateral };
}
