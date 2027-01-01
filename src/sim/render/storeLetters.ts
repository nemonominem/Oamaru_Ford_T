// The lettering of the stores (C-196): every name of the rows on one picture, see-through but for the letters. Letters raised in the stone
// are drawn as stone: a face a little paler than the wall, light on their upper edges and shade under them. Painted ones are dark and worn,
// shaded ones gilt with a black block shade to the right and below, as on the National Bank (REF-078; that the paint was gold is a guess).
// Carving in low relief (capitals, fans over windows, the cartouche of the Harbour Board) is drawn the same way, one cell a motif.
import * as THREE from 'three';
import type { Motif } from '../frontMeasures';
import type { LetterStyle } from '../fronts/kit';
import { WORM, wormPicture } from './reliefPicture';

/** An inscription: lines across the middle, then names below each other with a rank before some. Places as shares of the slab. */
export interface SlabLines {
  head: readonly string[];
  names: readonly (readonly [rank: string, name: string])[];
  first: number;
  step: number;
  namesFrom: number;
  capital: number;
}
export interface Lettering {
  text: string;
  /** `gilt`: many lines cut into a slab and gilded (the Troopers' Memorial), with `lines`. */
  style: LetterStyle | 'gilt';
  lines?: SlabLines;
  /** Points to a metre, where small letters are read from close by. */
  pxPerM?: number;
  /** Carving instead of letters. */
  motif?: Motif;
  /** How much higher the middle stands than the ends, as a share of the height. */
  bow: number;
  /** The middle of each letter as a share of `w`; the letters then fill `w` and `h` from edge to edge. */
  set?: readonly number[];
  /** Size on the wall, m. */
  w: number;
  h: number;
}
export interface LetterCell { u0: number; u1: number; v0: number; v1: number }

const WIDE = 1024;
const GAP = 6;
const PX_PER_M = 100;
/** Worn dark paint on stone. */
const PAINT = 'rgba(40,31,24,0.84)';
const keyOf = (l: Lettering) => l.motif ?? `${l.style}|${l.text}|${l.bow}|${(l.w / l.h).toFixed(2)}${l.set ? `|${l.set.join()}` : ''}`;

