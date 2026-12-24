/**
 * Street people (C-141): the movement layer. A pose is a row of numbers (POSE); a walk, a stance or a reaction fills one in and
 * `PersonMotion` blends from the last to the next. Plain numbers, no three.js, no clothes: any build walks with any gait.
 *
 * The walk is built from the feet up (P-14 rule: by distance, never by the clock). A foot on the ground keeps its heel or its
 * ball on one spot while the body passes over it; the knee and hip follow from where the foot is.
 */
import { BUILDS, jointsOf, type Build, type BuildId, type Joints } from './builds';
import { clamp, lerp, smooth } from './shape';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Offsets into a pose. Arms and legs hold five numbers a side. Angles in radians, body offsets in metres. */
export const POSE = {
  bodyX: 0, bodyY: 1, bodyZ: 2, bodyRoll: 3,
  pelvisYaw: 4, pelvisRoll: 5, pelvisPitch: 6,
  chestPitch: 7, chestYaw: 8, chestRoll: 9,
  headPitch: 10, headYaw: 11, headRoll: 12,
  /** swing (minus = forward), twist, out from the body, elbow (minus = bent), hand */
  arm: [13, 18],
  /** swing (minus = forward), out from the body, knee (plus = bent), ankle, foot turned out */
  leg: [23, 28],
} as const;
export const POSE_LENGTH = 33;
export type Pose = Float32Array;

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

export function walkPose(b: Build, j: Joints, g: GaitRow, phase: number, stride: number, out: Pose): Pose {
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
  const twist = g.twist * DEG * effort * c0;
  out[POSE.pelvisYaw] = twist;
  out[POSE.pelvisRoll] = -2.6 * DEG * over;
  out[POSE.chestYaw] = -1.75 * twist;
  out[POSE.chestRoll] = 2.2 * DEG * over;
  out[POSE.chestPitch] = b.stoop + g.lean * DEG;
  out[POSE.headYaw] = 0.75 * twist;
  out[POSE.headPitch] = -0.8 * (b.stoop + g.lean * DEG);
  const track = j.hipX * g.track;
  solveLeg(j, 0, bx, by, 0, -track, footA.y, footA.z, footA.pitch, 0, out);
  solveLeg(j, 1, bx, by, 0, track, footB.y, footB.z, footB.pitch, 0, out);
  for (const side of [0, 1] as const) {
    const o = POSE.arm[side];
    const back = (side === 0 ? 1 : -1) * Math.cos(TAU * (u0 - 0.03));
    const amp = g.arm * DEG * effort;
    // The forearm trails: it bends as the arm comes forward and opens as it goes back.
    out[o] = amp * back * (back > 0 ? 1.1 : 0.85) + 2 * DEG;
    out[o + 1] = (side === 0 ? 1 : -1) * 12 * DEG;
    out[o + 2] = (side === 0 ? -1 : 1) * (6 + 60 * b.belly) * DEG;
    out[o + 3] = -(g.elbow * (1 - 0.45 * Math.max(0, back)) + 10 * effort * Math.max(0, -back)) * DEG;
    out[o + 4] = -9 * DEG;
  }
  return out;
}

/** Arm shapes in degrees: forward, out, turned in, elbow bent, wrist. The hand positions are checked in tests/people.test.mjs. */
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
  point: [82, 14, 0, 8, 0],
  explain: [5, 14, 7, 98, -10],
  wave: [162, 32, 0, 24, 0],
  startled: [35, 36, -9, 99, -25],
  guard: [96, 18, 40, 74, 0],
  halt: [76, 14, 0, 14, 66],
  watch: [5, 16, 34, 115, 0],
  horn: [62, 52, -1, 114, 0],
  drum: [-5, 16, 33, 97, 0],
  fist: [67, 54, -41, 100, 12],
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

export type ActionId = 'walk' | 'stand' | 'attend' | 'talk' | 'cheer' | 'startled' | 'stagger' | 'chase' | 'threaten' | 'halt' | 'timing' | 'horn' | 'drum';

