// The ball game on the green by the Cape Wanbrow road (U-073), as plain numbers. Asked for by Gilles, 26 Dec 2026: Teddy, Bibi and Lili
// love running after the ball, Satchi does her own things, and Chloe, half deaf and very old, is oblivious at times.
//
//   TEMPERS       what each kind of dog does about a ball, a horn and a car; a dog names its temper in its row (streetDogs.ts)
//   GREEN         where the game is played
//   throwerByCar  whether the car stands where somebody in it can throw
//   createDogWalk()   where each dog is when the two on foot (roster.ts) take them along the road
//   createBallGame()  the ball, and where each dog that joins in wants to be; oamaruTraffic.ts moves the dogs, animalFigures.ts draws them
//
// One round: held (they sit and wait) -> flying -> lying (rolls out) -> carried -> kept (until it lets go) -> held.
// Now and then a feint before it flies, and `left` when one dog leaves the ball for another. The same on every run: whatever varies comes from the round's number.

import type { DogCall } from './dogCalls';

export type Temper = 'ball' | 'sly' | 'own' | 'old';

export const TEMPERS: Readonly<Record<Temper, { fetches: boolean; fooled: boolean; looksOn: boolean; hearsHorn: boolean; seesCarM: number; restTimes: number }>> = {
  /** Lives for the ball. */
  ball: { fetches: true, fooled: true, looksOn: false, hearsHorn: true, seesCarM: 25, restTimes: 1 },
  /** Loves the ball as much, and knows the trick with the throw that is none (FEINT). */
  sly: { fetches: true, fooled: false, looksOn: false, hearsHorn: true, seesCarM: 25, restTimes: 1 },
  /** Has plans of her own. */
  own: { fetches: false, fooled: false, looksOn: false, hearsHorn: true, seesCarM: 25, restTimes: 0.5 },
  /** Half deaf and very old: sets off after every other ball when the others have it already, and forgets why. */
  old: { fetches: false, fooled: false, looksOn: true, hearsHorn: false, seesCarM: 9, restTimes: 2 },
};

/** Grass between the road (z 203.2) and the boundary fence (z 223.8). */
export const GREEN = { minX: -76, maxX: -20, minZ: 205, maxZ: 219 } as const;

export const BALL_RADIUS_M = 0.045;
const GRAVITY = 9.81;
const BOUNCE = 0.45;
/** Rolling on grass, m/s². */
const GRASS_DRAG = 2.4;
/** They have sat this long: now it is thrown. Not all of them sit after so long: it is thrown all the same. */
const WAIT_SEC = 1.9;
const PATIENCE_SEC = 8;
/** A ball given up is still seen for this long. */
const POCKETED_SEC = 0.7;
/** From the ball in the hand to the call to sit. */
const CALLS_AFTER_SEC = 0.9;
/** After so many throws the arm and the dogs have a rest. */
const THROWS_IN_A_ROW = 6;
const REST_SEC = 20;
/** Nobody has it after this long: another ball. */
const GIVE_UP_SEC = 32;
/** The old dog sets off this long after the throw, and forgets about it that much later. */
const NOTICES_AFTER_SEC = 4;
const FORGETS_AFTER_SEC = 12;
/** Share of the full run at which the ball is brought back, and at which they come to be ready for the next. */
const HOMEWARD = 0.6;
const GATHER = 0.4;

/**
 * The race for the ball. Two dogs this close in speed are rivals: neither is ahead for good, because each runs a little better or worse
 * from throw to throw. A dog that comes at the ball at a run misses it `misses` of the time while a rival is within `rivalM`: it knocks the
 * ball on at `knockMps` and needs `pastSec` to pull up, and the other swipes it. No more than `mostMisses` a throw.
 */
const RACE = { offTheMarkSec: 0.3, worstRun: 0.93, misses: 0.55, rivalM: 5, knockMps: 2.6, pastSec: 0.7, mostMisses: 2 };

