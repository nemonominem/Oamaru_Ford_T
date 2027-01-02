/**
 * The town as it was laid out in 1911, and the one rule that puts it into the game (H-163). Plain numbers, imports nothing.
 *
 *   PLAN_* (true metres)  ->  toGame()  ->  streets, creek, railway and plots in world metres
 *
 * True metres are measured from the corner of Thames and Itchen Streets, the middle line of Thames Street at x 0: `x` to the sea side,
 * `y` up Thames Street (north). World metres are the game's: x to the sea, z to the south.
 *
 * Two pieces make the town. North of Itchen Street everything stands at its true length. The old town south of it is drawn at
 * TOWN_PLACE.southScale — 1 since step 3a-2 slice 2, so at its true distances too; the town of now keeps its own typed roads
 * until the change-over (plans/town-layout/PLAN.md, step 4).
 * Tees, Tyne, Harbour and Wharfe Streets run parallel and Wansbeck Street square to them, so the old town follows the world's axes. Thames
 * Street leaves it at TOWN_PLACE.thamesLeanDeg. Direction and scale are values here: change them, and everything that reads the table moves.
 *
 * Not used by the game yet: the streets move in the pull requests that follow (plans/town-layout/PLAN.md).
 */
export interface PlanPoint { x: number; y: number }
export interface WorldPoint { x: number; z: number }
type Pair = readonly [x: number, y: number];

export const TOWN_PLACE = {
  /** Where the corner of Thames and Itchen Streets lies in the game. */
  corner: { x: -104, z: -68 },
  /** How far Thames Street leans to the sea from the line of Tees Street carried on, degrees. */
  thamesLeanDeg: 7.8,
  northScale: 1,
  /** True scale since step 3a-2 slice 2 (30 Dec 2026): the old town stands at its true distances. Street widths are unchanged in
   * that slice and are measured on the insurers' sheets next (plans/town-layout/PLAN.md). */
  southScale: 1,
} as const;

/**
 * The two pieces. `old`: Itchen Street and all that hangs on it to the south. `thames`: all that stands north of it. A street belongs to
 * one of them as a whole, whichever side of the corner its ends lie: Itchen Street climbs past it, and would break in two otherwise.
 */
export type TownPart = 'old' | 'thames';

/** A place of the plan in the game. */
export function toGame(part: TownPart, x: number, y: number, place: { corner: WorldPoint; thamesLeanDeg: number; northScale: number; southScale: number } = TOWN_PLACE): WorldPoint {
  const lean = (place.thamesLeanDeg * Math.PI) / 180;
  const scale = part === 'thames' ? place.northScale : place.southScale;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  return { x: place.corner.x + scale * (x * cos + y * sin), z: place.corner.z - scale * (y * cos - x * sin) };
}

/** From the middle line of Thames Street to the fronts: two chains between them (H-048). */
export const PLAN_FRONT_HALF = 20.1;

export interface PlanStreet { id: string; name: string; part: TownPart; /** Between the fronts, metres. */ wide: number | null; line: readonly Pair[]; basis: 'map' | 'plan' | 'both' }
/**
 * Middle lines, from today's map (Overture Maps, transportation, release 2026-12-16.0; © OpenStreetMap contributors, ODbL), whose streets
 * are those of the insurers' sheets of 1911 (REF-030 to REF-033 and the other sheets). Good to about 3 m.
 */
