// The town's roofs (C-196): what each kind is, and its planes as triangles. No three.js here. Which building has which roof is the
// `roof` of its row in townBuildings.ts; oamaruWorld.ts turns the triangles into meshes.
// Frame: the building's own. x along the front, z towards the street (front wall at d / 2), y from the top of the front wall.
import type { P3 } from './houseSolids';
import { insetPlan, planWall, type Spot } from './planShape';

export type RoofKind =
  /** Four slopes. */
  | 'hip'
  /** One ridge from street to back: a slope behind the front parapet, a gable wall at the back. The Oamaru stores. */
  | 'store'
  /** Two ridges side by side with a valley between, each like 'store': for a front too wide for one span. */
  | 'double store'
  /** Two gables open to the street, no parapet before them (A. H. Maude's store). */
  | 'twin gables'
  /** One gable open to the street. */
  | 'open gable'
  /** A steep skirt with dormers under a low top. */
  | 'mansard'
  /** One slope over any outline, falling from the street front to the back: the wedge-shaped offices by the railway. */
  | 'lean';

export interface RoofSpec {
  kind: RoofKind;
  /** Glazed ridge along the middle of the roof: the grain stores were lit from above. */
  lantern?: boolean;
  /** The parapet goes round all four sides; left out, it stands on the street front and the sides end in eaves. */
  parapetRound?: boolean;
  /** Ventilators standing on the ridge of a mansard roof. */
  vents?: number;
  /** Slope of this roof in degrees, where it was measured. */
  pitch?: number;
  /** Left out, the iron is bare weathered zinc: inferred from the photograph of about 1937 (REF-029), where most roofs are pale. */
  paint?: 'red oxide';
  /** 'seen' on a photograph, 'written' in a record (HISTORY.md H-126), or 'guess' by the pattern of its neighbours. */
  basis: 'seen' | 'written' | 'guess';
}

/** Slopes in degrees: read by eye off the photograph from the clock tower (H-126), but for the open gable, measured on Maude's store (tools/measure/darling-3.json). */
export const PITCH_DEG: Record<RoofKind, number> = { hip: 20, store: 22, 'double store': 25, 'twin gables': 27, 'open gable': 32.3, mansard: 14, lean: 5 };

/** All in metres. `gutter` is the walk between a parapet and the roof; `lip` what a gutter hangs down at the eaves. */
export const ROOF = {
  parapetThick: 0.34,
  gutter: 0.34,
  eave: 0.26,
  lip: 0.14,
  /** Top of the cornice, on which a roof inside a parapet stands. */
  corniceTop: 0.62,
  /** Lowest edge of a single slope over the wall's top. */
  leanFoot: 0.1,
  lantern: { width: 1.7, rise: 0.75, share: 0.5, cap: 0.35 },
  /** Measured on the grain elevator, whose roof is the only one of its kind (H-126, tools/measure/elevator.json). `eave`: how far its foot lies inside the wall. */
  mansard: { rise: 4.4, inset: 1.7, eave: 0.12, dormerW: 1.3, dormerH: 2.2, everyM: 6.6, vent: { w: 0.55, h: 1 } },
  /** A stack ends at least this far above the roof beside it. */
  stackClear: 1.5,
} as const;

/** One ridge: its plan, and at which ends the roof slopes down instead of ending in a gable. */
interface Span {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  hipFront: boolean;
  hipBack: boolean;
}

/** No parapet before it: the gable wall is the front. */
export const openFront = (kind: RoofKind) => kind === 'twin gables' || kind === 'open gable';
const slope = (roof: RoofSpec) => Math.tan(((roof.pitch ?? PITCH_DEG[roof.kind]) * Math.PI) / 180);

