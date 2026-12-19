import type { BoxShape } from './carFootprint';

/**
 * The grazing loose horses (P-12 organic route: generated horse-draught-1914, coat recoloured per horse).
 * One table for where they stand and how much room they take, so the game and tests/looseHorses.test.mjs
 * read the same numbers.
 *
 * Rule: a grazing horse stands on open grass, its whole collision box (plus LOOSE_HORSE_CLEARANCE_M) clear of
 * roads, footpaths, buildings, trees and poles. The earlier spots (-72, 10) and (34, -42) were on a Thames St
 * footpath and inside the Harbour St North Arcade (invisible); found 19 Dec 2026 with in-game shots.
 */
export interface LooseHorseSpot {
  x: number;
  z: number;
  /** Heading: forward is (sin yaw, cos yaw). */
  yaw: number;
  coat: 'dappleGrey' | 'chestnut';
}

export const LOOSE_HORSE_SPOTS: readonly LooseHorseSpot[] = [
  { x: -33, z: 24, yaw: Math.PI * 0.8, coat: 'dappleGrey' },
  { x: -15, z: -42, yaw: -0.6, coat: 'chestnut' },
];

/**
 * C-123 plan box (metres from the horse's origin). Covers the manifest bounds of horse-draught-1914 (nose 1.65 m
 * ahead, tail 1.03 m behind, 0.69 m across); the primitive fallback (2.42 m, 0.68 m) fits inside.
 * tests/assets.test.mjs checks it against the manifest.
 */
export const LOOSE_HORSE_BOX: BoxShape = { halfWidth: 0.36, front: 1.68, rear: 1.18 };

export const LOOSE_HORSE_CLEARANCE_M = 0.5;
