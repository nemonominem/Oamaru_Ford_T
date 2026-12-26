// The ball game on the green by the Cape Wanbrow road (U-073), as plain numbers. Asked for by Gilles, 26 Dec 2026: Teddy, Bibi and Lili
// love running after the ball, Satchi does her own things, and Chloe, half deaf and very old, is oblivious at times.
//
//   TEMPERS       what each kind of dog does about a ball, a horn and a car; a dog names its temper in its row (streetDogs.ts)
//   GREEN         where the game is played
//   throwerByCar  whether the car stands where somebody in it can throw
//   createDogWalk()   where each dog is when the two on foot (roster.ts) take them along the road
//   createBallGame()  the ball, and where each dog that joins in wants to be; oamaruTraffic.ts moves the dogs, animalFigures.ts draws them
//
// One round: held -> flying -> lying (rolls out) -> carried -> held. The same on every run: whatever varies comes from the round's number.

export type Temper = 'ball' | 'own' | 'old';

export const TEMPERS: Readonly<Record<Temper, { fetches: boolean; looksOn: boolean; hearsHorn: boolean; seesCarM: number; restTimes: number }>> = {
  /** Lives for the ball. */
  ball: { fetches: true, looksOn: false, hearsHorn: true, seesCarM: 25, restTimes: 1 },
  /** Has plans of her own. */
  own: { fetches: false, looksOn: false, hearsHorn: true, seesCarM: 25, restTimes: 0.5 },
  /** Half deaf and very old: sets off after every other ball when the others have it already, and forgets why. */
  old: { fetches: false, looksOn: true, hearsHorn: false, seesCarM: 9, restTimes: 2 },
};

/** Grass between the road (z 203.2) and the boundary fence (z 223.8). */
export const GREEN = { minX: -76, maxX: -20, minZ: 205, maxZ: 219 } as const;

export const BALL_RADIUS_M = 0.045;
const GRAVITY = 9.81;
const BOUNCE = 0.45;
/** Rolling on grass, m/s². */
const GRASS_DRAG = 2.4;
const HOLD_SEC = 2.2;
/** After so many throws the arm and the dogs have a rest. */
const THROWS_IN_A_ROW = 6;
const REST_SEC = 20;
/** Nobody has it after this long: another ball. */
const GIVE_UP_SEC = 15;
/** The old dog sets off this long after the throw, and forgets about it that much later. */
const NOTICES_AFTER_SEC = 4;
const FORGETS_AFTER_SEC = 12;
/** Share of the full run at which the ball is brought back, and at which they come to be ready for the next. */
const HOMEWARD = 0.6;
const GATHER = 0.4;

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
}

export type BallPhase = 'held' | 'flying' | 'lying' | 'carried';

export interface BallGame {
  /** `y` is absolute. In the mouth of `carrier` it is drawn at the mouth; x, z then follow the dog. */
  readonly ball: { x: number; y: number; z: number; shown: boolean; phase: BallPhase; carrier: string | null };
  /** One tick. Null thrower: nobody plays, the ball stays where it lies. Returns where each dog that joins in wants to be. */
  step: (dt: number, thrower: Thrower | null, players: readonly Player[]) => ReadonlyMap<string, Order>;
  readonly throws: number;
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
  let target = { x: 0, z: 0 };

  const enter = (phase: BallPhase, carrier: string | null = null) => {
    ball.phase = phase;
    ball.carrier = carrier;
    phaseSec = 0;
  };
  const send = (id: string, x: number, z: number, speedMps: number) => {
    let o = pool.get(id);
    if (!o) pool.set(id, (o = { x, z, speedMps }));
    o.x = x;
    o.z = z;
    o.speedMps = speedMps;
    orders.set(id, o);
  };

  const cast = (from: Thrower) => {
    throws += 1;
    target = landing(throws, from);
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
    enter('flying');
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
    step: (dt, thrower, players) => {
      orders.clear();
      phaseSec += dt;
      sinceThrow += dt;
      if (!thrower) {
        // The game is over: a ball in the air comes down, one in a mouth is let go.
        if (ball.phase === 'carried') {
          v.x = v.z = 0;
          enter('lying');
        }
        if (ball.phase === 'held') ball.shown = false;
        else travel(dt);
        if (ball.phase === 'lying' && phaseSec > REST_SEC) enter('held');
        return orders;
      }
      const fetchers = players.filter((p) => TEMPERS[p.temper].fetches);
      const carrier = fetchers.find((p) => p.id === ball.carrier);
      if (ball.phase === 'carried' && !carrier) enter('held'); // it got into the car with the ball
      if (ball.phase !== 'held' && sinceThrow > GIVE_UP_SEC) enter('held');

      if (ball.phase === 'held') {
        if (phaseSec > 0.7) ball.shown = false;
        const resting = throws > 0 && throws % THROWS_IN_A_ROW === 0 && sinceThrow < GIVE_UP_SEC + REST_SEC;
        if (fetchers.length && !resting) {
          fetchers.forEach((p, i) => {
            // Ready in a row a little way out, clear of who throws and of each other.
            const x = clamp(thrower.dropX + (i - (fetchers.length - 1) / 2) * 1.4, GREEN.minX, GREEN.maxX);
            const z = Math.max(GREEN.minZ, thrower.dropZ + 1.6);
            send(p.id, x, z, p.runMps * GATHER);
          });
          const ready = fetchers.some((p) => Math.hypot(p.x - thrower.dropX, p.z - thrower.dropZ) < 5);
          if (phaseSec > (ready ? HOLD_SEC : 3 * HOLD_SEC)) cast(thrower);
        }
      } else if (ball.phase === 'carried' && carrier) {
        ball.x = carrier.x;
        ball.z = carrier.z;
        send(carrier.id, thrower.dropX, thrower.dropZ, carrier.runMps * HOMEWARD);
        // The others run home beside whoever has it.
        fetchers.filter((p) => p !== carrier).forEach((p, i) => send(p.id, carrier.x + (i % 2 ? -1.3 : 1.3), carrier.z + 0.9, p.runMps * 0.8));
        if (Math.hypot(carrier.x - thrower.dropX, carrier.z - thrower.dropZ) < 0.6) {
          ball.y = groundY(ball.x, ball.z) + BALL_RADIUS_M;
          enter('held');
        }
      } else {
        travel(dt);
        let first: Player | null = null;
        let nearest = Infinity;
        fetchers.forEach((p, i) => {
          // Who is off the mark first changes from throw to throw.
          if (sinceThrow < 0.1 + 0.7 * part(throws * 3 + i, 0.7548776662)) return;
          send(p.id, ball.x + v.x * 0.25, ball.z + v.z * 0.25, p.runMps);
          const off = Math.hypot(p.x - ball.x, p.z - ball.z) - p.radius;
          if (off < nearest) {
            nearest = off;
            first = p;
          }
        });
        if (first && bounced && nearest < 0.25 && ball.y - groundY(ball.x, ball.z) < 0.45) enter('carried', (first as Player).id);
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
