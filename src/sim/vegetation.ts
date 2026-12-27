/**
 * Trees, shrubs and the shade they throw, as data (docs/TECHNICAL.md §4.5). The tables and the rules on them:
 *
 *   PLANT_KINDS     what a kind of plant is: its pictures by season, its height, its crown, what a source supports.
 *   STREET_TREES    the young trees in white guards, one row a tree, each with the day it was planted: before it, nothing stands there.
 *   PLANTED_PLOTS   fenced ground planted up: where, by whom, with what, how close.
 *   SINGLE_TREES    trees standing by themselves, and SHELTER_BELTS, the two rows a train goes behind.
 *
 * Who reads it: render/vegetationMesh.ts draws all of it, terrain.ts takes the guards and the plots as solid things, so
 * what is hit is what is seen. A new tree is a row here; a new kind is a row here and a picture in
 * tools/assets/foliage/build_atlas.py. Sources are in HISTORY.md (H-068, H-088 to H-091).
 *
 * Rules, held by tests/vegetation.test.mjs: nothing stands in a road, on a railway, in water, in a building or on a
 * footpath, the guarded street trees excepted; a street the sources show or leave bare has no street tree; leaf and
 * planting follow the calendar (leafState(), stands()); shade lies on the ground, away from the sun, and not where the shadow map already throws a real shadow.
 *
 * Plain numbers: no DOM, no three.js, no import of terrain.ts (which imports this).
 */
import { THAMES_CENTRE_X, THAMES_CROSSING, THAMES_TREE_ROW, fromFront } from './thamesStreet';
import { FOLIAGE_CELLS, type FoliagePicture } from './foliageCells';

// ---------------------------------------------------------------- kinds

export type LeafState = 'leaf' | 'autumn' | 'bare';

/** Days of the year (1 to 365) on which a tree that sheds its leaves changes. Southern seasons. */
export interface LeafCalendar {
  /** In full leaf from this day. */
  outDay: number;
  turnDay: number;
  bareDay: number;
}

export interface PlantKind {
  /** One picture for an evergreen, three for a tree that sheds. */
  pictures: { leaf: FoliagePicture } | Record<LeafState, FoliagePicture>;
  calendar?: LeafCalendar;
  /** Shortest and tallest, metres. */
  heightM: readonly [number, number];
  /** The part that throws the shade, as shares of the height: half its width, its lower and its upper end. */
  crown: { halfWidth: number; from: number; to: number };
  sourced: string;
  assumed: string;
}

/** October to early April in leaf, yellow to late May, bare in winter. */
const SHEDS: LeafCalendar = { outDay: 278, turnDay: 100, bareDay: 146 };

