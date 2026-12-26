/**
 * Street people (C-141): the movement layer. A pose is a row of numbers (POSE); a walk, a stance or a reaction fills one in and
 * `PersonMotion` blends from the last to the next. Plain numbers, no three.js, no clothes: any build walks with any gait.
 *
 * The walk is built from the feet up (P-14 rule: by distance, never by the clock). A foot on the ground keeps its heel or its
 * ball on one spot while the body passes over it; the knee and hip follow from where the foot is.
 */
import { BUILDS, jointsOf, type Build, type BuildId, type Joints } from './builds';
import { Reinsman, type DriversPlace, type HoldId } from './driving';
import { Rider, type RiderControls, type RiderRow } from './riding';
import type { SeatedWork } from './seatedLimbs';
import { POSE, POSE_LENGTH, type Pose } from './pose';
import { clamp, lerp, smooth } from './shape';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export { POSE, POSE_LENGTH, type Pose } from './pose';

export interface GaitRow {
  /** Step length against body height at 1.3 m/s. */
  step: number;
  /** Share of the cycle a foot is on the ground: above 0.5 is a walk, below it a run. */
  duty: number;
  /** Where in its travel the foot lands ahead of the hip: 0.5 = as far ahead as it leaves behind. */
  lead: number;
  heelUp: number;
  toeUp: number;
  lift: number;
  sway: number;
  twist: number;
  arm: number;
  elbow: number;
  lean: number;
  /** Distance between the two foot tracks against the hips' width. */
  track: number;
  /** Height of a runner's flight between landings, m. */
  bounce: number;
}
export type GaitId = 'man' | 'stout' | 'old' | 'lady' | 'child' | 'run';
export const GAITS: Record<GaitId, GaitRow> = {
  man: { step: 0.4, duty: 0.61, lead: 0.43, heelUp: 42, toeUp: 16, lift: 0.03, sway: 0.016, twist: 6, arm: 21, elbow: 14, lean: 2, track: 0.6, bounce: 0 },
  stout: { step: 0.36, duty: 0.64, lead: 0.44, heelUp: 33, toeUp: 13, lift: 0.022, sway: 0.027, twist: 7, arm: 18, elbow: 20, lean: -1, track: 0.85, bounce: 0 },
  old: { step: 0.31, duty: 0.67, lead: 0.45, heelUp: 28, toeUp: 9, lift: 0.018, sway: 0.02, twist: 4, arm: 12, elbow: 24, lean: 5, track: 0.8, bounce: 0 },
  // Long skirts: shorter, quicker steps, quiet arms, a little more turn at the hips.
  lady: { step: 0.345, duty: 0.63, lead: 0.44, heelUp: 27, toeUp: 11, lift: 0.014, sway: 0.017, twist: 7, arm: 14, elbow: 20, lean: 1, track: 0.4, bounce: 0 },
  child: { step: 0.44, duty: 0.58, lead: 0.43, heelUp: 46, toeUp: 16, lift: 0.04, sway: 0.014, twist: 8, arm: 30, elbow: 22, lean: 3, track: 0.6, bounce: 0 },
  run: { step: 0.62, duty: 0.31, lead: 0.42, heelUp: 62, toeUp: 6, lift: 0.13, sway: 0.01, twist: 10, arm: 38, elbow: 82, lean: 11, track: 0.35, bounce: 0.05 },
};
export const GAIT_OF: Record<BuildId, GaitId> = {
  man: 'man', manLean: 'man', manStout: 'stout', manOld: 'old', woman: 'lady', womanSlim: 'lady', womanStout: 'stout', youth: 'child', boy: 'child', girl: 'child',
};
/** Breaks into a run at the first speed, drops back to a walk at the second, so a speed between them doesn't flicker. */
const RUN_FROM_MPS = 2.3;
const RUN_UNTIL_MPS = 1.9;

/** Ground covered in one cycle (two steps). Faster walkers take longer and more steps, as people do. */
export function strideM(b: Build, g: GaitRow, speedMps: number): number {
  if (g.duty < 0.5) return clamp(speedMps / 1.6, 0.75 * b.height, 1.9 * b.height);
  return 2 * g.step * b.height * clamp(Math.sqrt(speedMps / 1.3), 0.55, 1.2);
}

export interface FootState {
  /** Ankle in figure space (z ahead of the hips) and the sole's pitch, plus = toe down. */
  z: number;
  y: number;
  pitch: number;
  planted: boolean;
}

const turn = (y: number, z: number, p: number): [number, number] => [y * Math.cos(p) - z * Math.sin(p), y * Math.sin(p) + z * Math.cos(p)];

/** One foot at `u` (0 to 1) of its cycle; 0 is the heel touching down. */
export function footAt(j: Joints, g: GaitRow, stride: number, u: number, out: FootState): FootState {
  const travel = stride * g.duty;
  const ground = (q: number) => {
    const flat = travel * (g.lead - q);
    const down = -g.toeUp * DEG * (1 - smooth(0, 0.16, q));
    const up = g.heelUp * DEG * Math.max(0, (q - 0.55) / 0.45) ** 1.7;
    const pitch = down + up;
    // Turn about the heel while the toe is up; once the heel is up, roll over the ball to the toe.
    const pivot = pitch < 0 ? -j.heel : j.ball * (1 + 0.42 * clamp(up / (25 * DEG), 0, 1));
    const [y, z] = turn(j.ankleY, -pivot, pitch);
    out.y = y;
    out.z = flat + pivot + z;
    out.pitch = pitch;
  };
  if (u < g.duty) {
    ground(u / g.duty);
    out.planted = true;
    return out;
  }
  const t = (u - g.duty) / (1 - g.duty);
  ground(1);
  const [y0, z0, p0] = [out.y, out.z, out.pitch];
  ground(0);
  const [y1, z1, p1] = [out.y, out.z, out.pitch];
  // Leaves and lands at the ground's own speed, so neither end jerks.
  const m = -stride * (1 - g.duty);
  const t2 = t * t;
  const t3 = t2 * t;
  out.z = (2 * t3 - 3 * t2 + 1) * z0 + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * z1 + (t3 - t2) * m;
  out.pitch = lerp(p0, p1, smooth(0, 0.8, t));
  const path = lerp(y0, y1, smooth(0, 0.85, t)) + g.lift * j.thigh * 2.4 * Math.sin(Math.PI * t) ** 1.3;
  // The sole never dips under the ground on its way through.
  const lowest = Math.max(-turn(-j.ankleY, j.ball * 1.45, out.pitch)[0], -turn(-j.ankleY, -j.heel * 1.3, out.pitch)[0]) + 0.012;
  const clear = Math.sin(Math.PI * t) ** 0.5;
  out.y = Math.max(path, lerp(path, lowest, clear));
  out.planted = false;
  return out;
}

