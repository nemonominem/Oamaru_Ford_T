// Harbour Street and the east side of Tyne Street as they stood in March 1911 (H-127, C-196): plain data, no three.js.
// Measured off the fire insurers' street plan No 3 (REF-032, docs/history/buildings/). One row per building; a yard is a gap.
// Along the street: metres north of the south wall of the Loan and Mercantile's first store, which stands nearest Wansbeck Street.
// Across: metres east of the Tyne Street front. The plan's own slant along the railway is kept in `back`.
// The plan's scale, 4.03 picture points to a metre, comes from three stores whose size is on record (tests/harbourStreet.test.mjs).

/** How we know a storey count: written in a record, or read as the number in the circle on the plan. */
export type StoreyBasis = 'written' | 'plan' | 'guess';

export interface RowBuilding {
  id: string;
  /** What stands over the door; signs, plaques and lines take the name from here (Gilles, 26 Dec 2026). */
  occupant: string;
  /** Left out, the name is the plan's, March 1911. A newspaper or directory of 1914 that shows another occupant wins: name it here. */
  occupantSource?: string;
  trade: string;
  /** From and to along the street, m. */
  from: number;
  to: number;
  /** Front and back lines, m east of Tyne Street: the back at its south and at its north corner. */
  front: number;
  back: readonly [south: number, north: number];
  storeys: number;
  storeyBasis: StoreyBasis;
  /** Skylights drawn on the plan. */
  skylights?: boolean;
  /** A name the plan's copy leaves hard to read. */
  readingUnsure?: boolean;
  /** A lower building behind it with its own front to Harbour Street begins here, m east of Tyne Street. */
  rearFrom?: number;
  rearStoreys?: number;
}

export const PLAN_POINTS_PER_M = 4.03;
/** Where the plan's picture has the zero of both measures, points. */
const PLAN_ORIGIN = { x: 205, y: 237 };
const along = (px: number): number => (px - PLAN_ORIGIN.x) / PLAN_POINTS_PER_M;
const across = (py: number): number => (py - PLAN_ORIGIN.y) / PLAN_POINTS_PER_M;

type PlanRow = [id: string, occupant: string, trade: string, x0: number, x1: number, y0: number, ySouth: number, yNorth: number, storeys: number, basis: StoreyBasis, notes?: Pick<RowBuilding, 'skylights' | 'readingUnsure' | 'rearFrom' | 'rearStoreys'>];
const build = (rows: readonly PlanRow[]): RowBuilding[] =>
  rows.map(([id, occupant, trade, x0, x1, y0, ys, yn, storeys, storeyBasis, notes]) => ({
    id, occupant, trade, from: along(x0), to: along(x1), front: across(y0), back: [across(ys), across(yn)] as const, storeys, storeyBasis, ...notes,
  }));

/** Harbour Street, the side towards the sea, from south to north. The lane lies between Meek's and the band room. */
export const HARBOUR_SEA_ROW: readonly RowBuilding[] = build([
  ['loan-mercantile-1', 'N.Z. Loan & Mercantile Agency', 'Store', 205, 271, 404, 495, 513, 3, 'written', { skylights: true }],
  ['loan-mercantile-2', 'N.Z. Loan & Mercantile Agency', 'Grain store', 271, 397, 404, 513, 548, 3, 'written', { skylights: true }],
  ['farmers-coop', "North Otago Farmers' Co-op. Association", 'Grain & wool store', 397, 481, 404, 548, 580, 1, 'plan'],
  ['meek-1', 'J. & T. Meek', 'Grain store', 481, 556, 404, 580, 601, 1, 'plan'],
  ['national-mortgage-store', 'National Mortgage & Agency Co.', 'Garrison Band room above', 572, 646, 404, 583, 583, 2, 'plan', { skylights: true }],
  ['darling-1', 'Darling & McDowell', 'Grain store', 646, 730, 404, 583, 550, 1, 'plan', { skylights: true }],
  ['darling-3', 'Darling & McDowell', 'Store', 730, 775, 404, 550, 527, 1, 'plan'],
  ['lane-emulsion', 'L. Lane', 'Emulsion factory', 775, 814, 404, 527, 510, 1, 'plan'],
  ['harbour-board', 'Oamaru Harbour Board', 'Office', 814, 843, 404, 440, 440, 2, 'written'],
]);