/**
 * The trick: in `share` of the throws somebody first only pretends. Whoever is fooled runs; after `runSec` the ball goes to the one
 * who stayed, lobbed to `beyondM` past them. Never the first throw, never twice in a row.
 */
const FEINT = { share: 0.3, runSec: 1.5, beyondM: 0.9 };
const feints = (n: number) => part(n, 0.5698402910) < FEINT.share;

/**
 * What each of them does with a throw. `aheadM`: how far out it waits, on the side where it expects the ball; `overM`: how far from who
 * throws. `asks`: how often it must be told before it lets go, from and to. `chews`: until then it lies down with the ball and chews it, and
 * at every call but the last it gets up, goes off with it and lies down again (CHEWS). `leavesItFor`: whom it leaves the ball to.
 */
const HABITS: Readonly<Record<string, { aheadM: number; overM: number; sits: boolean; asks: readonly [number, number]; chews?: boolean; leavesItFor?: string }>> = {
  teddy: { aheadM: 0, overM: 1.7, sits: true, asks: [2, 4], chews: true },
  /** Cheats: sits down out there, not here. */
  bibi: { aheadM: 4.5, overM: 2.4, sits: true, asks: [1, 1], leavesItFor: 'lili' },
  lili: { aheadM: -1.3, overM: 1.5, sits: false, asks: [0, 0] },
};
const PLAIN = { aheadM: 1, overM: 3, sits: false, asks: [0, 0] as const, chews: false, leavesItFor: undefined };
const habit = (id: string) => HABITS[id] ?? PLAIN;
export const chewsTheBall = (id: string): boolean => !!habit(id).chews;
/** From one call to the next, from the last to the ball on the grass, and how often a dog that is fooled swipes what is left for another. */
const DROP = { everySec: 2.6, letsGoSec: 0.7, swiped: 0.3 };

/**
 * The first call to a dog that chews, from one to the next, and how long after a call it is talked to; how long it takes to get up, and how
 * far off it goes each time: along the road, now to one side, now to the other, and from the edge of the grass.
 */
const CHEWS = { firstSec: 2.6, everySec: 6.4, talkedToSec: 4.4, getsUpSec: 0.35, alongM: [1.5, 2.3], overM: [0.1, 1.2], ofItsRun: 0.3 } as const;

export interface Thrower {
  x: number;
  z: number;
  /** Height of the hand over the ground. */
  handM: number;
  /** Where a dog lays the ball down. */
  dropX: number;
  dropZ: number;
  /** Throws to this side (of x) if there is room, else now this way, now that. */
  towards?: 1 | -1;
}

export interface Player {
  id: string;
  temper: Temper;
  x: number;
  z: number;
  radius: number;
  runMps: number;
  walkMps: number;
}

export interface Order {
  x: number;
  z: number;
  speedMps: number;
  /** What it does when it is there: sits down, or lies down and chews what it has in its mouth. */
  rest?: 'sit' | 'chew';
}

export type BallPhase = 'held' | 'feint' | 'flying' | 'lying' | 'carried' | 'kept' | 'left';

export interface BallGame {
  /** `y` is absolute. In the mouth of `carrier` (carried, kept) it is drawn at the mouth; x, z then follow the dog. */
  readonly ball: { x: number; y: number; z: number; shown: boolean; phase: BallPhase; carrier: string | null };
  /** One tick. Null thrower: nobody plays, the ball stays where it lies. Returns where each dog that joins in wants to be. */
  step: (dt: number, thrower: Thrower | null, players: readonly Player[]) => ReadonlyMap<string, Order>;
  readonly throws: number;
  /** What is called to the dogs on this tick, if anything. */
  readonly call: DogCall | null;
  /** Balls missed at a run, since the start. */
  readonly misses: number;
  /** Throws that were none, since the start. */
  readonly feints: number;
}

/** A car at the kerb of the green, or on it: this near its edge, m. The far lane is too far for a dog to bring the ball. */
const KERB_M = 7;
/** From the car's middle to where a dog lays down the ball. */
const BESIDE_CAR_M = 2.1;

