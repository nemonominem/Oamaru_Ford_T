/**
 * Street people (C-167): the men who drive the other motor cars, ride the bicycles and the race horse. One row per rider.
 *
 *   RIDERS[id] (this file: build, dress, posture)                               \
 *   RiderControls (rivalCar.ts, safetyBicycle.ts, ridingTack.ts: where hands and feet belong)   ->  streetPeople.rider()  ->  one street person
 *
 * Hands are held on the wheel, the bars or the reins and soles on the pedals or in the irons by seatedLimbs.ts, whatever the body between them does. A new
 * rider is a new row; a new vehicle brings its own RiderControls. Plain data and numbers, no three.js.
 */
import { setArm, type ArmId } from './arms';
import type { Build, Joints } from './builds';
import { plus, turned, type V3 } from './limbs';
import type { SeatedLook } from './generatedBody';
import type { MannerId } from './motion';
import type { Dress } from './outfits';
import { POSE, type Pose } from './pose';
import { chestOf, FIST_M, hash, putBall, putHand, SEAT_UNDER_HIPS, wander, type RoadNow, type SeatedWork } from './seatedLimbs';
import { clamp, lerp, smooth } from './shape';

const DEG = Math.PI / 180;

interface PostureRow {
  /** Degrees the trunk leans forward at a quiet pace, and how much more when he goes all out, between these speeds in m/s. */
  lean: number;
  fast: number;
  fastMps: readonly [number, number];
  /** Bend of the upper back over the hips, degrees. */
  slump: number;
  /** Jolts for each metre of road, and what one does to the trunk, degrees. */
  joltsPerM: number;
  jolt: number;
  /** Degrees the trunk goes forward under hard braking and rolls with each push on a pedal. */
  brake: number;
  push: number;
  /** Metres he stands up out of the seat when he goes all out, and how much of the seat's rocking his trunk takes out. */
  rise?: number;
  steady?: number;
}
export const POSTURES = {
  /** Back against the seat, hands low on the wheel. */
  motorist: { lean: -5, fast: 4, fastMps: [8, 13], slump: 7, joltsPerM: 0.3, jolt: 1.6, brake: 7, push: 0 },
  /** Upright on a roadster, like a gentleman. */
  upright: { lean: 11, fast: 12, fastMps: [5, 11], slump: 4, joltsPerM: 0.35, jolt: 1.1, brake: 3, push: 1.6 },
  /** The delivery lad: down over the bars as soon as he hurries. */
  hurried: { lean: 17, fast: 15, fastMps: [4, 10], slump: 6, joltsPerM: 0.35, jolt: 1.4, brake: 3, push: 2.8 },
  /** Up in the irons at a gallop, his weight over the withers: a farmer, not a jockey. */
  horseback: { lean: 4, fast: 42, fastMps: [3, 7], slump: 4, joltsPerM: 0.3, jolt: 1.2, brake: 4, push: 0, rise: 0.05, steady: 0.75 },
  /** Sitting well back on a motor cycle with long bars, a little further over the tank as it runs out. */
  motorcyclist: { lean: 5, fast: 10, fastMps: [6, 13], slump: 6, joltsPerM: 0.35, jolt: 1.3, brake: 4, push: 0 },
  /** Sitting back on a machine that stands on its stand, waiting for somebody. */
  waiting: { lean: 4, fast: 0, fastMps: [1, 2], slump: 11, joltsPerM: 0, jolt: 0, brake: 0, push: 0 },
} satisfies Record<string, PostureRow>;
export type PostureId = keyof typeof POSTURES;

export interface RiderRow {
  posture: PostureId;
  manner: MannerId;
  /** His own number: sets his pace of looking, breathing and riding the road. All different. */
  seed: number;
  /** While his vehicle is parked he sits like this, arms and all. Otherwise his hands are closed on the controls. */
  waits?: { posture: PostureId; arms: readonly [right: ArmId, left: ArmId] };
  dress: Omit<Dress, 'prop'>;
  /** He is drawn as the seated man (generatedBody.ts) with this head; without it he is built from his dress. */
  body?: SeatedLook;
}
/** 'reins' closes the hands of a built man; the seated man's were made closed. */
export const riderDress = ({ dress, body }: RiderRow): Dress => ({ ...dress, prop: body ? 'none' : 'reins' });