/** The rectangle the roof covers and the height of its lower edge. */
function plan(roof: RoofSpec, w: number, d: number) {
  if (roof.parapetRound) {
    const inset = ROOF.parapetThick + ROOF.gutter;
    return { x0: -w / 2 + inset, x1: w / 2 - inset, z0: -d / 2 + inset, z1: d / 2 - inset, y: ROOF.corniceTop };
  }
  const front = openFront(roof.kind) ? 0 : ROOF.parapetThick + ROOF.gutter;
  return { x0: -w / 2 - ROOF.eave, x1: w / 2 + ROOF.eave, z0: -d / 2 - ROOF.eave, z1: d / 2 - front, y: 0.04 };
}

const depthOf = (at: readonly Spot[]) => Math.min(...at.map((q) => q[1]));
/** One slope behind the parapet, its foot along the deepest point of the outline; what the slope leaves open at the sides is wall. */
function lean(roof: RoofSpec, corners: readonly Spot[]): RoofShape {
  const out: RoofShape = { iron: [], wall: [], pale: [], glass: [] };
  const z0 = depthOf(corners);
  const over = ([x, z]: Spot): P3 => [x, ROOF.leanFoot + (z - z0) * slope(roof), z];
  const edge = insetPlan(corners, corners.map((_, i) => (i ? 0 : ROOF.parapetThick)));
  for (let k = 1; k < edge.length - 1; k++) out.iron.push(over(edge[0]), over(edge[k]), over(edge[k + 1]));
  for (let i = 1; i < edge.length; i++) {
    const [a, b] = [edge[i], edge[(i + 1) % edge.length]];
    out.wall.push([a[0], 0, a[1]], [b[0], 0, b[1]], over(b), [a[0], 0, a[1]], over(b), over(a));
  }
  return out;
}

function spans(roof: RoofSpec, w: number, d: number): { list: Span[]; y: number } {
  const p = plan(roof, w, d);
  if (roof.kind === 'mansard') {
    const i = ROOF.mansard.eave + ROOF.mansard.inset;
    return { list: [{ x0: -w / 2 + i, x1: w / 2 - i, z0: -d / 2 + i, z1: d / 2 - i, hipFront: true, hipBack: true }], y: ROOF.mansard.rise };
  }
  const two = roof.kind === 'double store' || roof.kind === 'twin gables';
  const hipFront = !openFront(roof.kind);
  const hipBack = roof.kind === 'hip' || roof.parapetRound === true;
  const mid = (p.x0 + p.x1) / 2;
  const halves = two ? [[p.x0, mid], [mid, p.x1]] : [[p.x0, p.x1]];
  return { list: halves.map(([x0, x1]) => ({ x0, x1, z0: p.z0, z1: p.z1, hipFront, hipBack })), y: p.y };
}

/** Height of the roof over a point of the plan, from the top of the front wall. Outside the roof: its lower edge. */
export function roofHeightAt(roof: RoofSpec, w: number, d: number, x: number, z: number): number {
  if (roof.kind === 'lean') return ROOF.leanFoot + (z + d / 2) * slope(roof);
  const { list, y } = spans(roof, w, d);
  let run = 0;
  for (const s of list) {
    if (x < s.x0 || x > s.x1) continue;
    let r = Math.min(x - s.x0, s.x1 - x);
    if (s.hipFront) r = Math.min(r, s.z1 - z);
    if (s.hipBack) r = Math.min(r, z - s.z0);
    run = Math.max(run, r);
  }
  return y + run * slope(roof);
}

/** Highest point of the roof without its lantern. */
export const ridgeHeight = (roof: RoofSpec, w: number, d: number): number => {
  if (roof.kind === 'lean') return roofHeightAt(roof, w, d, 0, d / 2);
  const { list, y } = spans(roof, w, d);
  const s = list[0];
  const half = s.hipFront && s.hipBack ? Math.min(s.x1 - s.x0, s.z1 - s.z0) / 2 : (s.x1 - s.x0) / 2;
  return y + half * slope(roof);
};

