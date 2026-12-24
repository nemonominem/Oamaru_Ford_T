/**
 * Turns a row of CART_KINDS into triangles: positions, normals, colours and texture places as plain number lists. One
 * list for the painted body with its load, one for bright metal, one for a wheel. No DOM, no three.js.
 *
 * How fine it is depends on two numbers, the same two the drawing budget uses for far things (DRAW_RULES.tiers): the most
 * a round outline may be off, and the size below which a piece is left out. So the near cart and its far versions come
 * from the same row.
 */
import { CART_JOINT, CART_PAINTS, CART_SIGNS, type CartKind, type CartPaint, type CartPiece, type CartSign, type CartWheel, type V3 } from './cartKinds';

export interface Fineness {
  outlineErrorM: number;
  hiddenRadiusM: number;
}
/** Close by: nothing left out, round things as smooth as the player's car's own wheels. */
export const NEAR_FINENESS: Fineness = { outlineErrorM: 0.006, hiddenRadiusM: 0 };

export interface TriangleList {
  position: number[];
  normal: number[];
  color: number[];
  uv: number[];
}
export interface CartShape {
  painted: TriangleList;
  metal: TriangleList;
}

/**
 * The lettering's texture: a white patch that every plain surface points at, then one line per sign. Letters are drawn
 * on the sign's own ground colour, which runs `gutter` pixels past the part a cart shows, so that no neighbour bleeds in
 * at its edge from afar. `v` counts down from the top, as a canvas does.
 */
export const SIGN_SHEET = (() => {
  const width = 1024;
  const line = 84;
  const gutter = 8;
  const patch = 64;
  const ids = Object.keys(CART_SIGNS) as CartSign[];
  const height = 512;
  const places = Object.fromEntries(
    ids.map((id, i) => {
      const [w, h] = CART_SIGNS[id].size;
      return [id, { x: gutter, y: gutter + i * (line + gutter * 2), w: Math.min(width - patch * 2, Math.round((line * w) / h)), h: line }];
    })
  ) as Record<CartSign, { x: number; y: number; w: number; h: number }>;
  return { width, height, gutter, places, plain: { x: width - patch, y: 0, w: patch, h: patch } } as const;
})();
const PLAIN_UV = [
  (SIGN_SHEET.plain.x + SIGN_SHEET.plain.w / 2) / SIGN_SHEET.width,
  1 - (SIGN_SHEET.plain.y + SIGN_SHEET.plain.h / 2) / SIGN_SHEET.height,
] as const;

type Vec = [number, number, number];
const sub = (a: V3, b: V3): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: number): Vec => [linear(((hex >> 16) & 255) / 255), linear(((hex >> 8) & 255) / 255), linear((hex & 255) / 255)];
const ROAD_DUST = rgb(0x8d7c5e);

/** Sides a circle of this radius needs so that no flat is further than `error` from it. Even, and never under six. */
const sidesFor = (radius: number, error: number): number =>
  Math.max(6, Math.min(32, 2 * Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - error / radius)) / 2)));

class Triangles implements TriangleList {
  position: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  uv: number[] = [];
  /** Road dirt by height, and a small shade of its own for every piece, so no two boards match. */
  dirt: (p: V3) => number = () => 0;
  private shade = 1;
  private pieces = 0;

  nextPiece() {
    this.pieces++;
    const h = Math.sin(this.pieces * 12.9898) * 43758.5453;
    this.shade = 0.92 + 0.14 * (h - Math.floor(h));
  }

