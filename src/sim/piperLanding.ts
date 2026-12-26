// U-063: where the knocked-down bagpiper lands, and where he jumps to when he gets up.
//
// The piper used to be thrown 1.95 m from the car centre along the push direction and laid flat
// without looking at what stood there, so his body could end inside a crate, a wall or a post
// (Gilles, 19 Dec: lying inside a road crate on East Harbour St). These helpers pick a landing spot
// whose whole lying footprint is clear, and a clear spot for the recovery jump.
//
// Pure functions: the caller passes `isFree(x, z, r)` (walls, prop colliders) so the same logic runs
// in the browser and in the Node tests.

import { carPenetration, carShape, type BoxShape, type CarPose } from './carFootprint';

/** Lying body: from the feet along the head direction. Pipes and drones lie within the same band. */
export const PIPER_LYING = { length: 1.8, radius: 0.34 } as const;
/** Where he plays when the game opens. */
export const PIPER_START = { x: -10, z: 4.2 } as const;
/** Standing body radius used for the recovery jump. */
export const PIPER_STANDING_RADIUS = 0.36;
/** Gap kept from the car body at the moment of landing. */
const CAR_GAP_M = 0.08;

export type IsFree = (x: number, z: number, r: number) => boolean;

export interface Circle {
  x: number;
  z: number;
  r: number;
}

/**
 * Circles covering the lying body: feet at (x, z), head `PIPER_LYING.length` along `headA`
 * (world angle, measured like yaw: direction (sin a, cos a)).
 */
export function lyingFootprint(x: number, z: number, headA: number): Circle[] {
  const r = PIPER_LYING.radius;
  const dx = Math.sin(headA);
  const dz = Math.cos(headA);
  const out: Circle[] = [];
  // Four circles of radius r, centres from r*0.6 to length - r*0.6: overlap so no gap between them.
  const a = r * 0.6;
  const b = PIPER_LYING.length - r * 0.6;
  for (let i = 0; i < 4; i++) {
    const t = a + ((b - a) * i) / 3;
    out.push({ x: x + dx * t, z: z + dz * t, r });
  }
  return out;
}

function clearOfCar(c: Circle, car: CarPose, shape: BoxShape): boolean {
  return carPenetration(car, { kind: 'circle', x: c.x, z: c.z, r: c.r + CAR_GAP_M }, shape).depth <= 0;
}

/** True when the whole lying body is clear of `isFree`'s obstacles and of the car. */
export function lyingSpotIsClear(
  x: number,
  z: number,
  headA: number,
  car: CarPose,
  isFree: IsFree,
  shape: BoxShape = carShape(car)
): boolean {
  const circles = lyingFootprint(x, z, headA);
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (!clearOfCar(c, car, shape) || !isFree(c.x, c.z, c.r)) return false;
  }
  return true;
}

/** True when the lying body touches no obstacle `isFree` knows about (the car is not checked). */
export function lyingClearOfProps(x: number, z: number, headA: number, isFree: IsFree): boolean {
  const circles = lyingFootprint(x, z, headA);
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (!isFree(c.x, c.z, c.r)) return false;
  }
  return true;
}

export interface FallSpot {
  /** Feet position. */
  x: number;
  z: number;
  /** Direction the head lies in (world angle). */
  headA: number;
  /** Group yaw that makes the body (pivot rotated about x by a negative angle) lie along headA. */
  yaw: number;
  /** True when no clear spot was found and he fell where he stood. */
  inPlace: boolean;
}

/** Angles tried, in order: the push direction, then +-30, +-60, +-90 degrees. */
const TURN_STEPS = [0, 1, -1, 2, -2, 3, -3].map((k) => (k * Math.PI) / 6);
/** Throw distances from the car centre, in order. */
const THROWS = [1.95, 1.6, 2.3, 2.6];

/**
 * Pick where the piper lands after the car hits him. He is thrown away from the car and falls on his
 * back with his feet towards it, so his body lies further away along the throw. The push direction
 * comes first; if anything stands there, the throw turns in 30 degree steps and shortens or lengthens.
 * If nothing is clear he falls where he stood, lying along the first direction that is clear, or
 * straight away from the car.
 *
 * The pivot convention: the body pivot is rotated about x by about -0.47 pi, which lays the body
 * along the group's local -z, so the group yaw is the head angle plus pi.
 */
export function chooseFallSpot(
  car: CarPose,
  piperX: number,
  piperZ: number,
  isFree: IsFree,
  shape: BoxShape = carShape(car)
): FallSpot {
  const pushA = Math.atan2(piperX - car.x, piperZ - car.z);
  for (let i = 0; i < TURN_STEPS.length; i++) {
    const a = pushA + TURN_STEPS[i];
    for (let j = 0; j < THROWS.length; j++) {
      const d = THROWS[j];
      const x = car.x + Math.sin(a) * d;
      const z = car.z + Math.cos(a) * d;
      if (lyingSpotIsClear(x, z, a, car, isFree, shape)) return { x, z, headA: a, yaw: a + Math.PI, inPlace: false };
    }
  }
  // Nothing clear: fall in place, lying along whichever of 12 directions is clear of props.
  for (let k = 0; k < 12; k++) {
    const a = pushA + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
    if (lyingSpotIsClear(piperX, piperZ, a, car, isFree, shape)) {
      return { x: piperX, z: piperZ, headA: a, yaw: a + Math.PI, inPlace: true };
    }
  }
  return { x: piperX, z: piperZ, headA: pushA, yaw: pushA + Math.PI, inPlace: true };
}

/**
 * Where the piper stands up: 3 m from the car, away from it, turned in 30 degree steps if a prop or
 * wall stands there; returns the current spot when none is clear.
 */
export function chooseRecoverySpot(
  car: CarPose,
  piperX: number,
  piperZ: number,
  isFree: IsFree,
  shape: BoxShape = carShape(car),
  distance = 3.0
): { x: number; z: number; moved: boolean } {
  const awayA = Math.atan2(piperX - car.x, piperZ - car.z);
  const r = PIPER_STANDING_RADIUS;
  for (let i = 0; i < TURN_STEPS.length; i++) {
    const a = awayA + TURN_STEPS[i];
    const x = car.x + Math.sin(a) * distance;
    const z = car.z + Math.cos(a) * distance;
    if (clearOfCar({ x, z, r }, car, shape) && isFree(x, z, r)) return { x, z, moved: true };
  }
  return { x: piperX, z: piperZ, moved: false };
}