export const PLAN_STREETS: readonly PlanStreet[] = [
  { id: 'thames', name: 'Thames Street', part: 'thames', wide: 40.2, line: [[0, 0], [0, 525]], basis: 'both' },
  // Measured on insurers' sheet 2 (H-176, REF-096): 22.5 +/- 1.5 m between the fronts, 16-59 m east of the corner.
  { id: 'itchen-east', name: 'Itchen Street', part: 'old', wide: 22.5, line: [[0, 0], [16, 1.2], [68, 8.3], [88, 9.2], [111, 6.8]], basis: 'both' },
  { id: 'itchen-west', name: 'Itchen Street', part: 'old', wide: null, line: [[0, 0], [-26, -2.4], [-74, 10], [-137, 25.2], [-263, 58.2]], basis: 'both' },
  { id: 'tees', name: 'Tees Street', part: 'old', wide: null, line: [[-10.6, -2.2], [-1, -69.7], [21.6, -241]], basis: 'both' },
  { id: 'tyne', name: 'Tyne Street', part: 'old', wide: null, line: [[110.8, 6.8], [114.6, -27.8], [136.2, -187.8], [144.7, -221.3]], basis: 'both' },
  { id: 'harbour', name: 'Harbour Street', part: 'old', wide: null, line: [[162.7, -47.7], [171.6, -110.9], [187.6, -220.2]], basis: 'both' },
  { id: 'wharfe', name: 'Wharfe Street', part: 'old', wide: null, line: [[-136.6, 25.2], [-97.1, -259.1]], basis: 'both' },
  { id: 'wansbeck', name: 'Wansbeck Street', part: 'old', wide: null, line: [[-97.1, -259.1], [21.6, -241], [102, -231.6], [187.6, -220.2]], basis: 'both' },
  { id: 'medway', name: 'Medway Street', part: 'thames', wide: null, line: [[-57, 144.3], [-55, 247.3]], basis: 'both' },
  { id: 'steward', name: 'Steward Street', part: 'thames', wide: 13, line: [[-20.1, 246.6], [-94.4, 248.8]], basis: 'both' },
  { id: 'wear', name: 'Wear Street', part: 'thames', wide: 18, line: [[20.1, 405.5], [166.6, 404.1]], basis: 'both' },
  { id: 'coquet', name: 'Coquet Street', part: 'thames', wide: null, line: [[20.1, 526], [192, 524]], basis: 'both' },
  { id: 'severn', name: 'Severn Street', part: 'thames', wide: null, line: [[-17, 515], [-102.5, 435], [-237.8, 304], [-305, 238]], basis: 'both' },
];

/**
 * The Troopers' Memorial where it stood from 1905 to 2008 (C-270, H-184), within about 2 m: 37 m north of today's stone on the aerial
 * photographs of 1982, 2000 and 2005, and 29 m south of the north end of the Globe Hotel's front, which still stands, in the picture of
 * about 1905 (REF-076 family, Waitaki 103180). In the same picture the line of the fronts lies 20 m to its side: the middle of the road.
 */
export const PLAN_MEMORIAL: Pair = [0, 527];
/** Which way the lion and the trooper looked: down Thames Street to the south. Turned from the street's line by this, degrees: 0 within 2 (same picture). */
export const PLAN_MEMORIAL_TURN_DEG = 0;

/** Today's main line. No plan of the track of 1911 is held; it crossed Thames Street near the Itchen Street corner then, too (H-014). */
export const PLAN_RAILWAY: readonly Pair[] = [
  [-279, 138], [-206, 94], [-180, 82], [-113, 63], [-27, 44], [6, 39], [54, 42], [87, 54], [118, 72], [140, 90], [166, 124], [179, 152], [187, 179], [190, 208], [184, 332], [187, 413], [196, 480], [225, 620],
];
/** The creek's middle: open west of the street (sheet 4), under it, and open again east of it (sheet 5); beyond that not drawn on the sheets. */
export const PLAN_CREEK = {
  wideM: 7,
  west: [[-85, 140], [-90, 126], [-94, 107], [-87, 84.5], [-71, 66.5], [-50, 53], [-20.1, 42.6]] as readonly Pair[],
  east: [[20.1, 61], [64, 61]] as readonly Pair[],
} as const;

export interface PlanPlot {
  id: string;
  side: 'west' | 'east';
  /** Along Thames Street from the corner, metres. */
  from: number;
  to: number;
  deepM: number;
  /** How far its front stands behind the line of the fronts. */
  backM: number;
  /** As written on the sheet; empty where it cannot be read. For 1914 a dated source beats it (occupantOf). */
  name: string;
  trade: string;
  sheet: 4 | 5 | 7 | 9;
  /** The name is hard to read on our copy: do not letter a sign from it before it is confirmed. */
  unsure?: true;
}
/**
 * Every building with a front on Thames Street between the creek and Coquet Street, March 1911. Read off sheets 4, 7 (west) and 5, 9 (east),
 * each laid on the buildings that still stand: within about 2 m along the street. Depths to a metre or two, main building only.
 */
