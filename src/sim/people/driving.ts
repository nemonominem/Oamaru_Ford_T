/**
 * Street people (U-068): sitting or standing on a cart with the reins. The body rests on the seat or the floor, the soles on the
 * footboard, and the hands are held where the reins need them, whatever the body between them does. Plain numbers, no three.js.
 *
 *   DriversPlace (from the cart's row)  ->  legs reach the footboard
 *   HOLDS (from the man's row)          ->  arms reach the reins
 *   road covered, speed, fright         ->  the body rides the road, the hands give and take
 *
 * What moves is worked out from the road covered by this cart and from the man's own seed: no two carters move alike, and a cart
 * that stands still has a man on it who breathes and looks about.
 */
import { BONE, type Build, type Joints } from './builds';
import { into, outOf, plus, reach, turned, within, type V3 } from './limbs';
import { POSE, type Pose } from './pose';
import { clamp, lerp, smooth } from './shape';

const DEG = Math.PI / 180;

/** In the figure's frame: its origin is the middle of the seat's top, or where a standing man's feet are. */
export interface DriversPlace {
  sits: boolean;
  /** Middle of the soles, height and distance ahead of the origin. Standing men stand on the origin. */
  soles: readonly [y: number, z: number];
  /** Slope of the footboard, radians, plus = toes up. */
  slope: number;
}

/** A grown man of 1.73 m; other builds are scaled. Metres, from the middle of the hips: out to the hand's own side, up, ahead. */
interface HoldRow {
  /** Degrees the trunk leans forward. */
  lean: number;
  /** Middle of each fist. Side 0 is his right. */
  fists: readonly [right: V3, left: V3];
  /** Which fist each rein runs to. */
  reins: readonly [right: 0 | 1, left: 0 | 1];
  /** One hand is held above and ahead of the other by this much; the man's own number says which. */
  uneven: readonly [up: number, ahead: number];
  /** How far the hands sink when the cart stands. */
  sink: number;
  /** Where the elbows point: out, up, ahead. */
  elbows: readonly [right: V3, left: V3];
  /** Feet apart and knees apart, m from the middle. */
  feet: number;
  knees: number;
}
export const HOLDS = {
  /** A rein in each hand, forearms level, elbows near the sides. */
  bothHands: { lean: 4, fists: [[0.085, 0.2, 0.33], [0.085, 0.2, 0.33]], reins: [0, 1], uneven: [0.03, 0.035], sink: 0.03, elbows: [[0.4, -1, -0.45], [0.4, -1, -0.45]], feet: 0.1, knees: 0.14 },
  /** Both reins in the left hand before the body; the right lies open on the thigh, elbow out. */
  leftHand: { lean: 1, fists: [[0.145, 0.115, 0.27], [0.02, 0.2, 0.33]], reins: [1, 1], uneven: [0, 0], sink: 0.03, elbows: [[1, -0.1, -0.3], [0.7, -1, -0.5]], feet: 0.13, knees: 0.2 },
  /** The long road: leaning forward, forearms on the thighs, reins slack between the knees. */
  onKnees: { lean: 38, fists: [[0.055, 0.045, 0.52], [0.055, 0.045, 0.52]], reins: [0, 1], uneven: [0.006, 0.04], sink: 0, elbows: [[0.3, -1, -0.2], [0.3, -1, -0.2]], feet: 0.11, knees: 0.17 },
  /** On his feet in a float, hands over the front rail. */
  standing: { lean: 4, fists: [[0.1, 0.2, 0.34], [0.1, 0.2, 0.34]], reins: [0, 1], uneven: [0.035, 0.03], sink: 0.03, elbows: [[0.4, -1, -0.45], [0.4, -1, -0.45]], feet: 0.12, knees: 0.14 },
} satisfies Record<string, HoldRow>;
export type HoldId = keyof typeof HOLDS;

/** How much rides on the road and the reins, metres and degrees, at cart speed. */
const RIDE = {
  /** Jolts for each metre of road, and what one does: trunk forward and sideways, head against it, a standing man's knees. */
  joltsPerM: 0.85, pitch: 3, roll: 3.6, kneeM: 0.016,
  /** The horse's nod draws the reins out and lets them back about once a stride, by the road covered. */
  strideM: 1.9, giveM: 0.014,
  /** Pulling up: hands back and up, trunk back. */
  pullBackM: 0.085, pullUpM: 0.05, pullLean: 9,
  /** Slowing by this much, m/s2, is pulled with all he has. */
  hardMps2: 1.6,
} as const;

/** From the middle of the hips down to what he sits on: a thigh's thickness, for a man of 1.73 m with limbs of 1. */
const SEAT_UNDER_HIPS = 0.1;
/** From the wrist to the middle of the fist, along the forearm. */
export const FIST_M = 0.075;

