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
// - The covered footpath (C-220): posts at the kerb, about 1.85 m apart, roofs that step from shop to shop, along the shops of
//   the east side almost without a break: REF-059 and REF-062, H-154. Three kinds are read off those pictures, VERANDA_KINDS.
//   Which shop has which kind is licence; so is the one before the Empire Hotel, which has an iron veranda today.
// - The fronts stand on the line of the fronts, behind the WORLD_COLLIDERS faces, so terrain.ts colliders stay as they are.
//
// Pure data, no three.js and no DOM.

import { THAMES_KERB, behindKerb, fromFront } from './thamesStreet';
import { STATIC_PROP_COLLIDERS } from './terrain';
import type { MaterialToken } from './render/palette';
import type { RoomKind } from './roomKinds';

export type StreetSide = 'east' | 'west';

export interface ShopfrontSlot {
  id: string;
  side: StreetSide;
  zMin: number;
  zMax: number;
  /** Body depth behind the front wall. */
  depthM: number;
  /** True when the previous slot ends where this one starts (shared corner post). */
  abutsPrevious?: boolean;
  veranda: VerandaKind;
  /** Only the veranda: the building behind it is drawn elsewhere (thamesRows.ts). */
  verandaOnly?: boolean;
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

/** Front wall line per side. */
export const THAMES_FRONT_X: Record<StreetSide, number> = { east: fromFront('east', 0), west: fromFront('west', 0) };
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
  /** The widest part of a post, its plinth. */
  postSizeM: 0.2,
  /** REF-059: 1.85 m, to a quarter (the scale along the street is a motor car's wheelbase). */
  maxPostSpacingM: 2,
  /** Clearance between a veranda post and any declared street post (tree guard, telegraph pole). */
  postClearM: 0.22,
} as const;

export type VerandaKind = 'panelled' | 'plain' | 'curved';
/** Heights over the footpath, m. The eaves are read off REF-059 (camera 9.2 m up, to 5 %); how far the roofs rise to the wall is a guess. */
export interface VerandaShape {
  /** Under side and top of the board or beam along the kerb. */
  eaveBottomM: number;
  eaveTopM: number;
  roofAtEdgeM: number;
  roofAtWallM: number;
  /** Turned posts with plinth, collar and cap, or plain square ones. */
  post: 'turned' | 'square';
  /** The name: on the deep board between the posts, or on a board that stands on the edge of the roof. */
  board: { bottomM: number; topM: number; share: number };
  /** How far a curved roof bulges over the straight line. */
  bulgeM: number;
}
export const VERANDA_KINDS: Readonly<Record<VerandaKind, VerandaShape>> = {
  // The nearest one of REF-059: a deep board between the posts, which are turned.
  panelled: { eaveBottomM: 3.15, eaveTopM: 3.9, roofAtEdgeM: 3.8, roofAtWallM: 4.15, post: 'turned', board: { bottomM: 3.19, topM: 3.86, share: 0.98 }, bulgeM: 0 },
  // Its neighbours: square posts, a thin beam, the name on a board over it.
  plain: { eaveBottomM: 3.08, eaveTopM: 3.28, roofAtEdgeM: 3.3, roofAtWallM: 3.85, post: 'square', board: { bottomM: 3.34, topM: 4.04, share: 0.7 }, bulgeM: 0 },
  // Further north: a roof of bent iron.
  curved: { eaveBottomM: 3.02, eaveTopM: 3.24, roofAtEdgeM: 3.24, roofAtWallM: 3.9, post: 'turned', board: { bottomM: 3.3, topM: 3.98, share: 0.62 }, bulgeM: 0.42 },
};

/** Timbers under a veranda's roof, m. */
export const VERANDA_TIMBER = { inWall: 0.05, plateOut: 0.2, plateHigh: 0.24, beamHigh: 0.14, beamThick: 0.07, boardThick: 0.07 } as const;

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
  { id: 'E1b', side: 'east', zMin: -19.4, zMax: -11.4, depthM: 8, veranda: 'panelled' },
  { id: 'E1c', side: 'east', zMin: 53, zMax: 58.6, depthM: 8, abutsPrevious: true, veranda: 'plain' },
  { id: 'E1a', side: 'east', zMin: 58.6, zMax: 64.2, depthM: 8, abutsPrevious: true, veranda: 'plain' },
  { id: 'E5', side: 'east', zMin: 64.2, zMax: 69.8, depthM: 8, abutsPrevious: true, veranda: 'panelled' },
  { id: 'E3', side: 'east', zMin: 69.8, zMax: 75.5, depthM: 8, abutsPrevious: true, veranda: 'curved' },
  { id: 'E2', side: 'east', zMin: 36.5, zMax: 43, depthM: 8, veranda: 'curved' },
  { id: 'empire-hotel', side: 'east', zMin: 43, zMax: 53, depthM: 0, abutsPrevious: true, veranda: 'panelled', verandaOnly: true },
  { id: 'E4', side: 'east', zMin: 98.5, zMax: 105, depthM: 8, veranda: 'plain' },
  { id: 'W4', side: 'west', zMin: 94.5, zMax: 99.6, depthM: 8, veranda: 'plain' },
  { id: 'W2', side: 'west', zMin: 99.6, zMax: 104.8, depthM: 8, abutsPrevious: true, veranda: 'panelled' },
];