/** Hip, knee and ankle for a foot at `ax, ay, az`; `bx, by, bz` is how far the body has moved from rest. */
export function solveLeg(j: Joints, side: 0 | 1, bx: number, by: number, bz: number, ax: number, ay: number, az: number, pitch: number, turnOut: number, out: Pose): void {
  const hipX = (side === 0 ? -j.hipX : j.hipX) + bx;
  const dx = ax - hipX;
  const dy = j.hipY + by - ay;
  const dz = az - bz;
  const down = Math.hypot(dx, dy);
  const reach = clamp(Math.hypot(down, dz), 0.2 * j.thigh, (j.thigh + j.shin) * 0.9995);
  const knee = Math.PI - Math.acos(clamp((j.thigh ** 2 + j.shin ** 2 - reach ** 2) / (2 * j.thigh * j.shin), -1, 1));
  const ahead = Math.atan2(dz, down) + Math.acos(clamp((j.thigh ** 2 + reach ** 2 - j.shin ** 2) / (2 * j.thigh * reach), -1, 1));
  const o = POSE.leg[side];
  out[o] = -ahead;
  out[o + 1] = Math.atan2(dx, dy);
  out[o + 2] = knee;
  out[o + 3] = pitch + ahead - knee;
  out[o + 4] = turnOut;
}

const footA: FootState = { z: 0, y: 0, pitch: 0, planted: false };
const footB: FootState = { z: 0, y: 0, pitch: 0, planted: false };

/** How far the hips sit below standing height so that every planted foot is within reach, without a corner where they swap. */
function hipDrop(j: Joints, a: FootState, b: FootState): number {
  const leg = (j.thigh + j.shin) * 0.992;
  let sum = 0;
  for (const f of [a, b]) if (f.planted) sum += Math.exp(-(f.y + Math.sqrt(Math.max(0.01, leg * leg - f.z * f.z)) - j.hipY) * 55);
  return Math.min(-0.004, -Math.log(sum) / 55);
}

/** Hip height through the cycle. Between a runner's landings the body flies from the last push to the next landing. */
function hipHeight(j: Joints, g: GaitRow, stride: number, u0: number): number {
  const at = (u: number) => hipDrop(j, footAt(j, g, stride, u % 1, footA), footAt(j, g, stride, (u + 0.5) % 1, footB));
  const half = u0 % 0.5;
  if (half < g.duty) return at(u0);
  const t = (half - g.duty) / (0.5 - g.duty);
  return lerp(at(g.duty - 1e-4), at(0), t) + g.bounce * 4 * t * (1 - t);
}

/** What is a person's own in a walk. Left out: the plain gait of the table. */
export interface WalkHabit {
  /** How far each arm swings against the table: nobody swings both the same. */
  arms: readonly [number, number];
  /** Share of a cycle the arms trail the legs, and the forearm the upper arm. */
  lag: number;
  /** Runs on for ever from -1 to 1 without repeating: makes one step a little different from the next. */
  drift: number;
}

const PLAIN_WALK: WalkHabit = { arms: [1, 1], lag: 0.04, drift: 0 };

export function walkPose(b: Build, j: Joints, g: GaitRow, phase: number, stride: number, out: Pose, own: WalkHabit = PLAIN_WALK): Pose {
  out.fill(0);
  const u0 = phase - Math.floor(phase);
  const u1 = (u0 + 0.5) % 1;
  const by = hipHeight(j, g, stride, u0);
  footAt(j, g, stride, u0, footA);
  footAt(j, g, stride, u1, footB);
  const effort = clamp(stride / (2 * g.step * b.height), 0.4, 1.3);
  const c0 = Math.cos(TAU * u0);
  const over = Math.cos(TAU * (u0 - g.duty / 2));
  const bx = -g.sway * over;
  out[POSE.bodyX] = bx;
  out[POSE.bodyY] = by;
  const twist = g.twist * DEG * effort * (1 + 0.2 * own.drift) * c0;
  // The trunk gives a little as each heel lands and straightens over the leg; the head stays level through all of it.
  const give = 1.3 * DEG * effort * Math.cos(2 * TAU * (u0 - 0.06));
  out[POSE.pelvisYaw] = twist;
  out[POSE.pelvisRoll] = -2.6 * DEG * over;
  out[POSE.chestYaw] = -1.75 * twist;
  out[POSE.chestRoll] = 2.2 * DEG * over;
  out[POSE.chestPitch] = b.stoop + g.lean * DEG + give;
  out[POSE.headYaw] = 0.75 * twist;
  out[POSE.headRoll] = 0.4 * DEG * over;
  out[POSE.headPitch] = -0.8 * (b.stoop + g.lean * DEG) - give;
  const track = j.hipX * g.track;
  solveLeg(j, 0, bx, by, 0, -track, footA.y, footA.z, footA.pitch, 0, out);
  solveLeg(j, 1, bx, by, 0, track, footB.y, footB.z, footB.pitch, 0, out);
  for (const side of [0, 1] as const) {
    const o = POSE.arm[side];
    const way = side === 0 ? 1 : -1;
    const back = way * Math.cos(TAU * (u0 - own.lag));
    // Shoulder, elbow, wrist: each a little later than the one above it, like a chain and not like a lever.
    const follows = way * Math.cos(TAU * (u0 - own.lag - 0.075));
    const hand = way * Math.cos(TAU * (u0 - own.lag - 0.16));
    const amp = g.arm * DEG * effort * own.arms[side] * (1 + 0.22 * own.drift * way);
    out[o] = amp * back * (back > 0 ? 1.1 : 0.85) + 2 * DEG;
    out[o + 1] = way * (12 + 5 * follows) * DEG;
    out[o + 2] = -way * (6 + 60 * b.belly - 1.5 * follows) * DEG;
    out[o + 3] = -(g.elbow * (1 - 0.45 * Math.max(0, follows)) + 13 * effort * own.arms[side] * Math.max(0, -follows)) * DEG;
    out[o + 4] = (-7 + 7 * hand) * DEG;
  }
  return out;
}

/**
 * Arm shapes in degrees: forward, out, turned in, elbow bent, wrist. The hand positions are checked in tests/people.test.mjs.
 * A raised arm is always bent, the hand above the elbow: never a straight arm stretched up or out (Gilles, 24 Dec 2026).
 */
