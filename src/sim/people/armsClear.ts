/**
 * Keeps the arms before the body (C-141). The poses of arms.ts were made for the trunks of figure.ts; a trunk from a model is up to 8 cm deeper in front,
 * and wider at the hip: folded arms and hands on the hip sank into its coat. Here the hand is led ahead or outwards, at its own height, until it and the forearm lie on the cloth. Plain numbers, no three.js.
 */
import { BONE, type Joints } from './builds';
import type { BodyModel } from './generatedBody';
import { outOf, plus, reach, turned, within, type V3 } from './limbs';
import { POSE, type Pose } from './pose';
import { smooth, type FigureMesh } from './shape';

/** How far the trunk reaches ahead of the shoulders and to the sides, m: one number for each band of height, from the ground up. */
export interface Trunk {
  front: Float32Array;
  side: Float32Array;
  /** A hand below the hip is in a pocket, and belongs inside. */
  pockets: boolean;
}
const BAND_M = 0.04;
/** Beside this the hands hang, m from the middle, for shoulders one metre from it. */
const [BEFORE, BESIDE] = [0.62, 0.88];
/** From this share of the trunk's half width on a hand is at its side and not before or behind it. */
const AT_SIDE = [0.45, 0.6] as const;
/** Half the thickness of a hand or a sleeve, m. */
const HALF = { hand: 0.02, sleeve: 0.035 };
/** From the wrist to the middle of the hand, m. */
const PALM_M = 0.07;

export function trunkOf(f: Pick<FigureMesh, 'positions'>, m: Pick<BodyModel, 'skinIndices' | 'skinWeights'>, j: Joints, pockets: boolean): Trunk {
  const bands = Math.ceil((j.shoulderY + 0.1) / BAND_M);
  const [front, side] = [new Float32Array(bands), new Float32Array(bands)];
  const arms = [...BONE.arm, ...BONE.elbow, ...BONE.hand] as number[];
  for (let i = 0; i < f.positions.length / 3; i++) {
    const [x, y, z] = [f.positions[i * 3], f.positions[i * 3 + 1], f.positions[i * 3 + 2]];
    let arm = 0;
    for (let k = 0; k < 4; k++) if (arms.includes(m.skinIndices[i * 4 + k])) arm += m.skinWeights[i * 4 + k];
    if (arm > 0.3) continue;
    // Corners lie some centimetres apart: each speaks for the bands beside its own, too.
    for (const b of [-1, 0, 1]) {
      const band = Math.floor(y / BAND_M) + b;
      if (band < 0 || band >= bands) continue;
      if (Math.abs(x) < j.shoulderX * BEFORE) front[band] = Math.max(front[band], z);
      if (Math.abs(z) < 0.1) side[band] = Math.max(side[band], Math.abs(x));
    }
  }
  return { front, side, pockets };
}

/** Folded arms need the elbows beside the chest: past this share of the upper arm in front of the shoulders they only reach out. */
const FOLDS_TO = 0.7;
export function tooStoutToFold({ front }: Trunk, j: Joints): boolean {
  return Math.max(...front.slice(Math.floor((j.elbowY - 0.04) / BAND_M), Math.ceil((j.elbowY + 0.12) / BAND_M))) > FOLDS_TO * j.upperArm;
}

/** Turns of the upper arm (x, y, z) and of the elbow that lay the arm on the cloth; null for an arm that is clear of it, or raised, or behind the back. */
export function armClear(pose: Pose, side: 0 | 1, j: Joints, trunk: Trunk): readonly [number, number, number, number] | null {
  const a = POSE.arm[side];
  const upper = turned(pose[a], pose[a + 1], pose[a + 2]);
  const lower = within(upper, turned(pose[a + 3], 0, 0));
  const elbow0 = outOf(upper, [0, -j.upperArm, 0]);
  const wrist0 = plus(elbow0, outOf(lower, [0, -j.forearm, 0]));
  const palmFromWrist = outOf(within(lower, turned(pose[a + 4], 0, 0)), [0, -PALM_M, 0]);
  const way = side === 0 ? -1 : 1;
  const shoulderX = way * j.shoulderX;
  /** What is missing ahead of a point `half` thick, m. */
  const ahead = (p: V3, half: number): number => {
    const y = j.shoulderY + p[1];
    const x = Math.abs(shoulderX + p[0]) / j.shoulderX;
    // A trunk is round: at the sides less of it is in the way.
    const body = y < j.hipY || x > 1 ? 0 : (trunk.front[Math.floor(y / BAND_M)] ?? 0) * Math.sqrt(1 - x * x);
    return body > 0 ? Math.max(0, body + half - p[2]) * smooth(BESIDE, BEFORE, x) * smooth(0, 0.06, p[2]) : 0;
  };
  /** And beside it: a hand on the hip, or hanging against a skirt. */
  const beside = (p: V3, half: number): number => {
    const y = j.shoulderY + p[1];
    const band = Math.floor(y / BAND_M);
    const [wide, deep] = [trunk.side[band] ?? 0, Math.max(0.12, trunk.front[band] ?? 0)];
    if (!wide || Math.abs(p[2]) >= deep) return 0;
    const x = way * (shoulderX + p[0]);
    const body = wide * Math.sqrt(1 - (p[2] / deep) ** 2);
    return Math.max(0, body + half - x) * smooth(...AT_SIDE, x / wide);
  };
  // Not for a hand behind the back, nor for one in a pocket.
  const palm0 = plus(wrist0, palmFromWrist);
  const outside = smooth(-0.1, -0.04, palm0[2]) * (trunk.pockets ? smooth(0, 0.05, j.shoulderY + palm0[1] - j.hipY) : 1);
  let move: V3 = [0, 0, 0];
  let elbow = elbow0;
  let found: readonly [number, number, number, number] | null = null;
  for (let round = 0; round < 4; round++) {
    const wrist = plus(wrist0, move);
    const palm = plus(wrist, palmFromWrist);
    const out = outside * Math.max(beside(palm, HALF.hand), beside(wrist, HALF.sleeve));
    const on = Math.max(ahead(palm, HALF.hand), ahead(wrist, HALF.sleeve), ahead(plus(elbow, plus(wrist, elbow, -1), 0.6), 0.02));
    if (out < 0.002 && on < 0.002) break;
    // One way at a time: whichever is nearer done.
    move = out >= 0.002 && (on < 0.002 || out < on) ? [way * Math.min(Math.abs(move[0]) + out, 0.15), 0, move[2]] : [move[0], 0, Math.min(move[2] + on, 0.25)];
    const r = reach(plus(wrist0, move), j.upperArm, j.forearm, elbow0, 1);
    elbow = outOf(r.upper, [0, -j.upperArm, 0]);
    found = [...r.turns, -r.bend];
  }
  return found;
}