/** Somebody in a standing car can throw when it stands at the green: ahead, where the driver looks and the sun's shadows are drawn. */
export function throwerByCar(x: number, z: number, speedMps: number, yaw: number): Thrower | null {
  if (Math.abs(speedMps) > 0.2 || x < GREEN.minX || x > GREEN.maxX || z < GREEN.minZ - KERB_M || z > GREEN.maxZ - 6) return null;
  return { x, z, handM: 1.7, dropX: x, dropZ: z + BESIDE_CAR_M, towards: Math.sin(yaw) < 0 ? -1 : 1 };
}

/** Somebody on foot. */
export const throwerOnFoot = (x: number, z: number): Thrower => ({ x, z, handM: 1.5, dropX: x, dropZ: z + 0.9 });

const part = (n: number, k: number) => (((n * k) % 1) + 1) % 1;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Where throw `n` comes down: 7 to 12 m off, to this side or that, always on the green. */
export function landing(n: number, from: Thrower): { x: number; z: number } {
  const far = 7 + 5 * part(n, 0.6180339887);
  let side: number = from.towards ?? (part(n, 0.7548776662) < 0.5 ? -1 : 1);
  if (from.x + side * far < GREEN.minX + 4 || from.x + side * far > GREEN.maxX - 4) side = -side;
  const z = GREEN.minZ + 2 + (GREEN.maxZ - GREEN.minZ - 7) * part(n, 0.5698402910);
  return { x: clamp(from.x + side * far, GREEN.minX + 2, GREEN.maxX - 2), z };
}