export const PLANT_KINDS = {
  'young-plane': {
    pictures: { leaf: 'plane-leaf', autumn: 'plane-autumn', bare: 'plane-bare' },
    calendar: SHEDS,
    heightM: [3.1, 3.9],
    crown: { halfWidth: 0.16, from: 0.53, to: 0.98 },
    sourced: 'H-068: plane trees in white guards in Thames Street, planted in June 1914; bare in a picture printed on 23 July 1914.',
    assumed: 'Height (nursery trees a few months planted); the days on which the leaf changes.',
  },
  pine: {
    pictures: { leaf: 'pine' },
    heightM: [8, 11.5],
    crown: { halfWidth: 0.29, from: 0.16, to: 0.98 },
    sourced: 'H-088: Pinus insignis among the trees planted on Arbor Day 1895; pines in the borough plantations in 1891.',
    assumed: 'Height after about twenty years on a windy cape.',
  },
  macrocarpa: {
    pictures: { leaf: 'macrocarpa' },
    heightM: [4.3, 5.8],
    crown: { halfWidth: 0.6, from: 0.2, to: 0.96 },
    sourced: 'H-088: Cupressus macrocarpa among the trees planted on Arbor Day 1895.',
    assumed: 'Height; bent by the wind (MOOD.md 2.0b).',
  },
  cypress: {
    pictures: { leaf: 'cypress' },
    heightM: [5.5, 8.5],
    crown: { halfWidth: 0.2, from: 0.03, to: 1 },
    sourced: "H-088: Cupressus lawsoniana among the trees planted on Arbor Day 1895.",
    assumed: 'Height.',
  },
  broadleaf: {
    pictures: { leaf: 'broadleaf-leaf', autumn: 'broadleaf-autumn', bare: 'broadleaf-bare' },
    calendar: SHEDS,
    heightM: [5, 7.5],
    crown: { halfWidth: 0.44, from: 0.24, to: 0.98 },
    sourced: 'H-088: oak, ash, elm and sycamore among the trees planted on Arbor Day 1895.',
    assumed: 'One picture stands for all four; height.',
  },
  'cabbage-tree': {
    pictures: { leaf: 'cabbage-tree' },
    heightM: [4.8, 6.8],
    crown: { halfWidth: 0.2, from: 0.48, to: 0.98 },
    sourced: 'H-089: cabbage trees in the borough plantations in 1891.',
    assumed: 'Height.',
  },
  'native-shrubs': {
    pictures: { leaf: 'native-shrubs' },
    heightM: [1.5, 2.3],
    crown: { halfWidth: 0.8, from: 0, to: 0.95 },
    sourced: 'H-090: the bank below Itchen Street planted with 82 varieties of native shrubs by August 1910.',
    assumed: 'Which shrubs; their size after four years or more.',
  },
  flax: {
    pictures: { leaf: 'flax' },
    heightM: [1.2, 1.8],
    crown: { halfWidth: 0.6, from: 0, to: 0.8 },
    sourced: 'H-090, as native-shrubs.',
    assumed: 'That flax was one of the 82.',
  },
} as const satisfies Record<string, PlantKind>;

export type PlantKindId = keyof typeof PLANT_KINDS;

/** What a kind wears on a day of the year. */
export function leafState(kind: PlantKindId, dayOfYear: number): LeafState {
  const { calendar } = PLANT_KINDS[kind] as PlantKind;
  if (!calendar) return 'leaf';
  if (dayOfYear >= calendar.outDay || dayOfYear < calendar.turnDay) return 'leaf';
  return dayOfYear < calendar.bareDay ? 'autumn' : 'bare';
}

export function pictureOf(kind: PlantKindId, state: LeafState): FoliagePicture {
  const p = PLANT_KINDS[kind].pictures as Partial<Record<LeafState, FoliagePicture>> & { leaf: FoliagePicture };
  return p[state] ?? p.leaf;
}

/** How dark a tree's patch is, as a share of a full crown's: fewer leaves in autumn, twigs only in winter. */
export const CROWN_DENSITY: Record<LeafState, number> = { leaf: 1, autumn: 0.75, bare: 0.18 };

/**
 * Metres of a card for a plant one metre tall, from its foot: left, right, bottom, top. It covers the whole cell of its picture.
 * All seasons take their scale from the picture in leaf, so a tree does not grow when its leaves fall.
 */
export function cardExtent(kind: PlantKindId, state: LeafState): { left: number; right: number; bottom: number; top: number } {
  const c = FOLIAGE_CELLS[pictureOf(kind, state)];
  const inLeaf = FOLIAGE_CELLS[pictureOf(kind, 'leaf')].seen;
  const perPx = 1 / (inLeaf[3] - inLeaf[1]);
  return { left: -c.foot * perPx, right: (c.w - c.foot) * perPx, bottom: (c.seen[3] - c.h) * perPx, top: c.seen[3] * perPx };
}

// ---------------------------------------------------------------- places

export interface Plant {
  kind: PlantKindId;
  x: number;
  z: number;
  heightM: number;
  /** Width against its picture's; negative: the picture is mirrored. So two of a kind side by side are not twins. */
  wide: number;
  /** Plants near each other, drawn as one piece and left out as one when out of view. */
  site: string;
  /** Planted in the course of 1914, on this day of the year. Left out: there all year. */
  plantedDay?: number;
}

/** Whether a thing of the tables is there on a day of 1914: the one rule for what is drawn, what throws shade and what is solid. */
export function stands(thing: { plantedDay?: number }, dayOfYear: number): boolean {
  return thing.plantedDay === undefined || dayOfYear >= thing.plantedDay;
}