type ArmRow = readonly [forward: number, out: number, inward: number, elbow: number, wrist: number];
export const ARMS = {
  hang: [2, 8, 14, 13, 4],
  hangLoose: [-5, 11, 20, 20, 6],
  pocket: [-17, 23, 46, 66, 0],
  hip: [-17, 42, 64, 98, 0],
  behind: [-22, 26, 93, 83, 0],
  clasped: [-1, 16, 59, 81, 0],
  folded: [17, 8, 71, 104, 0],
  lapel: [-5, 26, 41, 141, 0],
  carry: [-3, 9, 0, 24, 0],
  cane: [13, 5, 0, 22, 0],
  shade: [42, 126, -72, 128, 0],
  point: [55, 27, -4, 33, 0],
  explain: [5, 14, 7, 98, -10],
  startled: [35, 36, -9, 99, -25],
  guard: [96, 18, 40, 74, 0],
  halt: [76, 14, 0, 14, 66],
  watch: [5, 16, 34, 115, 0],
  horn: [62, 52, -1, 114, 0],
  drum: [-5, 16, 33, 97, 0],
  fist: [67, 54, -41, 100, 12],
  waveHigh: [23, 115, -94, 57, 0],
  up: [28, 148, -122, 48, 0],
  cocked: [38, 67, -67, 104, 0],
  clap: [40, 6, 43, 82, 0],
  call: [58, 30, 34, 128, 0],
  brim: [48, 85, -58, 124, 0],
  hanky: [49, 48, -52, 86, 0],
  chin: [42, 10, 44, 128, 0],
  sweepOut: [24, 52, -56, 42, 0],
  sweepIn: [39, 37, 23, 93, 0],
} satisfies Record<string, ArmRow>;
export type ArmId = keyof typeof ARMS;

function setArm(out: Pose, side: 0 | 1, id: ArmId, extra?: Partial<Record<'forward' | 'elbow' | 'out', number>>): void {
  const [forward, away, inward, elbow, wrist] = ARMS[id];
  const o = POSE.arm[side];
  const sign = side === 0 ? -1 : 1;
  out[o] = -(forward + (extra?.forward ?? 0)) * DEG;
  out[o + 1] = -sign * inward * DEG;
  out[o + 2] = sign * (away + (extra?.out ?? 0)) * DEG;
  out[o + 3] = -(elbow + (extra?.elbow ?? 0)) * DEG;
  out[o + 4] = -wrist * DEG;
}

/** Standing: where the feet are (out, ahead, turned out in degrees), how far the weight goes to one side, and the arms. */
export interface StanceRow {
  /** Share of the weight carried over one leg: 0 even, 1 all on it. Side is the person's own habit. */
  weight: number;
  /** The free foot against the hips' width, and metres ahead for a 1.73 m man. */
  freeOut: number;
  freeAhead: number;
  chest: number;
  arms: readonly [stand: ArmId, free: ArmId];
}
export const STANCES = {
  even: { weight: 0.1, freeOut: 1.1, freeAhead: 0.02, chest: 0, arms: ['hang', 'hangLoose'] },
  easy: { weight: 0.85, freeOut: 1.35, freeAhead: 0.09, chest: 1, arms: ['hang', 'hangLoose'] },
  pockets: { weight: 0.7, freeOut: 1.45, freeAhead: 0.07, chest: -2, arms: ['pocket', 'pocket'] },
  onePocket: { weight: 0.9, freeOut: 1.4, freeAhead: 0.11, chest: 0, arms: ['hang', 'pocket'] },
  behind: { weight: 0.15, freeOut: 1.4, freeAhead: 0, chest: -4, arms: ['behind', 'behind'] },
  folded: { weight: 0.75, freeOut: 1.5, freeAhead: 0.08, chest: -3, arms: ['folded', 'folded'] },
  akimbo: { weight: 0.6, freeOut: 1.6, freeAhead: 0.04, chest: -1, arms: ['hip', 'hip'] },
  oneHip: { weight: 0.95, freeOut: 1.3, freeAhead: 0.08, chest: 0, arms: ['hang', 'hip'] },
  lapels: { weight: 0.2, freeOut: 1.35, freeAhead: 0.03, chest: -5, arms: ['lapel', 'lapel'] },
  clasped: { weight: 0.6, freeOut: 0.9, freeAhead: 0.05, chest: 0, arms: ['clasped', 'clasped'] },
  looking: { weight: 0.5, freeOut: 1.3, freeAhead: 0.12, chest: 2, arms: ['shade', 'hang'] },
  child: { weight: 0.9, freeOut: 1.5, freeAhead: 0.12, chest: 1, arms: ['behind', 'behind'] },
} satisfies Record<string, StanceRow>;
export type StanceId = keyof typeof STANCES;

/** Who stands how. A list per manner; each person works through it, changing every so often. */
export const MANNERS = {
  gentleman: ['easy', 'onePocket', 'behind', 'even', 'pockets'],
  worker: ['folded', 'pockets', 'easy', 'oneHip', 'onePocket', 'akimbo', 'even', 'looking'],
  farmer: ['lapels', 'pockets', 'folded', 'oneHip', 'looking'],
  officer: ['behind', 'even', 'behind', 'easy'],
  lady: ['clasped', 'easy', 'clasped', 'oneHip', 'even'],
  child: ['child', 'easy', 'pockets', 'even', 'looking'],
  girl: ['clasped', 'child', 'even', 'easy'],
} satisfies Record<string, StanceId[]>;
export type MannerId = keyof typeof MANNERS;

/** Small things people do while they stand about: the arm goes there, stays a moment with a little life in it, and comes back. */
interface GestureRow {
  arm: ArmId;
  lastsS: number;
  /** Size (degrees) and speed (rad/s) of what the hand does there. */
  stir: number;
  rate: number;
  /** Where the eyes go, degrees: plus = down. */
  head: number;
}
export const GESTURES = {
  watch: { arm: 'watch', lastsS: 3.4, stir: 2, rate: 1.3, head: 19 },
  brim: { arm: 'brim', lastsS: 1.7, stir: 4, rate: 6, head: 5 },
  chin: { arm: 'chin', lastsS: 3.8, stir: 3, rate: 3.1, head: 6 },
  point: { arm: 'point', lastsS: 2.1, stir: 3, rate: 2.3, head: -2 },
} satisfies Record<string, GestureRow>;
type GestureId = keyof typeof GESTURES;
const GESTURES_OF: Record<MannerId, readonly GestureId[]> = {
  gentleman: ['watch', 'brim', 'chin'], worker: ['brim', 'chin', 'point'], farmer: ['chin', 'brim', 'watch'], officer: ['watch', 'brim'],
  lady: ['brim', 'point', 'chin'], child: ['point', 'chin'], girl: ['point', 'chin'],
};

