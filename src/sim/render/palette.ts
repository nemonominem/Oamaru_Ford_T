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
  | 'render.fawn'
  // C-122: shop veranda joinery, iron and the fascia board (painted timber and iron, not stone).
  | 'joinery.green'
  | 'joinery.red'
  | 'iron.galvanised'
  | 'iron.redOxide'
  | 'sign.fascia';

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
  // C-122 painted timber and iron. `courseM` is unused for flat tokens but kept in range for the rule test.
  'joinery.green': {
    color: 0x213c2b,
    roughness: 0.58,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Dark green joinery: shopfront frames, stallboards, veranda posts and fascia boards.',
  },
  'joinery.red': {
    color: 0x62231d,
    roughness: 0.58,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Dark red joinery, the other half of the Edwardian scheme (doors and sashes dark red).',
  },
  'iron.galvanised': {
    color: 0x8e918f,
    roughness: 0.7,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Unpainted corrugated iron: veranda and shop roofs.',
  },
  'iron.redOxide': {
    color: 0x7c3a2f,
    roughness: 0.7,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-031'],
    note: 'Red-oxide corrugated iron: the painted alternative for veranda roofs.',
  },
  'sign.fascia': {
    color: 0xffffff,
    roughness: 0.62,
    canvas: 'none',
    bumpScale: 0,
    courseM: ASHLAR_COURSE_M,
    sources: ['H-039', 'H-031'],
    note: 'Painted fascia signboard; white so the shared sign atlas shows its own paint (getWithMap).',
  },
};

/**
 * Signwriting paint for fascia boards (C-122): gilt or cream letters on the joinery colour (H-031, H-039).
 * The atlas canvas takes its ground colour from the joinery tokens and its letters from here.
 */
export const SIGNWRITING = {
  gilt: 0xd8b766,
  cream: 0xefe4c8,
  /** Drop shadow under the gilt (signwriters' shading), drawn at `shadowAlpha`. */
  shadow: 0x000000,
  shadowAlpha: 0.45,
  sources: ['H-039'] as TokenSource[],
} as const;

/** sRGB hex to a CSS colour string, for canvases drawn from palette values. */
export function hexToCss(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0');
}

export const MATERIAL_TOKENS = Object.keys(PALETTE) as MaterialToken[];

// ---------------------------------------------------------------------------------------------
// Ground surfaces (C-116 part 2). A surface token is a tint and roughness laid over a ground canvas
// that the builder supplies (textures.ts draws the grain, ruts and dung); the token decides how
// light the surface reads, so the albedo lives here and not in the canvas.
//
// Albedo rule: a horizontal road takes the full sun, walls take it at a slant. Compacted pale
// limestone shingle reads light fawn in the 1910-1914 street photographs, never white
// (H-039, MOOD.md §2.0b road references). Target linear albedo 0.24-0.34 for the shingle.

export type SurfaceToken = 'road.shingle' | 'road.channel';

export interface SurfaceEntry {
  /** Tint (sRGB hex) multiplied over the builder's canvas. */
  tint: number;
  roughness: number;
  /** Mean colour of the canvas this token is laid over (sRGB hex), measured from the canvas as drawn. */
  canvasMean: number;
  /** Where the canvas comes from, so a change there re-measures `canvasMean`. */
  canvasFrom: string;
  /** Draw order against the road below it (polygon offset factor and units). */
  layer: number;
  sources: TokenSource[];
  note: string;
}

export const SURFACE_PALETTE: Record<SurfaceToken, SurfaceEntry> = {
  'road.shingle': {
    tint: 0xc6c3bc,
    roughness: 0.95,
    // textures.ts §8b gradient #b5a88e..#cbc0a8 plus grit flecks: mean about rgb(197,185,163).
    canvasMean: 0xc5b9a3,
    canvasFrom: 'textures.ts 8b thamesTyneMacadam',
    layer: -1,
    sources: ['H-039'],
    note: 'Thames and Tyne carriageway: pale rutted limestone shingle, light fawn in sun, not white.',
  },
  'road.channel': {
    tint: 0xf0ede6,
    roughness: 0.84,
    // textures.ts §8c: dark setts #5d574f base, setts about rgb(116,112,105).
    canvasMean: 0x6e6a63,
    canvasFrom: 'textures.ts 8c gutterChannel',
    layer: -2,
    sources: ['H-039'],
    note: 'Stone kerb channel beside the footpath: grey setts, darker than the carriageway.',
  },
};

export const SURFACE_TOKENS = Object.keys(SURFACE_PALETTE) as SurfaceToken[];

/** sRGB 0-255 channel to linear 0-1 (the same transfer three.js uses for hex colours). */
export function srgbToLinear(c255: number): number {
  const c = c255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Mean linear albedo of a surface token over its canvas (tint x canvas, luminance-weighted). */
export function surfaceAlbedo(token: SurfaceToken): number {
  const e = SURFACE_PALETTE[token];
  const ch = (hex: number, shift: number) => srgbToLinear((hex >> shift) & 255);
  const r = ch(e.tint, 16) * ch(e.canvasMean, 16);
  const g = ch(e.tint, 8) * ch(e.canvasMean, 8);
  const b = ch(e.tint, 0) * ch(e.canvasMean, 0);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The C-116 proof-of-concept block: Thames Street north of the Post Office, both sides (Bank of NSW block). */
export const OVERHAUL_POC_BLOCK = { xMin: -132, xMax: -74, zMin: -70, zMax: -10 } as const;

export function isInOverhaulPocBlock(x: number, z: number): boolean {
  const b = OVERHAUL_POC_BLOCK;
  return x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax;
}
