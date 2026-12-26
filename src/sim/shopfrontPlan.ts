// C-122: Thames Street single-storey veranda shopfronts, as data.
//
// One table says where each shop stands and who keeps it; one function turns it into a layout
// (body, shopfront, veranda, posts, fascia) in world metres. The builder (shopfronts.ts) only draws
// what the layout says, and the Node tests read the same layout, so a change here is checked
// without a renderer.
//
// Sources and rules (ISSUES.md C-122, C-066 Details "veranda gap list"):
// - Continuous shop verandas with fascia signboards on Thames Street: H-039, MOOD.md §2.1.
// - Names only from HISTORY.md H-062, as the source writes them, one per shop, never reused.
//   J. M'Diarmid, boot manufacturer, is "opposite the Post Office" (H-062): slot E1b, which faces the
//   Post Office front. Every other shop's position along the street is licence
//   (H-062: positions unverified except M'Diarmid).
// - No hotel or bar signs (H-010). A slot with no sourced name gets a plain, unlettered fascia.
// - Slots are the collider-safe gaps from the audit: front walls 4.5 m behind the east kerb, 3.5 m behind the west one,
//   both behind the WORLD_COLLIDERS faces, so terrain.ts colliders stay as they are.
//
// Pure data, no three.js and no DOM.

import { THAMES_KERB, behindKerb } from './thamesStreet';
import { STATIC_PROP_COLLIDERS } from './terrain';
import type { MaterialToken } from './render/palette';
import type { RoomKind } from './roomKinds';

export type StreetSide = 'east' | 'west';

export interface ShopfrontSlot {
  id: string;
  side: StreetSide;
  zMin: number;
  zMax: number;
  /** Body depth behind the front wall (E1 is shallow: the fellmongery's west wall is 4 m behind the shops' fronts). */
  depthM: number;
  /** True when the previous slot ends where this one starts (shared corner post). */
  abutsPrevious?: boolean;
}

export interface ShopOccupant {
  /** Name as the 1914 source writes it (HISTORY.md H-062), or null for a plain fascia. */
  name: string | null;
  trade: string | null;
  /** The kind of shop behind the glass (roomKinds.ts). */
  room: RoomKind;
  joinery: Extract<MaterialToken, 'joinery.green' | 'joinery.red'>;
  roof: Extract<MaterialToken, 'iron.galvanised' | 'iron.redOxide'>;
}

/** Front wall line per side (audit: 2.0 m behind the east collider face, 1.0 m behind the west one). */
export const THAMES_FRONT_X: Record<StreetSide, number> = { east: behindKerb('east', 4.5), west: behindKerb('west', 3.5) };
/** Carriageway edge per side: nothing of a veranda may reach past it. */
export const THAMES_CARRIAGEWAY_X: Record<StreetSide, number> = THAMES_KERB;

export const VERANDA = {
  /**
   * The veranda reaches the kerb, as in the Thames St photographs (H-039): the fascia's outer face
   * stops this far inside the kerb line, so nothing overhangs the carriageway.
   */
  edgeInsetFromKerbM: 0.04,
  /**
   * Post centres stand on the kerb stone, this far inside the kerb line. That keeps the footpath
   * clear for walkers (their lines run 1.3 m behind the kerbs) and for the car pulled up on the
   * footpath at a pickup or against a tree guard (C-123 smoke spots).
   */
  postInsetFromKerbM: 0.12,
  postSizeM: 0.12,
  maxPostSpacingM: 3.3,
  /** Clearance between a veranda post and any declared street post (tree guard, telegraph pole). */
  postClearM: 0.22,
  fasciaBottomM: 2.98,
  fasciaTopM: 3.54,
  roofAtWallM: 3.62,
  roofAtEdgeM: 3.36,
} as const;

export const SHOP_BODY = {
  /** Front parapet top above the footpath; hides the shop roof from the street. */
  parapetTopM: 5.1,
  roofM: 4.7,
  stallboardM: 0.72,
  windowTopM: 2.82,
  doorW: 1.2,
  doorH: 2.55,
  pilasterW: 0.26,
} as const;

export const SHOPFRONT_SLOTS: readonly ShopfrontSlot[] = [
  { id: 'E1a', side: 'east', zMin: -36, zMax: -25, depthM: 3.6 },
  { id: 'E1b', side: 'east', zMin: -25, zMax: -14, depthM: 3.6, abutsPrevious: true },
  { id: 'E2', side: 'east', zMin: 36.5, zMax: 42.5, depthM: 8 },
  { id: 'E3', side: 'east', zMin: 67.5, zMax: 75.5, depthM: 8 },
  { id: 'E4', side: 'east', zMin: 98.5, zMax: 105, depthM: 8 },
  { id: 'W1', side: 'west', zMin: -37.5, zMax: -30.5, depthM: 8 },
  { id: 'W2', side: 'west', zMin: 30.8, zMax: 41.5, depthM: 8 },
  { id: 'W3', side: 'west', zMin: 62.5, zMax: 71.2, depthM: 8 },
  { id: 'W4', side: 'west', zMin: 94.5, zMax: 104.8, depthM: 8 },
];

