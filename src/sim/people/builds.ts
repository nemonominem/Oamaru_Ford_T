/**
 * Street people (C-141): the body layer. One row per build, in metres; every joint is worked out from the height, so a
 * change here keeps limbs joined. Nothing here knows about clothes (outfits.ts) or movement (motion.ts).
 */
export type BuildId = 'man' | 'manStout' | 'manLean' | 'manOld' | 'woman' | 'womanStout' | 'womanSlim' | 'youth' | 'boy' | 'girl';

export interface Build {
  /** Standing height without hat or boots' heels. */
  height: number;
  /** Half widths of the body under its clothes. */
  shoulder: number;
  chest: number;
  waist: number;
  hip: number;
  /** Depth of the chest and how far the belly and bust stand out beyond it. */
  depth: number;
  belly: number;
  bust: number;
  /** Limb thickness against a grown man's. */
  limb: number;
  /** Head size against a grown man's (children's heads are large for their height). */
  head: number;
  /** Resting forward bend of the upper back, radians. */
  stoop: number;
}

export const BUILDS: Record<BuildId, Build> = {
  man: { height: 1.73, shoulder: 0.186, chest: 0.166, waist: 0.146, hip: 0.156, depth: 0.112, belly: 0.012, bust: 0, limb: 1, head: 1, stoop: 0.03 },
  manStout: { height: 1.7, shoulder: 0.194, chest: 0.184, waist: 0.19, hip: 0.182, depth: 0.128, belly: 0.07, bust: 0, limb: 1.14, head: 1.03, stoop: 0 },
  manLean: { height: 1.8, shoulder: 0.182, chest: 0.154, waist: 0.13, hip: 0.144, depth: 0.1, belly: 0, bust: 0, limb: 0.92, head: 1, stoop: 0.05 },
  manOld: { height: 1.66, shoulder: 0.176, chest: 0.16, waist: 0.158, hip: 0.158, depth: 0.114, belly: 0.034, bust: 0, limb: 0.94, head: 1, stoop: 0.15 },
  woman: { height: 1.61, shoulder: 0.16, chest: 0.142, waist: 0.112, hip: 0.158, depth: 0.098, belly: 0, bust: 0.034, limb: 0.86, head: 0.95, stoop: 0.02 },
  womanStout: { height: 1.58, shoulder: 0.172, chest: 0.166, waist: 0.156, hip: 0.19, depth: 0.118, belly: 0.03, bust: 0.052, limb: 1, head: 0.97, stoop: 0.05 },
  womanSlim: { height: 1.66, shoulder: 0.156, chest: 0.134, waist: 0.104, hip: 0.148, depth: 0.092, belly: 0, bust: 0.026, limb: 0.8, head: 0.94, stoop: 0 },
  youth: { height: 1.52, shoulder: 0.156, chest: 0.136, waist: 0.12, hip: 0.13, depth: 0.092, belly: 0, bust: 0, limb: 0.82, head: 0.96, stoop: 0.03 },
  boy: { height: 1.32, shoulder: 0.136, chest: 0.12, waist: 0.112, hip: 0.118, depth: 0.084, belly: 0.008, bust: 0, limb: 0.72, head: 0.93, stoop: 0 },
  girl: { height: 1.28, shoulder: 0.128, chest: 0.114, waist: 0.108, hip: 0.118, depth: 0.082, belly: 0.008, bust: 0, limb: 0.68, head: 0.93, stoop: 0 },
};

/** Bone numbers of the one street skeleton. Side 0 is -x (the rig's `left`), side 1 is +x. */
export const BONE = {
  body: 0, pelvis: 1, chest: 2, head: 3,
  arm: [4, 7], elbow: [5, 8], hand: [6, 9],
  leg: [10, 13], knee: [11, 14], ankle: [12, 15],
} as const;
export const BONE_COUNT = 16;
export const BONE_PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14] as const;
export const BONE_NAMES = [
  'body', 'pelvis', 'chest', 'head', 'arm-0', 'elbow-0', 'hand-0', 'arm-1', 'elbow-1', 'hand-1',
  'leg-0', 'knee-0', 'ankle-0', 'leg-1', 'knee-1', 'ankle-1',
] as const;

export interface Joints {
  ankleY: number;
  kneeY: number;
  hipY: number;
  hipX: number;
  waistY: number;
  shoulderY: number;
  shoulderX: number;
  elbowY: number;
  wristY: number;
  headY: number;
  chinY: number;
  thigh: number;
  shin: number;
  upperArm: number;
  forearm: number;
  /** Sole: heel behind and ball in front of the ankle. */
  heel: number;
  ball: number;
  /** Rest position of every bone in figure space, x y z each. */
  rest: Float32Array;
}

export function jointsOf(b: Build): Joints {
  const h = b.height;
  const headH = 0.228 * b.head * (0.5 + (0.5 * h) / 1.73);
  const ankleY = 0.047 * h;
  const hipY = 0.525 * h - (b.head / h > 0.65 ? 0.02 * h : 0);
  const kneeY = ankleY + (hipY - ankleY) * 0.5;
  const chinY = h - headH;
  const shoulderY = chinY - 0.056 * h;
  const upperArm = 0.18 * h;
  const forearm = 0.146 * h;
  const j: Joints = {
    ankleY, kneeY, hipY,
    hipX: b.hip * 0.54,
    waistY: hipY + 0.085 * h,
    shoulderY,
    shoulderX: b.shoulder,
    elbowY: shoulderY - upperArm,
    wristY: shoulderY - upperArm - forearm,
    headY: chinY + 0.02 * h,
    chinY,
    thigh: hipY - kneeY,
    shin: kneeY - ankleY,
    upperArm, forearm,
    heel: 0.026 * h,
    ball: 0.084 * h,
    rest: new Float32Array(BONE_COUNT * 3),
  };
  const put = (bone: number, x: number, y: number, z = 0) => j.rest.set([x, y, z], bone * 3);
  put(BONE.body, 0, hipY);
  put(BONE.pelvis, 0, hipY + 0.03 * h);
  put(BONE.chest, 0, j.waistY);
  put(BONE.head, 0, j.headY, -0.006 * h);
  for (const s of [0, 1] as const) {
    const side = s === 0 ? -1 : 1;
    put(BONE.arm[s], side * j.shoulderX, shoulderY);
    put(BONE.elbow[s], side * j.shoulderX, j.elbowY);
    put(BONE.hand[s], side * j.shoulderX, j.wristY);
    put(BONE.leg[s], side * j.hipX, hipY);
    put(BONE.knee[s], side * j.hipX, kneeY);
    put(BONE.ankle[s], side * j.hipX, ankleY);
  }
  return j;
}
