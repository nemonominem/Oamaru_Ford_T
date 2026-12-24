/**
 * Street people (C-141): what someone standing in the street does. Gilles, 24 Dec 2026: "in pre-race ... people should largely
 * go about their business", and in the race "two arms, or clapping, or just being normal and looks at the scene, talking to each
 * other. It's not a Nurmberg rally!" So nobody cheers outside a race that is under way, and then only while somebody is racing
 * past; most onlookers just watch or talk. motion.ts says how each of these looks.
 */
import type { ActionId } from './motion';

/** What a person came for: the talkers talk, the others are more or less easily carried away. */
export type Temper = 'cheering' | 'discussing' | 'watching';
type Pastime = Extract<ActionId, 'stand' | 'talk' | 'applaud' | 'cheer'>;

/** Out of 100, while a racer goes by. */
export const RACE_MIX: Record<Temper, Record<Pastime, number>> = {
  cheering: { stand: 38, talk: 14, applaud: 26, cheer: 22 },
  watching: { stand: 72, talk: 10, applaud: 14, cheer: 4 },
  discussing: { stand: 22, talk: 66, applaud: 9, cheer: 3 },
};
/** Out of 100, at any other time. */
export const DAILY_MIX: Record<Temper, Record<Pastime, number>> = {
  cheering: { stand: 55, talk: 45, applaud: 0, cheer: 0 },
  watching: { stand: 90, talk: 10, applaud: 0, cheer: 0 },
  discussing: { stand: 12, talk: 88, applaud: 0, cheer: 0 },
};

/** Racers closer than this are worth a cheer, m: a different distance for each person, so a street wakes up one by one. */
const REACH_M: readonly [number, number] = [13, 30];
/** People change what they do every so often, each at their own time, s. */
const SPELL_S: readonly [number, number] = [11, 21];
/** A moving car or cart turns heads inside this distance, m. */
export const LOOKS_WITHIN_M = 32;

const hash = (n: number) => {
  const v = Math.sin(n * 91.7 + 47.3) * 24634.6345;
  return v - Math.floor(v);
};

/** `nearestRacerM`: the nearest moving competitor, the player included; Infinity when no race is under way. */
export function pastime(temper: Temper, seed: number, elapsed: number, nearestRacerM: number): Pastime {
  const reach = REACH_M[0] + (REACH_M[1] - REACH_M[0]) * hash(seed + 0.7);
  const spell = SPELL_S[0] + (SPELL_S[1] - SPELL_S[0]) * hash(seed + 0.3);
  const mix = (nearestRacerM < reach ? RACE_MIX : DAILY_MIX)[temper];
  let left = 100 * hash(seed * 3.1 + 17 * Math.floor(elapsed / spell + hash(seed + 0.9)));
  for (const id of Object.keys(mix) as Pastime[]) {
    left -= mix[id];
    if (left < 0) return id;
  }
  return 'stand';
}

/** What moves in the street this tick: things to look at, and among them the racers. Filled once, asked by everyone. */
export class Movers {
  private readonly at: number[] = [];
  private readonly races: boolean[] = [];
  private readonly found = { m: Infinity, x: 0, z: 0, racerM: Infinity };

  clear(): void {
    this.at.length = this.races.length = 0;
  }

  add(x: number, z: number, speedMps: number, racing: boolean): void {
    if (speedMps < 1) return;
    this.at.push(x, z);
    this.races.push(racing);
  }

  /** The nearest moving thing and how far the nearest racer is. The answer is reused by the next call. */
  near(x: number, z: number): Readonly<{ m: number; x: number; z: number; racerM: number }> {
    const { found } = this;
    found.m = found.racerM = Infinity;
    for (let i = 0; i < this.races.length; i++) {
      const m = Math.hypot(this.at[i * 2] - x, this.at[i * 2 + 1] - z);
      if (m < found.m) {
        found.m = m;
        found.x = this.at[i * 2];
        found.z = this.at[i * 2 + 1];
      }
      if (this.races[i] && m < found.racerM) found.racerM = m;
    }
    return found;
  }
}

/** Bearing of a point `dx, dz` away for someone who faces `yaw`: radians, plus = towards their +x. */
export function bearing(yaw: number, dx: number, dz: number): number {
  const a = Math.atan2(dx, dz) - yaw;
  return Math.atan2(Math.sin(a), Math.cos(a));
}
