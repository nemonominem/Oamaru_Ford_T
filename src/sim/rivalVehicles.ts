/**
 * What the traffic has to know about each kind of machine that drives the circuit against the player: one row each, plain numbers. The
 * shape itself is drawn by vehicles/buick25.ts and vehicles/triumph.ts; pace, place on the grid and name belong to the entrant's own row in
 * oamaruTraffic.ts. A new kind of rival is a new row here.
 */
import type { RoadUser } from './render/surfaceTable';
import type { RaceEntrantCategory } from './types';
import { BUICK } from './vehicles/buickTable';
import { TRIUMPH } from './vehicles/triumphTable';
import type { BoxShape } from './vehicles/vehicleSpecs';

/** Everybody in the Race, the player included: this machine's rows, two bicycles and five animals (tests/triumphRace.test.mjs counts them). */
export const RACE_ENTRANTS = 12;

export interface RivalVehicle {
  category: RaceEntrantCategory;
  /** Out in the Race only. */
  raceOnly: boolean;
  /** The body the other drivers steer round (circuitDriving.ts), and half the width he keeps clear of an island in the road. */
  radius: number;
  halfWidth: number;
  /** How far ahead he looks, how far from the middle of the road he goes, and how fast he moves over (m/s, and easing). */
  lookAheadM: number;
  maxLaneHalf: number;
  sideMps: number;
  laneEase: number;
  /** From his middle to his front, for the stop line at the level crossing. */
  noseM: number;
  /** Plan shape for crashes, and what it weighs in one; without a weight it is taken as a Ford. */
  box: BoxShape;
  massKg?: number;
  /** The dust it raises. */
  dust: RoadUser;
  wheelRadius: number;
  /** Where the wheels touch the road: half the track and half the wheelbase. Half a track of 0 is a machine on two wheels, which leans. */
  trackHalf: number;
  axleHalf: number;
}

export const RIVAL_VEHICLES = {
  // Box measured from the drawn car: 3.18-3.28 m long, 1.72 m across.
  buick: {
    category: 'car', raceOnly: false, radius: 1.55, halfWidth: 1, lookAheadM: 16.5, maxLaneHalf: 4.6, sideMps: 1.7, laneEase: 2.6, noseM: 2,
    box: { halfWidth: 0.88, front: 1.72, rear: 2.0 }, dust: 'motorCar', wheelRadius: BUICK.wheel.radius, trackHalf: BUICK.trackHalf, axleHalf: BUICK.wheelbase / 2,
  },
  // Across: the rider's elbows and the bags. Along: the front tyre, and the back one with the load on the carrier.
  triumph: {
    category: 'motorcycle', raceOnly: true, radius: 0.75, halfWidth: 0.45, lookAheadM: 14, maxLaneHalf: 5, sideMps: 2.1, laneEase: 3, noseM: 1.1,
    box: { halfWidth: 0.4, front: 0.99, rear: 1.02 }, massKg: TRIUMPH.massKg, dust: 'motorCycle', wheelRadius: TRIUMPH.wheel.radius, trackHalf: 0, axleHalf: TRIUMPH.wheelbase / 2,
  },
} as const satisfies Record<string, RivalVehicle>;
export type RivalVehicleId = keyof typeof RIVAL_VEHICLES;

/** How a machine on two wheels leans: with the bend and the speed, never past `max`, and rocking for as long as a blow has shaken its rider. */
export const LEAN = { max: 0.32, ease: 4, rockRad: 0.16, rockHz: 1.9 } as const;
const G = 9.81;

/** Lean to the left that balances a turn, radians; `yawRate` is how fast the heading turns to the left, rad/s. */
export const balancedLean = (speedMps: number, yawRate: number): number => Math.max(-LEAN.max, Math.min(LEAN.max, Math.atan((speedMps * yawRate) / G)));

/** Rocking after a blow, radians, dying away over the `shakenSec` that are left of `forSec`. */
export const rockAfterBlow = (shakenSec: number, forSec: number, elapsed: number): number =>
  shakenSec > 0 ? LEAN.rockRad * (shakenSec / forSec) * Math.sin(2 * Math.PI * LEAN.rockHz * elapsed) : 0;
