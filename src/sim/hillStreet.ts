import type { ColliderBox } from './types';

// U-071 (asked for by Gilles, 25 Dec 2026, from photographs): a row of villas on the Cape Wanbrow road, one storey to the
// road and two to the garden, because the ground falls away behind them. Plain numbers only and no imports but types, because
// terrain.ts reads this file.
//
//   HILL_STREET          the row's lines: fence, front walls, and where the ground falls away behind them
//   HILL_VILLAS          one row per villa: its plan, its trimmings and its paint. A new villa is a new row.
//   hillTerraceDrop()    how much lower the ground lies than the plain hill: terrain.ts takes it off its height
//   hillStreetColliders() the houses and the garden fence, as terrain.ts WORLD_COLLIDERS
//
// hillVillas.ts builds a row's house from these numbers; hillStreetModel.ts draws the houses, fences and gardens.
//
// Licence, not history: the 'red-roof' villa follows photographs of a house of the period, drawn without modern fittings; it is not an
// Oamaru house. The kind of house is right for New Zealand before 1914 (HISTORY.md H-085). Nothing we know of says that villas stood
// here: never cite this row as Oamaru.

export const HILL_STREET = {
  /** The street fence, on the north verge of the Cape Wanbrow road (its edge is z 188.8, its lamps stand at z 187.5). */
  fenceZ: 186.6,
  /** The main front walls. Each house runs from here to smaller z, down the slope. */
  frontWallZ: 181.4,
  /** The wire fence at the foot of the gardens. */
  backFenceZ: 156,
  /**
   * The gardens' two ends. The row stands behind the block between Thames Street and Tyne Street and behind the trees of 'cape-plot-east'
   * (vegetation.ts), so that it is not at the end of Thames Street's view (Gilles, 25 Dec 2026), and leaves the middle of Tyne Street's open. Held by a test.
   */
  minX: -82,
  maxX: -30,
  /** The street lamps (x -65 and -30) stand clear of the red-roofed villa's front. */
  plotW: 13,
} as const;

/** The ground behind the front walls falls this much more than the hill does: room for a lower storey that opens on the garden. */
const TERRACE = {
  dropM: 2.05,
  /** The bank lies under the houses, from just behind the front wall to the garden verandah. */
  topZ: 181,
  footZ: 170.4,
  /** Down the garden and the paddock the ground comes back to the plain hill, before Wansbeck Street's verge. */
  backToHillZ: 134,
  /** Beyond the row's ends the bank dies out over this distance. East: before the summit sheep (x -16). */
  westM: 9.5,
  eastM: 14,
} as const;

const ease = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** How far the ground lies below the plain hill at a point, m. 0 everywhere but on the row and the paddock below it. */
export function hillTerraceDrop(x: number, z: number): number {
  const T = TERRACE;
  const H = HILL_STREET;
  if (z >= T.topZ || z <= T.backToHillZ || x <= H.minX - T.westM || x >= H.maxX + T.eastM) return 0;
  const down = z >= T.footZ ? ease((T.topZ - z) / (T.topZ - T.footZ)) : ease((z - T.backToHillZ) / (T.footZ - T.backToHillZ));
  const across = ease((x - (H.minX - T.westM)) / T.westM) * ease((H.maxX + T.eastM - x) / T.eastM);
  return T.dropM * down * across;
}

export interface VillaPaint {
  wall: number;
  roof: number;
  /** Verandahs, windows, bay, gutters. */
  trim: number;
  /** Bargeboards, fascia and finial. */
  accent: number;
  /** The frieze under the eaves, between the brackets. */
  frieze: number;
  door: number;
}

export interface HillVilla {
  id: string;
  /** Middle of the house. */
  x: number;
  /** Width across the front, m. */
  w: number;
  /** The front wing under its own gable: its width, or 0 for a square-fronted villa. */
  wingW: number;
  /** Which end the wing is on, seen from the road. */
  wing: 'left' | 'right';
  /** The wing's window: a three-sided bay, or a pair of sashes in the flat wall. */
  bay: 'canted' | 'flat';
  /** 'scalloped' bargeboards with roundels, or plain boards. */
  gable: 'scalloped' | 'plain';
  /** A flowering climber on the front verandah and agapanthus along the fence. */
  flowers: boolean;
  paint: VillaPaint;
}

