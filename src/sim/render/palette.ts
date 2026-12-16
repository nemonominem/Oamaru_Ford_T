// C-116 (plans/visuals/OVERHAUL.md §2.2): named colour and roughness tokens for the visual overhaul.
// World builders ask the material library for a token; they never pick a colour themselves.
// Every token names its source: an H- row of HISTORY.md, or "design" where no 1914 source exists
// (design tokens are listed in MOOD.md's gap list, never presented as fact).
//
// Pure data, no three.js and no DOM, so Node tests can import it.

export type MaterialToken =
  | 'whitestone.ashlar'
  | 'whitestone.weathered'
  | 'whitestone.rusticated'
  | 'whitestone.dressed'
  | 'render.cream'
  | 'render.darkCream'
  | 'render.fawn';

export type TokenSource = `H-${string}` | 'design';

export interface PaletteEntry {
  /** Albedo tint (sRGB hex) multiplied over the shared neutral stone canvas, or the flat colour when `canvas` is 'none'. */
  color: number;
  roughness: number;
  /** Which shared canvas carries the grain and joints. 'none' = flat dressed stone. */
  canvas: 'whitestone' | 'none';
  /** Relief of the joints and grain through the shared bump canvas. */
  bumpScale: number;
  /** Height of one stone course in metres (world-scaled UVs, so courses do not stretch with wall size). */
  courseM: number;
  sources: TokenSource[];
  note: string;
}

// Course height: Oamaru ashlar courses read at about 0.30-0.35 m in the 1910-1914 photographs
// (OVERHAUL.md §2.2); the exact figure is a design value.
const ASHLAR_COURSE_M = 0.33;

export const PALETTE: Record<MaterialToken, PaletteEntry> = {
  'whitestone.ashlar': {
    color: 0xece3cf,
    roughness: 0.88,
    canvas: 'whitestone',
    bumpScale: 0.035,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Pale warm cream Oamaru stone, fine grain, thin light joints; the default wall.',
  },
  'whitestone.weathered': {
    color: 0xe2d6bc,
    roughness: 0.93,
    canvas: 'whitestone',
    bumpScale: 0.045,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031', 'design'],
    note: 'Same stone, older and dustier: a little darker and warmer, never banded.',
  },
  'whitestone.rusticated': {
    color: 0xe4dac4,
    roughness: 0.9,
    canvas: 'whitestone',
    bumpScale: 0.09,
    courseM: 0.5,
    sources: ['H-031', 'design'],
    note: 'Base courses: larger blocks, deeper channelled joints.',
  },
  'whitestone.dressed': {
    color: 0xe9e0cb,
    roughness: 0.8,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Dressed trim: cornices, sills, columns. Smooth, same family as the ashlar.',
  },
  'render.cream': {
    color: 0xf4ecd9,
    roughness: 0.9,
    canvas: 'whitestone',
    bumpScale: 0.018,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Limewash or render in cream over the stone; joints faint through it.',
  },
  'render.darkCream': {
    color: 0xe6d8b8,
    roughness: 0.91,
    canvas: 'whitestone',
    bumpScale: 0.018,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Dark cream render; a tone of the same family, not a different material.',
  },
  'render.fawn': {
    color: 0xdcc8a4,
    roughness: 0.92,
    canvas: 'whitestone',
    bumpScale: 0.02,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Fawn render for working buildings.',
  },
};

export const MATERIAL_TOKENS = Object.keys(PALETTE) as MaterialToken[];

/** The C-116 proof-of-concept block: Thames Street north of the Post Office, both sides (Bank of NSW block). */
export const OVERHAUL_POC_BLOCK = { xMin: -132, xMax: -74, zMin: -70, zMax: -10 } as const;

export function isInOverhaulPocBlock(x: number, z: number): boolean {
  const b = OVERHAUL_POC_BLOCK;
  return x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax;
}
