/**
 * Keeps the arms before the body (C-141). The poses of arms.ts were made for the trunks of figure.ts; a trunk from a model is up to 8 cm deeper in front,
 * and folded arms sank into its coat. Here the upper arm swings forward until hand and forearm lie on the cloth. Plain numbers, no three.js.
 */
import { BONE, type Joints } from './builds';
import type { BodyModel } from './generatedBody';
import { outOf, plus, turned, within, type V3 } from './limbs';
import { POSE, type Pose } from './pose';
import { smooth, type FigureMesh } from './shape';

/** How far the trunk reaches ahead of the shoulders, m: one number for each band of height, from the ground up. */
export type Front = Float32Array;
const BAND_M = 0.04;
/** Beside this the hands hang, m from the middle, for shoulders one metre from it. */
const [BEFORE, BESIDE] = [0.62, 0.88];
/** Half the thickness of a hand or a sleeve, m. */
const HALF = { hand: 0.035, sleeve: 0.045 };
/** From the wrist to the middle of the hand, m. */
const PALM_M = 0.07;

export function frontOf(f: Pick<FigureMesh, 'positions'>, m: Pick<BodyModel, 'skinIndices' | 'skinWeights'>, j: Joints): Front {
  const front = new Float32Array(Math.ceil((j.shoulderY + 0.1) / BAND_M));
  const arms = [...BONE.arm, ...BONE.elbow, ...BONE.hand] as number[];
  for (let i = 0; i < f.positions.length / 3; i++) {
    const [x, y, z] = [f.positions[i * 3], f.positions[i * 3 + 1], f.positions[i * 3 + 2]];
    let arm = 0;
    for (let k = 0; k < 4; k++) if (arms.includes(m.skinIndices[i * 4 + k])) arm += m.skinWeights[i * 4 + k];
    if (arm > 0.3 || Math.abs(x) > j.shoulderX * BEFORE) continue;
    // Corners lie some centimetres apart: each speaks for the bands beside its own, too.
    for (const b of [-1, 0, 1]) {
      const band = Math.floor(y / BAND_M) + b;
      if (band >= 0 && band < front.length) front[band] = Math.max(front[band], z);
    }
  }
  return front;
}

/** How much further forward the upper arm has to swing, radians; 0 for an arm that hangs, or is raised, or lies behind the back. */
export function armClear(pose: Pose, side: 0 | 1, j: Joints, front: Front): number {
  const a = POSE.arm[side];
  const lower = turned(pose[a + 3], 0, 0);
  const wrist = outOf(lower, [0, -j.forearm, 0]);
  const palm = plus(wrist, outOf(within(lower, turned(pose[a + 4], 0, 0)), [0, -PALM_M, 0]));
  const shoulderX = (side === 0 ? -1 : 1) * j.shoulderX;
  let more = 0;
  for (let round = 0; round < 5; round++) {
    const upper = turned(pose[a] - more, pose[a + 1], pose[a + 2]);
    let short = 0;
    for (const [past, half] of [[palm, HALF.hand], [wrist, HALF.sleeve], [outOf(lower, [0, -j.forearm / 2, 0]), HALF.sleeve]] as const) {
      const p: V3 = outOf(upper, plus([0, -j.upperArm, 0], past));
      const [x, y, z] = [Math.abs(shoulderX + p[0]) / j.shoulderX, j.shoulderY + p[1], p[2]];
      const body = front[Math.max(0, Math.floor(y / BAND_M))] ?? 0;
      if (y < j.hipY || body <= 0) continue;
      short = Math.max(short, (body + half - z) * smooth(BESIDE, BEFORE, x) * smooth(0, 0.06, z));
    }
    if (short < 0.002) break;
    more += short / j.upperArm;
  }
  return Math.min(more, 0.9);
}