const plotMiddle = (n: number): number => HILL_STREET.minX + HILL_STREET.plotW * (n + 0.5);

// The neighbours keep to the paints of H-031 (cream, fawn, pale green or beige walls; iron unpainted or red oxide). 'red-roof' has the
// colours of the photographs.
export const HILL_VILLAS: readonly HillVilla[] = [
  {
    id: 'west', x: plotMiddle(0), w: 10.4, wingW: 4.2, wing: 'left', bay: 'flat', gable: 'plain', flowers: false,
    paint: { wall: 0xb9bfa2, roof: 0x858b8c, trim: 0xe6e0cd, accent: 0x5d6a4c, frieze: 0xd2cfb6, door: 0x4a3a2c },
  },
  {
    id: 'middle', x: plotMiddle(1), w: 10, wingW: 0, wing: 'left', bay: 'flat', gable: 'plain', flowers: false,
    paint: { wall: 0xbca988, roof: 0x7a4034, trim: 0xe6dfca, accent: 0x5a3327, frieze: 0xd8cba9, door: 0x6a2a25 },
  },
  {
    id: 'red-roof', x: plotMiddle(2), w: 11.4, wingW: 4.7, wing: 'right', bay: 'canted', gable: 'scalloped', flowers: true,
    paint: { wall: 0xf0cd92, roof: 0xa65a52, trim: 0xf1eee4, accent: 0x7a2427, frieze: 0xe2b9a4, door: 0x3d2418 },
  },
  {
    id: 'east', x: plotMiddle(3), w: 10.8, wingW: 4.4, wing: 'left', bay: 'canted', gable: 'scalloped', flowers: false,
    paint: { wall: 0xd9d0b4, roof: 0x858b8c, trim: 0xebe6d6, accent: 0x54453a, frieze: 0xe0d8bf, door: 0x6a2a25 },
  },
];

/** Depths of the plan, measured from the main front wall (z 0; the road is towards +z), m. Shared by every villa of the row. */
export const VILLA_DEPTHS = {
  /** The front verandah, and the wing beside it, come this far forward. */
  verandah: 1.7,
  bay: 0.75,
  /** From the front wall to the back wall. */
  body: 9,
  /** The two-storey verandah on the garden side, under the main roof. */
  backVerandah: 2,
} as const;

/** The solid part of a villa: from its garden verandah to its bay. */
function villaCollider(v: HillVilla): ColliderBox {
  const D = VILLA_DEPTHS;
  const f = HILL_STREET.frontWallZ;
  return {
    minX: v.x - v.w / 2,
    maxX: v.x + v.w / 2,
    minZ: f - D.body - D.backVerandah,
    maxZ: f + D.verandah + (v.wingW > 0 && v.bay === 'canted' ? D.bay : 0),
    label: 'Hill villa',
  };
}

/** The gardens are closed all round, so nothing planted in them needs to be solid. 'Garden fence': the camera sees over it. */
export function hillStreetColliders(): ColliderBox[] {
  const H = HILL_STREET;
  const t = 0.1;
  const label = 'Garden fence';
  return [
    ...HILL_VILLAS.map(villaCollider),
    { minX: H.minX - t, maxX: H.maxX + t, minZ: H.fenceZ - t, maxZ: H.fenceZ + t, label },
    { minX: H.minX - t, maxX: H.maxX + t, minZ: H.backFenceZ - t, maxZ: H.backFenceZ + t, label },
    { minX: H.minX - t, maxX: H.minX + t, minZ: H.backFenceZ, maxZ: H.fenceZ, label },
    { minX: H.maxX - t, maxX: H.maxX + t, minZ: H.backFenceZ, maxZ: H.fenceZ, label },
  ];
}