/** Keyed by the traffic's own names for them (oamaruTraffic.ts). No motorist or cyclist here stands for a real person. */
export const RIDERS = {
  'car-roadster': {
    posture: 'motorist', manner: 'gentleman', seed: 711, body: { head: 'worker', hat: 'dress' },
    dress: {
      style: 'gentleman', build: 'man', top: 'sackCoat', cloth: 'fawn', lower: 'fawn', legs: 'trousers', hat: 'flatCap', hatCloth: 'brown',
      trim: 'tieRed', face: 'moustache', apron: null, skin: 0xd8a886, hair: 0x3a271b,
    },
  },
  'car-navy-tourer': {
    posture: 'motorist', manner: 'worker', seed: 724, body: { head: 'worker', hat: 'asMade' },
    dress: {
      style: 'gentleman', build: 'manLean', top: 'sackCoat', cloth: 'steel', lower: 'steel', legs: 'trousers', hat: 'flatCap', hatCloth: 'steel',
      trim: 'tieNavy', face: 'moustache', apron: null, skin: 0xcf9a76, hair: 0x563a26,
    },
  },
  'car-tourer': {
    posture: 'motorist', manner: 'gentleman', seed: 737, body: { head: 'gentleman', hat: 'asMade' },
    dress: {
      style: 'gentleman', build: 'manStout', top: 'sackCoat', cloth: 'umber', lower: 'umber', legs: 'trousers', hat: 'bowler', hatCloth: 'soot',
      trim: 'tieGreen', face: 'moustache', apron: null, skin: 0xcf9a76, hair: 0x8d877e,
    },
  },
  /** Mr. Finlayson: a gentleman in tweeds, knickerbockers and stockings (PERSONALITIES.md). */
  'bike-finlayson': {
    posture: 'upright', manner: 'gentleman', seed: 750,
    dress: {
      style: 'gentleman', build: 'manLean', top: 'sackCoat', cloth: 'brown', lower: 'brown', legs: 'knickers', hat: 'boater', hatCloth: 'straw',
      trim: 'tieGreen', face: 'moustache', apron: null, skin: 0xdcb394, hair: 0x7d5c3a,
    },
  },
  /** Alfie the apprentice: a flat-cap delivery lad, shirt sleeves and waistcoat. */
  'bike-alfie': {
    posture: 'hurried', manner: 'worker', seed: 763,
    dress: {
      style: 'worker', build: 'youth', top: 'waistcoat', cloth: 'olive', lower: 'umber', legs: 'trousers', hat: 'flatCap', hatCloth: 'olive',
      trim: 'shirtBlue', face: 'shaven', apron: null, skin: 0xd8a886, hair: 0x7a4227,
    },
  },
  /** The farmer up on Barnaby in the Race (C-172). Nobody in particular, so he has no name. */
  'race-horse': {
    posture: 'horseback', manner: 'worker', seed: 776,
    dress: {
      style: 'farmer', build: 'man', top: 'waistcoat', cloth: 'moleskin', lower: 'umber', legs: 'trousers', hat: 'slouch', hatCloth: 'felt',
      trim: 'shirtCream', face: 'walrus', apron: null, skin: 0xc48d69, hair: 0x563a26,
    },
  },
  /** The man on the Triumph beside Searle's bus (H-123, H-124), who rides it in the Race: hat, collar, tie and moustache from the photograph, colours guessed. Nobody knows who he was, so he has no name. */
  'triumph': {
    posture: 'motorcyclist', manner: 'gentleman', seed: 789, waits: { posture: 'waiting', arms: ['foldedOver', 'folded'] }, body: { head: 'worker', hat: 'dress' },
    dress: {
      style: 'gentleman', build: 'man', top: 'sackCoat', cloth: 'soot', lower: 'soot', legs: 'trousers', hat: 'softFelt', hatCloth: 'heather',
      trim: 'soot', bow: true, face: 'moustache', apron: null, skin: 0xd09a7e, hair: 0x3a271b,
    },
  },
} satisfies Record<string, RiderRow>;
export type RiderId = keyof typeof RIDERS;

/** What the vehicle does under him now. */
export interface ControlsNow {
  /** Steering wheel turned to the left, radians. */
  wheel: number;
  /** Cranks: 0 with the pedal of side 0 straight ahead, growing as he rides on. */
  crank: number;
  /** The seat rocks with the horse: radians, nose down is plus. */
  rock: number;
  /** The vehicle stands parked: he waits (RiderRow.waits). */
  parked: boolean;
}
export interface FootRest {
  /** Under the ball of the foot, and the slope of the foot there, radians, plus = toes up. */
  ball: V3;
  slope: number;
}
/** Everything in the vehicle's frame, +z ahead and +x to the left. Side 0 is his right. */
export interface RiderControls {
  /** Middle of the seat's top for this build. */
  seat: (b: Build) => V3;
  hand: (side: 0 | 1, now: ControlsNow) => V3;
  foot: (side: 0 | 1, now: ControlsNow) => FootRest;
  /** Where the elbows and knees point: out to their own side, up, ahead. */
  elbow: V3;
  knee: V3;
  toesOutDeg: number;
  /** Standing still he leans the vehicle over by this much, radians, and puts his left foot here. */
  stands?: { tilt: number; foot: FootRest };
}

/** Below this he is about to put his foot down, m/s. */
const STOPS_MPS = 0.45;