/** Triangles by what they are made of, three points each, wound to face outward. */
export interface RoofShape {
  iron: P3[];
  wall: P3[];
  /** Painted timber and whitened glass: the sides of a lantern. */
  pale: P3[];
  /** Window glass of the dormers. */
  glass: P3[];
}

/** A wall under a mansard or a single slope: where it begins, and whether plain dormers stand over it. */
export interface Eave {
  from: Spot;
  dormers: boolean;
}

/** A steep skirt round the whole outline with dormers in it, and a low hipped top on one ridge along the longer side. */
function mansard(roof: RoofSpec, eaves: readonly Eave[]): RoofShape {
  const out: RoofShape = { iron: [], wall: [], pale: [], glass: [] };
  const M = ROOF.mansard;
  const face = (to: P3[], ...p: P3[]) => {
    for (let k = 1; k < p.length - 1; k++) to.push(p[0], p[k], p[k + 1]);
  };
  const corners = eaves.map((e) => e.from);
  const [low, high] = [insetPlan(corners, M.eave), insetPlan(corners, M.eave + M.inset)];
  // The ridge ends half the building's width from either end, and runs over the middle of the end that is squarest: the far one.
  const [xs, zs] = [high.map((q) => q[0]), high.map((q) => q[1])];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const half = Math.min(x1 - x0, z1 - z0) / 2;
  const far = high.filter((q) => q[1] < z0 + 0.01).map((q) => q[0]);
  const ridge: [Spot, Spot] = z1 - z0 >= x1 - x0 ? [[(Math.min(...far) + Math.max(...far)) / 2, z0 + half], [(Math.min(...far) + Math.max(...far)) / 2, z1 - half]] : [[x0 + half, (z0 + z1) / 2], [x1 - half, (z0 + z1) / 2]];
  const top = M.rise + half * slope(roof);
  const over = ([x, z]: Spot): P3 => [Math.min(Math.max(x, ridge[0][0]), ridge[1][0]), top, Math.min(Math.max(z, ridge[0][1]), ridge[1][1])];
  eaves.forEach(({ dormers }, i) => {
    const j = (i + 1) % eaves.length;
    const [a, b, c, e] = [low[i], low[j], high[j], high[i]];
    face(out.iron, [a[0], 0, a[1]], [b[0], 0, b[1]], [c[0], M.rise, c[1]], [e[0], M.rise, e[1]]);
    const [r, s] = [over(c), over(e)];
    face(out.iron, [e[0], M.rise, e[1]], [c[0], M.rise, c[1]], r, ...(Math.hypot(r[0] - s[0], r[2] - s[2]) > 0.01 ? [s] : []));
    if (!dormers) return;
    // Dormers: a window that stands upright in the slope, with cheeks and a flat iron top.
    const wall = planWall('', a, b);
    const n = Math.round((wall.length - 2 * M.inset) / M.everyM);
    const [ux, uz] = [(b[0] - a[0]) / wall.length, (b[1] - a[1]) / wall.length];
    for (let k = 0; k < n; k++) {
      const mid = wall.length / 2 + (k - (n - 1) / 2) * M.everyM;
      const [y0, y1] = [0.5, 0.5 + M.dormerH];
      /** Along the wall, inward from it, up. */
      const at = (u: number, inward: number, h: number): P3 => [a[0] + ux * (mid + u) - wall.n[0] * inward, h, a[1] + uz * (mid + u) - wall.n[1] * inward];
      const into = (h: number) => (h / M.rise) * M.inset;
      const h = M.dormerW / 2;
      const f = into(y0);
      face(out.glass, at(-h, f, y0), at(h, f, y0), at(h, f, y1), at(-h, f, y1));
      face(out.wall, at(h, f, y0), at(h, into(y1), y1), at(h, f, y1));
      face(out.wall, at(-h, f, y1), at(-h, into(y1), y1), at(-h, f, y0));
      face(out.iron, at(-h, f, y1), at(h, f, y1), at(h, into(y1), y1), at(-h, into(y1), y1));
    }
  });
  const V = M.vent;
  for (let k = 0; k < (roof.vents ?? 0); k++) {
    const t = (k + 0.5) / roof.vents!;
    const [x, z] = [ridge[0][0] + (ridge[1][0] - ridge[0][0]) * t, ridge[0][1] + (ridge[1][1] - ridge[0][1]) * t];
    const h = V.w / 2;
    const post = insetPlan([[x - h, z + h], [x + h, z + h], [x + h, z - h], [x - h, z - h]], 0);
    post.forEach((q, i) => {
      const r = post[(i + 1) % 4];
      face(out.pale, [q[0], top - 0.2, q[1]], [r[0], top - 0.2, r[1]], [r[0], top + V.h * 0.7, r[1]], [q[0], top + V.h * 0.7, q[1]]);
      face(out.iron, [q[0], top + V.h * 0.7, q[1]], [r[0], top + V.h * 0.7, r[1]], [x, top + V.h, z]);
    });
  }
  return out;
}