/** Small fixed differences from place to place, 0 to 1: the same every time. */
function chance(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}
/** Up to an eighth wider or narrower, about every other one mirrored: fixed by the place, so it never changes. */
function widthAt(x: number, z: number): number {
  const rand = chance(Math.round(x * 10) * 8191 + Math.round(z * 10));
  return (0.88 + 0.24 * rand()) * (rand() < 0.5 ? 1 : -1);
}

const between = ([lo, hi]: readonly [number, number], t: number) => lo + (hi - lo) * t;

/**
 * The guarded trees (H-068): two rows down the middle of the roadway, 6.6 m apart, as measured on a photograph of about 1920 that looks
 * north from the Post Office (REF-059, H-154), with the traffic on either side (THAMES_AVENUE in roadIslands.ts). They run from the south
 * end past the Post Office and on north, because in June 1914 lamps were asked for "between the trees" from the Post Office to Ribble
 * Street (H-064). Assumed: the distance from tree to tree (7 to 8 m on the photograph, whose lens is not known), and that the rows were
 * open at the street corners and the railway.
 * Harbour Street had such trees in the game until 25 Dec 2026: no source shows a tree there.
 */
/**
 * Sat 27 June 1914, the day after the Borough Council kept its decision to plant by a majority of one (H-068). Sourced: planting had
 * begun without leave, "had not, however, proceeded far" when the Mayor stopped it in the week before, and two lines stood by 23 July.
 * Assumed: that the whole avenue stands from that one morning. No source read gives the days of planting, and the few trees that were in
 * before the vote are left out. Gilles, 25 Dec 2026: "Only from June 1914".
 */
export const THAMES_STREET_PLANTED_DAY = 178;
/** From tree to tree along a row. */
export const STREET_TREE_STEP_M = 7.5;
/** The stretches with trees: first and last tree on z. Open between them: the wharf road's end, Itchen Street, the railway. */
export const STREET_TREE_STRETCHES: readonly { site: string; from: number; to: number }[] = [
  { site: 'thames-north', from: -119, to: -111.5 },
  { site: 'thames-north', from: -96.5, to: -81.5 },
  // One pair alone, then the crossing (THAMES_CROSSING).
  { site: 'thames-lane', from: THAMES_CROSSING.z - THAMES_CROSSING.gapM / 2, to: THAMES_CROSSING.z - THAMES_CROSSING.gapM / 2 },
  { site: 'thames-post-office', from: THAMES_CROSSING.z + THAMES_CROSSING.gapM / 2, to: -15 },
  { site: 'thames-south', from: 18, to: 100.5 },
];
export interface StreetTree {
  x: number;
  z: number;
  site: string;
  plantedDay: number;
}
export const STREET_TREES: readonly StreetTree[] = STREET_TREE_STRETCHES.flatMap(({ site, from, to }) =>
  Array.from({ length: Math.round((to - from) / STREET_TREE_STEP_M) + 1 }, (_, i) => from + i * STREET_TREE_STEP_M).flatMap((z) =>
    [-THAMES_TREE_ROW, THAMES_TREE_ROW].map((off) => ({ x: THAMES_CENTRE_X + off, z, site, plantedDay: THAMES_STREET_PLANTED_DAY }))
  )
);
/** The guard: four battens that lean in towards the top, with rails between (H-068). Metres. */
export const TREE_GUARD = { baseHalf: 0.34, topHalf: 0.22, heightM: 1.75, battenM: 0.06, railsAt: [0.62, 1.55], railM: 0.07, radius: 0.53 } as const;

export type PlotFence = 'post-and-wire' | 'white-rail';

export interface PlantedPlot {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  fence: PlotFence;
  /** Metres from one plant to the next. */
  spacingM: number;
  /** Shares of each kind; `edge` for the outermost row where it differs. */
  mix: Partial<Record<PlantKindId, number>>;
  edge?: Partial<Record<PlantKindId, number>>;
  sourced: string;
  assumed: string;
}

