// The doors and windows of the town and the rooms behind them (U-041), as plain data. No three.js here.
//
//   USES[building.use]      which openings and rooms a use of building gets, front, sides and back
//   KINDS[opening kind]     what a door, a shop window, a sash or a loading door measures and is made of
//   layoutOpenings(row)     places them: one bay, one group; nothing is placed by hand
//   render/openingsMesh.ts  draws what comes out, one way for every opening; ROOMS (roomKinds.ts) says what is behind it
//
// Composition rules, held by tests/openings.test.mjs:
//   1. Every wall with 4 m or more of air before it has windows. A wall that has none names its reason (WallReport).
//   2. Openings stand in the bays between the pilasters, in the same places on every floor, and line up at the head.
//   3. No opening meets a pilaster, a stringcourse, a wall bill or another opening: where a painted bill is, there is no window.
//   4. Every opening that can be seen into has a room, and every use says what its rooms rest on (`basis`).
//   5. Windows are upright, single or in pairs, set back in the wall; shops have wide windows at the street.
// Sources: HISTORY.md H-104 (windows and doors of the stores, sashes set back, shop fronts), H-070, H-031 (colours).
import { frontLayout, frontOpenings, storeyOf } from './frontLayout';
import { patternCells } from './frontPattern';
import { ROOMS, type RoomKind } from './roomKinds';
import { SHOP_BODY, type ShopLayout } from './shopfrontPlan';
import { FLOOR_H, TOWN_BUILDINGS, bayCount, bayWidth, cornerReturn, isWorkingGrade, verandahStoreys, type BuildingSpec } from './townBuildings';

export type BuildingUse =
  | 'grain store' | 'case store' | 'wool store' | 'bond store' | 'stable' | 'foundry' | 'newspaper' | 'ironmonger' | 'merchant' | 'bookseller'
  | 'hotel' | 'house' | 'bank' | 'post office' | 'office' | 'court' | 'library' | 'opera house' | 'hall';

export type OpeningKind = 'fixed lights' | 'closed doors' | 'doorway' | 'shop doorway' | 'shop window' | 'tall sash' | 'paired sash' | 'round sash' | 'plate sash' | 'paired round' | 'store window' | 'loading door' | 'plain sash' | 'barred' | 'hut window' | 'arched doorway' | 'arched window' | 'arched cart door' | 'arched loading door' | 'narrow doorway' | 'paired arch';
/** What is in the opening: numbers the shader knows (openingsMaterial.ts). */
/**
 * `plateSash`: two sashes of one large pane each; the shader draws them as a sash without the bar down its middle. `lights`: a frame alone, for a
 * front that brings its own bars (part `timber`). `shutDoor`: a pair of panelled doors, closed.
 */
export const JOINERY = { none: 0, shutDoor: 0.25, sash: 1, plateSash: 1.25, lights: 1.4, shop: 2, store: 3, boards: 4, bars: 5, shopDoor: 6 } as const;