/** Seconds to go from one action to the next: people jump faster than they settle. */
const BLEND_S: Record<ActionId, number> = { walk: 0.3, stand: 0.7, attend: 0.4, talk: 0.45, cheer: 0.3, startled: 0.12, stagger: 0.1, chase: 0.2, threaten: 0.2, halt: 0.18, timing: 0.4, horn: 0.5, drum: 0.5 };

export const ACTION_IDS = Object.keys(BLEND_S) as ActionId[];

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface MotionInput {
  action: ActionId;
  dt: number;
  /** Sim clock, s. */
  elapsed: number;
  /** Ground covered since the last call and the speed it was covered at. */
  movedM?: number;
  speedMps?: number;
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

  constructor(
    buildId: BuildId,
    private readonly manner: MannerId,
    private readonly holds: Holds,
    private readonly seed: number
  ) {
    this.build = BUILDS[buildId];
    this.joints = jointsOf(this.build);
    this.gait = GAITS[GAIT_OF[buildId]];
    this.phase = hash(seed);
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
    const key = this.fill(input, moved, clock);
    if (key !== this.key) {
      this.from.set(this.pose);
      this.blendOf = this.started ? BLEND_S[input.action] : 0;
      this.blendLeft = this.blendOf;
      this.key = key;
    }
    this.started = true;
    this.blendLeft = Math.max(0, this.blendLeft - dt);
    const t = this.blendOf > 0 ? 1 - this.blendLeft / this.blendOf : 1;
    const e = t * t * (3 - 2 * t);
    for (let i = 0; i < POSE_LENGTH; i++) this.pose[i] = lerp(this.from[i], this.to[i], e);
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
  private fill(input: MotionInput, moved: number, clock: number): string {
    const { build: b, joints: j, to } = this;
    const a = input.action;
    if (a === 'walk' || a === 'chase') {
      const speed = input.speedMps ?? 0;
      this.running = speed > (this.running ? RUN_UNTIL_MPS : RUN_FROM_MPS);
      const g = this.running ? GAITS.run : this.gait;
      const stride = strideM(b, g, speed);
      this.phase += moved / stride;
      walkPose(b, j, g, this.phase, stride, to);
      if (a === 'chase') {
        setArm(to, 1, 'fist', { forward: 14 * Math.sin(clock * 9) });
        to[POSE.headPitch] -= 0.06;
      } else if (this.holds !== 'nothing') this.carry(to, g);
      return `${a}|${this.running}`;
    }
    const [id, side, turnNo] = this.stance(clock);
    if (a === 'stand') {
      stancePose(b, j, id, side, clock, to);
      this.look(clock, 1);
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
      setArm(to, 1, 'halt', { forward: 9 * Math.sin(clock * 8) });
      return 'halt';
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
    if (a === 'cheer') {
      stancePose(b, j, 'even', side, clock, to);
      const lift = Math.sin(clock * 6.2);
      const arm = hash(this.seed + 2) < 0.5 || this.holds === 'cane' ? 0 : 1;
      setArm(to, arm, 'wave', { forward: 14 * lift, elbow: 16 * Math.cos(clock * 6.2), out: 9 * Math.sin(clock * 3.1) });
      if (this.manner === 'child' || hash(this.seed + 4) < 0.3) setArm(to, arm === 0 ? 1 : 0, 'wave', { forward: -14 * lift, elbow: 16 });
      else setArm(to, arm === 0 ? 1 : 0, 'hangLoose', { forward: 6 * lift, elbow: 8 });
      to[POSE.headPitch] -= 0.1;
      // Up on the toes with the wave.
      this.risen(0.028 * Math.max(0, lift), side);
      if (this.holds !== 'nothing') this.carry(to, null);
      return 'cheer';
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
      stancePose(b, j, 'easy', 0, clock, to);
      to[POSE.chestPitch] += 7 * DEG;
      setArm(to, 1, 'fist', { forward: 18 * Math.sin(clock * 9), elbow: 14 * Math.cos(clock * 9) });
      setArm(to, 0, 'hip');
      return 'threaten';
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
    to[POSE.headYaw] = yaw * 0.75;
    to[POSE.chestYaw] = yaw * 0.25;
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
