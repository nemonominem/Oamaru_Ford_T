// The pictures the rooms behind the doors and windows are made of (U-041): floors, walls, shelves, goods, furniture. Painted from
// numbers in metres, so there is no image file and no canvas, and Node can check and show them (tools/visual/roomSheet.mjs).
// Which room uses which picture is in roomKinds.ts. All are layers of one array texture, so all rooms share one material.
import * as THREE from 'three';
import { INTERIOR, srgbToLinear, type InteriorPaint } from './palette';
import { finishInSlices, type Steps } from './slices';

export const PICTURE_PX = 256;

type Paint = InteriorPaint | readonly [InteriorPaint, number];

/** A sheet `w` by `h` metres, x to the right, y up from the floor. `tone` in a paint pair makes it lighter or darker. */
class Sheet {
  readonly px: Float32Array;
  private seed: number;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number, seed: number) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.px = new Float32Array(PICTURE_PX * PICTURE_PX * 4);
  }
  rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }
  between(a: number, b: number): number {
    return a + (b - a) * this.rand();
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length) % list.length];
  }
  /** Lays paint wherever `cover(x, y)` is above 0, over the box given; `tone(x, y)` shades it. */
  shape(x0: number, y0: number, x1: number, y1: number, paint: Paint, cover: (x: number, y: number) => number, tone?: (x: number, y: number) => number): void {
    const [name, base] = typeof paint === 'string' ? ([paint, 1] as const) : paint;
    const hex = INTERIOR[name];
    const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const n = PICTURE_PX;
    const [sx, sy] = [n / this.w, n / this.h];
    for (let j = Math.max(0, Math.floor(y0 * sy)); j < Math.min(n, Math.ceil(y1 * sy)); j++) {
      for (let i = Math.floor(x0 * sx); i < Math.ceil(x1 * sx); i++) {
        const [x, y] = [(i + 0.5) / sx, (j + 0.5) / sy];
        const a = Math.min(1, cover(x, y));
        if (a <= 0) continue;
        const t = base * (tone ? tone(x, y) : 1);
        // Pictures repeat sideways, so what runs over one edge comes in at the other.
        const k = (j * n + (((i % n) + n) % n)) * 4;
        const under = this.px[k + 3] * (1 - a);
        const out = a + under;
        for (let q = 0; q < 3; q++) this.px[k + q] = (c[q] * t * a + this.px[k + q] * under) / out;
        this.px[k + 3] = out;
      }
    }
  }
  rect(x0: number, y0: number, x1: number, y1: number, paint: Paint, tone?: (x: number, y: number) => number): void {
    const [fx, fy] = [PICTURE_PX / this.w, PICTURE_PX / this.h];
    const edge = (v: number, a: number, b: number, f: number) => Math.min(1, Math.max(0, Math.min(v - a, b - v) * f + 0.5));
    this.shape(x0 - 1 / fx, y0 - 1 / fy, x1 + 1 / fx, y1 + 1 / fy, paint, (x, y) => edge(x, x0, x1, fx) * edge(y, y0, y1, fy), tone);
  }
  /** An upright round thing (tin, jar, barrel): dark at its sides. */
  round(x0: number, y0: number, x1: number, y1: number, paint: Paint): void {
    const [mid, half] = [(x0 + x1) / 2, (x1 - x0) / 2];
    this.rect(x0, y0, x1, y1, paint, (x) => 1.12 - 0.55 * Math.abs((x - mid + half * 0.25) / half) ** 2);
  }
  disc(cx: number, cy: number, rx: number, ry: number, paint: Paint, tone?: (x: number, y: number) => number): void {
    const f = (PICTURE_PX / this.w) * Math.min(rx, ry);
    this.shape(cx - rx * 1.1, cy - ry * 1.1, cx + rx * 1.1, cy + ry * 1.1, paint, (x, y) => (1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) * f + 0.5, tone);
  }
  ring(cx: number, cy: number, r: number, wide: number, paint: Paint): void {
    const f = PICTURE_PX / this.w;
    this.shape(cx - r - wide, cy - r - wide, cx + r + wide, cy + r + wide, paint, (x, y) => (wide / 2 - Math.abs(Math.hypot(x - cx, y - cy) - r)) * f + 0.5);
  }
  line(x0: number, y0: number, x1: number, y1: number, wide: number, paint: Paint): void {
    const f = PICTURE_PX / this.w;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const len2 = dx * dx + dy * dy;
    this.shape(Math.min(x0, x1) - wide, Math.min(y0, y1) - wide, Math.max(x0, x1) + wide, Math.max(y0, y1) + wide, paint, (x, y) => {
      const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / len2));
      return (wide / 2 - Math.hypot(x - x0 - t * dx, y - y0 - t * dy)) * f + 0.5;
    });
  }
  /** Uneven tone over all that is painted. */
  grain(amount: number): void {
    for (let k = 0; k < this.px.length; k += 4) {
      const t = 1 + (this.rand() - 0.5) * amount;
      for (let q = 0; q < 3; q++) this.px[k + q] *= t;
    }
  }
}

// ---- parts ------------------------------------------------------------------------------------------------------------------

/** Upright or level boards from edge to edge. */
function boards(s: Sheet, y0: number, y1: number, wide: number, paint: InteriorPaint, level = false): void {
  const n = Math.max(1, Math.round((level ? y1 - y0 : s.w) / wide));
  s.rect(-0.1, y0, s.w + 0.1, y1, [paint, 0.5]);
  for (let i = 0; i < n; i++) {
    const t = s.between(0.86, 1.08);
    if (level) s.rect(0, y0 + ((y1 - y0) * i) / n, s.w, y0 + ((y1 - y0) * (i + 1)) / n - 0.012, [paint, t]);
    else s.rect((s.w * i) / n, y0, (s.w * (i + 1)) / n - 0.012, y1, [paint, t]);
  }
}
const under = (s: Sheet, paint: Paint) => s.rect(-0.1, 0, s.w + 0.1, s.h, paint);

/** A plastered or papered wall over a boarded dado, with skirting and picture rail. */
function papered(s: Sheet, paper: InteriorPaint, figure: InteriorPaint | null, dado: InteriorPaint): void {
  under(s, paper);
  if (figure) for (let y = 1.12; y < 3; y += 0.25) for (let x = 0; x < s.w; x += 0.25) s.disc(x + ((Math.round(y / 0.25) % 2) * 0.125), y, 0.05, 0.075, [figure, 1]);
  boards(s, 0, 1, 0.125, dado);
  s.rect(0, 0, s.w, 0.17, [dado, 0.72]);
  s.rect(0, 0.98, s.w, 1.05, [dado, 1.25]);
  s.rect(0, 2.94, s.w, 3, [dado, 1.1]);
  s.rect(0, 3, s.w, s.h, 'plaster');
}