interface KindSpec {
  w: number;
  /** Sill and head above the floor. */
  y0: number;
  y1: number;
  /** In one bay, and the pier between two. */
  count: 1 | 2;
  gapM: number;
  round?: true;
  /** How far the joinery is set back. */
  revealM: number;
  joinery: keyof typeof JOINERY;
  /** The surround: dressed stone, a plain narrow one, or a shop's painted timber over a stallboard. */
  trim: keyof typeof TRIMS;
}
/** Surrounds: width beside the opening, how far they stand out from the wall, and whether a stone sill lies under a window. */
export const TRIMS = {
  stone: { jambM: 0.16, proudM: 0.075, sill: true, timber: false },
  plain: { jambM: 0.1, proudM: 0.065, sill: true, timber: false },
  /** Cut straight through a banded front (render/rowStores.ts), which stands proud of the pane: no surround. */
  cut: { jambM: 0.04, proudM: 0.06, sill: true, timber: false },
  timber: { jambM: 0.09, proudM: 0.09, sill: false, timber: true },
  /** Nothing: the front is measured and brings its own stones (`bare`). */
  none: { jambM: 0, proudM: 0, sill: false, timber: false },
} as const;
export const trimOf = (o: Pick<Opening, 'kind' | 'bare'>): (typeof TRIMS)[keyof typeof TRIMS] => TRIMS[o.bare ? 'none' : KINDS[o.kind].trim];
export const KINDS: Record<OpeningKind, KindSpec> = {
  doorway: { w: 2.48, y0: 0.05, y1: 3.28, count: 1, gapM: 0, revealM: 0.26, joinery: 'none', trim: 'stone' },
  'shop doorway': { w: 1.2, y0: 0.07, y1: 2.82, count: 1, gapM: 0, revealM: 0.5, joinery: 'shopDoor', trim: 'timber' },
  'shop window': { w: 2.7, y0: 0.62, y1: 3.24, count: 1, gapM: 0, revealM: 0.12, joinery: 'shop', trim: 'timber' },
  'tall sash': { w: 1.36, y0: 0.72, y1: 3.24, count: 1, gapM: 0, revealM: 0.09, joinery: 'sash', trim: 'stone' },
  'paired sash': { w: 1.1, y0: 0.72, y1: 3.24, count: 2, gapM: 0.24, revealM: 0.09, joinery: 'sash', trim: 'stone' },
  'round sash': { w: 1.5, y0: 0.72, y1: 3.34, count: 1, gapM: 0, round: true, revealM: 0.1, joinery: 'sash', trim: 'stone' },
  /** Read off the Harbour Board Office: two nearly square sashes, as H-104 has them for the town. */
  'plate sash': { w: 1.5, y0: 0.72, y1: 3.34, count: 1, gapM: 0, round: true, revealM: 0.1, joinery: 'plateSash', trim: 'stone' },
  /** Read off the Opera House. */
  'fixed lights': { w: 1.2, y0: 0.72, y1: 3.24, count: 1, gapM: 0, revealM: 0.1, joinery: 'lights', trim: 'stone' },
  /** Read off the Courthouse: the outer two of its three street doors. */
  'closed doors': { w: 1.5, y0: 0.05, y1: 3.3, count: 1, gapM: 0, round: true, revealM: 0.2, joinery: 'shutDoor', trim: 'stone' },
  'paired round': { w: 1.06, y0: 0.72, y1: 3.34, count: 2, gapM: 0.26, round: true, revealM: 0.09, joinery: 'sash', trim: 'stone' },
  'store window': { w: 2.1, y0: 0.8, y1: 3.34, count: 1, gapM: 0, round: true, revealM: 0.12, joinery: 'store', trim: 'stone' },
  'loading door': { w: 1.7, y0: 0.18, y1: 3.0, count: 1, gapM: 0, revealM: 0.18, joinery: 'boards', trim: 'stone' },
  'plain sash': { w: 1.24, y0: 0.95, y1: 3.1, count: 1, gapM: 0, revealM: 0.1, joinery: 'sash', trim: 'plain' },
  // The banded fronts of Harbour Street: tall narrow openings close together, all with round heads (H-128).
  'arched doorway': { w: 1.5, y0: 0.05, y1: 3.5, count: 1, gapM: 0, round: true, revealM: 0.26, joinery: 'none', trim: 'stone' },
  'arched cart door': { w: 2.8, y0: 0.05, y1: 3.66, count: 1, gapM: 0, round: true, revealM: 0.3, joinery: 'none', trim: 'stone' },
  'arched loading door': { w: 1.7, y0: 0.18, y1: 3.3, count: 1, gapM: 0, round: true, revealM: 0.18, joinery: 'boards', trim: 'stone' },
  'narrow doorway': { w: 1.36, y0: 0.05, y1: 3.24, count: 1, gapM: 0, revealM: 0.2, joinery: 'none', trim: 'stone' },
  // Two windows under one blind arch with a carved rose (the arch is drawn by render/rowStores.ts).
  'paired arch': { w: 0.98, y0: 0.72, y1: 2.86, count: 2, gapM: 0.24, round: true, revealM: 0.1, joinery: 'sash', trim: 'plain' },
  'arched window': { w: 1.16, y0: 1.0, y1: 3.5, count: 1, gapM: 0, round: true, revealM: 0.16, joinery: 'sash', trim: 'cut' },
  'hut window': { w: 2.05, y0: 1.05, y1: 2.03, count: 1, gapM: 0, revealM: 0.1, joinery: 'store', trim: 'timber' },
  barred: { w: 1.24, y0: 1.25, y1: 3.1, count: 1, gapM: 0, revealM: 0.1, joinery: 'bars', trim: 'plain' },
};