/**
 * Ways to cheer (Gilles, 24 Dec 2026: no arms going up and down like tin toys). A cheer is a short burst of one kind; then the
 * person watches for a while, and the next burst is of another kind.
 */
interface CheerRow {
  /** `sway`: the arm swings about its place. `thrust`: it goes from `arm` to `to`, stays up and sinks back. */
  kind: 'sway' | 'thrust';
  arm: ArmId;
  to?: ArmId;
  both: boolean;
  /** Beats a second, for a middling person. */
  rate: number;
  /** Degrees each way: forward, out, elbow. */
  swing: readonly [number, number, number];
  /** Up on the toes, m; chest and head, degrees (plus = forward and down). */
  rise: number;
  chest: number;
  head: number;
}
export const CHEERS = {
  wave: { kind: 'sway', arm: 'waveHigh', both: false, rate: 1.25, swing: [4, 17, 13], rise: 0, chest: -3, head: -4 },
  hurrah: { kind: 'thrust', arm: 'cocked', to: 'up', both: false, rate: 0.8, swing: [0, 0, 0], rise: 0.03, chest: -5, head: -9 },
  bothUp: { kind: 'thrust', arm: 'cocked', to: 'up', both: true, rate: 0.62, swing: [0, 0, 0], rise: 0.035, chest: -6, head: -10 },
  clap: { kind: 'sway', arm: 'clap', both: true, rate: 2.5, swing: [2, 11, 5], rise: 0, chest: 2, head: -2 },
  call: { kind: 'sway', arm: 'call', both: false, rate: 0.7, swing: [3, 2, 4], rise: 0.012, chest: 5, head: -7 },
  hanky: { kind: 'sway', arm: 'hanky', both: false, rate: 1.7, swing: [5, 7, 15], rise: 0.01, chest: -1, head: -3 },
  tipHat: { kind: 'thrust', arm: 'hangLoose', to: 'brim', both: false, rate: 0.5, swing: [0, 0, 0], rise: 0, chest: 4, head: 9 },
  point: { kind: 'sway', arm: 'point', both: false, rate: 0.6, swing: [4, 5, 4], rise: 0, chest: 1, head: -2 },
} satisfies Record<string, CheerRow>;
export type CheerId = keyof typeof CHEERS;
export const CHEERS_OF: Record<MannerId, readonly CheerId[]> = {
  gentleman: ['tipHat', 'wave', 'point', 'hurrah'],
  worker: ['hurrah', 'call', 'wave', 'bothUp'],
  farmer: ['wave', 'call', 'point', 'hurrah'],
  officer: ['tipHat', 'wave'],
  lady: ['hanky', 'point', 'wave'],
  child: ['bothUp', 'wave', 'point', 'hurrah'],
  girl: ['wave', 'bothUp', 'point'],
};

/**
 * Ways to be angry with a driver (Gilles, 26 Dec 2026: "Why have all the people running toward the car their left half raised?").
 * Same shape as the cheers, and like them in bursts, each person with their own arm and their own time; between two bursts a runner just runs.
 */
export const ANGERS = {
  shakeFist: { kind: 'sway', arm: 'fist', both: false, rate: 1.7, swing: [15, 3, 12], rise: 0, chest: 5, head: -3 },
  bothFists: { kind: 'sway', arm: 'fist', both: true, rate: 1.4, swing: [11, 4, 9], rise: 0, chest: 4, head: -5 },
  accuse: { kind: 'thrust', arm: 'explain', to: 'point', both: false, rate: 1.2, swing: [0, 0, 0], rise: 0, chest: 6, head: 1 },
  beOff: { kind: 'thrust', arm: 'sweepIn', to: 'sweepOut', both: false, rate: 1.1, swing: [0, 0, 0], rise: 0, chest: 3, head: -1 },
  shout: { kind: 'sway', arm: 'call', both: false, rate: 0.8, swing: [3, 2, 5], rise: 0, chest: 8, head: -8 },
  stop: { kind: 'sway', arm: 'halt', both: false, rate: 1.3, swing: [8, 3, 3], rise: 0, chest: 2, head: 0 },
} satisfies Record<string, CheerRow>;
export type AngerId = keyof typeof ANGERS;
export const ANGERS_OF: Record<MannerId, readonly AngerId[]> = {
  gentleman: ['accuse', 'shakeFist', 'beOff'],
  worker: ['shakeFist', 'shout', 'bothFists', 'beOff'],
  farmer: ['shout', 'shakeFist', 'accuse'],
  officer: ['stop', 'accuse'],
  lady: ['accuse', 'beOff', 'shout'],
  child: ['shout', 'accuse', 'bothFists'],
  girl: ['shout', 'accuse', 'beOff'],
};
/** How they stand at the car's side between two bursts. */
const CROSS_STANCES: readonly StanceId[] = ['akimbo', 'oneHip', 'easy', 'folded'];

/** When the bursts come: one in every `every` seconds (plus up to so many more by the person), it starts within `start` and lasts `lasts` (plus up to so many). */
interface BurstTiming {
  every: readonly [number, number];
  start: number;
  lasts: readonly [number, number];
}
const CHEER_TIMING: BurstTiming = { every: [6, 4], start: 1.6, lasts: [1.5, 1.7] };
const CLAP_TIMING: BurstTiming = { every: [6, 4], start: 1.6, lasts: [2.4, 2.4] };
const ANGER_TIMING: BurstTiming = { every: [3, 2.2], start: 1.1, lasts: [1.3, 1] };

export type Holds = 'nothing' | 'cane' | 'bag';

