// The one picture of Searle's bus (U-077): fare boards, canvas, pleated leather, planks and paint, each in its own cell (pictureSheet.ts).
// The boards' lettering is what the plate shows; the canvas's seams and folds, the leather's pleats and the grain are how such things
// are made, not read off it.
import { STUFFS, blots, crease, grain, grey, line, pictureSheet, stitches, type Cell, type Draw } from './pictureSheet';

export type CellName = 'board' | 'roof' | 'curtain' | 'leather' | 'roll' | 'guard' | 'flap' | 'wood' | 'paint' | 'plain';
const CELLS: Record<CellName, Cell> = {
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

const DRAW: Record<CellName, Draw> = {
  ...STUFFS,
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
};

export const { intoCell, paint: paintBusPicture } = pictureSheet(1024, CELLS, DRAW);