const hash = (n: number) => {
  const v = Math.sin(n * 113.5 + 71.9) * 43758.5453;
  return v - Math.floor(v);
};
/** Wanders between -1 and 1 as `x` grows, never the same twice. */
const wander = (x: number, seed: number) => {
  const n = Math.floor(x);
  return 2 * lerp(hash(n * 1.3 + seed * 17.9), hash((n + 1) * 1.3 + seed * 17.9), smooth(0, 1, x - n)) - 1;
};

export interface RoadNow {
  dt: number;
  movedM: number;
  speedMps: number;
  /** The horse has taken fright, or the cart has been struck. */
  alarmed: boolean;
}

export class Reinsman {
  /** Where the right and the left rein end, in the figure's frame, after the last step. */
  readonly reinEnds: [V3, V3] = [[0, 0, 0], [0, 0, 0]];
  private readonly hold: HoldRow;
  private readonly k: number;
  private readonly rideHeight: number;
  private metres: number;
  private lastSpeed: number | null = null;
  private pull = 0;
  private rest = 0;
  private rolling = 0;

  constructor(
    private readonly b: Build,
    private readonly j: Joints,
    private readonly place: DriversPlace,
    hold: HoldId,
    private readonly seed: number
  ) {
    this.hold = HOLDS[hold];
    this.k = b.height / 1.73;
    this.metres = 400 * hash(seed);
    this.rideHeight = place.sits ? SEAT_UNDER_HIPS * this.k * b.limb - j.hipY : -0.022 * this.k;
  }

  /** He has been set down elsewhere: what he was doing there is over. */
  reset(): void {
    this.lastSpeed = null;
    this.metres = 400 * hash(this.seed);
    this.pull = this.rest = this.rolling = 0;
  }

  /** Trunk and legs. `clock` is the man's own. */
  sit(out: Pose, road: RoadNow, clock: number): void {
    const { b, j, k, hold, place, seed } = this;
    const speed = Math.abs(road.speedMps);
    const slowing = this.lastSpeed === null || road.dt <= 0 ? 0 : (this.lastSpeed - speed) / road.dt;
    this.lastSpeed = speed;
    this.metres += road.movedM;
    const ease = (now: number, want: number, perSec: number) => now + (want - now) * (1 - Math.exp(-perSec * road.dt));
    const wanted = road.alarmed ? 1 : clamp(slowing / RIDE.hardMps2, -0.35, 1);
    this.pull = ease(this.pull, wanted, wanted > this.pull ? 5 : 1.4);
    this.rest = ease(this.rest, speed < 0.15 && !road.alarmed ? 1 : 0, speed < 0.15 ? 0.7 : 3);
    this.rolling = ease(this.rolling, smooth(0.1, 2.2, speed), 3);
    const { rolling, pull } = this;
    const at = this.metres * RIDE.joltsPerM;
    const breath = Math.sin(clock * 1.4) * 0.6;
    const pitch = RIDE.pitch * rolling * wander(at * 1.3, seed);
    const roll = RIDE.roll * rolling * wander(at, seed + 5);

    out.fill(0);
    const lean = hold.lean + (place.sits ? 0 : -1) - RIDE.pullLean * pull + pitch - breath * 0.5;
    out[POSE.bodyY] = this.rideHeight;
    out[POSE.bodyZ] = place.sits ? -0.03 * k : 0;
    if (!place.sits) {
      // On his feet he takes the road in his knees and hips.
      out[POSE.bodyY] -= RIDE.kneeM * k * (1 + rolling * wander(at * 1.6, seed + 9));
      out[POSE.bodyX] = 0.02 * rolling * wander(at, seed + 5);
      out[POSE.bodyZ] = -0.012 * k * (1 + 1.5 * pull);
    }
    // Seated, the hips roll back a little and the upper back bends over them.
    const slump = place.sits ? 7 : 0;
    out[POSE.pelvisPitch] = (0.3 * hold.lean - slump) * DEG;
    out[POSE.pelvisRoll] = 0.35 * roll * DEG;
    out[POSE.chestPitch] = b.stoop + (lean - 0.3 * hold.lean + slump) * DEG;
    out[POSE.chestRoll] = 0.65 * roll * DEG;
    // Eyes on the road ahead of the horse, whatever the trunk does.
    out[POSE.headPitch] = -0.85 * (out[POSE.chestPitch] + out[POSE.pelvisPitch]) + 4 * DEG;
    out[POSE.headRoll] = -0.7 * roll * DEG;
    for (const side of [0, 1] as const) this.leg(out, side);
  }

