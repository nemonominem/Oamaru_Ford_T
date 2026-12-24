import { HillVilla, VILLA_DEPTHS } from './hillStreet';
import { P3, box, extrude, ring, sheet, solid, taper } from './houseSolids';

// U-071: one villa of the hill street as solid parts, from its row in HILL_VILLAS. Plain numbers, no three.js.
// Frame: x across the front as seen from the road (right is +), y up from the main floor (0), z towards the road, main front wall at z 0.
// One storey to the road, two to the garden: the lower floor is LOWER_M down and opens under the back verandah.
// The house is built with its wing on the right; a wing on the left is the same house mirrored.
//
// Forms: HISTORY.md H-085 (villa) and photographs of the house the 'red-roof' villa follows. Measures not in H-085 are read off those
// photographs by eye against a 2 m door, so they are right to about 10%.

export type VillaRole = 'wall' | 'roof' | 'trim' | 'accent' | 'frieze' | 'door' | 'glass' | 'brick' | 'pot' | 'stone' | 'deck' | 'curtain';

export interface VillaPart {
  role: VillaRole;
  tris: P3[];
  /** True: a few centimetres across (balusters, dentils, fretwork, glazing bars). Not drawn from far away. */
  fine: boolean;
}

/** Floor to top of the wall, m, and from the main floor down to the lower one. */
export const STUD_M = 3.3;
export const LOWER_M = 3.1;
/** The main floor stands this far above the ground at the front steps. */
export const FLOOR_ABOVE_FRONT_M = 0.75;
const EAVE = 0.45;
const ROOF_TAN = Math.tan((33 * Math.PI) / 180);
const BALUSTRADE_M = 0.92;

/** A straight wall in plan, (x, z) from a to b, named left to right as somebody standing outside sees it. */
interface Wall {
  a: [number, number];
  b: [number, number];
}

export interface VillaGround {
  /** Lowest ground under the front verandah and the bay, below the main floor (negative). */
  front: number;
  /** Lowest ground under the whole house and its garden verandah (negative). */
  back: number;
}