type Pen = CanvasRenderingContext2D;
/** Leaf with its foot at 0, 0 and its tip `long` away, `turn` from upright; its midrib is left open. */
function blade(c: Pen, x: number, y: number, long: number, wide: number, turn: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * wide * 0.05, 0);
    c.quadraticCurveTo(s * wide * 0.75, -long * 0.45, s * wide * 0.05, -long);
    c.closePath();
    c.fill();
  }
  c.restore();
}
/** A line that winds in from a radius r round x, y. */
function volute(c: Pen, x: number, y: number, r: number, side: 1 | -1, line: number): void {
  c.lineWidth = line;
  c.beginPath();
  for (let k = 0; k <= 24; k++) {
    const [a, q] = [Math.PI / 2 - side * (k / 24) * Math.PI * 3, r * (1 - (k / 24) * 0.8)];
    c.lineTo(x + Math.cos(a) * q, y - Math.sin(a) * q);
  }
  c.stroke();
}
const disc = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};
/** Each motif: size of its cell, points, and how it is drawn there. `deep`: how far its shade falls, points. */
const CARVED: Record<Motif, { size: [w: number, h: number]; deep: number; /** Cut into the stone, not standing out of it. */ sunk?: true; draw?: (c: Pen, w: number, h: number) => void }> = {
  // Two rows of leaves, a scroll under each corner of the slab, a flower between them, as on the Harbour Board's piers.
  capital: { size: [128, 96], deep: 5, draw: (c, w, h) => {
    for (const u of [0.32, 0.68]) blade(c, w * u, h * 0.97, h * 0.72, w * 0.2, 0);
    for (const [u, t] of [[0.17, -0.12], [0.5, 0], [0.83, 0.12]]) blade(c, w * u, h * 0.98, h * 0.48, w * 0.24, t);
    volute(c, w * 0.14, h * 0.22, h * 0.16, -1, 6);
    volute(c, w * 0.86, h * 0.22, h * 0.16, 1, 6);
    disc(c, w * 0.5, h * 0.14, h * 0.1);
  } },
  // A shield of leaves in a ring, a spray and running scrolls on each side.
  cartouche: { size: [320, 122], deep: 5, draw: (c, w, h) => {
    c.lineWidth = 7;
    c.beginPath();
    c.arc(w / 2, h * 0.48, h * 0.4, Math.PI * -0.3, Math.PI * 1.3);
    c.stroke();
    for (const t of [-1.9, -1.25, -0.6, 0, 0.6, 1.25, 1.9]) blade(c, w / 2, h * 0.62, h * 0.38, h * 0.15, t);
    for (const s of [-1, 1] as const) {
      blade(c, w / 2 + s * w * 0.12, h * 0.42, h * 0.42, h * 0.17, s * 0.6);
      volute(c, w / 2 + s * w * 0.21, h * 0.6, h * 0.17, s, 6);
      volute(c, w / 2 + s * w * 0.33, h * 0.72, h * 0.13, s === 1 ? -1 : 1, 5);
      volute(c, w / 2 + s * w * 0.42, h * 0.82, h * 0.09, s, 4);
    }
  } },
  // A flower in a half round of petals, over the pairs of windows of Smith's store.
  fan: { size: [200, 100], deep: 4, draw: (c, w, h) => {
    const [x, y] = [w / 2, h * 0.62];
    for (let k = 0; k < 12; k++) blade(c, x + Math.sin((k * Math.PI) / 6) * h * 0.13, y - Math.cos((k * Math.PI) / 6) * h * 0.13, h * 0.2, h * 0.14, (k * Math.PI) / 6);
    disc(c, x, y, h * 0.09);
    for (const t of [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25]) blade(c, x + Math.sin(t) * h * 0.38, y - Math.cos(t) * h * 0.36, h * 0.22, h * 0.2, t);
    for (const s of [-1, 1] as const) volute(c, x + s * w * 0.32, h * 0.8, h * 0.13, s, 5);
  } },
  drops: { size: [56, 100], deep: 4, draw: (c, w, h) => {
    for (const v of [0.12, 0.34, 0.56, 0.78]) c.fillRect(w * 0.12, h * v, w * 0.3, h * 0.12), c.fillRect(w * 0.58, h * v, w * 0.3, h * 0.12);
  } },
  // The ribs of an acanthus leaf.
  leaf: { size: [100, 100], deep: 4, draw: (c, w, h) => {
    blade(c, w / 2, h, h * 0.94, w * 0.2, 0);
    for (const s of [-1, 1]) for (const [t, l] of [[0.32, 0.82], [0.72, 0.6]]) blade(c, w * (0.5 + s * 0.06), h, h * l, w * 0.17, s * t);
  } },
  // Worm-eaten: winding ridges between deep grooves, computed from numbers (reliefPicture.ts). Stones take a piece of it, in metres.
  worm: { size: [WORM.w, WORM.h], deep: 0 },
  'deep worm': { size: [WORM.w, WORM.h], deep: 0 },
  // A face picked with the point: ridges between small hollows.
  pits: { size: [96, 64], deep: 2, sunk: true, draw: (c, w, h) => {
    let seed = 11;
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.ellipse(w * ((i + 0.3 + dice() * 0.5) / 9), h * ((j + 0.3 + dice() * 0.5) / 6), w * 0.035, h * 0.05, dice() * 3, 0, Math.PI * 2);
      c.fill();
    }
  } },
};
function carve(ctx: Pen, x: number, y: number, w: number, h: number, motif: Motif): void {
  const { deep, sunk, draw } = CARVED[motif];
  const layers = sunk
    ? [[1, 'rgba(255,250,234,0.9)'], [0, 'rgba(84,70,50,0.8)']] as const
    : [[1, 'rgba(48,38,27,0.45)'], [0.6, 'rgba(48,38,27,0.7)'], [-0.25, 'rgba(255,250,234,0.95)'], [0, '#d8cdb4']] as const;
  for (const [by, colour] of layers) {
    ctx.save();
    ctx.translate(x + deep * by * 0.5, y + deep * by);
    ctx.fillStyle = ctx.strokeStyle = colour;
    draw?.(ctx, w, h);
    ctx.restore();
  }
}