/** Tyne Street, east side, from south to north; most stores run through to Harbour Street. */
export const TYNE_EAST_ROW: readonly RowBuilding[] = build([
  ['loan-mercantile-shed', 'N.Z. Loan & Mercantile Agency', 'Implement shed', 280, 312, 237, 363, 363, 1, 'plan'],
  ['craig', 'J. Craig & Co.', 'Cement & timber store', 312, 370, 237, 363, 363, 1, 'plan', { skylights: true }],
  ['townsend', 'F. H. Townsend', 'Coal & produce', 370, 424, 237, 363, 363, 2, 'plan', { rearFrom: across(274), rearStoreys: 1 }],
  ['mortimer', 'D. S. Mortimer', 'Store', 424, 451, 237, 363, 363, 1, 'plan', { readingUnsure: true }],
  ['offices', 'Offices', 'Solicitor', 451, 477, 237, 363, 363, 1, 'plan', { readingUnsure: true }],
  ['familton', "Familton's Auction Rooms", 'Auctioneer', 477, 534, 237, 363, 363, 1, 'written'],
  ['exchange', 'Exchange Buildings', 'Offices & grain store', 563, 618, 237, 363, 363, 2, 'plan', { rearFrom: across(270), rearStoreys: 1 }],
  ['dalgety', 'Dalgety & Co.', 'Grain store', 618, 674, 237, 363, 363, 1, 'plan', { skylights: true, rearFrom: across(278), rearStoreys: 1 }],
  ['oamaru-mail', 'Oamaru Mail', 'Daily newspaper', 674, 730, 237, 363, 363, 2, 'written', { skylights: true }],
  ['union-company', 'Union Company', 'Offices', 730, 760, 237, 279, 279, 2, 'written', { readingUnsure: true }],
  ['criterion-store', 'B. Cristelag', 'Grain store behind the hotel', 760, 811, 279, 363, 363, 1, 'plan', { skylights: true, readingUnsure: true }],
]);

/**
 * Doors (a gap in the wall) and windows (a tick) that the plan draws in the side walls the game leaves open to the wharf road: distance
 * from the street front, m. A wall listed with none is blind on the plan. Only the ground floor is drawn there.
 */
const inSide = (front: number, doors: readonly number[], windows: readonly number[]) => ({
  doors: doors.map((y) => (y - front) / PLAN_POINTS_PER_M), windows: windows.map((y) => (y - front) / PLAN_POINTS_PER_M),
});
export type SideWall = { wall: 'left' | 'right'; doors: readonly number[]; windows: readonly number[] };
export const SIDE_WALLS: Readonly<Record<string, SideWall>> = {
  'meek-1': { wall: 'left', ...inSide(404, [490], [511, 533, 543, 554]) },
  'national-mortgage-store': { wall: 'right', ...inSide(404, [442, 508, 561], [492]) },
  familton: { wall: 'left', ...inSide(237, [], [268, 280]) },
  exchange: { wall: 'right', ...inSide(237, [], []) },
};

/** The Criterion Private Hotel closes Tyne Street's row on the slant of the railway line: corners along and across, m. */
export const CRITERION_CORNERS: readonly (readonly [along: number, across: number])[] = (
  [[760, 237], [890, 237], [895, 250], [849, 316], [811, 305], [811, 279], [760, 279]] as const
).map(([x, y]) => [along(x), across(y)] as const);

/** The lane between the two halves of the sea side, m along the street. */
export const LANE = { from: along(556), to: along(572) } as const;
/** Harbour Street itself, between the backs of Tyne Street's row and the fronts of the sea side, m. */
export const CARRIAGEWAY = { from: across(363), to: across(404) } as const;
/** From the first store to the Harbour Board's office, m. */
export const HARBOUR_STREET_LENGTH = along(843);

/**
 * Names of the streets for signs, plaques and spoken lines. What the game called Harbour Street until December 2026 runs from Thames
 * Street to the wharf, across the true one: no name for it is known from 1914, so people call it what it is.
 */
