// The one picture of a vehicle's body (U-077): what it is made of, each stuff in its own cell of one canvas, drawn at load.
// Stuffs are in greys: a part's own colour multiplies them, so one cell serves any colour. A vehicle's own picture is a table of cells
// and what is drawn in each (busPicture.ts, buickPicture.ts); the brushes and the stuffs that any vehicle has are here.
import * as THREE from 'three';

export type Pen = CanvasRenderingContext2D;
export type Draw = (g: Pen, w: number, h: number, rnd: () => number) => void;

export const line = (g: Pen, style: string, width: number, points: readonly (readonly [number, number])[]) => {
  g.strokeStyle = style;
  g.lineWidth = width;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
export const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Soft blots: water stains, worn places. */
export function blots(g: Pen, w: number, h: number, rnd: () => number, n: number, dark: number, size: number) {
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rnd() * w, rnd() * h, size * (0.4 + rnd())];
    const f = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    const v = rnd() < 0.6 ? 60 : 255;
    f.addColorStop(0, grey(v, dark * rnd()));
    f.addColorStop(1, grey(v, 0));
    g.fillStyle = f;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}
export function grain(g: Pen, w: number, h: number, rnd: () => number, n: number, a: number, long = 1) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = grey(rnd() < 0.5 ? 30 : 255, a * rnd());
    g.fillRect(rnd() * w, rnd() * h, long * (0.5 + rnd()), 1);
  }
}
/** A crease in cloth: a shaded valley with a lit ridge beside it. Many faint strokes, so that neither has an edge. */
export function crease(g: Pen, x0: number, y0: number, x1: number, y1: number, width: number, a: number) {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const l = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / l, dx / l];
  g.lineCap = 'round';
  for (const [off, v, k] of [[0, 30, 1], [width * 1.6, 255, 0.7]])
    for (let i = 1; i <= 6; i++) {
      const [bx, by] = [nx * (off + width), ny * (off + width)];
      const short = 0.06 * i; // the wide strokes stop before the narrow ones: its ends run out
      line(g, grey(v, (a * k) / 6), (width * 2.4 * i) / 6, [[x0 + dx * short + nx * off, y0 + dy * short + ny * off], [(x0 + x1) / 2 + bx, (y0 + y1) / 2 + by], [x1 - dx * short + nx * off, y1 - dy * short + ny * off]]);
    }
}
export const stitches = (g: Pen, x0: number, y0: number, x1: number, y1: number) => {
  g.setLineDash([4, 3]);
  line(g, grey(70, 0.7), 1.2, [[x0, y0], [x1, y1]]);
  g.setLineDash([]);
};