  corner(p: V3, n: V3, paint: V3, uv: readonly [number, number] = PLAIN_UV) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
    const d = this.dirt(p);
    for (let i = 0; i < 3; i++) this.color.push(Math.min(1, paint[i] * this.shade) * (1 - d) + ROAD_DUST[i] * d);
    this.uv.push(uv[0], uv[1]);
  }

  /** A flat four-cornered face, corners anticlockwise seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, paint: V3) {
    const n = unit(cross(sub(c, a), sub(d, b)));
    for (const p of [a, b, c, a, c, d]) this.corner(p, n, paint);
  }
}

const turned = (p: V3, about: V3, rx: number, ry: number): Vec => {
  let [x, y, z] = p;
  if (rx) [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  if (ry) [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  return [x + about[0], y + about[1], z + about[2]];
};

function box(t: Triangles, at: V3, size: V3, paint: V3, rx = 0, ry = 0) {
  const [a, b, c] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const p = (x: number, y: number, z: number) => turned([x * a, y * b, z * c], at, rx, ry);
  t.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), paint);
  t.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), paint);
  t.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), paint);
  t.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), paint);
  t.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), paint);
  t.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), paint);
}

/** A board cut to an outline: `place(u, y, d)` puts a point of the outline on face d (0 or 1), 0 to 1 turning outwards. */
function board(t: Triangles, top: readonly (readonly [number, number])[], foot: number | readonly (readonly [number, number])[], place: (u: number, y: number, d: 0 | 1) => Vec, paint: V3) {
  const low = (i: number) => (typeof foot === 'number' ? foot : foot[i][1]);
  for (let i = 1; i < top.length; i++) {
    const [[u0, y0], [u1, y1]] = [top[i - 1], top[i]];
    const [f0, f1] = [low(i - 1), low(i)];
    t.quad(place(u0, f0, 1), place(u0, y0, 1), place(u1, y1, 1), place(u1, f1, 1), paint);
    t.quad(place(u1, f1, 0), place(u1, y1, 0), place(u0, y0, 0), place(u0, f0, 0), paint);
    t.quad(place(u0, y0, 1), place(u0, y0, 0), place(u1, y1, 0), place(u1, y1, 1), paint);
    t.quad(place(u1, f1, 1), place(u1, f1, 0), place(u0, f0, 0), place(u0, f0, 1), paint);
  }
  const last = top.length - 1;
  t.quad(place(top[0][0], low(0), 0), place(top[0][0], top[0][1], 0), place(top[0][0], top[0][1], 1), place(top[0][0], low(0), 1), paint);
  t.quad(place(top[last][0], low(last), 1), place(top[last][0], top[last][1], 1), place(top[last][0], top[last][1], 0), place(top[last][0], low(last), 0), paint);
}

/** A tapering bar; `flat` corners for squared timber, else shaded round. `ends` false where both are buried in something. */
function bar(t: Triangles, from: V3, to: V3, r0: number, r1: number, sides: number, flat: boolean, paint: V3, ends = true) {
  const along = unit(sub(to, from));
  const side = unit(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));
  const up = cross(along, side);
  const dir = (i: number): Vec => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [0, 1, 2].map((k) => side[k] * Math.cos(a) + up[k] * Math.sin(a)) as Vec;
  };
  const at = (c: V3, d: V3, r: number): Vec => [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];
  const back: Vec = [-along[0], -along[1], -along[2]];
  for (let i = 0; i < sides; i++) {
    const [d, e] = [dir(i), dir(i + 1)];
    const [a, b, c, f] = [at(from, d, r0), at(from, e, r0), at(to, e, r1), at(to, d, r1)];
    if (flat) t.quad(a, b, c, f, paint);
    else for (const [p, n] of [[a, d], [b, e], [c, e], [a, d], [c, e], [f, d]] as const) t.corner(p, n, paint);
    if (ends && i > 0 && i < sides - 1) {
      for (const p of [at(from, dir(0), r0), b, a]) t.corner(p, back, paint);
      for (const p of [at(to, dir(0), r1), f, c]) t.corner(p, along, paint);
    }
  }
}

