// The town's buildings, one row each: where it stands, its size and style, its use, its roof and its sign. Plain data, no three.js.
// oamaruWorld.ts builds the massing from a row, openings.ts its doors, windows and rooms (U-041). A new building is a new row.
// Names and dates: the building register in HISTORY.md.
import type { SignStyle } from './textures';
import type { BuildingUse } from './openings';
import type { RoofSpec } from './townRoofs';
import { FLOUR_MILL } from './terrain';
import { harbourRows, type RowPlace } from './harbourRows';

export type ArchitecturalVariant =
  | 'italianate-verandah'
  | 'corinthian-temple'
  | 'grain-hoist'
  | 'venetian-gothic'
  | 'greek-revival'
  | 'carriage-arch'
  | 'portico-palazzo'
  | 'clocktower-civic'
  /** One of a joined row: its front is `row.front` (harbourRows.ts), drawn by render/rowStores.ts. */
  | 'row-store';

/** What is on record of the real building, m. `wallM` is the height of its walls, `heightM` of the whole front. */
export interface BuildingRecord {
  storeys?: number;
  frontM?: number;
  depthM?: number;
  wallM?: number;
  heightM?: number;
  source: string;
}

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  facing: 'north' | 'south' | 'east' | 'west';
  variant: ArchitecturalVariant;
  /** What the building was used for: decides its doors, its windows and the rooms behind them (openings.ts). */
  use: BuildingUse;
  roof: RoofSpec;
  /** The real building, where a record gives it (Heritage New Zealand list, HISTORY.md H-126). Not drawn yet: for the rebuilding of the rows. */
  record?: BuildingRecord;
  title: string;
  subtitle: string;
  signBg?: string;
  signStyle?: SignStyle;
  /** Set for the buildings of the joined rows. */
  row?: RowPlace;
}

/** Height of one storey, m. */
export const FLOOR_H = 4.15;

/** A bay of a joined store is never narrower than its door with the pilasters on both sides. */
const ROW_BAY_M = { banded: 2.3, other: 2.95 } as const;
/** What the bays of a joined store leave at both ends together: they fill the front, so that no bare strip stands where two stores meet. */
const ROW_END_M = 0.7;
/** An odd number, so that the door stands in the middle; two on a narrow front, with the door beside a window. */
const rowBays = (w: number, banded: boolean): number => {
  const n = Math.max(1, Math.floor((w - ROW_END_M) / ROW_BAY_M[banded ? 'banded' : 'other']));
  return n > 2 && n % 2 === 0 ? n - 1 : n;
};
/** Bays of the street front between the pilasters: the Criterion has its own cadence. */
export const bayCount = (b: BuildingSpec): number => (b.row ? rowBays(b.w, b.row.front.bands === true) : b.title.includes('Criterion') ? 6 : Math.max(3, Math.floor(b.w / 4)));
export const bayWidth = (b: BuildingSpec): number => (b.row ? b.w - ROW_END_M : b.w * 0.88) / bayCount(b);

const named = (b: BuildingSpec, ...names: string[]) => !b.row && names.some((n) => b.title.toUpperCase().includes(n));

/** Shops, hotels and offices with a verandah or shop fronts at the footpath. */
export const commercialGround = (b: BuildingSpec): boolean =>
  b.variant === 'italianate-verandah' || named(b, 'CRITERION', 'OPERA HOUSE', 'DALGETY', 'OAMARU MAIL', 'CHAMBERS', 'NEILL BROTHERS', 'J. G. FLETT');
/** Floors whose street windows lie under a verandah or balcony. */
export const verandahStoreys = (b: BuildingSpec): 0 | 1 | 2 => (b.variant === 'italianate-verandah' ? 2 : commercialGround(b) ? 1 : 0);

/** Corner buildings whose dressed front is carried round to the sides. */
export const cornerReturn = (b: BuildingSpec): boolean =>
  named(b, 'CRITERION', 'OPERA HOUSE', 'BANK OF NEW SOUTH WALES', 'COURTHOUSE', 'NATIONAL BANK', 'LOAN & MERCANTILE', 'QUEEN’S', 'PRIVATE HOTEL', 'UNION BANK', 'POST OFFICE', 'HARBOUR BOARD', 'FELLMONGERY');

