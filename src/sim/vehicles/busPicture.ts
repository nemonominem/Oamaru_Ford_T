// The one picture of Searle's bus (U-077): fare boards, canvas, pleated leather, planks and paint, each in its own cell, drawn at load.
// All but the boards are in greys: a part's own colour multiplies them, so one cell serves any colour. The boards' lettering is
// what the plate shows; the canvas's seams and folds, the leather's pleats and the grain are how such things are made, not read off it.
import * as THREE from 'three';

export type CellName = 'board' | 'roof' | 'curtain' | 'leather' | 'roll' | 'guard' | 'flap' | 'wood' | 'paint' | 'plain';
const SIZE = 1024;
/** x, y, width, height in pixels from the top left. */
const CELLS: Record<CellName, readonly [number, number, number, number]> = {
  board: [0, 0, 1024, 128],
  roof: [0, 128, 512, 320],
  curtain: [512, 128, 512, 320],
  leather: [0, 448, 512, 192],
  roll: [512, 448, 256, 192],
  guard: [768, 448, 192, 192],
  plain: [960, 448, 64, 192],
  wood: [0, 640, 512, 256],
  flap: [0, 896, 512, 128],
  paint: [512, 640, 512, 384],
};

/** Moves a part's uv (u across, v down, both 0 to 1) into its cell. `turn` lays the cell's width along v. */
export function intoCell(g: THREE.BufferGeometry, cell: CellName, turn = false): void {
  const [x, y, w, h] = CELLS[cell];
  const uv = g.attributes.uv;
  const inset = 2;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = [uv.getX(i), uv.getY(i)].map((k) => Math.min(1, Math.max(0, k)));
    const [u, v] = turn ? [b, a] : [a, b];
    uv.setXY(i, (x + inset + u * (w - 2 * inset)) / SIZE, 1 - (y + inset + v * (h - 2 * inset)) / SIZE);
  }
}

type Pen = CanvasRenderingContext2D;
type Draw = (g: Pen, w: number, h: number, rnd: () => number) => void;