/** Rows of cells, the highest first. */
function pack(list: readonly Lettering[]): { cells: Map<string, { x: number; y: number; w: number; h: number; l: Lettering }>; high: number } {
  const cells = new Map<string, { x: number; y: number; w: number; h: number; l: Lettering }>();
  for (const l of list) {
    if (cells.has(keyOf(l))) continue;
    const scale = Math.min(l.pxPerM ?? PX_PER_M, (WIDE - 2 * GAP) / l.w);
    const [w, h] = l.motif ? CARVED[l.motif].size : [Math.round(l.w * scale), Math.round(l.h * scale)];
    cells.set(keyOf(l), { x: 0, y: 0, w, h, l });
  }
  let [x, y, row] = [GAP, GAP, 0];
  for (const c of [...cells.values()].sort((a, b) => b.h - a.h)) {
    if (x + c.w + GAP > WIDE) [x, y, row] = [GAP, y + row + GAP, 0];
    [c.x, c.y] = [x, y];
    x += c.w + GAP;
    row = Math.max(row, c.h);
  }
  return { cells, high: y + row + GAP };
}

/** Letters cut into dark stone and gilded: capitals and small capitals, their upper edge in the shade of the cut. */
function writeSlab(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: SlabLines): void {
  const cap = h * t.step * t.capital;
  const line = (text: string, i: number, at: number, anchor: 'middle' | 'start' | 'end') => {
    // Small capitals: the first letter of a word is full height, the others four fifths.
    const runs = [...text.matchAll(/[A-Z0-9.\-& ]+|[a-z]+/g)].map(([run]) => ({ run: run.toUpperCase(), size: (/[a-z]/.test(run) ? 0.8 : 1) * (cap / 0.72) }));
    const font = (size: number) => { ctx.font = `bold ${size}px Georgia, "Times New Roman", serif`; };
    const wide = runs.map(({ run, size }) => (font(size), ctx.measureText(run).width));
    const sum = wide.reduce((a, b) => a + b, 0);
    const fit = Math.min(1, (w * 0.94) / sum);
    ctx.save();
    ctx.translate(x + w * at - (anchor === 'middle' ? 0.5 : anchor === 'end' ? 1 : 0) * sum * fit, y + h * (t.first + i * t.step) + cap / 2);
    ctx.scale(fit, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const [dy, colour] of [[-0.09, 'rgb(12,12,10)'], [0, '#c39a4e']] as const) {
      let from = 0;
      runs.forEach(({ run, size }, k) => {
        font(size);
        ctx.fillStyle = colour;
        ctx.fillText(run, from, dy * cap);
        from += wide[k];
      });
    }
    ctx.restore();
  };
  t.head.forEach((text, i) => line(text, i, 0.5, 'middle'));
  t.names.forEach(([rank, name], k) => {
    if (rank) line(rank, t.head.length + k, t.namesFrom - 0.03, 'end');
    line(name, t.head.length + k, t.namesFrom, 'start');
  });
}

/** How far letters of a given face are drawn out sideways so that the first and the last, standing where they were read, end at the edges of the line. */
export const setStretch = (ink: readonly number[], w: number, set: readonly number[]): number => (w * (set[0] + 1 - set[set.length - 1]) * 2) / (ink[0] + ink[ink.length - 1]);

