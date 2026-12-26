/**
 * C-190: the harbour works of 1914, one table in plain numbers (no three.js here). The drawing (harbourModel.ts) and the
 * small map (MinimapOverlay.tsx) read the same rows; a new part is a new row.
 *
 * Scale. Lengths along the works are LENGTH_SCALE of the real ones, the ratio Sumpter Wharf has in the game (65 m for
 * 170 to 200 m, H-114). Heights, and whatever a man stands beside, are full size. Widths lie in between and say so.
 * Axes: x east, z south, metres. The sea stands at y -1.3 (HARBOUR_WATER_SURFACE_Y), the quay at about y 1.
 */
export const LENGTH_SCALE = 0.35;

export interface HarbourWork {
  id: 'breakwater' | 'north-mole' | 'holmes-wharf';
  label: string;
  /** Centre line from the shore outwards. */
  line: readonly [number, number][];
  /** Width of its flat top, and how far each side leans out per metre down. */
  topWidthM: number;
  batter: number;
  topY: number;
  /** Real length in metres, its length here as a share of it, and where every number comes from. */
  realLengthM: number;
  scale: number;
  source: string;
  assumed: string;
}

/**
 * The mole runs across the harbour, where the game has 132 m between the shore and the breakwater for 600 real ones. At
 * LENGTH_SCALE it would shut the harbour, so it is shorter still, and the ships' way in, past its end, keeps its true share.
 */
const MOLE_SCALE = 0.165;
const MOLE_LINE: readonly [number, number][] = [[107, -120], [185, -100]];

/** A line beside another one: from and to in metres along it, `offM` to its right (south of the mole). */
function beside(line: readonly [number, number][], fromM: number, toM: number, offM: number): readonly [number, number][] {
  const [[x0, z0], [x1, z1]] = [line[0], line[line.length - 1]];
  const length = Math.hypot(x1 - x0, z1 - z0);
  const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length];
  return [fromM, toM].map((m): [number, number] => [x0 + dx * m - dz * offM, z0 + dz * m + dx * offM]);
}

/** Holmes Wharf along the inner side of the mole, in metres from the shore along the mole (H-114, H-116). */
export const HOLMES_WHARF = {
  /** It widens from nothing to its full width between the first two, and ends short of the end of the mole. */
  fromM: 21,
  fullFromM: 35,
  toM: 73,
  /** Its inner edge, from the middle of the mole. */
  innerM: 2.1,
  widthM: 8,
  pileEveryM: 4.8,
  /** The wharf shed and the flagstaff of 1908 (H-116): on record, their look is not. */
  shed: { atM: 52, lengthM: 11, widthM: 4.6, wallM: 2.9, ridgeM: 4.3 },
  flagstaff: { atM: 70, heightM: 9.5 },
} as const;

/** The rough stone of the mole: weathered blocks, most of them knee to waist high, heaped on rubble (photograph 102382). */
export const MOLE_STONE = { smallM: 0.6, largeM: 1.35, everyM: 0.95 } as const;

export const HARBOUR_WORKS: readonly HarbourWork[] = [
  {
    id: 'breakwater',
    label: 'Breakwater',
    line: [[246, 78], [239, -119]],
    topWidthM: 7,
    batter: 0.08,
    topY: 1.5,
    realLengthM: 564,
    scale: LENGTH_SCALE,
    source: 'H-114 (line, a little west of north), H-115 (concrete, flat top about 2 m above the highest tides, rails along it)',
    assumed: 'Width 7 m, between the real 11 m and its scaled 3.9 m. No parapet: none is recorded for 1914.',
  },
  {
    id: 'north-mole',
    label: 'North Mole',
    line: MOLE_LINE,
    topWidthM: 4.2,
    batter: 1.15,
    topY: 1.15,
    realLengthM: 490,
    scale: MOLE_SCALE,
    source: 'H-114 (line, east-south-east), H-116 (rough stone, finished 1884, one track on sleepers between boulders, 102382)',
    assumed: 'Width of the top, read off the photograph by the length of the sleepers.',
  },
  {
    id: 'holmes-wharf',
    label: 'Holmes Wharf',
    line: beside(MOLE_LINE, HOLMES_WHARF.fromM, HOLMES_WHARF.toM, HOLMES_WHARF.innerM + HOLMES_WHARF.widthM / 2),
    topWidthM: HOLMES_WHARF.widthM,
    batter: 0,
    topY: 1.15,
    realLengthM: 315,
    scale: MOLE_SCALE,
    source: 'H-114 (place and outline, read off the plan of July 1914 to about 15 m), H-116 (built 1906-07; shed and flagstaff 1908)',
    assumed: 'Timber deck and piles, and the look of the shed. Left out: the shelter of 1909 and the sidings on the wharf.',
  },
];

/** The light at the end of the breakwater: the lattice tower of March 1911 (H-115). */
export const BREAKWATER_LIGHT = {
  heightM: 7.9,
  footM: 2.4,
  headM: 0.9,
  tiers: 4,
  /** How far in from the end it stands. */
  insetM: 4.5,
  assumed: 'Plan and bracing of the lattice, pale paint, and the colour of the light.',
} as const;

/**
 * The end of Cape Wanbrow above the root of the breakwater. In 1914 the south shore curved out below a steep hillside, dark
 * with scrub above and cut back to bare rock below, with a gravel quay and rails at its foot; its ridge comes down to the
 * root of the breakwater (H-114, H-118, photograph 102941). The game's shore is straight, so this headland stands in for
 * that shore: a licence in its place. It stays low next to the town shore, because the road over the cape looks out across
 * it to the wharf and the light. Nobody can get to it.
 */