export function createBallGame(groundY: (x: number, z: number) => number): BallGame {
  const ball: BallGame['ball'] = { x: 0, y: 0, z: 0, shown: false, phase: 'held', carrier: null };
  const v = { x: 0, y: 0, z: 0 };
  const orders = new Map<string, Order>();
  const pool = new Map<string, Order>();
  let throws = 0;
  let phaseSec = 0;
  let sinceThrow = Infinity;
  let bounced = false;
  let misses = 0;
  let feinted = 0;
  let lastFeint = 0;
  let missedNow = 0;
  let call: DogCall | null = null;
  let seatedSec = 0;
  let asked = 0;
  let leftNow = false;
  /** Where the dog that keeps the ball stands, or lies down with it. */
  let lair = { x: 0, z: 0 };
  let leaver = '';
  let past: { id: string; x: number; z: number; untilSec: number } | null = null;
  let target = { x: 0, z: 0 };

  const enter = (phase: BallPhase, carrier: string | null = null) => {
    ball.phase = phase;
    ball.carrier = carrier;
    phaseSec = 0;
    seatedSec = 0;
  };
  const send = (id: string, x: number, z: number, speedMps: number, rest?: Order['rest']) => {
    let o = pool.get(id);
    if (!o) pool.set(id, (o = { x, z, speedMps }));
    o.x = x;
    o.z = z;
    o.speedMps = speedMps;
    o.rest = rest;
    orders.set(id, o);
  };

  const cast = (from: Thrower, to?: { x: number; z: number }) => {
    throws += 1;
    target = to ?? landing(throws, from);
    ball.x = from.x;
    ball.z = from.z;
    ball.y = groundY(from.x, from.z) + from.handM;
    ball.shown = true;
    const sec = 0.45 + Math.hypot(target.x - from.x, target.z - from.z) * 0.055;
    v.x = (target.x - from.x) / sec;
    v.z = (target.z - from.z) / sec;
    v.y = (groundY(target.x, target.z) + BALL_RADIUS_M - ball.y) / sec + (GRAVITY * sec) / 2;
    bounced = false;
    sinceThrow = 0;
    leftNow = false;
    call = to ? null : 'fetch';
    missedNow = to ? RACE.mostMisses : 0; // lobbed to somebody who waits for it: no miss
    past = null;
    enter('flying');
  };

  /** Over the ball at a run: it squirts away to one side, and the dog is carried on past it. */
  const miss = (p: Player) => {
    misses += 1;
    missedNow += 1;
    const dx = ball.x - p.x;
    const dz = ball.z - p.z;
    const off = Math.hypot(dx, dz) || 1;
    const aside = part(throws + missedNow, 0.7548776662) < 0.5 ? -1 : 1;
    v.x = ((dz / off) * aside * 0.85 + (dx / off) * 0.5) * RACE.knockMps;
    v.z = ((-dx / off) * aside * 0.85 + (dz / off) * 0.5) * RACE.knockMps;
    v.y = 0;
    past = { id: p.id, x: clamp(p.x + (dx / off) * 3, GREEN.minX, GREEN.maxX), z: clamp(p.z + (dz / off) * 3, GREEN.minZ, GREEN.maxZ), untilSec: sinceThrow + RACE.pastSec };
    enter('lying');
  };

  const travel = (dt: number) => {
    ball.x += v.x * dt;
    ball.z += v.z * dt;
    // A ball at the edge of the green is stopped by the long grass there.
    if (bounced && (ball.x < GREEN.minX || ball.x > GREEN.maxX || ball.z < GREEN.minZ || ball.z > GREEN.maxZ)) {
      ball.x = clamp(ball.x, GREEN.minX, GREEN.maxX);
      ball.z = clamp(ball.z, GREEN.minZ, GREEN.maxZ);
      v.x = v.z = 0;
    }
    const floor = groundY(ball.x, ball.z) + BALL_RADIUS_M;
    if (ball.phase === 'lying') {
      const speed = Math.hypot(v.x, v.z);
      const keep = speed > 0 ? Math.max(0, speed - GRASS_DRAG * dt) / speed : 0;
      v.x *= keep;
      v.z *= keep;
      ball.y = floor;
      return;
    }
    v.y -= GRAVITY * dt;
    ball.y += v.y * dt;
    if (ball.y > floor || v.y > 0) return;
    ball.y = floor;
    v.y *= -BOUNCE;
    v.x *= 0.6;
    v.z *= 0.6;
    bounced = true;
    if (v.y < 0.8) enter('lying');
  };

  return {
    ball,
    get throws() {
      return throws;
    },
    get feints() {
      return feinted;
    },
    get call() {
      return call;
    },
    get misses() {
      return misses;
    },
    step: (dt, thrower, players) => {
      orders.clear();
      call = null;
      phaseSec += dt;
      sinceThrow += dt;
      if (!thrower) {
        // The game is over: a ball in the air comes down, one in a mouth is let go.
        if (ball.phase === 'carried' || ball.phase === 'kept' || ball.phase === 'left') {
          v.x = v.z = 0;
          enter('lying');
        }
        if (ball.phase === 'feint') enter('held');
        if (ball.phase === 'held') ball.shown = false;
        else travel(dt);
        if (ball.phase === 'lying' && phaseSec > REST_SEC) enter('held');
        return orders;
      }
      const fetchers = players.filter((p) => TEMPERS[p.temper].fetches);
      const carrier = fetchers.find((p) => p.id === ball.carrier);
      if ((ball.phase === 'carried' || ball.phase === 'kept') && !carrier) enter('held'); // it got into the car with the ball
      if (ball.phase !== 'held' && ball.phase !== 'feint' && ball.phase !== 'kept' && sinceThrow > GIVE_UP_SEC) enter('held');

      if (ball.phase === 'held') {
        const resting = throws > 0 && throws % THROWS_IN_A_ROW === 0 && sinceThrow < GIVE_UP_SEC + REST_SEC;
        if (phaseSec > POCKETED_SEC) {
          ball.shown = false;
          // The wait for them to sit begins after the rest, not in it.
          if (resting) phaseSec = POCKETED_SEC;
        }
        if (fetchers.length && !resting) {
          const way = thrower.towards ?? (landing(Math.max(1, throws), thrower).x < thrower.x ? -1 : 1);
          let ready = true;
          for (const p of fetchers) {
            const { aheadM, overM, sits } = habit(p.id);
            const x = clamp(thrower.dropX + way * aheadM, GREEN.minX, GREEN.maxX);
            const z = Math.max(GREEN.minZ, thrower.dropZ + overM);
            send(p.id, x, z, p.runMps * GATHER, sits ? 'sit' : undefined);
            if (sits && Math.hypot(p.x - x, p.z - z) > 0.4) ready = false;
          }
          if (phaseSec - dt < CALLS_AFTER_SEC && phaseSec >= CALLS_AFTER_SEC) call = 'sit';
          seatedSec = ready ? seatedSec + dt : 0;
          if ((seatedSec > WAIT_SEC && phaseSec > CALLS_AFTER_SEC + WAIT_SEC) || phaseSec > PATIENCE_SEC) {
            const n = throws + 1;
            const both = fetchers.some((p) => TEMPERS[p.temper].fooled) && fetchers.some((p) => !TEMPERS[p.temper].fooled);
            if (n > 1 && lastFeint !== throws && both && feints(n)) {
              feinted += 1;
              lastFeint = n;
              target = landing(n, thrower);
              ball.shown = false;
              call = 'fetch';
              enter('feint');
            } else cast(thrower);
          }
        }
      } else if (ball.phase === 'feint') {
        fetchers.forEach((p, i) => {
          if (!TEMPERS[p.temper].fooled) send(p.id, p.x, p.z, 0);
          else if (phaseSec > 0.1 + RACE.offTheMarkSec * part(throws * 3 + i, 0.7548776662)) send(p.id, target.x, target.z, p.runMps);
        });
        const wise = fetchers.find((p) => !TEMPERS[p.temper].fooled);
        if (!wise) enter('held');
        else if (phaseSec > FEINT.runSec) {
          const off = Math.hypot(wise.x - thrower.x, wise.z - thrower.z) || 1;
          const on = 1 + FEINT.beyondM / off;
          cast(thrower, { x: thrower.x + (wise.x - thrower.x) * on, z: Math.max(GREEN.minZ, thrower.z + (wise.z - thrower.z) * on) });
        }
      } else if (ball.phase === 'carried' && carrier) {
        ball.x = carrier.x;
        ball.z = carrier.z;
        send(carrier.id, thrower.dropX, thrower.dropZ, carrier.runMps * HOMEWARD);
        // The others run home beside whoever has it.
        fetchers.filter((p) => p !== carrier).forEach((p, i) => send(p.id, carrier.x + (i % 2 ? -1.3 : 1.3), carrier.z + 0.9, p.runMps * 0.8));
        if (Math.hypot(carrier.x - thrower.dropX, carrier.z - thrower.dropZ) < 0.6) {
          asked = 0;
          lair = { x: carrier.x, z: carrier.z };
          enter('kept', carrier.id);
        }
      } else if (ball.phase === 'kept' && carrier) {
        ball.x = carrier.x;
        ball.z = carrier.z;
        const { asks, chews, leavesItFor } = habit(carrier.id);
        const heir = leftNow ? undefined : fetchers.find((p) => p.id === leavesItFor);
        const often = Math.round(asks[0] + (asks[1] - asks[0]) * part(throws, 0.6180339887));
        // The rest stand about and look on; whoever it is for comes close.
        fetchers.filter((p) => p !== carrier).forEach((p, i) => send(p.id, lair.x + (i ? 1.5 : -1.3), lair.z + 1.2, p.runMps * GATHER));
        const [firstSec, everySec] = chews ? [CHEWS.firstSec, CHEWS.everySec] : [0.5, DROP.everySec];
        const sinceCall = phaseSec - (firstSec + (asked - 1) * everySec);
        const up = asked > 0 && sinceCall < CHEWS.getsUpSec;
        if (chews && !up) send(carrier.id, lair.x, lair.z, carrier.runMps * CHEWS.ofItsRun, 'chew');
        else send(carrier.id, carrier.x, carrier.z, 0);
        if (chews && asked > 0 && asked < often && sinceCall >= CHEWS.talkedToSec && sinceCall - dt < CHEWS.talkedToSec) call = 'teddyKeepsIt';
        if (asked < often && phaseSec > firstSec + asked * everySec) {
          asked += 1;
          if (chews && asked < often) {
            const [side, n] = [asked % 2 ? 1 : -1, throws * 4 + asked];
            const between = ([a, b]: readonly [number, number], share: number) => a + (b - a) * share;
            lair = {
              x: clamp(thrower.dropX + side * between(CHEWS.alongM, part(n, 0.7548776662)), GREEN.minX, GREEN.maxX),
              z: Math.max(GREEN.minZ, thrower.dropZ) + between(CHEWS.overM, part(n, 0.5698402910)),
            };
          }
          call = chews ? 'teddyDropIt' : heir ? 'bibiDropIt' : null;
          if (!TEMPERS[carrier.temper].fooled) call = null;
        }
        if (asked >= often && phaseSec > (often ? firstSec + (often - 1) * everySec + DROP.letsGoSec : 0.3)) {
          if (!TEMPERS[carrier.temper].fooled) call = 'liliHasIt';
          ball.y = groundY(ball.x, ball.z) + BALL_RADIUS_M;
          if (heir) {
            leftNow = true;
            leaver = carrier.id;
            enter('left');
          } else enter('held');
        }
      } else if (ball.phase === 'left') {
        const swiper = part(throws * 13, 0.5698402910) < DROP.swiped;
        const after = fetchers.filter((p) => p.id !== leaver && (p.id === habit(leaver).leavesItFor || swiper));
        for (const p of fetchers) {
          if (after.includes(p)) send(p.id, ball.x, ball.z, p.runMps * (TEMPERS[p.temper].fooled ? 1 : 0.7));
          else send(p.id, thrower.dropX + 1.2, thrower.dropZ + 1.6, p.runMps * GATHER);
        }
        const taker = after.find((p) => Math.hypot(p.x - ball.x, p.z - ball.z) - p.radius < 0.12);
        if (taker) {
          if (TEMPERS[taker.temper].fooled) call = 'swiped';
          enter('carried', taker.id);
        } else if (!after.length || phaseSec > 5) enter('held');
      } else {
        travel(dt);
        let first: Player | null = null;
        let nearest = Infinity;
        fetchers.forEach((p, i) => {
          // Who is off the mark first changes from throw to throw.
          const waitsForIt = lastFeint === throws && !TEMPERS[p.temper].fooled;
          if (!waitsForIt && sinceThrow < 0.1 + RACE.offTheMarkSec * part(throws * 3 + i, 0.7548776662)) return;
          const run = p.runMps * (RACE.worstRun + (1 - RACE.worstRun) * part(throws * 4 + i, 0.6180339887));
          if (waitsForIt && ball.phase === 'flying') {
            send(p.id, target.x, target.z, run);
          } else if (past?.id === p.id && sinceThrow < past.untilSec) {
            send(p.id, past.x, past.z, run);
            return;
          } else send(p.id, ball.x + v.x * 0.25, ball.z + v.z * 0.25, run);
          const off = Math.hypot(p.x - ball.x, p.z - ball.z) - p.radius;
          if (off < nearest) {
            nearest = off;
            first = p;
          }
        });
        if (first && bounced && nearest < 0.25 && ball.y - groundY(ball.x, ball.z) < 0.45) {
          const taker: Player = first;
          const rival = fetchers.some((p) => p !== taker && Math.hypot(p.x - ball.x, p.z - ball.z) < RACE.rivalM);
          if (rival && missedNow < RACE.mostMisses && part(throws * 11 + missedNow * 3, 0.5698402910) < RACE.misses) miss(taker);
          else enter('carried', taker.id);
        }
      }

      for (const p of players)
        if (TEMPERS[p.temper].looksOn && throws % 2 === 1 && sinceThrow > NOTICES_AFTER_SEC && sinceThrow < FORGETS_AFTER_SEC)
          send(p.id, target.x, target.z, p.walkMps);
      return orders;
    },
  };
}