const ARBOR_DAY_MIX = { pine: 5, macrocarpa: 3, cypress: 2, broadleaf: 3 } as const;
const ARBOR_DAY_EDGE = { macrocarpa: 3, broadleaf: 4, cypress: 2, pine: 2 } as const;
const ARBOR_DAY =
  'H-088: the borough planted the Cape on Arbor Days from 1892 (three fenced plots of about half an acre, 1,597 trees) to 1896, when "all the ground that is available on the cape for tree-planting" was planted.';

/** Fenced ground, solid at its fence. */
export const PLANTED_PLOTS: readonly PlantedPlot[] = [
  {
    id: 'cape-plot', label: 'Arbor Day plantation', minX: -138, maxX: -92, minZ: 136, maxZ: 184,
    fence: 'post-and-wire', spacingM: 5.6, mix: ARBOR_DAY_MIX, edge: ARBOR_DAY_EDGE, sourced: ARBOR_DAY,
    assumed: 'Which part of the Cape; that the kinds named in 1895 were planted there; how many trees were left by 1914 (thinned to one in about 30 square metres).',
  },
  {
    id: 'cape-plot-east', label: 'Arbor Day plantation', minX: -90, maxX: -65, minZ: 134.5, maxZ: 150,
    fence: 'post-and-wire', spacingM: 4.2, mix: { cypress: 8, macrocarpa: 3 }, edge: { cypress: 5, macrocarpa: 3 }, sourced: ARBOR_DAY,
    assumed: 'The second of the three plots, a quarter of its size: no more room is left below the gardens (hillStreet.ts). It stands between Thames Street and the villas, which are not to be seen from there. No pines: in winter their shade would climb the bank under the villas. The third plot has no room beside the sheep and the signal station.',
  },
  {
    id: 'itchen-bank', label: 'Native shrubbery, Itchen Street', minX: -140, maxX: fromFront('west', 3), minZ: -98, maxZ: -80,
    fence: 'white-rail', spacingM: 2.7, mix: { 'native-shrubs': 7, flax: 3, 'cabbage-tree': 1 },
    sourced: 'H-090: "the unsightly bank which falls away from Itchen Street" planted with native shrubs, and the old eyesore called the Hump "neatly railed off", by August 1910.',
    assumed: 'Which end of Itchen Street; the ground is level here, not a bank; the rail is white like that of other public ground.',
  },
];
const PLOT_INSET_M = 1.7;

/** Trees by themselves. The game's earlier twenty, moved off the water, the boundary fence and the plots (25 Dec 2026). No source for any one of them. */
export const SINGLE_TREES: readonly { kind: PlantKindId; x: number; z: number }[] = [
  { kind: 'cabbage-tree', x: -188.3, z: -48 },
  { kind: 'macrocarpa', x: -178, z: 104 },
  { kind: 'cabbage-tree', x: -174, z: 134 },
  { kind: 'macrocarpa', x: -176, z: 152 },
  { kind: 'cabbage-tree', x: -170, z: 170 },
  { kind: 'macrocarpa', x: 83, z: 163 },
  { kind: 'macrocarpa', x: 80, z: 152 },
  { kind: 'macrocarpa', x: 70, z: 178 },
  { kind: 'macrocarpa', x: -12, z: 154 },
  { kind: 'macrocarpa', x: 24, z: 156 },
  { kind: 'cabbage-tree', x: 58, z: -112 },
  { kind: 'macrocarpa', x: 18, z: -114 },
  { kind: 'cabbage-tree', x: -55, z: -111 },
  { kind: 'macrocarpa', x: -46, z: -119 },
  { kind: 'cabbage-tree', x: 76, z: -118 },
  { kind: 'macrocarpa', x: -166, z: -82 },
];

/**
 * C-026: the two macrocarpa rows past the boundary fence where the main line leaves the map: what a train goes behind.
 * Our placement: North Otago was short of shelter belts (Oamaru Mail, 6 Sep 1912), so there are no others.
 */
const row = (from: number, step: number, n: number) => Array.from({ length: n }, (_, i) => from + step * i);
export const SHELTER_BELTS: readonly { site: string; places: readonly (readonly [number, number])[] }[] = [
  { site: 'belt-west', places: row(-98, 8, 11).map((z) => [-196.5, z] as const) },
  { site: 'belt-north', places: row(86, -8, 9).map((x) => [x, -184] as const) },
];