export function villaParts(v: HillVilla, ground: VillaGround): VillaPart[] {
  const parts: VillaPart[] = [];
  const mirror = v.wingW > 0 && v.wing === 'left';
  const add = (role: VillaRole, tris: P3[], fine = false) => {
    // Mirroring turns a triangle inside out, so its last two corners change places.
    const own = mirror ? tris.map((_, i) => tris[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]).map(([x, y, z]): P3 => [-x, y, z]) : tris;
    parts.push({ role, tris: own, fine });
  };
  const D = VILLA_DEPTHS;
  const half = v.w / 2;
  const back = -D.body;
  const deckBack = back - D.backVerandah;
  const wingX0 = half - v.wingW; // the wing's inner wall; equals half when there is no wing
  const hasWing = v.wingW > 0;
  const wingMid = half - v.wingW / 2;

  // --- helpers -------------------------------------------------------------------------------------------
  /** A box on a wall: `u` along it from its middle, y its middle height, standing from `o0` to `o1` proud of it. */
  const onWall = (w: Wall, u: number, y: number, su: number, sy: number, o0: number, o1: number): P3[] => {
    const dx = w.b[0] - w.a[0];
    const dz = w.b[1] - w.a[1];
    const len = Math.hypot(dx, dz);
    const [tx, tz] = [dx / len, dz / len];
    const [nx, nz] = [-tz, tx];
    const at = (s: number, o: number): [number, number] => [(w.a[0] + w.b[0]) / 2 + tx * s + nx * o, (w.a[1] + w.b[1]) / 2 + tz * s + nz * o];
    const plan = [at(u - su / 2, o0), at(u + su / 2, o0), at(u + su / 2, o1), at(u - su / 2, o1)];
    return taper(plan, y - sy / 2, plan, y + sy / 2);
  };
  /** A straight timber between two points, `across` wide on the flat and `deep` high. */
  const timber = (p: P3, q: P3, across: number, deep: number): P3[] => {
    const len = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
    const nx = (-(q[2] - p[2]) / len) * (across / 2);
    const nz = ((q[0] - p[0]) / len) * (across / 2);
    const corners = [p, q].flatMap(([x, y, z]): P3[] => [[x - nx, y - deep / 2, z - nz], [x + nx, y - deep / 2, z + nz], [x + nx, y + deep / 2, z + nz], [x - nx, y + deep / 2, z - nz]]);
    return solid(corners, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
  };
  /** A balustrade between two floor points: top and bottom rail and turned balusters. Works on a stair too. */
  const balustrade = (p: P3, q: P3) => {
    const up = (at: P3, h: number): P3 => [at[0], at[1] + h, at[2]];
    add('trim', timber(up(p, BALUSTRADE_M), up(q, BALUSTRADE_M), 0.1, 0.07));
    add('trim', timber(up(p, 0.12), up(q, 0.12), 0.07, 0.07));
    const n = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.16));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const [x, y, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      const [y0, y1, y2, y3] = [y + 0.14, y + 0.34, y + 0.62, y + 0.9];
      add('trim', taper(ring(x, z, 0.022, 4), y0, ring(x, z, 0.044, 4), y1), true);
      add('trim', taper(ring(x, z, 0.044, 4), y1, ring(x, z, 0.02, 4), y2), true);
      add('trim', taper(ring(x, z, 0.02, 4), y2, ring(x, z, 0.03, 4), y3), true);
    }
  };
  /** A verandah post with its cap, and a curved fretwork bracket on each side that has a neighbour. */
  const post = (x: number, z: number, y0: number, top: number, left: boolean, right: boolean) => {
    add('trim', box(x, (y0 + top) / 2, z, 0.12, top - y0, 0.12));
    add('trim', box(x, y0 + 0.12, z, 0.17, 0.24, 0.17), true);
    add('trim', box(x, top - 0.52, z, 0.18, 0.06, 0.18), true);
    const r = 0.5;
    const curve = (t: number) => top - r + Math.sqrt(Math.max(0, r * r - (r - t) * (r - t)));
    for (const s of [left ? -1 : 0, right ? 1 : 0]) {
      if (!s) continue;
      for (let k = 0; k < 5; k++) {
        const [t0, t1] = [(r * k) / 5, (r * (k + 1)) / 5];
        const rib = (t: number) => Math.min(top, curve(t) + 0.1);
        add('trim', extrude([[x + s * t0, curve(t0)], [x + s * t1, curve(t1)], [x + s * t1, rib(t1)], [x + s * t0, rib(t0)]], 'z', z - 0.02, z + 0.02));
      }
    }
  };
  const casing = (w: Wall, u: number, y0: number, su: number, sy: number) => {
    // Moulded architrave: two boards each side, a cap on top.
    const t = 0.15;
    for (const s of [-1, 1]) {
      add('trim', onWall(w, u + s * (su / 2 + t / 2), y0 + sy / 2, t, sy, -0.02, 0.06));
      add('trim', onWall(w, u + s * (su / 2 + t - 0.03), y0 + sy / 2, 0.05, sy, 0.05, 0.09), true);
    }
    add('trim', onWall(w, u, y0 + sy + 0.09, su + 2 * t + 0.06, 0.18, -0.02, 0.09));
  };
  /** A double-hung sash: dark glass, a meeting rail, one bar up the middle, and lace in the lower half. */
  const sash = (w: Wall, u: number, y0: number, su: number, sy: number, cased = true) => {
    if (cased) {
      casing(w, u, y0, su, sy);
      add('trim', onWall(w, u, y0 - 0.05, su + 0.42, 0.1, -0.02, 0.14));
    }
    add('glass', onWall(w, u, y0 + sy / 2, su, sy, -0.02, 0.015));
    add('curtain', onWall(w, u, y0 + sy * 0.25, su - 0.1, sy * 0.5 - 0.06, -0.02, 0.02));
    for (const s of [-1, 1]) add('trim', onWall(w, u + s * (su / 2 - 0.025), y0 + sy / 2, 0.05, sy, 0, 0.04));
    for (const y of [y0 + 0.04, y0 + sy / 2, y0 + sy - 0.03]) add('trim', onWall(w, u, y, su, 0.06, 0, 0.045));
    add('trim', onWall(w, u, y0 + sy * 0.75, 0.03, sy * 0.5, 0, 0.035), true);
  };
  /** The front door: four panels under a light. */
  const frontDoor = (w: Wall, u: number) => {
    casing(w, u, 0, 1, 2.68);
    add('door', onWall(w, u, 1.05, 1, 2.1, -0.02, 0.02));
    for (const px of [-0.23, 0.23]) {
      add('door', onWall(w, u + px, 0.55, 0.32, 0.7, 0.02, 0.045), true);
      add('door', onWall(w, u + px, 1.5, 0.32, 0.85, 0.02, 0.045), true);
    }
    add('trim', onWall(w, u, 2.15, 1, 0.1, -0.02, 0.06));
    add('glass', onWall(w, u, 2.44, 1, 0.48, -0.02, 0.015));
  };
  /** A pair of glazed doors under a light, on the garden verandahs. */
  const gardenDoors = (w: Wall, u: number, y0: number) => {
    casing(w, u, y0, 1.15, 2.6);
    add('glass', onWall(w, u, y0 + 2.37, 1.15, 0.46, -0.02, 0.015));
    add('trim', onWall(w, u, y0 + 2.12, 1.15, 0.09, -0.02, 0.06));
    for (const s of [-1, 1]) {
      const c = u + s * 0.288;
      add('trim', onWall(w, c, y0 + 1.04, 0.56, 2.08, -0.02, 0.02));
      add('glass', onWall(w, c, y0 + 1.42, 0.3, 1.0, 0, 0.03));
      add('trim', onWall(w, c, y0 + 0.45, 0.3, 0.55, 0.02, 0.04), true);
    }
  };
  /** Under the eaves of a wall: the frieze board, a fascia line and a row of brackets. */
  const cornice = (w: Wall, y: number) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    add('frieze', onWall(w, 0, y - 0.2, len, 0.4, -0.02, 0.025));
    add('accent', onWall(w, 0, y - 0.43, len, 0.06, -0.02, 0.045));
    const n = Math.max(2, Math.round(len / 0.6));
    for (let i = 0; i < n; i++) add('trim', onWall(w, ((i + 0.5) / n - 0.5) * len, y - 0.11, 0.09, 0.2, 0, 0.3), true);
  };

  // --- walls ---------------------------------------------------------------------------------------------
  const front: Wall = { a: [-half, 0], b: [wingX0, 0] };
  const sideFront = hasWing ? D.verandah : 0;
  const right: Wall = { a: [half, sideFront], b: [half, back] };
  const left: Wall = { a: [-half, back], b: [-half, 0] };
  const rear: Wall = { a: [half, back], b: [-half, back] };
  // Main body, boarded right down to the lower floor; stone below that, and under the front rooms into the bank.
  add('wall', box(0, (STUD_M - LOWER_M) / 2, back / 2, v.w, STUD_M + LOWER_M, D.body));
  const stoneFoot = Math.min(ground.back - 0.4, -LOWER_M - 0.3);
  add('stone', box(0, (stoneFoot - LOWER_M) / 2, back / 2, v.w + 0.1, -LOWER_M - stoneFoot, D.body + 0.1));
  if (hasWing) add('wall', box(wingMid, (STUD_M + ground.front - 0.3) / 2, D.verandah / 2, v.wingW, STUD_M - ground.front + 0.3, D.verandah));
  // Corner boards.
  const corners: [number, number][] = [[-half, 0], [-half, back], [half, back], [half, sideFront]];
  if (hasWing) corners.push([wingX0, D.verandah]);
  for (const [x, z] of corners) {
    const foot = z === back ? -LOWER_M : ground.front - 0.3;
    add('trim', box(x, (STUD_M + foot) / 2, z, 0.16, STUD_M - foot, 0.16));
  }

  // --- roof ----------------------------------------------------------------------------------------------
  // All eaves are at one height. A hip runs along the street over the front rooms; two hips run back from it with a gutter
  // between them, over the garden verandah; the wing's gable comes forward from the first.
  const rw = half + EAVE;
  const frontDepth = 5.6;
  const rise = (frontDepth / 2 + EAVE / 2 + 0.1) * ROOF_TAN;
  const ridgeZ = (EAVE - frontDepth) / 2;
  {
    const run = rise / ROOF_TAN;
    add('roof', solid(
      [[-rw, STUD_M, ridgeZ - run], [rw, STUD_M, ridgeZ - run], [rw, STUD_M, ridgeZ + run], [-rw, STUD_M, ridgeZ + run], [-rw + run, STUD_M + rise, ridgeZ], [rw - run, STUD_M + rise, ridgeZ]],
      [[0, 1, 2, 3], [3, 2, 5, 4], [1, 0, 4, 5], [0, 3, 4], [2, 1, 5]]
    ));
  }
  const eaveBack = deckBack - EAVE;
  for (const s of [-1, 1]) {
    // Outer edge at the eave, inner edge at the gutter in the middle.
    const [x0, x1] = s < 0 ? [-rw, 0] : [0, rw];
    const run = (x1 - x0) / 2;
    const h = Math.min(run * ROOF_TAN, rise - 0.03);
    const xm = (x0 + x1) / 2;
    add('roof', solid(
      [[x0, STUD_M, eaveBack], [x1, STUD_M, eaveBack], [x1, STUD_M, ridgeZ], [x0, STUD_M, ridgeZ], [xm, STUD_M + h, eaveBack + run], [xm, STUD_M + h, ridgeZ]],
      [[0, 1, 2, 3], [0, 1, 4], [1, 2, 5, 4], [3, 0, 4, 5], [2, 3, 5]]
    ));
  }
  // Gutters and fascia round the eaves, a little under the sheets.
  const gutter = (p: [number, number], q: [number, number]) => {
    add('trim', timber([p[0], STUD_M - 0.01, p[1]], [q[0], STUD_M - 0.01, q[1]], 0.13, 0.11));
    add('accent', timber([p[0], STUD_M - 0.12, p[1]], [q[0], STUD_M - 0.12, q[1]], 0.06, 0.12));
  };
  const frontEave = ridgeZ + rise / ROOF_TAN;
  gutter([-rw, frontEave], [hasWing ? wingX0 - EAVE : rw, frontEave]);
  gutter([-rw, eaveBack], [-rw, frontEave]);
  gutter([rw, eaveBack], [rw, hasWing ? D.verandah : frontEave]);
  gutter([-rw, eaveBack], [rw, eaveBack]);
  add('trim', box(-half - 0.07, (STUD_M - LOWER_M) / 2 - 0.1, back + 0.5, 0.08, STUD_M + LOWER_M - 0.3, 0.08), true);

  if (hasWing) {
    // The wing's gable: roof over the wing back into the front hip, boarded gable end, bargeboards, finial and pendant.
    const gz = D.verandah;
    const reach = v.wingW / 2 + EAVE;
    const gRise = rise - 0.02;
    const tan = gRise / reach;
    const top: [number, number] = [wingMid, STUD_M + gRise];
    const over = 0.4;
    add('roof', extrude([[wingMid - reach, STUD_M], [wingMid + reach, STUD_M], top], 'z', ridgeZ, 0));
    for (const s of [-1, 1]) add('roof', sheet(top, [wingMid + s * reach, STUD_M], 'z', 0, gz + over));
    add('wall', extrude([[wingMid - v.wingW / 2, STUD_M - 0.01], [wingMid + v.wingW / 2, STUD_M - 0.01], [wingMid + v.wingW / 2, STUD_M + EAVE * tan - 0.07], [wingMid, STUD_M + gRise - 0.07], [wingMid - v.wingW / 2, STUD_M + EAVE * tan - 0.07]], 'z', 0, gz));
    gutter([wingX0 - EAVE, frontEave], [wingX0 - EAVE, gz + over - 0.05]);
    const bz = gz + over;
    const slope = Math.hypot(reach, gRise);
    const nLobes = 9;
    for (const s of [-1, 1]) {
      const at = (t: number): [number, number] => [wingMid + s * reach * t, STUD_M + gRise * (1 - t)];
      add('accent', sheet([top[0], top[1] + 0.05], [at(1)[0], at(1)[1] + 0.05], 'z', bz - 0.02, bz + 0.03, 0.2));
      // A thin pale line on the board's top edge: the roof's rolled edge.
      add('roof', sheet([top[0], top[1] + 0.09], [at(1)[0], at(1)[1] + 0.09], 'z', bz - 0.05, bz + 0.05, 0.05));
      if (v.gable !== 'scalloped') continue;
      for (let i = 0; i < nLobes; i++) {
        // Each scallop is a hanging half-round, long and short in turn.
        const c = at((i + 0.75) / (nLobes + 0.6));
        const w = (slope / (nLobes + 0.6)) * 0.5;
        const drop = i % 2 ? 0.2 : 0.34;
        const dir: [number, number] = [(s * reach) / slope, -gRise / slope];
        const outline: [number, number][] = [];
        for (let k = 0; k <= 5; k++) {
          const a = (k / 5) * Math.PI;
          outline.push([c[0] + dir[0] * Math.cos(a) * w, c[1] - 0.12 + dir[1] * Math.cos(a) * w - Math.sin(a) * drop]);
        }
        add('accent', extrude(outline, 'z', bz - 0.01, bz + 0.02), true);
      }
      const foot = at(0.955);
      const disc = Array.from({ length: 10 }, (_, k): [number, number] => [foot[0] + Math.cos((k / 10) * 2 * Math.PI) * 0.19, foot[1] - 0.16 + Math.sin((k / 10) * 2 * Math.PI) * 0.19]);
      add('accent', extrude(disc, 'z', bz - 0.02, bz + 0.05));
    }
    const fz = bz + 0.01;
    const fy = top[1];
    add('accent', box(wingMid, fy - 0.12, fz, 0.13, 0.75, 0.13));
    add('accent', taper(ring(wingMid, fz, 0.09, 6), fy + 0.25, ring(wingMid, fz, 0.06, 6), fy + 0.36));
    add('accent', taper(ring(wingMid, fz, 0.1, 6), fy + 0.36, ring(wingMid, fz, 0.07, 6), fy + 0.48));
    add('accent', taper(ring(wingMid, fz, 0.055, 6), fy + 0.48, ring(wingMid, fz, 0.008, 6), fy + 0.95));
    add('accent', taper(ring(wingMid, fz, 0.02, 6), fy - 0.72, ring(wingMid, fz, 0.08, 6), fy - 0.5));
    cornice({ a: [wingX0, 0], b: [wingX0, D.verandah] }, STUD_M);

    const face: Wall = { a: [wingX0, gz], b: [half, gz] };
    if (v.bay === 'flat') for (const u of [-0.72, 0.72]) sash(face, u, 0.7, 0.95, 1.95);
    else {
      // The bay: a panelled base, a sill, three sashes between pilasters, a dentilled cornice and a hood that sweeps up to the wall.
      const plan = (grow: number): [number, number][] => [
        [wingMid - 1.45 - grow, gz - 0.05],
        [wingMid + 1.45 + grow, gz - 0.05],
        [wingMid + 0.78 + grow * 0.55, gz + D.bay + grow],
        [wingMid - 0.78 - grow * 0.55, gz + D.bay + grow],
      ];
      const [y0, y1] = [0.62, 2.62];
      add('trim', taper(plan(0.02), ground.front - 0.3, plan(0.02), y0));
      add('trim', taper(plan(0.13), y0 - 0.05, plan(0.13), y0 + 0.05));
      add('trim', taper(plan(0), y0, plan(0), y1 + 0.4));
      add('trim', taper(plan(0.07), y1 + 0.12, plan(0.07), y1 + 0.2), true);
      add('trim', taper(plan(0.12), y1 + 0.38, plan(0.24), y1 + 0.52));
      add('accent', taper(plan(0.26), y1 + 0.52, plan(0.26), y1 + 0.57));
      const p = plan(0);
      const faces: Wall[] = [{ a: p[0], b: p[3] }, { a: p[3], b: p[2] }, { a: p[2], b: p[1] }];
      for (const f of faces) {
        const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
        sash(f, 0, y0 + 0.08, len - 0.36, y1 - y0 - 0.1, false);
        for (const s of [-1, 1]) add('trim', onWall(f, s * (len / 2 - 0.09), (y0 + y1) / 2, 0.15, y1 - y0, 0, 0.05));
        for (const s of [-1, 1]) add('trim', onWall(f, s * (len / 2 - 0.09), y1 - 0.06, 0.2, 0.09, 0, 0.09), true);
        add('trim', onWall(f, 0, y0 - 0.55, len - 0.4, 0.5, 0.02, 0.05), true);
        const n = Math.round(len / 0.15);
        for (let i = 0; i < n; i++) add('trim', onWall(f, ((i + 0.5) / n - 0.5) * len, y1 + 0.31, 0.07, 0.12, 0, 0.11), true);
      }
      // The hood: concave, so steep near the wall and flat at the edge.
      const hood = (t: number): [number, number][] => plan(0.26).map(([x, z]): [number, number] => [wingMid + (x - wingMid) * (1 - t * 0.68), gz - 0.05 + (z - gz + 0.05) * (1 - t)]);
      const steps: [number, number][] = [[0, 0], [0.4, 0.1], [0.7, 0.27], [0.98, 0.62]];
      for (let i = 0; i < 3; i++) add('roof', taper(hood(steps[i][0]), y1 + 0.57 + steps[i][1], hood(steps[i + 1][0]), y1 + 0.57 + steps[i + 1][1]));
    }
  }

  // --- the front: verandah, door, window, steps ----------------------------------------------------------
  const vEdge = D.verandah;
  const vx0 = -half;
  const vx1 = wingX0;
  const doorX = hasWing ? wingX0 - 0.95 : 0;
  const u = (x: number) => x - (front.a[0] + front.b[0]) / 2;
  cornice(front, STUD_M);
  frontDoor(front, u(doorX));
  if (hasWing) sash(front, u((vx0 + doorX - 0.6) / 2), 0.55, 1.15, 2.1);
  else for (const s of [-1, 1]) sash(front, u(s * half * 0.58), 0.55, 1.1, 2.1);
  add('deck', box((vx0 + vx1) / 2, -0.06, vEdge / 2, vx1 - vx0, 0.12, vEdge));
  add('trim', box((vx0 + vx1) / 2, -0.1, vEdge + 0.02, vx1 - vx0, 0.2, 0.05));
  add('wall', box((vx0 + vx1) / 2, (ground.front - 0.3 - 0.12) / 2, vEdge / 2, vx1 - vx0 - 0.06, -0.12 - ground.front + 0.3, vEdge - 0.06));
  // Its iron roof starts under the frieze and runs down to a gutter over a deep beam.
  const vTop = 2.84;
  const vLow = 2.56;
  add('roof', sheet([0, vTop], [vEdge + 0.22, vLow], 'x', vx0 - 0.12, vx1 + (hasWing ? 0 : 0.12), 0.05));
  add('trim', box((vx0 + vx1) / 2, vLow - 0.03, vEdge + 0.24, vx1 - vx0 + 0.2, 0.13, 0.13));
  const beamLow = 2.3;
  add('trim', box((vx0 + vx1) / 2, (beamLow + vLow) / 2, vEdge - 0.08, vx1 - vx0, vLow - beamLow, 0.09));
  add('trim', extrude([[0, beamLow], [vEdge - 0.08, beamLow], [vEdge - 0.08, vLow - 0.04], [0, vTop - 0.05]], 'x', vx0 + 0.02, vx0 + 0.08));
  if (!hasWing) add('trim', extrude([[0, beamLow], [vEdge - 0.08, beamLow], [vEdge - 0.08, vLow - 0.04], [0, vTop - 0.05]], 'x', vx1 - 0.08, vx1 - 0.02));
  const pz = vEdge - 0.08;
  const gate: [number, number] = [doorX - 0.75, Math.min(doorX + 0.75, vx1 - 0.07)];
  const postXs = hasWing ? [vx0 + 0.07, (vx0 + gate[0]) / 2, gate[0], vx1 - 0.07] : [vx0 + 0.07, gate[0], gate[1], vx1 - 0.07];
  postXs.forEach((x, i) => post(x, pz, 0, beamLow, i > 0, i < postXs.length - 1));
  balustrade([vx0 + 0.07, 0, pz], [gate[0], 0, pz]);
  balustrade([vx0 + 0.07, 0, 0], [vx0 + 0.07, 0, pz]);
  if (!hasWing) {
    balustrade([gate[1], 0, pz], [vx1 - 0.07, 0, pz]);
    balustrade([vx1 - 0.07, 0, 0], [vx1 - 0.07, 0, pz]);
  }
  /** Steps down from a floor edge, solid to the ground, with a sloping balustrade and a newel post each side. */
  const steps = (x: number, wide: number, floor: number, edgeZ: number, dir: 1 | -1, groundY: number) => {
    const n = Math.max(1, Math.ceil((floor - groundY) / 0.18));
    const riser = (floor - groundY) / n;
    for (let i = 1; i < n; i++) {
      const y = floor - i * riser;
      add('deck', box(x, (y + groundY - 0.4) / 2, edgeZ + dir * (i * 0.29 - 0.145), wide, y - groundY + 0.4, 0.29));
    }
    const run = n * 0.29;
    for (const s of [-1, 1]) {
      const sx = x + s * (wide / 2 - 0.06);
      if (n > 2) balustrade([sx, floor - 0.04, edgeZ - dir * 0.02], [sx, groundY + 0.05, edgeZ + dir * run]);
      if (n > 2) {
        add('trim', box(sx, groundY + 0.4, edgeZ + dir * run, 0.13, 1.4, 0.13));
        add('trim', taper(ring(sx, edgeZ + dir * run, 0.05, 6), groundY + 1.1, ring(sx, edgeZ + dir * run, 0.085, 6), groundY + 1.18));
        add('trim', taper(ring(sx, edgeZ + dir * run, 0.085, 6), groundY + 1.18, ring(sx, edgeZ + dir * run, 0.03, 6), groundY + 1.29));
      }
    }
  };
  steps((gate[0] + gate[1]) / 2, gate[1] - gate[0], 0, vEdge + 0.045, 1, -FLOOR_ABOVE_FRONT_M);

  // --- the garden side: two storeys under one roof --------------------------------------------------------
  const deckMid = (back + deckBack) / 2;
  const bz = deckBack + 0.08;
  add('deck', box(0, -0.06, deckMid, v.w, 0.12, D.backVerandah));
  add('trim', box(0, -0.17, bz, v.w, 0.34, 0.12));
  for (const s of [-1, 1]) add('trim', box(s * (half - 0.05), -0.17, deckMid, 0.1, 0.34, D.backVerandah - 0.1));
  add('deck', box(0, -LOWER_M - 0.06, deckMid, v.w, 0.12, D.backVerandah));
  add('stone', box(0, (stoneFoot - LOWER_M - 0.12) / 2, deckMid - 0.02, v.w - 0.05, -LOWER_M - 0.12 - stoneFoot, D.backVerandah - 0.05));
  add('trim', box(0, STUD_M - 0.03, deckMid, v.w, 0.04, D.backVerandah)); // the boarded ceiling
  // The beam under the eave, with the same frieze and brackets as the walls.
  const eaveWall: Wall = { a: [half, bz], b: [-half, bz] };
  add('trim', box(0, STUD_M - 0.3, bz, v.w, 0.6, 0.1));
  const nBr = Math.round(v.w / 0.6);
  for (let i = 0; i < nBr; i++) add('trim', onWall(eaveWall, ((i + 0.5) / nBr - 0.5) * v.w, STUD_M - 0.13, 0.09, 0.22, 0.04, 0.38), true);
  for (const s of [-1, 1]) add('trim', box(s * (half - 0.05), STUD_M - 0.3, deckMid, 0.1, 0.6, D.backVerandah - 0.1));
  const backPosts = [-half + 0.08, -half / 3, half / 3, half - 0.08];
  backPosts.forEach((x, i) => {
    post(x, bz, 0, STUD_M - 0.6, i > 0, i < 3);
    post(x, bz, -LOWER_M, -0.34, i > 0, i < 3);
    if (i > 0) balustrade([backPosts[i - 1], 0, bz], [x, 0, bz]);
  });
  for (const s of [-1, 1]) balustrade([s * (half - 0.08), 0, back], [s * (half - 0.08), 0, bz]);
  // From the garden, left to right: a sash and two pairs of doors above; a sash and two pairs of doors below.
  const third = v.w / 3;
  sash(rear, -third, 0.6, 1.15, 2.05);
  for (const at of [0, third]) gardenDoors(rear, at, 0);
  sash(rear, -third, -LOWER_M + 0.7, 1.05, 1.7);
  for (const at of [0, third]) gardenDoors(rear, at, -LOWER_M);
  const gardenY = Math.min(-LOWER_M - 0.2, ground.back);
  steps(third * -0.5, 1.8, -LOWER_M, deckBack - 0.02, -1, gardenY);

  // --- the sides -----------------------------------------------------------------------------------------
  cornice(left, STUD_M);
  cornice({ a: [half, sideFront], b: [half, back] }, STUD_M);
  for (const w of [left, { a: [half, 0], b: [half, back] } as Wall]) {
    for (const at of [-2.3, 1.2]) sash(w, at, 0.75, 0.95, 1.85);
  }
  sash(left, -2.9, -LOWER_M + 0.95, 0.85, 1.3);

  // --- chimneys: brick, corbelled, with a row of clay pots -------------------------------------------------
  for (const [i, c] of villaChimneys(v).entries()) {
    const cx = mirror ? -c.x : c.x;
    const wide = i === 0 ? 1.35 : 0.8;
    add('brick', box(cx, (STUD_M + c.top) / 2 - 0.1, c.z, wide, c.top - STUD_M - 0.2, 0.62));
    add('brick', box(cx, c.top - 0.24, c.z, wide + 0.12, 0.12, 0.74));
    add('brick', box(cx, c.top - 0.1, c.z, wide + 0.2, 0.16, 0.82));
    const pots = i === 0 ? 4 : 2;
    for (let p = 0; p < pots; p++) {
      const px = cx + ((p + 0.5) / pots - 0.5) * wide;
      add('pot', taper(ring(px, c.z, 0.14, 8), c.top - 0.04, ring(px, c.z, 0.11, 8), c.top + 0.34));
    }
  }
  return parts;
}

/** Where a villa's chimneys stand and end, in its own frame (after mirroring): the first is the big one behind the valley. */
export function villaChimneys(v: HillVilla): { x: number; z: number; top: number }[] {
  const s = v.wingW > 0 && v.wing === 'left' ? -1 : 1;
  const inner = v.wingW > 0 ? v.w / 2 - v.wingW - 0.5 : 1.6;
  return [
    { x: s * inner, z: -4.1, top: STUD_M + 3.1 },
    { x: s * (-v.w / 2 + 2.2), z: -6.4, top: STUD_M + 2.7 },
  ];
}