/** A line whose letters were read off a photograph one by one: each stands in its place, whatever face the player's machine has. */
function writeSet(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, l: Lettering, set: readonly number[]): void {
  ctx.font = `bold ${h / 0.72}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const letters = [...l.text];
  const ink = letters.map((c) => ctx.measureText(c)).map((m) => ({ left: -m.actualBoundingBoxLeft, wide: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent }));
  const stretch = setStretch(ink.map((i) => i.wide), w, set);
  // Flat letters give the height; round ones stand a little over it in any face.
  const high = h / Math.min(...ink.map((i) => i.up));
  ctx.fillStyle = PAINT;
  letters.forEach((c, i) => {
    ctx.save();
    ctx.translate(x + w * set[i], y + h);
    ctx.scale(stretch, high);
    ctx.fillText(c, -ink[i].left - ink[i].wide / 2, 0);
    ctx.restore();
  });
}

/** One line of letters across a cell, on a line that rises to the middle by `bow`. */
function write(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, l: Lettering): void {
  const rise = l.bow * h;
  const cap = (h - rise) * (l.style === 'raised' ? 0.84 : 0.8);
  // Capitals of this face are 0.72 of its size.
  const size = cap / 0.72;
  ctx.font = `bold ${size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  const letters = [...l.text];
  const wide = letters.map((c) => ctx.measureText(c).width);
  const sum = wide.reduce((a, b) => a + b, 0);
  // A bowed line is an arc over a chord that leaves room for the first and the last letter, which lean outward.
  const circle = (c: number) => (rise > 1 ? (c * c) / (8 * rise) + rise / 2 : 0);
  let chord = w - cap * (rise > 1 ? 1.5 : 0.3);
  // On an arc near a half round the last letters lie on their sides: their whole height goes to the width.
  if (rise > 1) for (let i = 0; i < 4; i++) chord = w - cap * Math.max(1.5, 2 * Math.min(1, chord / 2 / circle(chord)));
  const r = circle(chord);
  const room = r ? 2 * r * Math.asin(Math.min(1, chord / 2 / r)) : chord;
  const stretch = Math.min(1.15, room / sum);
  const space = Math.min(cap * 0.3, Math.max(0, (room - sum * stretch) / Math.max(1, letters.length - 1)));
  const total = sum * stretch + space * (letters.length - 1);
  const base = y + h - (h - rise - cap) / 2;
  let at = -total / 2;
  letters.forEach((c, i) => {
    const mid = at + (wide[i] * stretch) / 2;
    at += wide[i] * stretch + space;
    ctx.save();
    if (r) {
      const a = mid / r;
      ctx.translate(x + w / 2 + r * Math.sin(a), base - rise + r * (1 - Math.cos(a)));
      ctx.rotate(a);
    } else ctx.translate(x + w / 2 + mid, base);
    ctx.scale(stretch, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const put = (dx: number, dy: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.fillText(c, dx * cap, dy * cap);
    };
    if (l.style === 'raised') {
      for (const [d, a] of [[0.15, 0.36], [0.11, 0.55], [0.07, 0.8]] as const) put(d * 0.7, d, `rgba(48,38,27,${a})`);
      put(-0.03, -0.035, 'rgba(255,250,234,0.95)');
      put(0, 0, '#d8cdb4');
    } else if (l.style === 'shaded') {
      for (let d = 0.08; d > 0; d -= 0.02) put(d, d, 'rgb(34,28,24)');
      put(0, 0, '#a8854a');
    } else put(0, 0, PAINT);
    ctx.restore();
  });
}

/** No canvas in Node: null, and the cells all the same. */
export function letterAtlas(list: readonly Lettering[]): { map: THREE.CanvasTexture | null; cell: (l: Lettering) => LetterCell } {
  const { cells, high } = pack(list);
  const cell = (l: Lettering): LetterCell => {
    const c = cells.get(keyOf(l));
    if (!c) throw new Error(`no lettering '${l.text}'`);
    return { u0: c.x / WIDE, u1: (c.x + c.w) / WIDE, v0: 1 - (c.y + c.h) / high, v1: 1 - c.y / high };
  };
  if (typeof document === 'undefined') return { map: null, cell };
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, high];
  const ctx = canvas.getContext('2d')!;
  let seed = 7;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const c of cells.values()) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x, c.y, c.w, c.h);
    ctx.clip();
    if (c.l.motif === 'worm' || c.l.motif === 'deep worm') {
      const picture = ctx.createImageData(WORM.w, WORM.h);
      picture.data.set(wormPicture(c.l.motif === 'deep worm'));
      ctx.putImageData(picture, c.x, c.y);
      ctx.restore();
      continue;
    }
    if (c.l.style === 'gilt') {
      if (c.l.lines) writeSlab(ctx, c.x, c.y, c.w, c.h, c.l.lines);
      ctx.restore();
      continue;
    }
    if (c.l.motif) carve(ctx, c.x, c.y, c.w, c.h, c.l.motif);
    else if (c.l.set) writeSet(ctx, c.x, c.y, c.w, c.h, c.l, c.l.set);
    else write(ctx, c.x, c.y, c.w, c.h, c.l);
    // Rain has taken some of the paint, and a little of the stone.
    ctx.globalCompositeOperation = 'destination-out';
    const n = (c.w * c.h) / ({ painted: 260, raised: 900, shaded: 600 }[c.l.style]);
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.4 * dice()})`;
      ctx.fillRect(c.x + dice() * c.w, c.y + dice() * c.h, 1 + dice() * 7, 1 + dice() * 1.2);
    }
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.name = 'store-letters';
  return { map, cell };
}