/** `side` is the leg the weight rests on. `sinceS` runs on slowly for breathing and small shifts. */
export function stancePose(b: Build, j: Joints, id: StanceId, side: 0 | 1, clock: number, out: Pose): Pose {
  const s = STANCES[id] as StanceRow;
  const k = b.height / 1.73;
  const free = side === 0 ? 1 : 0;
  const sign = side === 0 ? -1 : 1;
  out.fill(0);
  const shift = Math.sin(clock * 0.23) * 0.006;
  const bx = sign * j.hipX * 0.62 * s.weight + shift;
  const by = -0.006 * k - 0.012 * k * s.weight;
  out[POSE.bodyX] = bx;
  out[POSE.bodyY] = by;
  // Weight on one leg: that hip rides up, the shoulders tip back over it, the head stays level.
  out[POSE.pelvisRoll] = sign * 5 * DEG * s.weight;
  out[POSE.chestRoll] = -sign * 6.5 * DEG * s.weight;
  out[POSE.headRoll] = sign * 1.5 * DEG * s.weight;
  out[POSE.pelvisYaw] = sign * 4 * DEG * s.weight;
  const breath = Math.sin(clock * 1.45) * 0.7;
  out[POSE.chestPitch] = b.stoop + (s.chest - breath) * DEG;
  out[POSE.headPitch] = -0.7 * b.stoop + 0.4 * breath * DEG;
  solveLeg(j, side, bx, by, 0, sign * j.hipX * 0.92, j.ankleY, -0.012 * k, 0, sign * 9 * DEG, out);
  solveLeg(j, free, bx, by, 0, -sign * j.hipX * s.freeOut, j.ankleY, s.freeAhead * k, 0, -sign * 17 * DEG, out);
  setArm(out, side, s.arms[0]);
  setArm(out, free, s.arms[1]);
  return out;
}

export type ActionId = 'walk' | 'stand' | 'attend' | 'talk' | 'applaud' | 'cheer' | 'startled' | 'stagger' | 'chase' | 'threaten' | 'halt' | 'usher' | 'timing' | 'horn' | 'drum' | 'drive';

/** Seconds to go from one action to the next: people jump faster than they settle. */
const BLEND_S: Record<ActionId, number> = { walk: 0.3, stand: 1.1, attend: 0.6, talk: 0.9, applaud: 0.7, cheer: 0.6, startled: 0.12, stagger: 0.1, chase: 0.2, threaten: 0.2, halt: 0.18, usher: 0.45, timing: 0.4, horn: 0.5, drum: 0.5, drive: 0.4 };

/** What leaves the eyes free to follow something. */
const WATCHES: ReadonlySet<ActionId> = new Set<ActionId>(['walk', 'stand', 'attend', 'talk', 'applaud', 'cheer', 'drive']);

export const ACTION_IDS = Object.keys(BLEND_S) as ActionId[];

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Wanders between -1 and 1, one new value for each whole `x`, so nothing repeats in step with anything else. */
const wander = (x: number, seed: number) => {
  const n = Math.floor(x);
  return 2 * lerp(hash(n * 1.7 + seed * 31.3), hash((n + 1) * 1.7 + seed * 31.3), smooth(0, 1, x - n)) - 1;
};

/** Eyes and head go first, then the weight, the trunk and last the arms: a body that starts all at once looks wound up. */
const STARTS = new Float32Array(POSE_LENGTH);
STARTS.fill(0.06, 0, POSE.headPitch);
STARTS.fill(0.14, POSE.chestPitch, POSE.chestPitch + 3);
STARTS.fill(0.2, POSE.arm[0], POSE.arm[0] + 5);
STARTS.fill(0.28, POSE.arm[1], POSE.arm[1] + 5);
STARTS.fill(0, POSE.headPitch, POSE.headPitch + 3);

export interface MotionInput {
  action: ActionId;
  dt: number;
  /** Sim clock, s. */
  elapsed: number;
  /** Ground covered since the last call and the speed it was covered at. */
  movedM?: number;
  speedMps?: number;
  /** Something worth looking at: its bearing from straight ahead, radians, plus = towards +x. */
  lookYaw?: number;
  /** For a man with the reins or at the wheel: his horse has taken fright or his vehicle was struck. */
  alarmed?: boolean;
}

export class PersonMotion {
  readonly pose: Pose = new Float32Array(POSE_LENGTH);
  readonly build: Build;
  readonly joints: Joints;
  readonly gait: GaitRow;
  /** Cycles walked; its fraction is where the feet are. */
  phase: number;
  private readonly from: Pose = new Float32Array(POSE_LENGTH);
  private readonly to: Pose = new Float32Array(POSE_LENGTH);
  private key = '';
  private blendLeft = 0;
  private blendOf = 1;
  private waitS = 0;
  private waitM = 0;
  private started = false;
  private running = false;
  private gaze = 0;
  private gazeOn = 0;
  private seated: SeatedWork | null = null;
  /** What the arms do on a walk when the hands are empty. */
  private readonly strolls: 'swing' | 'pocket' | 'behind';

  constructor(
    buildId: BuildId,
    private readonly manner: MannerId,
    private readonly holds: Holds,
    private readonly seed: number
  ) {
    this.build = BUILDS[buildId];
    this.joints = jointsOf(this.build);
    this.phase = hash(seed);
    // Nobody walks exactly as the table says: a longer or shorter step, quieter or livelier hips and arms.
    const own = (n: number, by: number) => 1 + by * (2 * hash(seed + n) - 1);
    const g = GAITS[GAIT_OF[buildId]];
    this.gait = { ...g, step: g.step * own(20, 0.07), sway: g.sway * own(21, 0.35), twist: g.twist * own(22, 0.4), arm: g.arm * own(23, 0.3), elbow: g.elbow * own(24, 0.45), lean: g.lean + 1.8 * (2 * hash(seed + 25) - 1), lift: g.lift * own(26, 0.25) };
    const grown = manner === 'gentleman' || manner === 'worker' || manner === 'farmer' || manner === 'officer';
    const taste = hash(seed + 27);
    this.strolls = !grown || holds !== 'nothing' ? 'swing' : taste < (manner === 'officer' ? 0.55 : 0.14) ? 'behind' : manner !== 'officer' && taste < 0.42 ? 'pocket' : 'swing';
  }

  /** Puts him on a cart: from now on the action 'drive' works, and the answer says where his hands hold the reins. */
  takeReins(place: DriversPlace, hold: HoldId): Reinsman {
    const reins = new Reinsman(this.build, this.joints, place, hold, this.seed);
    this.seated = reins;
    return reins;
  }

  /** Puts him on something else he drives or rides (riding.ts): from now on the action 'drive' works. */
  takeControls(who: RiderRow, controls: RiderControls): Rider {
    const rider = new Rider(this.build, this.joints, who, controls);
    this.seated = rider;
    return rider;
  }