/** Street doors, open in business hours. */
const DOORWAYS: ReadonlySet<OpeningKind> = new Set(['doorway', 'arched doorway', 'arched cart door', 'narrow doorway']);
export const isDoorway = (kind: OpeningKind): boolean => DOORWAYS.has(kind);

interface Wall {
  ground: OpeningKind;
  upper: OpeningKind;
  groundRoom: RoomKind;
  upperRoom: RoomKind;
}
interface Use {
  door: RoomKind;
  /** Doors that stand open in business hours show the room. */
  open: boolean;
  /** Boards for goods, framed panels under a fanlight for people. Both open inward, clear of the footpath. */
  leaf: 'boards' | 'panels';
  front: Wall;
  side: Wall;
  back: Wall;
  /** Doors one above the other on the upper floors, over the street door, for goods on the hoist. */
  loading?: true;
  /** What the board that hangs over the footpath says; none where the trade is not one that hung one out. */
  board?: readonly [string, string];
  basis: string;
}
const wall = (ground: OpeningKind, groundRoom: RoomKind, upper: OpeningKind, upperRoom: RoomKind): Wall => ({ ground, upper, groundRoom, upperRoom });
const store = (room: RoomKind, street: OpeningKind = 'store window', low: OpeningKind = 'plain sash'): Use => ({
  door: room, open: true, leaf: 'boards', loading: true,
  front: wall(street, room, 'paired round', room),
  side: wall(low, room, 'plain sash', room),
  back: wall(low, room, 'plain sash', room),
  basis: 'H-070 (even bays of paired round-headed windows, plain rear walls), H-104 (loading doors on the upper floors); plain windows in the rear walls assumed',
});
const shop = (room: RoomKind, over: RoomKind = 'parlour'): Use => ({
  door: room, open: true, leaf: 'panels',
  front: wall('shop window', room, 'tall sash', over),
  side: wall('plain sash', room, 'tall sash', over),
  back: wall('plain sash', room, 'plain sash', over),
  basis: 'H-104 (display windows each side of the door, upright sashes above); rooms over the shop assumed',
});
const civic = (door: RoomKind, room: RoomKind, over: RoomKind, street: OpeningKind = 'round sash'): Use => ({
  door, open: true, leaf: 'panels',
  front: wall(street, room, 'tall sash', over),
  side: wall(street === 'paired sash' ? 'tall sash' : 'round sash', room, 'tall sash', over),
  back: wall('tall sash', room, 'tall sash', over),
  basis: 'upright sashes set back in the wall H-104; their number and place assumed',
});

export const USES: Record<BuildingUse, Use> = {
  'grain store': store('grain store'),
  'case store': store('case store'),
  'wool store': store('wool store'),
  'bond store': store('case store', 'barred', 'barred'),
  stable: { ...store('stable'), board: ['Horses & Traps', 'For Hire'] },
  foundry: { ...store('forge'), loading: undefined, board: ['Blacksmith', 'Shoeing & Wheels'] },
  newspaper: { ...shop('print shop', 'office'), board: ['Job Printing', 'Cards & Bills'] },
  ironmonger: { ...shop('ironmonger', 'case store'), leaf: 'boards', loading: true, board: ['Ironmonger', 'Tools & Nails'] },
  merchant: { ...shop('grocer', 'case store'), board: ['Grocer', 'Teas & Provisions'] },
  bookseller: { ...shop('bookshop'), board: ['Books', 'Stationery'] },
  hotel: { ...civic('hotel hall', 'dining room', 'bedroom', 'paired sash'), board: ['Tea Rooms', 'Luncheon 6d'] },
  house: { ...civic('hotel hall', 'parlour', 'bedroom', 'paired sash'), open: false },
  bank: civic('bank', 'bank', 'parlour'),
  'post office': civic('post office', 'post office', 'office'),
  office: civic('office', 'office', 'office', 'paired sash'),
  court: civic('court', 'court', 'office'),
  library: civic('library', 'library', 'library'),
  'opera house': civic('foyer', 'foyer', 'foyer', 'paired round'),
  hall: civic('hall', 'hall', 'hall'),
};