type Goods = (s: Sheet, x: number, y: number, room: number) => number;
/** One thing on a shelf: draws it at (x, y) in `room` metres of height and answers its width. */
const tin: Goods = (s, x, y, room) => {
  const [w, h] = [s.between(0.08, 0.13), Math.min(room * 0.8, s.between(0.12, 0.22))];
  const paint = s.pick(['tinRed', 'tinGreen', 'tinBlue', 'tinCream', 'brass'] as const);
  s.round(x, y, x + w, y + h, paint);
  s.rect(x, y + h * 0.3, x + w, y + h * 0.68, ['label', 0.95]);
  return w + 0.012;
};
const jar: Goods = (s, x, y, room) => {
  // Wide and squat under a wide lid, filled to below the rim: a sweet or tea jar, never a bottle (H-010).
  const [w, h] = [s.between(0.14, 0.17), Math.min(room * 0.8, s.between(0.17, 0.21))];
  s.round(x, y, x + w, y + h * 0.84, 'jarPale');
  s.round(x + 0.008, y + 0.01, x + w - 0.008, y + h * s.between(0.5, 0.72), s.pick(['jarAmber', 'linen', 'tinRed', 'cardBuff'] as const));
  s.rect(x + w * 0.04, y + h * 0.84, x + w * 0.96, y + h * 0.93, 'glassStopper');
  s.disc(x + w * 0.5, y + h * 0.97, w * 0.14, h * 0.05, 'glassStopper');
  return w + 0.02;
};
const carton: Goods = (s, x, y, room) => {
  const [w, h] = [s.between(0.22, 0.34), Math.min(room * 0.42, s.between(0.1, 0.15))];
  const paint = s.pick(['cardBuff', 'cardGrey', 'cardBuff', 'tinCream'] as const);
  for (let y1 = y; y1 + h < y + room * 0.92; y1 += h + 0.006) {
    s.rect(x, y1, x + w, y1 + h, [paint, s.between(0.85, 1.08)]);
    s.rect(x + w * 0.3, y1 + h * 0.25, x + w * 0.7, y1 + h * 0.75, 'label');
  }
  return w + 0.015;
};
const book: Goods = (s, x, y, room) => {
  const w = s.between(0.025, 0.055);
  const h = Math.min(room * 0.9, s.between(0.19, 0.29));
  const paint = s.pick(['clothMaroon', 'clothGreen', 'clothNavy', 'leather', 'cardBuff', 'leather'] as const);
  s.rect(x, y, x + w, y + h, paint);
  s.rect(x, y + h * 0.7, x + w, y + h * 0.76, 'brass');
  return w + 0.004;
};
const bolt: Goods = (s, x, y, room) => {
  const w = s.between(0.5, 0.7);
  const h = 0.085;
  for (let y1 = y; y1 + h < y + room * 0.9; y1 += h + 0.008) {
    s.rect(x, y1, x + w, y1 + h, s.pick(['clothMaroon', 'clothGreen', 'clothNavy', 'clothGrey', 'linen', 'linen', 'cardBuff'] as const), (_, v) => 1.1 - 0.35 * Math.abs((v - y1) / h - 0.6));
  }
  return w + 0.05;
};
const boxes: Goods = (s, x, y, room) => {
  // Two cases of one size on each other, now and then only one.
  const [w, h] = [0.48, room * 0.42];
  crate(s, x, y, w, h);
  if (s.rand() < 0.8) crate(s, x, y + h + 0.008, w, h);
  return w + 0.025;
};

/** A heap of coals, some of them burning, with small flames: the colours that glow (openingsMaterial.ts reads them by their red). */
function coals(s: Sheet, x: number, y: number, half: number): void {
  for (let i = 0; i < 60; i++) {
    const at = s.between(-1, 1);
    const up = s.rand() * (1 - at * at) * 0.17;
    const hot = s.rand() < 0.75 - Math.abs(at) * 0.6;
    s.disc(x + at * half, y + up, s.between(0.025, 0.05), s.between(0.02, 0.035), hot ? ['ember', s.between(0.55, 1.05)] : 'soot');
  }
  for (let i = 0; i < 5; i++) {
    const [u, w, h] = [x + s.between(-0.45, 0.45) * half, s.between(0.03, 0.05), s.between(0.08, 0.2)];
    s.shape(u - w, y + 0.08, u + w, y + 0.08 + h, i % 2 ? 'flame' : 'ember', (px, py) => (w * (1 - ((py - y - 0.08) / h) ** 2) - Math.abs(px - u - 0.02 * Math.sin((py - y) * 30))) * 60);
  }
}
/** A wooden case with its battens (never cardboard, H-086). */
function crate(s: Sheet, x: number, y: number, w: number, h: number): void {
  const t = s.between(0.9, 1.04);
  s.rect(x, y, x + w, y + h, ['caseWood', t]);
  s.rect(x, y + h * 0.48, x + w, y + h * 0.52, ['caseWood', t * 0.62]);
  for (const e of [0, w - 0.05]) s.rect(x + e, y, x + e + 0.05, y + h, ['caseWood', t * 1.16]);
  s.rect(x, y, x + w, y + 0.012, ['caseWood', 0.45]);
}

/** Shelves from `y0` up, filled from left to right with what `fill` draws. */
function shelves(s: Sheet, x0: number, x1: number, levels: readonly number[], paint: InteriorPaint, fill: readonly Goods[]): void {
  s.rect(x0, levels[0], x1, levels[levels.length - 1] + 0.05, [paint, 0.42]);
  for (let i = 0; i < levels.length - 1; i++) {
    const room = levels[i + 1] - levels[i] - 0.04;
    const goods = fill[i % fill.length];
    let x = x0 + 0.05;
    while (x < x1 - 0.14) {
      const w = goods(s, x, levels[i] + 0.03, room);
      x += w;
      if (s.rand() < 0.06) x += 0.12;
    }
  }
  for (const y of levels) s.rect(x0, y, x1, y + 0.032, [paint, 1.1]);
  const n = Math.max(1, Math.round((x1 - x0) / 1.33));
  for (let i = 0; i <= n; i++) s.rect(x0 + ((x1 - x0) * i) / n - 0.025, levels[0], x0 + ((x1 - x0) * i) / n + 0.025, levels[levels.length - 1] + 0.05, paint);
}
/** A run of drawers with knobs. */
function drawers(s: Sheet, x0: number, x1: number, y0: number, y1: number, cols: number, rows: number, paint: InteriorPaint): void {
  s.rect(x0, y0, x1, y1, [paint, 0.7]);
  const [w, h] = [(x1 - x0) / cols, (y1 - y0) / rows];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      s.rect(x0 + c * w + 0.015, y0 + r * h + 0.015, x0 + (c + 1) * w - 0.015, y0 + (r + 1) * h - 0.015, [paint, s.between(0.92, 1.1)]);
      s.disc(x0 + (c + 0.5) * w, y0 + (r + 0.5) * h, 0.022, 0.022, 'brass');
    }
  }
}
/** A panelled door in its architrave. */
function door(s: Sheet, x: number, w: number, h: number, paint: InteriorPaint): void {
  s.rect(x - 0.1, 0, x + w + 0.1, h + 0.12, [paint, 1.25]);
  s.rect(x, 0, x + w, h, paint);
  for (const [px, pw] of [[0.12, 0.3], [0.56, 0.3]]) {
    s.rect(x + w * px, 0.2, x + w * (px + pw), h * 0.4, [paint, 0.72]);
    s.rect(x + w * px, h * 0.48, x + w * (px + pw), h * 0.93, [paint, 0.72]);
  }
  s.disc(x + w * 0.93, 1, 0.035, 0.035, 'brass');
}
function framed(s: Sheet, x: number, y: number, w: number, h: number, paint: InteriorPaint): void {
  s.rect(x, y, x + w, y + h, 'gilt');
  s.rect(x + 0.045, y + 0.045, x + w - 0.045, y + h - 0.045, 'linen');
  s.rect(x + 0.09, y + 0.09, x + w - 0.09, y + h - 0.09, paint, (_, v) => 0.7 + 0.6 * ((v - y) / h));
}
function sack(s: Sheet, x: number, y: number, w: number, h: number): void {
  const t = s.between(0.82, 1.06);
  // A filled sack lying down: flat below and above, rounded at the ends.
  const [cx, cy] = [x + w / 2, y + h / 2];
  s.shape(x - 0.02, y - 0.02, x + w + 0.02, y + h + 0.04, ['sacking', t], (u, v) => (1 - Math.abs((u - cx) / (w / 2 + 0.01)) ** 5 - Math.abs((v - cy) / (h / 2 + 0.02)) ** 3) * 9, (u, v) => 0.62 + 0.55 * ((v - y) / h) - 0.25 * Math.abs((u - cx) / w));
  s.line(x + w * 0.12, y + h * 0.5, x + w * 0.88, y + h * 0.53, 0.012, ['sacking', 0.6]);
}
function sackPile(s: Sheet, x0: number, x1: number, rows: number, taper: number): void {
  const [w, h] = [0.66, 0.25];
  for (let r = 0; r < rows; r++) for (let x = x0 + r * taper + (r % 2) * w * 0.5; x + w <= x1 - r * taper + 0.02; x += w * 0.97) sack(s, x, r * h * 0.92, w, h);
}
function bale(s: Sheet, x: number, y: number, w: number, h: number): void {
  const t = s.between(0.86, 1.06);
  s.rect(x, y, x + w, y + h, ['balecloth', t], (u, v) => 0.8 + 0.3 * ((v - y) / h) - 0.16 * Math.abs((u - x) / w - 0.5));
  for (const k of [0.25, 0.5, 0.75]) s.rect(x + w * k - 0.012, y, x + w * k + 0.012, y + h, ['iron', 1.1]);
  s.rect(x + w * 0.3, y + h * 0.36, x + w * 0.44, y + h * 0.62, ['stencil', 1]);
  s.rect(x + w * 0.55, y + h * 0.36, x + w * 0.7, y + h * 0.62, ['stencil', 1]);
}
function chair(s: Sheet, x: number, paint: InteriorPaint): void {
  s.rect(x, 0.44, x + 0.42, 0.49, paint);
  for (const k of [0.01, 0.37]) s.rect(x + k, 0, x + k + 0.04, 0.45, [paint, 0.8]);
  for (const k of [0.01, 0.37]) s.rect(x + k, 0.45, x + k + 0.04, 0.95, paint);
  s.rect(x, 0.86, x + 0.42, 0.95, paint);
  s.rect(x, 0.68, x + 0.42, 0.73, paint);
}
function boot(s: Sheet, x: number, y: number, k: number, paint: InteriorPaint): void {
  // The leg leans back a little and runs into the instep; laces down the front, a heel under it.
  s.shape(x, y, x + 0.28 * k, y + 0.27 * k, paint, (px, py) => {
    const [u, v] = [(px - x) / k, (py - y) / k];
    const leg = Math.min(u - 0.004 - 0.01 * v, 0.125 - 0.12 * Math.max(0, v - 0.16) + 0.6 * Math.max(0, 0.13 - v) - u, 0.255 - v, v - 0.03);
    const foot = Math.min(1 - ((u - 0.15) / 0.115) ** 2 - ((v - 0.03) / 0.065) ** 2, (v - 0.018) * 20) * 0.05;
    return Math.max(leg, foot) * 90;
  }, (px, py) => 0.85 + 0.5 * Math.max(0, (py - y) / k) + 0.25 * Math.max(0, 1 - Math.abs((px - x) / k - 0.05) * 14));
  for (let i = 0; i < 5; i++) s.rect(x + 0.085 * k, y + (0.11 + i * 0.027) * k, x + 0.125 * k, y + (0.118 + i * 0.027) * k, [paint, 1.9]);
  s.rect(x, y, x + 0.07 * k, y + 0.035 * k, [paint, 0.45]);
  s.rect(x, y, x + 0.26 * k, y + 0.02 * k, [paint, 0.5]);
}
function wheel(s: Sheet, cx: number, cy: number, r: number): void {
  s.ring(cx, cy, r, 0.045, ['steel', 0.7]);
  for (let i = 0; i < 12; i++) s.line(cx, cy, cx + Math.cos((i * Math.PI) / 6) * r, cy + Math.sin((i * Math.PI) / 6) * r, 0.014, ['steel', 0.9]);
}
function bicycle(s: Sheet, x: number): void {
  wheel(s, x + 0.35, 0.35, 0.33);
  wheel(s, x + 1.4, 0.35, 0.33);
  const f = (a: number, b: number, c: number, d: number) => s.line(x + a, b, x + c, d, 0.032, 'enamelBlack');
  f(0.35, 0.35, 0.62, 0.82); f(0.62, 0.82, 1.18, 0.86); f(0.8, 0.3, 1.18, 0.8); f(0.8, 0.3, 0.6, 0.9); f(0.35, 0.35, 0.8, 0.3); f(1.4, 0.35, 1.17, 1.0);
  s.rect(x + 0.48, 0.92, x + 0.72, 0.97, 'leather');
  s.line(x + 1.0, 1.02, x + 1.2, 1.0, 0.03, 'steel');
}

