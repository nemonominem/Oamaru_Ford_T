import type { FieldKind } from '../countryside';
import { GRASS_PALETTE, GROUND_CANVASES, type GrassPaint, srgbToLinear } from './palette';

// C-174: the one source of the grass colour. Plain numbers, no three.js and no DOM.
//
//   GRASS_PALETTE (palette.ts)   what each grass looks like by daylight, as a finished colour
//        ├─ townGrass()          the detailed ground: green in the hollows, dry on the slopes, long and in seed along the fences,
//        │                       trodden to `verge` where it is worn
//        ├─ fieldGrass()         the far paddocks: pasture, stubble, rough; they start as townGrass() at the seam
//        ├─ hillGardens.ts       the lawns (no picture under them, so they take the colour as it is)
//        └─ oamaruWorld.ts       the tussock clumps
//
// The ground is drawn as picture x vertex colour. A picture has a colour too, so a palette colour put straight into the vertices is
// darkened twice: that made the grass nearly black (reflecting 2% of the light where real grass gives back 10 to 20%).
// groundTint() divides the picture's own mean out, so what is seen is the palette colour, and the picture adds only its grain.

export type Rgb = [number, number, number];

const linear = (hex: number): Rgb => [srgbToLinear((hex >> 16) & 255), srgbToLinear((hex >> 8) & 255), srgbToLinear(hex & 255)];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const paint = (name: GrassPaint): Rgb => linear(GRASS_PALETTE[name].color);
const step = (from: number, to: number, v: number): number => Math.max(0, Math.min(1, (v - from) / (to - from)));

/** Soft patches about `sizeM` across, 0 to 1, always the same at the same place. */
export function patches(x: number, z: number, sizeM: number, seed: number): number {
  const [u, v] = [x / sizeM, z / sizeM];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  const at = (a: number, b: number): number => {
    const n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const soft = (t: number): number => t * t * (3 - 2 * t);
  const [s, t] = [soft(u - i), soft(v - k)];
  return (at(i, k) * (1 - s) + at(i + 1, k) * s) * (1 - t) + (at(i, k + 1) * (1 - s) + at(i + 1, k + 1) * s) * t;
}

/** The vertex colour that makes the ground come out in `seen` (linear) over one of its pictures. */
export function groundTint(seen: Rgb, canvas: keyof typeof GROUND_CANVASES): Rgb {
  const m = linear(GROUND_CANVASES[canvas].mean);
  return [seen[0] / m[0], seen[1] / m[1], seen[2] / m[2]];
}

/** What the lie of the land does to the grass at a place: `grassSite()` in countryside.ts reads it from the ground and the fences. */
export interface GrassSite {
  /** Rise over run. Slopes shed the rain and dry out first; flats and hollows keep it. */
  slope: number;
  /** 0 to 1: the foot of a fence, where neither stock nor scythe reaches and the grass stands long and goes to seed. */
  long: number;
}

/** From this slope on the grass is drying, and from the second it is as dry as patches of it get. */
const DRYING_SLOPE = [0.03, 0.14] as const;

/** How dry the grass is, 0 (green) to 1 (straw): its slope, and broad patches with smaller ones in them. */
function dryness(x: number, z: number, site: GrassSite): number {
  const patch = 0.6 * patches(x, z, 34, 11) + 0.4 * patches(x, z, 9, 12);
  return step(0.35, 1.05, patch + 0.45 * step(...DRYING_SLOPE, site.slope));
}

/** Vertex colour (linear) of the detailed ground's grass. `worn` is the share of the bare-earth picture there, as in the shader. */
export function townGrass(x: number, z: number, site: GrassSite, worn = 0): Rgb {
  const grazed = mix(paint('pasture'), paint('dry'), dryness(x, z, site));
  // Seed heads stand in uneven tussocks along a fence, not in a ribbon.
  const seen = mix(grazed, paint('seedHeads'), site.long * step(0.1, 0.5, patches(x, z, 5, 13)));
  const grass = groundTint(seen, 'grass');
  return worn > 0 ? mix(grass, groundTint(paint('verge'), 'worn'), Math.min(1, worn)) : grass;
}

/** Vertex colour of a paddock beyond the town. `own` is 0 at the detailed ground's edge (the town's grass) and 1 in the open. */
export function fieldGrass(kind: Exclude<FieldKind, 'road'>, x: number, z: number, site: GrassSite, own: number): Rgb {
  if (kind === 'pasture' || own <= 0) return townGrass(x, z, site);
  const field = mix(paint(kind), paint('dry'), 0.35 * dryness(x, z, site));
  return mix(townGrass(x, z, site), groundTint(field, 'grass'), Math.min(1, own));
}

/** The grain of the grass picture: near-white, because its colour comes from the palette. One pixel is about 3 cm of ground. */
export const GRASS_GRAIN = { size: 512, base: [214, 214, 206], blades: 34000, bladeW: 1, bladeH: [1, 4], alpha: 0.5 } as const;

/** Draws the grain. `rand` gives 0 to 1. Blades are lighter and darker than the base, some straw, some green. */
export function drawGrassGrain(ctx: { fillStyle: unknown; fillRect(x: number, y: number, w: number, h: number): void }, rand: () => number): void {
  const G = GRASS_GRAIN;
  ctx.fillStyle = `rgb(${G.base.join(',')})`;
  ctx.fillRect(0, 0, G.size, G.size);
  for (let i = 0; i < G.blades; i++) {
    const x = Math.floor(rand() * G.size);
    const y = Math.floor(rand() * G.size);
    const v = 168 + Math.floor(rand() * 82);
    const straw = Math.floor(rand() * 24) - 12;
    ctx.fillStyle = `rgba(${Math.min(255, v + straw)},${v},${v - 14},${G.alpha})`;
    ctx.fillRect(x, y, G.bladeW, G.bladeH[0] + Math.floor(rand() * (G.bladeH[1] - G.bladeH[0] + 1)));
  }
}
