import { behindKerb } from './thamesStreet';
import type { AnimalLook } from './animalFigures';
import { TEMPERS, chewsTheBall, type Temper } from './dogPlay';

/**
 * The dogs of the town: where each lives, what it looks like and what it does. Plain numbers, read by the traffic (behaviour,
 * collisions) and tests/streetDogs.test.mjs; animalFigures.ts draws them. A new dog is a new row.
 *
 * Bibi, Teddy, Lili, Satchi and Chloe are a licence (GAME_DESIGN.md): no source says these dogs stood in Oamaru.
 */
export interface DogSpot {
  id: string;
  x: number;
  z: number;
  yaw: number;
  look: AnimalLook;
  /** Runs after the car when it is provoked. */
  canChase: boolean;
  /** Collision circle, m. */
  radius: number;
  /** How far its tail swings, against the others: a long tail that hangs would hide behind the thigh. 1 unless it says so. */
  wag?: number;
  /** What it does about a ball, a horn and a car (dogPlay.ts). Without one: a farm dog, who barks at everything. */
  temper?: Temper;
  /** Its run after a ball, m/s. */
  runMps?: number;
  /** Ambles about inside this patch, standing a while at each place. Without one the dog stays at its spot. */
  stroll?: { minX: number; maxX: number; minZ: number; maxZ: number; speedMps: number };
}

/** The farm dogs are one brown and white model; the coat multiplies its picture, so white stays nearly white (C-180). */
export const FARM_COATS = { brown: 0xffffff, dark: 0x8d8a90, red: 0xffd9b8 } as const;
const farmLook = (coat: keyof typeof FARM_COATS, scale: number, rest: 'idle' | 'sitUp' = 'idle'): AnimalLook => ({ model: 'dog-farm', coat: FARM_COATS[coat], scale, rest });
/** One that does not chase sits at its place. */
const farmDog = (id: string, x: number, z: number, yaw: number, canChase: boolean, coat: keyof typeof FARM_COATS, scale: number): DogSpot =>
  ({ id, x, z, yaw, look: farmLook(coat, scale, canChase ? 'idle' : 'sitUp'), canChase, radius: 0.42, wag: 0.3 });

/** Shep, larger than life like the rest of the Race's field. */
export const RACE_DOG: AnimalLook = farmLook('brown', 1.2);

/** One of the five on the green (GREEN in dogPlay.ts), each in a stretch of its own while nobody throws a ball. */
const ambler = (
  id: 'bibi' | 'teddy' | 'lili' | 'satchi' | 'chloe',
  temper: Temper,
  [x, z]: [number, number],
  [minX, maxX, minZ, maxZ]: [number, number, number, number],
  radius: number,
  speedMps: number,
  runMps: number
): DogSpot => ({ id, x, z, yaw: Math.PI, look: { model: `dog-${id}`, chews: chewsTheBall(id) }, canChase: false, radius, temper, runMps, stroll: { minX, maxX, minZ, maxZ, speedMps } });

export const DOG_SPOTS: readonly DogSpot[] = [
  farmDog('criterion', -46, 9.5, Math.PI, true, 'brown', 1), // Criterion Hotel start/finish
  farmDog('connell-clowes', 32, -9.2, 0.2, true, 'dark', 0.96),
  farmDog('town-hall', behindKerb('west', 0.9), 32, Math.PI / 2, false, 'red', 0.93), // Town Hall & Opera House footpath barker
  farmDog('courthouse', -144, 56, -Math.PI / 2, true, 'red', 1.04), // on the footpath of Severn Street, behind the Courthouse
  farmDog('quay', 86.5, 46, -Math.PI / 2, false, 'dark', 1.02), // Quay Esplanade barker
  farmDog('wanbrow-ridge', 10, 108.5, 0, true, 'brown', 1.05),
  // Paces: about two walking strides a second at most, and a run its gallop can follow (quadrupedGallop.ts), by the strides in the model.
  ambler('bibi', 'ball', [-57, 206], [-62, -53, 205.5, 208.6], 0.36, 0.76, 5.6),
  ambler('chloe', 'old', [-50, 205.8], [-51.8, -47.6, 205.5, 207], 0.24, 0.33, 0.33),
  ambler('lili', 'sly', [-45, 206], [-46.6, -41, 205.5, 208.6], 0.24, 0.36, 2.8),
  ambler('teddy', 'ball', [-38.8, 206], [-40, -31, 205.5, 208.6], 0.36, 0.73, 6.2),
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
