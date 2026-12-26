import type { AnimalLook } from './animalFigures';

/**
 * The geese of the town: where each lives and how large it is. Plain numbers, read by the traffic (behaviour, collisions) and the tests;
 * animalFigures.ts draws them. A new goose is a new row. Like a cat, a goose steers by its strip and the player's car only, so no strip
 * may cross anything that stands there (tests/railClearway.test.mjs).
 */
const goose = (scale: number, rest: 'idle' | 'flap' = 'idle'): AnimalLook => ({ model: 'goose-grey', scale, rest });

export interface GooseSpot {
  id: string;
  x: number;
  z: number;
  look: AnimalLook;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const HARBOUR_STREET = { minX: 34, maxX: 58, minZ: 9.35, maxZ: 10.45 };
const QUAY = { minX: 85.9, maxX: 87.2, minZ: 20, maxZ: 40 };

/** Along the south kerb of Harbour Street, and on a short stretch of the quay. */
export const GOOSE_SPOTS: readonly GooseSpot[] = [
  { id: 'harbour-gander', x: 42, z: 9.7, look: goose(1.08), ...HARBOUR_STREET },
  { id: 'harbour-second', x: 46, z: 10.05, look: goose(0.96), ...HARBOUR_STREET },
  { id: 'harbour-third', x: 50, z: 9.55, look: goose(1), ...HARBOUR_STREET },
  { id: 'harbour-last', x: 54, z: 10.15, look: goose(0.92), ...HARBOUR_STREET },
  { id: 'quay-gander', x: 86.5, z: 28, look: goose(1.06), ...QUAY },
  { id: 'quay-goose', x: 86.2, z: 32, look: goose(0.95), ...QUAY },
];

/** What a goose does: m, m/s and seconds. */
export const GOOSE_WAYS = {
  /** It runs from a car this near that moves or hoots, and goes on for so long. */
  startledM: 13,
  runsForSec: 2.2,
  runMps: 2.6,
  walkMps: 0.42,
  /** It walks a while and stands a while: so much of each round it stands and looks about. */
  roundSec: 26,
  standsFor: 0.4,
} as const;

/** The Sumpter Wharf Goose of the Race, larger than life like the rest of its field. At the start it beats its wings. */
export const RACE_GOOSE: AnimalLook = goose(1.25, 'flap');
