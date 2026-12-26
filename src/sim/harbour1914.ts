/**
 * C-187: the harbour works of 1914, one table in plain numbers (no three.js here). The drawing (harbourModel.ts) and the
 * small map (MinimapOverlay.tsx) read the same rows; a new part is a new row.
 *
 * Scale. Lengths along the works are LENGTH_SCALE of the real ones, the ratio Sumpter Wharf has in the game (65 m for
 * 170 to 200 m, H-114). Heights, and whatever a man stands beside, are full size. Widths lie in between and say so.
 * Axes: x east, z south, metres. The sea stands at y -1.3 (HARBOUR_WATER_SURFACE_Y), the quay at about y 1.
 */
export const LENGTH_SCALE = 0.35;

export interface HarbourWork {
  id: 'breakwater';
  label: string;
  /** Centre line from the shore outwards. */
  line: readonly [number, number][];
  /** Width of its flat top, and how far each side leans out per metre down. */
  topWidthM: number;
  batter: number;
  topY: number;
  /** Real length in metres, and where every number comes from. */
  realLengthM: number;
  source: string;
  assumed: string;
}

export const HARBOUR_WORKS: readonly HarbourWork[] = [
  {
    id: 'breakwater',
    label: 'Breakwater',
    line: [[246, 78], [239, -119]],
    topWidthM: 7,
    batter: 0.08,
    topY: 1.5,
    realLengthM: 564,
    source: 'H-114 (line, a little west of north), H-115 (concrete, flat top about 2 m above the highest tides, rails along it)',
    assumed: 'Width 7 m, between the real 11 m and its scaled 3.9 m. No parapet: none is recorded for 1914.',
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
 * The rocky foot of the cape, from the town shore out to the breakwater's root. In 1914 the south shore curved out below
 * the cliff with a gravel quay and rails at its foot (H-114, H-118). The game's shore is straight, so this spur stands in
 * for that shore: a licence in its shape. Nobody can get to it. The quay runs along its north side, the cape rises behind.
 */
export const CAPE_FOOT = {
  /** x, then z of its north edge, of the foot of the slope, of the crest, of its south edge; then the height of the crest. */
  sections: [
    [106, 66, 78, 112, 134, 6.0],
    [124, 69, 81, 108, 130, 6.6],
    [146, 72, 84, 107, 126, 6.2],
    [170, 71, 83, 104, 121, 5.4],
    [194, 73, 84, 102, 116, 4.6],
    [216, 74, 84, 99, 111, 3.6],
    [236, 73, 84, 96, 105, 2.6],
    [251, 74, 82, 91, 98, 1.8],
  ] as readonly (readonly [number, number, number, number, number, number])[],
  quayY: 1.25,
  source: 'H-114, H-118: gravel quay with rails at the foot of the cape',
} as const;

export function lineLength(line: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (let i = 1; i < line.length; i++) sum += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return sum;
}

export function harbourWork(id: HarbourWork['id']): HarbourWork {
  return HARBOUR_WORKS.find((w) => w.id === id)!;
}
