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

export function lineLength(line: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (let i = 1; i < line.length; i++) sum += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  return sum;
}

export function harbourWork(id: HarbourWork['id']): HarbourWork {
  return HARBOUR_WORKS.find((w) => w.id === id)!;
}