/** A turned shape: `place(r cos, h, r sin)` stands it up or lays it along an axle. */
function lathe(t: Triangles, profile: readonly (readonly [number, number, V3])[], sides: number, place: (x: number, h: number, z: number) => Vec, turn: (x: number, h: number, z: number) => Vec) {
  for (let j = 1; j < profile.length; j++) {
    const [r0, h0] = profile[j - 1];
    const [r1, h1, paint] = profile[j];
    const l = Math.hypot(r1 - r0, h1 - h0) || 1;
    const [nr, nh] = [(h1 - h0) / l, -(r1 - r0) / l];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const p = (r: number, h: number, w: number) => place(Math.cos(w) * r, h, Math.sin(w) * r);
      const n = (w: number) => turn(Math.cos(w) * nr, nh, Math.sin(w) * nr);
      if (r0 > 0) [[p(r0, h0, a), n(a)], [p(r1, h1, b), n(b)], [p(r0, h0, b), n(b)]].forEach(([q, m]) => t.corner(q, m, paint));
      if (r1 > 0) [[p(r0, h0, a), n(a)], [p(r1, h1, a), n(a)], [p(r1, h1, b), n(b)]].forEach(([q, m]) => t.corner(q, m, paint));
    }
  }
}

/** A full sack: a squared-off pillow, pinched at its two ends where it is sewn. */
function sack(t: Triangles, at: V3, size: V3, turnY: number, sides: number, rows: number, paint: V3) {
  const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  const p = (j: number, i: number): Vec => {
    // Rows crowd towards the ends, where the shape turns.
    const v = Math.sin(((j / rows) * 2 - 1) * (Math.PI / 2));
    const a = (i / sides) * Math.PI * 2;
    const full = Math.max(0, 1 - Math.abs(v) ** 7) ** 0.45;
    return turned([(size[0] / 2) * sq(Math.cos(a), 0.7) * (0.6 + 0.4 * full), (size[1] / 2) * sq(Math.sin(a), 0.75) * full, (size[2] / 2) * v], at, 0, turnY);
  };
  const n = (q: V3): Vec => {
    const d = turned(sub(q, at), [0, 0, 0], 0, -turnY);
    return turned(unit([d[0] / size[0] ** 2, d[1] / size[1] ** 2, (0.6 * d[2]) / size[2] ** 2]), [0, 0, 0], 0, turnY);
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < sides; i++) {
      const [a, b, e, f] = [p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)];
      for (const [q0, q1, q2] of [[a, b, e], [a, e, f]] as const) {
        // At the pinched ends a triangle can fold over; it still has to face outwards.
        const face = cross(sub(q1, q0), sub(q2, q0));
        const out = [n(q0), n(q1), n(q2)].reduce((d, m) => d + face[0] * m[0] + face[1] * m[1] + face[2] * m[2], 0) >= 0;
        for (const q of out ? [q0, q1, q2] : [q0, q2, q1]) t.corner(q, n(q), paint);
      }
    }
  }
}

function lettering(t: Triangles, sign: CartSign, right: V3, at: V3) {
  const [w, h] = CART_SIGNS[sign].size;
  const s = SIGN_SHEET.places[sign];
  const n = cross(right, [0, 1, 0]);
  const c = (x: number, y: number): Vec => [at[0] + right[0] * x * (w / 2), at[1] + y * (h / 2), at[2] + right[2] * x * (w / 2)];
  const uv = (x: number, y: number) => [(s.x + ((x + 1) / 2) * s.w) / SIGN_SHEET.width, 1 - (s.y + ((1 - y) / 2) * s.h) / SIGN_SHEET.height] as const;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) t.corner(c(x, y), n, [1, 1, 1], uv(x, y));
}

/**
 * Whether a piece is too small to see: it fits in the hidden radius, or it is long but so thin that leaving it out moves
 * the outline by less than the allowed error (rails and mouldings far off).
 */
function unseen(p: CartPiece, fine: Fineness): boolean {
  if (!fine.hiddenRadiusM) return false;
  const small = (halfLong: number, thick: number) => halfLong <= fine.hiddenRadiusM || thick <= fine.outlineErrorM;
  if (p.k === 'box' || p.k === 'sack') return small(Math.hypot(...p.size) / 2, [...p.size].sort((a, b) => a - b)[1]);
  if (p.k === 'bar') return small(Math.hypot(...sub(p.to, p.from)) / 2 + p.r, p.r * 2);
  if (p.k === 'turned') return small(Math.max(...p.profile.map(([r, h]) => Math.max(r, h / 2))), Infinity);
  return false;
}