  /**
   * Takes one step. `every` lets a far figure be posed less often: time and distance are kept until it is its turn, so nothing
   * is lost. Returns whether the pose changed.
   */
  step(input: MotionInput, everyS = 0): boolean {
    this.waitS += input.dt;
    this.waitM += Math.abs(input.movedM ?? 0);
    if (this.started && this.waitS < everyS) return false;
    const dt = this.waitS;
    const moved = this.waitM;
    this.waitS = 0;
    this.waitM = 0;
    const clock = input.elapsed + this.seed * 7.3;
    const key = this.fill(input, moved, clock, dt);
    this.watch(input, dt);
    if (key === 'drive') this.seated!.grasp(this.to, clock);
    if (key !== this.key) {
      this.from.set(this.pose);
      this.blendOf = this.started ? BLEND_S[input.action] : 0;
      this.blendLeft = this.blendOf;
      this.key = key;
    }
    this.started = true;
    this.blendLeft = Math.max(0, this.blendLeft - dt);
    const t = this.blendOf > 0 ? 1 - this.blendLeft / this.blendOf : 1;
    const together = this.blendOf < 0.35;
    for (let i = 0; i < POSE_LENGTH; i++) {
      const e = smooth(0, 1, together ? t : (t - STARTS[i]) / 0.72);
      this.pose[i] = lerp(this.from[i], this.to[i], e);
    }
    return true;
  }

  private stance(clock: number): [StanceId, 0 | 1, number] {
    // A new stance every 9 to 20 seconds, at this person's own pace.
    const span = 9 + 11 * hash(this.seed + 0.5);
    const turnNo = Math.floor(clock / span);
    const list = MANNERS[this.manner];
    const id = list[(turnNo + Math.floor(hash(this.seed) * list.length)) % list.length];
    return [id, hash(this.seed * 3 + turnNo) < 0.5 ? 0 : 1, turnNo];
  }

  /** Writes the wanted pose into `to`; the returned key changes when a blend is due. */
  private fill(input: MotionInput, moved: number, clock: number, dt: number): string {
    const { build: b, joints: j, to } = this;
    const a = input.action;
    if (a === 'walk' || a === 'chase') {
      const speed = input.speedMps ?? 0;
      this.running = speed > (this.running ? RUN_UNTIL_MPS : RUN_FROM_MPS);
      const g = this.running ? GAITS.run : this.gait;
      const stride = strideM(b, g, speed);
      this.phase += moved / stride;
      const s = this.seed;
      walkPose(b, j, g, this.phase, stride, to, {
        arms: [0.84 + 0.32 * hash(s + 30), 0.84 + 0.32 * hash(s + 31)], lag: 0.035 + 0.035 * hash(s + 32), drift: this.running ? 0 : wander(this.phase * 1.6, s),
      });
      if (a === 'chase') {
        to[POSE.headPitch] -= 0.06;
        if (this.holds !== 'nothing') this.carry(to, g);
        this.burst(clock, ANGERS, ANGERS_OF[this.manner], ANGER_TIMING);
        return `${a}|${this.running}`;
      }
      if (!this.running) {
        if (this.strolls === 'pocket') setArm(to, s % 2 === 0 ? 0 : 1, 'pocket', { forward: -0.12 * to[POSE.arm[s % 2 === 0 ? 0 : 1]] / DEG });
        if (this.strolls === 'behind') for (const side of [0, 1] as const) setArm(to, side, 'behind', { elbow: 1.5 * wander(this.phase * 2, s + side) });
        // Eyes on the way ahead, with a glance at a window or a face now and then.
        this.look(clock, 0.45);
        to[POSE.headPitch] += 0.05 * wander(clock * 0.31, s + 3);
      }
      if (this.holds !== 'nothing') this.carry(to, g);
      return `${a}|${this.running}`;
    }
    if (a === 'drive' && this.seated) {
      this.seated.sit(to, { dt, movedM: moved, speedMps: input.speedMps ?? 0, alarmed: input.alarmed ?? false }, clock);
      // Mostly the road ahead; more of the street when the cart stands.
      this.look(clock, (input.speedMps ?? 0) > 0.3 ? 0.4 : 0.85);
      return 'drive';
    }
    const [id, side, turnNo] = this.stance(clock);
    if (a === 'stand') {
      stancePose(b, j, id, side, clock, to);
      this.look(clock, 1);
      this.fidget(clock, side);
      if (this.holds !== 'nothing') this.carry(to, null);
      return `stand|${id}|${side}|${turnNo}`;
    }
    if (a === 'attend') {
      // Standing to attention at a post.
      stancePose(b, j, 'even', side, clock, to);
      this.look(clock, 0.7);
      return 'attend';
    }
    if (a === 'halt') {
      // The constable's raised hand.
      stancePose(b, j, 'even', side, clock, to);
      setArm(to, this.leads(), 'halt', { forward: 9 * Math.sin(clock * 8) });
      return 'halt';
    }
    if (a === 'usher') {
      // Come on, come through: the arm sweeps across in his own time, with a pause now and then.
      stancePose(b, j, 'even', side, clock, to);
      const beats = 0.62 * clock + 0.12 * Math.sin(clock * 1.7);
      const f = beats - Math.floor(beats);
      const busy = hash(Math.floor(beats) + this.seed * 5) < 0.75 ? 1 : 0;
      const across = smooth(0.1, 0.5, f) * (1 - smooth(0.6, 1, f)) * busy;
      setArm(to, 1, 'sweepOut');
      const o = POSE.arm[1];
      const out = to.slice(o, o + 5);
      setArm(to, 1, 'sweepIn');
      for (let q = 0; q < 5; q++) to[o + q] = lerp(out[q], to[o + q], across);
      to[POSE.chestYaw] -= 0.1 * across;
      return 'usher';
    }
    if (a === 'timing') {
      // Watch in one hand, eyes going from it to the road and back.
      stancePose(b, j, 'easy', 0, clock, to);
      setArm(to, 1, 'watch');
      const up = smooth(-0.2, 0.5, Math.sin(clock * 0.9));
      to[POSE.headPitch] += lerp(0.42, 0, up);
      to[POSE.headYaw] = 0.3 * up * Math.sin(clock * 0.5);
      return 'timing';
    }
    if (a === 'horn' || a === 'drum') {
      stancePose(b, j, 'even', side, clock, to);
      const beat = Math.sin(clock * 6.6);
      setArm(to, 0, a, a === 'drum' ? { elbow: 15 * beat } : { elbow: 2 * beat });
      setArm(to, 1, a, a === 'drum' ? { elbow: -15 * beat } : { elbow: -2 * beat });
      to[POSE.bodyX] += 0.012 * Math.sin(clock * 3.3);
      to[POSE.chestPitch] += 0.03 * Math.sin(clock * 3.3);
      to[POSE.headPitch] += a === 'horn' ? -0.05 : 0.12;
      return a;
    }
    if (a === 'talk') {
      stancePose(b, j, id === 'looking' ? 'easy' : id, side, clock, to);
      // Turns at speaking: one hand explains, the head nods along; the listener keeps the stance and watches.
      const beat = clock / 3.4;
      const says = hash(Math.floor(beat) + this.seed * 13) < 0.5;
      const swell = says ? Math.sin(Math.PI * (beat - Math.floor(beat))) ** 0.7 : 0;
      const hand = this.holds === 'cane' ? 0 : 1;
      if (swell > 0) {
        const keep = to.slice(POSE.arm[hand], POSE.arm[hand] + 5);
        setArm(to, hand, 'explain', { forward: 9 * Math.sin(clock * 3.1), elbow: 13 * Math.sin(clock * 3.1 + 0.8), out: 5 * Math.sin(clock * 2.1) });
        for (let i = 0; i < 5; i++) to[POSE.arm[hand] + i] = lerp(keep[i], to[POSE.arm[hand] + i], swell);
      }
      to[POSE.headPitch] += (says ? 0.07 : 0.035) * Math.sin(clock * (says ? 2.9 : 1.7));
      to[POSE.headYaw] = 0.16 * Math.sin(clock * 0.8);
      to[POSE.headRoll] += 0.05 * Math.sin(clock * 0.55);
      if (this.holds !== 'nothing') this.carry(to, null);
      return `talk|${id}|${side}|${turnNo}`;
    }
    if (a === 'cheer' || a === 'applaud') {
      stancePose(b, j, 'even', side, clock, to);
      this.look(clock, 0.5);
      this.cheer(clock, side, a === 'applaud');
      if (this.holds !== 'nothing') this.carry(to, null);
      return a;
    }
    if (a === 'startled') {
      // Weight thrown back on the rear foot, hands up, face to the car.
      stancePose(b, j, 'easy', side, clock, to);
      const by = -0.055 * b.height * 0.6;
      const bz = -0.05;
      to[POSE.bodyY] = by;
      to[POSE.bodyZ] = bz;
      const sign = side === 0 ? -1 : 1;
      solveLeg(j, side, 0, by, bz, sign * j.hipX * 1.25, j.ankleY, -0.16, 0, sign * 14 * DEG, to);
      solveLeg(j, side === 0 ? 1 : 0, 0, by, bz, -sign * j.hipX * 1.1, j.ankleY, 0.13, 0, 0, to);
      to[POSE.bodyX] = 0;
      to[POSE.pelvisYaw] = to[POSE.pelvisRoll] = to[POSE.chestRoll] = 0;
      to[POSE.chestPitch] = b.stoop - 9 * DEG;
      to[POSE.headPitch] = 5 * DEG;
      setArm(to, 0, 'startled', { forward: 11 * Math.sin(clock * 8), elbow: 9 * Math.cos(clock * 8) });
      setArm(to, 1, 'startled', { forward: 11 * Math.cos(clock * 7.3), elbow: 9 * Math.sin(clock * 7.3) });
      if (this.holds !== 'nothing') this.carry(to, null);
      return 'startled';
    }
    if (a === 'threaten') {
      stancePose(b, j, this.manner === 'child' || this.manner === 'girl' ? 'easy' : CROSS_STANCES[Math.floor(hash(this.seed + 14) * CROSS_STANCES.length)], side, clock, to);
      to[POSE.chestPitch] += 4 * DEG;
      if (this.holds !== 'nothing') this.carry(to, null);
      this.burst(clock, ANGERS, ANGERS_OF[this.manner], ANGER_TIMING);
      return `threaten|${side}`;
    }
    // Stagger: feet wide, knees giving, arms out for balance.
    stancePose(b, j, 'even', side, clock, to);
    const reel = Math.sin(clock * 9);
    const by = -0.07 * b.height * 0.5;
    to[POSE.bodyY] = by;
    to[POSE.bodyX] = 0.05 * reel;
    solveLeg(j, 0, 0.05 * reel, by, 0, -j.hipX * 1.8, j.ankleY, 0.08, 0, -12 * DEG, to);
    solveLeg(j, 1, 0.05 * reel, by, 0, j.hipX * 1.8, j.ankleY, -0.08, 0, 12 * DEG, to);
    to[POSE.chestRoll] = 0.16 * reel;
    to[POSE.chestPitch] = b.stoop + 0.12 * Math.cos(clock * 7);
    setArm(to, 0, 'guard', { out: 34 + 16 * reel, elbow: -30 });
    setArm(to, 1, 'guard', { out: 34 - 16 * reel, elbow: -30 });
    if (this.holds !== 'nothing') this.carry(to, null);
    return 'stagger';
  }