// ---- the pictures -----------------------------------------------------------------------------------------------------------

interface Picture {
  /** Metres shown across and up. All repeat sideways; the walls and backs are 4 m high, whatever stands free is as high as given. */
  w: number;
  h: number;
  /** Nothing is painted where the thing is not: things that stand free in a room or a shop window. */
  free?: true;
  draw: (s: Sheet) => void;
}
const LEVELS = [0.95, 1.3, 1.65, 2.0, 2.4, 2.8] as const;
const shopBack = (fill: readonly Goods[], low: 'drawers' | 'cases' | 'shelves', wood: InteriorPaint = 'kauri') => (s: Sheet) => {
  papered(s, 'plaster', null, wood);
  shelves(s, 0, s.w, LEVELS, wood, fill);
  if (low === 'drawers') drawers(s, 0, s.w, 0.1, 0.95, 10, 3, wood);
  else if (low === 'shelves') shelves(s, 0, s.w, [0.1, 0.52, 0.95], wood, fill);
  else for (let x = 0; x < s.w - 0.1; x += 0.66) crate(s, x, 0, 0.6, 0.42 + 0.1 * s.rand());
  s.rect(0, 2.82, s.w, 2.98, [wood, 1.2]);
};

export const PICTURES = {
  // Floors, seen from above.
  boardsFloor: { w: 2, h: 2, draw: (s) => { boards(s, 0, 2, 0.14, 'floorboard'); s.grain(0.16); } },
  flagsFloor: { w: 2, h: 2, draw: (s) => { under(s, ['flagstone', 0.6]); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) s.rect(((c + (r % 2) * 0.5) * 2) / 3 + 0.01, r * 0.5 + 0.01, ((c + 1 + (r % 2) * 0.5) * 2) / 3 - 0.01, (r + 1) * 0.5 - 0.01, ['flagstone', s.between(0.85, 1.05)]); s.grain(0.2); } },
  tilesFloor: { w: 1.6, h: 1.6, draw: (s) => { under(s, ['tileBuff', 0.6]); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) s.rect(c * 0.2, r * 0.2, (c + 1) * 0.2 - 0.004, (r + 1) * 0.2 - 0.004, [(r + c) % 2 ? 'tileBuff' : 'tileRed', s.between(0.92, 1.06)]); } },
  carpetFloor: { w: 2, h: 2, draw: (s) => { under(s, 'carpet'); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { s.disc(c * 0.5 + 0.25, r * 0.5 + 0.25, 0.13, 0.13, 'carpetFigure'); s.disc(c * 0.5 + 0.25, r * 0.5 + 0.25, 0.07, 0.07, ['carpet', 1.3]); } s.grain(0.2); } },
  // Side walls.
  plasterWall: { w: 4, h: 4, draw: (s) => papered(s, 'plaster', null, 'pine') },
  paperWall: { w: 4, h: 4, draw: (s) => papered(s, 'paper', 'paperFigure', 'darkOak') },
  pineWall: { w: 4, h: 4, draw: (s) => { boards(s, 0, 4, 0.15, 'pine'); for (const y of [0.1, 1.9, 3.7]) s.rect(0, y, 4, y + 0.1, ['pine', 0.7]); s.grain(0.1); } },
  stoneWall: { w: 4, h: 4, draw: (s) => { under(s, ['limewash', 0.75]); for (let r = 0; r < 12; r++) for (let x = (r % 2) * 0.35; x < 4; x += 0.72) s.rect(x, r / 3 + 0.01, x + 0.7, (r + 1) / 3 - 0.01, ['limewash', s.between(0.84, 1.02)]); s.grain(0.12); } },
  // Backs of rooms.
  groceryBack: { w: 4, h: 4, draw: shopBack([jar, tin, tin, tin, carton], 'drawers') },
  sweetsBack: { w: 4, h: 4, draw: shopBack([jar, jar, jar, jar, tin], 'drawers', 'darkOak') },
  draperyBack: { w: 4, h: 4, draw: shopBack([bolt, bolt, bolt, carton, carton], 'drawers') },
  bootsBack: { w: 4, h: 4, draw: shopBack([carton], 'shelves') },
  booksBack: { w: 4, h: 4, draw: shopBack([book], 'shelves', 'darkOak') },
  casesBack: { w: 4, h: 4, draw: (s) => { boards(s, 0, 4, 0.15, 'pine'); shelves(s, 0, 4, [1.35, 1.95, 2.55, 3.15], 'pine', [boxes]); for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) crate(s, (i * 4) / 6, k * 0.42, 4 / 6 - 0.02, 0.41); } },
  sacksBack: { w: 4, h: 4, draw: (s) => { under(s, ['limewash', 0.8]); s.grain(0.1); sackPile(s, -0.33, 4.4, 10, 0); for (const x of [0.2, 2.2]) s.rect(x, 0, x + 0.22, 4, ['pine', 0.8]); s.rect(0, 3.62, 4, 3.86, ['pine', 0.75]); } },
  balesBack: { w: 4, h: 4, draw: (s) => { boards(s, 0, 4, 0.15, 'pine'); for (let r = 0; r < 4; r++) for (let x = (r % 2) * -0.4; x < 4; x += 1.02) bale(s, x, r * 0.74, 1, 0.72); s.rect(1.9, 0, 2.12, 4, ['pine', 0.72]); s.rect(0, 3.62, 4, 3.86, ['pine', 0.7]); } },
  toolsBack: { w: 4, h: 4, draw: (s) => { papered(s, 'plaster', null, 'pine'); drawers(s, 0, 4, 0.1, 1.3, 12, 5, 'pine'); shelves(s, 0, 2, [1.34, 1.75, 2.15, 2.6], 'pine', [tin, boxes]); s.rect(2, 1.34, 4, 2.7, ['pine', 0.8]); for (let i = 0; i < 7; i++) { const x = 2.15 + i * 0.26; if (i % 3 === 0) { s.rect(x, 1.5, x + 0.04, 2.4, 'pine'); s.disc(x + 0.02, 1.55, 0.09, 0.13, 'steel'); } else if (i % 3 === 1) { s.line(x, 1.7, x + 0.2, 2.4, 0.05, 'steel'); s.rect(x + 0.1, 2.35, x + 0.24, 2.5, 'darkOak'); } else { s.rect(x, 1.6, x + 0.03, 2.35, 'darkOak'); s.rect(x - 0.07, 2.3, x + 0.1, 2.42, 'iron'); } } } },
  harnessBack: { w: 4, h: 4, draw: (s) => { boards(s, 0, 4, 0.15, 'pine'); s.rect(0, 2.5, 4, 2.58, 'darkOak'); s.rect(0, 1.35, 4, 1.41, 'darkOak'); for (let i = 0; i < 6; i++) { const x = 0.35 + i * 0.66; if (i % 2) { s.ring(x, 2.1, 0.22, 0.12, 'leather'); s.ring(x, 2.1, 0.29, 0.03, 'brass'); } else { for (const k of [-0.12, 0, 0.12]) s.line(x + k, 2.5, x + k * 0.4, 1.6 + Math.abs(k), 0.035, 'leather'); s.disc(x, 1.66, 0.05, 0.05, 'brass'); } s.disc(x, 1.1, 0.26, 0.17, ['leather', 1.15]); s.rect(x - 0.03, 0.75, x + 0.03, 1.1, ['leather', 0.7]); } drawers(s, 0, 4, 0.05, 0.7, 8, 2, 'pine'); } },
  mirrorsBack: { w: 4, h: 4, draw: (s) => { papered(s, 'paper', null, 'darkOak'); for (const x of [0.35, 2.35]) { s.rect(x, 1.05, x + 1.3, 2.6, 'darkOak'); s.rect(x + 0.09, 1.2, x + 1.21, 2.48, 'mirror', (_, v) => 0.7 + 0.4 * ((v - 1.2) / 1.3)); s.rect(x - 0.1, 0.9, x + 1.4, 0.98, 'marble'); for (let i = 0; i < 6; i++) s.round(x + 0.1 + i * 0.2, 0.98, x + 0.18 + i * 0.2, 1.17, i % 2 ? 'jarPale' : 'tinCream'); drawers(s, x, x + 1.3, 0.2, 0.9, 3, 2, 'darkOak'); } } },
  jewelBack: { w: 4, h: 4, draw: (s) => { papered(s, 'paper', 'paperFigure', 'darkOak'); shelves(s, 0, 4, [1.02, 1.6, 2.2], 'darkOak', [(q, x, y, room) => { const r = q.between(0.09, 0.13); q.disc(x + r, y + r + 0.08, r + 0.03, r + 0.03, 'kauri'); q.rect(x, y, x + r * 2, y + 0.09, 'kauri'); q.disc(x + r, y + r + 0.08, r * 0.8, r * 0.8, 'label'); q.line(x + r, y + r + 0.08, x + r, y + r * 1.7 + 0.08, 0.012, 'iron'); q.line(x + r, y + r + 0.08, x + r * 1.5, y + r + 0.08, 0.012, 'iron'); return Math.min(room, 0.5); }]); for (const x of [0.6, 1.9, 3.2]) { s.rect(x, 2.32, x + 0.36, 3.3, 'darkOak'); s.disc(x + 0.18, 3.06, 0.14, 0.14, 'label'); s.rect(x + 0.08, 2.42, x + 0.28, 2.82, ['mirror', 0.7]); s.disc(x + 0.18, 2.52, 0.05, 0.05, 'brass'); } drawers(s, 0, 4, 0.1, 1, 8, 3, 'darkOak'); } },
  fishBack: { w: 4, h: 4, draw: (s) => { under(s, ['tileWhite', 0.85]); for (let r = 0; r < 26; r++) for (let c = 0; c < 26; c++) s.rect((c * 4) / 26, (r * 4) / 26, ((c + 1) * 4) / 26 - 0.012, ((r + 1) * 4) / 26 - 0.012, [r === 8 || r === 9 ? 'tinGreen' : 'tileWhite', s.between(0.95, 1.03)]); s.rect(0, 2.5, 4, 2.56, 'steel'); for (let i = 0; i < 9; i++) { const x = 0.3 + i * 0.44; s.disc(x, 2.2, 0.07, 0.27, i % 3 ? 'fishSilver' : 'featherBrown'); s.line(x, 2.5, x, 2.42, 0.02, 'steel'); } s.rect(0, 0.8, 4, 0.88, 'marble'); } },
  furnitureBack: { w: 4, h: 4, draw: (s) => { papered(s, 'paper', 'paperFigure', 'pine'); s.rect(0.2, 0.05, 1.3, 2.3, 'kauri'); s.rect(0.32, 0.4, 0.74, 2.1, ['mirror', 0.85]); s.rect(0.78, 0.4, 1.2, 2.1, ['kauri', 0.75]); s.rect(0.12, 2.3, 1.38, 2.44, ['kauri', 1.2]); drawers(s, 1.6, 2.6, 0.1, 1.05, 2, 4, 'darkOak'); s.ring(2.1, 1.5, 0.32, 0.06, 'darkOak'); s.disc(2.1, 1.5, 0.29, 0.29, 'mirror'); chair(s, 2.9, 'darkOak'); chair(s, 3.45, 'kauri'); framed(s, 2.9, 1.6, 0.9, 0.65, 'landscape'); } },
  bankBack: { w: 4, h: 4, draw: (s) => { papered(s, 'plaster', null, 'darkOak'); door(s, 0.5, 0.95, 2.2, 'darkOak'); s.rect(1.95, 0, 3.6, 2.35, 'darkOak'); for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { s.rect(2.02 + c * 0.255, 0.98 + r * 0.22, 2.25 + c * 0.255, 1.17 + r * 0.22, ['darkOak', 0.45]); if (s.rand() < 0.7) s.rect(2.04 + c * 0.255, 0.98 + r * 0.22, 2.22 + c * 0.255, 1.05 + r * 0.22 + 0.06 * s.rand(), 'linen'); } s.disc(2.78, 2.85, 0.24, 0.24, 'darkOak'); s.disc(2.78, 2.85, 0.19, 0.19, 'label'); s.line(2.78, 2.85, 2.78, 2.99, 0.02, 'iron'); s.line(2.78, 2.85, 2.88, 2.8, 0.02, 'iron'); } },
  officeBack: { w: 4, h: 4, draw: (s) => { papered(s, 'plaster', null, 'pine'); shelves(s, 0.2, 1.9, [1.1, 1.5, 1.9, 2.3], 'darkOak', [book]); s.rect(2.2, 1.5, 3.8, 2.6, 'darkOak'); s.rect(2.27, 1.57, 3.73, 2.53, 'mapPaper'); for (let i = 0; i < 7; i++) s.line(2.4 + i * 0.18, 1.65 + 0.4 * s.rand(), 2.55 + i * 0.16, 2.1 + 0.35 * s.rand(), 0.02, i % 2 ? 'clothGreen' : 'stencil'); drawers(s, 0.2, 1.9, 0.1, 1.05, 3, 3, 'darkOak'); } },
  // The stairs run up to a landing over the inner door.
  hallBack: { w: 3.4, h: 4, draw: (s) => {
    papered(s, 'paper', 'paperFigure', 'darkOak');
    door(s, 2.2, 0.85, 2.05, 'darkOak');
    const [steps, x0, x1, top] = [13, 0.14, 1.9, 2.36];
    const [run, rise] = [(x1 - x0) / steps, top / steps];
    for (let i = 0; i < steps; i++) {
      s.rect(x0 + i * run, 0, x1, (i + 1) * rise, [i % 2 ? 'darkOak' : 'kauri', 0.8]);
      s.rect(x0 + i * run - 0.015, (i + 1) * rise - 0.03, x0 + (i + 1) * run, (i + 1) * rise, 'kauri');
    }
    s.rect(x1, top - 0.26, 3.4, top, 'darkOak');
    s.rect(x1, top - 0.03, 3.4, top, 'kauri');
    for (let i = 0; i < steps; i++) s.rect(x0 + (i + 0.4) * run, (i + 1) * rise, x0 + (i + 0.4) * run + 0.025, (i + 1) * rise + 0.85, ['kauri', 1.1]);
    for (let x = x1 + 0.12; x < 3.4; x += 0.135) s.rect(x, top, x + 0.025, top + 0.9, ['kauri', 1.1]);
    s.line(x0, 0.95 + rise * 0.6, x1, 0.95 + top - rise * 0.4, 0.07, 'darkOak');
    s.rect(x1, top + 0.86, 3.4, top + 0.93, 'darkOak');
    s.rect(x1 - 0.05, top - 0.26, x1 + 0.05, top + 1.02, 'darkOak');
    s.rect(0.06, 0, 0.18, 1.2, 'darkOak');
    s.disc(0.12, 1.26, 0.08, 0.08, 'kauri');
  } },
  parlourBack: { w: 3.4, h: 4, draw: (s) => { papered(s, 'paper', 'paperFigure', 'darkOak'); s.rect(0.85, 0, 2.55, 1.3, 'marble'); s.rect(0.72, 1.26, 2.68, 1.38, ['marble', 1.1]); s.rect(1.15, 0, 2.25, 1.0, 'soot'); coals(s, 1.7, 0.08, 0.36); s.rect(1.25, 0.05, 2.15, 0.12, 'iron'); s.rect(1.0, 1.5, 2.4, 2.75, 'gilt'); s.rect(1.09, 1.58, 2.31, 2.66, 'mirror', (_, v) => 0.62 + 0.4 * ((v - 1.58) / 1.1)); s.rect(1.58, 1.38, 1.82, 1.68, 'darkOak'); s.disc(1.7, 1.55, 0.08, 0.08, 'label'); framed(s, 0.12, 1.65, 0.55, 0.75, 'landscape'); framed(s, 2.75, 1.65, 0.55, 0.75, 'landscape'); } },
  bedroomBack: { w: 3.4, h: 4, draw: (s) => { papered(s, 'paper', 'paperFigure', 'pine'); s.rect(0.15, 0, 1.15, 2.1, 'kauri'); s.rect(0.25, 0.4, 1.05, 1.95, 'mirror', (_, v) => 0.65 + 0.35 * v * 0.5); framed(s, 1.65, 1.75, 0.75, 0.55, 'landscape'); s.rect(1.5, 0, 3.1, 0.65, 'linen'); for (let i = 0; i <= 8; i++) s.rect(1.5 + i * 0.2, 0.6, 1.53 + i * 0.2, 1.35, 'iron'); s.rect(1.46, 1.32, 3.14, 1.38, 'brass'); } },
  stallsBack: { w: 4, h: 4, draw: (s) => { under(s, ['limewash', 0.8]); s.grain(0.1); for (const x of [0, 2]) { s.rect(x, 0, x + 0.16, 2.3, 'pine'); s.rect(x + 0.16, 0, x + 2, 1.35, ['pine', 0.75]); for (let i = 0; i < 12; i++) s.rect(x + 0.18 + i * 0.152, 0, x + 0.3 + i * 0.152, 1.33, ['pine', s.between(0.7, 0.95)]); s.rect(x + 0.5, 1.35, x + 1.6, 2.1, 'iron'); s.rect(x + 0.55, 1.4, x + 1.55, 2.06, 'straw'); for (let i = 0; i < 9; i++) s.rect(x + 0.56 + i * 0.12, 1.38, x + 0.58 + i * 0.12, 2.1, 'iron'); } s.rect(0, 2.7, 4, 2.9, ['pine', 0.8]); s.rect(0, 2.9, 4, 4, ['straw', 0.75], (x, y) => 0.7 + 0.3 * Math.sin(x * 23 + y * 31)); } },
  forgeBack: { w: 4, h: 4, draw: (s) => { under(s, ['sootyBrick', 0.6]); for (let r = 0; r < 32; r++) for (let x = (r % 2) * -0.12; x < 4; x += 0.25) s.rect(x, r / 8 + 0.006, x + 0.24, (r + 1) / 8 - 0.006, ['sootyBrick', s.between(0.75, 1.1)]); s.rect(0.7, 0, 2.7, 0.8, ['sootyBrick', 0.8]); s.shape(0.5, 1.5, 2.9, 4, 'iron', (x, y) => (1.2 - (y - 1.5) * 0.32 - Math.abs(x - 1.7)) * 30, (x, y) => 1.15 - 0.55 * Math.abs(x - 1.35) - 0.12 * (y - 1.5)); s.rect(0.5, 1.5, 2.9, 1.6, ['iron', 1.7]); for (let i = 0; i < 13; i++) s.disc(0.6 + i * 0.183, 1.55, 0.018, 0.018, ['steel', 0.9]); s.rect(0.9, 0.8, 2.5, 1.5, 'soot'); coals(s, 1.7, 0.8, 0.46); for (let i = 0; i < 6; i++) { s.rect(3.05 + i * 0.15, 1.2, 3.08 + i * 0.15, 2.2, 'iron'); s.disc(3.065 + i * 0.15, 1.2, 0.05, 0.05, 'iron'); } s.rect(3, 2.18, 3.95, 2.24, 'pine'); } },
  pressBack: { w: 4, h: 4, draw: (s) => { papered(s, 'plaster', null, 'pine'); for (const x of [0.2, 1.5]) { s.rect(x, 0, x + 1.1, 1.0, 'pine'); drawers(s, x, x + 1.1, 0.1, 0.95, 1, 9, 'pine'); s.rect(x - 0.04, 1.0, x + 1.14, 1.4, ['pine', 1.1]); for (let c = 0; c < 8; c++) for (let r = 0; r < 3; r++) s.rect(x + 0.03 + c * 0.13, 1.05 + r * 0.11, x + 0.13 + c * 0.13, 1.13 + r * 0.11, ['soot', 1.6]); } for (let i = 0; i < 3; i++) s.rect(2.95, i * 0.36, 3.85, i * 0.36 + 0.34, ['linen', 0.9 - i * 0.05]); for (let i = 0; i < 5; i++) { s.rect(0.25 + i * 0.75, 1.75, 0.8 + i * 0.75, 2.55, ['linen', 0.95]); for (let r = 0; r < 9; r++) s.rect(0.3 + i * 0.75, 1.82 + r * 0.075, 0.75 + i * 0.75, 1.85 + r * 0.075, ['stencil', 1.2]); } } },
  courtBack: { w: 4, h: 4, draw: (s) => { papered(s, 'plaster', null, 'darkOak'); s.rect(0.9, 0, 3.1, 2.9, 'darkOak'); s.rect(1.05, 1, 2.95, 2.75, ['darkOak', 1.25]); s.rect(1.35, 0.6, 2.65, 2.2, 'clothMaroon'); s.shape(0.8, 2.85, 3.2, 3.5, 'darkOak', (x, y) => (1.2 - Math.abs(x - 2) - (y - 2.85) * 2) * 40); s.disc(2, 3.02, 0.13, 0.13, 'gilt'); } },
  curtainBack: { w: 4, h: 4, draw: (s) => { under(s, 'clothMaroon'); s.shape(0, 0, 4, 4, 'clothMaroon', () => 1, (x) => 0.8 + 0.3 * Math.sin(x * Math.PI * 5)); s.rect(0, 3.1, 4, 3.5, ['clothMaroon', 1.15]); s.rect(0, 3.02, 4, 3.12, 'gilt'); s.rect(0, 0, 4, 0.18, 'gilt'); s.rect(0, 3.5, 4, 4, 'plaster'); } },
  // Fronts of counters and desks: the whole of the picture is the counter's height.
  counterFront: { w: 2, h: 1, draw: (s) => { under(s, 'kauri'); for (let i = 0; i < 3; i++) { s.rect((i * 2) / 3 + 0.07, 0.17, ((i + 1) * 2) / 3 - 0.07, 0.86, ['kauri', 0.68]); s.rect((i * 2) / 3 + 0.12, 0.23, ((i + 1) * 2) / 3 - 0.12, 0.8, ['kauri', 0.92]); } s.rect(0, 0, 2, 0.1, ['kauri', 0.5]); s.rect(0, 0.93, 2, 1, ['kauri', 1.25]); s.grain(0.08); } },
  caseFront: { w: 2, h: 1, draw: (s) => { under(s, 'darkOak'); s.rect(0.05, 0.42, 1.95, 0.94, ['mirror', 0.5]); for (let i = 0; i < 9; i++) { s.rect(0.1 + i * 0.205, 0.45, 0.25 + i * 0.205, 0.62, s.pick(['linen', 'clothNavy', 'cardBuff', 'brass'] as const)); s.disc(0.18 + i * 0.205, 0.8, 0.05, 0.05, s.pick(['brass', 'linen', 'gilt'] as const)); } s.rect(0, 0.7, 2, 0.715, 'steel'); for (const x of [0, 0.98]) s.rect(x, 0, x + 0.04, 1, ['darkOak', 1.2]); } },
  slabFront: { w: 2, h: 1, draw: (s) => { under(s, ['tileWhite', 0.8]); for (let r = 0; r < 7; r++) for (let c = 0; c < 13; c++) s.rect((c * 2) / 13, r / 7, ((c + 1) * 2) / 13 - 0.01, (r + 1) / 7 - 0.01, [r === 5 ? 'tinGreen' : 'tileWhite', s.between(0.93, 1.02)]); s.rect(0, 0.92, 2, 1, 'marble'); } },
  // What stands free: on counters, on floors, in shop windows.
  scales: { w: 4, h: 2, free: true, draw: (s) => { s.rect(0.5, 0, 0.9, 0.05, 'iron'); s.rect(0.68, 0, 0.72, 0.42, 'brass'); s.line(0.42, 0.4, 0.98, 0.4, 0.025, 'brass'); for (const x of [0.44, 0.96]) s.disc(x, 0.2, 0.13, 0.035, 'brass'); for (const x of [0.44, 0.96]) { s.line(x, 0.4, x - 0.11, 0.2, 0.008, 'brass'); s.line(x, 0.4, x + 0.11, 0.2, 0.008, 'brass'); } s.rect(1.7, 0, 2.15, 0.36, 'darkOak'); s.rect(1.75, 0.2, 2.1, 0.4, 'brass'); s.rect(1.8, 0.4, 2.05, 0.52, 'label'); for (let i = 0; i < 4; i++) jar(s, 2.7 + i * 0.2, 0, 0.36); s.round(3.65, 0, 3.8, 0.2, 'sacking'); } },
  grille: { w: 2, h: 2, free: true, draw: (s) => { s.rect(0, 0, 2, 0.06, 'darkOak'); s.rect(0, 0.92, 2, 1.0, 'darkOak'); for (const x of [0, 0.98]) s.rect(x, 0, x + 0.05, 1.08, 'darkOak'); for (const x0 of [0.05, 1.03]) for (let i = 0; i < 11; i++) { if (x0 < 0.5 && i > 2 && i < 8) s.rect(x0 + i * 0.085 + 0.03, 0.42, x0 + i * 0.085 + 0.045, 0.92, 'brass'); else s.rect(x0 + i * 0.085 + 0.03, 0.05, x0 + i * 0.085 + 0.045, 0.92, 'brass'); } } },
  tables: { w: 3.4, h: 2, free: true, draw: (s) => { chair(s, 0.25, 'darkOak'); chair(s, 2.7, 'darkOak'); s.rect(0.8, 0.28, 2.6, 0.76, 'linen', (x) => 0.86 + 0.12 * Math.sin(x * 22)); s.rect(0.75, 0.72, 2.65, 0.77, ['linen', 1.06]); for (const x of [0.9, 2.44]) s.rect(x, 0, x + 0.07, 0.3, 'darkOak'); s.round(1.62, 0.77, 1.78, 0.93, 'jarPale'); for (let i = 0; i < 6; i++) s.line(1.7, 0.92, 1.5 + i * 0.08, 1.12 + 0.05 * (i % 2), 0.018, 'clothGreen'); for (let i = 0; i < 6; i++) s.disc(1.5 + i * 0.08, 1.14 + 0.05 * (i % 2), 0.035, 0.035, i % 2 ? 'tinRed' : 'tinCream'); for (const x of [1.05, 2.1]) { s.disc(x + 0.12, 0.785, 0.13, 0.02, 'label'); s.round(x + 0.27, 0.77, x + 0.35, 0.86, 'label'); } } },
  hallStand: { w: 3.4, h: 2.2, free: true, draw: (s) => { s.rect(2.5, 0, 3.2, 0.75, 'darkOak'); s.rect(2.54, 0.75, 2.62, 2.05, 'darkOak'); s.rect(3.08, 0.75, 3.16, 2.05, 'darkOak'); s.rect(2.5, 1.95, 3.2, 2.12, 'darkOak'); s.rect(2.68, 0.95, 3.02, 1.8, 'mirror'); for (const x of [2.58, 3.12]) { s.disc(x, 1.62, 0.13, 0.06, 'enamelBlack'); s.rect(x - 0.1, 0.85, x + 0.1, 1.5, ['clothGrey', 0.7]); } s.round(0.15, 0, 0.5, 0.45, 'terracotta'); for (let i = 0; i < 11; i++) s.line(0.32, 0.42, 0.32 + Math.cos(0.3 + i * 0.25) * 0.55, 0.5 + Math.sin(0.3 + i * 0.25) * 0.8, 0.045, ['fern', 0.8 + 0.05 * i]); } },
  sackHeap: { w: 4, h: 2, free: true, draw: (s) => { sackPile(s, 0.1, 2.3, 5, 0.17); s.rect(3.0, 0, 3.05, 1.2, 'pine'); s.rect(3.3, 0, 3.35, 1.2, 'pine'); s.rect(3.0, 0.3, 3.35, 0.35, 'iron'); s.rect(2.95, 0.02, 3.4, 0.07, 'iron'); s.disc(2.98, 0.12, 0.1, 0.12, 'iron'); sack(s, 2.86, 0.1, 0.62, 0.7); } },
  baleHeap: { w: 4, h: 2, free: true, draw: (s) => { bale(s, 0.1, 0, 1, 0.74); bale(s, 1.12, 0, 1, 0.74); bale(s, 0.55, 0.75, 1, 0.74); s.rect(2.9, 0, 3.7, 0.9, 'pine'); s.shape(2.8, 0.9, 3.8, 1.2, 'pine', (x, y) => (0.24 - (y - 0.9) + (x - 2.8) * 0.06) * 40); s.rect(3.0, 1.02, 3.6, 1.08, 'linen'); } },
  caseHeap: { w: 4, h: 2, free: true, draw: (s) => { crate(s, 0.1, 0, 0.75, 0.5); crate(s, 0.9, 0, 0.7, 0.45); crate(s, 0.4, 0.5, 0.7, 0.45); s.round(1.9, 0, 2.45, 0.8, 'caseWood'); for (const y of [0.08, 0.36, 0.68]) s.rect(1.9, y, 2.45, y + 0.05, 'iron'); crate(s, 2.9, 0, 0.8, 0.55); crate(s, 3.0, 0.55, 0.6, 0.35); } },
  pressMachine: { w: 4, h: 2, free: true, draw: (s) => { s.rect(0.7, 0, 3.1, 0.35, 'iron'); s.rect(0.9, 0.35, 2.9, 0.8, ['iron', 1.3]); s.disc(1.55, 1.0, 0.42, 0.42, 'steel'); s.disc(1.55, 1.0, 0.1, 0.1, 'iron'); s.ring(2.75, 0.85, 0.62, 0.07, 'iron'); for (let i = 0; i < 6; i++) s.line(2.75, 0.85, 2.75 + Math.cos(i * 1.047) * 0.6, 0.85 + Math.sin(i * 1.047) * 0.6, 0.045, 'iron'); s.shape(1.7, 1.15, 2.6, 1.7, 'linen', (x, y) => (0.04 - Math.abs(y - 1.2 - (x - 1.7) * 0.45)) * 60); s.rect(0.5, 0.78, 1.0, 0.86, 'pine'); } },
  anvil: { w: 4, h: 2, free: true, draw: (s) => { s.round(1.2, 0, 1.65, 0.55, 'pine'); s.rect(1.22, 0.55, 1.62, 0.62, 'iron'); s.rect(1.33, 0.6, 1.52, 0.74, 'iron'); s.shape(0.95, 0.72, 1.85, 0.9, 'iron', (x, y) => Math.min(0.9 - y, (y - 0.72) + (x - 0.95) * 0.6, 1.85 - x) * 60, () => 1.4); wheel(s, 3.1, 0.62, 0.6); s.disc(3.1, 0.62, 0.09, 0.09, 'pine'); } },
  bicycles: { w: 4, h: 2, free: true, draw: (s) => { bicycle(s, 0.1); bicycle(s, 2.05); } },
  hayAndCart: { w: 4, h: 2, free: true, draw: (s) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) s.rect(0.1 + i * 0.85 + r * 0.1, r * 0.4, 0.9 + i * 0.85, r * 0.4 + 0.38, ['straw', s.between(0.8, 1.05)], (x, y) => 0.85 + 0.2 * Math.sin(x * 60 + y * 21)); wheel(s, 3, 0.6, 0.58); s.line(2.3, 0.7, 3.9, 0.78, 0.09, 'clothGreen'); s.line(3.1, 0.75, 3.95, 1.35, 0.05, 'clothGreen'); s.round(2.05, 0, 2.35, 0.32, 'steel'); } },
  chairRows: { w: 4, h: 2, free: true, draw: (s) => { for (let i = 0; i < 8; i++) chair(s, 0.04 + i * 0.5, i % 2 ? 'kauri' : 'darkOak'); } },
  barberChairs: { w: 4, h: 2, free: true, draw: (s) => { for (const x of [0.7, 2.7]) { s.rect(x + 0.22, 0, x + 0.42, 0.42, 'iron'); s.rect(x, 0.42, x + 0.66, 0.6, 'clothMaroon'); s.rect(x + 0.03, 0.6, x + 0.63, 1.25, 'clothMaroon'); s.rect(x + 0.2, 1.27, x + 0.46, 1.45, 'leather'); for (const k of [-0.03, 0.62]) s.rect(x + k, 0.6, x + k + 0.07, 0.82, 'kauri'); } } },
  readingDesk: { w: 4, h: 2, free: true, draw: (s) => { s.rect(0.4, 0.72, 2.6, 0.8, 'darkOak'); for (const x of [0.5, 2.42]) s.rect(x, 0, x + 0.09, 0.72, 'darkOak'); for (let i = 0; i < 4; i++) s.shape(0.55 + i * 0.5, 0.8, 0.95 + i * 0.5, 1.02, 'linen', (x, y) => (0.2 - (y - 0.8) - Math.abs(x - 0.75 - i * 0.5) * 0.5) * 60); chair(s, 0.75, 'kauri'); chair(s, 1.75, 'kauri'); chair(s, 3.1, 'darkOak'); } },
  // Shop windows: what is set out behind the glass, on the window's own floor.
  showGrocery: { w: 2.6, h: 2, free: true, draw: (s) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 6 - r; i++) { s.round(0.12 + r * 0.075 + i * 0.15, r * 0.17, 0.26 + r * 0.075 + i * 0.15, r * 0.17 + 0.165, r % 2 ? 'tinGreen' : 'tinRed'); s.rect(0.12 + r * 0.075 + i * 0.15, r * 0.17 + 0.05, 0.26 + r * 0.075 + i * 0.15, r * 0.17 + 0.11, 'label'); } s.disc(1.45, 0.16, 0.24, 0.17, 'sacking'); s.disc(1.45, 0.3, 0.17, 0.06, 'straw'); for (let i = 0; i < 4; i++) jar(s, 1.8 + i * 0.18, 0, 0.36); s.rect(1.76, 0.36, 2.54, 0.4, 'kauri'); for (let i = 0; i < 5; i++) tin(s, 1.8 + i * 0.14, 0.4, 0.28); } },
  showCloth: { w: 2.6, h: 2, free: true, draw: (s) => { const fall = (x: number, w: number, h: number, paint: InteriorPaint) => s.shape(x, 0, x + w, h, paint, (u, v) => Math.min((w / 2) * (1 - 0.45 * (v / h)) - Math.abs(u - x - w / 2), h - v) * 60, (u) => 0.85 + 0.2 * Math.sin(u * 42)); fall(0.08, 0.6, 1.45, 'clothNavy'); fall(0.72, 0.5, 0.9, 'linen'); fall(1.7, 0.62, 1.35, 'clothMaroon'); s.rect(1.42, 0, 1.46, 1.05, 'brass'); s.disc(1.44, 1.13, 0.2, 0.05, 'straw'); s.disc(1.44, 1.18, 0.1, 0.09, 'straw'); s.rect(2.4, 0, 2.43, 0.8, 'brass'); s.disc(2.42, 0.86, 0.17, 0.05, 'enamelBlack'); s.disc(2.42, 0.92, 0.09, 0.1, 'enamelBlack'); } },
  showBoots: { w: 2.6, h: 2, free: true, draw: (s) => { for (const [y, n] of [[0, 8], [0.38, 7], [0.76, 6]] as const) { s.rect(0, y - 0.03, 2.6, y, 'glassShelf'); for (let i = 0; i < n; i++) boot(s, 0.12 + i * (2.4 / n), y, 1.0, i % 3 === 1 ? 'leather' : i % 4 === 2 ? 'cardBuff' : 'enamelBlack'); } } },
  showBooks: { w: 2.6, h: 2, free: true, draw: (s) => { for (const y of [0, 0.42, 0.84]) { s.rect(0, y - 0.03, 2.6, y, 'kauri'); for (let x = 0.1; x < 2.4; ) { if (s.rand() < 0.4) { s.rect(x, y, x + 0.15, y + 0.22, s.pick(['clothMaroon', 'clothGreen', 'clothNavy', 'linen'] as const)); s.rect(x + 0.03, y + 0.14, x + 0.12, y + 0.155, 'gilt'); s.rect(x + 0.045, y + 0.115, x + 0.105, y + 0.125, 'gilt'); x += 0.19; } else x += book(s, x, y, 0.27); } } } },
  showJewels: { w: 2.6, h: 2, free: true, draw: (s) => { s.rect(0, 0, 2.6, 0.12, 'clothNavy'); for (let i = 0; i < 6; i++) { const x = 0.25 + i * 0.42; s.rect(x - 0.12, 0.12, x + 0.12, 0.16, 'clothNavy'); s.disc(x, 0.34, 0.13, 0.17, 'clothNavy'); s.ring(x, 0.33, 0.08, 0.014, 'gilt'); s.disc(x, 0.25, 0.02, 0.02, 'linen'); } for (const x of [0.46, 1.3, 2.14]) { s.rect(x - 0.13, 0.12, x + 0.13, 0.75, 'darkOak'); s.disc(x, 0.6, 0.1, 0.1, 'label'); s.disc(x, 0.28, 0.035, 0.035, 'brass'); } } },
  showFish: { w: 2.6, h: 2, free: true, draw: (s) => { s.shape(0, 0, 2.6, 0.4, 'marble', (_, y) => (0.4 - y) * 60, (_, y) => 0.7 + y); for (let i = 0; i < 8; i++) { const x = 0.18 + i * 0.32; s.disc(x, 0.24, 0.15, 0.055, 'fishSilver'); s.disc(x + 0.15, 0.24, 0.035, 0.06, 'fishSilver'); } for (let i = 0; i < 14; i++) s.disc(0.15 + i * 0.18, 0.1, 0.06, 0.035, ['flagstone', 0.8]); s.rect(0, 1.42, 2.6, 1.45, 'steel'); for (let i = 0; i < 5; i++) s.disc(0.35 + i * 0.48, 1.17, 0.09, 0.25, 'featherBrown'); } },
  showSaddles: { w: 2.6, h: 2, free: true, draw: (s) => { for (const x of [0.55, 1.95]) { s.rect(x - 0.03, 0, x + 0.03, 0.75, 'pine'); s.disc(x, 0.86, 0.34, 0.2, 'leather'); s.disc(x, 0.98, 0.2, 0.08, ['leather', 1.35]); s.rect(x - 0.02, 0.35, x + 0.02, 0.8, ['leather', 0.7]); s.ring(x, 0.3, 0.06, 0.02, 'steel'); } s.ring(1.25, 0.55, 0.26, 0.15, 'leather'); s.ring(1.25, 0.55, 0.35, 0.03, 'brass'); } },
  showSweets: { w: 2.6, h: 2, free: true, draw: (s) => { for (const [y, n] of [[0, 11], [0.42, 10], [0.84, 10]] as const) { s.rect(0, y - 0.025, 2.6, y, 'glassShelf'); for (let i = 0; i < n; i++) { const x = 0.05 + i * (2.6 / n); if (i % 3 === 2) { s.rect(x - 0.03, y, x + 0.17, y + 0.02, 'label'); s.disc(x + 0.07, y + 0.05, 0.085, 0.045, s.pick(['tinRed', 'jarAmber', 'linen'] as const)); } else jar(s, x, y, 0.36); } } } },
  showFurniture: { w: 2.6, h: 2, free: true, draw: (s) => { chair(s, 0.15, 'kauri'); s.ring(1.0, 0.2, 0.18, 0.025, 'iron'); s.ring(1.5, 0.2, 0.18, 0.025, 'iron'); s.shape(0.82, 0.38, 1.72, 0.85, 'clothNavy', (x, y) => (0.45 - Math.hypot((x - 1.27) * 0.95, (y - 0.85) * 1.0)) * 60); s.line(1.7, 0.75, 1.95, 1.02, 0.03, 'steel'); s.disc(0.98, 0.95, 0.27, 0.24, 'enamelBlack'); s.rect(2.05, 0.4, 2.5, 0.46, 'pine'); s.rect(2.1, 0, 2.14, 0.4, 'pine'); s.rect(2.4, 0, 2.44, 0.4, 'pine'); s.disc(2.28, 0.6, 0.13, 0.14, 'featherBrown'); s.disc(2.28, 0.8, 0.09, 0.09, 'featherBrown'); } },
  showTools: { w: 2.6, h: 2, free: true, draw: (s) => { for (let i = 0; i < 4; i++) { s.rect(0.2 + i * 0.22, 0.4, 0.24 + i * 0.22, 1.35, 'pine'); s.disc(0.22 + i * 0.22, 0.24, 0.09, 0.2, 'steel'); } for (let i = 0; i < 3; i++) s.round(1.15 + i * 0.3, 0, 1.4 + i * 0.3, 0.26, 'steel'); for (let i = 0; i < 2; i++) s.round(1.3 + i * 0.3, 0.27, 1.55 + i * 0.3, 0.53, 'steel'); s.round(2.15, 0, 2.5, 0.42, 'iron'); s.rect(2.12, 0.42, 2.53, 0.5, 'iron'); s.ring(1.7, 1.0, 0.16, 0.07, 'sacking'); } },
} satisfies Record<string, Picture>;