/** The plane of a wall: the point at the foot of its middle, and which way it looks. `u` runs to the right as seen from outside. */
export interface WallFrame {
  x: number;
  y: number;
  z: number;
  /** The way it looks: (nx, nz) is a unit vector, along an axis but for a corner that is cut off. */
  nx: number;
  nz: number;
}
/** The last three only where a building is no rectangle (planShape.ts). */
export type WallName = 'front' | 'back' | 'left' | 'right' | 'corner' | 'left rear' | 'step';
export interface Opening {
  frame: WallFrame;
  wall: WallName;
  storey: number;
  bay: number;
  kind: OpeningKind;
  /** Set back in a measured front, without a surround or sill of its own. */
  bare?: true;
  /** Dark red joinery, whatever the rest of the building has. */
  red?: true;
  /** Middle, along the wall; sill and head above the wall's foot; width. */
  u: number;
  y0: number;
  y1: number;
  w: number;
  /** Height of the arch at its head, m; none for a level head. Half the width is a half round, less a flat arch. */
  rise: number;
  room: RoomKind;
  /** The room's box: from u0 to u1 along the wall, floor and ceiling. Openings of one floor share a hall or have a room each. */
  box: { u0: number; u1: number; y0: number; y1: number };
  /** Where the pictures of the room start: a shared room's wall runs on from bay to bay. */
  origin: number;
  /** How far the lower sash is raised; 1 for an open loading door; at a street door its leaves, 1 of boards, 2 of panels under a fanlight. */
  open: number;
  curtain: 'none' | 'lace' | 'blind';
  /** How far the blind is down, 0 to 1. */
  drop: number;
  /** 0 to 1: a lamp burns behind it after dark when this is under LIT_SHARE. */
  lamp: number;
  /** Under a verandah: no sun falls in. */
  shaded: boolean;
}
/** Share of the rooms with a lamp of their own that are lit after dark. */
export const LIT_SHARE = 0.72;
/** Rooms that belong to one bay; all others run the length of the wall. */
const ONE_BAY: ReadonlySet<RoomKind> = new Set(['hotel hall', 'dining room', 'parlour', 'bedroom']);
/** A wall nearer than this to the next building cannot be seen into. */
export const NEIGHBOUR_M = 4;
/** Windows on side and back walls stand about this far apart, middle to middle. */
const SIDE_BAY_M = 3.3;

