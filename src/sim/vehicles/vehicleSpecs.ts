// The vehicles the player can drive, one row each: every number in which one differs from another. The driving model
// (physics.ts), the crashes (contacts/), the harbour and whatever keeps out of the car's way read the row of the vehicle
// in play (`state.vehicle`); no other file holds a size, a weight or a ratio of a car. What belongs to the road (grip by
// surface and weather) is ROAD in physics.ts, the same for all.
//
// Frame: metres from the middle between the axles, +z forward, +x to the left.
import { FORD, FORD_FOOTPRINT } from './fordTable';
import type { GearSelection, TrialMode } from '../types';

export type VehicleId = 'model-t' | 'searle-bus';

/** An oriented rectangle: `front` and `rear` along its heading, `halfWidth` across it. */
export interface BoxShape {
  halfWidth: number;
  front: number;
  rear: number;
}

export interface VehicleSpec {
  name: string;
  chassis: {
    massKg: number;
    wheelRadius: number;
    wheelbase: number;
    halfTrack: number;
    /** Share of the weight on each axle, standing still. */
    frontWeightShare: number;
    rearWeightShare: number;
    cgHeightM: number;
    /** Yaw inertia as a share of mass x (half the wheelbase) squared. */
    yawInertiaFactor: number;
    maxSteerRad: number;
    corneringStiffnessBase: number;
    skidYawDamping: number;
  };
  drive: {
    diffRatio: number;
    /** Gearbox ratio by gear; reverse is negative. */
    gears: Readonly<Record<Exclude<GearSelection, 'N'>, number>>;
    torqueNm: number;
  };
  /** Both brakes work on the rear wheels. */
  brakes: {
    serviceMaxN: number;
    parkMaxN: number;
  };
  air: { frontalAreaM2: number; dragCoeff: number };
  /** The body's plan, for everything that must not stand in it (carFootprint.ts). */
  footprint: BoxShape;
  /** The driver's place (wheel, pedals, both front seats) from where its parts are given (steeringWheel.ts, driverRig.ts, FRONT_SEAT in carSeats.ts): [x, y, z]. */
  cab: readonly [number, number, number];
  /** How much higher than given there the people sit, wheel and pedals staying where they are. */
  sitUp: number;
}

export const VEHICLE_SPECS: Readonly<Record<VehicleId, VehicleSpec>> = {
  'model-t': {
    name: 'Ford Model T',
    chassis: {
      massKg: 580,
      wheelRadius: FORD.wheel.radius,
      wheelbase: FORD.wheel.base,
      halfTrack: FORD.wheel.trackHalf,
      frontWeightShare: 0.48,
      rearWeightShare: 0.52,
      cgHeightM: 0.66,
      yawInertiaFactor: 0.88,
      maxSteerRad: 0.56,
      corneringStiffnessBase: 5.4,
      skidYawDamping: 3.4,
    },
    drive: { diffRatio: 3.63, gears: { LOW: 2.75, HIGH: 1.0, REV: -4.0 }, torqueNm: 112 },
    // Transmission drum by the pedal, hub drums by the lever; no front brakes on a 1914 Model T.
    brakes: { serviceMaxN: 3450, parkMaxN: 4500 },
    air: { frontalAreaM2: 1.95, dragCoeff: 0.85 },
    footprint: FORD_FOOTPRINT,
    cab: FORD.cab,
    sitUp: FORD.sitUp,
  },
  // Sizes from the photograph (H-092; how: searleBus.ts). Everything else is an ESTIMATE for a 30 hp touring chassis of 1912-14
  // with a bus body: the weight with a driver, the ratios of a three-speed box (first and top, no second in the model), the brakes.
  'searle-bus': {
    name: "Searle's town bus",
    chassis: {
      massKg: 1250,
      wheelRadius: 0.432,
      wheelbase: 2.74,
      halfTrack: 0.71,
      frontWeightShare: 0.44,
      rearWeightShare: 0.56,
      cgHeightM: 0.82,
      yawInertiaFactor: 1.0,
      maxSteerRad: 0.52,
      corneringStiffnessBase: 5.0,
      skidYawDamping: 3.4,
    },
    drive: { diffRatio: 4.0, gears: { LOW: 3.2, HIGH: 1.0, REV: -4.0 }, torqueNm: 165 },
    brakes: { serviceMaxN: 6800, parkMaxN: 8800 },
    air: { frontalAreaM2: 2.7, dragCoeff: 0.95 },
    // Spring horns in front, the rear step behind, mudguards at the sides (tests/vehicleSpecs.test.mjs holds it to the body).
    footprint: { halfWidth: 0.84, front: 1.89, rear: 2.82 },
    // The wheel in the picture is 25 cm higher; 20 keeps the feet above the door's lower edge.
    cab: [-0.08, 0.2, -0.16],
    sitUp: 0,
  },
};

/** Furthest corner of a plan from its centre: what a quick "is it anywhere near" test must allow for. */
export const reachOf = (s: BoxShape): number => Math.hypot(Math.max(s.front, s.rear), s.halfWidth);

export const validVehicle = (id: string | null): VehicleId => (id !== null && Object.hasOwn(VEHICLE_SPECS, id) ? (id as VehicleId) : 'model-t');

/** The vehicle in play: the one chosen, but the Race is run in Fords and Arthur teaches the Ford. */
export const vehicleInPlay = (chosen: VehicleId, mode: TrialMode, lesson: boolean): VehicleId => (mode === 'race' || lesson ? 'model-t' : chosen);