export class Rider implements SeatedWork {
  /** Set by the vehicle before each step. */
  readonly now: ControlsNow = { wheel: 0, crank: 0, rock: 0, parked: false };
  /** In the vehicle's frame. */
  readonly seat: V3;
  private readonly k: number;
  private metres: number;
  private lastSpeed: number | null = null;
  private slowing = 0;
  private down = 0;

  constructor(
    private readonly b: Build,
    private readonly j: Joints,
    private readonly who: RiderRow,
    private readonly controls: RiderControls
  ) {
    this.k = b.height / 1.73;
    this.seat = controls.seat(b);
    this.metres = 400 * hash(who.seed);
  }

  /** How far the vehicle leans over on his foot, radians to the left. */
  get tilt(): number {
    return this.controls.stands ? this.controls.stands.tilt * smooth(0, 1, this.down) : 0;
  }

  /** He has been set down elsewhere: standing already, if the vehicle stands. */
  reset(speedMps = 0): void {
    this.lastSpeed = null;
    this.slowing = 0;
    this.metres = 400 * hash(this.who.seed);
    this.down = this.controls.stands && speedMps < STOPS_MPS ? 1 : 0;
  }

  sit(out: Pose, road: RoadNow, clock: number): void {
    const { b, j, k, now, controls } = this;
    const waits = now.parked ? this.who.waits : undefined;
    const p: PostureRow = POSTURES[waits ? waits.posture : this.who.posture];
    const seed = this.who.seed;
    const speed = Math.abs(road.speedMps);
    const braking = this.lastSpeed === null || road.dt <= 0 ? 0 : clamp((this.lastSpeed - speed) / road.dt / 4, -0.4, 1);
    this.lastSpeed = speed;
    this.metres += road.movedM;
    this.slowing += (Math.max(braking, road.alarmed ? 0.8 : -1) - this.slowing) * (1 - Math.exp(-6 * road.dt));
    if (controls.stands) this.down = clamp(this.down + (speed < STOPS_MPS ? 2.6 : -3.4) * road.dt, 0, 1);

    const rolling = smooth(0.3, 5, speed);
    const at = this.metres * p.joltsPerM;
    const push = p.push * rolling * Math.sin(now.crank);
    const allOut = smooth(p.fastMps[0], p.fastMps[1], speed);
    const lean = p.lean - (p.steady ?? 0) * (now.rock / DEG) + p.fast * allOut + p.brake * this.slowing + p.jolt * rolling * wander(at * 1.3, seed) - 0.5 * Math.sin(clock * 1.4);
    const roll = p.jolt * rolling * wander(at, seed + 5) + push;
    out.fill(0);
    out[POSE.bodyY] = SEAT_UNDER_HIPS * k * b.limb - j.hipY + (p.rise ?? 0) * allOut;
    out[POSE.pelvisPitch] = (0.5 * lean - p.slump) * DEG;
    out[POSE.pelvisRoll] = 0.4 * roll * DEG;
    out[POSE.chestPitch] = b.stoop + (0.5 * lean + p.slump) * DEG;
    out[POSE.chestRoll] = 0.5 * roll * DEG + this.tilt * 0.65;
    out[POSE.headPitch] = -0.85 * (out[POSE.chestPitch] + out[POSE.pelvisPitch]) + 3 * DEG;
    out[POSE.headRoll] = -0.8 * roll * DEG + this.tilt * 0.3;
    for (const side of [0, 1] as const) this.foot(out, side);
  }

  private foot(out: Pose, side: 0 | 1): void {
    const { j, controls, now, seat, down } = this;
    const s = side === 0 ? -1 : 1;
    let { ball, slope } = controls.foot(side, now);
    if (side === 1 && controls.stands && down > 0) {
      const { foot } = controls.stands;
      const t = smooth(0, 1, down);
      // Off the pedal and out before it goes down.
      ball = plus([lerp(ball[0], foot.ball[0], smooth(0, 0.6, t)), lerp(ball[1], foot.ball[1], t), lerp(ball[2], foot.ball[2], t)], [0, 0.05 * Math.sin(Math.PI * t), 0]);
      slope = lerp(slope, foot.slope, t);
    }
    const f = turned(-slope, s * controls.toesOutDeg * DEG, 0);
    const [out_, up, ahead] = controls.knee;
    putBall(out, j, side, f, plus(ball, seat, -1), [s * out_, up, ahead]);
  }

  grasp(out: Pose): void {
    const arms = this.now.parked && this.who.waits?.arms;
    if (arms) {
      for (const side of [0, 1] as const) setArm(out, side, arms[side]);
      return;
    }
    const { j, k, controls, now, seat } = this;
    const chest = chestOf(out, j);
    for (const side of [0, 1] as const) {
      const [away, up, ahead] = controls.elbow;
      putHand(out, j, side, chest, plus(controls.hand(side, now), seat, -1), [side === 0 ? -away : away, up, ahead], FIST_M * k);
    }
  }
}
