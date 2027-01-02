// Carved ornament of the stone fronts (C-211): capitals, brackets, columns, leaves, shells. Each shape is modelled once from four
// simple things (a leaf, a scroll, a turned body, a moulding), 1 m wide and high and its foot on y 0, its back on z 0, and stands in the
// streets as often as the fronts' tables ask (frontMeasures.ts, part `ornament`), all of one kind in one draw call (repeatByDistance.ts).
// Read off street view pictures of 2025 (Harbour Board Office, H-143); a shape is a row in ORNAMENTS.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DRAW_RULES } from './drawBudget';
import { levelMoulding } from './mouldings';
import { setShadowShape } from './shadowShape';

/** One ready to be placed: no index, position, normal and uv alone. */
const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.attributes.position;
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i) / 4, p.getY(i) / 4]).flat(), 2));
  if (!flat.attributes.lit) flat.setAttribute('lit', new THREE.Float32BufferAttribute(new Array<number>(p.count).fill(1), 1));
  return flat;
};
/** A net of points, rows by columns, joined with round shading. `seen` from +z when columns run to the right and rows up. */
function net(rows: number, cols: number, at: (r: number, c: number) => readonly [number, number, number], lit?: (r: number, c: number) => number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const index: number[] = [];
  const points: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    points.push(...at(r / rows, c / cols));
    const i = r * (cols + 1) + c;
    if (r < rows && c < cols) index.push(i, i + 1, i + cols + 2, i, i + cols + 2, i + cols + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  if (lit) g.setAttribute('lit', new THREE.Float32BufferAttribute(Array.from({ length: (rows + 1) * (cols + 1) }, (_, i) => lit(Math.floor(i / (cols + 1)) / rows, (i % (cols + 1)) / cols)), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * An acanthus leaf: foot at 0, tip `h` up, `w` wide at its widest, lobed on both sides, hollow along its rib. It leans out by `lean` and
 * its tip turns over by `curl`.
 */
function leaf(w: number, h: number, lean: number, curl: number, lobes = 3): THREE.BufferGeometry {
  // Each lobe runs out to a point that looks up, and is cut in again above it.
  const edge: [half: number, up: number, high: number][] = [[0.16, 0, 0]];
  for (let k = 0; k < lobes; k++) {
    const t = (k + 0.5) / lobes;
    const wide = Math.sin(Math.PI * (0.24 + 0.62 * t)) ** 0.8;
    edge.push([wide * 0.36, 0.86 * (k / lobes) + 0.1, 0.86 * (k / lobes) + 0.06], [wide * 0.5, 0.86 * (k / lobes) + 0.34 / lobes + 0.12, 0.86 * (k / lobes) + 0.3 / lobes]);
  }
  edge.push([0.13, 0.86, 0.84], [0, 1, 1]);
  const rows = edge.length - 1;
  return net(rows, 4, (r, s) => {
    const side = s * 2 - 1;
    const [half, up, rib] = edge[Math.round(r * rows)];
    const a = Math.abs(side);
    // The rib lies deep, the leaf swells beside it, its rim falls back.
    const t = a === 1 ? up : a === 0 ? rib : (up + rib) / 2;
    const over = Math.max(0, t - 0.72) / 0.28;
    return [side * half * w, h * (t - 0.14 * over * over), lean * t * t + curl * over + (a === 0.5 ? 0.13 : a === 0 ? 0.05 : 0) * w * (1 - 0.5 * t)];
  }, (r, s) => (s === 0.5 ? 0.5 : s === 0 || s === 1 ? 0.7 : 1) * (0.72 + 0.28 * r));
}
/** A broad leaf of a capital: round lobes, a deep rib, and a tip that rolls over towards the street. */
function acanthus(w: number, h: number, lean: number, roll: number): THREE.BufferGeometry {
  const halves = [0.36, 0.5, 0.41, 0.49, 0.38, 0.43, 0.4, 0.32, 0.2];
  const rows = halves.length - 1;
  const from = 5 / rows;
  return net(rows, 4, (t, s) => {
    const side = s * 2 - 1;
    const a = Math.abs(side);
    const over = Math.max(0, (t - from) / (1 - from)) * 2.5;
    // Lobes hang a little below the rib they grow from.
    const y = (t <= from ? t * (h - roll) / from : h - roll) + roll * Math.sin(over) - 0.05 * h * a * a;
    return [side * halves[Math.round(t * rows)] * w, y, lean * t + roll * (1 - Math.cos(over)) + (a === 0.5 ? 0.16 : a === 0 ? 0.07 : 0) * w];
  }, (t, s) => (s === 0.5 ? 0.62 : s === 0 || s === 1 ? 0.62 : 1) * (t > from ? 1 - 0.3 * (t - from) / (1 - from) : 0.7 + 0.3 * (t / from)));
}
/** A leaf of a rich capital: cut ribs side by side, and a head that swells forward and rolls over, its fringe hanging free (Star and Garter). `roll`: radius of the head. */
function frond(w: number, h: number, lean: number, roll: number, ribs = 4): THREE.BufferGeometry[] {
  const cut = (s: number): boolean => Math.round(s * ribs * 2) % 2 === 0;
  const neck = h - roll;
  const stem: [half: number, up: number][] = [[0.3, 0], [0.47, 0.48], [0.35, 0.62], [0.45, 1]];
  // Over the head, down its far side and back under it to the stem: half width, height and depth from the middle of the roll.
  const head: [half: number, y: number, z: number][] = [[0.45, 0, -1], [0.49, 0.8, -0.6], [0.51, 0.95, 0.35], [0.5, 0.1, 1.05], [0.42, -0.75, 0.7], [0.36, -0.55, -0.9]];
  return [
    net(3, ribs * 2, (t, s) => {
      const [half, up] = stem[Math.round(t * 3)];
      const side = s * 2 - 1;
      return [side * half * w, up * neck - 0.06 * h * side * side * up, lean * up * up + (cut(s) ? 0 : 0.045) - 0.05 * side * side];
    }, (t, s) => (cut(s) ? 0.5 : 1) * (0.75 + 0.2 * t)),
    net(5, ribs * 2, (t, s) => {
      const [half, y, z] = head[Math.round(t * 5)];
      const side = 1 - s * 2;
      const r = roll * (cut(s) ? 0.86 : 1.08) * (1 - 0.2 * side * side);
      return [side * half * w, neck + y * r - 0.06 * h * side * side, lean + roll + z * r - 0.05 * side * side];
    }, (t, s) => (cut(s) ? 0.6 : 1) * [0.8, 1, 1, 1, 0.55, 0.35][Math.round(t * 5)]),
  ];
}
/** A slab over a plan that is open at the wall, stepped by `line`: height, and how far it lies inside the plan as a share of it. From the left round the front to the right. */
function planned(plan: readonly (readonly [x: number, z: number])[], line: readonly (readonly [y: number, share: number])[], light = 1): THREE.BufferGeometry {
  const [n, m] = [plan.length - 1, line.length - 1];
  return net(m, n, (t, s) => { const [y, k] = line[Math.round(t * m)]; const [x, z] = plan[Math.round(s * n)]; return [x * k, y, z * k]; }, () => light).toNonIndexed();
}
/** A rounded cord along a line of points in the plane of the wall, `thick` at its start and `end` of that at its end. */
function cord(points: readonly (readonly [number, number])[], thick: number, end: number, high: number, z = 0): THREE.BufferGeometry {
  const n = points.length - 1;
  return net(n, 2, (t, s) => {
    const i = Math.round(t * n);
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n, i + 1)]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const half = (thick / 2) * (1 - (1 - end) * t) * (s * 2 - 1);
    const [nx, ny] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
    return [points[i][0] + nx * half, points[i][1] + ny * half, z + (s === 0.5 ? high : 0)];
  }, (_, s) => (s === 0.5 ? 1 : 0.5));
}
/** Points of a scroll that winds in round x, y from radius r. `from`: where it begins, turns; `side` 1 winds with the clock. */
function spiral(x: number, y: number, r: number, side: 1 | -1, from: number, turns = 1.6, steps = 16): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, k) => {
    const [a, q] = [Math.PI * 2 * (from - (side * turns * k) / steps), r * (1 - 0.82 * (k / steps))];
    return [x + Math.cos(a) * q, y + Math.sin(a) * q];
  });
}
/** A line that leaves `from` towards `mid` and bends to `to`. */
const swing = (from: readonly [number, number], mid: readonly [number, number], to: readonly [number, number], steps = 6): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, k) => { const t = k / steps; return [0, 1].map((c) => (1 - t) ** 2 * from[c] + 2 * t * (1 - t) * mid[c] + t * t * to[c]) as [number, number]; });
/** Outline of Dalgety's crest from its middle outwards, in heights of the piece, read off the straightened photograph. */
const CREST_BACK: readonly (readonly [x: number, y: number])[] = [[0, 0.9], [0.5, 0.885], [0.58, 0.78], [0.7, 0.7], [0.82, 0.61], [0.92, 0.49], [1.08, 0.46], [1.2, 0.49], [1.32, 0.52], [1.42, 0.44], [1.52, 0.42], [1.69, 0.38], [1.76, 0.25], [1.9, 0.17], [1.97, 0.03]];
/** Half of a round body before the wall: radii and heights. */
const turned = (outline: readonly (readonly [r: number, y: number])[], sides = 10): THREE.BufferGeometry =>
  new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), sides, -Math.PI / 2, Math.PI);
