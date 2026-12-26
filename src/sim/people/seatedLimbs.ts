/**
 * Street people (U-068, C-167): what everybody shares whose hands and feet are on something: reins and a footboard (driving.ts), a
 * steering wheel, or handlebars and pedals (riding.ts). A SeatedWork sets trunk and legs, then the arms, once the shoulders have
 * settled; putFoot() and putHand() bend the limb so that the foot or the fist is exactly there. Plain numbers, no three.js.
 */
import { BONE, type Joints } from './builds';
import { into, outOf, plus, reach, turned, within, type Frame, type V3 } from './limbs';
import { POSE, type Pose } from './pose';
import { lerp, smooth } from './shape';

export interface RoadNow {
  dt: number;
  movedM: number;
  speedMps: number;
  /** The horse has taken fright, or the vehicle has been struck. */
  alarmed: boolean;
}

export interface SeatedWork {
  /** Trunk and legs. `clock` is the person's own. */
  sit(out: Pose, road: RoadNow, clock: number): void;
  /** Arms: after everything else has settled where the shoulders are. */
  grasp(out: Pose, clock: number): void;
}

/** From the middle of the hips down to what is sat on: a thigh's thickness, for a man of 1.73 m with limbs of 1. */
export const SEAT_UNDER_HIPS = 0.1;
/** From the wrist to the middle of the fist, along the forearm. */
export const FIST_M = 0.075;

export const hash = (n: number) => {
  const v = Math.sin(n * 113.5 + 71.9) * 43758.5453;
  return v - Math.floor(v);
};
/** Wanders between -1 and 1 as `x` grows, never the same twice. */
export const wander = (x: number, seed: number) => {
  const n = Math.floor(x);
  return 2 * lerp(hash(n * 1.3 + seed * 17.9), hash((n + 1) * 1.3 + seed * 17.9), smooth(0, 1, x - n)) - 1;
};

export const hipsOf = (p: Pose, j: Joints): V3 => [p[POSE.bodyX], j.hipY + p[POSE.bodyY], p[POSE.bodyZ]];

/** The trunk as it is bent now: how the chest is turned and where the two shoulders are. */
export interface Chest {
  frame: Frame;
  shoulders: readonly [V3, V3];
}
export function chestOf(p: Pose, j: Joints): Chest {
  const pelvis = turned(p[POSE.pelvisPitch], p[POSE.pelvisYaw], p[POSE.pelvisRoll]);
  const frame = within(pelvis, turned(p[POSE.chestPitch], p[POSE.chestYaw], p[POSE.chestRoll]));
  const restOf = (bone: number): V3 => [j.rest[bone * 3], j.rest[bone * 3 + 1], j.rest[bone * 3 + 2]];
  const step = (from: number, to: number) => plus(restOf(to), restOf(from), -1);
  const waist = plus(plus(hipsOf(p, j), step(BONE.body, BONE.pelvis)), outOf(pelvis, step(BONE.pelvis, BONE.chest)));
  const shoulder = (side: 0 | 1) => plus(waist, outOf(frame, step(BONE.chest, BONE.arm[side])));
  return { frame, shoulders: [shoulder(0), shoulder(1)] };
}

/** Bends a leg so that the ankle lies at `ankle` with the foot turned as `foot`; `knee` is the way the knee points. */
export function putFoot(out: Pose, j: Joints, side: 0 | 1, foot: Frame, ankle: V3, knee: V3): void {
  const s = side === 0 ? -1 : 1;
  const hip = plus([s * j.hipX, 0, 0], hipsOf(out, j));
  const r = reach(plus(ankle, hip, -1), j.thigh, j.shin, knee, -1);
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

/**
 * Bends a leg so that the ball of the foot lies at `ball`. The ankle can't take the roll of a leg that hangs out over a saddle, so the foot
 * ends up turned a little otherwise than asked; the ankle is moved until the ball is right all the same.
 */
export function putBall(out: Pose, j: Joints, side: 0 | 1, foot: Frame, ball: V3, knee: V3): void {
  const o = POSE.leg[side];
  const hip = plus([(side === 0 ? -1 : 1) * j.hipX, 0, 0], hipsOf(out, j));
  const sole: V3 = [0, -j.ankleY, j.ball];
  let ankle = plus(ball, outOf(foot, sole), -1);
  for (let i = 0; i < 4; i++) {
    putFoot(out, j, side, foot, ankle, knee);
    const r = reach(plus(ankle, hip, -1), j.thigh, j.shin, knee, -1);
    const shin = within(r.upper, turned(r.bend, 0, 0));
    const got = plus(ankle, outOf(within(shin, turned(out[o + 3], out[o + 4], 0)), sole));
    ankle = plus(ankle, plus(ball, got, -1));
  }
}

/** Bends an arm so that the fist's middle, `fistM` past the wrist, lies at `fist`; `elbow` is the way the elbow points. Returns where it got to. */
export function putHand(out: Pose, j: Joints, side: 0 | 1, chest: Chest, fist: V3, elbow: V3, fistM: number): V3 {
  const shoulder = chest.shoulders[side];
  const lower = j.forearm + fistM;
  const r = reach(into(chest.frame, plus(fist, shoulder, -1)), j.upperArm, lower, into(chest.frame, elbow), 1);
  const o = POSE.arm[side];
  [out[o], out[o + 1], out[o + 2]] = r.turns;
  out[o + 3] = -r.bend;
  out[o + 4] = 0;
  const arm = within(chest.frame, r.upper);
  return plus(plus(shoulder, arm[1], -j.upperArm), within(arm, turned(-r.bend, 0, 0))[1], -lower);
}
