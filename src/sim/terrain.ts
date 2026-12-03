import { ColliderBox, Landmark, SurfaceType, TerrainSample, TrialMode } from './types';

export interface CircuitCheckpoint {
  index: number;
  label: string;
  x: number;
  z: number;
  radius: number;
}

export const CIRCUIT_LOOP_POINTS: readonly [number, number][] = [
  [-104, 0], // Turn 6 exit onto Harbour St
  [95, 0], // Turn 1 onto Quay Esplanade
  [95, 196], // Turn 2: Cape Wanbrow Coastal Climb Summit
  [-152, 196], // Turn 3: Cape Wanbrow Summit Ridge West
  [-152, -148], // Turn 4: Severn St North Past Overbridge
  [-104, -148], // Turn 5: Thames North Civic Loop
];

export const CIRCUIT_CHECKPOINTS: CircuitCheckpoint[] = [
  { index: 0, label: 'Start / Finish (Harbour St)', x: -56, z: 0, radius: 11 },
  { index: 1, label: 'Sector 1 (Cape Wanbrow Climb)', x: 95, z: 152, radius: 14 },
  { index: 2, label: 'Sector 2 (Cape Wanbrow Summit Ridge)', x: -28, z: 196, radius: 14 },
  { index: 3, label: 'Sector 3 (Thames North Speed Trap)', x: -128, z: -148, radius: 14 },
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
  z: -106,
  constableX: -96.2,
  constableZ: -106,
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
}

export const SIDE_STREET_BLOCKADES: SideStreetBlockade[] = [
  { id: 'wharf-gate', x: 106.5, z: 0, yaw: Math.PI / 2, width: 12, hasCart: true, spectatorCount: 4 },
  { id: 'quay-north', x: 95, z: -11.5, yaw: 0, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'tyne-north', x: -24, z: -11.5, yaw: 0, width: 12, hasCart: true, spectatorCount: 4 },
  { id: 'tyne-south', x: -24, z: 11.5, yaw: Math.PI, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'tyne-wansbeck', x: -24, z: 107, yaw: 0, width: 12, hasCart: true, spectatorCount: 2 },
  { id: 'thames-wansbeck', x: -104, z: 107, yaw: 0, width: 13, hasCart: true, spectatorCount: 3 },
  { id: 'thames-south', x: -104, z: 11.5, yaw: Math.PI, width: 13, hasCart: true, spectatorCount: 4 },
  { id: 'itchen-east', x: -91.5, z: -68, yaw: Math.PI / 2, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'harbour-west', x: -114, z: 0, yaw: -Math.PI / 2, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'wansbeck-west', x: -162, z: 118, yaw: -Math.PI / 2, width: 12, hasCart: true, spectatorCount: 2 },
  { id: 'quay-summit-end', x: 95, z: 206, yaw: Math.PI, width: 12, hasCart: true, spectatorCount: 3 },
  { id: 'severn-summit-end', x: -152, z: 206, yaw: Math.PI, width: 13, hasCart: true, spectatorCount: 3 },
  { id: 'thames-north-end', x: -104, z: -158, yaw: 0, width: 13, hasCart: true, spectatorCount: 3 },
  { id: 'severn-north-end', x: -152, z: -158, yaw: 0, width: 13, hasCart: true, spectatorCount: 3 },
];