/** The two on foot (PAIRS, roster.ts): the first of them, the way they face, and whether they stand and watch the car, ball in hand. */
export interface TwoOnFoot {
  x: number;
  z: number;
  yaw: number;
  watching: boolean;
}

/**
 * Out with the two on foot, all on the side of the grass: how far ahead of them and how far over a dog likes to be, and how far it lets
 * them go before it follows. The big ones keep step; a small one stays behind to sniff and runs to catch up; the old one just heads for
 * them at her own pace, and meets them again when they turn round. Who has plans of her own is not here.
 */
const OUT_WALKING: Readonly<Record<string, { aheadM: number; overM: number; slackM: number }>> = {
  bibi: { aheadM: 1.9, overM: 1.7, slackM: 0 },
  teddy: { aheadM: 0.1, overM: 2.4, slackM: 0 },
  lili: { aheadM: -1.6, overM: 1.8, slackM: 2.4 },
  chloe: { aheadM: -0.8, overM: 3.2, slackM: 2 },
};
/** Catching up, m/s for each metre behind, on top of a slow walk. */
const CATCH_UP = { mps: 0.4, perM: 1.2 };

export interface DogWalk {
  step: (two: TwoOnFoot, players: readonly Player[]) => ReadonlyMap<string, Order>;
}

