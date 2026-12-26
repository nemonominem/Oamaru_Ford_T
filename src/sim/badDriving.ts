// U-061: which bystander warning (if any) the car's driving earns this frame.
// One pure rule table, read by OamaruViewport.tsx and by tests/badDriving.test.mjs.
//
// Order is rank: the first matching row wins. A slide on grass or mud is an off-road
// fault, never a 'skid': the skid pool speaks of the motorcar sliding, and before U-061
// it fired on the verge between 3.2 and 3.5 m/s, where 'offroad' had not yet started.
import type { BadDrivingReason } from './streetVoices';
import type { SurfaceType, TrialMode } from './types';

/** Slide (VehicleState.slideIntensity) above which the car counts as sliding. */
export const SKID_SLIP_RATIO = 0.4;
/** Speed (m/s) above which a slide counts, on any surface (about 7 mph). */
export const SKID_MIN_SPEED_MPS = 3.2;
/** Speed (m/s) above which plain driving on grass or mud counts as off-road (about 8 mph). */
export const OFFROAD_MIN_SPEED_MPS = 3.5;
export const SPEEDING_MPH = 21;

/** Bystander distance (m) inside which each kind of fault is noticed. */
export const NOTICE_DIST = {
  speeding: 23,
  offroad: 24,
  skid: 22,
  hornSpam: 21,
} as const;

export function isSoftSurface(surface: SurfaceType | string | null | undefined): boolean {
  return surface === 'grass' || surface === 'mud';
}

export interface BadDrivingInput {
  impactStrength: number;
  trialMode: TrialMode;
  nearestCrowdDist: number;
  speedMph: number;
  speedMps: number;
  surface: SurfaceType | string | null | undefined;
  /** How hard the car slides, front or rear, whichever is more (VehicleState.slideIntensity): in a corner taken too fast it is the front. Not wheels that spin at a full start (C-185). */
  tyreSlip: number;
  hornFired: boolean;
  sheepPanicIntensity: number;
  badDrivingMomentum: number;
}

export function isSliding(tyreSlip: number, speedMps: number): boolean {
  return tyreSlip > SKID_SLIP_RATIO && speedMps > SKID_MIN_SPEED_MPS;
}

export function classifyBadDriving(i: BadDrivingInput): BadDrivingReason | null {
  if (i.impactStrength > 0.22) return 'impact';
  if (i.trialMode !== 'race' && i.nearestCrowdDist < NOTICE_DIST.speeding && i.speedMph > SPEEDING_MPH) {
    return 'speeding';
  }
  const soft = isSoftSurface(i.surface);
  const sliding = isSliding(i.tyreSlip, i.speedMps);
  if (soft && i.nearestCrowdDist < NOTICE_DIST.offroad && (i.speedMps > OFFROAD_MIN_SPEED_MPS || sliding)) {
    return 'offroad';
  }
  if (!soft && i.nearestCrowdDist < NOTICE_DIST.skid && sliding) return 'skid';
  if (i.hornFired && i.nearestCrowdDist < NOTICE_DIST.hornSpam) return 'hornSpam';
  if (i.sheepPanicIntensity > 0.42 && i.badDrivingMomentum > 0.22) return 'livestock';
  return null;
}