export const STREET_NAMES = { harbour: 'Harbour Street', wharfRoad: 'the wharf road', wharfRoadTitle: 'Wharf Road' } as const;

/** The name over a store's door, for lines that speak of it. */
export function occupantOf(id: string): string {
  const row = [...HARBOUR_SEA_ROW, ...TYNE_EAST_ROW].find((b) => b.id === id);
  if (!row) throw new Error(`no store ${id}`);
  return row.occupant;
}

// ---- Where the plan lies in the game -------------------------------------------------------------------------------
// World axes: north is -z, the sea +x. South of the wharf road the rows stand at their true length, z 98 to 11. North of it the
// block is short of the 67 m on the plan as far as the yard siding, so every front there is narrowed alike (`NORTH_SCALE`), all but
// the Harbour Board's, whose size is on record. Depths are true. A slanting back wall is squared off at its shorter side.

/** The block between Tyne Street and the quay that the two rows stand in. */
export const HARBOUR_BLOCK = { minX: -12.5, maxX: 84, minZ: -61, maxZ: 106 } as const;
/** The wharf road runs through the lane of the plan: its building lines, z. */
const WHARF_ROAD_Z = 11;
const BOARD = HARBOUR_SEA_ROW[HARBOUR_SEA_ROW.length - 1];
const BOARD_M = BOARD.to - BOARD.from;
export const NORTH_SCALE = (-WHARF_ROAD_Z - HARBOUR_BLOCK.minZ - BOARD_M) / (BOARD.from - LANE.to);

/** Tyne Street's row north of the wharf road has no Harbour Board: all its fronts, from the Exchange on, share the block alike. */
const TYNE_NORTH = TYNE_EAST_ROW.filter((b) => b.to > LANE.to);
function tyneZ(alongM: number): number {
  const [from, to] = [TYNE_NORTH[0].from, TYNE_NORTH[TYNE_NORTH.length - 1].to];
  return -WHARF_ROAD_Z - ((alongM - from) / (to - from)) * (-WHARF_ROAD_Z - HARBOUR_BLOCK.minZ);
}

/** z of a place along the street. */
export function streetZ(alongM: number): number {
  if (alongM <= LANE.from) return WHARF_ROAD_Z + LANE.from - alongM;
  const north = Math.max(0, alongM - LANE.to);
  const toBoard = BOARD.from - LANE.to;
  return -WHARF_ROAD_Z - Math.min(north, toBoard) * NORTH_SCALE - Math.max(0, north - toBoard);
}
export const streetX = (acrossM: number): number => HARBOUR_BLOCK.minX + acrossM;

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
/** The ground a building stands on. */
export const footprint = (b: RowBuilding): Rect => {
  const z = TYNE_NORTH.includes(b) ? tyneZ : streetZ;
  return { minX: streetX(b.front), maxX: streetX(Math.min(...b.back)), minZ: z(b.to), maxZ: z(b.from) };
};

/** The street between the rows: road of earth and broken stone from the Tyne Street stores to a kerb and footpath on the sea side (H-128). */
const FOOTPATH_M = 2.2;
export const HARBOUR_STREET_ROAD = { minX: streetX(CARRIAGEWAY.from), maxX: streetX(CARRIAGEWAY.to) - FOOTPATH_M } as const;
export const HARBOUR_STREET_WALK = { minX: HARBOUR_STREET_ROAD.maxX, maxX: streetX(CARRIAGEWAY.to) } as const;

const seaBack = (b: RowBuilding): number => footprint(b).maxX;
const TYNE_BACK = streetX(CARRIAGEWAY.from);
const tyne = (id: string): Rect => footprint(TYNE_EAST_ROW.find((b) => b.id === id)!);

/**
 * Yards of the stores, fenced and solid. `open` names the sides a building closes, where no fence is drawn. The yards behind the sea
 * side stand for the railway ground of the plan; where the Criterion stood on it (the game has it across Tyne Street) there is a yard.
 */
