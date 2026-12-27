// The rooms behind the doors and windows of the town (U-041), one row each. A room is a box with a floor, side walls and a back wall,
// one long block in it (a counter, a desk) and one row of things that stand free, all from the pictures in render/roomPictures.ts,
// under a gas pendant. Which building has which room is in openings.ts. A new room is a new row. Plain data, no three.js.
//
// Sources: HISTORY.md H-103 (interiors), H-010 (no bars in 1914), H-009 and H-033 (gas, and electric light in the Opera House).
// What no source shows is marked 'assumed' in `basis`: the way the things stand in the room always is.
import type { PictureId } from './render/roomPictures';

export type RoomKind =
  | 'grocer' | 'draper' | 'boot shop' | 'bookshop' | 'jeweller' | 'fishmonger' | 'saddler' | 'confectioner' | 'hairdresser' | 'furniture shop' | 'cycle shop'
  | 'ironmonger' | 'grain store' | 'case store' | 'wool store' | 'stable' | 'forge' | 'print shop' | 'counting house' | 'bank' | 'post office' | 'office'
  | 'hotel hall' | 'dining room' | 'parlour' | 'bedroom' | 'library' | 'court' | 'foyer' | 'hall';

export interface Room {
  floor: PictureId;
  wall: PictureId;
  back: PictureId;
  depthM: number;
  /** A counter or desk along the room: its front `atM` behind the street wall, `deepM` across its top, `highM` up. */
  block?: { front: PictureId; atM: number; deepM: number; highM: number };
  /** How far the room is drawn beyond its outermost window, m, whatever the building's end wall says: a bare wall close behind the glass fills it with sunlight. */
  runsOnM?: number;
  /** A row of things that stand free, on the floor or `onM` up (on the block). */
  row?: { what: PictureId; atM: number; onM: number };
  /** What a shop sets out behind its window. */
  show?: PictureId;
  /** Gas pendants: height, and metres between them. Brightness against a parlour's. */
  lamp: { highM: number; everyM: number; bright: number; electric?: true };
  /** A fire that glows by day too, 0 to 1. */
  fire?: number;
  basis: string;
}

const COUNTER = { front: 'counterFront', atM: 2.6, deepM: 0.7, highM: 0.95 } as const;
const ON_COUNTER = { what: 'scales', atM: 2.75, onM: 0.95 } as const;
const SHOP = { floor: 'boardsFloor', wall: 'plasterWall', depthM: 5, block: COUNTER, row: ON_COUNTER, lamp: { highM: 2.75, everyM: 2.6, bright: 1.25 } } as const;
const STORE = { floor: 'boardsFloor', wall: 'pineWall', depthM: 9, lamp: { highM: 3, everyM: 5, bright: 0.75 } } as const;
const HOUSE = { floor: 'carpetFloor', wall: 'paperWall', depthM: 4.4, lamp: { highM: 2.6, everyM: 3.4, bright: 1 } } as const;
const FITTINGS = 'H-103: shelving, bins and wide counters of a country store fitted in Edwardian style; goods assumed';

