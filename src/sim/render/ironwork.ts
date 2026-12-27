// Cast and wrought iron before the fronts of Thames Street, read off a Burton Brothers plate of the 1880s (REF-078): railings on low walls and the
// gates between them. Everything is made of bars, rings, balls and points in one plane: x along the front, y up, z 0 in the middle of the iron.
import * as THREE from 'three';

type Iron = THREE.BufferGeometry[];
/** Triangles of its own, as the stone beside it has. */
const loose = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.index ? g.toNonIndexed() : g);
/** The ends of a bar lie in another piece, or are a thumb's breadth across: left out. */
const bar = (x0: number, y0: number, x1: number, y1: number, thick: number): THREE.BufferGeometry => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const g = new THREE.BoxGeometry(Math.hypot(dx, dy), thick, thick);
  g.setIndex(Array.from(g.index!.array).slice(12));
  return loose(g).rotateZ(Math.atan2(dy, dx)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
};
const upright = (x: number, y0: number, y1: number, thick: number) => bar(x, y0, x, y1, thick);
const point = (x: number, y: number, r: number, high: number, turn = 0) => loose(new THREE.ConeGeometry(r, high, 4, 1, true)).translate(0, high / 2, 0).rotateZ(turn).translate(x, y, 0);
const ball = (x: number, y: number, r: number) => loose(new THREE.SphereGeometry(r, 6, 3)).translate(x, y, 0);
/** Part of a ring: `from` and `sweep` in turns, against the clock from the right. */
const curl = (x: number, y: number, r: number, from: number, sweep: number, thick = 0.011) =>
  loose(new THREE.TorusGeometry(r, thick, 3, Math.max(4, Math.round(sweep * 8)), sweep * Math.PI * 2)).rotateZ(from * Math.PI * 2).translate(x, y, 0);

/** Heads of a railing: `ball` as at the National Bank, `lily` as at the Bank of New South Wales. `h` is the height of the upper rail over the wall. */
export type RailHead = 'ball' | 'lily';
const RAILS: Record<RailHead, { rails: readonly number[]; one: (x: number, h: number, odd: boolean) => Iron }> = {
  // By turns a ball with a point on four scrolled feet, and a slim upright with a small bud.
  ball: { rails: [1, 0.64], one: (x, h, odd) => odd
    ? [upright(x, 0, h * 1.08, 0.022), point(x, h * 1.04, 0.032, h * 0.22), point(x, h * 0.84, 0.012, h * 0.2, 0.7), point(x, h * 0.84, 0.012, h * 0.2, -0.7)]
    : [upright(x, 0, h * 1.2, 0.024), ball(x, h, h * 0.15), point(x, h * 1.2, 0.03, h * 0.38), ...[-1, 1].flatMap((s) => [curl(x + s * h * 0.17, h * 0.3, h * 0.13, s > 0 ? 0.62 : 0.13, 0.75), curl(x + s * h * 0.34, h * 0.13, h * 0.1, s > 0 ? 0.35 : 0.4, 0.75)])] },
  // Uprights with a lily over the rail; between them by turns a short one with a tulip under a ring, and an arch over a small cross.
  lily: { rails: [1, 0.87, 0.21, 0.09], one: (x, h, odd) => odd
    ? [upright(x, 0.09 * h, h * 0.62, 0.02), curl(x, h * 0.72, h * 0.09, 0.4, 0.7), curl(x, h * 0.935, h * 0.045, 0, 1, 0.009)]
    : [upright(x, 0, h * 1.12, 0.026), point(x, h * 1.1, 0.034, h * 0.27), point(x, h * 1.12, 0.02, h * 0.18, 0.9), point(x, h * 1.12, 0.02, h * 0.18, -0.9)] },
};
/** `every`: metres from one thing to the next. It begins and ends half a step from the ends. */
export function railing(head: RailHead, wide: number, h: number, every: number): Iron {
  const { rails, one } = RAILS[head];
  const n = Math.max(1, Math.round(wide / every));
  const out: Iron = rails.map((at) => bar(-wide / 2, at * h, wide / 2, at * h, 0.026));
  for (let i = 0; i < n; i++) out.push(...one(-wide / 2 + ((i + 0.5) * wide) / n, h, (i + Math.floor(n / 2)) % 2 === 1));
  return out;
}

/** A gate `wide` between its posts and `h` to the top of its arch. */
export function gate(wide: number, h: number): Iron {
  const half = wide / 2;
  const [foot, low, belt, mid, top] = [0.02, 0.14, 0.45, 0.6, 0.7].map((v) => v * h);
  const out: Iron = [upright(-half + 0.015, 0, top + 0.04, 0.035), upright(half - 0.015, 0, top + 0.04, 0.035), upright(0, 0, h * 0.98, 0.026)];
  for (const y of [foot, low, belt, mid, top]) out.push(bar(-half, y, half, y, 0.024));
  for (let i = 1; i < 12; i++) if (i !== 6) out.push(upright(-half + (i * wide) / 12, low, belt, 0.014));
  for (const s of [-1, 1]) {
    // Crossed bars with a flower at the foot.
    out.push(bar(0, foot, s * half, low, 0.016), bar(0, low, s * half, foot, 0.016), ball(s * half * 0.5, (foot + low) / 2, h * 0.035));
    // A spear at each quarter with a ball on the rail; the arch between them, and the rail that falls away to the post.
    out.push(upright(s * half * 0.5, belt, h * 0.88, 0.022), ball(s * half * 0.5, top, h * 0.03), point(s * half * 0.5, h * 0.87, 0.03, h * 0.1));
    out.push(curl(s * half * 0.76, top + h * 0.055, half * 0.13, s > 0 ? 0.55 : 0.2, 0.75), curl(s * half * 0.25, top + h * 0.07, half * 0.15, s > 0 ? 0.3 : 0.45, 0.75), curl(s * half * 0.12, h * 0.91, half * 0.1, 0, 0.8), curl(s * half * 0.2, belt + h * 0.07, half * 0.14, s > 0 ? 0.6 : 0.15, 0.75), curl(s * half * 0.8, belt + h * 0.07, half * 0.14, s > 0 ? 0.1 : 0.65, 0.75));
    out.push(bar(s * half, top, s * half * 0.72, h * 0.8, 0.02), bar(s * half * 0.72, h * 0.8, s * half * 0.45, h * 0.81, 0.02));
  }
  const arch = half * 0.45;
  out.push(curl(0, h * 0.81, arch, 0, 0.5, 0.012).scale(1, (h * 0.19) / arch, 1).translate(0, h * 0.81 * (1 - (h * 0.19) / arch), 0));
  return out;
}