export const CAPE_FOOT = {
  /** x, then z of its north edge, of the foot of the slope, of the ridge, of its south edge; then the height of the ridge. */
  sections: [
    [106, 66, 78, 114, 136, 6.0],
    [122, 68, 80, 116, 140, 7.0],
    [138, 71, 83, 118, 146, 10.5],
    [154, 72, 83, 119, 152, 17.0],
    [170, 71, 82, 118, 154, 22.0],
    [186, 72, 82, 115, 152, 23.0],
    [202, 74, 83, 111, 146, 19.5],
    [218, 74, 83, 106, 136, 13.5],
    [232, 73, 83, 99, 122, 7.5],
    [244, 74, 83, 94, 110, 3.6],
    [251, 74, 82, 90, 98, 1.8],
  ] as readonly (readonly [number, number, number, number, number, number])[],
  quayY: 1.25,
  /** How far up the slope the bare rock reaches, as a share of the ridge's height. */
  rockShare: 0.5,
  source: 'H-114, H-118 (gravel quay with rails at the foot of the cape), 102941 (outline, scrub over cut rock)',
} as const;

/** Kinds of shore, each a cross-section from the road to under the sea: x, then height where the land behind it is at 1 m. */
export const SHORE_PROFILES = {
  /** Broken stone tipped along the edge of the reclaimed land, heaped a little at the top (H-118, photograph 102695). */
  stone: [[101.8, 1.05], [102.6, 1.12], [103.2, 1.38], [104.1, 1.12], [105.6, -0.2], [107.2, -1.55], [108.2, -2.4]],
  /** Open shingle: a storm bank, then a long slope into the water (H-118, photographs 102941 and 102382). */
  beach: [[101.8, 1.05], [102.6, 1.36], [103.6, 1.42], [105.4, 0.45], [108, -0.85], [111, -1.6], [115, -2.4]],
  /** Level gravel up to a stone face: beside the wharf mouth, and where the mole's track leaves the land. */
  wharfHead: [[101.8, 1.05], [102.6, 1.05], [103.2, 1.05], [106.4, 1.05], [106.9, 1.0], [107.5, -0.6], [108.2, -2.4]],
  moleRoot: [[101.8, 1.05], [102.6, 1.13], [103.2, 1.17], [106.4, 1.19], [107.4, 1.0], [108.6, -0.6], [109.8, -2.4]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;
export type ShoreKind = keyof typeof SHORE_PROFILES;

/**
 * C-192: the town shore of 1914, north to south. It replaces a smooth stone promenade: the sea wall with its footpath and
 * handrails came from 1916 on (H-118). The line of the shore is the game's own, straight, at x 102 to 107.
 */
export const HARBOUR_SHORE = {
  xFrom: 101.8,
  /** East of this the ground counts as sea (terrain.ts). */
  xTo: 107,
  stretches: [
    { kind: 'beach', zMin: -256, zMax: -128 },
    { kind: 'moleRoot', zMin: -128, zMax: -113 },
    { kind: 'stone', zMin: -113, zMax: -12 },
    { kind: 'wharfHead', zMin: -12, zMax: -7.2 },
    { kind: 'wharfHead', zMin: 7.2, zMax: 12 },
    { kind: 'stone', zMin: 12, zMax: 64 },
  ] as readonly { kind: ShoreKind; zMin: number; zMax: number }[],
  /** Two neighbouring kinds pass into each other over this many metres. */
  blendM: 4,
  source: 'H-118 (beach north of the mole, no wall; reclaimed land with a rough stone edge; gravel, no paving, path or railing)',
  assumed: 'The slope of the stone and of the shingle, read off the photographs.',
} as const;

function profileAt(kind: ShoreKind, x: number): number {
  const P: readonly (readonly [number, number])[] = SHORE_PROFILES[kind];
  let i = 1;
  while (i < P.length - 1 && x > P[i][0]) i++;
  const t = Math.min(1, Math.max(0, (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0])));
  return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t;
}

/** The stretch of shore at z, or null: the wharf mouth, and the cape to the south. */
export function shoreStretchAt(z: number) {
  return HARBOUR_SHORE.stretches.find((s) => z >= s.zMin && z <= s.zMax) ?? null;
}

/** Height of the shore at a place, where the land behind it stands at `landY`. Null where there is no shore. */
export function shoreHeight(x: number, z: number, landY: number): number | null {
  const here = shoreStretchAt(z);
  if (!here || x < HARBOUR_SHORE.xFrom) return null;
  const half = HARBOUR_SHORE.blendM / 2;
  let y = profileAt(here.kind, x);
  for (const other of HARBOUR_SHORE.stretches) {
    if (other === here) continue;
    const away = other.zMax === here.zMin ? z - here.zMin : other.zMin === here.zMax ? here.zMax - z : half;
    if (away < half) y += (profileAt(other.kind, x) - y) * 0.5 * (1 - away / half);
  }
  // Where the land behind is higher, the rise runs out before the water.
  const t = Math.min(1, Math.max(0, (x - HARBOUR_SHORE.xFrom) / 5));
  return y + (landY - 1) * (1 - t * t * (3 - 2 * t));
}

export function lineLength(line: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (let i = 1; i < line.length; i++) sum += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return sum;
}

export function harbourWork(id: HarbourWork['id']): HarbourWork {
  return HARBOUR_WORKS.find((w) => w.id === id)!;
}
