import type { AnimalLook } from './animalFigures';

/**
 * The kiwi that crosses the car's way on a Pre-Race night: how it looks and how it goes about its night, plain numbers. When it comes, how it
 * gets away and the grudge the town bears for it are in oamaruTraffic.ts; animalFigures.ts draws it.
 */
export const NIGHT_KIWI: AnimalLook = { model: 'kiwi-brown', scale: 1.1, rest: 'probe' };

export const KIWI_WAYS = {
  walkMps: 0.45,
  /** It walks a while and feels about in the ground a while: so much of each round it stands. */
  roundSec: 11,
  probesFor: 0.55,
  /** Away from the car: m/s, and for how long before it is gone. */
  dodgeMps: 14.5,
  dodgeSec: 0.82,
} as const;