  /** One short burst, then a longer while of watching, then a burst of another kind. Clapping goes on a little longer. */
  private cheer(clock: number, side: 0 | 1, claps: boolean): void {
    const { to, seed } = this;
    // Nobody claps with a basket or a stick in one hand.
    if (claps && this.holds !== 'nothing') return this.risen(0, side);
    const rise = claps ? this.burst(clock, CHEERS, ['clap'], CLAP_TIMING) : this.burst(clock, CHEERS, CHEERS_OF[this.manner], CHEER_TIMING);
    const lean = 0.012 * wander(clock * 0.8, seed + 1);
    to[POSE.bodyX] += lean;
    to[POSE.chestRoll] -= 1.6 * lean;
    this.risen(rise, side);
  }

  /** The arm this person uses: the free one if something is carried, else mostly the right. */
  private leads(): 0 | 1 {
    return this.holds === 'cane' ? 0 : this.holds === 'bag' ? 1 : hash(this.seed + 2) < 0.35 ? 0 : 1;
  }

  /** One burst of a gesture of `table`, laid over the pose; the next is another of `list`. Returns how far it lifts him on his toes, m. */
  private burst<Id extends string>(clock: number, table: Record<Id, CheerRow>, list: readonly Id[], when: BurstTiming): number {
    const { to, seed } = this;
    const span = when.every[0] + when.every[1] * hash(seed + 6);
    const n = Math.floor(clock / span);
    const at = clock - n * span;
    const start = when.start * hash(n + seed * 7);
    const end = start + when.lasts[0] + when.lasts[1] * hash(n + seed * 11);
    const on = smooth(start, start + 0.38, at) * (1 - smooth(end - 0.55, end, at));
    const row = table[list[(n + Math.floor(hash(seed + 8) * list.length)) % list.length]];
    const pace = row.rate * (0.85 + 0.35 * hash(seed + 9));
    // The beat hurries and drags a little, and no two beats are as big as each other.
    const beats = pace * (at - start) + 0.13 * Math.sin(2.1 * at + seed);
    const beat = Math.floor(beats);
    const f = beats - beat;
    const size = lerp(0.62 + 0.38 * hash(beat + seed * 19), 0.62 + 0.38 * hash(beat + 1 + seed * 19), smooth(0, 1, f));
    const free = this.leads();
    const up = row.kind === 'thrust' ? smooth(0, 0.22, f) * (1 - smooth(0.58, 0.98, f)) * (0.55 + 0.45 * size) : 0.5 + 0.5 * Math.sin(TAU * beats);
    for (const s of [0, 1] as const) {
      const leads = s === free;
      if (!leads && (!row.both || this.holds !== 'nothing')) continue;
      const o = POSE.arm[s];
      const rest = to.slice(o, o + 5);
      if (row.kind === 'thrust') {
        setArm(to, s, row.arm);
        const low = to.slice(o, o + 5);
        setArm(to, s, row.to!);
        // The second arm is a shade later and lower than the first.
        const h = leads ? up : Math.max(0, up * 0.9 - 0.04);
        // The elbow opens after the shoulder has started up.
        for (let q = 0; q < 5; q++) to[o + q] = lerp(low[q], to[o + q], q === 3 ? h * h : h);
      } else {
        const swing = Math.sin(TAU * beats - (leads ? 0 : 0.35)) * size;
        const late = Math.sin(TAU * beats - 0.9) * size;
        setArm(to, s, row.arm, { forward: row.swing[0] * swing, out: row.swing[1] * swing, elbow: row.swing[2] * late });
      }
      for (let q = 0; q < 5; q++) to[o + q] = lerp(rest[q], to[o + q], on);
    }
    to[POSE.chestPitch] += row.chest * DEG * on * (0.6 + 0.4 * up);
    to[POSE.headPitch] += row.head * DEG * on * (0.6 + 0.4 * up);
    return row.rise * on * up * size;
  }