const line = (g: Pen, style: string, width: number, points: readonly (readonly [number, number])[]) => {
  g.strokeStyle = style;
  g.lineWidth = width;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Soft blots: water stains, worn places. */
function blots(g: Pen, w: number, h: number, rnd: () => number, n: number, dark: number, size: number) {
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
function grain(g: Pen, w: number, h: number, rnd: () => number, n: number, a: number, long = 1) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = grey(rnd() < 0.5 ? 30 : 255, a * rnd());
    g.fillRect(rnd() * w, rnd() * h, long * (0.5 + rnd()), 1);
  }
}
/** A crease in cloth: a shaded valley with a lit ridge beside it. Many faint strokes, so that neither has an edge. */
function crease(g: Pen, x0: number, y0: number, x1: number, y1: number, width: number, a: number) {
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
const stitches = (g: Pen, x0: number, y0: number, x1: number, y1: number) => {
  g.setLineDash([4, 3]);
  line(g, grey(70, 0.7), 1.2, [[x0, y0], [x1, y1]]);
  g.setLineDash([]);
};

const DRAW: Record<CellName, Draw> = {
  board: (g) => {
    g.fillStyle = '#1b1d1c';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = g.strokeStyle = '#e3dcc6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const write = (text: string, x: number, y: number, size: number, width: number) => {
      g.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
      g.fillText(text, x, y, width);
    };
    write('SOUTH HILL', 112, 40, 40, 170);
    write('3D.', 112, 90, 44, 80);
    write('POST OFFICE.', 480, 44, 68, 460);
    write('THAMES ST SECTION   3D.', 480, 102, 32, 440);
    write('NORTH ROAD', 880, 40, 40, 190);
    write('6D.', 880, 90, 48, 90);
    g.fillRect(221, 8, 3, 112);
    g.fillRect(741, 8, 3, 112);
  },
  // u from edge to edge of the roof, v from its front to its back.
  roof: (g, w, h, rnd) => {
    g.fillStyle = grey(226);
    g.fillRect(0, 0, w, h);
    blots(g, w, h, rnd, 46, 0.28, 60);
    for (let i = 1; i < 5; i++) {
      crease(g, 0, (h * i) / 5, w, (h * i) / 5, 6, 0.45); // the hoops show through
      for (let k = 0; k < 9; k++) crease(g, w * rnd(), (h * i) / 5, w * rnd(), (h * i) / 5 + (rnd() - 0.5) * 50, 4, 0.2);
    }
    for (const x of [w / 3, (2 * w) / 3]) {
      line(g, grey(80, 0.5), 1.5, [[x, 0], [x, h]]);
      stitches(g, x + 4, 0, x + 4, h);
    }
    grain(g, w, h, rnd, 5000, 0.12, 2);
  },
  // u along the curtain, v from the roof down. The folds are in the shape; here is only the soft light and shade of the smaller
  // ones between them: they start at the hem, run all the way down and wander a little.
  curtain: (g, w, h, rnd) => {
    g.fillStyle = grey(218);
    g.fillRect(0, 0, w, h);
    const waves = [5, 8, 13, 24].map((n) => ({ n: n + rnd() * 2, at: rnd() * 7, drift: (rnd() - 0.5) * 2.6, much: Math.sqrt(5 / n) }));
    const [across, down] = [2, 8];
    for (let y = 0; y < h; y += down) {
      const v = y / h;
      const slack = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.12)); // pulled flat at the hem and by the buttons
      for (let x = 0; x < w; x += across) {
        let light = 0;
        for (const k of waves) light += k.much * Math.sin((x / w) * k.n * Math.PI * 2 + k.at + k.drift * Math.sin(v * 2.6 + k.at));
        g.fillStyle = light > 0 ? grey(255, 0.13 * light * slack) : grey(70, -0.11 * light * slack);
        g.fillRect(x, y, across, down);
      }
    }
    blots(g, w, h, rnd, 14, 0.05, 90);
    const foot = g.createLinearGradient(0, h * 0.7, 0, h);
    foot.addColorStop(0, grey(80, 0));
    foot.addColorStop(1, grey(70, 0.2));
    g.fillStyle = foot;
    g.fillRect(0, 0, w, h);
    line(g, grey(70, 0.5), 1.5, [[0, h - 16], [w, h - 16]]);
    stitches(g, 0, h - 13, w, h - 13);
    for (const x of [9, w - 9]) stitches(g, x, 0, x, h);
    // Turn-buttons along the foot.
    for (let x = 30; x < w; x += 64) {
      g.fillStyle = grey(45, 0.95);
      g.beginPath();
      g.arc(x, h - 8, 3.4, 0, 7);
      g.fill();
    }
    grain(g, w, h, rnd, 4200, 0.1, 2);
  },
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
  // u along the storm flap, v down it: cloth folded up on itself lies in slanting pleats above a straight hem.
  flap: (g, w, h, rnd) => {
    g.fillStyle = grey(222);
    g.fillRect(0, 0, w, h);
    const pleat = w / 5;
    for (let i = -1; i < 6; i++) {
      const x = (i + 0.2 * rnd()) * pleat;
      for (let k = 0; k < 14; k++) line(g, grey(35, 0.035), 2 + k * 2.6, [[x + pleat * 0.95 - k, 4], [x + pleat * 0.12 - k, h - 24]]); // the shaded side of a pleat
      crease(g, x + pleat * 0.95, 2, x + pleat * 0.1, h - 22, 3, 0.3);
      crease(g, x + pleat * 0.98, h * 0.16, x + pleat * 1.3, h * 0.6, 4, 0.2);
    }
    line(g, grey(60, 0.55), 1.6, [[0, h - 20], [w, h - 20]]);
    stitches(g, 0, h - 15, w, h - 15);
    blots(g, w, h, rnd, 16, 0.2, 40);
    grain(g, w, h, rnd, 1200, 0.12, 2);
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
};

/** The picture as a canvas. The same every time: its chance numbers start from one seed. */
export function paintBusPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  let seed = 1914;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const name of Object.keys(CELLS) as CellName[]) {
    const [x, y, w, h] = CELLS[name];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    DRAW[name](g, w, h, rnd);
    g.restore();
  }
  return c;
}
