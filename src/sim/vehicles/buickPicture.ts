// The one picture of the Buick Model 25 (C-198): the body's side with its mouldings, the radiator, the bonnet's louvres, cloth, leather
// and paint, each in its own cell (pictureSheet.ts). Lines that lie on a panel are painted here, with the light and shade of a raised
// moulding, so they cost no triangles; their places come from the table.
import { BUICK } from './buickTable';
import { STUFFS, blots, crease, grain, grey, line, pictureSheet, stitches, type Cell, type Draw, type Pen } from './pictureSheet';

const CELLS = {
  side: [0, 0, 1024, 256],
  radiator: [0, 256, 256, 256],
  leather: [256, 256, 512, 192],
  badge: [768, 256, 64, 64],
  plain: [832, 256, 64, 64],
  louvres: [768, 320, 256, 192],
  ribs: [896, 256, 128, 64],
  roll: [256, 448, 512, 64],
  hood: [0, 512, 512, 256],
  cloth: [512, 512, 512, 192],
  veneer: [0, 768, 512, 256],
  paint: [512, 704, 512, 320],
} satisfies Record<string, Cell>;
export type BuickCell = keyof typeof CELLS;

/** Length along the body's outline from the screen, for a place along its side; the side cell's u is this over the whole. */
const alongPlan = (() => {
  const at = [0];
  const { plan } = BUICK;
  for (let i = 1; i < plan.length; i++) at.push(at[i - 1] + Math.hypot(plan[i][0] - plan[i - 1][0], plan[i][1] - plan[i - 1][1]));
  const whole = at[at.length - 1];
  return (z: number) => {
    const i = Math.max(1, plan.findIndex(([pz]) => pz <= z));
    const t = (plan[i - 1][0] - z) / (plan[i - 1][0] - plan[i][0]);
    return (at[i - 1] + t * (at[i] - at[i - 1])) / whole;
  };
})();

const side: Draw = (g, w, h, rnd) => {
  STUFFS.paint(g, w, h, rnd);
  const down = (y: number) => ((BUICK.rail - y) / (BUICK.rail - BUICK.sill)) * h;
  const r = 34;
  for (const door of Object.values(BUICK.doors)) {
    const [x0, x1] = [alongPlan(door.front) * w, alongPlan(door.rear) * w];
    const [y0, y1] = [down(door.top), down(door.bottom)];
    const cut = (door.cutRear / (door.front - door.rear)) * (x1 - x0);
    const trace = (dx: number, dy: number) => {
      g.beginPath();
      g.moveTo(x0 + dx, y0 + dy);
      g.lineTo(x0 + dx, y1 - r + dy);
      g.quadraticCurveTo(x0 + dx, y1 + dy, x0 + r + dx, y1 + dy);
      g.lineTo(x1 - cut - r * 0.7 + dx, y1 + dy);
      // The rear door gives way to the mudguard: its lower corner is cut off.
      if (cut) {
        g.quadraticCurveTo(x1 - cut + dx, y1 + dy, x1 - cut * 0.8 + dx, y1 - 16 + dy);
        g.lineTo(x1 - 8 + dx, y1 - cut * 1.15 + dy);
        g.quadraticCurveTo(x1 + dx, y1 - cut * 1.3 + dy, x1 + dx, y1 - cut * 1.6 + dy);
      } else g.quadraticCurveTo(x1 + dx, y1 + dy, x1 + dx, y1 - r + dy);
      g.lineTo(x1 + dx, y0 + dy);
      g.closePath();
    };
    for (const [dx, dy, style, width] of [[1.6, 2.2, grey(20, 0.55), 6], [0, 0, grey(26, 0.95), 4.4], [-0.9, -1.2, grey(255, 0.5), 1.2]] as const) {
      g.strokeStyle = style;
      g.lineWidth = width;
      trace(dx, dy);
      g.stroke();
    }
  }
  // Under the rail and along the sill the panel ends in a dark bead.
  for (const y of [4, h - 5]) line(g, grey(22, 0.9), 7, [[0, y], [w, y]]);
};

/** u from the car's right to its left as you face it, v down: a core of small cells behind the maker's name in script. */
const radiator: Draw = (g, w, h) => {
  g.fillStyle = '#121314';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) {
    g.fillStyle = y % 8 ? 'rgba(120,118,110,0.5)' : 'rgba(150,146,134,0.62)';
    g.fillRect(0, y, w, 1.4);
  }
  for (let x = 0; x < w; x += 5) {
    g.fillStyle = 'rgba(12,12,12,0.65)';
    g.fillRect(x, 0, 1.6, h);
  }
  // Drawn as pen strokes: a script letter of a font is not the same on two computers.
  g.save();
  g.translate(w * 0.5, h * 0.56);
  g.rotate(-0.22);
  g.scale(w / 330, w / 330);
  g.lineCap = g.lineJoin = 'round';
  for (const [style, width] of [['#0b0b0b', 13], ['#cdc5ad', 6]] as const) {
    g.strokeStyle = style;
    g.lineWidth = width;
    writeBuick(g);
  }
  g.restore();
};

