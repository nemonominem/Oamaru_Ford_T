import type { AnimalLook } from './animalFigures';

/**
 * The kiwi that crosses the car's way on a Pre-Race night: how it looks and how it goes about its night, plain numbers. When it comes, how it
 * gets away and the grudge the town bears for it are in oamaruTraffic.ts; animalFigures.ts draws it.
 */
export const NIGHT_KIWI: AnimalLook = { model: 'kiwi-brown', scale: 1.1, rest: 'probe', comesLater: true };

export const KIWI_WAYS = {
  walkMps: 0.45,
  /** It walks a while and feels about in the ground a while: so much of each round it stands. */
  roundSec: 11,
  probesFor: 0.55,
  /** Away from the car: m/s, and for how long before it is gone. */
  dodgeMps: 14.5,
  dodgeSec: 0.82,
} as const;

/**
 * The car's lamps light the road for some eight metres, and the kiwi is off at `threatened` in oamaruTraffic.ts, well before that: without
 * help the driver never sees it. So ahead of the car, where real lamps would still pick out a brown bird and its pale bill, it gives back
 * more light. `fullM`: from here on out all of it; nearer than `noneM` the lamps themselves do.
 */
export const KIWI_IN_LAMPS = { times: 7, noneM: 7, fullM: 13, fadesM: 26, goneM: 34, beamCos: [0.82, 0.94] } as const;

const smooth = (x: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How many times its light, for a kiwi so far from the car; `ahead`: cosine of the angle off the way the car points. */
export function kiwiInLamps(distanceM: number, ahead: number): number {
  const { times, noneM, fullM, fadesM, goneM, beamCos } = KIWI_IN_LAMPS;
  return 1 + (times - 1) * smooth(distanceM, noneM, fullM) * (1 - smooth(distanceM, fadesM, goneM)) * smooth(ahead, beamCos[0], beamCos[1]);
}
