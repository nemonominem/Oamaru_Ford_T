// The vehicles the player can drive, one row each: every number in which one differs from another. The driving model
// (physics.ts), the crashes (contacts/), the harbour and whatever keeps out of the car's way read the row of the vehicle
// in play (`state.vehicle`); no other file holds a size, a weight or a ratio of a car. What belongs to the road (grip by
// surface and weather) is ROAD in physics.ts, the same for all.
//
// Frame: metres from the middle between the axles, +z forward, +x to the left.
import type { GearSelection } from '../types';

export type VehicleId = 'model-t';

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
}

export const VEHICLE_SPECS: Readonly<Record<VehicleId, VehicleSpec>> = {
  'model-t': {
    name: 'Ford Model T',
    chassis: {
      massKg: 580,
      wheelRadius: 0.38,
      wheelbase: 2.54,
      halfTrack: 0.71,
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
    // Measured from the rendered meshes (mudguards and running boards at +-0.805 m, radiator and front mudguards to +1.73 m,
    // rear mudguards to -1.73 m) with __oamaruQa.carIntrusionAudit().carFootprint, rounded up by a centimetre.
    footprint: { halfWidth: 0.815, front: 1.74, rear: 1.74 },
  },
};

/** Furthest corner of a plan from its centre: what a quick "is it anywhere near" test must allow for. */
export const reachOf = (s: BoxShape): number => Math.hypot(Math.max(s.front, s.rear), s.halfWidth);
