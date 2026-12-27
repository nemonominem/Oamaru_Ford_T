import { THAMES_CENTRE_X, behindKerb, fromFront } from './thamesStreet';
import type { ColliderBox } from './types';

/**
 * The Race course through Thames Street (A-031): the street is 31 m from kerb to kerb, the course is roped off to 21 m, so
 * that two can pass side by side on either side of the trees and nobody gains by cutting its two corners, and the town stands between rope and kerb. Plain numbers, no three.js.
 *
 * A guess: no report read so far says how a crowd was held back at a New Zealand motor event of about 1914, and none was held in
 * the streets (H-021). Posts with rope, and wool bales at the corners, are what the town had to hand.
 *
 * render/raceCourseMesh.ts draws these rows and terrain.ts makes them solid, both in the Race only.
 */
export const COURSE = {
  /** From the middle of the street to the rope. */
  half: 10.6,
  postM: { every: 3.6, high: 1.12, thick: 0.09 },
  /** Heights of the two ropes at a post, how far they hang between posts, how thick they are. */
  ropeM: { at: [0.55, 1.02], sag: 0.07, thick: 0.035 },
  /** Depth of the solid rope, and where the first row of people stands behind it. */
  solidM: 0.3,
  crowdBehindM: 1.5,
} as const;

/** Where the crowd at the rope stands on either side. */
export const courseCrowdX = (side: 'west' | 'east'): number => THAMES_CENTRE_X + (side === 'west' ? -1 : 1) * (COURSE.half + COURSE.crowdBehindM);

const W = THAMES_CENTRE_X - COURSE.half;
const E = THAMES_CENTRE_X + COURSE.half;
/** The barricades reach this far from the middle of the street. */
const [BARRICADE_W, BARRICADE_E] = [THAMES_CENTRE_X - 8, THAMES_CENTRE_X + 8];
const WEST_WALL = fromFront('west', -1);
const EAST_WALL = fromFront('east', -1);

export interface CourseRope {
  id: string;
  /** Straight along x or along z. */
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
}

/** Open where the railway crosses, four metres: trains run during the Race too. Nobody gains by it, since the rope goes on beyond. */
export const COURSE_ROPES: readonly CourseRope[] = [
  // West side: from the north loop's inner corner to the barricade south of the wharf road.
  { id: 'west-north-corner', from: [WEST_WALL, -140], to: [W, -140] },
  { id: 'west-mill', from: [W, -140], to: [W, -106] },
  { id: 'west-town', from: [W, -102], to: [W, 9] },
  // East side: from the barricade in the north to the corner of the wharf road.
  { id: 'east-mill', from: [E, -156], to: [E, -106] },
  { id: 'east-town', from: [E, -102], to: [E, -7.6] },
  { id: 'east-wharf-corner', from: [E, -7.6], to: [EAST_WALL, -7.6] },
  { id: 'east-wharf-end', from: [EAST_WALL, -7.6], to: [EAST_WALL, -11] },
  // From the ends of the two barricades that shut the street to its fronts.
  { id: 'south-west', from: [WEST_WALL, 12], to: [BARRICADE_W, 12] },
  { id: 'south-east', from: [BARRICADE_E, 12], to: [EAST_WALL, 12] },
  { id: 'wansbeck-west', from: [WEST_WALL, 107], to: [BARRICADE_W, 107] },
  { id: 'wansbeck-east', from: [BARRICADE_E, 107], to: [EAST_WALL, 107] },
];

/** Wool bales on the inside of the two corners. */
export const COURSE_BALES: readonly { x: number; z: number; yaw: number }[] = [
  { x: W + 0.1, z: -139.2, yaw: 1.5 },
  { x: W - 0.75, z: -140.2, yaw: 0.06 },
  { x: E - 0.1, z: -8.4, yaw: 1.62 },
  { x: E + 0.75, z: -7.4, yaw: -0.05 },
];

export const COURSE_ROPE_LABEL = 'Race course rope';
export const COURSE_BALE_LABEL = 'Race course bales';

/** Ropes and bales as the car meets them; there in the Race only (`isBlockade`). */
export function raceCourseSolids(): ColliderBox[] {
  const r = COURSE.solidM / 2;
  const ropes = COURSE_ROPES.map(({ from, to }): ColliderBox => ({
    minX: Math.min(from[0], to[0]) - r, maxX: Math.max(from[0], to[0]) + r,
    minZ: Math.min(from[1], to[1]) - r, maxZ: Math.max(from[1], to[1]) + r,
    label: COURSE_ROPE_LABEL, isBlockade: true,
  }));
  const bales = COURSE_BALES.map(({ x, z, yaw }): ColliderBox => {
    const along = Math.abs(Math.cos(yaw)) > 0.7;
    const [hx, hz] = along ? [0.62, 0.38] : [0.38, 0.62];
    return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, label: COURSE_BALE_LABEL, isBlockade: true };
  });
  return [...ropes, ...bales];
}
