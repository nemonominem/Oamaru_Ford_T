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
}

export const PLAN_POINTS_PER_M = 4.03;
/** Where the plan's picture has the zero of both measures, points. */
const PLAN_ORIGIN = { x: 205, y: 237 };
const along = (px: number): number => (px - PLAN_ORIGIN.x) / PLAN_POINTS_PER_M;
const across = (py: number): number => (py - PLAN_ORIGIN.y) / PLAN_POINTS_PER_M;

type PlanRow = [id: string, occupant: string, trade: string, x0: number, x1: number, y0: number, ySouth: number, yNorth: number, storeys: number, basis: StoreyBasis, notes?: Pick<RowBuilding, 'skylights' | 'readingUnsure'>];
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
  ['townsend', 'F. H. Townsend', 'Coal & produce', 370, 424, 237, 363, 363, 1, 'plan'],
  ['mortimer', 'D. S. Mortimer', 'Store', 424, 451, 237, 363, 363, 1, 'plan', { readingUnsure: true }],
  ['offices', 'Offices', 'Solicitor', 451, 477, 237, 363, 363, 1, 'plan', { readingUnsure: true }],
  ['familton', "Familton's Auction Rooms", 'Auctioneer', 477, 534, 237, 363, 363, 1, 'written'],
  ['exchange', 'Exchange Buildings', 'Offices & grain store', 563, 618, 237, 363, 363, 1, 'plan'],
  ['dalgety', 'Dalgety & Co.', 'Grain store', 618, 674, 237, 363, 363, 1, 'plan', { skylights: true }],
  ['oamaru-mail', 'Oamaru Mail', 'Daily newspaper', 674, 730, 237, 363, 363, 2, 'written', { skylights: true }],
  ['union-company', 'Union Company', 'Offices', 730, 760, 237, 279, 279, 1, 'plan', { readingUnsure: true }],
  ['criterion-store', 'B. Cristelag', 'Grain store behind the hotel', 760, 811, 279, 363, 363, 1, 'plan', { skylights: true, readingUnsure: true }],
]);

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
