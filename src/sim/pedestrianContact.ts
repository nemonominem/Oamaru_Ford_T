// U-054: how people on foot meet the Model T.
//
// Two rules, kept here as plain functions so the sim tests can check them without a renderer:
// 1. A person who walks or runs at the car stops at the car's side, a little outside its body,
//    instead of walking into it (grudge chasers in kiwi-grudge-night used to run straight in).
// 2. A person on foot never pushes the car about. The car is pushed back only when it is the one
//    driving into the person; when the person walks into a slow or stopped car, the person
//    staggers back and the car stays where it is.

import { MODEL_T_FOOTPRINT, keepFigureOutsideCar } from './carFootprint';

/** Model T body from its centre, in metres: the shared C-123 footprint (carFootprint.ts). */
export const CAR_HALF_LENGTH_M = MODEL_T_FOOTPRINT.front;
export const CAR_HALF_WIDTH_M = MODEL_T_FOOTPRINT.halfWidth;
/** Gap a person on foot keeps from the car's body. Wider than the soft-contact radius so no contact fires. */
export const PEDESTRIAN_STANDOFF_M = 0.55;

/**
 * Moves a point to the outside of the car's body grown by `margin`, along the nearest side.
 * `carYaw` follows the game's convention: forward = (sin yaw, cos yaw).
 * Returns the same point when it is already outside. Same rule as every other figure (C-123).
 */
export function keepOutsideCar(
  px: number,
  pz: number,
  carX: number,
  carZ: number,
  carYaw: number,
  margin = PEDESTRIAN_STANDOFF_M
): { x: number; z: number; moved: boolean } {
  return keepFigureOutsideCar(px, pz, 0, { x: carX, z: carZ, yaw: carYaw }, margin);
}

/**
 * One frame of a person running at the car: moves at most `speed * dt` towards it and never
 * closer than the car's body plus the standoff gap.
 */
export function stepChaserTowardCar(
  px: number,
  pz: number,
  carX: number,
  carZ: number,
  carYaw: number,
  speed: number,
  dt: number
): { x: number; z: number; atCar: boolean } {
  const toX = carX - px;
  const toZ = carZ - pz;
  const len = Math.hypot(toX, toZ) || 1;
  const stepLen = Math.min(len, Math.max(0, speed) * dt);
  const nx = px + (toX / len) * stepLen;
  const nz = pz + (toZ / len) * stepLen;
  const kept = keepOutsideCar(nx, nz, carX, carZ, carYaw);
  return { x: kept.x, z: kept.z, atCar: kept.moved };
}

/**
 * One frame of a person walking back to a point (their place on the footpath) at walking speed.
 * Returns `arrived` once within 0.3 m, so the caller can hand them back to their footpath walk.
 */
export function stepWalkerToward(
  px: number,
  pz: number,
  tx: number,
  tz: number,
  speed: number,
  dt: number
): { x: number; z: number; arrived: boolean } {
  const dx = tx - px;
  const dz = tz - pz;
  const len = Math.hypot(dx, dz);
  const stepLen = Math.max(0, speed) * dt;
  if (len <= 0.3 || len <= stepLen) return { x: tx, z: tz, arrived: true };
  return { x: px + (dx / len) * stepLen, z: pz + (dz / len) * stepLen, arrived: false };
}

/**
 * Share of the soft-contact penetration that moves the car. People on foot move the car only
 * while the car itself is moving into them (closing speed above 0.05 m/s and the car above
 * 0.15 m/s), so even a creeping car still meets a solid person; a person walking into a stopped
 * car moves nothing. Cyclists and animals keep the old shares.
 */
export function softContactCarPush(
  kind: string,
  relNormalSpeed: number,
  carSpeedMps: number
): number {
  if (kind === 'pedestrian') {
    const carDrivesIn = relNormalSpeed < -0.05 && carSpeedMps > 0.15;
    return carDrivesIn ? 0.36 : 0;
  }
  return kind === 'cyclist' ? 0.58 : 0.36;
}
