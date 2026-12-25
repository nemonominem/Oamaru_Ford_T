import type { ModelId } from './assetModels';

/**
 * The dogs of the town: where each lives, what it looks like and what it does. Plain numbers, read by the traffic (behaviour,
 * collisions) and tests/streetDogs.test.mjs; dogFigures.ts draws the ones that are not collies. A new dog is a new row.
 *
 * Bibi and Teddy are the author's own dogs, put here as a licence (GAME_DESIGN.md): no source says these dogs stood in Oamaru.
 */
export interface DogSpot {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** 'collie' is the code-built farm dog (characterModels.ts); anything else is a model with an idle and a walk clip. */
  look: 'collie' | ModelId;
  /** Runs after the car when it is provoked. */
  canChase: boolean;
  /** Collision circle, m. */
  radius: number;
  /** Ambles about inside this patch, standing a while at each place. Without one the dog stays at its spot. */
  stroll?: { minX: number; maxX: number; minZ: number; maxZ: number; speedMps: number };
}

const collie = (id: string, x: number, z: number, yaw: number, canChase: boolean): DogSpot => ({ id, x, z, yaw, look: 'collie', canChase, radius: 0.42 });

/**
 * The strip of grass along the Cape Wanbrow road, between the plants at the villas' fence (hillGardens.ts, to about z 187.9) and the road
 * (z 188.8), clear of the lamps at x -65 and -30.
 */
const VERGE = { minZ: 188.0, maxZ: 188.4 };

export const DOG_SPOTS: readonly DogSpot[] = [
  collie('criterion', -46, 9.5, Math.PI, true), // Criterion Hotel start/finish
  collie('connell-clowes', 32, -9.2, 0.2, true),
  collie('town-hall', -112.4, -10, Math.PI / 2, false), // Town Hall & Opera House footpath barker
  collie('courthouse', -143.5, 56, Math.PI / 2, true),
  collie('quay', 86.5, 46, -Math.PI / 2, false), // Quay Esplanade barker
  collie('wanbrow-ridge', 10, 108.5, 0, true),
  { id: 'bibi', x: -54, z: 188.2, yaw: Math.PI / 2, look: 'dog-bibi', canChase: false, radius: 0.36, stroll: { minX: -60, maxX: -49, ...VERGE, speedMps: 0.76 } },
  { id: 'teddy', x: -44, z: 188.2, yaw: -Math.PI / 2, look: 'dog-teddy', canChase: false, radius: 0.36, stroll: { minX: -48, maxX: -37, ...VERGE, speedMps: 0.73 } },
];

/** The `n`th place a dog ambles to and how long it stands there. The same on every run, never twice the same place running. */
export function strollStop(spot: DogSpot, n: number): { x: number; z: number; restSec: number } {
  const s = spot.stroll;
  if (!s || n === 0) return { x: spot.x, z: spot.z, restSec: 3 };
  const part = (k: number) => (n * k + spot.x * 0.137) % 1;
  const u = Math.abs(part(0.6180339887));
  const v = Math.abs(part(0.7548776662));
  return { x: s.minX + (s.maxX - s.minX) * u, z: s.minZ + (s.maxZ - s.minZ) * v, restSec: 2 + 7 * Math.abs(part(0.5698402910)) };
}

/** The traffic moves and turns a dog only above this speed, m/s. */
export const DOG_MOVES_ABOVE_MPS = 0.2;
const TURNING_PACE = 0.4;

/**
 * A walking dog turns on the spot more than it curves: its share of full speed when its way lies `offRad` from where it faces. Never so
 * slow that it falls under DOG_MOVES_ABOVE_MPS, or it would stand for good with its back to where it is going.
 */
export function strollPace(offRad: number): number {
  return Math.max(TURNING_PACE, Math.cos(Math.min(Math.PI / 2, Math.abs(offRad))));
}

/** Most a dog turns its head to a side while it rides, rad: further, the thick fur of the neck folds. */
export const RIDING_HEAD_TURN = 0.6;

/** A dog on a seat of the car looks about, now this side, now that, now ahead, and the tail, laid round to its right, thumps
 * the cushion in bouts. `t` in s. */
export function ridingLook(t: number, phase: number): { headYaw: number; headPitch: number; tailRoll: number } {
  const side = Math.sin(t * 0.43 + phase) + 0.6 * Math.sin(t * 0.71 + phase * 1.7);
  const bout = Math.max(0, Math.sin(t * 0.37 + phase * 2.3));
  return {
    headYaw: RIDING_HEAD_TURN * Math.tanh(1.6 * side),
    headPitch: 0.06 * Math.sin(t * 1.3 + phase),
    tailRoll: -0.3 * bout * Math.abs(Math.sin(t * 9 + phase)),
  };
}
