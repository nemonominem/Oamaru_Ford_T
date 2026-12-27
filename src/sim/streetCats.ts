import { behindKerb } from './thamesStreet';
import type { AnimalLook } from './animalFigures';

/**
 * The cats of the town: where each lives, its coat and what it does. Plain numbers, read by the traffic (behaviour, collisions) and
 * the tests; animalFigures.ts draws them. A new cat is a new row, a new coat a row in CAT_COATS. A cat steers by its strip and the player's
 * car only, so no strip may cross anything that stands there (tests/railClearway.test.mjs).
 */

/** All the cats are one tabby model whose picture holds only light and dark; the coat multiplies it (tools/assets/fur_prep.py, "to dye"). */
export const CAT_COATS = {
  ginger: 0xe59a4e,
  dark: 0x5a524c,
  grey: 0xa8a49c,
  cream: 0xfff3dc,
} as const;

const cat = (coat: keyof typeof CAT_COATS, scale: number, rest: 'idle' | 'sitUp' = 'idle'): AnimalLook => ({
  model: 'cat-tabby', coat: CAT_COATS[coat], scale, rest, gallop: 'cat',
});

export interface CatSpot {
  id: string;
  x: number;
  z: number;
  look: AnimalLook;
  /** Sits at its place and only leaves it to get away from a car; the others wander about their patch. */
  sit: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CAT_SPOTS: readonly CatSpot[] = [
  { id: 'criterion', x: -52, z: 10.15, look: cat('ginger', 1.05, 'sitUp'), sit: true, minX: -60, maxX: -44, minZ: 9.55, maxZ: 10.55 },
  { id: 'harbour-street', x: 26, z: -10.05, look: cat('dark', 1), sit: false, minX: 16, maxX: 42, minZ: -10.45, maxZ: -9.35 },
  { id: 'quay', x: 86.45, z: 34, look: cat('grey', 1.08, 'sitUp'), sit: true, minX: 85.8, maxX: 87.3, minZ: 26, maxZ: 46 },
  { id: 'town-hall', x: behindKerb('west', -0.9), z: -10, look: cat('cream', 0.94), sit: false, minX: behindKerb('west', 0), maxX: behindKerb('west', -2.1), minZ: -14, maxZ: -7.2 },
];

/** The Harbour Street Cat of the Race, larger than life like the rest of its field. */
export const RACE_CAT: AnimalLook = cat('ginger', 1.3);