/** Buildings of the working quarter: weathered stone, bills on the side walls. */
export function isWorkingGrade(b: BuildingSpec, index: number): boolean {
  if (b.row || b.variant === 'grain-hoist' || b.variant === 'carriage-arch' || named(b, 'LOAN & MERCANTILE')) return true;
  if (named(b, 'STABLES', 'TIMBER', 'WOOL', 'GRAIN', 'PRODUCE', 'BOND', 'MILL', 'STORE', 'FOUNDRY', 'DEPOT', 'ELEVATOR', 'CONNELL')) return true;
  const civic = b.variant === 'clocktower-civic' || b.variant === 'corinthian-temple' || named(b, 'CRITERION', 'OPERA HOUSE', 'BANK OF NEW SOUTH WALES', 'COURTHOUSE', 'NATIONAL BANK', 'UNION BANK', 'POST OFFICE', 'HARBOUR BOARD');
  return !civic && index % 2 === 1;
}

export const TOWN_BUILDINGS: readonly BuildingSpec[] = [
  // Harbour Street and the east side of Tyne Street, by the plan of 1911
  ...harbourRows(),
  // Criterion Hotel & Union Bank
  {
    x: -48,
    z: 23,
    w: 23,
    d: 22,
    floors: 3,
    facing: 'north',
    variant: 'italianate-verandah',
    use: 'hotel',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    record: { storeys: 2, frontM: 27.4, depthM: 29.3, heightM: 10.7, source: 'List 4689' },
    title: 'Criterion Hotel',
    subtitle: 'Temperance Hotel · Est. 1877',
    signBg: '#232d26',
  },
  {
    x: -76,
    z: 24,
    w: 28,
    d: 24,
    floors: 2,
    facing: 'north',
    variant: 'carriage-arch',
    use: 'stable',
    roof: { kind: 'double store', paint: 'red oxide', basis: 'guess' },
    title: 'LIVERY & BAIT STABLES',
    subtitle: 'Carriages & Horses',
  },
  {
    x: -49,
    z: -24,
    w: 24,
    d: 24,
    floors: 2,
    facing: 'south',
    variant: 'greek-revival',
    use: 'bank',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'Union Bank of Australia',
    subtitle: 'Harbour & Tyne',
    signBg: '#1c242b',
  },
  // Bank of New South Wales on Thames & Itchen
  {
    x: -82,
    z: -48,
    w: 20,
    d: 22,
    floors: 2,
    facing: 'west',
    variant: 'portico-palazzo',
    use: 'bank',
    roof: { kind: 'hip', parapetRound: true, basis: 'seen' },
    title: 'Bank of New South Wales',
    subtitle: 'Thames St Portico · Est. 1883',
    signBg: '#1f232c',
  },
  // Extended Thames–Severn Civic Block
  {
    x: -126,
    z: -20,
    w: 20,
    d: 22,
    floors: 2,
    facing: 'east',
    variant: 'clocktower-civic',
    use: 'post office',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'Chief Post Office',
    subtitle: 'Oamaru Postal & Telegraph · 1884',
    signBg: '#2b201b',
  },
  {
    x: -126,
    z: 18,
    w: 22,
    d: 24,
    floors: 3,
    facing: 'east',
    variant: 'corinthian-temple',
    use: 'opera house',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'Oamaru Town Hall & Opera House',
    subtitle: 'Thames Street · 1907',
    signBg: '#331d21',
  },
  {
    x: -128,
    z: 52,
    w: 20,
    d: 24,
    floors: 2,
    facing: 'west',
    variant: 'portico-palazzo',
    use: 'court',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'Oamaru Courthouse',
    subtitle: 'Severn Street · 1882–83',
    signBg: '#1f2429',
  },
  {
    x: -128,
    z: 84,
    w: 20,
    d: 24,
    floors: 2,
    facing: 'west',
    variant: 'greek-revival',
    use: 'library',
    roof: { kind: 'hip', basis: 'guess' },
    title: 'Oamaru Athenaeum',
    subtitle: 'Mechanics Institute & Library',
  },
  // Southern Wansbeck / Wanbrow Terrace Buildings
  {
    x: -54,
    z: 92,
    w: 22,
    d: 20,
    floors: 2,
    facing: 'south',
    variant: 'greek-revival',
    use: 'wool store',
    roof: { kind: 'store', lantern: true, basis: 'guess' },
    title: 'WOOL & SKIN STORE',
    subtitle: 'South Terrace',
  },
  // Denser Precinct Block Infills (North-West, Harbour North, South-West, South Quay, Civic)
  {
    x: -76,
    z: -24,
    w: 24,
    d: 22,
    floors: 2,
    facing: 'south',
    variant: 'italianate-verandah',
    use: 'wool store',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'FELLMONGERY & WOOL',
    subtitle: 'Wool Store',
    signBg: '#27241e',
  },
  {
    x: -52,
    z: -48,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'north',
    variant: 'greek-revival',
    use: 'bank',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'Bank of New Zealand',
    subtitle: 'Itchen Street · Bank from 1895',
  },
  {
    x: -82,
    z: 55,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'west',
    variant: 'venetian-gothic',
    use: 'bank',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'National Bank',
    subtitle: 'Thames Street',
    signBg: '#1e272e',
  },
  {
    x: -82,
    z: 87,
    w: 22,
    d: 20,
    floors: 2,
    facing: 'west',
    variant: 'italianate-verandah',
    use: 'hotel',
    roof: { kind: 'hip', parapetRound: true, paint: 'red oxide', basis: 'guess' },
    title: 'Queen’s Hotel',
    subtitle: 'Private Hotel',
    signBg: '#2f1f21',
  },
  {
    x: -47,
    z: 56,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'grain-hoist',
    use: 'newspaper',
    roof: { kind: 'store', basis: 'guess' },
    record: { storeys: 2, frontM: 13.4, depthM: 30.5, wallM: 11, source: 'List 3365 and List 4380: in the former Smith store from 1906' },
    title: 'Oamaru Mail',
    subtitle: 'Harbour & Tyne',
  },
  {
    x: -127,
    z: -48,
    w: 20,
    d: 20,
    floors: 2,
    facing: 'north',
    variant: 'greek-revival',
    use: 'hotel',
    roof: { kind: 'hip', basis: 'guess' },
    title: 'Star & Garter',
    subtitle: 'Itchen Street',
    signBg: '#31201d',
  },
  // Outer Itchen St North Terrace (z = -89, facing south)
  {
    x: -78,
    z: -89,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'south',
    variant: 'greek-revival',
    use: 'bookseller',
    roof: { kind: 'store', basis: 'guess' },
    title: 'J. G. Flett',
    subtitle: 'Bookseller',
  },
  {
    x: -50,
    z: -89,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'south',
    variant: 'venetian-gothic',
    use: 'grain store',
    roof: { kind: 'double store', lantern: true, basis: 'guess' },
    title: 'FLOUR & GRAIN DEPOT',
    subtitle: 'Milling & Cartage',
    signBg: '#252a30',
  },
  {
    x: 14,
    z: -89,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'south',
    variant: 'portico-palazzo',
    use: 'office',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    title: 'CHAMBERS & OFFICES',
    subtitle: 'Itchen Street',
    signBg: '#22262c',
  },
  {
    x: 44,
    z: -89,
    w: 24,
    d: 20,
    floors: 3,
    facing: 'south',
    variant: 'grain-hoist',
    use: 'grain store',
    roof: { kind: 'mansard', parapetRound: true, basis: 'written' },
    record: { storeys: 5, frontM: 20, depthM: 60, source: 'List 4881: as in 1914, before the fire of January 1920' },
    title: 'N.Z. Elevator Company',
    subtitle: 'Grain Store',
  },
  // Outer Severn St Western Terrace (x = -173, facing east)
  {
    x: -173,
    z: -30,
    w: 22,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'italianate-verandah',
    use: 'house',
    roof: { kind: 'hip', basis: 'guess' },
    title: 'STONE RESIDENCE',
    subtitle: 'Severn Terrace',
    signBg: '#232b24',
  },
  {
    x: -173,
    z: 18,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'corinthian-temple',
    use: 'hall',
    roof: { kind: 'store', basis: 'guess' },
    title: 'STONE HALL',
    subtitle: 'Severn Street',
    signBg: '#2a2220',
  },
  {
    x: -173,
    z: 64,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'greek-revival',
    use: 'hall',
    roof: { kind: 'hip', basis: 'guess' },
    title: 'SPORTS PAVILION',
    subtitle: 'Severn Street',
  },
  {
    x: FLOUR_MILL.x,
    z: FLOUR_MILL.z,
    w: FLOUR_MILL.width,
    d: FLOUR_MILL.depth,
    floors: 3,
    facing: 'west',
    variant: 'grain-hoist',
    use: 'grain store',
    roof: { kind: 'store', lantern: true, basis: 'guess' },
    title: 'STEAM FLOUR MILL',
    subtitle: 'North Road',
    signBg: '#27231e',
    signStyle: 'ghost',
  },
];