/** What any vehicle of 1914 may be made of. */
export const STUFFS = {
  // u along the bench in pleats, v round the pad.
  leather: (g, w, h, rnd) => {
    g.fillStyle = grey(190);
    g.fillRect(0, 0, w, h);
    const pleat = w / 12;
    for (let i = 0; i < 12; i++) {
      // A round pleat: light on one shoulder, shade falling away to the next seam, and the seam itself a thin line.
      const f = g.createLinearGradient(i * pleat, 0, (i + 1) * pleat, 0);
      f.addColorStop(0, grey(40, 0.34));
      f.addColorStop(0.12, grey(90, 0.08));
      f.addColorStop(0.38, grey(255, 0.2));
      f.addColorStop(0.7, grey(140, 0.04));
      f.addColorStop(1, grey(40, 0.34));
      g.fillStyle = f;
      g.fillRect(i * pleat, 0, pleat, h);
      line(g, grey(20, 0.6), 1.3, [[i * pleat, 0], [i * pleat, h]]);
    }
    for (let i = 0; i < 60; i++) crease(g, rnd() * w, rnd() * h, rnd() * w * 0.02 + rnd() * w, rnd() * h, 2, 0.07);
    blots(g, w, h, rnd, 40, 0.3, 26);
    grain(g, w, h, rnd, 2600, 0.16);
  },
  // u round the roll, v along it: cloth wound and tied.
  roll: (g, w, h, rnd) => {
    g.fillStyle = grey(222);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const y = rnd() * h;
      crease(g, -10 + rnd() * w * 0.6, y, w * (0.4 + 0.6 * rnd()), y + (rnd() - 0.5) * 22, 3 + 3 * rnd(), 0.36);
    }
    blots(g, w, h, rnd, 24, 0.25, 26);
    grain(g, w, h, rnd, 1600, 0.12, 2);
  },
  // u across the mudguard, v along it: the two raised lines of the plate, dust thrown up between them.
  guard: (g, w, h, rnd) => {
    g.fillStyle = grey(232);
    g.fillRect(0, 0, w, h);
    blots(g, w, h, rnd, 30, 0.14, 34);
    for (const x of [0.3, 0.62]) {
      line(g, grey(20, 0.8), 2.4, [[w * x, 0], [w * x, h]]);
      line(g, grey(255, 0.7), 1.6, [[w * x + 2.4, 0], [w * x + 2.4, h]]);
    }
    grain(g, w, h, rnd, 1400, 0.1, 3);
  },
  plain: (g, w, h) => {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, w, h);
  },
  // Six planks side by side, their grain along u.
  wood: (g, w, h, rnd) => {
    const plank = h / 6;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = grey(178 + rnd() * 46);
      g.fillRect(0, i * plank, w, plank);
      for (let k = 0; k < 26; k++) {
        const y = i * plank + rnd() * plank;
        const bow = (rnd() - 0.5) * 6;
        line(g, grey(rnd() < 0.7 ? 60 : 250, 0.1 + 0.14 * rnd()), 0.8 + rnd(), [[0, y], [w * 0.35, y + bow], [w * 0.7, y - bow], [w, y]]);
      }
      g.fillStyle = grey(24, 0.85);
      g.fillRect(0, i * plank, w, 2.6);
      for (const x of [14, w * 0.5, w - 14]) {
        g.beginPath();
        g.arc(x, (i + 0.5) * plank, 1.8, 0, 7);
        g.fill();
      }
    }
    blots(g, w, h, rnd, 30, 0.3, 46);
  },
  // Brushed coach paint, chalked a little, with rain runs down it.
  paint: (g, w, h, rnd) => {
    g.fillStyle = grey(230);
    g.fillRect(0, 0, w, h);
    blots(g, w, h, rnd, 60, 0.07, 80);
    for (let i = 0; i < 36; i++) {
      const x = rnd() * w;
      const y = rnd() * h * 0.6;
      line(g, grey(rnd() < 0.6 ? 90 : 255, 0.07), 1 + 3 * rnd(), [[x, y], [x + (rnd() - 0.5) * 6, y + h * 0.4 * rnd()]]);
    }
    grain(g, w, h, rnd, 2600, 0.08, 4);
  },
} satisfies Record<string, Draw>;

/** x, y, width, height in pixels from the top left. */
export type Cell = readonly [number, number, number, number];

/** A picture `size` pixels square: `intoCell` moves a part's uv into a cell, `paint` draws them all. */
export function pictureSheet<Name extends string>(size: number, cells: Record<Name, Cell>, draw: Record<Name, Draw>) {
  return {
    /** Moves a part's uv (u across, v down, both 0 to 1) into its cell. `turn` lays the cell's width along v. */
    intoCell(g: THREE.BufferGeometry, cell: Name, turn = false): void {
      const [x, y, w, h] = cells[cell];
      const uv = g.attributes.uv;
      const inset = 2;
      for (let i = 0; i < uv.count; i++) {
        const [a, b] = [uv.getX(i), uv.getY(i)].map((k) => Math.min(1, Math.max(0, k)));
        const [u, v] = turn ? [b, a] : [a, b];
        uv.setXY(i, (x + inset + u * (w - 2 * inset)) / size, 1 - (y + inset + v * (h - 2 * inset)) / size);
      }
    },
    /** The picture as a canvas. The same every time: its chance numbers start from one seed. */
    paint(): HTMLCanvasElement {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d')!;
      let seed = 1914;
      const rnd = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (const name of Object.keys(cells) as Name[]) {
        const [x, y, w, h] = cells[name];
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.translate(x, y);
        draw[name](g, w, h, rnd);
        g.restore();
      }
      return c;
    },
  };
}