/** Even numbers from 0 to 1 that belong to a place, the same in every game. */
function dice(...at: number[]): () => number {
  let h = 2166136261;
  for (const v of at) h = Math.imul(h ^ (v + 101), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

type Walls = Record<'front' | 'back' | 'left' | 'right', { frame: WallFrame; lengthM: number }> & Partial<Record<WallName, { frame: WallFrame; lengthM: number }>>;
export function wallsOf(b: BuildingSpec): Walls {
  const plan = b.row && frontLayout(b).plan;
  if (plan) return Object.fromEntries(plan.map((p) => [p.name, { frame: { x: p.name === 'front' ? 0 : (p.from[0] + p.to[0]) / 2, y: 0, z: (p.from[1] + p.to[1]) / 2, nx: p.n[0], nz: p.n[1] }, lengthM: p.name === 'front' ? b.w : p.length }])) as unknown as Walls;
  // A portico stands before the wall, within the building's depth.
  const fore = b.row ? frontLayout(b).fore : 0;
  const [hw, hd] = [b.w / 2, b.d / 2];
  return {
    front: { frame: { x: 0, y: 0, z: hd - fore, nx: 0, nz: 1 }, lengthM: b.w },
    back: { frame: { x: 0, y: 0, z: -hd, nx: 0, nz: -1 }, lengthM: b.w },
    left: { frame: { x: -hw, y: 0, z: -fore / 2, nx: -1, nz: 0 }, lengthM: b.d - fore },
    right: { frame: { x: hw, y: 0, z: -fore / 2, nx: 1, nz: 0 }, lengthM: b.d - fore },
  };
}

const TURN = { south: [1, 0], north: [-1, 0], east: [0, 1], west: [0, -1] } as const;
/** Air in front of a wall, up to the next building. */
export function airBefore(b: BuildingSpec, name: WallName, all: readonly BuildingSpec[] = TOWN_BUILDINGS): number {
  const box = (s: BuildingSpec) => {
    const [hx, hz] = s.facing === 'north' || s.facing === 'south' ? [s.w / 2, s.d / 2] : [s.d / 2, s.w / 2];
    return { x0: s.x - hx, x1: s.x + hx, z0: s.z - hz, z1: s.z + hz };
  };
  const { frame } = wallsOf(b)[name]!;
  const [c, sn] = TURN[b.facing];
  const [nx, nz] = [frame.nx * c + frame.nz * sn, -frame.nx * sn + frame.nz * c];
  const me = box(b);
  let air = Infinity;
  for (const other of all) {
    if (other === b) continue;
    const o = box(other);
    const [gap, side] = nx !== 0
      ? [nx > 0 ? o.x0 - me.x1 : me.x0 - o.x1, Math.min(me.z1, o.z1) - Math.max(me.z0, o.z0)]
      : [nz > 0 ? o.z0 - me.z1 : me.z0 - o.z1, Math.min(me.x1, o.x1) - Math.max(me.x0, o.x0)];
    if (side > 1 && gap > -1) air = Math.min(air, gap);
  }
  return air;
}

/** Painted murals and pasted bills on the side walls, in the wall's own measures. */
export interface WallBill {
  wall: 'left' | 'right';
  kind: 'mural' | 'bill';
  u: number;
  y: number;
  w: number;
  h: number;
}
const MURAL_M = { w: 6.8, h: 4.1 };
const BILL_M = { w: 3.4, h: 2.15 };
export function wallBills(b: BuildingSpec, index: number): WallBill[] {
  const out: WallBill[] = [];
  if (b.row) return (b.row.bills ?? []).map((q) => (q.kind === 'mural' ? { ...q, y: FLOOR_H + 1.85, ...MURAL_M } : { ...q, y: 2.2, ...BILL_M }));
  if (cornerReturn(b)) return out;
  if (b.floors >= 2) out.push({ wall: index % 2 === 0 ? 'right' : 'left', kind: 'mural', u: 0, y: FLOOR_H + 1.85, ...MURAL_M });
  if (isWorkingGrade(b, index)) {
    for (const [i, side] of (['left', 'right'] as const).entries()) {
      // z along the building; u runs with z on the left wall and against it on the right.
      const z = (i === 0 ? 1 : -1) * Math.min(b.d * 0.24, 3.2);
      out.push({ wall: side, kind: 'bill', u: side === 'left' ? z : -z, y: 2.05 + ((index + i) % 2) * 0.35, ...BILL_M });
    }
  }
  return out;
}

export interface WallReport {
  wall: WallName;
  storey: number;
  openings: number;
  /** Why there is none. */
  reason?: string;
}

/** All openings of a building, and an account of every wall and floor. */
export function planOpenings(b: BuildingSpec, index: number, all: readonly BuildingSpec[] = TOWN_BUILDINGS): { openings: Opening[]; report: WallReport[] } {
  const use = USES[b.use];
  const openings: Opening[] = [];
  const report: WallReport[] = [];
  const walls = wallsOf(b);
  const bills = wallBills(b, index);
  const shadedStoreys = verandahStoreys(b);
  const plan = b.row && frontLayout(b).plan;
  const names: readonly WallName[] = ['front', 'left', 'right', 'back', ...(plan?.map((p) => p.name as WallName).filter((n) => !['front', 'left', 'right', 'back'].includes(n)) ?? [])];
  for (const [w, name] of names.entries()) {
    const { lengthM, frame: wallFrame } = walls[name]!;
    // In a measured front they may lie deep in the wall, and so in a side wall that is as rich.
    const laid = b.row ? frontOpenings(b, name) : undefined;
    const deep = b.row && (name === 'front' || (laid && name !== 'back')) ? frontLayout(b).reveal : 0;
    const inWall = (fore = -deep): WallFrame => (fore ? { ...wallFrame, x: wallFrame.x + wallFrame.nx * fore, z: wallFrame.z + wallFrame.nz * fore } : wallFrame);
    // A corner building carries its street front round to the sides.
    const rule = name === 'front' || (name !== 'back' && cornerReturn(b)) ? use.front : name === 'back' ? use.back : use.side;
    const air = airBefore(b, name, all);
    const bays = name === 'front' ? bayCount(b) : Math.max(2, Math.round((lengthM * 0.88) / SIDE_BAY_M));
    const bayM = name === 'front' ? bayWidth(b) : (lengthM * 0.88) / bays;
    for (let storey = 0; storey < b.floors; storey++) {
      const before = openings.length;
      const { foot, high } = b.row ? storeyOf(b, storey) : { foot: storey * FLOOR_H, high: FLOOR_H };
      // Under a low ceiling doors and windows are lower too.
      const low = Math.min(1, high / FLOOR_H);
      const kindHere = storey === 0 ? rule.ground : rule.upper;
      const room = storey === 0 ? rule.groundRoom : rule.upperRoom;
      if (plan && !laid) {
        report.push({ wall: name, storey, openings: 0, reason: 'no picture shows this wall' });
        continue;
      }
      if (name !== 'front' && !laid && air < NEIGHBOUR_M) {
        report.push({ wall: name, storey, openings: 0, reason: `the next building is ${air.toFixed(1)} m away` });
        continue;
      }
      // A wall whose openings are on the plan of 1911 has those and no others.
      const mapped = b.row?.side?.wall === name ? b.row.side : undefined;
      const drawn = mapped && [...mapped.doors.map((m) => ({ m, door: true })), ...mapped.windows.map((m) => ({ m, door: false }))];
      if (drawn && (storey > 0 || drawn.length === 0)) {
        report.push({ wall: name, storey, openings: 0, reason: storey > 0 ? 'the plan of 1911 draws the ground floor alone' : 'blind on the plan of 1911' });
        continue;
      }
      // The front of a joined store comes from its layout (frontLayout.ts), and so does a back wall that is known.
      const pattern = name === 'back' && b.row?.through ? b.row.back : undefined;
      const places: { mid: number; span: number; kind: OpeningKind; bay: number; box?: readonly [number, number, number, number]; rise?: number; fore?: number; red?: true }[] = laid
        ? laid.flatMap(({ part, box, unit }, bay) => (part.storey === storey ? [{ bay, mid: (box[0] + box[2]) / 2, span: box[2] - box[0] + 0.5, kind: part.kind, box, rise: (part.rise ?? 0) * unit, fore: part.fore, red: part.red }] : []))
        : pattern
          ? patternCells(pattern, lengthM, storey).map((c, bay) => ({ ...c, bay }))
          : drawn
            ? drawn.map((q, bay) => ({ bay, mid: (name === 'left' ? 1 : -1) * (lengthM / 2 - q.m), span: bayM - 0.78, kind: q.door ? 'doorway' : 'plain sash' }))
            : Array.from({ length: bays }, (_, bay) => {
              // A store that runs through to the next street has its cart door there too.
              const middleBay = (name === 'front' || (name === 'back' && b.row?.through === true)) && bay === Math.floor(bays / 2);
              const kind = middleBay && storey === 0 ? 'doorway' : middleBay && use.loading ? 'loading door' : kindHere;
              // Clear of the pilasters and their capitals (0.76 m wide).
              return { bay, mid: -(bays * bayM) / 2 + (bay + 0.5) * bayM, span: bayM - 0.78, kind };
            });
      for (const { mid, span, kind: kindName, bay, box, rise, fore, red } of places) {
        const isDoor = isDoorway(kindName);
        if (isDoor && !use.open) continue;
        const k = KINDS[kindName];
        const w1 = Math.min(k.w, (span - 2 * TRIMS[k.trim].jambM - k.gapM * (k.count - 1)) / k.count);
        const width = box ? box[2] - box[0] : isDoor && !pattern ? k.w : w1;
        const count = box ? 1 : k.count;
        const behind = isDoor ? use.door : room;
        const own = ONE_BAY.has(behind);
        const { runsOnM = 0.1 } = ROOMS[behind];
        for (let i = 0; i < count; i++) {
          const u = mid + (i - (count - 1) / 2) * (width + k.gapM);
          const [y0, y1] = box ? [Math.max(box[1], 0.05), box[3]] : [foot + k.y0 * low, foot + k.y1 * low];
          if (bills.some((q) => q.wall === name && Math.abs(q.u - u) < (q.w + width) / 2 + 0.25 && q.y + q.h / 2 > y0 - 0.3 && q.y - q.h / 2 < y1 + 0.3)) continue;
          const r = dice(index, w, storey, bay);
          const [a, c, d, e] = [r(), r(), r(), r()];
          const sash = k.joinery === 'sash' || k.joinery === 'plateSash';
          openings.push({
            frame: inWall(fore), wall: name, storey, bay, kind: kindName, ...(deep > 0 && { bare: true as const }), ...(red && { red }), u, y0, y1, w: width, rise: box ? rise! : k.round ? width / 2 : 0, room: behind,
            box: { u0: own ? mid - (span + 0.78) / 2 + 0.06 : Math.min(-lengthM / 2 + 0.35, u - width / 2 - runsOnM), u1: own ? mid + (span + 0.78) / 2 - 0.06 : Math.max(lengthM / 2 - 0.35, u + width / 2 + runsOnM), /* A real wall may have its sills lower than the floor of the next front. */ y0: Math.min(foot + 0.04, y0), y1: Math.max(foot + high - 0.3, y1 + 0.1) },
            origin: own ? mid - 1.7 : mid - 1,
            open: isDoor ? (use.leaf === 'boards' ? 1 : 2) : k.joinery === 'boards' ? (a < 0.5 ? 1 : 0) : sash && a < 0.34 ? 0.18 + 0.3 * c : 0,
            curtain: own && sash ? (d < 0.6 ? 'lace' : 'blind') : 'none',
            drop: 0.12 + 0.4 * c,
            lamp: own && storey > 0 ? e : 0,
            shaded: name === 'front' && storey < shadedStoreys,
          });
        }
      }
      const n = openings.length - before;
      report.push({ wall: name, storey, openings: n, reason: n ? undefined : name === 'back' && b.row ? 'nothing seen above the ground floor today' : 'signs and bills' });
    }
  }
  return { openings, report };
}
export const layoutOpenings = (b: BuildingSpec, index: number, all?: readonly BuildingSpec[]): Opening[] => planOpenings(b, index, all).openings;

/** The door and the two windows of a single-storey shop on Thames Street (shopfrontPlan.ts), `groundY` at its step. */
export function layoutShop(l: ShopLayout, groundY: number, index: number): Opening[] {
  const { slot, occupant, frontX, outward } = l;
  const half = (slot.zMax - slot.zMin) / 2;
  const frame: WallFrame = { x: frontX, y: groundY, z: (slot.zMin + slot.zMax) / 2, nx: outward, nz: 0 };
  const jamb = TRIMS.timber.jambM;
  const [inner, outer] = [SHOP_BODY.doorW / 2 + 0.14 + jamb, half - 0.02 - SHOP_BODY.pilasterW - 0.08 - jamb];
  const at = (kind: OpeningKind, bay: number, u0: number, u1: number, y0: number): Opening => ({
    frame, wall: 'front', storey: 0, bay, kind, u: (u0 + u1) / 2, y0, y1: SHOP_BODY.windowTopM, w: u1 - u0, rise: 0, room: occupant.room,
    box: { u0: -half + 0.25, u1: half - 0.25, y0: 0.05, y1: 3.5 }, origin: -1 - (index % 3), open: 0, curtain: 'none', drop: 0, lamp: 0, shaded: true,
  });
  const door = at('shop doorway', 1, -SHOP_BODY.doorW / 2, SHOP_BODY.doorW / 2, 0.07);
  if (outer - inner < 0.6) return [door];
  return [at('shop window', 0, -outer, -inner, SHOP_BODY.stallboardM), door, at('shop window', 2, inner, outer, SHOP_BODY.stallboardM)];
}

/** The signal hut on Cape Wanbrow: a lookout to the harbour and a side window to the climb. Its inside is assumed. */
export function layoutHut(w: number, d: number): Opening[] {
  const at = (wall: 'front' | 'left', frame: WallFrame, wide: number, length: number): Opening => ({
    frame, wall, storey: 0, bay: 0, kind: 'hut window', u: 0, y0: KINDS['hut window'].y0, y1: KINDS['hut window'].y1, w: wide, rise: 0, room: 'office',
    box: { u0: -length / 2 + 0.1, u1: length / 2 - 0.1, y0: 0.05, y1: 2.7 }, origin: -2, open: 0, curtain: 'none', drop: 0, lamp: 0, shaded: false,
  });
  return [at('front', { x: 0, y: 0, z: d / 2, nx: 0, nz: 1 }, 2.05, w), at('left', { x: -w / 2, y: 0, z: 0, nx: -1, nz: 0 }, 1.06, d)];
}
