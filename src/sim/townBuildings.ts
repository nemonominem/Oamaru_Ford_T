// The town's buildings, one row each: where it stands, its size and style, its use and its sign. Plain data, no three.js.
// oamaruWorld.ts builds the massing from a row, openings.ts its doors, windows and rooms (U-041). A new building is a new row.
// Names and dates: the building register in HISTORY.md.
import type { SignStyle } from './textures';
import type { BuildingUse } from './openings';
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
    title: 'STEAM FLOUR MILL',
    subtitle: 'North Road',
    signBg: '#27231e',
    signStyle: 'ghost',
  },
];