function pick(mix: Partial<Record<PlantKindId, number>>, t: number): PlantKindId {
  const list = Object.entries(mix) as [PlantKindId, number][];
  let left = t * list.reduce((sum, [, n]) => sum + n, 0);
  for (const [kind, n] of list) if ((left -= n) < 0) return kind;
  return list[list.length - 1][0];
}

/** A plot's plants: a grid of `spacingM`, each moved up to a third of it, none nearer the fence than PLOT_INSET_M. */
export function plotPlants(plot: PlantedPlot): Omit<Plant, 'wide'>[] {
  const rand = chance([...plot.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0);
  const nx = Math.floor((plot.maxX - plot.minX - 2 * PLOT_INSET_M) / plot.spacingM);
  const nz = Math.floor((plot.maxZ - plot.minZ - 2 * PLOT_INSET_M) / plot.spacingM);
  const [cx, cz] = [(plot.minX + plot.maxX) / 2, (plot.minZ + plot.maxZ) / 2];
  const out: Omit<Plant, 'wide'>[] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const outer = i === 0 || j === 0 || i === nx || j === nz;
      const kind = pick((outer && plot.edge) || plot.mix, rand());
      const off = () => (rand() - 0.5) * plot.spacingM * 0.66;
      const clampTo = (v: number, lo: number, hi: number) => Math.min(hi - PLOT_INSET_M, Math.max(lo + PLOT_INSET_M, v));
      out.push({
        kind,
        x: clampTo(cx + (i - nx / 2) * plot.spacingM + off(), plot.minX, plot.maxX),
        z: clampTo(cz + (j - nz / 2) * plot.spacingM + off(), plot.minZ, plot.maxZ),
        heightM: between(PLANT_KINDS[kind].heightM, rand()),
        site: plot.id,
      });
    }
  }
  return out;
}

let cached: readonly Plant[] | null = null;
/** Every plant of the game with its place and height. */
export function allPlants(): readonly Plant[] {
  if (cached) return cached;
  const rand = chance(1914);
  const at = (kind: PlantKindId, x: number, z: number, site: string): Omit<Plant, 'wide'> => ({ kind, x, z, site, heightM: between(PLANT_KINDS[kind].heightM, rand()) });
  cached = [
    ...STREET_TREES.map((t) => ({ ...at('young-plane', t.x, t.z, t.site), plantedDay: t.plantedDay })),
    ...PLANTED_PLOTS.flatMap(plotPlants),
    ...SINGLE_TREES.map((t) => at(t.kind, t.x, t.z, t.z > 80 ? (t.x < 0 && t.x > -100 ? 'cape-singles' : t.x > 0 ? 'cape-east' : 'severn-south') : t.x < -160 ? 'severn-north' : 'north')),
    ...SHELTER_BELTS.flatMap((b) => b.places.map(([x, z]) => at('macrocarpa', x, z, b.site))),
  ].map((p) => ({ ...p, wide: widthAt(p.x, p.z) }));
  return cached;
}

// ---------------------------------------------------------------- shade

/** Towards the sun, as a unit vector: east, up, south. */
export interface SunDirection {
  x: number;
  y: number;
  z: number;
}

export const SHADE = {
  /** How strong the patch is under full sun, and what it multiplies the ground by at strength 1 (red, green, blue as on screen). Together
   *  they give the step from sunlit road to the shade of the shadow map beside the car: 0.66, 0.75, 0.82, the sun gone and the sky left. */
  darkness: 0.42,
  tint: [0.19, 0.405, 0.57],
  /** Below the first height of the sun no patch is drawn, from the second on in full. Sine of the elevation: 5 and 14 degrees. */
  fadeSin: [0.087, 0.242],
  /** A patch is never drawn longer than for a sun at this height: past it, it would lie over half the town. */
  longestSin: 0.242,
  /** The soft disc of the atlas is half dark at this share of its half width, so a patch is drawn larger by as much. */
  softEdge: 0.68,
} as const;