  private leg(out: Pose, side: 0 | 1): void {
    const { j, k, hold, place, seed } = this;
    const s = side === 0 ? -1 : 1;
    const hips: V3 = [s * j.hipX + out[POSE.bodyX], j.hipY + out[POSE.bodyY], out[POSE.bodyZ]];
    // Nobody keeps both feet level: one is a little ahead.
    const ahead = (place.sits ? 0.022 : 0.075) * (side === (hash(seed + 3) < 0.5 ? 0 : 1) ? 1 : -1) * k;
    const toesOut = (place.sits ? 9 : 14) * DEG;
    const middle = 0.5 * (j.ball * 1.5 - j.heel * 1.35);
    const foot = turned(-place.slope, s * toesOut, 0);
    const sole: V3 = [s * hold.feet * k, place.soles[0] + ahead * Math.sin(place.slope), place.soles[1] + ahead];
    const ankle = plus(sole, outOf(foot, [0, j.ankleY, -middle]));
    const knee: V3 = place.sits ? [s * (hold.knees - 0.5 * (hold.feet + j.hipX / k)) * 5, 1, 0.6] : [s * 0.25, 0.1, 1];
    const r = reach(plus(ankle, hips, -1), j.thigh, j.shin, knee, -1);
    const o = POSE.leg[side];
    [out[o], out[o + 5], out[o + 1]] = r.turns;
    out[o + 2] = r.bend;
    const shin = within(r.upper, turned(r.bend, 0, 0));
    // The ankle turns in two ways only; what is left over is a few degrees of roll.
    const f1 = into(shin, foot[1]);
    const f2 = into(shin, foot[2]);
    out[o + 3] = Math.atan2(f1[2], f1[1]);
    out[o + 4] = Math.atan2(f2[0], Math.hypot(f2[1], f2[2]));
  }

  /** Arms: after everything else has settled where the shoulders are. */
  grasp(out: Pose, clock: number): void {
    const { j, k, hold, seed, rolling, pull, rest } = this;
    const give = RIDE.giveM * rolling * Math.sin((2 * Math.PI * this.metres) / RIDE.strideM + seed);
    const pelvis = turned(out[POSE.pelvisPitch], out[POSE.pelvisYaw], out[POSE.pelvisRoll]);
    const chest = within(pelvis, turned(out[POSE.chestPitch], out[POSE.chestYaw], out[POSE.chestRoll]));
    const hips: V3 = [out[POSE.bodyX], j.hipY + out[POSE.bodyY], out[POSE.bodyZ]];
    const restOf = (bone: number): V3 => [j.rest[bone * 3], j.rest[bone * 3 + 1], j.rest[bone * 3 + 2]];
    const step = (from: number, to: number) => plus(restOf(to), restOf(from), -1);
    const waist = plus(plus(hips, step(BONE.body, BONE.pelvis)), outOf(pelvis, step(BONE.pelvis, BONE.chest)));
    for (const side of [0, 1] as const) {
      const s = side === 0 ? -1 : 1;
      const holds = hold.reins[0] === side || hold.reins[1] === side;
      const [x, y, z] = hold.fists[side];
      // One hand is always a little ahead of and above the other, and both shift now and then.
      const own = 0.012 * wander(clock * 0.21, seed + 20 + side);
      const over = side === (hash(seed + 11) < 0.5 ? 0 : 1) ? 0.5 : -0.5;
      const fist = holds
        ? plus(hips, [
            s * x * k,
            (y + own + over * hold.uneven[0] + 0.5 * give + RIDE.pullUpM * pull - hold.sink * rest) * k,
            (z + 1.3 * own + over * hold.uneven[1] + give * (side === 0 ? 1 : 0.8) - RIDE.pullBackM * pull - 0.4 * hold.sink * rest) * k,
          ])
        : plus(hips, [s * x * k, y * k, (z + own) * k]);
      const shoulder = plus(waist, outOf(chest, step(BONE.chest, BONE.arm[side])));
      const [away, up, ahead] = hold.elbows[side];
      const elbow: V3 = [s * away, up, ahead];
      const lower = j.forearm + FIST_M * k;
      const r = reach(into(chest, plus(fist, shoulder, -1)), j.upperArm, lower, into(chest, elbow), 1);
      const o = POSE.arm[side];
      [out[o], out[o + 1], out[o + 2]] = r.turns;
      out[o + 3] = -r.bend;
      out[o + 4] = 0;
      const arm = within(chest, r.upper);
      const hand = plus(plus(shoulder, arm[1], -j.upperArm), within(arm, turned(-r.bend, 0, 0))[1], -lower);
      if (hold.reins[0] === side) this.reinEnds[0] = plus(hand, [hold.reins[1] === side ? -0.014 : 0, 0, 0]);
      if (hold.reins[1] === side) this.reinEnds[1] = plus(hand, [hold.reins[0] === side ? 0.014 : 0, 0, 0]);
    }
  }
}

