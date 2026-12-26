// The lettering of the stores (C-196): every name of the rows on one picture, see-through but for the letters. Letters raised in the stone
// are drawn as stone: a face a little paler than the wall, light on their upper edges and shade under them. Painted ones are dark and worn.
import * as THREE from 'three';

export interface Lettering {
  text: string;
  style: 'raised' | 'painted';
  /** How much higher the middle stands than the ends, as a share of the height. */
  bow: number;
  /** Size on the wall, m. */
  w: number;
  h: number;
}
export interface LetterCell { u0: number; u1: number; v0: number; v1: number }

const WIDE = 1024;
const GAP = 6;
const PX_PER_M = 100;
const keyOf = (l: Lettering) => `${l.style}|${l.text}|${l.bow}|${(l.w / l.h).toFixed(2)}`;

/** Rows of cells, the highest first. */
function pack(list: readonly Lettering[]): { cells: Map<string, { x: number; y: number; w: number; h: number; l: Lettering }>; high: number } {
  const cells = new Map<string, { x: number; y: number; w: number; h: number; l: Lettering }>();
  for (const l of list) {
    if (cells.has(keyOf(l))) continue;
    const scale = Math.min(PX_PER_M, (WIDE - 2 * GAP) / l.w);
    cells.set(keyOf(l), { x: 0, y: 0, w: Math.round(l.w * scale), h: Math.round(l.h * scale), l });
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
  const chord = w - cap * (rise > 1 ? 1.5 : 0.3);
  const r = rise > 1 ? (chord * chord) / (8 * rise) + rise / 2 : 0;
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
    } else put(0, 0, 'rgba(40,31,24,0.84)');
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
    write(ctx, c.x, c.y, c.w, c.h, c.l);
    // Rain has taken some of the paint, and a little of the stone.
    ctx.globalCompositeOperation = 'destination-out';
    const n = (c.w * c.h) / (c.l.style === 'painted' ? 260 : 900);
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