function addPiece(shape: { painted: Triangles; metal: Triangles }, p: CartPiece, fine: Fineness) {
  const paints = (name: CartPaint) => rgb(CART_PAINTS[name]);
  const t = p.k === 'turned' && p.metal ? shape.metal : shape.painted;
  const err = fine.outlineErrorM;
  t.nextPiece();
  for (const m of 'both' in p && p.both ? [1, -1] : [1]) {
    if (p.k === 'box') box(t, [p.at[0] * m, p.at[1], p.at[2]], p.size, paints(p.paint), p.turnX, (p.turnY ?? 0) * m);
    else if (p.k === 'bar') {
      const flip = (v: V3): Vec => [v[0] * m, v[1], v[2]];
      bar(t, flip(p.from), flip(p.to), p.sides ? p.r * Math.SQRT2 : p.r, p.rEnd ?? (p.sides ? p.r * Math.SQRT2 : p.r), p.sides ?? (p.r < err * 4 ? 3 : 6), p.sides === 4, paints(p.paint));
    } else if (p.k === 'turned') {
      const widest = Math.max(...p.profile.map(([r]) => r));
      // Churns and casks come by the half dozen: a centimetre is close enough for them.
      lathe(t, p.profile.map(([r, h, c]) => [r, h, paints(c)] as const), sidesFor(widest, Math.max(err, 0.01)),
        (x, h, z) => [p.at[0] * m + x, p.at[1] + h, p.at[2] + z], (x, h, z) => [x, h, z]);
    }
  }
  if (p.k === 'sack') sack(t, p.at, p.size, p.turnY ?? 0, err > 0.01 ? 6 : 8, err > 0.01 ? 4 : 5, paints(p.paint));
  if (p.k === 'side') {
    const lean = p.lean ?? 0;
    const base = typeof p.foot === 'number' ? p.foot : p.foot[0][1];
    for (const s of [1, -1]) {
      board(t, s > 0 ? [...p.top].reverse() : p.top, typeof p.foot === 'number' ? p.foot : s > 0 ? [...p.foot].reverse() : p.foot,
        (z, y, d) => [s * (p.x + (y - base) * lean + (d - 0.5) * p.thick), y, z], paints(p.paint));
    }
  }
  if (p.k === 'cross') board(t, p.top, p.foot, (x, y, d) => [x, y, p.z + (d - 0.5) * p.thick], paints(p.paint));
  if (p.k === 'sign') {
    if (p.face === 'sides') {
      lettering(t, p.sign, [0, 0, -1], p.at);
      lettering(t, p.sign, [0, 0, 1], [-p.at[0], p.at[1], p.at[2]]);
    } else lettering(t, p.sign, [p.face === 'front' ? 1 : -1, 0, 0], p.at);
  }
}

/** The cart without its wheels: axle, shafts, body and load. */
export function cartShape(kind: CartKind, fine: Fineness = NEAR_FINENESS): CartShape {
  const shape = { painted: new Triangles(), metal: new Triangles() };
  shape.painted.dirt = shape.metal.dirt = (p) => 0.42 * Math.max(0, 1 - p[1] / 1.15) ** 1.5;
  const { wheel, axle, shaft } = kind;
  const { shaftX, shaftY, shaftTipZ } = CART_JOINT;
  const add = (piece: CartPiece) => {
    if (!unseen(piece, fine)) addPiece(shape, piece, fine);
  };
  // Axle: straight through, or cranked down under a low floor.
  const hub = wheel.x - 0.1;
  const low = wheel.radius - axle.drop;
  add({ k: 'bar', from: [-hub, low, axle.z], to: [hub, low, axle.z], r: 0.027, paint: 'iron', sides: 4 });
  if (axle.drop) add({ k: 'bar', from: [hub - 0.02, low, axle.z], to: [hub - 0.02, wheel.radius, axle.z], r: 0.027, paint: 'iron', both: true, sides: 4 });
  // Shafts: from the body to the joint's line, then straight to iron-shod tips beside the horse.
  const line = Math.min(0.72, shaft.from[2] + 0.45);
  add({ k: 'bar', from: shaft.from, to: [shaftX, shaftY, line], r: 0.034, rEnd: 0.045, paint: shaft.paint, both: true, sides: 4 });
  add({ k: 'bar', from: [shaftX, shaftY, line], to: [shaftX, shaftY, shaftTipZ - 0.12], r: 0.032, rEnd: 0.036, paint: shaft.paint, both: true, sides: 4 });
  add({ k: 'bar', from: [shaftX, shaftY, shaftTipZ - 0.13], to: [shaftX, shaftY, shaftTipZ], r: 0.028, rEnd: 0.026, paint: 'iron', both: true, sides: 4 });
  for (const piece of kind.pieces) add(piece);
  return shape;
}

