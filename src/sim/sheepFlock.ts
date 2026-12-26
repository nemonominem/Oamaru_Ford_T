/**
 * The paddock sheep of Cape Wanbrow (C-145): where each stands, how it differs from the next, and which pose it is in.
 * Plain data and numbers, read by the traffic (behaviour), sheepFigure.ts (what is drawn) and tests/sheepFlock.test.mjs.
 *
 * Panic, contagion, fleeing and collisions stay in oamaruTraffic.ts. All sheep are drawn from Baa-bara's model
 * (passenger-sheep-1914) without her blue rosette, which only she wears.
 */
export interface SheepLook {
  /** Height against the model's 0.88 m. */
  scale: number;
  /** Width against that height: a full fleece or a lean ewe. */
  girth: number;
  /** The model holds its head to one side; half the flock is mirrored. */
  mirrored: boolean;
  /** Rams carry curled horns. */
  ram: boolean;
  /** Multiplies the model's own fleece colours, r, g, b: cream through fawn to a dusty grey-brown. */
  fleece: readonly [number, number, number];
}

export interface SheepSpot {
  x: number;
  z: number;
  yaw: number;
  /** The grass this sheep never leaves. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  look: SheepLook;
}

/** Inner Wanbrow Ridge green paddock (clear of Marine Villa and Tyne Street). */
const RIDGE = { minX: -8, maxX: 34, minZ: 74, maxZ: 106 };
/** Open coastal headland pasture south of Wanbrow Ridge road. */
const HEADLAND = { minX: -46, maxX: 55, minZ: 126.8, maxZ: 150 };
/** Cape Wanbrow summit pasture (west of the compound, up to the villas' garden fence: hillStreet.ts). */
const SUMMIT = { minX: -26, maxX: 20, minZ: 162, maxZ: 184 };

const look = (scale: number, girth: number, mirrored: boolean, ram: boolean, fleece: SheepLook['fleece']): SheepLook => ({
  scale, girth, mirrored, ram, fleece,
});

export const SHEEP_SPOTS: readonly SheepSpot[] = [
  { x: 16, z: 98, yaw: 0.6, ...RIDGE, look: look(1.07, 1.05, false, true, [0.92, 0.88, 0.8]) },
  { x: 20, z: 100, yaw: -0.9, ...RIDGE, look: look(0.97, 1.08, true, false, [1.12, 1.09, 1.02]) },
  { x: 24, z: 96, yaw: 2.1, ...RIDGE, look: look(0.93, 0.95, false, false, [0.74, 0.74, 0.74]) },
  { x: 13, z: 102, yaw: 1.4, ...RIDGE, look: look(1.04, 1.02, true, true, [0.7, 0.67, 0.62]) },
  { x: 2, z: 129, yaw: -0.4, ...HEADLAND, look: look(0.99, 1.04, true, false, [1.02, 0.95, 0.83]) },
  { x: 7, z: 131, yaw: 0.9, ...HEADLAND, look: look(0.84, 0.94, false, false, [1.2, 1.19, 1.16]) },
  { x: 12, z: 128, yaw: 2.3, ...HEADLAND, look: look(1.1, 1.06, true, true, [0.82, 0.76, 0.67]) },
  { x: -16, z: 174, yaw: 0.5, ...SUMMIT, look: look(0.95, 1.1, false, false, [0.93, 0.93, 0.91]) },
  { x: -10, z: 178, yaw: -1.1, ...SUMMIT, look: look(1.01, 0.97, true, false, [1.1, 1.02, 0.89]) },
  { x: -4, z: 170, yaw: 1.7, ...SUMMIT, look: look(1.06, 1.0, false, true, [0.99, 0.98, 0.95]) },
  { x: 3, z: 176, yaw: -0.3, ...SUMMIT, look: look(0.9, 1.03, true, false, [0.56, 0.53, 0.5]) },
];

/** The "Waitaki Prize Ewe" of the Race: her own place, distinct from Baa-bara; she wears nothing, not even a rosette (C-172). */
export const RACE_EWE_LOOK: SheepLook = look(1.02, 1.0, true, false, [1.18, 1.15, 1.08]);

export type SheepPose = 'graze' | 'idle' | 'walk' | 'gallop';

/** The generated model walks 0.48 m a stride, so it can only walk slowly; above this it gallops. */
export const SHEEP_GALLOP_FROM_MPS = 1.7;
const GALLOP_UNTIL_MPS = 1.3;
export const SHEEP_STILL_BELOW_MPS = 0.12;
/** After a fright a sheep stands with its head up this long before it grazes again. */
const WATCHFUL_SEC = 5;

/**
 * What a sheep is doing: by speed first, then by how long it has stood and its own rhythm (`seed`, any number).
 * One that never `grazes` (the Race's ewe, on the road) stands with its head up.
 */
export function sheepPose(speedMps: number, stillSec: number, seed: number, before: SheepPose, grazes = true): SheepPose {
  if (speedMps > (before === 'gallop' ? GALLOP_UNTIL_MPS : SHEEP_GALLOP_FROM_MPS)) return 'gallop';
  if (speedMps > SHEEP_STILL_BELOW_MPS) return 'walk';
  if (!grazes || stillSec < WATCHFUL_SEC) return 'idle';
  // Mostly grazing, with the head up for a few seconds now and then; no two sheep keep the same time.
  const own = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
  const period = 17 + own * 12;
  return (stillSec + own * period * 3) % period < period * 0.74 ? 'graze' : 'idle';
}