const knob = (x: number, y: number, z: number, r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(x, y, z);
const move = (g: THREE.BufferGeometry, x: number, y: number, z = 0, turn = 0): THREE.BufferGeometry => g.rotateZ(turn).translate(x, y, z);
/** A leaf that stands free has a back. */
const both = (g: THREE.BufferGeometry, thick: number): THREE.BufferGeometry[] => {
  const back = g.clone();
  const at = back.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, -thick - at.getZ(i) * 0.6);
  back.setIndex(Array.from(back.index!.array).reverse());
  back.computeVertexNormals();
  return [g, back];
};

/** A ring standing upright, open in the middle, with its front at 1 and its back at 0. */
function openRing(sides: number): THREE.BufferGeometry[] {
  const [inner, outer] = [0.29, 0.5];
  const tube = (r: number, inside: boolean): THREE.BufferGeometry => net(sides, 1, (t, s) => { const a = t * Math.PI * 2 * (inside ? 1 : -1); return [Math.cos(a) * r, 0.5 + Math.sin(a) * r, s]; }, () => (inside ? 0.7 : 0.8));
  const face = (z: number, turned: boolean): THREE.BufferGeometry => { const g = new THREE.RingGeometry(inner, outer, sides); return (turned ? g.rotateY(Math.PI) : g).translate(0, 0.5, z); };
  return [face(1, false), face(0, true), tube(inner, true), tube(outer, false)];
}
/** Seven petals round a foot, like a shell. */
const shell = (r: number, high: number, n: number, spread: number): THREE.BufferGeometry[] =>
  Array.from({ length: n }, (_, k) => {
    const t = (k / (n - 1)) * 2 - 1;
    return move(net(4, 2, (v, s) => {
      const side = s * 2 - 1;
      return [side * r * (1.5 / n) * spread * (0.25 + 0.75 * Math.sin(v * Math.PI * 0.62)) * (v === 1 ? 0.45 : 1), v * r * (1 - 0.18 * Math.abs(t)), (side === 0 ? high : high * 0.25) * Math.sin(Math.PI * (0.15 + 0.7 * v))];
    }, (v, s) => (s === 0.5 ? 1 : 0.48) * (0.6 + 0.4 * v)), 0, 0, 0, -t * spread);
  });

/** The body of a slope, 2.3 heights long: high against the pier, its back swings down in a hollow to a small round end. */
function slopeBody(e: 1 | -1, n: number): THREE.BufferGeometry[] {
  const back = (t: number): number => (t < 0.28 ? 0.8 + 0.2 * Math.sin((t / 0.28) * Math.PI * 0.62) : 0.36 + 0.55 * (1 - Math.min(1, (t - 0.28) / 0.42)) ** 1.5);
  const at = (t: number): number => (t - 0.5) * 2.3;
  const face = net(n, 1, (t, s) => (e > 0 ? [at(t), (1 - s) * back(t), 0.6] : [-at(1 - t), (1 - s) * back(1 - t), 0.6]));
  const top = net(n, 1, (t, s) => (e > 0 ? [at(t), back(t), 0.6 - 1.2 * s] : [-at(1 - t), back(1 - t), 0.6 - 1.2 * s]));
  face.computeVertexNormals();
  // Rows run to the right here: turned over they look up and out.
  const lid = top.index!.array;
  top.setIndex(Array.from(lid).reverse());
  top.computeVertexNormals();
  const rear = face.clone().translate(0, 0, -1.2);
  rear.setIndex(Array.from(rear.index!.array).reverse());
  rear.computeVertexNormals();
  return [face, top, rear];
}
function slope(e: 1 | -1): THREE.BufferGeometry[] {
  const x = (t: number): number => e * (t - 0.5) * 2.3;
  const wheel = Array.from({ length: 19 }, (_, k): [number, number] => { const a = (Math.PI * 2 * k) / 18; return [x(0.19) + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.36]; });
  return [
    ...slopeBody(e, 14),
    // The rim that runs down its back.
    cord(Array.from({ length: 13 }, (_, k) => { const t = 0.02 + (0.72 * k) / 12; const y = t < 0.28 ? 0.8 + 0.2 * Math.sin((t / 0.28) * Math.PI * 0.62) : 0.36 + 0.55 * (1 - Math.min(1, (t - 0.28) / 0.42)) ** 1.5; return [x(t), y - 0.05] as [number, number]; }), 0.09, 0.8, 0.22, 0.58),
    cord(wheel, 0.09, 1, 0.25, 0.58),
    cord(spiral(x(0.19), 0.5, 0.25, e, 0.25, 1.5, 14), 0.1, 0.5, 0.3, 0.58),
    move(leaf(0.3, 0.62, 0.2, 0.15, 3), x(0.34), 0.2, 0.58, -e * 1.25),
    ...shell(0.36, 0.3, 6, 1.4).map((g) => move(g, x(0.86), 0.04, 0.5)),
    cord(spiral(x(0.74), 0.2, 0.15, e < 0 ? 1 : -1, e > 0 ? 0.3 : 0.2, 1.4, 12), 0.09, 0.5, 0.25, 0.58),
  ];
}

