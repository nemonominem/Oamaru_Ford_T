// How a driver's own habits move the wheel (U-078). Plain numbers, one row per habit; the player's steering is added on top, so
// a wander is always the player's to correct. Off in the Race and in the lesson, where the car must do what it is told.
import type { TrialMode } from './types';

export interface SteeringManner {
  /** Furthest the wheel wanders by itself, as a share of full lock. Reached at `fullMps`; less when faster, where the same
   *  turn of the wheel carries the car much further aside. */
  reach: number;
  /** Two slow swings that never fall into step, so that the wander cannot be learnt by heart. Seconds for each. */
  swingSec: readonly [number, number];
  /** No wander below the first speed, most of it at the second, m/s. */
  fromMps: number;
  fullMps: number;
}

/** Archie Drysdale: small, and slow enough to be answered in time. The numbers are held by tests/driverTalk.test.mjs. */
export const WANDERING: SteeringManner = { reach: 0.04, swingSec: [7.3, 4.1], fromMps: 1.5, fullMps: 5 };

/** What to add to the player's steering (-1 to 1) at `t` seconds. */
export function wander(manner: SteeringManner | undefined, t: number, speedMps: number, now: { trialMode: TrialMode; lesson: boolean }): number {
  if (!manner || now.trialMode === 'race' || now.lesson) return 0;
  const speed = Math.abs(speedMps);
  const bySpeed = speed > manner.fullMps ? manner.fullMps / speed : Math.max(0, (speed - manner.fromMps) / (manner.fullMps - manner.fromMps));
  const [slow, quick] = manner.swingSec;
  return manner.reach * bySpeed * (0.65 * Math.sin((2 * Math.PI * t) / slow) + 0.35 * Math.sin((2 * Math.PI * t) / quick));
}

/** Near the end of a swing, at a speed where it shows: time for the driver to explain it. `steer` is what wander() gave. */
export const hasWandered = (manner: SteeringManner | undefined, steer: number) => !!manner && Math.abs(steer) > manner.reach * 0.35;
