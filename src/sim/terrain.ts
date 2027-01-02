import { TOWN } from './town';
import { CIRCUIT_1911, roads1911, walks1911 } from './town1911';
import { BANK_FORECOURT, GUTTER_FREE_END_M, HITCHING_RAIL, HITCHING_RAILS, NOW_GUTTER_RULE, THAMES_KERB, THAMES_KERBSIDE_1911_GUESS, THAMES_KERB_HALF, behindKerb, fromFront, sampleGutterRule, type GutterRule, type GutterSideRule, type GutterSpanRule, type ThamesSide } from './thamesStreet';
import { ColliderBox, Landmark, SurfaceType, TerrainSample, TrialMode } from './types';
import { HARBOUR_SHORE, shoreHeight, shoreStretchAt } from './harbour1914';
import { harbourRailBumpAt } from './harbourRail';
import { HARBOUR_BLOCK, HARBOUR_STREET_ROAD, HARBOUR_STREET_WALK, STREET_NAMES, TYNE_EAST_ROW, harbourBlockSolids, streetZ } from './harbourStreet';
import { hillStreetColliders, hillTerraceDrop } from './hillStreet';
import { groundDistSq, groundHas, localX, localZ, rectDistSq, rectHas, worldX, worldZ, type FramedGround, type FramedRect, type StreetFrame } from './streetFrame';
import { STANDING_CARTS, awayInRace, standingCartPlace } from './standingCarts';
import { raceCourseSolids } from './raceCourse';
import { KEEPER_HUT, isNearAnyTrack, isNearRailway, railwayBumpAt } from './railway';
import { TROOPERS_MEMORIAL } from './troopersMemorial';
import { PLANTED_PLOTS, STREET_TREES, TREE_GUARD } from './vegetation';

export interface CircuitCheckpoint {
  index: number;
  label: string;
  x: number;
  z: number;
  radius: number;
}

const CIRCUIT_NOW: readonly [number, number][] = [
  [-104, 0], // Turn 6 exit onto Harbour St
  [95, 0], // Turn 1 onto Quay Esplanade
  [95, 196], // Turn 2: Cape Wanbrow Coastal Climb Summit
  [-152, 196], // Turn 3: Cape Wanbrow Summit Ridge West
  [-152, -148], // Turn 4: Severn St North
  [-104, -148], // Turn 5: Thames North Civic Loop
];
export const CIRCUIT_LOOP_POINTS: readonly [number, number][] = TOWN === '1911' ? CIRCUIT_1911 : CIRCUIT_NOW;

/** The legs of the circuit, in the order of its corners: each runs from its own point of CIRCUIT_LOOP_POINTS to the next. */
export const CIRCUIT_LEGS = ['wharf-road', 'quay', 'cape-road', 'severn', 'north-corner', 'thames'] as const;
export type CircuitLeg = (typeof CIRCUIT_LEGS)[number];

export const CIRCUIT_CHECKPOINTS: CircuitCheckpoint[] = [
  { index: 0, label: 'Start / Finish (Wharf Road)', x: -56, z: 0, radius: 11 },
  { index: 1, label: 'Sector 1 (Cape Wanbrow Climb)', x: 95, z: 152, radius: 14 },
  { index: 2, label: 'Sector 2 (Cape Wanbrow Summit Ridge)', x: -28, z: 196, radius: 14 },
  { index: 3, label: 'Sector 3 (Thames North Speed Trap)', x: -128, z: TOWN === '1911' ? -68 : -148, radius: 14 },
];

export const RADIATOR_STANDPIPE = {
  x: -41.5,
  z: -7.9,
  interactionX: -41.5,
  interactionZ: -5.8,
  radius: 7.5,
};

export const SPEED_TRAP_ZONE = {
  x: -104,
  // C-026: 11 m up the street from its old place, which is now the railway crossing.
  z: -117,
  constableX: behindKerb('east', 0.3),
  constableZ: -117,
  radius: 15,
  limitMph: 22,
};

export interface SideStreetBlockade {
  id: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  hasCart: boolean;
  spectatorCount: number;
  /**
   * Which end of the half-built blockade its parked dray stands at outside the Race (-1 or 1 along the blockade).
   * Left out: the ends alternate down the list. Set where the usual end is on a railway (C-156).
   */
  draySide?: -1 | 1;
  /** From the middle of its street to the kerb, where the opened blockade stands; left out, a street 15 m wide. */
  kerbHalf?: number;
}

export const SIDE_STREET_BLOCKADES: SideStreetBlockade[] = [
  { id: 'wharf-gate', x: 106.5, z: 0, yaw: Math.PI / 2, width: 12, hasCart: true, spectatorCount: 4 },
  // C-156: its dray stood on the harbour line (rails at x 100.5), where the shunter runs outside the Race: west end instead.
  { id: 'quay-north', x: 95, z: -11.5, yaw: 0, width: 12, hasCart: true, spectatorCount: 3, draySide: -1 },
  { id: 'tyne-north', x: -24, z: -11.5, yaw: 0, width: 12, hasCart: true, spectatorCount: 4 },
  { id: 'tyne-south', x: -24, z: 11.5, yaw: Math.PI, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'tyne-wansbeck', x: -24, z: 107, yaw: 0, width: 12, hasCart: true, spectatorCount: 2 },
  { id: 'thames-wansbeck', x: -104, z: 107, yaw: 0, width: 13, hasCart: true, spectatorCount: 3, kerbHalf: THAMES_KERB_HALF },
  { id: 'thames-south', x: -104, z: 11.5, yaw: Math.PI, width: 13, hasCart: true, spectatorCount: 4, kerbHalf: THAMES_KERB_HALF },
  { id: 'itchen-east', x: fromFront('east', 1.5), z: -68, yaw: Math.PI / 2, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'harbour-west', x: fromFront('west', -1), z: 0, yaw: -Math.PI / 2, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'wansbeck-west', x: -162, z: 118, yaw: -Math.PI / 2, width: 12, hasCart: true, spectatorCount: 2 },
  { id: 'quay-summit-end', x: 95, z: 206, yaw: Math.PI, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'severn-summit-end', x: -152, z: 206, yaw: Math.PI, width: 13, hasCart: true, spectatorCount: 3 },
  { id: 'thames-north-end', x: -104, z: -158, yaw: 0, width: 13, hasCart: true, spectatorCount: 3, kerbHalf: THAMES_KERB_HALF },
  { id: 'severn-north-end', x: -152, z: -158, yaw: 0, width: 13, hasCart: true, spectatorCount: 3 },
];

export const OAMARU_LANDMARKS: Landmark[] = [
  {
    id: 'harbour-st',
    name: STREET_NAMES.wharfRoadTitle,
    subtitle: 'Start / Finish · from Thames Street to the Wharf',
    x: 24,
    z: 0,
    radius: 26,
  },
  {
    id: 'criterion',
    name: 'Criterion Hotel',
    subtitle: 'Tyne Street Corner · Temperance Hotel',
    x: -48,
    z: 14,
    radius: 20,
  },
  {
    id: 'harbour-street',
    name: STREET_NAMES.harbour,
    subtitle: 'The Stone Grain Stores',
    x: 22.8,
    z: 45,
    radius: 32,
  },
  {
    id: 'harbour-board',
    name: 'Oamaru Harbour Board',
    subtitle: 'East Quay Cobblestone Hairpin & Breakwater',
    x: 82,
    z: -4,
    radius: 20,
  },
  {
    id: 'wanbrow-grade',
    name: 'Cape Wanbrow Hill Climb',
    subtitle: 'Coastal Headland Ascent · 12% Grade',
    x: 95,
    z: 150,
    radius: 34,
  },
  {
    id: 'wanbrow-lookout',
    name: 'Cape Wanbrow Signal Station',
    subtitle: 'Cape Wanbrow Signal Ridge',
    x: 20,
    z: 196,
    radius: 40,
  },
  {
    id: 'wansbeck-ridge',
    name: 'Wanbrow Coastal Terrace',
    subtitle: 'Panoramic Otago Cut-Through Straight',
    x: -24,
    z: 118,
    radius: 34,
  },
  {
    id: 'severn-courthouse',
    name: 'Severn Street Terrace',
    subtitle: 'Behind the Opera House & Courthouse',
    x: -152,
    z: 20,
    radius: 34,
  },
  {
    id: 'bank-of-nsw',
    name: 'Bank of New South Wales',
    subtitle: 'Corinthian Portico · Thames & Itchen',
    x: -104,
    z: -28,
    radius: 22,
  },
  {
    id: 'thames-north-speed-trap',
    name: 'Thames North Speed Trap',
    subtitle: 'Constable Finch · Steam Flour Mill',
    x: -104,
    z: -120,
    radius: 28,
  },
  {
    id: TROOPERS_MEMORIAL.id,
    name: "Troopers' Memorial",
    subtitle: 'South African War 1899-1902 · Unveiled 1905',
    x: TROOPERS_MEMORIAL.x,
    z: TROOPERS_MEMORIAL.z,
    radius: 12,
  },
];

export interface RoadPothole {
  id: string;
  x: number;
  z: number;
  radius: number;
  depth: number;
}

export type ObstructionKind =
  // Goods (C-159): each of these names a group in streetGoods.ts (GOODS_GROUPS), which says what stands there.
  | 'grain-sacks'
  | 'sack-truck'
  | 'packing-cases'
  | 'wool-bales'
  | 'wool-bale'
  | 'wheelbarrow'
  /** C-177: a heap of road metal, a trestle and a lantern (roadRepair.ts). */
  | 'road-repair'
  | 'milk-churns'
  | 'branch'
  | 'dray-spill';

/**
 * Where each obstruction kind may lie, by road surface (C-125). A fallen branch needs trees overhead, so it
 * belongs on the gravel country and summit roads only; a town street gets town litter (a carrier's spilt
 * load, cases, sacks, bales: C-159, streetGoods.ts). tests/sim.test.mjs checks every ROAD_OBSTRUCTIONS entry against this table, so a
 * new entry on the wrong surface fails the test instead of reaching the game.
 */
export const OBSTRUCTION_SURFACES: Readonly<Record<ObstructionKind, readonly SurfaceType[]>> = {
  'grain-sacks': ['macadam', 'cobbles', 'gravel', 'wharf'],
  'sack-truck': ['macadam', 'cobbles', 'wharf'],
  'packing-cases': ['macadam', 'cobbles', 'gravel'],
  'wool-bales': ['macadam', 'cobbles', 'gravel', 'wharf'],
  'wool-bale': ['macadam', 'cobbles', 'gravel', 'wharf'],
  wheelbarrow: ['macadam', 'cobbles', 'gravel'],
  'road-repair': ['macadam', 'cobbles', 'gravel'],
  'milk-churns': ['macadam', 'cobbles', 'gravel', 'wharf'],
  branch: ['gravel', 'mud', 'grass'],
  'dray-spill': ['macadam', 'cobbles', 'gravel'],
};