/** A round shaft with flutes, `from` a share of its height up. */
function fluted(from = 0): Ornament {
  const FLUTES = 20;
  const smooth: [r: number, y: number][] = from ? [[0.334, from], [0.334, from + 0.006]] : [];
  const shaft: [r: number, y: number][] = [[0.355, 0.056], [0.335, 0.066], ...smooth, [0.33, 0.38], [0.288, 0.968], [0.298, 0.978]];
  const steps = shaft.length - 1;
  const cutAt = (t: number, k: number) => { const y = shaft[Math.round(t * steps)][1]; return k % 3 !== 0 && y > Math.max(from, 0.06) + 0.001 && y < 0.97; };
  return {
    deep: 1, shadow: true,
    near: () => [
      levelMoulding('plain', -0.5, 0.5, 0, 0.015, 0.5, 0, [], false, false, 1),
      new THREE.LatheGeometry(([[0.5, 0.015], [0.5, 0.027], [0.42, 0.031], [0.4, 0.038], [0.44, 0.043], [0.42, 0.05], [0.36, 0.053]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 16),
      // Three points a flute: its edge, and two in the hollow.
      net(steps, FLUTES * 3, (t, s) => {
        const [r, y] = shaft[Math.round(t * steps)];
        const a = Math.PI * 2 * s - Math.PI;
        const cut = cutAt(t, Math.round(s * FLUTES * 3)) ? 0.93 : 1;
        return [Math.sin(a) * r * cut, y, Math.cos(a) * r * cut];
      }, (t, s) => (cutAt(t, Math.round(s * FLUTES * 3)) ? 0.66 : 1)),
      new THREE.LatheGeometry(([[0.298, 0.978], [0.335, 0.984], [0.335, 0.993], [0.3, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 14),
    ].map((g) => g.translate(0, 0, 0.5)),
    // A flute is a tenth of the box wide. Where it covers fewer than about four pixels it flickers: a round shaft with faint stripes, then one tone, that of the flutes together.
    mid: () => [
      levelMoulding('plain', -0.5, 0.5, 0, 0.015, 0.5, 0, [], false, false, 1),
      new THREE.LatheGeometry(([[0.5, 0.015], [0.5, 0.027], [0.42, 0.031], [0.4, 0.038], [0.44, 0.043], [0.36, 0.053]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 14),
      net(steps, FLUTES * 2, (t, s) => { const [r, y] = shaft[Math.round(t * steps)]; const a = Math.PI * 2 * s - Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; },
        (t, s) => { const y = shaft[Math.round(t * steps)][1]; return y <= Math.max(from, 0.06) + 0.001 || y >= 0.97 ? 1 : Math.round(s * FLUTES * 2) % 2 ? 0.7 : 0.9; }),
      new THREE.LatheGeometry(([[0.298, 0.978], [0.335, 0.984], [0.335, 0.993], [0.3, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 12),
    ].map((g) => g.translate(0, 0, 0.5)),
    far: () => {
      const foot = Math.max(from, 0.055);
      const rows: [r: number, y: number, lit: number][] = [[0.5, 0, 1], [0.5, 0.027, 1], [0.345, 0.055, 1], [0.335, foot, 1], [0.335, foot + 0.005, 0.8], [0.288, 1, 0.8]];
      return [net(rows.length - 1, 8, (t, s) => { const [r, y] = rows[Math.round(t * (rows.length - 1))]; const a = Math.PI * 2 * s - Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, (t) => rows[Math.round(t * (rows.length - 1))][2]).translate(0, 0, 0.5)];
    },
    madeForM: 1.87,
  };
}

interface Ornament {
  near: () => THREE.BufferGeometry[];
  /** From DRAW_RULES.tiers[0] on; left out: a plain block of its size. `null`: nothing. */
  far?: (() => THREE.BufferGeometry[]) | null;
  /** Between the two, for what is too fine to be drawn at a distance and too marked to go at once. The far shape then stays to the end. */
  mid?: () => THREE.BufferGeometry[];
  /** The width for which DRAW_RULES.tiers hold as they are: a wider one keeps its near shape further off, a narrower one less far. Left out: `ornamentMadeForM`, and never less far. */
  madeForM?: number;
  /** How far it stands out for its width, where the table does not say. */
  deep: number;
  shadow: boolean;
}
/** Where the face of the pilaster lies in the depth of a capital that is set by it (`stand` in kit.ts). */
export const CAPITAL_FACE = 0.62;

export const ORNAMENTS = {
  /** Two rows of leaves on a bell, a scroll under each corner of the slab, a flower between them. */
  capital: {
    deep: 0.3, shadow: true,
    near: () => [
      // The bell, wider at its top.
      net(4, 1, (t, s) => [(s * 2 - 1) * (0.33 + 0.07 * t * t), t * 0.88, 0.34 + 0.22 * t * t]),
      ...[-1, 1].map((e) => net(4, 1, (t, s) => [e * (0.33 + 0.07 * t * t), t * 0.88, (e > 0 ? 1 - s : s) * (0.34 + 0.22 * t * t)])),
      ...[-0.27, 0, 0.27].map((x) => move(acanthus(0.27, 0.43, 0.13, 0.085), x, 0.01, 0.38)),
      ...[-0.155, 0.155].map((x) => move(acanthus(0.33, 0.7, 0.22, 0.095), x, 0.02, 0.35)),
      ...[-1, 1].map((e) => move(acanthus(0.26, 0.6, 0.06, 0.08).rotateY(e * 0.9), e * 0.33, 0.02, 0.26)),
      ...([-1, 1] as const).flatMap((e) => [
        cord([[e * 0.05, 0.5], [e * 0.12, 0.66], [e * 0.22, 0.8], ...spiral(e * 0.36, 0.76, 0.125, e, e > 0 ? 0.32 : 0.18)], 0.075, 0.6, 0.07, 0.62),
        knob(e * 0.36, 0.76, 0.6, 0.05),
        // The scroll goes round the corner.
        cord(spiral(0, 0.76, 0.125, e, 0.25), 0.07, 0.6, 0.06).rotateY((e * Math.PI) / 2).translate(e * 0.42, 0, 0.42),
      ]),
      ...shell(0.13, 0.05, 5, 1.2).map((g) => move(g, 0, 0.8, 0.66)),
      levelMoulding('cap', -0.42, 0.42, 0.88, 1, 0.62, 0.1, [], true, false, 0.62),
    ],
    far: () => [levelMoulding('plinth', -0.36, 0.36, 0, 0.88, 0, 0.5, [], false, true), levelMoulding('plain', -0.46, 0.46, 0.88, 1, 0, 0.72, [], false, true)],
  },
  /** The rich Corinthian head of a flat pilaster (Star and Garter, C-268): ring, two cut leaves under three whose outer two lean out to the corners, sheaths from which the
   *  scrolls rise, a hollow slab with cut corners and a flower. The pilaster's face lies at CAPITAL_FACE of its depth. Read off three street views of 2025, tools/measure/star-garter.json. */
  corinthian: {
    deep: 0.8, shadow: true,
    near: () => [
      planned([[-0.36, 0], [-0.36, 0.66], [0.36, 0.66], [0.36, 0]], [[0, 0.94], [0.035, 1.03], [0.075, 0.94]]),
      net(3, 1, (t, s) => [(s * 2 - 1) * (0.33 + 0.07 * t * t), 0.07 + t * 0.81, 0.61 + 0.16 * t * t], () => 0.6),
      ...[-1, 1].map((e) => net(3, 1, (t, s) => [e * (0.33 + 0.07 * t * t), 0.07 + t * 0.81, (e > 0 ? 1 - s : s) * (0.61 + 0.16 * t * t)], () => 0.6)),
      ...[-0.17, 0.17].flatMap((x) => frond(0.32, 0.35, 0.03, 0.085).map((g) => move(g, x, 0.07, 0.6))),
      ...frond(0.32, 0.56, 0.06, 0.09).map((g) => move(g, 0, 0.07, 0.6)),
      ...[-1, 1].flatMap((e) => frond(0.34, 0.58, 0.02, 0.085, 3).map((g) => move(g.rotateY(e * 0.8), e * 0.27, 0.07, 0.56))),
      // Its sides are carved alike: a low leaf before a broad high one.
      ...[-1, 1].flatMap((e) => [...frond(0.3, 0.35, 0.02, 0.06, 2).map((g) => move(g.rotateY((e * Math.PI) / 2), e * 0.34, 0.07, 0.42)), ...frond(0.34, 0.57, 0.03, 0.07, 2).map((g) => move(g.rotateY((e * Math.PI) / 2), e * 0.33, 0.07, 0.24))]),
      ...([-1, 1] as const).flatMap((e) => [
        // The sheath that sweeps out to the corner and ends in its scroll; a smaller scroll leaves it towards the flower.
        cord([[e * 0.18, 0.46], [e * 0.2, 0.64], [e * 0.28, 0.79], ...spiral(e * 0.385, 0.765, 0.105, e, e > 0 ? 0.32 : 0.18, 1.3, 10)], 0.11, 0.45, 0.08, 0.745),
        cord(spiral(0, 0.765, 0.105, e, 0.25, 1.2, 7), 0.09, 0.5, 0.06).rotateY((e * Math.PI) / 2).translate(e * 0.42, 0, 0.72),
        cord([[e * 0.14, 0.6], [e * 0.13, 0.7], ...spiral(e * 0.085, 0.77, 0.07, e < 0 ? 1 : -1, e > 0 ? 0.05 : 0.45, 1.1, 6)], 0.07, 0.5, 0.06, 0.74),
      ]),
      planned([[-0.44, 0], [-0.43, 0.5], [-0.5, 0.88], [-0.44, 1], [-0.24, 0.87], [0, 0.82], [0.24, 0.87], [0.44, 1], [0.5, 0.88], [0.43, 0.5], [0.44, 0]], [[0.86, 0.86], [0.92, 0.93], [0.935, 1], [1, 1]]),
      // The flower, of two lobes, hangs over the slab's edge.
      ...[-1, 1].map((e) => new THREE.SphereGeometry(0.075, 5, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(0.8, 1.1, 1.3).translate(e * 0.06, 0.92, 0.84)),
    ],
    far: () => [
      net(2, 1, (t, s) => [(s * 2 - 1) * (0.36 + 0.04 * t), t * 0.88, 0.68 + 0.14 * t], (t) => 0.7 + 0.2 * t),
      ...[-1, 1].map((e) => net(2, 1, (t, s) => [e * (0.36 + 0.04 * t), t * 0.88, (e > 0 ? 1 - s : s) * (0.68 + 0.14 * t)], () => 0.75)),
      levelMoulding('plain', -0.5, 0.5, 0.88, 1, 0, 0.92, [], false, true),
    ],
  },
  /** The same leaves round a free-standing column: eight below, eight between them, and a scroll under each corner of the slab. What faces the wall behind is left plain. */
  roundCapital: {
    deep: 1, shadow: true,
    near: () => [
      new THREE.LatheGeometry(([[0.33, 0], [0.33, 0.5], [0.42, 0.88]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 12),
      ...[-2, -1, 0, 1, 2].map((k) => move(acanthus(0.27, 0.42, 0.1, 0.075), 0, 0.01, 0.33).rotateY((k * Math.PI) / 4)),
      ...[-1.5, -0.5, 0.5, 1.5].map((k) => move(acanthus(0.29, 0.7, 0.14, 0.085), 0, 0.02, 0.33).rotateY((k * Math.PI) / 4)),
      ...([-1, 1] as const).flatMap((e) => [
        cord([[e * 0.06, 0.52], [e * 0.13, 0.68], ...spiral(e * 0.35, 0.76, 0.12, e, e > 0 ? 0.32 : 0.18, 1.4, 12)], 0.075, 0.6, 0.06, 0.37),
        cord([[e * 0.06, 0.52], [e * 0.13, 0.68], ...spiral(e * 0.35, 0.76, 0.12, e, e > 0 ? 0.32 : 0.18, 1.4, 12)], 0.075, 0.6, 0.06, 0.37).rotateY((e * Math.PI) / 2),
      ]),
      ...shell(0.13, 0.05, 3, 1.2).map((g) => move(g, 0, 0.8, 0.42)),
      levelMoulding('cap', -0.42, 0.42, 0.88, 1, 0.42, 0.08, [], true, false, 0.84),
    ].map((g) => g.translate(0, 0, 0.5)),
    far: () => [new THREE.LatheGeometry(([[0.36, 0], [0.4, 0.5], [0.5, 0.86]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 6), levelMoulding('plain', -0.5, 0.5, 0.88, 1, 0.5, 0, [], false, true, 1)].map((g) => g.translate(0, 0, 0.5)),
  },
  /** A free-standing fluted column on its square foot (Bank of New South Wales): two rolls with a hollow between, a shaft that narrows upwards, a ring under the capital. */
  flutedColumn: fluted(),
  /** The same with a smooth foot: its flutes begin at a third of the height (Athenaeum, ground floor). */
  stoppedColumn: fluted(0.29),
  /** A round column with a plain shaft, on the foot of the fluted one (Post Office). */
  plainColumn: {
    deep: 1, shadow: true,
    near: () => [
      levelMoulding('plain', -0.5, 0.5, 0, 0.03, 0.5, 0, [], false, false, 1),
      new THREE.LatheGeometry(([[0.5, 0.03], [0.5, 0.045], [0.42, 0.052], [0.4, 0.06], [0.43, 0.07], [0.36, 0.08], [0.335, 0.1], [0.332, 0.4], [0.288, 0.955], [0.33, 0.965], [0.33, 0.98], [0.29, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 16),
    ].map((g) => g.translate(0, 0, 0.5)),
    far: () => [new THREE.LatheGeometry(([[0.5, 0], [0.335, 0.09], [0.332, 0.4], [0.288, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 6).translate(0, 0, 0.5)],
  },
  /** A bracket under the cornice: head block with its own cap, a long foot that eases back to the wall, two grooves down its face. */
  console: {
    deep: 1.1, shadow: true,
    near: () => {
      const line: [number, number][] = [[0.16, 0], [0.24, 0.05], [0.24, 0.12], [0.18, 0.2], [0.2, 0.4], [0.3, 0.55], [0.52, 0.64], [0.72, 0.68], [0.8, 0.76], [0.76, 0.84]];
      const [w, inner] = [0.33, 0.2];
      const parts: THREE.BufferGeometry[] = [];
      const strip = (x0: number, x1: number, back: number) => net(line.length - 1, 1, (t, s) => { const [z, y] = line[Math.round(t * (line.length - 1))]; return [x0 + (x1 - x0) * s, y, z - back]; });
      parts.push(strip(-w, -inner, 0), strip(-inner, inner, 0.05), strip(inner, w, 0));
      for (const e of [-1, 1]) {
        parts.push(net(line.length - 1, 1, (t, s) => { const [z, y] = line[Math.round(t * (line.length - 1))]; return [e * w, y, (e > 0 ? 1 - s : s) * z]; }));
        parts.push(net(line.length - 1, 1, (t, s) => { const [z, y] = line[Math.round(t * (line.length - 1))]; return [e * inner, y, z - (e > 0 ? s : 1 - s) * 0.05]; }));
      }
      return [...parts, levelMoulding('cap', -w, w, 0.82, 1, 0.76, 0.16, [], true, false, 0.76)];
    },
    far: () => [levelMoulding('plain', -0.33, 0.33, 0, 0.55, 0, 0.24, [], false, true), levelMoulding('plain', -0.42, 0.42, 0.55, 1, 0, 0.82, [], false, true)],
  },
  /** A round column half out of the wall: two rolls at its foot, a shaft that narrows, a ring, a square slab. */
  column: {
    deep: 1, shadow: true,
    near: () => [
      turned([[0.5, 0], [0.5, 0.018], [0.46, 0.026], [0.42, 0.03], [0.44, 0.04], [0.37, 0.05], [0.345, 0.07], [0.345, 0.35], [0.33, 0.65], [0.3, 0.92], [0.345, 0.928], [0.345, 0.936], [0.3, 0.942], [0.3, 0.955], [0.44, 0.972]]),
      levelMoulding('cap', -0.42, 0.42, 0.965, 1, 0.42, 0.08, [], true, false, 0.42),
    ],
    far: () => [turned([[0.46, 0], [0.42, 0.04], [0.345, 0.05], [0.3, 0.955], [0.46, 0.97], [0.46, 1]], 4)],
  },
  /** The free-standing leaf on a pediment or a pedestal: one tall, two beside it, two low. */
  finial: {
    deep: 0.35, shadow: true,
    near: () => [
      ...both(leaf(0.44, 1, 0.02, 0.06, 4), 0.1),
      ...([-1, 1] as const).flatMap((e) => [
        ...both(move(leaf(0.38, 0.72, 0.03, 0.08), e * 0.06, 0.06, 0.02, -e * 0.62), 0.12),
        ...both(move(leaf(0.3, 0.5, 0.03, 0.1), e * 0.08, 0.1, 0.04, -e * 1.25), 0.14),
      ]),
      new THREE.CylinderGeometry(0.16, 0.24, 0.16, 8, 1, true).translate(0, 0.08, 0),
    ],
    far: () => both(net(4, 2, (t, s) => [(s - 0.5) * [0.4, 0.95, 0.9, 0.6, 0.04][Math.round(t * 4)], t, s === 0.5 ? 0.1 : 0]), 0.05),
  },
  /** A leaf that lies along the back of an arch, its foot at the left; half of it is in the stone. */
  crocket: {
    deep: 0.4, shadow: false,
    near: () => [...both(move(leaf(1, 1, 0.1, 0.2), -0.5, 0.5, 0.1, -Math.PI / 2), 0.2)],
    far: null,
  },
  /** Shell between two small scrolls: over a keystone. */
  crest: {
    deep: 0.3, shadow: false,
    near: () => [
      ...shell(0.86, 0.2, 7, 1.35).map((g) => move(g, 0, 0.1, 0.12)),
      ...([-1, 1] as const).map((e) => cord([[e * 0.06, 0.06], [e * 0.2, 0.08], ...spiral(e * 0.36, 0.17, 0.14, e, 0.75, 1.3, 10)], 0.1, 0.6, 0.16)),
      knob(0, 0.14, 0.1, 0.12),
    ],
    far: null,
  },
  /** The Harbour Board's pediment: a shell of leaves in a ring, a spray on each side, scrolls that run out, a ribbon below. */
  cartouche: {
    deep: 0.25, shadow: false,
    near: () => {
      // Drawn in heights of the panel, as wide as it is high; ornamentShapes() fits it to its place.
      const ring = Array.from({ length: 25 }, (_, k): [number, number] => { const a = -Math.PI / 2 + (Math.PI * 2 * k) / 24; return [Math.cos(a) * 0.42, 0.5 + Math.sin(a) * 0.42]; });
      const both = [-1, 1] as const;
      return [
        cord(ring, 0.085, 1, 0.22),
        // The plant in the ring: a trunk, and boughs that hang and turn up again.
        cord([[0, 0.12], [0, 0.3], [0, 0.55], [0, 0.84]], 0.2, 0.4, 0.2),
        ...both.flatMap((e) => [
          ...([[0.34, 0.27, 0.36], [0.5, 0.33, 0.53], [0.66, 0.31, 0.72]] as const).map(([y, x, tip]) =>
            cord(swing([0, y + 0.1], [e * x * 0.75, y - 0.18], [e * x, tip + 0.07]), 0.17, 0.35, 0.2)),
          cord([...swing([0, 0.8], [e * 0.2, 0.66], [e * 0.2, 0.84], 4), [e * 0.14, 0.87], [e * 0.1, 0.83]], 0.13, 0.5, 0.18),
          // A second band crosses under the ring and ends in a tuft of leaves.
          cord([[0, 0.05], [e * 0.2, 0.09], [e * 0.4, 0.23], [e * 0.52, 0.42], [e * 0.59, 0.66]], 0.075, 0.7, 0.14),
          ...([[0.55, 0.34], [-0.1, 0.36], [-0.8, 0.34], [-1.5, 0.26]] as const).map(([turn, high]) => move(leaf(0.17, high, 0.04, 0.05, 2), e * 0.59, 0.64, 0.06, e * turn)),
          // Two scrolls run out from it, the second hung on the back of the first.
          cord([[e * 0.48, 0.33], [e * 0.54, 0.24], ...spiral(e * 0.74, 0.36, 0.17, e < 0 ? 1 : -1, e < 0 ? 0.88 : 0.62, 1.5, 15)], 0.075, 0.5, 0.15),
          knob(e * 0.74, 0.36, 0.08, 0.05),
          cord([[e * 0.8, 0.53], [e * 0.92, 0.42], [e * 1.0, 0.25], ...spiral(e * 1.17, 0.24, 0.13, e < 0 ? 1 : -1, e < 0 ? 0.92 : 0.58, 1.4, 13)], 0.07, 0.5, 0.13),
          // The ends of a ribbon.
          cord([[e * 0.24, 0.12], [e * 0.42, 0.16], [e * 0.58, 0.12], [e * 0.64, 0.02]], 0.07, 1.6, 0.1),
        ]),
      ];
    },
    far: null,
  },
  /** Turned baluster: a full belly low down, a narrow neck, a cap. */
  baluster: {
    deep: 1, shadow: true,
    near: () => [new THREE.LatheGeometry(([[0.42, 0], [0.42, 0.06], [0.3, 0.08], [0.33, 0.13], [0.24, 0.17], [0.42, 0.24], [0.5, 0.34], [0.46, 0.46], [0.3, 0.6], [0.21, 0.74], [0.21, 0.82], [0.32, 0.85], [0.26, 0.89], [0.42, 0.94], [0.42, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 8).translate(0, 0, 0.5)],
    far: () => [new THREE.LatheGeometry(([[0.4, 0], [0.5, 0.34], [0.21, 0.78], [0.42, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 4).translate(0, 0, 0.5)],
  },
  /** A lion's head between two garlands of fruit that hang from the corners (Post Office). */
  lionSwag: {
    deep: 0.3, shadow: false,
    near: () => [
      // Mane, brow, cheeks, muzzle.
      ...Array.from({ length: 9 }, (_, k) => { const a = -0.7 + (k * (Math.PI + 1.4)) / 8; return move(leaf(0.16, 0.26, 0.12, 0.05, 1), Math.cos(a) * 0.07, 0.62 + Math.sin(a) * 0.17, 0.28, a - Math.PI / 2); }),
      ...([[0, 0.64, 0.3, 0.13], [-0.045, 0.55, 0.42, 0.065], [0.045, 0.55, 0.42, 0.065], [0, 0.61, 0.5, 0.045], [0, 0.45, 0.4, 0.05]] as const).map(([x, y, z, r]) => knob(x * 0.68, y, z, r).scale(1, 1.25, 1).translate(0, -y * 0.25, 0)),
      ...([-1, 1] as const).flatMap((e) => [
        cord(swing([e * 0.09, 0.55], [e * 0.2, 0.1], [e * 0.31, 0.72], 7), 0.13, 0.7, 0.4),
        ...([[0.14, 0.38], [0.2, 0.33], [0.26, 0.42]] as const).map(([x, y]) => knob(e * x, y, 0.3, 0.05)),
        move(leaf(0.09, 0.42, 0.1, 0.1, 2), e * 0.32, 0.74, 0.1, Math.PI),
        // A scroll stands against each end of the panel, its larger turn below.
        cord([...spiral(e * 0.435, 0.2, 0.15, e < 0 ? 1 : -1, 0.25, 1.3, 10)].reverse(), 0.07, 1, 0.3), cord(swing([e * 0.44, 0.34], [e * 0.36, 0.6], [e * 0.4, 0.95], 4), 0.08, 0.7, 0.3), knob(e * 0.4, 0.9, 0.1, 0.045),
      ]),
    ],
    far: null,
  },
  /** A shield hung before two pairs of scrolls, a leaf in the hollow between them: over the upper windows of the Opera House. */
  shield: {
    deep: 0.3, shadow: false,
    near: () => [
      // Bulging face, straight at its top with two small ears, pointed below.
      net(6, 4, (t, s) => { const x = s * 2 - 1; return [x * [0, 0.1, 0.17, 0.2, 0.205, 0.2, 0.225][Math.round(t * 6)], [0.03, 0.12, 0.27, 0.45, 0.65, 0.88, 1][Math.round(t * 6)], 0.55 + 0.35 * (1 - x * x) * Math.sin(Math.PI * Math.min(1, t + 0.12))]; }),
      ...([-1, 1] as const).flatMap((e) => [
        net(6, 1, (t, s) => { const k = Math.round(t * 6); return [e * [0, 0.1, 0.17, 0.2, 0.205, 0.2, 0.225][k], [0.03, 0.12, 0.27, 0.45, 0.65, 0.88, 1][k], (e > 0 ? 1 - s : s) * 0.55]; }, () => 0.6),
        cord([[e * 0.16, 0.78], [e * 0.24, 0.74], ...spiral(e * 0.31, 0.5, 0.16, e, e > 0 ? 0.3 : 0.2, 1.4, 12)], 0.075, 0.7, 0.4),
        cord([[e * 0.1, 0.1], [e * 0.24, 0.12], [e * 0.36, 0.24], ...spiral(e * 0.43, 0.33, 0.1, e, e > 0 ? 0.8 : 0.7, 1.2, 9)], 0.06, 0.7, 0.35),
        knob(e * 0.31, 0.5, 0.3, 0.05),
        move(leaf(0.12, 0.3, 0.2, 0.15, 2), e * 0.36, 0.1, 0.12, -e * 0.9),
      ]),
    ],
    far: null,
  },
  /** The front half of one that stands against solid stone (Post Office). */
  halfBaluster: {
    deep: 0.5, shadow: false,
    near: () => [new THREE.LatheGeometry(([[0.42, 0], [0.42, 0.06], [0.26, 0.1], [0.24, 0.17], [0.5, 0.34], [0.46, 0.46], [0.21, 0.76], [0.3, 0.87], [0.42, 0.94], [0.42, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 4, -Math.PI / 2, Math.PI).scale(1, 1, 2)],
    far: null,
  },
  /** A flat stone ring, one of a row that touch each other in an open parapet (Empire Hotel). */
  ring: {
    deep: 0.35, shadow: false,
    near: () => openRing(16),
    far: () => openRing(8),
  },
  /** The square block of a cornice, hollowed below: many stand side by side, so it is only a few faces. */
  modillion: {
    deep: 1, shadow: false,
    // Stands in long rows against the shade of the cornice: seen further off than its size says.
    madeForM: 0.08,
    near: () => {
      const line: [number, number][] = [[0.3, 0], [0.42, 0.1], [0.4, 0.3], [0.62, 0.46], [0.94, 0.52], [1, 0.62], [1, 0.8]];
      const at = (t: number) => line[Math.round(t * (line.length - 1))];
      return [
        net(line.length - 1, 1, (t, s) => [(s - 0.5) * 0.84, at(t)[1], at(t)[0]]),
        ...[-1, 1].map((e) => net(line.length - 1, 1, (t, s) => [e * 0.42, at(t)[1], (e > 0 ? 1 - s : s) * at(t)[0]])),
        levelMoulding('plinth', -0.46, 0.46, 0.8, 1, 0, 1.05, [], false, true),
      ];
    },
    // Its two sides and its underside, as one slope: a row of them casts the stripes of the cornice.
    far: () => [
      net(1, 1, (t, k) => [(k - 0.5) * 0.84, t * 0.8, 0.36 + 0.6 * t]),
      ...[-1, 1].map((e) => net(1, 1, (t, k) => [e * 0.42, t * 0.8, (e > 0 ? 1 - k : k) * (0.36 + 0.6 * t)])),
      net(1, 1, (t, k) => [(k - 0.5) * 0.92, 0.8 + 0.2 * t, 1.03]),
    ],
  },
  /** A carved modillion (Star and Garter, street view 2025): a slab, a front cut in tongues, and an acanthus leaf that runs from it round the belly of the scroll back to the wall. */
  leafModillion: {
    deep: 1.7, shadow: false,
    madeForM: 0.08,
    near: () => {
      // From the wall out and up: a hollow, the belly of the scroll, lowest at half its length (read from 9 m off), the round of the front.
      const line: [z: number, y: number][] = [[0, 0.36], [0.2, 0.22], [0.38, 0.06], [0.55, 0], [0.72, 0.07], [0.82, 0.22], [0.87, 0.42], [0.88, 0.8]];
      const last = line.length - 1;
      // Body 0.15 m under a slab of 0.17 m, as read, and straight back to the wall: a body that narrows bares the underside of the slab, whose lit edge then looks like a loose line.
      const half = 0.44;
      // Across it: two round rolls, and between them a rib in a deep cut (187 degrees, from 9 m).
      const across: [x: number, up: number][] = [[-half, 0.05], [-0.3, 0], [-0.13, 0.03], [-0.07, 0.13], [0, 0.05], [0.07, 0.13], [0.13, 0.03], [0.3, 0], [half, 0.05]];
      // The leaf that hangs over the front from under the slab: five lobes, the middle one longest, each with a cut beside it.
      const LOBES = 5;
      return [
        net(last, 8, (t, s) => { const k = Math.round(t * last); const [x, up] = across[Math.round(s * 8)]; const back = k >= last - 2; return [x, line[k][1] + (back ? 0 : up), line[k][0] - (back ? up : 0)]; }, (_, s) => [0.8, 0.95, 0.75, 0.35, 0.75, 0.35, 0.75, 0.95, 0.8][Math.round(s * 8)]),
        ...[-1, 1].map((e) => net(last, 1, (t, s) => { const k = Math.round(t * last); return [e * half, s === (e > 0 ? 0 : 1) ? line[k][1] + 0.05 : 0.8, line[k][0]]; }, () => 0.9)),
        // The scroll on its cheeks.
        ...([-1, 1] as const).map((e) => cord(spiral(0, 0.42, 0.27, e, e > 0 ? 0.5 : 0, 1.3, 8), 0.09, 0.5, 0.05).rotateY((e * Math.PI) / 2).translate(e * half, 0, 0.55)),
        net(4, LOBES * 2, (t, s) => {
          const side = 1 - s * 2;
          const cut = Math.round(s * LOBES * 2) % 2 === 0;
          const long = (0.56 - 0.3 * side * side) * (cut ? 0.72 : 1);
          return [side * (0.47 - 0.05 * t), 0.8 - long * t, 0.9 + (cut ? 0 : 0.045) + 0.055 * Math.sin(Math.PI * Math.min(1, t * 0.9))];
        }, (t, s) => (Math.round(s * LOBES * 2) % 2 === 0 ? 0.45 : 1) * (1 - 0.25 * t)),
        levelMoulding('plinth', -0.5, 0.5, 0.8, 1, 0, 1, [], false, true),
      ];
    },
    far: () => [
      net(1, 1, (t, k) => [(k - 0.5) * 0.84, t * 0.8, 0.3 + 0.65 * t]),
      ...[-1, 1].map((e) => net(1, 1, (t, k) => [e * 0.42, t * 0.8, (e > 0 ? 1 - k : k) * (0.3 + 0.65 * t)])),
      net(1, 1, (t, k) => [k - 0.5, 0.8 + 0.2 * t, 1]),
    ],
  },
  /** Scrolls on both sides of a pier's head under a slab, a row of eggs between them (Oamaru Mail, ground floor). */
  ionic: {
    deep: 1, shadow: true,
    // Its two scrolls show against the plain shaft where a block would not: kept further off than its size says.
    madeForM: 0.14,
    near: () => [
      levelMoulding('plain', -0.4, 0.4, 0, 0.8, 0, 0.62, [], false, false),
      ...([-1, 1] as const).flatMap((e) => [
        cord([[e * 0.02, 0.78], [e * 0.2, 0.8], ...spiral(e * 0.39, 0.46, 0.33 * 0.42, e, 0.25, 1.7, 18).map(([x, y]): [number, number] => [x, 0.46 + (y - 0.46) * 2.3])], 0.09, 0.55, 0.2, 0.64),
        move(knob(0, 0, 0, 0.05).scale(1, 2, 2.4), e * 0.39, 0.46, 0.66),
        cord([[e * 0.34, 0.06], [e * 0.2, 0.2], [e * 0.06, 0.1]], 0.1, 0.5, 0.14, 0.62),
      ]),
      ...[-0.14, 0, 0.14].map((x) => move(knob(0, 0, 0, 0.055).scale(1, 2.6, 2.6), x, 0.52, 0.63)),
      levelMoulding('cap', -0.43, 0.43, 0.8, 1, 0.7, 0.14, [], true, false, 0.7),
    ],
    far: () => [levelMoulding('plinth', -0.44, 0.44, 0, 0.8, 0, 0.7, [], false, true), levelMoulding('plain', -0.5, 0.5, 0.8, 1, 0, 0.84, [], false, true)],
  },
  /** Between two small arches under a large one: a wheel of eight petals in a ring, scrolls that run out into both corners (Craig, Oamaru Mail). */
  /** A round boss: a smooth button in a ring. */
  boss: {
    deep: 1, shadow: false,
    near: () => {
      const ring = Array.from({ length: 17 }, (_, k): [number, number] => { const a = -Math.PI / 2 + (Math.PI * 2 * k) / 16; return [Math.cos(a) * 0.44, 0.5 + Math.sin(a) * 0.44]; });
      return [cord(ring, 0.12, 1, 0.8), new THREE.SphereGeometry(0.3, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 3.3).translate(0, 0.5, 0)];
    },
    far: () => [levelMoulding('plain', -0.5, 0.5, 0, 1, 0, 0.5, [], false, true)],
  },
  rosette: {
    deep: 1, shadow: false,
    near: () => {
      const ring = Array.from({ length: 21 }, (_, k): [number, number] => { const a = -Math.PI / 2 + (Math.PI * 2 * k) / 20; return [Math.cos(a) * 0.36, 0.54 + Math.sin(a) * 0.43]; });
      return [
        cord(ring, 0.1, 1, 0.9),
        ...Array.from({ length: 8 }, (_, k) => move(net(3, 2, (v, s) => {
          const side = s * 2 - 1;
          return [side * 0.115 * [0.35, 0.9, 1, 0.35][Math.round(v * 3)], 0.07 + 0.27 * v, (side === 0 ? 0.85 : 0.25) * [0.7, 1, 0.9, 0.5][Math.round(v * 3)]];
        }, (_, s) => (s === 0.5 ? 1 : 0.5)), 0, 0.54, 0, (k * Math.PI) / 4)),
        move(knob(0, 0, 0, 0.09).scale(1, 1, 11), 0, 0.54, 0),
        ...([-1, 1] as const).flatMap((e) => [
          cord([[e * 0.36, 0.72], [e * 0.52, 0.66], ...spiral(e * 0.68, 0.4, 0.2, e, e > 0 ? 0.24 : 0.26, 1.5, 14)], 0.11, 0.5, 0.75),
          cord([[e * 0.6, 0.64], [e * 0.86, 0.48], [e * 1.08, 0.2], ...spiral(e * 1.0, 0.13, 0.1, e < 0 ? 1 : -1, e > 0 ? 0.5 : 0, 1, 8)], 0.1, 0.5, 0.65),
          move(leaf(0.16, 0.3, 0.3, 0.2, 2), e * 0.86, 0.36, 0.2, -e * 1.1),
        ]),
      ];
    },
    far: null,
  },
  /** A leaf that hangs down the face of a key stone, with a curl at each upper corner. */
  keyleaf: {
    deep: 1, shadow: false,
    near: () => [
      move(leaf(0.8, 0.86, 0.5, 0.2, 3), 0, 0.88, 0.1, Math.PI),
      ...([-1, 1] as const).map((e) => cord([[0, 0.82], [e * 0.16, 0.95], ...spiral(e * 0.32, 0.84, 0.15, e, e > 0 ? 0.3 : 0.2, 1.3, 10)], 0.12, 0.6, 0.6, 0.1)),
    ],
    far: null,
  },
  ...Object.fromEntries(([1, -1] as const).map((e) => [e > 0 ? 'slopeRight' : 'slopeLeft', {
    deep: 1, shadow: true,
    /** What eases a raised middle down to the parapet: a wheel in the thick end, a leaf in its hollow, a shell on its foot. It falls away to the right, or to the left. */
    near: () => slope(e),
    far: () => slopeBody(e, 5),
  } satisfies Ornament])) as Record<'slopeRight' | 'slopeLeft', Ornament>,
  /** Scrolls that lie along the back of an arch on both sides of its key stone (Craig). */
  archSpray: {
    deep: 1, shadow: false,
    near: () => ([-1, 1] as const).flatMap((e) => {
      // On the arch's own round: middle 0,-0.55, radius 1.2 to the foot of the spray, in heights of it.
      const on = (a: number, r: number): [number, number] => [e * Math.sin(a) * r, Math.cos(a) * r - 0.62];
      const along = (a0: number, a1: number, r0: number, r1: number, n = 5): [number, number][] => Array.from({ length: n + 1 }, (_, i) => on(a0 + ((a1 - a0) * i) / n, r0 + ((r1 - r0) * i) / n));
      const curl = (a: number, r: number, size: number): THREE.BufferGeometry => { const [x, y] = on(a, r); return cord(spiral(x, y, size, e, e > 0 ? 0.35 : 0.15, 1.4, 12), 0.1, 0.5, 0.8); };
      return [
        cord(along(0.16, 0.95, 1.36, 1.27, 8), 0.16, 0.5, 0.6),
        curl(0.3, 1.5, 0.16), curl(0.55, 1.44, 0.13), curl(0.78, 1.38, 0.1), curl(0.97, 1.31, 0.075),
        ...([[0.42, 1.36, 0.3, 0.9], [0.66, 1.34, 0.26, 1.2], [0.87, 1.3, 0.2, 1.5]] as const).map(([a, r, high, turn]) => { const [x, y] = on(a, r); return move(leaf(0.15, high, 0.4, 0.2, 2), x, y, 0.1, -e * turn); }),
      ];
    }),
    far: null,
  },
  /** The Star and Garter's urn: a flared foot, a round body and a thin spike (three pictures of the 1870s and 1880s; marks in tools/measure/star-garter.json). */
  spikedUrn: {
    deep: 1, shadow: true,
    near: () => [new THREE.LatheGeometry(([[0.42, 0], [0.42, 0.05], [0.28, 0.09], [0.14, 0.18], [0.1, 0.29], [0.16, 0.32], [0.14, 0.335], [0.34, 0.37], [0.47, 0.44], [0.5, 0.52], [0.47, 0.6], [0.34, 0.67], [0.13, 0.7], [0.06, 0.73], [0.1, 0.78], [0.05, 0.83], [0.025, 0.87], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 12)],
    far: () => [new THREE.LatheGeometry(([[0.42, 0], [0.12, 0.2], [0.1, 0.32], [0.5, 0.52], [0.1, 0.72], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 5)],
  },
  /** An urn with its lid: foot, stem, a full bowl, a rim, the lid's knob (urnGeometry() in frontParts.ts has the plain one of 1882). */
  urn: {
    deep: 1, shadow: true,
    near: () => [new THREE.LatheGeometry(([[0.36, 0], [0.36, 0.05], [0.28, 0.08], [0.13, 0.13], [0.11, 0.19], [0.17, 0.22], [0.13, 0.25], [0.3, 0.3], [0.45, 0.38], [0.48, 0.46], [0.46, 0.52], [0.5, 0.54], [0.5, 0.58], [0.4, 0.62], [0.38, 0.68], [0.28, 0.75], [0.14, 0.8], [0.1, 0.85], [0.15, 0.9], [0.13, 0.96], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 12)],
    far: () => [new THREE.LatheGeometry(([[0.36, 0], [0.12, 0.15], [0.48, 0.42], [0.5, 0.58], [0.15, 0.8], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 5)],
  },
  /** The free round stone on a pedestal: a flattened ball on a turned foot. */
  globe: {
    deep: 1, shadow: true,
    near: () => [new THREE.LatheGeometry(([[0.34, 0], [0.34, 0.06], [0.2, 0.1], [0.14, 0.18], [0.24, 0.24], [0.4, 0.34], [0.49, 0.48], [0.5, 0.58], [0.45, 0.74], [0.32, 0.88], [0.16, 0.96], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 14)],
    far: () => [new THREE.LatheGeometry(([[0.3, 0], [0.15, 0.17], [0.5, 0.52], [0.32, 0.88], [0, 1]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 6)],
  },
  /** Shield and scrolls on top of the National Mortgage office in Tyne Street, the year on the shield. */
  yearCrest: {
    deep: 1, shadow: true,
    near: () => [
      // One block: the back of the whole piece, highest against the stone, as its outline stands against the sky.
      ...([-1, 1] as const).flatMap((e) => both(net(CREST_BACK.length - 1, 2, (t, s) => {
        const [x, y] = CREST_BACK[Math.round((e > 0 ? 1 - t : t) * (CREST_BACK.length - 1))];
        return [e * x, y * s, [0.42, 0.36, 0.06][Math.round(s * 2)]];
      }, (_, s) => 0.62 + 0.3 * s), 0.1)),
      // The year stone: a shield under a cap, its foot rounded.
      ...both(net(6, 2, (t, s) => [(s * 2 - 1) * [0.17, 0.27, 0.3, 0.29, 0.29, 0.32, 0.36][Math.round(t * 6)], 0.2 + t * 0.68, s === 0.5 ? 0.62 : 0.6]), 0.1),
      levelMoulding('cap', -0.4, 0.4, 0.87, 1, 0, 0.78, [], false),
      ...([-1, 1] as const).flatMap((e) => [
        // A band leaves the cap, follows the shield and rolls up in the large scroll with a boss for its eye.
        cord([[e * 0.42, 0.87], [e * 0.37, 0.6], [e * 0.37, 0.32], ...spiral(e * 0.62, 0.41, 0.26, e, e > 0 ? 0.62 : 0.88, 1.45, 14)], 0.17, 0.75, 0.26, 0.4),
        knob(e * 0.62, 0.41, 0.42, 0.12),
        // Broad leaves fill what lies between: over the scroll, down its back, and under the small one.
        move(leaf(0.4, 0.44, 0.16, 0.1, 2), e * 0.56, 0.52, 0.34, -e * 0.2),
        move(leaf(0.4, 0.66, 0.2, 0.12, 2), e * 1.06, 0.02, 0.34, e * 0.42),
        cord([[e * 1.08, 0.08], ...spiral(e * 1.31, 0.29, 0.19, e, e > 0 ? 0.62 : 0.88, 1.2, 10)], 0.14, 0.8, 0.22, 0.36),
        knob(e * 1.31, 0.29, 0.38, 0.08),
        ...([[1.5, 0, 0.48, -0.3], [1.66, 0, 0.4, -0.8]] as const).map(([x, y, high, turn]) => move(leaf(0.34, high, 0.12, 0.08, 2), e * x, y, 0.32, e * turn)),
      ]),
    ],
    far: () => [levelMoulding('plain', -0.4, 0.4, 0, 1, 0, 0.6, [], false, true), ...([-1, 1] as const).flatMap((e) => both(net(CREST_BACK.length - 1, 1, (t, s) => { const [x, y] = CREST_BACK[Math.round((e > 0 ? 1 - t : t) * (CREST_BACK.length - 1))]; return [e * x, y * s, 0.42]; }), 0.1))],
  },
} as const satisfies Record<string, Ornament>;
export type OrnamentShape = keyof typeof ORNAMENTS;

/** Mouldings are washed cleaner than the wall: the light baked into the corners of all stone, for the shared material. */
const WASHED = [0.95, 0.92, 0.87] as const;
/** Hollows are darker, in the stone's own colour: a corner that lies deep in its shape is in the shade of what stands round it. */
function dress(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map(plain));
  parts.forEach((p) => p.dispose());
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const at = g.attributes.position;
  const n = g.attributes.normal;
  const colour = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const depth = (at.getZ(i) - min.z) / Math.max(1e-6, max.z - min.z);
    const s = (0.6 + 0.4 * Math.sqrt(depth)) * (n.getY(i) < -0.4 ? 0.82 : 1) * g.attributes.lit.getX(i) ** 1.7;
    colour.set(WASHED.map((c) => c * s), i * 3);
  }
  g.deleteAttribute('lit');
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return g;
}

/** Shapes for repeatByDistance(): near, then one for each distance of DRAW_RULES.tiers. */
export function ornamentShapes(name: OrnamentShape): (THREE.BufferGeometry | null)[] {
  const o: Ornament = ORNAMENTS[name];
  const near = dress(o.near());
  const far = o.far ? dress(o.far()) : null;
  const mid = o.mid ? dress(o.mid()) : null;
  // The leaves lean and curl by their own numbers: what comes out fills the box of its place to the edge.
  for (const g of [near, mid, far]) {
    if (!g) continue;
    const { min, max } = g.boundingBox!;
    g.translate(-(min.x + max.x) / 2, -min.y, 0).scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1);
  }
  if (o.shadow) {
    for (const g of [near, mid, far]) {
      if (!g) continue;
      if (g !== far && far) {
        // The finer ones throw the plain one's shadow: its corners lie behind their own.
        const [a, b] = [g.attributes.position.count, far.attributes.position.count];
        const joined = mergeGeometries([g, far]);
        for (const [k, v] of Object.entries(joined.attributes)) g.setAttribute(k, v);
        g.setIndex(Array.from({ length: a }, (_, i) => i));
        setShadowShape(g, Array.from({ length: b }, (_, i) => a + i));
      } else setShadowShape(g, Array.from({ length: g.attributes.position.count }, (_, i) => i));
    }
  }
  return [near, ...DRAW_RULES.tiers.map((_, k) => (mid ? (k ? far : mid) : k < 2 ? far : null))];
}
/** How near one of this size looks to its shapes, for repeatByDistance(). */
export function ornamentReach(name: OrnamentShape): { nearer: (sizeM: number) => number; always: boolean } {
  const { madeForM }: Ornament = ORNAMENTS[name];
  return madeForM ? { nearer: (m) => m / madeForM, always: true } : { nearer: (m) => Math.max(1, m / DRAW_RULES.ornamentMadeForM), always: false };
}