export const ROOMS: Record<RoomKind, Room> = {
  grocer: { ...SHOP, back: 'groceryBack', show: 'showGrocery', basis: FITTINGS },
  draper: { ...SHOP, back: 'draperyBack', show: 'showCloth', basis: FITTINGS },
  'boot shop': { ...SHOP, back: 'bootsBack', show: 'showBoots', basis: FITTINGS },
  bookshop: { ...SHOP, back: 'booksBack', show: 'showBooks', basis: FITTINGS },
  jeweller: { ...SHOP, back: 'jewelBack', show: 'showJewels', block: { ...COUNTER, front: 'caseFront' }, row: undefined, basis: FITTINGS },
  fishmonger: { ...SHOP, floor: 'tilesFloor', back: 'fishBack', show: 'showFish', block: { ...COUNTER, front: 'slabFront' }, basis: 'assumed; the goods from H-062 (oysters, fish, mutton birds)' },
  saddler: { ...SHOP, back: 'harnessBack', show: 'showSaddles', basis: FITTINGS },
  confectioner: { ...SHOP, floor: 'tilesFloor', back: 'sweetsBack', show: 'showSweets', block: { ...COUNTER, front: 'caseFront' }, basis: FITTINGS },
  hairdresser: { ...SHOP, floor: 'tilesFloor', back: 'mirrorsBack', depthM: 4, block: undefined, row: { what: 'barberChairs', atM: 2.6, onM: 0 }, basis: 'assumed' },
  'furniture shop': { ...SHOP, back: 'furnitureBack', show: 'showFurniture', block: undefined, row: { what: 'chairRows', atM: 3, onM: 0 }, basis: 'assumed; the goods from H-062 (furniture, toys, prams)' },
  'cycle shop': { ...SHOP, back: 'toolsBack', show: 'bicycles', row: { what: 'bicycles', atM: 1.9, onM: 0 }, basis: 'assumed' },
  ironmonger: { ...SHOP, back: 'toolsBack', show: 'showTools', basis: FITTINGS },
  'grain store': { ...STORE, back: 'sacksBack', row: { what: 'sackHeap', atM: 4, onM: 0 }, basis: 'H-103: open floor on timber posts, bagged grain; stacking assumed' },
  'case store': { ...STORE, back: 'casesBack', row: { what: 'caseHeap', atM: 4, onM: 0 }, basis: 'H-103 for the open timber floor; wooden cases H-086; stacking assumed' },
  'wool store': { ...STORE, back: 'balesBack', row: { what: 'baleHeap', atM: 4, onM: 0 }, basis: 'H-103: lined with Baltic pine; stacking assumed' },
  stable: { ...STORE, floor: 'flagsFloor', wall: 'stoneWall', back: 'stallsBack', depthM: 7, row: { what: 'hayAndCart', atM: 3.4, onM: 0 }, basis: 'assumed' },
  forge: { ...STORE, floor: 'flagsFloor', wall: 'stoneWall', back: 'forgeBack', depthM: 6, row: { what: 'anvil', atM: 3.4, onM: 0 }, fire: 0.8, basis: 'assumed' },
  'print shop': { ...STORE, wall: 'plasterWall', back: 'pressBack', depthM: 6, row: { what: 'pressMachine', atM: 3.2, onM: 0 }, basis: 'assumed' },
  'counting house': { ...SHOP, wall: 'pineWall', back: 'officeBack', basis: 'H-103: counting house and pine lining of the Dalgety store; fittings assumed' },
  bank: { ...SHOP, floor: 'tilesFloor', back: 'bankBack', depthM: 6, block: { ...COUNTER, atM: 3, highM: 1.15 }, row: { what: 'grille', atM: 3.1, onM: 1.15 }, lamp: { highM: 3, everyM: 3.4, bright: 1.1 }, basis: 'assumed' },
  'post office': { ...SHOP, floor: 'tilesFloor', back: 'bankBack', depthM: 5.5, runsOnM: 4, block: { ...COUNTER, highM: 1.15 }, row: { what: 'grille', atM: 2.7, onM: 1.15 }, basis: 'assumed' },
  office: { ...SHOP, back: 'officeBack', depthM: 4.6, block: { ...COUNTER, highM: 0.8 }, row: undefined, basis: 'H-103: two offices with fireplaces at the street end of a store; fittings assumed' },
  'hotel hall': { ...HOUSE, back: 'hallBack', floor: 'tilesFloor', depthM: 5, row: { what: 'hallStand', atM: 2.6, onM: 0 }, basis: 'assumed; no bar (H-010)' },
  'dining room': { ...HOUSE, back: 'parlourBack', row: { what: 'tables', atM: 2, onM: 0 }, basis: 'assumed; no bar (H-010)' },
  parlour: { ...HOUSE, back: 'parlourBack', basis: 'assumed' },
  bedroom: { ...HOUSE, back: 'bedroomBack', depthM: 3.8, lamp: { highM: 2.5, everyM: 3.4, bright: 0.7 }, basis: 'assumed; upper floors of the Criterion held bedrooms (H-103)' },
  library: { ...SHOP, back: 'booksBack', depthM: 6, block: undefined, row: { what: 'readingDesk', atM: 2.8, onM: 0 }, basis: 'assumed' },
  court: { ...SHOP, back: 'courtBack', depthM: 7, block: { ...COUNTER, atM: 4.6, highM: 1.1 }, row: { what: 'chairRows', atM: 2.6, onM: 0 }, basis: 'assumed' },
  foyer: { ...HOUSE, back: 'curtainBack', floor: 'tilesFloor', depthM: 6, lamp: { highM: 3, everyM: 3, bright: 1.6, electric: true }, basis: 'electric light H-033; the rest assumed' },
  hall: { ...SHOP, back: 'curtainBack', depthM: 8, block: undefined, row: { what: 'chairRows', atM: 3, onM: 0 }, basis: 'assumed' },
};
export const ROOM_KINDS = Object.keys(ROOMS) as RoomKind[];