export interface RoadObstruction {
  id: string;
  x: number;
  z: number;
  radius: number;
  yaw: number;
  kind: ObstructionKind;
}

export const ROAD_POTHOLES: RoadPothole[] = [
  { id: 'ph-harbour-1', x: -34, z: 1.8, radius: 1.05, depth: 0.14 },
  { id: 'ph-harbour-2', x: 4, z: -2.4, radius: 1.15, depth: 0.15 },
  { id: 'ph-harbour-3', x: 38, z: 1.5, radius: 0.95, depth: 0.13 },
  { id: 'ph-harbour-4', x: 68, z: -1.9, radius: 1.1, depth: 0.14 },
  { id: 'ph-harbour-w', x: -84, z: -1.8, radius: 1.1, depth: 0.14 },
  { id: 'ph-quay-1', x: 96.8, z: 36, radius: 1.15, depth: 0.15 },
  { id: 'ph-quay-2', x: 93.4, z: 78, radius: 1.2, depth: 0.16 },
  { id: 'ph-wanbrow-1', x: 42, z: 119.6, radius: 1.25, depth: 0.16 },
  { id: 'ph-wanbrow-2', x: -12, z: 116.2, radius: 1.1, depth: 0.15 },
  { id: 'ph-wanbrow-3', x: -82, z: 119.2, radius: 1.25, depth: 0.16 },
  { id: 'ph-severn-1', x: -150.2, z: 74, radius: 1.15, depth: 0.15 },
  { id: 'ph-severn-2', x: -153.6, z: 10, radius: 1.2, depth: 0.16 },
  { id: 'ph-itchen-1', x: -128, z: -69.4, radius: 1.05, depth: 0.14 },
  { id: 'ph-thames-1', x: -97.4, z: -34, radius: 1.1, depth: 0.15 },
  { id: 'ph-quay-climb', x: 96.2, z: 158, radius: 1.2, depth: 0.15 },
  { id: 'ph-summit-1', x: 18, z: 197.4, radius: 1.25, depth: 0.16 },
  { id: 'ph-severn-south', x: -153.5, z: 162, radius: 1.2, depth: 0.15 },
  // C-065: 10 m down the street from its old place, which is now the foot of the Troopers' Memorial.
  { id: 'ph-thames-north', x: -98.2, z: -122, radius: 1.1, depth: 0.14 },
];

/**
 * `radius` is the circle other road users steer round and the old crash rules use. For goods it is the reach of the group
 * in streetGoods.ts (tests/streetGoods.test.mjs holds the two together).
 */
export const ROAD_OBSTRUCTIONS: RoadObstruction[] = [
  // C-159: the three pairs of plain brown boxes ('crate') are now what the place would have had lying about.
  { id: 'obs-sacktruck-harbour', x: -29, z: 4.9, radius: 0.97, yaw: 0.35, kind: 'sack-truck' },
  { id: 'obs-repair-harbour', x: 18, z: -4.8, radius: 1.05, yaw: 0.12, kind: 'road-repair' },
  { id: 'obs-wool-harbour-e', x: 76, z: 0.0, radius: 1.05, yaw: 0.28, kind: 'wool-bales' },
  { id: 'obs-churns-quay', x: 99.2, z: 48, radius: 0.65, yaw: 0.6, kind: 'milk-churns' },
  { id: 'obs-wool-wanbrow', x: 56, z: 122.4, radius: 0.75, yaw: -0.22, kind: 'wool-bale' },
  { id: 'obs-barrow-wanbrow', x: -46, z: 118.0, radius: 0.72, yaw: 0.48, kind: 'wheelbarrow' },
  // C-125: was a fallen branch, with no tree in sight on a residential town street (MOOD 2.5).
  { id: 'obs-spill-severn', x: -156.5, z: 46, radius: 0.88, yaw: 0.32, kind: 'dray-spill' },
  { id: 'obs-cases-itchen', x: -134, z: -63.8, radius: 0.9, yaw: -0.4, kind: 'packing-cases' },
  { id: 'obs-repair-thames', x: -104.0, z: -16, radius: 1.05, yaw: 0.15, kind: 'road-repair' },
  { id: 'obs-churns-summit', x: -42, z: 200.4, radius: 0.65, yaw: 0.2, kind: 'milk-churns' },
  { id: 'obs-branch-summit', x: 64, z: 192.2, radius: 0.88, yaw: -0.3, kind: 'branch' },
  { id: 'obs-sacks-northloop', x: -130, z: -143.2, radius: 0.86, yaw: 0.5, kind: 'grain-sacks' },
];

/** The guarded street trees, from the planting table (vegetation.ts), which says where each stands and why. */
export const TREE_GUARD_COORDS: readonly [number, number][] = STREET_TREES.map((t) => [t.x, t.z]);

export const TELEGRAPH_POLE_SPECS: readonly [number, number, number][] = [
  [behindKerb('west', 2), -50, 0], [behindKerb('west', 2), -20, 0], [behindKerb('west', 2), 18, 0], [behindKerb('west', 2), 50, 0], [behindKerb('west', 2), 82, 0],
  [-160.2, -40, 0], [-160.2, -5, 0], [-160.2, 32, 0], [-160.2, 68, 0], [-160.2, 102, 0],
  [-130, -76, Math.PI / 2], [-72, -76, Math.PI / 2], [-18, -76, Math.PI / 2], [32, -76, Math.PI / 2],
  [fromFront('west', 5), 110.2, Math.PI / 2], [-64, 110.2, Math.PI / 2], [12, 110.2, Math.PI / 2], [68, 110.2, Math.PI / 2],
];

export const WHARF_DECK_SPEC: WalkableBoxDeckSpec = {
  id: 'sumpter-wharf',
  label: 'Sumpter Wharf Deck',
  xMin: 103,
  xMax: 168,
  zMin: -7.2,
  zMax: 7.2,
  topY: 1.075,
  thickness: 0.35,
  surface: 'wharf',
  bumpAmplitude: 0.012,
};

/**
 * Harbour water surface (U-031). The rendered sea plane (waterSurface.ts) sits here, and a car that leaves
 * the wharf deck falls to it (harbourPlunge.ts). Terrain samples east of the shore report the seabed datum below it.
 */
export const HARBOUR_WATER_SURFACE_Y = -1.3;

/**
 * The Union Company coastal steamer moored alongside the south face of Sumpter Wharf (13 Dec playtest).
 * oamaruWorld.ts builds the hull from this spec; its parallel midbody is solid to the car (U-031), so driving
 * off the south edge beside the ship ends against the hull, which stands about 1.2 m above the deck.
 */
export const MOORED_STEAMER_SPEC = {
  x: 148,
  /** Hull centreline: deck edge, minus the half-beam, minus the fender gap. */
  z: WHARF_DECK_SPEC.zMin - 4.48 - 0.55,
  y: -1.1,
  halfBeam: 4.48,
  /** Ship-local x of the counter stern and the flared bow. */
  sternX: -21.5,
  bowX: 23.5,
  /** Ship-local x range where the hull keeps (nearly) its full beam: the solid part for the car. */
  midbodyX: [-19, 20] as const,
} as const;

export const MOORED_STEAMER_COLLIDER: ColliderBox = {
  minX: MOORED_STEAMER_SPEC.x + MOORED_STEAMER_SPEC.midbodyX[0],
  maxX: MOORED_STEAMER_SPEC.x + MOORED_STEAMER_SPEC.midbodyX[1],
  minZ: MOORED_STEAMER_SPEC.z - MOORED_STEAMER_SPEC.halfBeam,
  maxZ: MOORED_STEAMER_SPEC.z + MOORED_STEAMER_SPEC.halfBeam,
  label: 'Moored coastal steamer',
};

/** Mooring bollards on the south edge of Sumpter Wharf (x, z), solid to the car (13 Dec playtest, steamer moored alongside). */
export const WHARF_MOORING_BOLLARDS: readonly [number, number][] = [
  [124.5, -6.75], [139, -6.75], [152, -6.75], [167.2, -6.75],
];

export interface StaticPropCollider {
  x: number;
  z: number;
  radius: number;
  label?: string;
  /** Solid only from this day of 1914 on (stands(), vegetation.ts). Left out: all year. */
  plantedDay?: number;
}

export const STATIC_PROP_COLLIDERS: readonly StaticPropCollider[] = [
  // Tree guard: four battens on a 0.74 m square, so 0.53 m to its corners (C-123: was 0.44, corners stuck out).
  ...STREET_TREES.map(({ x, z, plantedDay }) => ({ x, z, plantedDay, radius: TREE_GUARD.radius, label: 'Tree guard' })),
  ...TELEGRAPH_POLE_SPECS.map(([x, z]) => ({ x, z, radius: 0.22, label: 'Telegraph pole' })),
  ...HITCHING_RAILS.flatMap(({ side, z }) => [-1, 1].map((e) => ({ x: behindKerb(side, HITCHING_RAIL.behindKerbM), z: z + (e * HITCHING_RAIL.lengthM) / 2, radius: HITCHING_RAIL.postM, label: 'Hitching rail' }))),
  ...WHARF_MOORING_BOLLARDS.map(([x, z]) => ({ x, z, radius: 0.26, label: 'Mooring bollard' })),
  // Further posts (gas lamps, verandah posts, notice posts) are read from the built world: propColliders.ts.
];

/**
 * Limits of the drivable world (C-102). The car stops here as at a wall; the terrain mesh runs on past them,
 * so the north edge at z -172 is open grass with nothing to see (pm4 dead stop). A visible boundary is a separate item.
 * East is all harbour: maxX lies beyond the wharf end (x 168), so the car leaves the deck and falls in (U-031)
 * instead of stopping at an invisible line on the planks.
 */
export const WORLD_EDGE = { minX: -190, maxX: 180, minZ: -172, maxZ: 222 } as const;

/**
 * U-051: the Steam Flour Mill stands alone, so nothing else covers a gap in its collider. oamaruWorld.ts builds it from
 * these numbers and its collider is this outline plus the metre of door leaves and piers every block allows for.
 * (`width` along the west front, `depth` back from it.)
 */
export const FLOUR_MILL = { x: fromFront('east', 15), z: -124, width: 26, depth: 20 } as const;

/** Marks the box of a fenced plot of trees or shrubs: solid to the car, open to the eye and the camera. */
export const PLANTED_PLOT_LABEL = 'Planted plot';