  /** A hand to the hat, a look at the watch: about one spell of standing in two. */
  private fidget(clock: number, side: 0 | 1): void {
    const { to, seed } = this;
    const span = 7 + 6 * hash(seed + 12);
    const n = Math.floor(clock / span);
    if (hash(n + seed * 23) > 0.5) return;
    const list: readonly GestureId[] = GESTURES_OF[this.manner];
    const row: GestureRow = GESTURES[list[Math.floor(hash(n + seed * 29) * list.length)]];
    const at = clock - n * span - 0.8;
    const on = smooth(0, 0.6, at) * (1 - smooth(0.6 + row.lastsS, 1.4 + row.lastsS, at));
    if (on <= 0) return;
    const hand = this.holds === 'cane' ? 0 : this.holds === 'bag' ? 1 : side === 0 ? 1 : 0;
    const o = POSE.arm[hand];
    const rest = to.slice(o, o + 5);
    setArm(to, hand, row.arm, { forward: row.stir * Math.sin(clock * row.rate), elbow: row.stir * Math.cos(clock * row.rate * 0.8) });
    for (let q = 0; q < 5; q++) to[o + q] = lerp(rest[q], to[o + q], on);
    to[POSE.headPitch] += row.head * DEG * on;
  }

  /** Turns the head, and a little of the chest, after something that goes by. */
  private watch(input: MotionInput, dt: number): void {
    const { to } = this;
    // In company they look at each other as much as at the road.
    const minds = input.action !== 'talk' || hash(Math.floor((input.elapsed + this.seed * 7.3) / 3.4) + this.seed * 13) < 0.45;
    const sees = minds && input.lookYaw !== undefined && Math.abs(input.lookYaw) < 2 && WATCHES.has(input.action) && !this.running;
    const want = sees ? clamp(input.lookYaw!, -1.25, 1.25) : this.gaze;
    // The head swings round over about a third of a second, however far apart the calls are.
    const near = 1 - Math.exp(-6 * dt);
    this.gaze += (want - this.gaze) * (this.gazeOn < 0.05 ? 1 : near);
    this.gazeOn += ((sees ? 1 : 0) - this.gazeOn) * (1 - Math.exp(-4 * dt));
    if (this.gazeOn < 0.01) return;
    const chest = input.action === 'walk' ? 0 : 0.25;
    to[POSE.headYaw] = lerp(to[POSE.headYaw], this.gaze * (1 - chest) - to[POSE.pelvisYaw], this.gazeOn);
    to[POSE.chestYaw] += this.gaze * chest * this.gazeOn;
  }

  /** Raises the body on the balls of the feet. */
  private risen(up: number, side: 0 | 1): void {
    const { joints: j, to } = this;
    const pitch = Math.asin(clamp(up / (j.ball + 0.02), 0, 0.6));
    const [y, z] = turn(j.ankleY, -j.ball, pitch);
    to[POSE.bodyY] += up;
    for (const s of [0, 1] as const) {
      const sign = s === 0 ? -1 : 1;
      solveLeg(j, s, to[POSE.bodyX], to[POSE.bodyY], 0, sign * j.hipX * 1.1, y, j.ball + z + (s === side ? 0 : 0.02), pitch, sign * 9 * DEG, to);
    }
  }

  private look(clock: number, amount: number): void {
    const { to } = this;
    // Looks one way, holds, looks another: glances, not a fan turning.
    const beat = clock / 2.7;
    const n = Math.floor(beat);
    const go = smooth(0, 0.22, beat - n);
    const yaw = lerp(hash(n + this.seed * 5) - 0.5, hash(n + 1 + this.seed * 5) - 0.5, go) * 1.15 * amount;
    to[POSE.headYaw] += yaw * 0.75;
    to[POSE.chestYaw] += yaw * 0.25;
    to[POSE.headPitch] += 0.08 * (hash(n + this.seed * 9) - 0.5);
  }

  /** The arm with the bag or the cane: swings less, and the hand keeps what it holds hanging straight down. */
  private carry(to: Pose, walking: GaitRow | null): void {
    const side = this.holds === 'cane' ? 1 : 0;
    const o = POSE.arm[side];
    const swing = walking ? to[o] * (this.holds === 'cane' ? 0.75 : 0.45) : 0;
    setArm(to, side, this.holds === 'cane' ? 'cane' : 'carry');
    to[o] += swing;
    to[o + 4] = -(to[o] + to[o + 3] + to[POSE.chestPitch] + to[POSE.pelvisPitch]);
  }
}