export const PLAN_PLOTS: readonly PlanPlot[] = [
  { id: 'government-offices', side: 'west', from: 79.0, to: 101.9, deepM: 20, backM: 0, name: 'Government Offices', trade: 'offices', sheet: 4 },
  { id: 'post-office', side: 'west', from: 103.9, to: 137.2, deepM: 21, backM: 0, name: 'Post Office', trade: 'post office', sheet: 4 },
  { id: 'billiard-saloon', side: 'west', from: 149.4, to: 163.2, deepM: 32, backM: 0, name: 'Billiard Saloon', trade: 'billiards', sheet: 4 },
  { id: 'hamilton-slater', side: 'west', from: 163.2, to: 169.3, deepM: 18, backM: 0, name: 'Hamilton & Slater', trade: 'plumbers', sheet: 4 },
  { id: 'henderson', side: 'west', from: 169.3, to: 175.7, deepM: 16, backM: 0, name: 'W. Henderson', trade: 'picture framer', sheet: 4 },
  { id: 'nz-insurance', side: 'west', from: 175.7, to: 182.2, deepM: 16, backM: 0, name: 'N.Z. Insurance Co.', trade: 'offices', sheet: 4 },
  { id: 'broad', side: 'west', from: 182.2, to: 188.4, deepM: 14, backM: 0, name: 'J. F. Broad', trade: 'saddler', sheet: 4, unsure: true },
  { id: 'kennedy', side: 'west', from: 188.4, to: 194.9, deepM: 19, backM: 0, name: 'T. Kennedy', trade: 'painter', sheet: 4 },
  { id: 'johnston', side: 'west', from: 194.9, to: 201.6, deepM: 18, backM: 0, name: 'Johnston', trade: 'butcher', sheet: 4, unsure: true },
  { id: 'grave', side: 'west', from: 201.6, to: 207.4, deepM: 14, backM: 0, name: 'W. G. Grave', trade: 'saddler', sheet: 4 },
  { id: 'empty-4', side: 'west', from: 207.4, to: 213.6, deepM: 31, backM: 0, name: '', trade: 'empty in 1911', sheet: 4 },
  { id: 'robins', side: 'west', from: 213.6, to: 220.3, deepM: 15, backM: 0, name: 'Robins Bros', trade: 'cabinet makers', sheet: 4 },
  { id: 'procter-gm', side: 'west', from: 220.3, to: 226.8, deepM: 18, backM: 0, name: 'G. M. Procter', trade: 'chemist', sheet: 4 },
  { id: 'simpson', side: 'west', from: 226.8, to: 239.4, deepM: 18, backM: 0, name: 'D. Simpson', trade: 'furniture warehouse', sheet: 4 },
  { id: 'athenaeum', side: 'west', from: 252.0, to: 273.5, deepM: 16.4, backM: 0, name: 'Athenaeum', trade: 'library', sheet: 7 },
  { id: 'church-of-christ', side: 'west', from: 276.1, to: 289.3, deepM: 19, backM: 6.7, name: 'Church of Christ', trade: 'church', sheet: 7 },
  { id: 'prison', side: 'west', from: 304.3, to: 327.2, deepM: 28, backM: 9.4, name: 'H.M. Prison', trade: 'prison', sheet: 7 },
  { id: 'police-station', side: 'west', from: 329.3, to: 341.0, deepM: 11, backM: 10.1, name: 'Police Station', trade: 'police', sheet: 7 },
  { id: 'courthouse', side: 'west', from: 364.6, to: 390.0, deepM: 22.6, backM: 7.3, name: 'Supreme Court', trade: 'court', sheet: 7 },
  { id: 'town-hall', side: 'west', from: 403.2, to: 434.0, deepM: 61, backM: 2, name: 'Town Hall and Opera House', trade: 'hall', sheet: 7 },
  { id: 'county-council', side: 'west', from: 440.9, to: 458.9, deepM: 15.5, backM: 2.2, name: 'Waitaki County Council', trade: 'offices', sheet: 7 },
  { id: 'sewell', side: 'east', from: 67.6, to: 73.6, deepM: 17, backM: 0, name: 'J. R. Sewell', trade: '', sheet: 5 },
  { id: 'bank-nsw', side: 'east', from: 77.0, to: 95.2, deepM: 18, backM: 3.1, name: 'Bank of New South Wales', trade: 'bank', sheet: 5 },
  { id: 'national-bank', side: 'east', from: 97.2, to: 115.1, deepM: 18, backM: 0, name: 'National Bank', trade: 'bank', sheet: 5 },
  { id: 'empire-hotel', side: 'east', from: 116.5, to: 125.2, deepM: 26, backM: 0, name: 'Empire Hotel', trade: 'hotel', sheet: 5 },
  { id: 'todd', side: 'east', from: 128.0, to: 136.2, deepM: 19, backM: 0, name: 'W. Todd', trade: '', sheet: 5 },
  { id: 'shop-5e', side: 'east', from: 136.2, to: 140.7, deepM: 13, backM: 0, name: '', trade: '', sheet: 5 },
  { id: 'shop-5f', side: 'east', from: 140.7, to: 145.1, deepM: 17, backM: 0, name: '', trade: '', sheet: 5 },
  { id: 'clothing-factory', side: 'east', from: 148.1, to: 156.4, deepM: 15, backM: 0, name: 'N.Z. Clothing Factory', trade: 'clothier', sheet: 5 },
  { id: 'hodge-jones', side: 'east', from: 156.4, to: 164.6, deepM: 18, backM: 0, name: 'Hodge & Jones', trade: 'clothiers', sheet: 5 },
  { id: 'shop-5i', side: 'east', from: 166.8, to: 171.5, deepM: 22, backM: 0, name: '', trade: '', sheet: 5 },
  { id: 'hood-je', side: 'east', from: 171.5, to: 176.5, deepM: 21, backM: 0, name: 'J. E. Hood', trade: '', sheet: 5 },
  { id: 'mdiarmid', side: 'east', from: 176.5, to: 182.6, deepM: 21, backM: 0, name: "J. M'Diarmid", trade: 'bootmaker', sheet: 5 },
  { id: 'mitchell', side: 'east', from: 182.6, to: 189.8, deepM: 19, backM: 0, name: 'Mrs Mitchell', trade: '', sheet: 5 },
  { id: 'brown-jm', side: 'east', from: 189.8, to: 196.5, deepM: 19, backM: 0, name: 'J. M. Brown', trade: '', sheet: 5 },
  { id: 'waitaki-building', side: 'east', from: 196.5, to: 216.8, deepM: 14, backM: 0, name: 'Waitaki Building', trade: '', sheet: 5 },
  { id: 'mdonald-j', side: 'east', from: 216.8, to: 227.2, deepM: 25, backM: 0, name: 'J. McDonald', trade: 'draper and tailor', sheet: 5 },
  { id: 'finch', side: 'east', from: 227.2, to: 233.8, deepM: 27, backM: 0, name: 'J. Q. Finch', trade: '', sheet: 5 },
  { id: 'barton', side: 'east', from: 236.7, to: 242.4, deepM: 24, backM: 0, name: 'F. R. Barton', trade: 'tea rooms', sheet: 5, unsure: true },
  { id: 'hollings', side: 'east', from: 242.4, to: 248.2, deepM: 24, backM: 0, name: 'S. Hollings & Co.', trade: '', sheet: 5, unsure: true },
  { id: 'cottrell', side: 'east', from: 248.2, to: 255.1, deepM: 24, backM: 0, name: 'W. H. Cottrell', trade: '', sheet: 5, unsure: true },
  { id: 'headland', side: 'east', from: 257.4, to: 267.5, deepM: 25, backM: 0, name: 'A. J. S. Headland', trade: 'grocer and ironmonger', sheet: 5 },
  { id: 'mdonald-s', side: 'east', from: 267.5, to: 274.6, deepM: 25, backM: 0, name: 'S. McDonald', trade: 'bootmaker', sheet: 5 },
  { id: 'bulleid-1', side: 'east', from: 274.6, to: 284.2, deepM: 29, backM: 0, name: 'J. Bulleid & Co.', trade: 'drapers', sheet: 5 },
  { id: 'bulleid-2', side: 'east', from: 284.2, to: 294.0, deepM: 29, backM: 0, name: 'J. Bulleid & Co.', trade: 'drapers', sheet: 5 },
  { id: 'brown-r', side: 'east', from: 294.0, to: 314.4, deepM: 23, backM: 0, name: 'R. Brown & Co.', trade: '', sheet: 5 },
  { id: 'milligan', side: 'east', from: 314.4, to: 321.7, deepM: 26, backM: 0, name: 'J. H. Milligan', trade: '', sheet: 5 },
  { id: 'dewar', side: 'east', from: 321.7, to: 330.7, deepM: 13, backM: 0, name: 'L. Dewar', trade: '', sheet: 5 },
  { id: 'hall-5', side: 'east', from: 334.6, to: 344.4, deepM: 17, backM: 0, name: '', trade: 'hall', sheet: 5 },
  { id: 'shop-5z', side: 'east', from: 344.4, to: 354.9, deepM: 24, backM: 0, name: '', trade: '', sheet: 5 },
  { id: 'shop-5za', side: 'east', from: 354.9, to: 360.2, deepM: 29, backM: 0, name: '', trade: '', sheet: 5 },
  { id: 'jeweller-5', side: 'east', from: 360.2, to: 366.4, deepM: 18, backM: 0, name: 'G. and T. Young', trade: 'jeweller', sheet: 5, unsure: true },
  { id: 'queens-hotel', side: 'east', from: 366.4, to: 395.0, deepM: 30, backM: 0, name: "Queen's Hotel", trade: 'hotel', sheet: 5 },
  { id: 'lane-ec', side: 'east', from: 414.0, to: 421.8, deepM: 14, backM: 0, name: 'E. C. Lane', trade: 'chemist', sheet: 9 },
  { id: 'gillies', side: 'east', from: 421.8, to: 425.6, deepM: 14, backM: 0, name: 'D. Gillies', trade: 'grocer', sheet: 9 },
  { id: 'leslie', side: 'east', from: 425.6, to: 430.4, deepM: 14, backM: 0, name: 'H. T. Leslie', trade: 'hairdresser', sheet: 9, unsure: true },
  { id: 'renwick', side: 'east', from: 430.4, to: 435.4, deepM: 17, backM: 0, name: 'Mrs Renwick', trade: 'confectioner', sheet: 9 },
  { id: 'cagney', side: 'east', from: 435.4, to: 441.3, deepM: 20, backM: 0, name: 'J. Cagney', trade: 'stationer', sheet: 9 },
  { id: 'rodman', side: 'east', from: 441.3, to: 447.1, deepM: 24, backM: 0, name: 'J. Rodman', trade: 'tailor', sheet: 9 },
  { id: 'brownlee', side: 'east', from: 447.1, to: 455.3, deepM: 24, backM: 0, name: 'Brownlee & Son', trade: 'seedsmen', sheet: 9 },
  { id: 'polytechnic', side: 'east', from: 455.3, to: 474.8, deepM: 45, backM: 0, name: 'The Polytechnic', trade: 'drapers', sheet: 9 },
  { id: 'skinner', side: 'east', from: 474.8, to: 480.5, deepM: 13, backM: 0, name: 'W. Skinner', trade: 'boot shop', sheet: 9 },
  { id: 'gray', side: 'east', from: 480.5, to: 485.4, deepM: 14, backM: 0, name: 'W. J. Gray', trade: 'fruiterer', sheet: 9, unsure: true },
  { id: 'confectioner-9', side: 'east', from: 485.4, to: 491.5, deepM: 18, backM: 0, name: 'J. Presland', trade: 'confectioner', sheet: 9, unsure: true },
  { id: 'jeweller-9', side: 'east', from: 491.5, to: 496.7, deepM: 17, backM: 0, name: '', trade: 'jeweller', sheet: 9 },
  { id: 'thorne', side: 'east', from: 496.7, to: 503.5, deepM: 16, backM: 0, name: 'E. Thorne', trade: 'confectioner', sheet: 9 },
  { id: 'mackay', side: 'east', from: 503.5, to: 510.0, deepM: 15, backM: 0, name: 'A. Mackay', trade: 'grocer', sheet: 9 },
  { id: 'hood-nm', side: 'east', from: 510.0, to: 516.5, deepM: 27, backM: 0, name: 'N. M. Hood', trade: 'tailor', sheet: 9 },
];