/** The town's building lots: solid, and level ground under them. */
const TOWN_LOTS: ColliderBox[] = [
  // Building blocks enclosing the urban circuit cleanly
  { minX: fromFront('east', -1), maxX: -36, minZ: -58, maxZ: -11, label: 'North-West Whitestone Block' },
  { minX: fromFront('east', -1), maxX: -36, minZ: 11, maxZ: 106, label: 'Criterion & South-West Block' },
  { minX: -142, maxX: fromFront('west', -1), minZ: -58, maxZ: 106, label: 'Thames–Severn Civic Block' },

  // Outer perimeter Victorian building terraces & Extended Circuit Compounds
  { minX: fromFront('east', -1), maxX: -36, minZ: -102, maxZ: -77, label: 'Itchen North-West Terrace' },
  { minX: -12, maxX: 84, minZ: -102, maxZ: -77, label: 'Itchen North-East Terrace' },
  { minX: -186, maxX: -161, minZ: -58, maxZ: 96, label: 'Severn St West Terrace' },
  {
    minX: FLOUR_MILL.x - FLOUR_MILL.depth / 2 - 1,
    maxX: FLOUR_MILL.x + FLOUR_MILL.depth / 2 + 1,
    minZ: FLOUR_MILL.z - FLOUR_MILL.width / 2 - 1,
    maxZ: FLOUR_MILL.z + FLOUR_MILL.width / 2 + 1,
    label: 'Steam Flour Mill',
  },
  { minX: 28, maxX: 56, minZ: 162, maxZ: 186, label: 'Cape Wanbrow Signal Station Compound' },
];
// Harbour shore: the car stops at the heaped stones or the shingle bank (keep the Sumpter Wharf mouth |z| <= 7.2 open, guard cliff drop-offs)
// U-058: they end at the wharf edges (|z| 7.2), so the stone either side of the wharf mouth is solid.
const SHORE: ColliderBox[] = [
  { minX: 102.5, maxX: 111, minZ: -170, maxZ: -7.2, label: 'North Harbour Shore' },
  { minX: 102.5, maxX: 111, minZ: 7.2, maxZ: 220, label: 'South Harbour Shore' },
];
/**
 * Footprint of a parked dray in its own frame (+z towards the horse): the grain dray of cartKinds.ts, which
 * tests/cartKinds.test.mjs checks against it. The shafts are left out; the horse has its own round collider.
 */
export const PARKED_DRAY_FOOTPRINT = { halfWidth: 1.0, zMin: -1.6, zMax: 0.6 } as const;

/** Built ground, level with the streets: the lots, the shore's edge, and the whole block of Harbour Street with the road between its rows. */
const LEVEL_LOTS: readonly FramedRect[] = [HARBOUR_BLOCK, ...TOWN_LOTS, ...SHORE];