/** "Buick" as one flowing hand, about 180 wide round its middle. A pen stroke is a start and then curves: two handles and an end each. */
const BUICK_SCRIPT: readonly (readonly number[])[] = [
  [-70, -36, -74, -12, -80, 8, -88, 28], // B: the stem, then the stroke that makes both bowls
  [-92, -26, -78, -48, -36, -50, -38, -28, -40, -10, -62, -4, -70, -4, -44, -8, -36, 6, -42, 18, -50, 32, -76, 32, -90, 24],
  [-26, -4, -32, 14, -34, 28, -22, 26, -12, 24, -4, 8, 0, -4, -6, 14, -6, 28, 6, 24, 12, 20, 16, 8, 20, -4, 14, 14, 14, 28, 24, 25, 32, 22, 36, 12, 40, 6], // u, i
  [27, -20, 27.3, -19.7, 27.6, -19.3, 28, -19], // its dot
  [62, 0, 54, -10, 38, 4, 38, 16, 38, 30, 56, 28, 64, 18], // c
  [84, -40, 78, -14, 72, 6, 66, 28], // k
  [94, -8, 86, 2, 78, 8, 72, 10, 82, 12, 82, 30, 98, 22],
];
function writeBuick(g: Pen): void {
  for (const [x, y, ...curves] of BUICK_SCRIPT) {
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < curves.length; i += 6) g.bezierCurveTo(curves[i], curves[i + 1], curves[i + 2], curves[i + 3], curves[i + 4], curves[i + 5]);
    g.stroke();
  }
}

const louvres: Draw = (g, w, h, rnd) => {
  STUFFS.paint(g, w, h, rnd);
  const { front, back, foot, louvres: l } = BUICK.bonnet;
  const across = (z: number) => ((front[0] - z) / (front[0] - back[0])) * w;
  const down = (y: number) => ((front[2] - y) / (front[2] - foot)) * h;
  const step = (across(l.rear) - across(l.front)) / 6;
  for (let i = 0; i < 6; i++) {
    const x = across(l.front) + (i + 0.5) * step;
    // A slot pressed outwards: lit on its front, open and dark behind.
    const f = g.createLinearGradient(x - step * 0.36, 0, x + step * 0.36, 0);
    f.addColorStop(0, grey(255, 0.5));
    f.addColorStop(0.55, grey(170, 0.4));
    f.addColorStop(0.7, grey(12, 0.95));
    f.addColorStop(1, grey(30, 0.5));
    g.fillStyle = f;
    g.beginPath();
    g.roundRect(x - step * 0.36, down(l.top), step * 0.72, down(l.bottom) - down(l.top), step * 0.3);
    g.fill();
  }
};

const DRAW: Record<BuickCell, Draw> = {
  side, radiator, louvres,
  leather: STUFFS.leather,
  paint: STUFFS.paint,
  plain: STUFFS.plain,
  badge: (g, w, h) => {
    g.fillStyle = '#e6e2d6';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d3f7c';
    g.fillRect(5, 5, w - 10, h - 10);
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-0.7);
    g.scale(w / 220, w / 220);
    g.lineCap = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#e6e2d6';
    writeBuick(g);
    g.restore();
  },
  ribs: (g, w, h) => {
    g.fillStyle = grey(200);
    g.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 6) {
      g.fillStyle = grey(60);
      g.fillRect(0, y, w, 2);
      g.fillStyle = grey(250);
      g.fillRect(0, y + 2, w, 1);
    }
  },
  roll: (g, w, h, rnd) => {
    g.fillStyle = grey(205);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) crease(g, (i + rnd()) * (w / 26), 0, (i + rnd()) * (w / 26), h, 2.5, 0.35);
    blots(g, w, h, rnd, 20, 0.2, 20);
  },
  // The hood, up: u from edge to edge, v from front to back, its bows showing through.
  hood: (g, w, h, rnd) => {
    g.fillStyle = grey(222);
    g.fillRect(0, 0, w, h);
    blots(g, w, h, rnd, 30, 0.16, 60);
    for (const y of [0.24, 0.5, 0.74]) crease(g, 0, h * y, w, h * y, 5, 0.4);
    for (const x of [w * 0.18, w * 0.82]) {
      line(g, grey(80, 0.5), 1.5, [[x, 0], [x, h]]);
      stitches(g, x + 4, 0, x + 4, h);
    }
    grain(g, w, h, rnd, 4000, 0.12, 2);
  },
  // Slack cloth: the bag of the folded hood, the curtain at the back.
  cloth: (g, w, h, rnd) => {
    g.fillStyle = grey(216);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) {
      const x = rnd() * w;
      crease(g, x, h * rnd() * 0.4, x + (rnd() - 0.5) * 90, h * (0.5 + 0.5 * rnd()), 3 + 5 * rnd(), 0.08);
    }
    blots(g, w, h, rnd, 22, 0.1, 50);
    line(g, grey(60, 0.5), 1.5, [[0, h - 14], [w, h - 14]]);
    stitches(g, 0, h - 10, w, h - 10);
    grain(g, w, h, rnd, 3000, 0.12, 2);
  },
  veneer: (g, w, h, rnd) => {
    g.fillStyle = grey(206);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const y = rnd() * h;
      const bow = (rnd() - 0.5) * 26;
      line(g, grey(rnd() < 0.7 ? 50 : 250, 0.08 + 0.12 * rnd()), 0.8 + 1.6 * rnd(), [[0, y], [w * 0.3, y + bow], [w * 0.65, y - bow], [w, y + bow * 0.4]]);
    }
    blots(g, w, h, rnd, 16, 0.14, 60);
  },
};

export const { intoCell, paint: paintBuickPicture } = pictureSheet<BuickCell>(1024, CELLS, DRAW);