/** One wheel at the origin, turning about X; `side` 1 for the cart's +X side, -1 for the other (the dish faces out). */
export function wheelShape(w: CartWheel, side: 1 | -1, fine: Fineness = NEAR_FINENESS): TriangleList {
  const t = new Triangles();
  t.dirt = (p) => 0.12 + 0.3 * (Math.hypot(p[1], p[2]) / w.radius) ** 3;
  t.nextPiece();
  const paint = rgb(CART_PAINTS[w.paint]);
  const iron = rgb(CART_PAINTS.iron);
  const n = sidesFor(w.radius, fine.outlineErrorM);
  const tyre = 0.016;
  const inner = w.radius - tyre - Math.max(0.062, w.width * 0.95);
  const half = w.width / 2;
  // Rings of the rim, each [from, to, normal]: tread, tyre edges, felloe faces, inside of the felloe.
  const near = fine.hiddenRadiusM === 0;
  const ring = (r0: number, x0: number, r1: number, x1: number, normal: (c: number, s: number) => Vec, c: V3) => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const p = (r: number, x: number, q: number): Vec => [x, Math.cos(q) * r, Math.sin(q) * r];
      const m = (q: number) => normal(Math.cos(q), Math.sin(q));
      for (const [pt, nn] of [[p(r0, x0, a), m(a)], [p(r0, x0, b), m(b)], [p(r1, x1, b), m(b)], [p(r0, x0, a), m(a)], [p(r1, x1, b), m(b)], [p(r1, x1, a), m(a)]] as const) t.corner(pt, nn, c);
    }
  };
  ring(w.radius, -half, w.radius, half, (c, s) => [0, c, s], iron);
  for (const e of [1, -1]) {
    const face = (r0: number, r1: number, c: V3) => (e > 0 ? ring(r1, half, r0, half, () => [1, 0, 0], c) : ring(r0, -half, r1, -half, () => [-1, 0, 0], c));
    if (near) face(w.radius - tyre, w.radius, iron);
    face(inner, near ? w.radius - tyre : w.radius, paint);
  }
  ring(inner, half, inner, -half, (c, s) => [0, -c, -s], paint);
  // The nave sits inboard of the rim by the dish; its cap points outwards.
  const nave = -side * w.dish;
  const hubR = 0.075 + w.width * 0.35;
  const along = (h: number) => nave + side * h;
  const profile = ([[0, -0.1, 'iron'], [hubR * 0.8, -0.1, 'iron'], [hubR, -0.05, 'iron'], [hubR, 0.05, w.paint], [hubR * 0.86, 0.06, 'iron'], [hubR * 0.62, 0.115, 'iron'], [0, 0.12, 'iron']] as const)
    .map(([r, h, c]) => [r, h, rgb(CART_PAINTS[c])] as const);
  lathe(t, profile, near ? 10 : 6, (x, h, z) => [along(h), z * side, x], (x, h, z) => [side * h, z * side, x]);
  for (let i = 0; i < w.spokes; i++) {
    const a = ((i + 0.5) / w.spokes) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 0.017 + w.width * 0.06;
    bar(t, [nave, c * hubR * 0.9, s * hubR * 0.9], [0, c * (inner + 0.004), s * (inner + 0.004)], r * 1.35, r * 1.1, near ? 4 : 3, true, paint, false);
  }
  return t;
}