export const WORLD_COLLIDERS: ColliderBox[] = [
  ...TOWN_LOTS,
  // C-196: Harbour Street and the stores on both sides of it, by the plan of 1911 (harbourStreet.ts).
  ...harbourBlockSolids(),
  ...SHORE,
  // U-031: the moored steamer's hull is solid; every other wharf edge is open water.
  MOORED_STEAMER_COLLIDER,

  // Natural Side-Street Blockade Colliders (carts, barrels, barriers & spectators)
  { minX: 103, maxX: 111, minZ: -9, maxZ: 9, label: 'Sumpter Wharf Barricade', isBlockade: true },
  { minX: 87, maxX: 103, minZ: -17, maxZ: -9, label: 'Quay North Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: -16, maxZ: -9, label: 'Tyne North Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: 9, maxZ: 16, label: 'Tyne South Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: 104, maxZ: 111, label: 'Tyne Wansbeck Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: 104, maxZ: 111, label: 'Thames Wansbeck Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: 9, maxZ: 16, label: 'Thames South Barrier', isBlockade: true },
  { minX: behindKerb('east', 0.5), maxX: fromFront('east', 5), minZ: -76, maxZ: -60, label: 'Itchen East Carts', isBlockade: true },
  { minX: fromFront('west', 4), maxX: behindKerb('west', 0.5), minZ: -9, maxZ: 9, label: 'Harbour West Carts', isBlockade: true },
  { minX: -168, maxX: -159, minZ: 110, maxZ: 126, label: 'Wansbeck West Barrier', isBlockade: true },
  { minX: 87, maxX: 103, minZ: 204, maxZ: 213, label: 'Quay Summit End Barrier', isBlockade: true },
  { minX: -161, maxX: -143, minZ: 204, maxZ: 213, label: 'Severn Summit End Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: -166, maxZ: -156, label: 'Thames North End Barrier', isBlockade: true },
  { minX: -161, maxX: -143, minZ: -166, maxZ: -156, label: 'Severn North End Barrier', isBlockade: true },
  ...raceCourseSolids(),
  ...STANDING_CARTS.map((c): ColliderBox => { const p = standingCartPlace(c); return { ...cartSolid(p, p.yaw), label: `Standing Carts: ${c.id}`, notInRace: awayInRace(c) }; }),
  // C-026: the crossing keeper's hut beside the line in Thames Street.
  {
    minX: KEEPER_HUT.x - KEEPER_HUT.half,
    maxX: KEEPER_HUT.x + KEEPER_HUT.half,
    minZ: KEEPER_HUT.z - KEEPER_HUT.half,
    maxZ: KEEPER_HUT.z + KEEPER_HUT.half,
    label: "Crossing keeper's hut",
  },
  // C-065: the memorial in the middle of Thames Street, solid from its lowest step.
  {
    minX: TROOPERS_MEMORIAL.x - TROOPERS_MEMORIAL.half,
    maxX: TROOPERS_MEMORIAL.x + TROOPERS_MEMORIAL.half,
    minZ: TROOPERS_MEMORIAL.z - TROOPERS_MEMORIAL.half,
    maxZ: TROOPERS_MEMORIAL.z + TROOPERS_MEMORIAL.half,
    ...(TROOPERS_MEMORIAL.frame ? { frame: TROOPERS_MEMORIAL.frame } : {}),
    label: "Troopers' Memorial",
  },
  // Planted ground is solid at its fence (vegetation.ts); PLANTED_PLOT_LABEL keeps the camera from taking it for a building.
  ...PLANTED_PLOTS.map(({ minX, maxX, minZ, maxZ, label }): ColliderBox => ({ minX, maxX, minZ, maxZ, label: `${PLANTED_PLOT_LABEL}: ${label}` })),
  // U-071: the villas on the Cape Wanbrow road and the fence round their gardens.
  ...hillStreetColliders(),
];

/** Blockade local frame -> world (local +z faces the circuit; shared with oamaruTraffic.ts). */
export function blockadeLocalToWorld(
  blk: { x: number; z: number; yaw: number },
  lx: number,
  lz: number
): { x: number; z: number } {
  const sinY = Math.sin(blk.yaw);
  const cosY = Math.cos(blk.yaw);
  return { x: blk.x + lx * cosY + lz * sinY, z: blk.z - lx * sinY + lz * cosY };
}

/** How much further out than in a street 15 m wide the kerb lies where an opened blockade stands. */
const kerbShift = (blk: SideStreetBlockade): number => (blk.kerbHalf ?? 7.5) - 7.5;

/**
 * Pre-Race pose of a blockade's parked dray, in the blockade's local frame (C-102).
 * oamaruTraffic.ts places the visible dray from this and the Pre-Race collider is built from it,
 * so what the player sees and what the car hits come from one number.
 */
export function blockadeOpenDrayPose(
  blk: SideStreetBlockade,
  idx: number
): { localX: number; localZ: number; localYaw: number } {
  const side = blk.draySide ?? (idx % 2 === 0 ? -1 : 1);
  return {
    localX: side * (Math.min(4.55, blk.width * 0.5 - 1.45) + kerbShift(blk)),
    localZ: -2.2,
    localYaw: side < 0 ? 0.12 : -0.12,
  };
}

/**
 * Where bystander `s` of a half-built blockade stands outside the Race, in the blockade's frame: on the kerb at his
 * end of it (`closedX` is his place along the closed blockade). One who would stand on a railway (C-156, the east
 * kerb of the quay) goes to the other side, onto the footpath behind those already at that kerb.
 */
export function blockadeOpenSpectatorPlace(blk: SideStreetBlockade, s: number, closedX: number): { localX: number; localZ: number } {
  const localX = (closedX < 0 ? -1 : 1) * (5.25 + kerbShift(blk) + (s % 3) * 0.65);
  const localZ = s % 2 === 0 ? -0.4 : 0.85;
  const w = blockadeLocalToWorld(blk, localX, localZ);
  return isNearAnyTrack(w.x, w.z) ? { localX: -localX - Math.sign(localX) * 2.2, localZ } : { localX, localZ };
}

/** Where the horse of a blockade's parked dray stands outside the Race: the same pose, 1.72 m ahead of the cart. */
export function blockadeOpenHorsePlace(blk: SideStreetBlockade, idx: number): { x: number; z: number } {
  const pose = blockadeOpenDrayPose(blk, idx);
  const yaw = blk.yaw + pose.localYaw;
  const cart = blockadeLocalToWorld(blk, pose.localX, pose.localZ);
  return { x: cart.x + Math.sin(yaw) * 1.72, z: cart.z + Math.cos(yaw) * 1.72 };
}

function parkedDrayCollider(blk: SideStreetBlockade, idx: number): ColliderBox {
  const pose = blockadeOpenDrayPose(blk, idx);
  return { ...cartSolid(blockadeLocalToWorld(blk, pose.localX, pose.localZ), blk.yaw + pose.localYaw), label: `${blk.id} parked dray`, isBlockade: true };
}

/** The box round a standing cart, without its shafts. */
function cartSolid(centre: { x: number; z: number }, yaw: number): ColliderBox {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const f = PARKED_DRAY_FOOTPRINT;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const lx of [-f.halfWidth, f.halfWidth]) {
    for (const lz of [f.zMin, f.zMax]) {
      const wx = centre.x + lx * cosY + lz * sinY;
      const wz = centre.z - lx * sinY + lz * cosY;
      minX = Math.min(minX, wx);
      maxX = Math.max(maxX, wx);
      minZ = Math.min(minZ, wz);
      maxZ = Math.max(maxZ, wz);
    }
  }
  return { minX, maxX, minZ, maxZ };
}

// Pre-Race collider list (C-102). Outside Race the sawhorse wings, barrel and crate are hidden (U-044)
// and the crowd stands on the kerbs as pedestrians, so the only solid part of a half-built blockade
// is its parked dray (plus the horse, a dynamic obstacle). The old shoulder-wing boxes stayed solid
// after U-044 hid the wings: invisible walls 2 m in front of the Thames North End barrier.
const PRE_RACE_WORLD_COLLIDERS: ColliderBox[] = [
  ...WORLD_COLLIDERS.filter((box) => !box.isBlockade),
  ...SIDE_STREET_BLOCKADES.flatMap((blk, idx) => (blk.hasCart ? [parkedDrayCollider(blk, idx)] : [])),
];

const RACE_WORLD_COLLIDERS: ColliderBox[] = WORLD_COLLIDERS.filter((box) => !box.notInRace);

export function getActiveWorldColliders(trialMode: TrialMode): readonly ColliderBox[] {
  return trialMode === 'race' ? RACE_WORLD_COLLIDERS : PRE_RACE_WORLD_COLLIDERS;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function samplePotholeAt(x: number, z: number): { dip: number; bumpBoost: number; rutBias: number } {
  for (let i = 0; i < ROAD_POTHOLES.length; i++) {
    const p = ROAD_POTHOLES[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (Math.abs(dx) >= p.radius || Math.abs(dz) >= p.radius) continue;
    const distSq = dx * dx + dz * dz;
    const rSq = p.radius * p.radius;
    if (distSq < rSq) {
      const t = 1 - distSq / rSq;
      return {
        dip: p.depth * t * t,
        bumpBoost: 0.036 * t,
        rutBias: (dx / p.radius) * 0.24 * t,
      };
    }
  }
  return { dip: 0, bumpBoost: 0, rutBias: 0 };
}

export interface FootpathRect extends FramedGround {
  /** By its own frame where it has one. */
  kerbEdge: 'north' | 'south' | 'east' | 'west';
}

export interface WalkableBoxDeckSpec {
  id: string;
  label: string;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  topY: number;
  thickness: number;
  surface: SurfaceType;
  bumpAmplitude: number;
}

export const WALKABLE_BOX_DECKS: readonly WalkableBoxDeckSpec[] = [
  WHARF_DECK_SPEC,
];

/**
 * U-058 (19 Dec): the wharf head. Harbour Street runs straight east onto Sumpter Wharf. Carts, drays and the
 * Model T drive from the cobbles onto the deck on the level; the shore either side of the mouth is solid (C-192).
 * In 1914 the wharves were fed by drays and rail wagons from the quay (Culture Waitaki, Burton Bros c.1899;
 * Heritage NZ List 7536), and no kerb at a wharf head is recorded (HISTORY.md H-073).
 */
export const WHARF_HEAD_OPENING = {
  zMin: WHARF_DECK_SPEC.zMin,
  zMax: WHARF_DECK_SPEC.zMax,
  /** The Harbour St cobbles ease to the deck level over this x span so there is no lip at x = WHARF_DECK_SPEC.xMin. */
  rampStartX: 100.5,
} as const;

/** True on the shore of 1914 between the road and the water: gravel, tipped stone, shingle (C-192, harbour1914.ts). */
export function isOnHarbourShore(x: number, z: number): boolean {
  // The road ribbon ends at xFrom, in single precision: its edge must not count as shore, or it sinks with the ground mesh.
  return x > HARBOUR_SHORE.xFrom + 1e-4 && x <= HARBOUR_SHORE.xTo && shoreStretchAt(z) !== null;
}

/** The ground mesh lies this far under the shore's own skin (harbourModel.ts), more on the slope, where its 2 m cells cut corners. */
const shoreBedM = (x: number) => 0.16 + 0.5 * smoothstep(102.5, 104.5, x);

/** Ground height of the shore as drawn and walked, for x from the road's edge to under the sea. */
export function harbourShoreY(x: number, z: number): number {
  return shoreHeight(x, z, computeBaseDatumHeight(HARBOUR_SHORE.xFrom, z))!;
}

export type RoadMaterialKind = 'macadam' | 'cobbles';

export interface RoadRibbonSpec extends FramedGround {
  id: string;
  segsX: number;
  segsZ: number;
  materialKind: RoadMaterialKind;
  yLift: number;
}

/** Drawn height of the Harbour St cobble ribbon above the sampled ground (U-058 eases the setts to the wharf with it). */
export const HARBOUR_COBBLES_YLIFT = 0.036;

const HARBOUR_STREET_GROUND: readonly RoadRibbonSpec[] = (
  [
    ['harbour-street-north', HARBOUR_STREET_ROAD, -61.2, -7.2, 28],
    ['harbour-street-south', HARBOUR_STREET_ROAD, 7.2, 110.8, 52],
    ['harbour-street-corner', { minX: -17.2, maxX: HARBOUR_STREET_ROAD.minX }, 12.2, streetZ(TYNE_EAST_ROW[5].to), 3],
  ] as const
).map(([id, { minX, maxX }, zMin, zMax, segsZ]) => ({ id, xMin: minX, xMax: maxX, zMin, zMax, segsX: 4, segsZ, materialKind: 'macadam', yLift: 0.026 }));

const ROADS_NOW: readonly RoadRibbonSpec[] = [
  { id: 'harbour-west', xMin: behindKerb('west', 0.5), xMax: 12, zMin: -7.2, zMax: 7.2, segsX: 32, segsZ: 6, materialKind: 'macadam', yLift: 0.03 },
  // U-058: ends at the wharf deck (x 103); it ran on to x 104 and would poke through the deck.
  { id: 'harbour-cobbles', xMin: 12, xMax: 103, zMin: -7.2, zMax: 7.2, segsX: 26, segsZ: 6, materialKind: 'cobbles', yLift: HARBOUR_COBBLES_YLIFT },
  { id: 'tyne', xMin: -30.8, xMax: -17.2, zMin: -95, zMax: 122, segsX: 6, segsZ: 64, materialKind: 'macadam', yLift: 0.028 },
  { id: 'itchen', xMin: -159, xMax: 102, zMin: -74.8, zMax: -61.2, segsX: 48, segsZ: 6, materialKind: 'macadam', yLift: 0.028 },
  { id: 'thames', xMin: THAMES_KERB.west, xMax: THAMES_KERB.east, zMin: -156, zMax: 125, segsX: 6, segsZ: 68, materialKind: 'macadam', yLift: 0.026 },
  { id: 'severn', xMin: -159.2, xMax: -144.8, zMin: -156, zMax: 204, segsX: 6, segsZ: 120, materialKind: 'macadam', yLift: 0.028 },
  { id: 'wansbeck', xMin: -160, xMax: 102, zMin: 110.8, zMax: 125.2, segsX: 96, segsZ: 6, materialKind: 'macadam', yLift: 0.03 },
  { id: 'wanbrow-summit', xMin: -160, xMax: 102, zMin: 188.8, zMax: 203.2, segsX: 96, segsZ: 6, materialKind: 'macadam', yLift: 0.03 },
  { id: 'north-civic', xMin: -160, xMax: THAMES_KERB.east, zMin: -155.2, zMax: -140.8, segsX: 18, segsZ: 6, materialKind: 'macadam', yLift: 0.028 },
  { id: 'quay-main', xMin: 88.2, xMax: 101.8, zMin: -95, zMax: 204, segsX: 6, segsZ: 120, materialKind: 'macadam', yLift: 0.028 },
  { id: 'quay-cobbles', xMin: 88.2, xMax: 101.8, zMin: -22, zMax: 22, segsX: 6, segsZ: 14, materialKind: 'cobbles', yLift: 0.038 },
  // C-196: Harbour Street in its true direction, either side of the wharf road, and the open corner by Familton's.
  ...HARBOUR_STREET_GROUND,
];
export const ROAD_RIBBON_SPECS: readonly RoadRibbonSpec[] = TOWN === '1911' ? roads1911(ROADS_NOW) : ROADS_NOW;

/** Streets with a frame of their own. None yet: Thames Street north of Itchen Street is the first (plans/town-layout/PLAN.md). */
const SLANTING_ROADS = ROAD_RIBBON_SPECS.filter((r) => r.frame);

/** z spans of the kerbed walks on Thames Street north of Itchen Street, either side of the railway (z -104). */
export const THAMES_NORTH_WALK_SPANS: readonly [number, number][] = [
  [-140, -105.7],
  [-102.3, -77.6],
];

const WALKS_NOW: FootpathRect[] = [
  // Harbour St North & South Flagstone Pavements (spanning kerb to building plinth line)
  { xMin: fromFront('east', -1), xMax: -31.5, zMin: -12.2, zMax: -7.25, kerbEdge: 'north' },
  { xMin: -16.5, xMax: HARBOUR_STREET_ROAD.minX, zMin: -12.2, zMax: -7.25, kerbEdge: 'north' },
  { xMin: HARBOUR_STREET_ROAD.maxX, xMax: 86, zMin: -12.2, zMax: -7.25, kerbEdge: 'north' },
  { xMin: fromFront('east', -1), xMax: -31.5, zMin: 7.25, zMax: 12.2, kerbEdge: 'south' },
  { xMin: -16.5, xMax: HARBOUR_STREET_ROAD.minX, zMin: 7.25, zMax: 12.2, kerbEdge: 'south' },
  { xMin: HARBOUR_STREET_ROAD.maxX, xMax: 86, zMin: 7.25, zMax: 12.2, kerbEdge: 'south' },
  // C-196: Harbour Street has its kerb and footpath on the sea side only (H-128).
  { xMin: HARBOUR_STREET_WALK.minX, xMax: HARBOUR_STREET_WALK.maxX, zMin: -61, zMax: -12.2, kerbEdge: 'west' },
  { xMin: HARBOUR_STREET_WALK.minX, xMax: HARBOUR_STREET_WALK.maxX, zMin: 12.2, zMax: 106, kerbEdge: 'west' },
  // Thames St East & West Flagstone Pavements (South of Harbour & Harbour-to-Itchen split cleanly below)
  { xMin: fromFront('west', 0.2), xMax: THAMES_KERB.west, zMin: 10.8, zMax: 105, kerbEdge: 'east' },
  { xMin: THAMES_KERB.east, xMax: fromFront('east', 0.2), zMin: 10.8, zMax: 105, kerbEdge: 'west' },
  // Itchen, Severn, Thames North & Summit Flagstone Pavements (split around the Thames Street carriageway)
  { xMin: -143, xMax: THAMES_KERB.west, zMin: -77.6, zMax: -74.8, kerbEdge: 'north' },
  { xMin: THAMES_KERB.east, xMax: -31.5, zMin: -77.6, zMax: -74.8, kerbEdge: 'north' },
  { xMin: -143, xMax: THAMES_KERB.west, zMin: -61.2, zMax: -57.8, kerbEdge: 'south' },
  { xMin: THAMES_KERB.east, xMax: -31.5, zMin: -61.2, zMax: -57.8, kerbEdge: 'south' },
  { xMin: -144.8, xMax: -141.6, zMin: -58, zMax: 104, kerbEdge: 'west' },
  { xMin: -161.6, xMax: -159.2, zMin: -58, zMax: 96, kerbEdge: 'east' },
  // C-026: open at the level crossing, so the rails lie flush across the walk (THAMES_NORTH_WALK_SPANS).
  ...THAMES_NORTH_WALK_SPANS.flatMap(([zMin, zMax]): FootpathRect[] => [
    { xMin: fromFront('west', 0.2), xMax: THAMES_KERB.west, zMin, zMax, kerbEdge: 'east' },
    { xMin: THAMES_KERB.east, xMax: fromFront('east', 0.2), zMin, zMax, kerbEdge: 'west' },
  ]),
  { xMin: fromFront('west', 0.2), xMax: THAMES_KERB.west, zMin: -57.8, zMax: -10.8, kerbEdge: 'east' },
  { xMin: THAMES_KERB.east, xMax: fromFront('east', 0.2), zMin: -57.8, zMax: BANK_FORECOURT.walkFrom, kerbEdge: 'west' },
  // The bank that stands back has its flagstones up to its pedestals.
  { xMin: THAMES_KERB.east, xMax: fromFront('east', 0.2 + BANK_FORECOURT.back), zMin: BANK_FORECOURT.walkFrom, zMax: BANK_FORECOURT.zMax, kerbEdge: 'west' },
  { xMin: THAMES_KERB.east, xMax: fromFront('east', 0.2), zMin: BANK_FORECOURT.zMax, zMax: -10.8, kerbEdge: 'west' },
  { xMin: -16, xMax: 84, zMin: 185.8, zMax: 188.8, kerbEdge: 'south' },
];
export const FOOTPATH_RECTS: FootpathRect[] = TOWN === '1911' ? walks1911(WALKS_NOW) : WALKS_NOW;

export function isOnFootpath(x: number, z: number): boolean {
  for (let i = 0; i < FOOTPATH_RECTS.length; i++) {
    if (groundHas(FOOTPATH_RECTS[i], x, z)) return true;
  }
  return false;
}

export function placeOnNearestFootpath(
  x: number,
  z: number,
  insetFromKerb = 1.1
): { x: number; z: number; footpath: FootpathRect } {
  let best = FOOTPATH_RECTS[0];
  let bestDist = Infinity;
  for (let i = 0; i < FOOTPATH_RECTS.length; i++) {
    const f = FOOTPATH_RECTS[i];
    const d = groundDistSq(f, x, z);
    if (d < bestDist) {
      bestDist = d;
      best = f;
    }
  }

  const lx = localX(best.frame, x, z);
  const lz = localZ(best.frame, x, z);
  const midX = (best.xMin + best.xMax) * 0.5;
  const midZ = (best.zMin + best.zMax) * 0.5;
  const padX = Math.min(0.5, (best.xMax - best.xMin) * 0.35);
  const padZ = Math.min(0.5, (best.zMax - best.zMin) * 0.35);

  let outX = Math.max(best.xMin + padX, Math.min(best.xMax - padX, lx));
  let outZ = Math.max(best.zMin + padZ, Math.min(best.zMax - padZ, lz));

  if (lx < best.xMin) {
    outX = Math.min(midX, best.xMin + insetFromKerb);
  } else if (lx > best.xMax) {
    outX = Math.max(midX, best.xMax - insetFromKerb);
  } else if (lz < best.zMin) {
    outZ = Math.min(midZ, best.zMin + insetFromKerb);
  } else if (lz > best.zMax) {
    outZ = Math.max(midZ, best.zMax - insetFromKerb);
  }

  outX = Number(Math.max(best.xMin + padX, Math.min(best.xMax - padX, outX)).toFixed(2));
  outZ = Number(Math.max(best.zMin + padZ, Math.min(best.zMax - padZ, outZ)).toFixed(2));
  return { x: worldX(best.frame, outX, outZ), z: worldZ(best.frame, outX, outZ), footpath: best };
}

function isInsideWalkableBox(x: number, z: number, box: WalkableBoxDeckSpec, margin = 0): boolean {
  return (
    x >= box.xMin - margin &&
    x <= box.xMax + margin &&
    z >= box.zMin - margin &&
    z <= box.zMax + margin
  );
}

function computeBaseDatumHeight(x: number, z: number): number {
  let baseHeight = 1.0;

  // Gentle western terrace rise across Severn Street (-140..-200)
  if (x < -128) {
    baseHeight += smoothstep(-128, -195, x) * 2.2;
  }

  // Cape Wanbrow headland climb south of z = 60 -> Summit Ridge at z = 196 (10-13% climb grade)
  if (z > 60) {
    const hillT = smoothstep(60, 125, z);
    const eastRidge = smoothstep(-140, 102, x);
    baseHeight += hillT * (1.8 + eastRidge * 3.8);
  }
  if (z > 122) {
    const summitT = smoothstep(122, 198, z);
    const eastSummitBias = 0.52 + 0.48 * smoothstep(-160, 102, x);
    baseHeight += summitT * 6.4 * eastSummitBias;
  }

  if (z < -160) {
    baseHeight += smoothstep(-160, -230, z) * 5.2;
  }

  // U-071: the bank under the villas, one storey lower on the garden side.
  return baseHeight - hillTerraceDrop(x, z);
}

function isInUrbanBuildingLot(x: number, z: number): boolean {
  for (let i = 0; i < LEVEL_LOTS.length; i++) {
    if (rectHas(LEVEL_LOTS[i], x, z, 1)) return true;
  }
  return false;
}

function urbanVergeBlend(x: number, z: number): number {
  let sq = Infinity;
  for (let i = 0; i < ROAD_RIBBON_SPECS.length && sq > 0; i++) {
    sq = Math.min(sq, groundDistSq(ROAD_RIBBON_SPECS[i], x, z));
  }
  for (let i = 0; i < FOOTPATH_RECTS.length && sq > 0; i++) {
    sq = Math.min(sq, groundDistSq(FOOTPATH_RECTS[i], x, z));
  }
  for (let i = 0; i < LEVEL_LOTS.length && sq > 0; i++) {
    sq = Math.min(sq, rectDistSq(LEVEL_LOTS[i], x, z, 1));
  }
  const d = Math.sqrt(sq);
  return smoothstep(0.5, 6.5, d);
}

/**
 * Computes terrain elevation y(x, z) and surface classification for the extended 1914 Oamaru circuit.
 * Derived from the same shared deck, road, and footpath specs that place rendered world meshes.
 */
export function getTerrainHeightAndSurface(
  x: number,
  z: number,
  skipPotholes = false,
  skipDecksAndFootpaths = false
): {
  height: number;
  surface: SurfaceType;
  bumpAmplitude: number;
  rutPull: number;
} {
  const baseHeight = computeBaseDatumHeight(x, z);

  // Timber Sumpter Wharf deck (x = 103..168, |z| <= 7.2)
  if (!skipDecksAndFootpaths && isInsideWalkableBox(x, z, WHARF_DECK_SPEC)) {
    return {
      height: WHARF_DECK_SPEC.topY,
      surface: WHARF_DECK_SPEC.surface,
      bumpAmplitude: WHARF_DECK_SPEC.bumpAmplitude + harbourRailBumpAt(x, z), // U-059: rails in the planks
      rutPull: 0,
    };
  }

  if (x > 107) {
    return {
      height: -1.35,
      surface: 'water',
      bumpAmplitude: 0,
      rutPull: 0,
    };
  }

  if (isOnHarbourShore(x, z)) {
    return {
      height: harbourShoreY(x, z) - (skipDecksAndFootpaths ? shoreBedM(x) : 0),
      surface: 'gravel',
      bumpAmplitude: 0.018,
      rutPull: 0,
    };
  }

  const classification = classifyGroundAt(x, z, skipDecksAndFootpaths);
  const owner = classification.owner;

  // Bluestone Cobblestones on East Harbour Street & Quay corner (flush datum at macadam junctions)
  if (owner.rule === 'cobbles') {
    const onHarbourCobbles = classification.roads.some((road) => road.id === 'harbour-cobbles');
    const distFromCenter = onHarbourCobbles ? Math.abs(z) / 7.2 : Math.abs(x - 95) / 6.8;
    const seamBlend = onHarbourCobbles
      ? smoothstep(12, 15, x)
      : smoothstep(-22, -19, z) * smoothstep(22, 19, z);
    const crown = Math.max(0, 1 - distFromCenter * distFromCenter) * 0.035 * seamBlend;
    const settRipple = skipPotholes ? 0 : Math.sin(x * 7.5) * Math.sin(z * 7.5) * 0.011;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    let cobbleH = baseHeight + 0.05 + crown + settRipple - hole.dip;
    // U-058: in the wharf mouth the setts run level onto the deck. The road ribbon is drawn yLift above this,
    // so ease to the deck top minus that lift: the drawn setts meet the timber flush.
    if (onHarbourCobbles && x > WHARF_HEAD_OPENING.rampStartX) {
      const t = smoothstep(WHARF_HEAD_OPENING.rampStartX, WHARF_DECK_SPEC.xMin, x);
      cobbleH += (WHARF_DECK_SPEC.topY - HARBOUR_COBBLES_YLIFT - cobbleH) * t;
    }
    return {
      height: cobbleH,
      surface: 'cobbles',
      bumpAmplitude: 0.024 + hole.bumpBoost + harbourRailBumpAt(x, z), // U-059: rails in the setts
      rutPull: hole.rutBias,
    };
  }

  // Loose Otago Coastal Gravel along Cape Wanbrow headland climb, Summit Ridge & Wansbeck terrace
  if (owner.rule === 'gravel-road') {
    const shingleMicro = skipPotholes ? 0 : Math.sin(x * 3.1 + z * 2.4) * 0.012;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    return {
      height: baseHeight + 0.045 + shingleMicro - hole.dip,
      surface: 'gravel',
      bumpAmplitude: 0.018 + hole.bumpBoost,
      rutPull: hole.rutBias + Math.sin(x * 0.28 + z * 0.22) * 0.025,
    };
  }

  // Compacted Oamaru Limestone Macadam across the circuit
  if (owner.rule === 'macadam-road') {
    const gravelMicro = skipPotholes ? 0 : Math.sin(x * 2.1 + z * 1.7) * 0.008;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    return {
      height: baseHeight + 0.05 + gravelMicro - hole.dip,
      surface: 'macadam',
      bumpAmplitude: 0.012 + hole.bumpBoost + harbourRailBumpAt(x, z) + railwayBumpAt(x, z), // U-059, C-026: rails
      rutPull: hole.rutBias,
    };
  }

  // Raised Stone Flagstone Footpaths (+0.144m above smooth verge datum)
  if (owner.rule === 'footpath') {
    return {
      height: baseHeight + 0.055 + 0.144,
      surface: 'macadam',
      bumpAmplitude: 0.007,
      rutPull: 0,
    };
  }

  // Keep urban building lots & footpath edges smoothly level with streets, blending gently into open grass undulation
  if (owner.rule === 'urban-lot') {
    return {
      height: baseHeight + 0.055,
      surface: 'grass',
      bumpAmplitude: 0.012,
      rutPull: 0,
    };
  }

  const undulation = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.25;
  const vergeT = urbanVergeBlend(x, z);
  return {
    height: baseHeight + (1 - vergeT) * 0.055 + vergeT * undulation,
    surface: 'grass',
    bumpAmplitude: 0.012 + vergeT * 0.018,
    rutPull: vergeT * Math.sin(x * 0.2 + z * 0.2) * 0.08,
  };
}

/**
 * Shared rendered ground elevation (shore, wharf deck, road ribbons + yLift,
 * raised flagstones, or base terrain) built from the exact shared deck/road/footpath specs.
 */
export function getRenderedGroundHeight(x: number, z: number): number {
  const baseSample = getTerrainHeightAndSurface(x, z, true, true);

  if (isOnHarbourShore(x, z)) return harbourShoreY(x, z);

  if (isInsideWalkableBox(x, z, WHARF_DECK_SPEC)) {
    return WHARF_DECK_SPEC.topY;
  }

  let roadLift = 0;
  const EDGE_EPS = 1e-6;
  for (let i = 0; i < ROAD_RIBBON_SPECS.length; i++) {
    const r = ROAD_RIBBON_SPECS[i];
    if (r.yLift > roadLift && groundHas(r, x, z, EDGE_EPS)) {
      roadLift = r.yLift;
    }
  }
  if (roadLift > 0) {
    return baseSample.height + roadLift - gutterDipAt(x, z);
  }

  if (isOnFootpath(x, z)) {
    return baseSample.height + 0.144;
  }

  return getTerrainHeightAndSurface(x, z).height;
}

interface GroundRuleOwner {
  rule: string;
  ruleId: string;
  ruleIds: string[];
}

const groundRule = (rule: string, ruleIds: string[]): GroundRuleOwner => ({
  rule,
  ruleId: ruleIds[0] ?? rule,
  ruleIds,
});

interface FootpathOwner {
  index: number;
  id: string | null;
  rect: FootpathRect | null;
}

function footpathOwnerAt(x: number, z: number): FootpathOwner {
  const index = FOOTPATH_RECTS.findIndex((rect) => groundHas(rect, x, z));
  return index < 0
    ? { index, id: null, rect: null }
    : { index, id: `footpath:${index}`, rect: FOOTPATH_RECTS[index] };
}

function urbanLotOwnerAt(x: number, z: number): string {
  for (let i = 0; i < LEVEL_LOTS.length; i++) {
    if (rectHas(LEVEL_LOTS[i], x, z, 1)) return `urban-lot:${i}`;
  }
  return 'urban-lot:none';
}

interface GroundClassification {
  owner: GroundRuleOwner;
  roads: RoadRibbonSpec[];
}

type RoadGroundRule = 'cobbles' | 'gravel-road' | 'macadam-road';

const ACTIVE_ROAD_EPS = 1e-4;
const GRAVEL_ROAD_ID_PREFIXES = ['quay-main', 'wansbeck', 'wanbrow-summit'] as const;

/** Now-layout diagnostic labels are retained as aliases; membership itself comes from active rows. */
const NOW_MACADAM_OWNER_IDS: Readonly<Record<string, string>> = {
  'harbour-west': 'hardcoded:onHarbourSt',
  'harbour-cobbles': 'hardcoded:onHarbourSt',
  tyne: 'hardcoded:onTyneSt',
  itchen: 'hardcoded:onItchenSt',
  'quay-main': 'hardcoded:onQuayRoad',
  'quay-cobbles': 'hardcoded:onQuayRoad',
  thames: 'hardcoded:onThamesSt',
  severn: 'hardcoded:onSevernSt',
  wansbeck: 'hardcoded:onWansbeckRidge',
  'wanbrow-summit': 'hardcoded:onWanbrowSummit',
  'north-civic': 'hardcoded:onNorthCivicLoop',
};

const NOW_ROAD_RULE_ORDER: Readonly<Record<RoadGroundRule, readonly string[]>> = {
  cobbles: ['harbour-cobbles', 'quay-cobbles'],
  'gravel-road': ['quay-main', 'wansbeck', 'wanbrow-summit'],
  'macadam-road': [
    'harbour-west', 'harbour-cobbles', 'tyne', 'itchen', 'quay-main', 'quay-cobbles',
    'thames', 'severn', 'wansbeck', 'wanbrow-summit', 'north-civic',
  ],
};

const roadIdHasPrefix = (id: string, prefix: string): boolean => id === prefix || id.startsWith(`${prefix}-`);
const activeRoadOwnerId = (road: RoadRibbonSpec): string => `active-table:ROAD_RIBBON_SPECS:${road.id}`;

interface ActiveRoadClassification {
  rule: RoadGroundRule | null;
  roads: RoadRibbonSpec[];
}

/** Classify only through the active framed road rows; special surfaces remain named rules. */
function activeRoadClassificationAt(x: number, z: number): ActiveRoadClassification {
  const roads = ROAD_RIBBON_SPECS.filter((road) => groundHas(road, x, z, ACTIVE_ROAD_EPS));
  const cobbles = roads.filter((road) => road.materialKind === 'cobbles');
  if (cobbles.length > 0) return { rule: 'cobbles', roads: cobbles };
  const gravel = roads.filter((road) =>
    z > 78 && GRAVEL_ROAD_ID_PREFIXES.some((prefix) => roadIdHasPrefix(road.id, prefix)));
  if (gravel.length > 0) return { rule: 'gravel-road', roads: gravel };
  return roads.length > 0 ? { rule: 'macadam-road', roads } : { rule: null, roads: [] };
}

/** Preserve the now diagnostic's old labels without using its old rectangles for membership. */
function nowRoadOwnerId(road: RoadRibbonSpec, rule: RoadGroundRule): string {
  if (rule === 'cobbles') {
    if (road.id === 'harbour-cobbles') return 'hardcoded:onHarbourSt:cobbles';
    if (road.id === 'quay-cobbles') return 'hardcoded:onQuayRoad:cobbles';
    return activeRoadOwnerId(road);
  }
  if (rule === 'gravel-road') {
    if (road.id === 'quay-main') return 'hardcoded:onQuayRoad:gravel';
    if (road.id === 'wansbeck') return 'hardcoded:onWansbeckRidge:gravel';
    if (road.id === 'wanbrow-summit') return 'hardcoded:onWanbrowSummit:gravel';
    return activeRoadOwnerId(road);
  }
  if (road.id.startsWith('harbour-street-')) return `now-table:HARBOUR_STREET_GROUND:${road.id}`;
  if (road.frame) return activeRoadOwnerId(road);
  return NOW_MACADAM_OWNER_IDS[road.id] ?? activeRoadOwnerId(road);
}

/** Keep the now rule-id order stable while using active row membership. */
function orderedRoadRows(rule: RoadGroundRule, rows: RoadRibbonSpec[]): RoadRibbonSpec[] {
  if (TOWN === '1911') return rows;
  const order = NOW_ROAD_RULE_ORDER[rule];
  return rows
    .map((road, index) => {
      let rank = order.indexOf(road.id);
      if (rank < 0) {
        const harbourIndex = HARBOUR_STREET_GROUND.findIndex((candidate) => candidate.id === road.id);
        if (harbourIndex >= 0) rank = order.length + harbourIndex;
      }
      if (rank < 0) {
        const slantingIndex = SLANTING_ROADS.findIndex((candidate) => candidate.id === road.id);
        if (slantingIndex >= 0) rank = order.length + HARBOUR_STREET_GROUND.length + slantingIndex;
      }
      return { road, index, rank: rank < 0 ? Number.MAX_SAFE_INTEGER : rank };
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ road }) => road);
}

function roadRuleOwnerIds(rule: RoadGroundRule, rows: RoadRibbonSpec[]): string[] {
  const ids: string[] = [];
  for (const road of orderedRoadRows(rule, rows)) {
    const id = TOWN === '1911' ? activeRoadOwnerId(road) : nowRoadOwnerId(road, rule);
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** The one classification used by both the public height function and its diagnostic breakdown. */
function classifyGroundAt(x: number, z: number, skipDecksAndFootpaths: boolean): GroundClassification {
  if (!skipDecksAndFootpaths && isInsideWalkableBox(x, z, WHARF_DECK_SPEC)) {
    return { owner: groundRule('wharf-deck', [WHARF_DECK_SPEC.id]), roads: [] };
  }
  if (x > 107) return { owner: groundRule('water', ['water:x>107']), roads: [] };
  if (isOnHarbourShore(x, z)) return { owner: groundRule('harbour-shore', ['HARBOUR_SHORE']), roads: [] };

  const active = activeRoadClassificationAt(x, z);
  if (active.rule) {
    return {
      owner: groundRule(active.rule, roadRuleOwnerIds(active.rule, active.roads)),
      roads: active.roads,
    };
  }
  if (!skipDecksAndFootpaths && isOnFootpath(x, z)) {
    return { owner: groundRule('footpath', [footpathOwnerAt(x, z).id!]), roads: [] };
  }
  if (isInUrbanBuildingLot(x, z) || (skipDecksAndFootpaths && isOnFootpath(x, z))) {
    return { owner: groundRule('urban-lot', [urbanLotOwnerAt(x, z)]), roads: [] };
  }
  return { owner: groundRule('verge', ['urbanVergeBlend']), roads: [] };
}

function roadOwnerAt(x: number, z: number): { lift: number; id: string | null } {
  let lift = 0;
  let id: string | null = null;
  const EDGE_EPS = 1e-6;
  for (let i = 0; i < ROAD_RIBBON_SPECS.length; i++) {
    const road = ROAD_RIBBON_SPECS[i];
    if (road.yLift > lift && groundHas(road, x, z, EDGE_EPS)) {
      lift = road.yLift;
      id = road.id;
    }
  }
  return { lift, id };
}

const sameStreetFrame = (a: StreetFrame | undefined, b: StreetFrame | undefined): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.z === b.z && a.cos === b.cos && a.sin === b.sin && a.yaw === b.yaw;
};

function thamesRoadSpec(): RoadRibbonSpec {
  const road = ROAD_RIBBON_SPECS.find((candidate) => candidate.id === 'thames');
  if (!road) throw new Error('active gutter rule: no active Thames road row');
  return road;
}

/** Active kerbEdge/frame lookup, shared by gutter derivation and footpath drawing. */
export function thamesFootpathSide(fp: FootpathRect, road: RoadRibbonSpec = thamesRoadSpec()): ThamesSide | null {
  if (!sameStreetFrame(fp.frame, road.frame)) return null;
  const side = fp.kerbEdge === 'east' ? 'west' : fp.kerbEdge === 'west' ? 'east' : null;
  if (!side) return null;
  const kerbX = side === 'west' ? fp.xMax : fp.xMin;
  const expected = side === 'west' ? road.xMin : road.xMax;
  const eps = road.frame ? 1e-6 : 0;
  return Math.abs(kerbX - expected) <= eps ? side : null;
}

/**
 * Derive spans from active rows. A free end retreats by GUTTER_FREE_END_M; an endpoint touching
 * another footpath in the same street frame continues. Touching/overlapping intervals merge.
 * Cross-frame continuity in 1911 is an open guess in harden/thames-gutter-1911.json.
 */
export function derivedThamesGutterSpans(road: RoadRibbonSpec = thamesRoadSpec()): GutterSpanRule[] {
  const spans: GutterSpanRule[] = [];
  for (const side of ['west', 'east'] as const) {
    const rows = FOOTPATH_RECTS
      .map((fp, index) => ({ fp, index }))
      .filter(({ fp }) => thamesFootpathSide(fp, road) === side);
    const intervals: { zMin: number; zMax: number; footpathIds: number[] }[] = [];
    for (const { fp, index } of rows) {
      const kerbX = side === 'west' ? fp.xMax : fp.xMin;
      const continues = (z: number): boolean => {
        const wx = worldX(fp.frame, kerbX, z);
        const wz = worldZ(fp.frame, kerbX, z);
        return FOOTPATH_RECTS.some((other, otherIndex) =>
          otherIndex !== index && sameStreetFrame(other.frame, road.frame) && groundHas(other, wx, wz, 1e-6));
      };
      const zMin = fp.zMin + (continues(fp.zMin) ? 0 : GUTTER_FREE_END_M);
      const zMax = fp.zMax - (continues(fp.zMax) ? 0 : GUTTER_FREE_END_M);
      if (zMax > zMin) intervals.push({ zMin, zMax, footpathIds: [index] });
    }
    intervals.sort((a, b) => a.zMin - b.zMin || a.zMax - b.zMax);
    const merged: { zMin: number; zMax: number; footpathIds: number[] }[] = [];
    for (const interval of intervals) {
      const last = merged[merged.length - 1];
      if (last && interval.zMin <= last.zMax + 1e-6) {
        last.zMax = Math.max(last.zMax, interval.zMax);
        last.footpathIds.push(...interval.footpathIds);
      } else {
        merged.push({ ...interval, footpathIds: [...interval.footpathIds] });
      }
    }
    merged.forEach((interval, index) => spans.push({
      side,
      zMin: interval.zMin,
      zMax: interval.zMax,
      index,
      ownerId: `thames-gutter:${side}:${index}`,
      footpathIds: [...new Set(interval.footpathIds)],
      derivation: 'active-frame-rows',
    }));
  }
  return spans;
}

function activeGutterSideRules(road: RoadRibbonSpec): Readonly<Record<ThamesSide, GutterSideRule>> {
  if (TOWN === 'now') return NOW_GUTTER_RULE.sides;
  return {
    west: { ...THAMES_KERBSIDE_1911_GUESS.west, kerbX: road.xMin, guessRecord: 'harden/thames-gutter-1911.json' },
    east: { ...THAMES_KERBSIDE_1911_GUESS.east, kerbX: road.xMax, guessRecord: 'harden/thames-gutter-1911.json' },
  };
}

/** The one active rule used by rendered height, detailed mesh, diagnostics and drawing. */
export const ACTIVE_GUTTER_RULE: GutterRule = (() => {
  const road = thamesRoadSpec();
  if (TOWN === 'now') return NOW_GUTTER_RULE;
  return {
    layout: '1911',
    id: 'active-table:ROAD_RIBBON_SPECS:thames',
    frame: road.frame,
    sides: activeGutterSideRules(road),
    spans: derivedThamesGutterSpans(road),
  };
})();

export interface TyneChannelStripRule {
  xMin: number;
  xMax: number;
  mirrorU: boolean;
}

export interface TyneChannelRoadRule {
  id: string;
  ownerId: string;
  frame: StreetFrame | undefined;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  spans: readonly (readonly [number, number])[];
  strips: readonly TyneChannelStripRule[];
  derivation: 'held-now-baseline' | 'active-road-piece-guess';
}

export interface TyneChannelRule {
  layout: 'now' | '1911';
  channelWidthM: number;
  yLift: number;
  junctionTrimM: number;
  guessRecord: string | null;
  roads: readonly TyneChannelRoadRule[];
}

/** Held now spans; literal now strip coordinates below avoid any floating-point drawing change. */
export const TYNE_GUTTER_SPANS_NOW: readonly (readonly [number, number])[] = [
  [-95, -75.2],
  [-60.8, -11.8],
  [11.8, 109.5],
];

/** Active Tyne channels. The 1911 cross-section and 0.4 m trim are open guesses in harden/thames-tyne-drawing-1911.json. */
export const ACTIVE_TYNE_CHANNEL_RULE: TyneChannelRule = (() => {
  const channelWidthM = 0.54;
  const yLift = 0.034;
  const junctionTrimM = 0.4;
  if (TOWN === 'now') {
    const road = ROAD_RIBBON_SPECS.find((candidate) => candidate.id === 'tyne');
    if (!road) throw new Error('active Tyne channel rule: no now Tyne road row');
    return {
      layout: 'now', channelWidthM, yLift, junctionTrimM, guessRecord: null,
      roads: [{
        id: road.id,
        ownerId: 'active-table:ROAD_RIBBON_SPECS:tyne',
        frame: road.frame,
        xMin: road.xMin,
        xMax: road.xMax,
        zMin: road.zMin,
        zMax: road.zMax,
        spans: TYNE_GUTTER_SPANS_NOW,
        strips: [
          { xMin: -30.8, xMax: -30.26, mirrorU: false },
          { xMin: -17.74, xMax: -17.2, mirrorU: true },
        ],
        derivation: 'held-now-baseline',
      }],
    };
  }
  const roads = ROAD_RIBBON_SPECS
    .filter((road) => /^tyne-\d+$/.test(road.id))
    .map((road): TyneChannelRoadRule => ({
      id: road.id,
      ownerId: `active-table:ROAD_RIBBON_SPECS:${road.id}`,
      frame: road.frame,
      xMin: road.xMin,
      xMax: road.xMax,
      zMin: road.zMin,
      zMax: road.zMax,
      spans: road.zMax - road.zMin > 2 * junctionTrimM
        ? [[road.zMin + junctionTrimM, road.zMax - junctionTrimM]]
        : [],
      strips: [
        { xMin: road.xMin, xMax: road.xMin + channelWidthM, mirrorU: false },
        { xMin: road.xMax - channelWidthM, xMax: road.xMax, mirrorU: true },
      ],
      derivation: 'active-road-piece-guess',
    }));
  if (roads.length === 0) throw new Error('active Tyne channel rule: no 1911 Tyne road pieces');
  return {
    layout: '1911', channelWidthM, yLift, junctionTrimM,
    guessRecord: 'harden/thames-tyne-drawing-1911.json',
    roads,
  };
})();

export function gutterDipAt(x: number, z: number, reach = 0): number {
  return sampleGutterRule(ACTIVE_GUTTER_RULE, x, z, reach).dip;
}

function potholeOwnerAt(x: number, z: number): { index: number; id: string | null } {
  for (let i = 0; i < ROAD_POTHOLES.length; i++) {
    const pothole = ROAD_POTHOLES[i];
    const dx = x - pothole.x;
    const dz = z - pothole.z;
    if (Math.abs(dx) >= pothole.radius || Math.abs(dz) >= pothole.radius) continue;
    if (dx * dx + dz * dz < pothole.radius * pothole.radius) {
      return { index: i, id: pothole.id };
    }
  }
  return { index: -1, id: null };
}

export interface SampleGroundModelOptions {
  /** The detailed mesh's existing gutter reach; pass GROUND_MESH_STEP_M from countryside.ts. */
  meshReachM: number;
  /** The detailed mesh bounds; pass GROUND_MESH from countryside.ts, avoiding an import cycle. */
  groundMesh: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/**
 * Diagnostic breakdown of the shared ground model. Full/base/rendered values come from the public functions,
 * whose classification is the same classifyGroundAt() used for these owner fields; meshHeight repeats
 * oamaruWorld.ts's existing formula. DEM evidence stays in tools/lidar, never in this game-relative sample.
 */
export function sampleGroundModel(x: number, z: number, options: SampleGroundModelOptions) {
  if (!Number.isFinite(options.meshReachM) || options.meshReachM < 0) {
    throw new RangeError(`meshReachM must be a finite non-negative number: ${options.meshReachM}`);
  }
  const mesh = options.groundMesh;
  if (![mesh.minX, mesh.maxX, mesh.minZ, mesh.maxZ].every(Number.isFinite)) {
    throw new TypeError('groundMesh bounds must be finite');
  }

  const full = getTerrainHeightAndSurface(x, z);
  const baseSample = getTerrainHeightAndSurface(x, z, true, true);
  const fullOwner = classifyGroundAt(x, z, false).owner;
  const baseOwner = classifyGroundAt(x, z, true).owner;
  const renderedHeight = getRenderedGroundHeight(x, z);
  const shore = isOnHarbourShore(x, z);
  const deck = isInsideWalkableBox(x, z, WHARF_DECK_SPEC);
  const roadAt = roadOwnerAt(x, z);
  const roadLift = shore || deck ? 0 : roadAt.lift;
  const roadId = shore || deck ? null : roadAt.id;
  const footpath = footpathOwnerAt(x, z);
  const footpathLift = !shore && !deck && roadLift === 0 && footpath.index >= 0 ? 0.144 : 0;

  const reach0Gutter = sampleGutterRule(ACTIVE_GUTTER_RULE, x, z, 0);
  const reach0GutterDip = reach0Gutter.dip;
  const renderedGutterDip = roadLift > 0 ? reach0GutterDip : 0;
  const meshGutter = sampleGutterRule(ACTIVE_GUTTER_RULE, x, z, options.meshReachM);
  const meshGutterDip = meshGutter.dip;
  const meshHeight = x > 107
    ? -1.8
    : meshGutterDip > 0
      ? baseSample.height - meshGutterDip - 0.1
      : baseSample.height;

  const renderedOwner = shore
    ? groundRule('harbour-shore', ['HARBOUR_SHORE'])
    : deck
      ? groundRule('wharf-deck', [WHARF_DECK_SPEC.id])
      : roadLift > 0
        ? groundRule('road-lift', [`road:${roadId}`])
        : footpath.index >= 0
          ? groundRule('footpath-lift', [footpath.id!])
          : groundRule('full-sample', [`${fullOwner.rule}:${fullOwner.ruleId}`]);

  const pothole = samplePotholeAt(x, z);
  const potholeOwner = potholeOwnerAt(x, z);
  const potholeApplies = ['cobbles', 'gravel-road', 'macadam-road'].includes(fullOwner.rule);
  const harbourRailBump = harbourRailBumpAt(x, z);
  const railwayBump = railwayBumpAt(x, z);
  const usesHarbourRail = ['wharf-deck', 'cobbles', 'macadam-road'].includes(fullOwner.rule);
  const usesRailway = fullOwner.rule === 'macadam-road';
  const railBump = (usesHarbourRail ? harbourRailBump : 0) + (usesRailway ? railwayBump : 0);
  const railRuleIds: string[] = [];
  if (usesHarbourRail && harbourRailBump !== 0) railRuleIds.push('harbourRailBumpAt');
  if (usesRailway && railwayBump !== 0) railRuleIds.push('railwayBumpAt');

  const insideWorldEdge = x >= WORLD_EDGE.minX && x <= WORLD_EDGE.maxX && z >= WORLD_EDGE.minZ && z <= WORLD_EDGE.maxZ;
  const insideGroundMesh = x >= mesh.minX && x <= mesh.maxX && z >= mesh.minZ && z <= mesh.maxZ;
  const coverage = insideWorldEdge ? 'drivable' : insideGroundMesh ? 'detailed' : 'far-ground';
  const meshRuleId = x > 107
    ? 'mesh-water:x>107'
    : meshGutterDip > 0
      ? `${baseOwner.ruleId}+mesh-gutter:${meshGutter.ruleId ?? 'none'}`
      : `${baseOwner.ruleId}+mesh-base`;

  return {
    x,
    z,
    baseHeight: computeBaseDatumHeight(x, z),
    baseSampleHeight: baseSample.height,
    baseSampleSurface: baseSample.surface,
    baseSampleBumpAmplitude: baseSample.bumpAmplitude,
    baseSampleRutPull: baseSample.rutPull,
    fullHeight: full.height,
    surface: full.surface,
    bumpAmplitude: full.bumpAmplitude,
    rutPull: full.rutPull,
    renderedHeight,
    meshHeight,
    roadLift,
    roadId,
    roadAtLift: roadAt.lift,
    roadAtId: roadAt.id,
    gutterDip: renderedGutterDip,
    gutterDipAtReach0: reach0GutterDip,
    meshGutterDip,
    gutterSide: reach0Gutter.side,
    gutterSpanIndex: reach0Gutter.spanIndex,
    gutterRuleId: reach0GutterDip > 0 ? reach0Gutter.ruleId : null,
    gutterTableOwnerId: reach0GutterDip > 0 ? reach0Gutter.tableOwnerId : null,
    meshGutterRuleId: meshGutterDip > 0 ? meshGutter.ruleId : null,
    meshGutterTableOwnerId: meshGutterDip > 0 ? meshGutter.tableOwnerId : null,
    footpathLift,
    footpathId: footpath.id,
    footpathIndex: footpath.index >= 0 ? footpath.index : null,
    footpathKerbEdge: footpath.rect?.kerbEdge ?? null,
    footpathFramed: footpath.rect?.frame !== undefined,
    potholeDip: potholeApplies ? pothole.dip : 0,
    potholeBumpBoost: potholeApplies ? pothole.bumpBoost : 0,
    potholeRutBias: potholeApplies ? pothole.rutBias : 0,
    potholeId: potholeApplies && pothole.dip > 0 ? potholeOwner.id : null,
    harbourRailBump,
    railwayBump,
    railBump,
    railRuleIds,
    rule: fullOwner.rule,
    ruleId: fullOwner.ruleId,
    ruleIds: fullOwner.ruleIds,
    baseSampleRule: baseOwner.rule,
    baseSampleRuleId: baseOwner.ruleId,
    baseSampleRuleIds: baseOwner.ruleIds,
    renderedRule: renderedOwner.rule,
    renderedRuleId: renderedOwner.ruleId,
    renderedRuleIds: renderedOwner.ruleIds,
    meshRuleId,
    insideWorldEdge,
    insideGroundMesh,
    drivable: insideWorldEdge,
    detailed: !insideWorldEdge && insideGroundMesh,
    farGround: !insideGroundMesh,
    coverage,
  };
}

export interface TussockPlacementCheck {
  valid: boolean;
  reason: string | null;
}

function isBuiltOrRestrictedPoint(x: number, z: number): string | null {
  if (isOnHarbourShore(x, z)) return 'shore';
  if (isInsideWalkableBox(x, z, WHARF_DECK_SPEC)) return 'wharf';
  if (isOnFootpath(x, z)) return 'footpath';
  for (let i = 0; i < ROAD_RIBBON_SPECS.length; i++) {
    const r = ROAD_RIBBON_SPECS[i];
    if (groundHas(r, x, z)) return `road:${r.id}`;
  }
  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    const c = WORLD_COLLIDERS[i];
    if (rectHas(c, x, z)) return `collider:${c.label || i}`;
  }
  if (isNearRailway(x, z)) return 'railway';
  const s = getTerrainHeightAndSurface(x, z, true);
  if (s.surface !== 'grass') return `surface:${s.surface}`;
  return null;
}

/**
 * Checks that a tussock clump lies strictly on open grass and stays >= minEdgeDistM
 * clear of every road, kerb, footpath, shore, wharf, water, building, and wall.
 */
export function checkTussockPlacement(x: number, z: number, minEdgeDistM = 0.5): TussockPlacementCheck {
  const centerBlock = isBuiltOrRestrictedPoint(x, z);
  if (centerBlock) {
    return { valid: false, reason: centerBlock };
  }
  const diag = minEdgeDistM * Math.SQRT1_2;
  const offsets: readonly [number, number][] = [
    [minEdgeDistM, 0],
    [-minEdgeDistM, 0],
    [0, minEdgeDistM],
    [0, -minEdgeDistM],
    [diag, diag],
    [-diag, diag],
    [diag, -diag],
    [-diag, -diag],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oz] = offsets[i];
    const hit = isBuiltOrRestrictedPoint(x + ox, z + oz);
    if (hit) {
      return { valid: false, reason: `${hit}@edge` };
    }
  }
  for (let i = 0; i < TREE_GUARD_COORDS.length; i++) {
    const [tx, tz] = TREE_GUARD_COORDS[i];
    if (Math.hypot(x - tx, z - tz) < 0.75 + minEdgeDistM) {
      return { valid: false, reason: 'tree-guard' };
    }
  }
  for (let i = 0; i < TELEGRAPH_POLE_SPECS.length; i++) {
    const [px, pz] = TELEGRAPH_POLE_SPECS[i];
    if (Math.hypot(x - px, z - pz) < 0.4 + minEdgeDistM) {
      return { valid: false, reason: 'telegraph-pole' };
    }
  }
  return { valid: true, reason: null };
}

export function getTerrainSample(x: number, z: number): TerrainSample {
  const center = getTerrainHeightAndSurface(x, z, true);
  const eps = 0.25;
  const hL = getTerrainHeightAndSurface(x - eps, z, true).height;
  const hR = getTerrainHeightAndSurface(x + eps, z, true).height;
  const hD = getTerrainHeightAndSurface(x, z - eps, true).height;
  const hU = getTerrainHeightAndSurface(x, z + eps, true).height;

  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  const len = Math.sqrt(dx * dx + 1 + dz * dz);

  let grip = 0.78;
  let rollingResistance = 0.02;

  switch (center.surface) {
    case 'macadam':
      grip = 0.84;
      rollingResistance = 0.020;
      break;
    case 'cobbles':
      grip = 0.74;
      rollingResistance = 0.025;
      break;
    case 'gravel':
      grip = 0.60;
      rollingResistance = 0.036;
      break;
    case 'wharf':
      grip = 0.76;
      rollingResistance = 0.018;
      break;
    case 'mud':
      grip = 0.34;
      rollingResistance = 0.088;
      break;
    case 'grass':
      grip = 0.50;
      rollingResistance = 0.055;
      break;
    case 'water':
      grip = 0.15;
      rollingResistance = 0.45;
      break;
  }

  return {
    height: center.height,
    normalX: -dx / len,
    normalY: 1 / len,
    normalZ: -dz / len,
    surface: center.surface,
    grip,
    rollingResistance,
    bumpAmplitude: center.bumpAmplitude,
    rutPull: center.rutPull,
  };
}

export interface FootprintSamplePoint {
  lx: number;
  lz: number;
  wx: number;
  wz: number;
  groundY: number;
}

export interface FootprintPlacement {
  x: number;
  z: number;
  width: number;
  depth: number;
  yaw: number;
  floorY: number;
  minGroundY: number;
  maxGroundY: number;
  centerGroundY: number;
  skirtDepth: number;
  margin: number;
  samples: FootprintSamplePoint[];
}

/**
 * Shared ground placement helper for every placed building and prop.
 * Samples the rendered ground at the rotated footprint corners, edge midpoints,
 * and centre, sets floorY to the highest sample so terrain never pokes through,
 * and computes skirtDepth down below the lowest sample so sloped bases never float.
 */
export function sampleFootprintGround(
  x: number,
  z: number,
  width: number,
  depth: number,
  yaw = 0,
  margin = 0.45
): FootprintPlacement {
  const halfW = Math.max(0.05, width * 0.5);
  const halfD = Math.max(0.05, depth * 0.5);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const gridOffsets: readonly [number, number][] = [
    [0, 0],
    [-halfW, -halfD],
    [halfW, -halfD],
    [-halfW, halfD],
    [halfW, halfD],
    [0, -halfD],
    [0, halfD],
    [-halfW, 0],
    [halfW, 0],
  ];

  const samples: FootprintSamplePoint[] = [];
  let minGroundY = Infinity;
  let maxGroundY = -Infinity;
  let centerGroundY = 0;

  for (let i = 0; i < gridOffsets.length; i++) {
    const [lx, lz] = gridOffsets[i];
    const wx = x + lx * cosY + lz * sinY;
    const wz = z - lx * sinY + lz * cosY;
    const groundY = getRenderedGroundHeight(wx, wz);
    samples.push({ lx, lz, wx, wz, groundY });
    if (i === 0) centerGroundY = groundY;
    if (groundY < minGroundY) minGroundY = groundY;
    if (groundY > maxGroundY) maxGroundY = groundY;
  }

  return {
    x,
    z,
    width,
    depth,
    yaw,
    floorY: maxGroundY,
    minGroundY,
    maxGroundY,
    centerGroundY,
    skirtDepth: maxGroundY - minGroundY + margin,
    margin,
    samples,
  };
}
