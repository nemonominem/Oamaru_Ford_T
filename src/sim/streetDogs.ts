import type { ModelId } from './assetModels';
import { TEMPERS, type Temper } from './dogPlay';

/**
 * The dogs of the town: where each lives, what it looks like and what it does. Plain numbers, read by the traffic (behaviour,
 * collisions) and tests/streetDogs.test.mjs; animalFigures.ts draws the ones that are not collies. A new dog is a new row.
 *
 * Bibi, Teddy, Lili, Satchi and Chloe are a licence (GAME_DESIGN.md): no source says these dogs stood in Oamaru.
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
  /** What it does about a ball, a horn and a car (dogPlay.ts). Without one: a farm dog, who barks at everything. */
  temper?: Temper;
  /** Its run after a ball, m/s. */
  runMps?: number;
  /** Ambles about inside this patch, standing a while at each place. Without one the dog stays at its spot. */
  stroll?: { minX: number; maxX: number; minZ: number; maxZ: number; speedMps: number };
}

const collie = (id: string, x: number, z: number, yaw: number, canChase: boolean): DogSpot => ({ id, x, z, yaw, look: 'collie', canChase, radius: 0.42 });

/** One of the five on the green (GREEN in dogPlay.ts), each in a stretch of its own while nobody throws a ball. */
const ambler = (
  id: 'bibi' | 'teddy' | 'lili' | 'satchi' | 'chloe',
  temper: Temper,
  [x, z]: [number, number],
  [minX, maxX, minZ, maxZ]: [number, number, number, number],
  radius: number,
  speedMps: number,
  runMps: number
): DogSpot => ({ id, x, z, yaw: Math.PI, look: `dog-${id}`, canChase: false, radius, temper, runMps, stroll: { minX, maxX, minZ, maxZ, speedMps } });

export const DOG_SPOTS: readonly DogSpot[] = [
  collie('criterion', -46, 9.5, Math.PI, true), // Criterion Hotel start/finish
  collie('connell-clowes', 32, -9.2, 0.2, true),
  collie('town-hall', -112.4, -10, Math.PI / 2, false), // Town Hall & Opera House footpath barker
  collie('courthouse', -143.5, 56, Math.PI / 2, true),
  collie('quay', 86.5, 46, -Math.PI / 2, false), // Quay Esplanade barker
  collie('wanbrow-ridge', 10, 108.5, 0, true),
  // Paces: about two walking strides a second at most, and a run its gallop can follow (quadrupedGallop.ts), by the strides in the model.
  ambler('bibi', 'ball', [-57, 206], [-62, -53, 205.5, 208.6], 0.36, 0.76, 5.2),
  ambler('chloe', 'old', [-50, 205.8], [-51.8, -47.6, 205.5, 207], 0.24, 0.33, 0.33),
  ambler('lili', 'ball', [-45, 206], [-46.6, -41, 205.5, 208.6], 0.24, 0.36, 2.8),
  ambler('teddy', 'ball', [-38.8, 206], [-40, -31, 205.5, 208.6], 0.36, 0.73, 4.9),
  ambler('satchi', 'own', [-49, 210], [-60, -36, 209.6, 217], 0.24, 0.45, 2.9),
];

/** The `n`th place a dog ambles to and how long it stands there. The same on every run, never twice the same place running. */
export function strollStop(spot: DogSpot, n: number): { x: number; z: number; restSec: number } {
  const s = spot.stroll;
  if (!s || n === 0) return { x: spot.x, z: spot.z, restSec: 3 };
  const part = (k: number) => (n * k + spot.x * 0.137) % 1;
  const u = Math.abs(part(0.6180339887));
  const v = Math.abs(part(0.7548776662));
  return { x: s.minX + (s.maxX - s.minX) * u, z: s.minZ + (s.maxZ - s.minZ) * v, restSec: (2 + 7 * Math.abs(part(0.5698402910))) * (spot.temper ? TEMPERS[spot.temper].restTimes : 1) };
}

/** The traffic moves and turns a dog only above this speed, m/s: under the turning pace of the smallest. */
export const DOG_MOVES_ABOVE_MPS = 0.1;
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