/** Everything above the wall top but the parapet and the chimneys. `eaves`: the walls of a building that is no rectangle. */
export function roofShape(roof: RoofSpec, w: number, d: number, eaves?: readonly Eave[]): RoofShape {
  if (roof.kind === 'mansard') return mansard(roof, eaves ?? ([[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]] as const).map((from) => ({ from, dormers: true })));
  if (roof.kind === 'lean') return lean(roof, eaves?.map((e) => e.from) ?? [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]);
  const out: RoofShape = { iron: [], wall: [], pale: [], glass: [] };
  const face = (to: P3[], ...p: P3[]) => {
    for (let k = 1; k < p.length - 1; k++) to.push(p[0], p[k], p[k + 1]);
  };
  const { list, y } = spans(roof, w, d);
  const t = slope(roof);
  for (const s of list) {
    const half = (s.x1 - s.x0) / 2;
    const deep = s.z1 - s.z0;
    if (s.hipFront && s.hipBack && deep < 2 * half) {
      // Wider than deep: the ridge runs along the street.
      const top = y + (deep / 2) * t;
      const zm = (s.z0 + s.z1) / 2;
      const [a, b] = [s.x0 + deep / 2, s.x1 - deep / 2];
      face(out.iron, [s.x0, y, s.z1], [s.x1, y, s.z1], [b, top, zm], [a, top, zm]);
      face(out.iron, [s.x1, y, s.z0], [s.x0, y, s.z0], [a, top, zm], [b, top, zm]);
      face(out.iron, [s.x0, y, s.z0], [s.x0, y, s.z1], [a, top, zm]);
      face(out.iron, [s.x1, y, s.z1], [s.x1, y, s.z0], [b, top, zm]);
      continue;
    }
    const top = y + half * t;
    const xm = (s.x0 + s.x1) / 2;
    const zf = s.hipFront ? s.z1 - half : s.z1;
    const zb = s.hipBack ? s.z0 + half : s.z0;
    face(out.iron, [s.x0, y, s.z0], [s.x0, y, s.z1], [xm, top, zf], [xm, top, zb]);
    face(out.iron, [s.x1, y, s.z1], [s.x1, y, s.z0], [xm, top, zb], [xm, top, zf]);
    if (s.hipFront) face(out.iron, [s.x0, y, s.z1], [s.x1, y, s.z1], [xm, top, zf]);
    if (s.hipBack) face(out.iron, [s.x1, y, s.z0], [s.x0, y, s.z0], [xm, top, zb]);
    // Gable walls stand on the wall below, a little inside the edge of the iron.
    if (!s.hipFront) face(out.wall, [s.x0, y, s.z1 - 0.02], [s.x1, y, s.z1 - 0.02], [xm, top - 0.02, s.z1 - 0.02]);
    if (!s.hipBack) {
      const z = -d / 2;
      face(out.wall, [s.x1, y, z], [s.x0, y, z], [xm, top - 0.02, z]);
    }
    if (roof.lantern) lantern(xm, top, zb, zf);
  }

  function lantern(xm: number, top: number, zb: number, zf: number) {
    const L = ROOF.lantern;
    const [z0, z1] = [zb + ((zf - zb) * (1 - L.share)) / 2, zf - ((zf - zb) * (1 - L.share)) / 2];
    const h = L.width / 2;
    const [foot, head, cap] = [top - h * t, top + L.rise, top + L.rise + L.cap];
    face(out.pale, [xm - h, foot, z0], [xm - h, foot, z1], [xm - h, head, z1], [xm - h, head, z0]);
    face(out.pale, [xm + h, foot, z1], [xm + h, foot, z0], [xm + h, head, z0], [xm + h, head, z1]);
    for (const [z, m] of [[z1, 1], [z0, -1]]) face(out.pale, [xm - h * m, foot, z], [xm + h * m, foot, z], [xm + h * m, head, z], [xm, cap, z], [xm - h * m, head, z]);
    const e = h + 0.12;
    face(out.iron, [xm - e, head, z0 - 0.12], [xm - e, head, z1 + 0.12], [xm, cap, z1 + 0.12], [xm, cap, z0 - 0.12]);
    face(out.iron, [xm + e, head, z1 + 0.12], [xm + e, head, z0 - 0.12], [xm, cap, z0 - 0.12], [xm, cap, z1 + 0.12]);
  }

  const p = plan(roof, w, d);
  if (!roof.parapetRound) {
    // The gutter along the eaves and its underside, back to the wall.
    const [b, lip] = [p.y, p.y - ROOF.lip];
    for (const m of [-1, 1]) {
      const [x, wall] = [m * p.x1, m * (w / 2)];
      const [n, f] = m > 0 ? [p.z1, p.z0] : [p.z0, p.z1];
      face(out.iron, [x, lip, n], [x, lip, f], [x, b, f], [x, b, n]);
      face(out.iron, [x, lip, f], [x, lip, n], [wall, lip, n], [wall, lip, f]);
    }
    if (list[0].hipBack) {
      face(out.iron, [p.x1, lip, p.z0], [p.x0, lip, p.z0], [p.x0, b, p.z0], [p.x1, b, p.z0]);
      face(out.iron, [p.x0, lip, p.z0], [p.x1, lip, p.z0], [p.x1, lip, -d / 2], [p.x0, lip, -d / 2]);
    }
  }
  return out;
}