/** Who keeps each slot (none for a veranda alone). Names and trades are H-062's wording; positions other than E1b are licence. */
export const SHOP_OCCUPANTS: Readonly<Record<string, ShopOccupant>> = {
  E1a: { name: 'N. M. Hood', trade: 'Tailor', room: 'draper', joinery: 'joinery.red', roof: 'iron.redOxide' },
  E1b: { name: "J. M'Diarmid", trade: 'Boot Manufacturer', room: 'boot shop', joinery: 'joinery.green', roof: 'iron.galvanised' },
  E2: { name: "Thorne's", trade: 'Confectioner', room: 'confectioner', joinery: 'joinery.red', roof: 'iron.galvanised' },
  E3: { name: 'F. G. Marshall', trade: 'Jeweller', room: 'jeweller', joinery: 'joinery.green', roof: 'iron.redOxide' },
  E4: { name: "Perks'", trade: 'Fishmonger', room: 'fishmonger', joinery: 'joinery.green', roof: 'iron.galvanised' },
  E1c: { name: 'W. A. Dimick', trade: 'Saddlery and Horse Covers', room: 'saddler', joinery: 'joinery.red', roof: 'iron.galvanised' },
  W2: { name: 'Opera Hairdressing Saloon', trade: 'Tonsorial Artist', room: 'hairdresser', joinery: 'joinery.green', roof: 'iron.redOxide' },
  E5: { name: "D. Simpson's", trade: 'Furniture, Toys, Prams', room: 'furniture shop', joinery: 'joinery.red', roof: 'iron.galvanised' },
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
  veranda: VerandaShape;
  /** Outer face of the board along the kerb. */
  verandaEdgeX: number;
  /** Post centres (world x, z). */
  posts: { x: number; z: number }[];
  /** The name board's width, and width / height for the sign atlas. */
  boardWidthM: number;
  fasciaAspect: number;
}

/** Wall to the fascia's outer face on one side of the street: the footpath width less the inset. */
export function verandaDepthM(side: StreetSide): number {
  return Math.abs(THAMES_CARRIAGEWAY_X[side] - THAMES_FRONT_X[side]) - VERANDA.edgeInsetFromKerbM;
}

/** Wall to the post centres on one side of the street. */
export function verandaPostOutM(side: StreetSide): number {
  return Math.abs(THAMES_CARRIAGEWAY_X[side] - THAMES_FRONT_X[side]) - VERANDA.postInsetFromKerbM;
}

/** Posts on the kerb, at most `maxPostSpacingM` apart, kept clear of declared street posts. */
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
    for (const step of [0, 0.3, -0.3, 0.6, -0.6]) {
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
    const veranda = VERANDA_KINDS[slot.veranda];
    const boardWidthM = (slot.zMax - slot.zMin) * veranda.board.share;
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
      veranda,
      verandaEdgeX: frontX + outward * verandaDepthM(slot.side),
      posts: placeVerandaPosts(slot),
      boardWidthM,
      fasciaAspect: boardWidthM / (veranda.board.topM - veranda.board.bottomM),
    };
  });
}

/** A timber across the street: from x0 to x1, from y0 to y1 over the footpath, `thick` along the street round z. */
export interface VerandaTimber { x0: number; x1: number; y0: number; y1: number; z: number; thick: number }

/**
 * What carries a veranda's roof: a plate along the wall, a beam from it to every post, and a corbel in the wall under each beam. A beam ends in the
 * plate at one end and in the board along the kerb, over its post, at the other. Plate and corbels are a builder's guess: no picture looks up under a roof.
 */
export function verandaFrame({ slot, frontX, outward, verandaEdgeX, veranda, posts }: ShopLayout): { plate: VerandaTimber; beams: VerandaTimber[]; corbels: VerandaTimber[]; board: VerandaTimber } {
  const [z, thick] = [(slot.zMin + slot.zMax) / 2, slot.zMax - slot.zMin];
  const out = (m: number) => frontX + outward * m;
  const foot = veranda.eaveBottomM;
  const { inWall, plateOut, plateHigh, beamHigh, beamThick, boardThick } = VERANDA_TIMBER;
  return {
    plate: { x0: out(-inWall), x1: out(plateOut), y0: foot, y1: foot + plateHigh, z, thick },
    beams: posts.map((p) => ({ x0: out(plateOut / 2), x1: verandaEdgeX - outward * boardThick / 2, y0: foot + 0.02, y1: foot + 0.02 + beamHigh, z: p.z, thick: beamThick })),
    corbels: posts.map((p) => ({ x0: out(-inWall), x1: out(plateOut * 0.8), y0: foot - 0.24, y1: foot, z: p.z, thick: beamThick * 1.5 })),
    board: { x0: verandaEdgeX - outward * boardThick, x1: verandaEdgeX - outward * 0.005, y0: foot, y1: veranda.eaveTopM, z, thick },
  };
}
