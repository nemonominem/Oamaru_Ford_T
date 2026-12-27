/**
 * Street people (C-141): what someone standing in the street does. Gilles, 24 Dec 2026: "in pre-race ... people should largely
 * go about their business", and in the race "two arms, or clapping, or just being normal and looks at the scene, talking to each
 * other. It's not a Nurmberg rally!" So nobody cheers outside a race that is under way, and then only while somebody is racing
 * past; most onlookers just watch or talk. motion.ts says how each of these looks.
 */
import type { StreetFrame } from '../streetFrame';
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
  watching: { stand: 74, talk: 26, applaud: 0, cheer: 0 },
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

/**
 * Errands (C-187; Gilles, 26 Dec 2026, of two people before the race: "totally immobile most of the time"). Until a race is on, whoever is not
 * in talk leaves their place every so often, walks along the footpath to another, stands about there and comes back. Plain numbers: errandFor()
 * finds the way once, abroad() says when they go, alongErrand() where on the way they are.
 */
export const ERRAND = {
  /** Pace, m/s, from the slowest to the briskest. */
  walkMps: [0.95, 1.3],
  /** One round, s, and the share of it they are gone. */
  roundSec: [48, 95],
  awayFor: 0.45,
  /** Lengths tried along the footpath, m, and how far to the side of the others the way runs. */
  lengths: [11, 8, 6, 4.5, 3.2],
  aside: [0.85, -0.85, 1.2, -1.2],
  /** Free space on both sides of the way, m. */
  clear: 0.6,
} as const;

/** Corners of the way from the person's own place (0, 0) to the other, and the heading there. */
export interface Errand {
  way: readonly (readonly [x: number, z: number])[];
  lengthM: number;
  yawThere: number;
}

const between = ([a, b]: readonly [number, number], share: number) => a + (b - a) * share;

/** The way for somebody at `x, z` who faces `yaw`, on a footpath that runs along x or z of its street's `frame`; null if every way is blocked. `free`: whether one can walk at a point. */
export function errandFor(seed: number, x: number, z: number, yaw: number, alongX: boolean, free: (x: number, z: number) => boolean, frame?: StreetFrame): Errand | null {
  const first = hash(seed + 4.1) < 0.5 ? 1 : -1;
  for (const lengthM of ERRAND.lengths) for (const dir of [first, -first]) for (const aside of ERRAND.aside) {
    const way = [[0, 0], [0.5 * dir, aside], [lengthM * dir, aside]].map(([a, b]): [number, number] => {
      const [dx, dz] = alongX ? [a, b] : [b, a];
      return frame ? [dx * frame.cos - dz * frame.sin, dx * frame.sin + dz * frame.cos] : [dx, dz];
    });
    let blocked = false;
    // His own place counts as free: he stands there.
    walkAlong(way, 0.25, (dx, dz) => (blocked ||= Math.hypot(dx, dz) > 0.3 && !free(x + dx, z + dz)));
    if (blocked) continue;
    // Most look into a window there, with their back to the road; the others still at the road.
    return { way, lengthM: lengthOf(way), yawThere: yaw + (hash(seed + 5.3) < 0.6 ? Math.PI : 0.9 * dir) };
  }
  return null;
}

function lengthOf(way: Errand['way']): number {
  let m = 0;
  for (let i = 1; i < way.length; i++) m += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
  return m;
}

function walkAlong(way: Errand['way'], everyM: number, at: (x: number, z: number) => void): void {
  const m = lengthOf(way);
  for (let k = 0; k <= Math.ceil(m / everyM); k++) {
    const p = alongErrand({ way, lengthM: m, yawThere: 0 }, Math.min(m, k * everyM));
    at(p.x, p.z);
  }
}

/** Where `m` metres along the way lie from the person's place, and the heading of somebody who walks outwards there. */
export function alongErrand({ way }: Errand, m: number): { x: number; z: number; yaw: number } {
  let left = m;
  for (let i = 1; ; i++) {
    const [ax, az] = way[i - 1];
    const [bx, bz] = way[i];
    const leg = Math.hypot(bx - ax, bz - az);
    if (left <= leg || i === way.length - 1) return { x: ax + ((bx - ax) * left) / leg, z: az + ((bz - az) * left) / leg, yaw: Math.atan2(bx - ax, bz - az) };
    left -= leg;
  }
}

/** Whether this person is off on the errand now, each in their own time. */
export function abroad(seed: number, elapsed: number): boolean {
  return (elapsed / between(ERRAND.roundSec, hash(seed + 6.7)) + hash(seed + 7.9)) % 1 < ERRAND.awayFor;
}
export const errandPace = (seed: number) => between(ERRAND.walkMps, hash(seed + 8.3));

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