export type PictureId = keyof typeof PICTURES;
export const PICTURE_IDS = Object.keys(PICTURES) as PictureId[];
export const pictureOf = (id: PictureId): Picture => PICTURES[id];

/** sRGB of a colour times its cover: worked out in light, so that the edges mix without a bright or dark seam. */
const covered = (v: number, a: number): number => {
  const l = srgbToLinear(Math.max(0, Math.min(255, v))) * a;
  return 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
};

/** One picture as bytes, bottom row first (as WebGL wants it); the colour is multiplied by its cover, 0 where nothing is painted. */
export function paintPicture(id: PictureId): Uint8Array {
  const p = pictureOf(id);
  const s = new Sheet(p.w, p.h, 1914 + PICTURE_IDS.indexOf(id) * 7919);
  p.draw(s);
  const out = new Uint8Array(s.px.length);
  for (let k = 0; k < out.length; k += 4) {
    const a = s.px[k + 3];
    for (let q = 0; q < 3; q++) out[k + q] = a >= 1 ? Math.max(0, Math.min(255, Math.round(s.px[k + q]))) : Math.round(covered(s.px[k + q], a));
    out[k + 3] = Math.round(s.px[k + 3] * 255);
  }
  return out;
}

/** The array texture. The pictures are painted between frames after the start (about half a second in all); until then the rooms are bare boards. */
export function createRoomPictures(): THREE.DataArrayTexture {
  const layer = PICTURE_PX * PICTURE_PX * 4;
  const data = new Uint8Array(layer * PICTURE_IDS.length);
  const tex = new THREE.DataArrayTexture(data, PICTURE_PX, PICTURE_PX, PICTURE_IDS.length);
  tex.name = 'room-pictures';
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  // Until a picture is painted its solid parts are plain board and what stands free is not there yet.
  for (let i = 0; i < PICTURE_IDS.length; i++) if (!pictureOf(PICTURE_IDS[i]).free) new Uint32Array(data.buffer, i * layer, layer / 4).fill(0xff36424c);
  let gone = false;
  tex.addEventListener?.('dispose', () => (gone = true));
  function* paintAll(): Steps<void> {
    for (let i = 0; i < PICTURE_IDS.length && !gone; i++) {
      data.set(paintPicture(PICTURE_IDS[i]), i * layer);
      yield;
    }
  }
  void finishInSlices(paintAll()).then(() => {
    tex.userData.painted = true;
    if (!gone) tex.needsUpdate = true;
  });
  return tex;
}