/** The gabled roof behind a pediment: two slopes with their ridge at right angles to the street, and the gable at its back. Heights from the ground, z before the middle. */
export function naveShape({ x0, x1, eaves, ridge }: { x0: number; x1: number; eaves: number; ridge: number }, z0: number, z1: number): Pick<RoofShape, 'iron' | 'wall'> {
  const m = (x0 + x1) / 2;
  const quad = (a: P3, b: P3, c: P3, d: P3): P3[] => [a, b, c, a, c, d];
  return {
    iron: [...quad([x1, eaves, z1], [x1, eaves, z0], [m, ridge, z0], [m, ridge, z1]), ...quad([x0, eaves, z0], [x0, eaves, z1], [m, ridge, z1], [m, ridge, z0])],
    wall: [[x1, eaves, z0], [x0, eaves, z0], [m, ridge, z0]],
  };
}

/** Ribs of the iron run down the slope: across them u, down the slope v. Metres; the caller scales them to its picture. */
export function ironUv(a: P3, b: P3, c: P3): [number, number][] {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const flat = Math.hypot(n[0], n[2]);
  const level = flat < 1e-6 ? [1, 0] : [n[2] / flat, -n[0] / flat];
  const steep = Math.max(0.05, flat / Math.hypot(n[0], n[1], n[2]));
  return [a, b, c].map((p) => [p[0] * level[0] + p[2] * level[1], flat < 1e-6 ? p[2] : p[1] / steep]);
}