export function createDogWalk(): DogWalk {
  const orders = new Map<string, Order>();
  const following = new Set<string>();
  return {
    step: (two, players) => {
      orders.clear();
      const way = Math.sin(two.yaw) < 0 ? -1 : 1;
      for (const p of players) {
        const place = OUT_WALKING[p.id];
        if (!place) continue;
        const x = two.x + way * place.aheadM;
        const z = two.z + place.overM;
        const off = Math.hypot(x - p.x, z - p.z);
        if (off > place.slackM) following.add(p.id);
        else if (off < 0.35) following.delete(p.id);
        const top = TEMPERS[p.temper].fetches ? 0.6 * p.runMps : p.walkMps;
        const go = following.has(p.id);
        orders.set(p.id, go ? { x, z, speedMps: Math.min(top, place.slackM ? top : CATCH_UP.mps + CATCH_UP.perM * off) } : { x: p.x, z: p.z, speedMps: 0 });
      }
      return orders;
    },
  };
}

/** A dog from above: three rounds along its back. `radius` is the round that keeps the car off it (streetDogs.ts). */
export interface Body {
  x: number;
  z: number;
  yaw: number;
  radius: number;
}
const BODY = { roundOf: 0.55, reachOf: 0.95 };

/** Dogs do not run through each other: how far `a` has to give way, m, or null if they are clear. Each gives half. */
export function keepApart(a: Body, b: Body): { x: number; z: number } | null {
  const clear = BODY.roundOf * (a.radius + b.radius);
  let lack = 0;
  let x = 0;
  let z = 0;
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
    const [ra, rb] = [i * BODY.reachOf * a.radius, k * BODY.reachOf * b.radius];
    const dx = a.x + Math.sin(a.yaw) * ra - b.x - Math.sin(b.yaw) * rb;
    const dz = a.z + Math.cos(a.yaw) * ra - b.z - Math.cos(b.yaw) * rb;
    const off = Math.hypot(dx, dz);
    if (clear - off <= lack) continue;
    lack = clear - off;
    // One right on top of the other: aside, whichever way that is for each.
    x = off > 1e-4 ? dx / off : Math.cos(a.yaw);
    z = off > 1e-4 ? dz / off : -Math.sin(a.yaw);
  }
  return lack > 0 ? { x: (x * lack) / 2, z: (z * lack) / 2 } : null;
}