/** Who keeps each slot. Names and trades are H-062's wording; positions other than E1b are licence. */
export const SHOP_OCCUPANTS: Readonly<Record<string, ShopOccupant>> = {
  E1a: { name: 'N. M. Hood', trade: 'Tailor', room: 'draper', joinery: 'joinery.red', roof: 'iron.redOxide' },
  E1b: { name: "J. M'Diarmid", trade: 'Boot Manufacturer', room: 'boot shop', joinery: 'joinery.green', roof: 'iron.galvanised' },
  E2: { name: "Thorne's", trade: 'Confectioner', room: 'confectioner', joinery: 'joinery.red', roof: 'iron.galvanised' },
  E3: { name: 'F. G. Marshall', trade: 'Jeweller', room: 'jeweller', joinery: 'joinery.green', roof: 'iron.redOxide' },
  E4: { name: "Perks'", trade: 'Fishmonger', room: 'fishmonger', joinery: 'joinery.green', roof: 'iron.galvanised' },
  W1: { name: 'W. A. Dimick', trade: 'Saddlery and Horse Covers', room: 'saddler', joinery: 'joinery.red', roof: 'iron.galvanised' },
  W2: { name: 'Opera Hairdressing Saloon', trade: 'Tonsorial Artist', room: 'hairdresser', joinery: 'joinery.green', roof: 'iron.redOxide' },
  W3: { name: "D. Simpson's", trade: 'Furniture, Toys, Prams', room: 'furniture shop', joinery: 'joinery.red', roof: 'iron.galvanised' },
  W4: { name: "M'Kenzie's", trade: 'Cycles', room: 'cycle shop', joinery: 'joinery.green', roof: 'iron.redOxide' },
};

export interface ShopLayout {
  slot: ShopfrontSlot;
  occupant: ShopOccupant;
  /** +1 when the street lies towards +x (west side), -1 when towards -x (east side). */
  outward: 1 | -1;
  frontX: number;
  /** Body box in world x (min/max), along the street z (min/max). */
  body: { xMin: number; xMax: number; zMin: number; zMax: number };
  /** Outer face of the fascia. */
  verandaEdgeX: number;
  /** Post centres (world x, z). */
  posts: { x: number; z: number }[];
  /** Fascia aspect (width / height), for the sign atlas. */
  fasciaAspect: number;
}

/** Posts on the kerb, at most `maxPostSpacingM` apart, kept clear of declared street posts. */
/** Wall to the fascia's outer face on one side of the street: the footpath width less the inset. */
export function verandaDepthM(side: StreetSide): number {
  return Math.abs(THAMES_CARRIAGEWAY_X[side] - THAMES_FRONT_X[side]) - VERANDA.edgeInsetFromKerbM;
}

/** Wall to the post centres on one side of the street. */
export function verandaPostOutM(side: StreetSide): number {
  return Math.abs(THAMES_CARRIAGEWAY_X[side] - THAMES_FRONT_X[side]) - VERANDA.postInsetFromKerbM;
}

export function placeVerandaPosts(slot: ShopfrontSlot): { x: number; z: number }[] {
  const outward = slot.side === 'west' ? 1 : -1;
  const x = THAMES_FRONT_X[slot.side] + outward * verandaPostOutM(slot.side);
  const inset = 0.18;
  const z0 = slot.zMin + inset;
  const z1 = slot.zMax - inset;
  const spans = Math.max(1, Math.ceil((z1 - z0) / VERANDA.maxPostSpacingM));
  const half = VERANDA.postSizeM * 0.5;
  const clashes = (px: number, pz: number) =>
    STATIC_PROP_COLLIDERS.some(
      (c) => Math.hypot(c.x - px, c.z - pz) < c.radius + half * Math.SQRT2 + VERANDA.postClearM
    );
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i <= spans; i++) {
    // The shared corner post belongs to the previous shop.
    if (i === 0 && slot.abutsPrevious) continue;
    const want = z0 + ((z1 - z0) * i) / spans;
    let placed: number | null = null;
    for (const step of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
      const z = want + step;
      if (z < slot.zMin + inset - 1e-6 || z > slot.zMax - inset + 1e-6) continue;
      if (!clashes(x, z)) {
        placed = z;
        break;
      }
    }
    if (placed !== null) out.push({ x, z: Number(placed.toFixed(3)) });
  }
  return out;
}

export function layoutShopfronts(slots: readonly ShopfrontSlot[] = SHOPFRONT_SLOTS): ShopLayout[] {
  return slots.map((slot) => {
    const occupant = SHOP_OCCUPANTS[slot.id] ?? {
      name: null,
      trade: null,
      room: 'grocer' as const,
      joinery: 'joinery.green' as const,
      roof: 'iron.galvanised' as const,
    };
    const outward: 1 | -1 = slot.side === 'west' ? 1 : -1;
    const frontX = THAMES_FRONT_X[slot.side];
    const backX = frontX - outward * slot.depthM;
    return {
      slot,
      occupant,
      outward,
      frontX,
      body: {
        xMin: Math.min(frontX, backX),
        xMax: Math.max(frontX, backX),
        zMin: slot.zMin,
        zMax: slot.zMax,
      },
      verandaEdgeX: frontX + outward * verandaDepthM(slot.side),
      posts: placeVerandaPosts(slot),
      fasciaAspect: (slot.zMax - slot.zMin) / (VERANDA.fasciaTopM - VERANDA.fasciaBottomM),
    };
  });
}