/** 0 at night and at the horizon, 1 by day; `sunlight` (0 to 1) is what cloud and rain leave of the sun. */
export function shadeStrength(sun: SunDirection, sunlight: number): number {
  const [lo, hi] = SHADE.fadeSin;
  const t = Math.min(1, Math.max(0, (sun.y - lo) / (hi - lo)));
  // Under cloud the light comes from the whole sky and shade is lost faster than light.
  return SHADE.darkness * t * t * (3 - 2 * t) * Math.min(1, Math.max(0, (sunlight - 0.5) / 0.45));
}

/** A patch of shade on level ground: its middle, the way it is stretched (unit vector) and its half length and half width. */
export interface ShadePatch {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  halfLength: number;
  halfWidth: number;
}

/** How far a shadow reaches for each metre of height, and which way. */
function shadowReach(sun: SunDirection): { perM: number; dirX: number; dirZ: number } {
  const flat = Math.hypot(sun.x, sun.z);
  const up = Math.max(sun.y, SHADE.longestSin);
  return { perM: Math.sqrt(1 - up * up) / up, dirX: flat > 1e-6 ? -sun.x / flat : 1, dirZ: flat > 1e-6 ? -sun.z / flat : 0 };
}

/** The shade of a crown, taken as an egg shape standing on its trunk. */
export function crownShade(plant: Plant, sun: SunDirection): ShadePatch {
  const { crown } = PLANT_KINDS[plant.kind];
  const { perM, dirX, dirZ } = shadowReach(sun);
  const middle = ((crown.from + crown.to) / 2) * plant.heightM * perM;
  const half = ((crown.to - crown.from) / 2) * plant.heightM * perM;
  const halfWidth = crown.halfWidth * plant.heightM * Math.abs(plant.wide);
  return { x: plant.x + dirX * middle, z: plant.z + dirZ * middle, dirX, dirZ, halfLength: Math.hypot(halfWidth, half), halfWidth };
}

/** The shade of a young tree's stem and white guard, from its foot to the shade of its crown: without it the crown's lies loose on the road. */
export function guardShade(tree: { x: number; z: number }, sun: SunDirection): ShadePatch {
  const { perM, dirX, dirZ } = shadowReach(sun);
  const halfLength = (TREE_GUARD.heightM * perM) / 2;
  return { x: tree.x + dirX * halfLength, z: tree.z + dirZ * halfLength, dirX, dirZ, halfLength, halfWidth: (TREE_GUARD.baseHalf + TREE_GUARD.topHalf) / 2 };
}
/** How much sun the battens of a guard keep out. */
export const GUARD_DENSITY = 0.55;

const PLOT_SPACING = new Map(PLANTED_PLOTS.map((p) => [p.id, p.spacingM]));
/**
 * How strong a plant's patch is, 0 to 1. Patches of a planted plot lie over each other, several deep when the sun is low, and each
 * darkens what is under it. The sun can be kept out only once, so each is made weaker by as much as they overlap on average:
 * with m layers on a spot on average, a share 1 - e^-m of the ground is in shade.
 */
export function patchShare(plant: Plant, patch: ShadePatch, state: LeafState): number {
  const spacing = PLOT_SPACING.get(plant.site);
  const layers = spacing ? (Math.PI * patch.halfLength * patch.halfWidth) / spacing ** 2 : 0;
  return CROWN_DENSITY[state] * (layers > 0.01 ? (1 - Math.exp(-layers)) / layers : 1);
}

/** A verandah roof over a footpath: the wall it hangs on, the way it faces (one of the four winds) and how far it comes out. */
export interface VerandahRoof {
  /** Middle of the wall line. */
  x: number;
  z: number;
  /** Unit vector from the wall to the street. */
  outX: number;
  outZ: number;
  widthM: number;
  depthM: number;
  /** Underside above the footpath, at the middle of its depth. */
  heightM: number;
}