export interface Yard extends Rect {
  id: string;
  open: readonly ('north' | 'south' | 'east' | 'west')[];
}
export const HARBOUR_YARDS: readonly Yard[] = [
  // One yard runs on behind the next: only the wharf road parts them.
  ...HARBOUR_SEA_ROW.slice(0, -1).map((b): Yard => ({
    id: `behind-${b.id}`, ...footprint(b), minX: seaBack(b), maxX: HARBOUR_BLOCK.maxX,
    open: ['west', ...(b.to === LANE.from ? [] : ['north' as const]), ...(b.from === LANE.to ? [] : ['south' as const])],
  })),
  { id: 'railway-yard', minX: seaBack(BOARD), maxX: HARBOUR_BLOCK.maxX, minZ: HARBOUR_BLOCK.minZ, maxZ: footprint(BOARD).maxZ, open: ['west', 'south', 'east'] },
  { id: 'south-paddock', minX: HARBOUR_BLOCK.minX, maxX: TYNE_BACK, minZ: tyne('loan-mercantile-shed').maxZ, maxZ: HARBOUR_BLOCK.maxZ, open: ['north'] },
  { id: 'south-sea-yard', minX: streetX(CARRIAGEWAY.to), maxX: HARBOUR_BLOCK.maxX, minZ: footprint(HARBOUR_SEA_ROW[0]).maxZ, maxZ: HARBOUR_BLOCK.maxZ, open: ['north'] },
  { id: 'behind-union-company', minX: tyne('union-company').maxX, maxX: TYNE_BACK, minZ: tyne('union-company').minZ, maxZ: tyne('union-company').maxZ, open: ['west', 'north', 'south'] },
  { id: 'before-criterion-store', minX: HARBOUR_BLOCK.minX, maxX: tyne('criterion-store').minX, minZ: tyne('criterion-store').minZ, maxZ: tyne('criterion-store').maxZ, open: ['north', 'south', 'east'] },
  { id: 'criterion-corner', minX: HARBOUR_BLOCK.minX, maxX: TYNE_BACK, minZ: HARBOUR_BLOCK.minZ, maxZ: tyne('criterion-store').minZ, open: ['south'] },
];

/** Everything in the block the car cannot enter. */
export const harbourBlockSolids = (): (Rect & { label: string })[] => [
  ...[...HARBOUR_SEA_ROW, ...TYNE_EAST_ROW].map((b) => ({ ...footprint(b), label: `${b.occupant}, ${b.trade.toLowerCase()}` })),
  ...HARBOUR_YARDS.map(({ minX, maxX, minZ, maxZ, id }) => ({ minX, maxX, minZ, maxZ, label: `Yard: ${id}` })),
];

/** Middle of a store, for plaques, and the place in the road before its front door. */
export function storePlace(id: string): { x: number; z: number; approachX: number; approachZ: number; approachYaw: number } {
  const sea = HARBOUR_SEA_ROW.find((b) => b.id === id);
  const f = footprint(sea ?? TYNE_EAST_ROW.find((b) => b.id === id)!);
  const z = (f.minZ + f.maxZ) / 2;
  // Harbour Street towards the wharf road's north, Tyne Street on the side of the stores.
  return { x: (f.minX + f.maxX) / 2, z, approachX: sea ? (HARBOUR_STREET_ROAD.minX + HARBOUR_STREET_ROAD.maxX) / 2 : -20.5, approachZ: z, approachYaw: Math.PI };
}

/** The strip between the stores of Tyne Street and its kerb: everybody walks and loads there, so no grass grows on it. */
const TYNE_FRONT_M = 5.5;
/** How far the ground round the stores is trodden to bare earth, 0 to 1: everywhere in the block but in the paddock at its south end. */
export function yardWear(x: number, z: number): number {
  const { minX, maxX, minZ, maxZ } = HARBOUR_BLOCK;
  if (x < minX - TYNE_FRONT_M || x > maxX || z < minZ || z > maxZ) return 0;
  if (HARBOUR_YARDS.some((y) => y.id === 'south-paddock' && x < y.maxX && z > y.minZ)) return 0;
  return 0.86 + 0.14 * Math.sin(x * 0.7) * Math.sin(z * 0.9);
}
