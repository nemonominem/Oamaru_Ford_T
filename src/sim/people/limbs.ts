/**
 * Street people (U-068): a limb of two bones put exactly where it has to be. The walks and stances of motion.ts need none of this;
 * a man holding reins, or with his feet on a footboard, does. Plain numbers, in the bones' own order of turning: about its
 * length (y), then swung (x), then out to the side (z).
 */
export type V3 = readonly [number, number, number];
/** Three columns: where a frame's x, y and z axes point. */
export type Frame = readonly [V3, V3, V3];

export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scaled = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: V3): V3 => scaled(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/** A vector of the frame, seen from outside it, and the other way round. */
export const outOf = (f: Frame, v: V3): V3 => plus(plus(scaled(f[0], v[0]), f[1], v[1]), f[2], v[2]);
export const into = (f: Frame, v: V3): V3 => [dot(f[0], v), dot(f[1], v), dot(f[2], v)];
export const within = (outer: Frame, f: Frame): Frame => [outOf(outer, f[0]), outOf(outer, f[1]), outOf(outer, f[2])];

/** The frame of a bone turned by x, y and z, and the turns that give a frame. */
export function turned(x: number, y: number, z: number): Frame {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [
    [cz * cy - sz * sx * sy, sz * cy + cz * sx * sy, -cx * sy],
    [-sz * cx, cz * cx, sx],
    [cz * sy + sz * sx * cy, sz * sy - cz * sx * cy, cx * cy],
  ];
}
export function turnsOf(f: Frame): [x: number, y: number, z: number] {
  return [Math.asin(Math.max(-1, Math.min(1, f[1][2]))), Math.atan2(-f[0][2], f[2][2]), Math.atan2(-f[1][0], f[1][1])];
}

export interface Reach {
  /** Turns of the upper bone in its parent's frame, and how far the hinge is bent (never negative). */
  turns: [x: number, y: number, z: number];
  bend: number;
  upper: Frame;
}

/**
 * Bends a limb hanging down from the origin so that its end lies at `to`, or as far that way as it goes, with the middle joint
 * towards `middle`. `folds` is 1 for an arm, whose lower half folds forward, and -1 for a leg, whose shin folds back.
 */
export function reach(to: V3, upperM: number, lowerM: number, middle: V3, folds: 1 | -1): Reach {
  const far = Math.hypot(...to) || 1e-6;
  const d = Math.max(Math.abs(upperM - lowerM) * 1.02, Math.min(far, (upperM + lowerM) * 0.9995));
  const along = unit(to);
  const aside = unit(plus(middle, along, -dot(middle, along)));
  const cosAt = (upperM ** 2 + d ** 2 - lowerM ** 2) / (2 * upperM * d);
  const up = Math.acos(Math.max(-1, Math.min(1, cosAt)));
  const upper = plus(scaled(along, Math.cos(up)), aside, Math.sin(up));
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (upperM ** 2 + lowerM ** 2 - d ** 2) / (2 * upperM * lowerM))));
  // The bone's own y runs back up the limb; its z is the side its lower half folds to.
  const y = scaled(upper, -1);
  const lower = plus(scaled(along, d), upper, -upperM);
  const z = scaled(unit(plus(lower, upper, -dot(lower, upper))), folds);
  const f: Frame = [cross(y, z), y, z];
  return { turns: turnsOf(f), bend, upper: f };
}
