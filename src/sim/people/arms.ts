/** Street people (C-141): the shapes an arm can take, one row each, and the one way to put an arm into one. Read by motion.ts and riding.ts. */
import { POSE, type Pose } from './pose';

const DEG = Math.PI / 180;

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
  /** The other arm of a fold: it lies over the first, a wrist's thickness higher and further out. */
  foldedOver: [27, 10, 68, 106, 0],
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

export function setArm(out: Pose, side: 0 | 1, id: ArmId, extra?: Partial<Record<'forward' | 'elbow' | 'out', number>>): void {
  const [forward, away, inward, elbow, wrist] = ARMS[id];
  const o = POSE.arm[side];
  const sign = side === 0 ? -1 : 1;
  out[o] = -(forward + (extra?.forward ?? 0)) * DEG;
  out[o + 1] = -sign * inward * DEG;
  out[o + 2] = sign * (away + (extra?.out ?? 0)) * DEG;
  out[o + 3] = -(elbow + (extra?.elbow ?? 0)) * DEG;
  out[o + 4] = -wrist * DEG;
}