export interface PlotPlace { id: string; /** Middle of the front. */ front: WorldPoint; /** Middle of the building. */ middle: WorldPoint; widthM: number; deepM: number; /** Turn of the building about the vertical, radians, as three.js counts it: 0 has its width along z. */ yaw: number }
export function plotPlace(plot: PlanPlot, place = TOWN_PLACE): PlotPlace {
  const out = plot.side === 'west' ? -1 : 1;
  const along = (plot.from + plot.to) / 2;
  const at = (behind: number) => toGame('thames', out * (PLAN_FRONT_HALF + plot.backM + behind), along, place);
  return { id: plot.id, front: at(0), middle: at(plot.deepM / 2), widthM: (plot.to - plot.from) * place.northScale, deepM: plot.deepM, yaw: (-place.thamesLeanDeg * Math.PI) / 180 };
}

/**
 * Where the game knowingly leaves the plan, and why. `metres`: how far off at most; the test holds it. A row is lost in the step
 * that mends it (plans/town-layout/PLAN.md): tees and wansbeck went in step 3a-2 slice 2, when the 1911 town's roads south of
 * Itchen Street were made from PLAN_STREETS at their true places. The town of now still stands at every one of these until the
 * change-over (step 4).
 */
export const TOWN_DEPARTURES: readonly { street: string; metres: number; why: string }[] = [
  { street: 'harbour', metres: 16, why: 'the buildings between it and Tyne Street have their true depth, the distance is drawn at 0.72' },
  { street: 'wharfe', metres: 48, why: 'the villas and the edge of the world stand behind it' },
  { street: 'wharf-road', metres: 0, why: 'only a right of way in 1911 between Tees and Tyne Streets; kept as a road' },
];