export const OAMARU_LANDMARKS: Landmark[] = [
  {
    id: 'harbour-st',
    name: 'Harbour Street',
    subtitle: 'Start / Finish · Whitestone Mercantile Row',
    x: 24,
    z: 0,
    radius: 26,
  },
  {
    id: 'criterion',
    name: 'Criterion Hotel',
    subtitle: 'Tyne & Harbour Corner · Temperance Hotel',
    x: -48,
    z: 14,
    radius: 20,
  },
  {
    id: 'connell-clowes',
    name: 'Connell & Clowes',
    subtitle: 'Harbour Street',
    x: 22,
    z: -8,
    radius: 18,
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
    name: 'Cape Wanbrow Summit Lookout',
    subtitle: 'Cape Wanbrow Summit Ridge',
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
    name: 'Severn St & Oamaru Courthouse',
    subtitle: 'Western Victorian Terrace',
    x: -152,
    z: 20,
    radius: 34,
  },
  {
    id: 'bank-of-nsw',
    name: 'Bank of New South Wales',
    subtitle: 'Corinthian Portico · Thames & Itchen',
    x: -104,
    z: -48,
    radius: 22,
  },
  {
    id: 'thames-overbridge',
    name: 'N.Z.R. Railway Overbridge',
    subtitle: 'Steam Flour Mill & Constable Speed Trap',
    x: -104,
    z: -120,
    radius: 28,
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
  | 'crate'
  | 'wool-bales'
  | 'wheelbarrow'
  | 'sawhorse'
  | 'milk-churns'
  | 'branch';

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
  { id: 'ph-thames-1', x: -105.8, z: -34, radius: 1.1, depth: 0.15 },
  { id: 'ph-quay-climb', x: 96.2, z: 158, radius: 1.2, depth: 0.15 },
  { id: 'ph-summit-1', x: 18, z: 197.4, radius: 1.25, depth: 0.16 },
  { id: 'ph-severn-south', x: -153.5, z: 162, radius: 1.2, depth: 0.15 },
  { id: 'ph-thames-north', x: -102.2, z: -132, radius: 1.1, depth: 0.14 },
];

export const ROAD_OBSTRUCTIONS: RoadObstruction[] = [
  { id: 'obs-crate-harbour', x: -29, z: 4.9, radius: 0.68, yaw: 0.35, kind: 'crate' },
  { id: 'obs-sawhorse-harbour', x: 18, z: -4.8, radius: 0.85, yaw: 0.12, kind: 'sawhorse' },
  { id: 'obs-wool-harbour-e', x: 76, z: 0.0, radius: 0.78, yaw: 0.28, kind: 'wool-bales' },
  { id: 'obs-churns-quay', x: 99.2, z: 48, radius: 0.65, yaw: 0.6, kind: 'milk-churns' },
  { id: 'obs-wool-wanbrow', x: 56, z: 122.4, radius: 0.82, yaw: -0.22, kind: 'wool-bales' },
  { id: 'obs-barrow-wanbrow', x: -46, z: 118.0, radius: 0.72, yaw: 0.48, kind: 'wheelbarrow' },
  { id: 'obs-branch-severn', x: -156.5, z: 46, radius: 0.88, yaw: 0.32, kind: 'branch' },
  { id: 'obs-crate-itchen', x: -134, z: -63.8, radius: 0.68, yaw: -0.4, kind: 'crate' },
  { id: 'obs-sawhorse-thames', x: -104.0, z: -16, radius: 0.85, yaw: 0.15, kind: 'sawhorse' },
  { id: 'obs-churns-summit', x: -42, z: 200.4, radius: 0.65, yaw: 0.2, kind: 'milk-churns' },
  { id: 'obs-branch-summit', x: 64, z: 192.2, radius: 0.88, yaw: -0.3, kind: 'branch' },
  { id: 'obs-crate-northloop', x: -130, z: -143.5, radius: 0.68, yaw: 0.5, kind: 'crate' },
];

export const TREE_GUARD_COORDS: readonly [number, number][] = [
  [-112.1, -56], [-112.1, -42], [-112.1, -28], [-112.1, -14],
  [-112.1, 16], [-112.1, 30], [-112.1, 44], [-112.1, 58], [-112.1, 72], [-112.1, 86],
  [-95.9, -56], [-95.9, -42], [-95.9, -28], [-95.9, -14],
  [-95.9, 16], [-95.9, 30], [-95.9, 44], [-95.9, 58], [-95.9, 72], [-95.9, 86],
  [-82, -7.9], [-68, -7.9], [-40, -7.9], [-10, -7.9], [6, -7.9], [36, -7.9], [62, -7.9],
  [-82, 7.9], [-68, 7.9], [-40, 7.9], [-10, 7.9], [6, 7.9], [36, 7.9], [62, 7.9],
];

export const TELEGRAPH_POLE_SPECS: readonly [number, number, number][] = [
  [-113.5, -50, 0], [-113.5, -20, 0], [-113.5, 18, 0], [-113.5, 50, 0], [-113.5, 82, 0],
  [-160.2, -40, 0], [-160.2, -5, 0], [-160.2, 32, 0], [-160.2, 68, 0], [-160.2, 102, 0],
  [-130, -76, Math.PI / 2], [-72, -76, Math.PI / 2], [-18, -76, Math.PI / 2], [32, -76, Math.PI / 2],
  [-120, 110.2, Math.PI / 2], [-64, 110.2, Math.PI / 2], [12, 110.2, Math.PI / 2], [68, 110.2, Math.PI / 2],
];

export interface StaticPropCollider {
  x: number;
  z: number;
  radius: number;
}

export const STATIC_PROP_COLLIDERS: readonly StaticPropCollider[] = [
  ...TREE_GUARD_COORDS.map(([x, z]) => ({ x, z, radius: 0.44 })),
  ...TELEGRAPH_POLE_SPECS.map(([x, z]) => ({ x, z, radius: 0.22 })),
];

export const WORLD_COLLIDERS: ColliderBox[] = [
  // Building blocks enclosing the urban circuit cleanly
  { minX: -94, maxX: -36, minZ: -58, maxZ: -11, label: 'North-West Whitestone Block' },
  { minX: -12, maxX: 84, minZ: -58, maxZ: -11, label: 'Harbour St North Arcade' },
  { minX: -94, maxX: -36, minZ: 11, maxZ: 106, label: 'Criterion & South-West Block' },
  { minX: -12, maxX: 84, minZ: 11, maxZ: 106, label: 'Harbour St South Block' },
  { minX: -142, maxX: -114, minZ: -58, maxZ: 106, label: 'Thames–Severn Civic Block' },

  // Outer perimeter Victorian building terraces & Extended Circuit Compounds
  { minX: -94, maxX: -36, minZ: -102, maxZ: -77, label: 'Itchen North-West Terrace' },
  { minX: -12, maxX: 84, minZ: -102, maxZ: -77, label: 'Itchen North-East Terrace' },
  { minX: -186, maxX: -161, minZ: -58, maxZ: 96, label: 'Severn St West Terrace' },
  { minX: -92, maxX: -62, minZ: -136, maxZ: -112, label: 'Steam Flour Mill' },
  { minX: -142, maxX: -114, minZ: -132, maxZ: -116, label: 'Thames-Severn Overbridge Pier' },
  { minX: -168, maxX: -160, minZ: -132, maxZ: -116, label: 'Severn Overbridge West Abutment' },
  { minX: 28, maxX: 56, minZ: 162, maxZ: 186, label: 'Cape Wanbrow Summit Lookout Compound' },

  // Harbour Seawall Edge Colliders (keep Sumpter Wharf |z| <= 7.2 open, guard cliff drop-offs)
  { minX: 102.5, maxX: 111, minZ: -170, maxZ: -9, label: 'North Harbour Seawall' },
  { minX: 102.5, maxX: 111, minZ: 9, maxZ: 220, label: 'South Harbour Seawall' },

  // Natural Side-Street Blockade Colliders (carts, barrels, barriers & spectators)
  { minX: 103, maxX: 111, minZ: -9, maxZ: 9, label: 'Sumpter Wharf Barricade', isBlockade: true },
  { minX: 87, maxX: 103, minZ: -17, maxZ: -9, label: 'Quay North Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: -16, maxZ: -9, label: 'Tyne North Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: 9, maxZ: 16, label: 'Tyne South Carts', isBlockade: true },
  { minX: -32, maxX: -16, minZ: 104, maxZ: 111, label: 'Tyne Wansbeck Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: 104, maxZ: 111, label: 'Thames Wansbeck Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: 9, maxZ: 16, label: 'Thames South Barrier', isBlockade: true },
  { minX: -96, maxX: -88, minZ: -76, maxZ: -60, label: 'Itchen East Carts', isBlockade: true },
  { minX: -119, maxX: -112, minZ: -9, maxZ: 9, label: 'Harbour West Carts', isBlockade: true },
  { minX: -168, maxX: -159, minZ: 110, maxZ: 126, label: 'Wansbeck West Barrier', isBlockade: true },
  { minX: 87, maxX: 103, minZ: 204, maxZ: 213, label: 'Quay Summit End Barrier', isBlockade: true },
  { minX: -161, maxX: -143, minZ: 204, maxZ: 213, label: 'Severn Summit End Barrier', isBlockade: true },
  { minX: -112, maxX: -96, minZ: -166, maxZ: -156, label: 'Thames North End Barrier', isBlockade: true },
  { minX: -161, maxX: -143, minZ: -166, maxZ: -156, label: 'Severn North End Barrier', isBlockade: true },
];

// Precomputed Pre-Race collider list: splits every half-built side-street blockade
// into two outer shoulder wing boxes (~26% each) so the centre ~7.5m stays drivable.
const PRE_RACE_WORLD_COLLIDERS: ColliderBox[] = WORLD_COLLIDERS.flatMap((box) => {
  if (!box.isBlockade) return [box];
  const spanX = box.maxX - box.minX;
  const spanZ = box.maxZ - box.minZ;
  if (spanX >= spanZ) {
    const wing = Math.min(3.8, spanX * 0.24);
    return [
      { minX: box.minX, maxX: box.minX + wing, minZ: box.minZ, maxZ: box.maxZ, label: box.label, isBlockade: true },
      { minX: box.maxX - wing, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, label: box.label, isBlockade: true },
    ];
  }
  const wing = Math.min(3.8, spanZ * 0.24);
  return [
    { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.minZ + wing, label: box.label, isBlockade: true },
    { minX: box.minX, maxX: box.maxX, minZ: box.maxZ - wing, maxZ: box.maxZ, label: box.label, isBlockade: true },
  ];
});

export function getActiveWorldColliders(trialMode: TrialMode): readonly ColliderBox[] {
  return trialMode === 'race' ? WORLD_COLLIDERS : PRE_RACE_WORLD_COLLIDERS;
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

export interface FootpathRect {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  kerbEdge: 'north' | 'south' | 'east' | 'west';
}

export const FOOTPATH_RECTS: FootpathRect[] = [
  // Harbour St North & South Flagstone Pavements (spanning kerb to building plinth line)
  { xMin: -94, xMax: -31.5, zMin: -12.2, zMax: -7.25, kerbEdge: 'north' },
  { xMin: -16.5, xMax: 86, zMin: -12.2, zMax: -7.25, kerbEdge: 'north' },
  { xMin: -94, xMax: -31.5, zMin: 7.25, zMax: 12.2, kerbEdge: 'south' },
  { xMin: -16.5, xMax: 86, zMin: 7.25, zMax: 12.2, kerbEdge: 'south' },
  // Thames St East & West Flagstone Pavements
  { xMin: -115.2, xMax: -111.5, zMin: -60, zMax: -10.8, kerbEdge: 'east' },
  { xMin: -115.2, xMax: -111.5, zMin: 10.8, zMax: 105, kerbEdge: 'east' },
  { xMin: -96.5, xMax: -93.6, zMin: -60, zMax: -10.8, kerbEdge: 'west' },
  { xMin: -96.5, xMax: -93.6, zMin: 10.8, zMax: 105, kerbEdge: 'west' },
  // Itchen, Severn, Thames North & Summit Flagstone Pavements
  { xMin: -143, xMax: -31.5, zMin: -77.6, zMax: -74.8, kerbEdge: 'north' },
  { xMin: -143, xMax: -31.5, zMin: -61.2, zMax: -57.8, kerbEdge: 'south' },
  { xMin: -144.8, xMax: -141.6, zMin: -58, zMax: 104, kerbEdge: 'west' },
  { xMin: -161.6, xMax: -159.2, zMin: -58, zMax: 96, kerbEdge: 'east' },
  { xMin: -115.2, xMax: -111.5, zMin: -140, zMax: -76, kerbEdge: 'east' },
  { xMin: -96.5, xMax: -93.6, zMin: -140, zMax: -76, kerbEdge: 'west' },
  { xMin: -16, xMax: 84, zMin: 185.8, zMax: 188.8, kerbEdge: 'south' },
];

export function isOnFootpath(x: number, z: number): boolean {
  for (let i = 0; i < FOOTPATH_RECTS.length; i++) {
    const f = FOOTPATH_RECTS[i];
    if (x >= f.xMin && x <= f.xMax && z >= f.zMin && z <= f.zMax) return true;
  }
  return false;
}

function isInUrbanBuildingLot(x: number, z: number): boolean {
  // First 12 entries in WORLD_COLLIDERS are the urban building compounds
  for (let i = 0; i < 12; i++) {
    const b = WORLD_COLLIDERS[i];
    if (x >= b.minX - 1 && x <= b.maxX + 1 && z >= b.minZ - 1 && z <= b.maxZ + 1) return true;
  }
  return false;
}

/**
 * Computes terrain elevation y(x, z) and surface classification for the extended 1914 Oamaru circuit.
 */
export function getTerrainHeightAndSurface(
  x: number,
  z: number,
  skipPotholes = false,
  skipFootpath = false
): {
  height: number;
  surface: SurfaceType;
  bumpAmplitude: number;
  rutPull: number;
} {
  if (x >= 103 && x <= 168 && Math.abs(z) <= 7.2) {
    const plankBump = Math.sin(x * 11.5) * 0.008;
    return {
      height: 1.05 + plankBump,
      surface: 'wharf',
      bumpAmplitude: 0.012,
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

  const onHarbourSt = Math.abs(z) <= 7.2 && x >= -112 && x <= 104;
  const onTyneSt = Math.abs(x - -24) <= 6.8 && z >= -95 && z <= 122;
  const onItchenSt = Math.abs(z - -68) <= 6.8 && x >= -159 && x <= 102;
  const onQuayRoad = Math.abs(x - 95) <= 6.8 && z >= -95 && z <= 204;
  const onThamesSt = Math.abs(x - -104) <= 7.5 && z >= -156 && z <= 125;
  const onSevernSt = Math.abs(x - -152) <= 7.2 && z >= -156 && z <= 204;
  const onWansbeckRidge = Math.abs(z - 118) <= 7.2 && x >= -160 && x <= 102;
  const onWanbrowSummit = Math.abs(z - 196) <= 7.2 && x >= -160 && x <= 102;
  const onNorthCivicLoop = Math.abs(z - -148) <= 7.2 && x >= -160 && x <= -96.5;
  const onRailMudSiding = z >= -61.5 && z <= -45 && x >= 12 && x <= 86;

  if (onRailMudSiding) {
    const rutWave = Math.sin(x * 0.65) * 0.045 + Math.cos(z * 2.4) * 0.055;
    const rutPull = Math.sin(x * 0.35 + z * 0.8) * 0.28;
    return {
      height: baseHeight - 0.06 + rutWave,
      surface: 'mud',
      bumpAmplitude: 0.045,
      rutPull,
    };
  }

  // Bluestone Cobblestones on East Harbour Street & Quay corner
  if ((onHarbourSt && x >= 12) || (onQuayRoad && z >= -22 && z <= 22)) {
    const distFromCenter = onHarbourSt ? Math.abs(z) / 7.2 : Math.abs(x - 95) / 6.8;
    const crown = (1 - distFromCenter * distFromCenter) * 0.07;
    const settRipple = Math.sin(x * 7.5) * Math.sin(z * 7.5) * 0.011;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    return {
      height: baseHeight + crown + settRipple - hole.dip,
      surface: 'cobbles',
      bumpAmplitude: 0.024 + hole.bumpBoost,
      rutPull: hole.rutBias,
    };
  }

  // Loose Otago Coastal Gravel along Cape Wanbrow headland climb, Summit Ridge & Wansbeck terrace
  if (z > 78 && (onQuayRoad || onWansbeckRidge || onWanbrowSummit)) {
    const shingleMicro = Math.sin(x * 3.1 + z * 2.4) * 0.012;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    return {
      height: baseHeight + 0.045 + shingleMicro - hole.dip,
      surface: 'gravel',
      bumpAmplitude: 0.018 + hole.bumpBoost,
      rutPull: hole.rutBias + Math.sin(x * 0.28 + z * 0.22) * 0.025,
    };
  }

  // Compacted Oamaru Limestone Macadam across the circuit
  if (
    onHarbourSt ||
    onTyneSt ||
    onItchenSt ||
    onQuayRoad ||
    onThamesSt ||
    onSevernSt ||
    onWansbeckRidge ||
    onWanbrowSummit ||
    onNorthCivicLoop
  ) {
    const gravelMicro = Math.sin(x * 2.1 + z * 1.7) * 0.008;
    const hole = skipPotholes ? { dip: 0, bumpBoost: 0, rutBias: 0 } : samplePotholeAt(x, z);
    return {
      height: baseHeight + 0.05 + gravelMicro - hole.dip,
      surface: 'macadam',
      bumpAmplitude: 0.012 + hole.bumpBoost,
      rutPull: hole.rutBias,
    };
  }

  // Raised Stone Flagstone Footpaths (+0.14m above smooth base datum)
  if (!skipFootpath && isOnFootpath(x, z)) {
    return {
      height: baseHeight + 0.14,
      surface: 'macadam',
      bumpAmplitude: 0.007,
      rutPull: 0,
    };
  }

  // Keep urban building lots level with surrounding streets rather than undulating wildly
  if (isInUrbanBuildingLot(x, z) || (skipFootpath && isOnFootpath(x, z))) {
    return {
      height: baseHeight + 0.06,
      surface: 'grass',
      bumpAmplitude: 0.012,
      rutPull: 0,
    };
  }

  const undulation = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.25;
  return {
    height: baseHeight + undulation,
    surface: 'grass',
    bumpAmplitude: 0.03,
    rutPull: Math.sin(x * 0.2 + z * 0.2) * 0.08,
  };
}

/**
 * Shared rendered ground elevation (wharf deck, road ribbons + yLift, raised flagstones +0.004,
 * or base terrain) used across world props, traffic actors, passengers, and grounding audits.
 */
export function getRenderedGroundHeight(x: number, z: number): number {
  if (x >= 103 && x <= 168 && Math.abs(z) <= 7.2) {
    return 1.075;
  }

  if (isOnFootpath(x, z)) {
    return getTerrainHeightAndSurface(x, z, true).height + 0.004;
  }

  let roadLift = 0;
  if (x >= 88.2 && x <= 101.8 && z >= -22 && z <= 22) roadLift = Math.max(roadLift, 0.038);
  if (x >= 12 && x <= 104 && z >= -7.2 && z <= 7.2) roadLift = Math.max(roadLift, 0.036);
  if (x >= -112 && x <= 12 && z >= -7.2 && z <= 7.2) roadLift = Math.max(roadLift, 0.03);
  if (x >= -160 && x <= 102 && ((z >= 110.8 && z <= 125.2) || (z >= 188.8 && z <= 203.2))) {
    roadLift = Math.max(roadLift, 0.03);
  }
  if (
    (x >= -30.8 && x <= -17.2 && z >= -95 && z <= 122) ||
    (x >= -159 && x <= 102 && z >= -74.8 && z <= -61.2) ||
    (x >= -159.2 && x <= -144.8 && z >= -156 && z <= 204) ||
    (x >= -160 && x <= -96.5 && z >= -155.2 && z <= -140.8) ||
    (x >= 88.2 && x <= 101.8 && z >= -95 && z <= 204)
  ) {
    roadLift = Math.max(roadLift, 0.028);
  }
  if (x >= -111.5 && x <= -96.5 && z >= -156 && z <= 125) roadLift = Math.max(roadLift, 0.026);
  if (x >= 12 && x <= 86 && z >= -61.5 && z <= -45) roadLift = Math.max(roadLift, 0.025);

  if (roadLift > 0) {
    return getTerrainHeightAndSurface(x, z, true).height + roadLift;
  }

  return getTerrainHeightAndSurface(x, z).height;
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
