/**
 * Street people (C-141): what a pose is. One row of numbers, filled by motion.ts (on foot) and driving.ts (on a cart) and put on the
 * bones by streetPerson.ts.
 */
/** Offsets into a pose. Arms hold five numbers a side, legs six. Angles in radians, body offsets in metres. */
export const POSE = {
  bodyX: 0, bodyY: 1, bodyZ: 2, bodyRoll: 3,
  pelvisYaw: 4, pelvisRoll: 5, pelvisPitch: 6,
  chestPitch: 7, chestYaw: 8, chestRoll: 9,
  headPitch: 10, headYaw: 11, headRoll: 12,
  /** swing (minus = forward), twist, out from the body, elbow (minus = bent), hand */
  arm: [13, 18],
  /** swing (minus = forward), out from the body, knee (plus = bent), ankle, foot turned out, twist (0 on foot) */
  leg: [23, 29],
} as const;
export const POSE_LENGTH = 35;
export type Pose = Float32Array;
