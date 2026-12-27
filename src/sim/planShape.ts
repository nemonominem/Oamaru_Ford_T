// A building's outline on the ground, where it is no rectangle (C-215): plain numbers, no three.js. Corners run as one walks round the
// building with it on the left hand, beginning at the left end of the front: x along the front, z towards the street, m.
export type Spot = readonly [x: number, z: number];

export interface PlanWall {
  name: string;
  from: Spot;
  to: Spot;
  length: number;
  /** Which way it looks, and the same as an angle round the upright, against the clock from the street. */
  n: Spot;
  yaw: number;
}
export const planWall = (name: string, from: Spot, to: Spot): PlanWall => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dz);
  const n: Spot = [-dz / length, dx / length];
  return { name, from, to, length, n, yaw: Math.atan2(n[0], n[1]) };
};

/** The outline with every side moved inward by `by`, or side by side by a list; the first side runs from the first corner to the second. */
export function insetPlan(corners: readonly Spot[], by: number | readonly number[]): Spot[] {
  const lines = corners.map((a, i) => {
    const { n } = planWall('', a, corners[(i + 1) % corners.length]);
    return { n, c: n[0] * a[0] + n[1] * a[1] - (typeof by === 'number' ? by : by[i]) };
  });
  return lines.map((b, i) => {
    const a = lines[(i + lines.length - 1) % lines.length];
    const det = a.n[0] * b.n[1] - a.n[1] * b.n[0];
    return [(a.c * b.n[1] - b.c * a.n[1]) / det, (a.n[0] * b.c - b.n[0] * a.c) / det];
  });
}

/** How far a moulding reaches past the corner between two walls for each metre it stands out, to meet its neighbour in a mitre. */
export const mitreAt = (a: PlanWall, b: PlanWall): number => Math.tan(Math.acos(Math.max(-1, Math.min(1, a.n[0] * b.n[0] + a.n[1] * b.n[1]))) / 2);