/** Widest piece of one verandah's shade, metres. A long roof is laid in pieces, so the edge of the shadow map cuts it within half of one. */
export const ROOF_PIECE_M = 3;
export function roofPieces(roof: VerandahRoof): VerandahRoof[] {
  const n = Math.ceil(roof.widthM / ROOF_PIECE_M);
  const widthM = roof.widthM / n;
  return Array.from({ length: n }, (_, i) => {
    const along = (i + 0.5) * widthM - roof.widthM / 2;
    return { ...roof, widthM, x: roof.x + Math.abs(roof.outZ) * along, z: roof.z + Math.abs(roof.outX) * along };
  });
}

/**
 * The shade of a verandah roof on the ground in front of its wall: the roof's outline moved away from the sun, less what
 * falls behind the wall. With the sun behind the wall the ground between the wall and that outline is in the building's own
 * shade, so the patch reaches back to the wall. Null when the sun stands so low in front that it all falls on the wall.
 */
export function verandahShade(roof: VerandahRoof, sun: SunDirection): ShadePatch | null {
  const { perM, dirX, dirZ } = shadowReach(sun);
  const off = roof.heightM * perM;
  const out = off * (dirX * roof.outX + dirZ * roof.outZ);
  const to = out + roof.depthM;
  if (to < 0.15) return null;
  const [alongX, alongZ] = [Math.abs(roof.outZ), Math.abs(roof.outX)];
  const along = off * (dirX * alongX + dirZ * alongZ);
  const mid = to / 2;
  return {
    x: roof.x + roof.outX * mid + alongX * along,
    z: roof.z + roof.outZ * mid + alongZ * along,
    dirX: roof.outX,
    dirZ: roof.outZ,
    halfLength: to / 2,
    halfWidth: roof.widthM / 2,
  };
}

/** The box the shadow map covers, seen from the sun: its middle on the ground and its half size, near and far reach. */
export interface ShadowBox {
  x: number;
  y: number;
  z: number;
  half: number;
  /** Metres from the middle towards the sun and away from it. */
  toSun: number;
  fromSun: number;
}

/** True where the shadow map throws the real shadow, so the patch is left out: no spot is shaded twice. */
export function inShadowBox(box: ShadowBox, sun: SunDirection, x: number, y: number, z: number): boolean {
  const [dx, dy, dz] = [x - box.x, y - box.y, z - box.z];
  const depth = dx * sun.x + dy * sun.y + dz * sun.z;
  if (depth > box.toSun || depth < -box.fromSun) return false;
  const flat = Math.hypot(sun.x, sun.z) || 1;
  const across = (dx * sun.z - dz * sun.x) / flat;
  const along = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - depth * depth - across * across));
  return Math.abs(across) < box.half && along < box.half;
}

/** Four corners of a patch as drawn, in order round it; the first two at its far end. */
export type PatchCorners = readonly [Corner, Corner, Corner, Corner];
type Corner = readonly [x: number, y: number, z: number];
/** Clear of the ground by this much, so it neither sinks in nor flickers. */
export const PATCH_LIFT_M = 0.02;

/**
 * Lays a patch on the ground: a flat piece through the ground at its corners, raised where the ground between them stands
 * higher (a kerb, the crown of a road), so no part of it is under the ground. `grow` makes room for a soft edge.
 */
export function layPatch(patch: ShadePatch, grow: number, ground: (x: number, z: number) => number): PatchCorners {
  const at = (u: number, v: number): [number, number] => {
    const l = u * patch.halfLength * grow;
    const w = v * patch.halfWidth * grow;
    return [patch.x + patch.dirX * l - patch.dirZ * w, patch.z + patch.dirZ * l + patch.dirX * w];
  };
  const corners = ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([u, v]) => at(u, v));
  const h = corners.map(([x, z]) => ground(x, z));
  let lift = 0;
  for (const u of [-1, -0.5, 0, 0.5, 1]) {
    for (const v of [-1, 0, 1]) {
      const [x, z] = at(u, v);
      const flat = ((1 + u) * ((1 + v) * h[0] + (1 - v) * h[1]) + (1 - u) * ((1 - v) * h[2] + (1 + v) * h[3])) / 4;
      lift = Math.max(lift, ground(x, z) - flat);
    }
  }
  return corners.map(([x, z], i): Corner => [x, h[i] + lift + PATCH_LIFT_M, z]) as unknown as PatchCorners;
}
