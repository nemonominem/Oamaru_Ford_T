// The town's buildings, one row each: where it stands, its size and style, its use, its roof and its sign. Plain data, no three.js.
// oamaruWorld.ts builds the massing from a row, openings.ts its doors, windows and rooms (U-041). A new building is a new row.
// Names and dates: the building register in HISTORY.md.
import type { SignStyle } from './textures';
import type { BuildingUse } from './openings';
import type { RoofSpec } from './townRoofs';
import { FLOUR_MILL } from './terrain';

export type ArchitecturalVariant =
  | 'italianate-verandah'
  | 'corinthian-temple'
  | 'grain-hoist'
  | 'venetian-gothic'
  | 'greek-revival'
  | 'carriage-arch'
  | 'portico-palazzo'
  | 'clocktower-civic';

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
}

/** Height of one storey, m. */
export const FLOOR_H = 4.15;

/** Bays of the street front between the pilasters: the Criterion has its own cadence. */
export const bayCount = (b: BuildingSpec): number => (b.title.includes('Criterion') ? 6 : Math.max(3, Math.floor(b.w / 4)));
export const bayWidth = (b: BuildingSpec): number => (b.w * 0.88) / bayCount(b);

const named = (b: BuildingSpec, ...names: string[]) => names.some((n) => b.title.toUpperCase().includes(n));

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
  if (b.variant === 'grain-hoist' || b.variant === 'carriage-arch' || named(b, 'LOAN & MERCANTILE')) return true;
  if (named(b, 'STABLES', 'TIMBER', 'WOOL', 'GRAIN', 'PRODUCE', 'BOND', 'MILL', 'STORE', 'FOUNDRY', 'DEPOT', 'ELEVATOR', 'CONNELL')) return true;
  const civic = b.variant === 'clocktower-civic' || b.variant === 'corinthian-temple' || named(b, 'CRITERION', 'OPERA HOUSE', 'BANK OF NEW SOUTH WALES', 'COURTHOUSE', 'NATIONAL BANK', 'UNION BANK', 'POST OFFICE', 'HARBOUR BOARD');
  return !civic && index % 2 === 1;
}

export const TOWN_BUILDINGS: readonly BuildingSpec[] = [
  // Harbour St North Arcade
  {
    x: -2,
    z: -24,
    w: 20,
    d: 24,
    floors: 2,
    facing: 'south',
    variant: 'corinthian-temple',
    use: 'grain store',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    record: { storeys: 3, source: 'List 354' },
    title: 'Loan & Mercantile',
    subtitle: 'N.Z. Wool & Grain Agency · Est. 1882',
    signStyle: 'ghost',
  },
  {
    x: 22,
    z: -24,
    w: 24,
    d: 24,
    floors: 3,
    facing: 'south',
    variant: 'grain-hoist',
    use: 'grain store',
    roof: { kind: 'hip', parapetRound: true, basis: 'seen' },
    record: { frontM: 22, depthM: 36.6, heightM: 12.8, source: 'List 2283' },
    title: 'Connell & Clowes',
    subtitle: 'Harbour Street',
    signBg: '#2b241d',
    signStyle: 'ghost',
  },
  {
    x: 48,
    z: -24,
    w: 22,
    d: 24,
    floors: 2,
    facing: 'south',
    variant: 'greek-revival',
    use: 'case store',
    roof: { kind: 'twin gables', basis: 'written' },
    record: { storeys: 1, frontM: 20.1, depthM: 30.5, wallM: 3.7, source: 'List 4691' },
    title: 'A. H. Maude',
    subtitle: 'Harbour Street',
  },
  {
    x: 72,
    z: -24,
    w: 22,
    d: 24,
    floors: 2,
    facing: 'south',
    variant: 'venetian-gothic',
    use: 'office',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' },
    record: { storeys: 2, frontM: 8.4, depthM: 9.8, source: 'List 4381; plan size from the outline of today' },
    title: 'Oamaru Harbour Board',
    subtitle: 'Port Authority · Est. 1876',
    signBg: '#1c2b33',
  },
  // Harbour St South Arcade
  {
    x: 0,
    z: 25,
    w: 22,
    d: 26,
    floors: 2,
    facing: 'north',
    variant: 'greek-revival',
    use: 'wool store',
    roof: { kind: 'store', basis: 'guess' },
    record: { frontM: 15.2, depthM: 30.5, source: 'List 3224: roof of galvanised iron, form not given' },
    title: 'Dalgety, Rattray & Co.',
    subtitle: 'Harbour Street',
  },
  {
    x: 24,
    z: 25,
    w: 22,
    d: 26,
    floors: 2,
    facing: 'north',
    variant: 'carriage-arch',
    use: 'ironmonger',
    roof: { kind: 'store', basis: 'guess' },
    title: 'TIMBER & IRONMONGERY',
    subtitle: 'Builders & Hardware',
    signBg: '#2e221b',
  },
  {
    x: 49,
    z: 25,
    w: 24,
    d: 26,
    floors: 3,
    facing: 'north',
    variant: 'grain-hoist',
    use: 'grain store',
    roof: { kind: 'store', lantern: true, basis: 'guess' },
    title: 'SEED & PRODUCE STORE',
    subtitle: 'Chaff & Grain',
  },
  {
    x: 73,
    z: 25,
    w: 20,
    d: 26,
    floors: 2,
    facing: 'north',
    variant: 'italianate-verandah',
    use: 'hotel',
    roof: { kind: 'hip', parapetRound: true, paint: 'red oxide', basis: 'guess' },
    title: 'PRIVATE HOTEL',
    subtitle: 'Board & Lodging',
    signBg: '#321c1d',
  },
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
    x: 47,
    z: 92,
    w: 22,
    d: 20,
    floors: 2,
    facing: 'south',
    variant: 'italianate-verandah',
    use: 'house',
    roof: { kind: 'hip', paint: 'red oxide', basis: 'guess' },
    title: 'COASTAL RESIDENCE',
    subtitle: 'South Terrace',
    signBg: '#212b26',
  },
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
    x: -2,
    z: -47,
    w: 20,
    d: 20,
    floors: 2,
    facing: 'north',
    variant: 'carriage-arch',
    use: 'foundry',
    roof: { kind: 'store', lantern: true, paint: 'red oxide', basis: 'guess' },
    title: 'IRON FOUNDRY & FORGE',
    subtitle: 'Agricultural Repairs',
    signBg: '#2e241d',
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
    x: 0,
    z: 56,
    w: 24,
    d: 20,
    floors: 2,
    facing: 'west',
    variant: 'corinthian-temple',
    use: 'merchant',
    roof: { kind: 'double store', basis: 'guess' },
    record: { storeys: 1, frontM: 20.1, depthM: 38.4, wallM: 6.1, source: 'List 4647' },
    title: 'Neill Brothers',
    subtitle: 'Tyne Street',
    signBg: '#232c24',
  },
  {
    x: 73,
    z: 56,
    w: 22,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'grain-hoist',
    use: 'bond store',
    roof: { kind: 'store', basis: 'guess' },
    title: 'CUSTOMS BOND STORE',
    subtitle: 'Wharfage & Cargo',
    signBg: '#26231d',
  },
  {
    x: 73,
    z: 84,
    w: 20,
    d: 20,
    floors: 2,
    facing: 'east',
    variant: 'greek-revival',
    use: 'library',
    roof: { kind: 'hip', basis: 'guess' },
    title: "SAILORS' READING ROOM",
    subtitle: 'Quay Side',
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
