// Draws the joined stores of Harbour Street and Tyne Street from their rows (C-196): harbourRows.ts says how a front is put together,
// this file knows how each part is made. Everything of one building is a handful of meshes; the town joins the whole row afterwards.
// Party walls: nothing but the front reaches past the building's own width, so two neighbours never overlap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pierLines } from '../frontPattern';
import { FLOOR_H, type BuildingSpec } from '../townBuildings';
import { HARBOUR_YARDS, type Yard } from '../harbourStreet';
import { KINDS, TRIMS, isDoorway, type Opening, type OpeningKind } from '../openings';
import { setShadowShape, throwSimpleShadow } from './shadowShape';
import { ROOF, ironUv, ridgeHeight, roofHeightAt, roofShape } from '../townRoofs';

/** All in metres. */
const M = {
  /** The band over the top windows that carries the name; under an open gable the name stands in the gable. */
  nameBand: 1.3,
  sidePier: { everyM: 5.2, w: 0.55, out: 0.14 },
  pilaster: { w: 0.5, out: 0.12, capH: 0.34, baseH: 0.42 },
  /** A banded front (H-128): a skin of dressed stone with the openings cut through it, joints every `everyM`, heavy blocks at both ends. */
  band: { from: 0.42, plinth: 0.94, everyM: 0.42, out: 0.2, top: 3.9, joint: 0.045, course: 0.2 },
  quoin: { w: 0.9, gap: 0.06, out: 0.12, splits: [0.36, 0.58] },
  /** A pier of cut blocks, as at Meek's: a foot, courses parted by channels cut into the pier, a cap; cornice and parapet break forward over it. */
  blocks: { w: 0.62, out: 0.16, everyM: 0.5, gap: 0.045, deep: 0.05, foot: { h: 0.62, over: 0.05 }, cap: { h: 0.3, over: 0.06 }, forward: 0.12 },
  /** Dressed stones at the corners and openings of a rough wall: a long one, then a short one, bonded into it. */
  toothed: { everyM: 0.33, long: 0.34, short: 0.17, out: 0.035, gap: 0.018 },
  /** The blind arch over a pair of windows, with a rose in its field. */
  relief: { ring: 0.2, out: 0.15, rise: 1.08, rose: 0.24 },
  /** Rough greystone: its paint, over the picture of a laid wall that repeats every `metres`. */
  rubble: { paint: [0.31, 0.27, 0.215], metres: 2.9 },
  /** Thirty years of coal smoke and rain on the whitestone; mouldings are washed cleaner. */
  worn: [0.9, 0.86, 0.79],
  wornTrim: [0.95, 0.92, 0.87],
  cornice: { heavy: { h: 0.42, out: 0.46 }, plain: { h: 0.2, out: 0.16 } },
  parapet: { h: 1.05, coping: 0.14, low: 0.42 },
  baluster: { everyM: 0.42, w: 0.16 },
  /** The tall panel over the middle of Meek's front. */
  attic: { h: 1.3, pier: 0.5 },
  crown: { share: 0.4, maxW: 5.2, h: 1.05 },
  /** A round pediment is a low arch with a moulded rim, and carries the name. */
  lunette: { share: 0.42, maxW: 7, h: 1.35, rim: 0.26, pier: { w: 0.55, over: 0.4 } },
  urn: { everyM: 5, block: { w: 0.46, h: 0.26 } },
  /** The dressed slabs on an open gable, and the stone that carries their foot. */
  coping: { thick: 0.16, out: 0.1, back: 0.34, lift: 0.14, kneeler: { w: 0.42, h: 0.34 } },
  step: { tread: 0.32, rise: 0.19 },
  /** Boards on the street side, nailed to two rails that run from post to post behind them. */
  fence: { h: 1.7, everyM: 2.4, boards: 8, post: 0.12, rail: { h: 0.1, thick: 0.05, at: [0.38, 1.36] } },
} as const;

/** Shares of the iron's picture a metre takes, across the corrugations and along them. */
const IRON_UV = [1 / 30.7, 1 / 24] as const;

const isArched = (kind: OpeningKind): boolean => 'round' in KINDS[kind];
const rowWallTop = (b: BuildingSpec): number => b.floors * FLOOR_H + (b.row!.front.top === 'gable' ? 0.1 : M.nameBand);

export interface RowMaterials {
  wall: THREE.Material;
  /** Rough stone in mortar, and the mean light of its picture, to be divided out of the paint. */
  rubble: THREE.Material;
  rubbleMean: number;
  base: THREE.Material;
  trim: THREE.Material;
  iron: THREE.Material;
  glass: THREE.Material;
  sign: THREE.Material;
  fence: THREE.Material;
  /** Corrugated iron of a shed's walls. */
  sheet: THREE.Material;
  /** Shade in the channels of a banded front. */
  joint: THREE.Material;
}

/** Gathers boxes and solids of one material. */
class Parts {
  readonly list: THREE.BufferGeometry[] = [];
  box(x: number, y0: number, y1: number, z: number, sx: number, sz: number): void {
    this.list.push(new THREE.BoxGeometry(sx, y1 - y0, sz).translate(x, (y0 + y1) / 2, z));
  }
  /** The front and both sides of a stone that stands proud of a wall: with only a narrow joint to the next one, nobody sees its bed. */
  stone(x: number, y0: number, y1: number, z: number, w: number, out: number): void {
    const h = y1 - y0;
    this.add(new THREE.PlaneGeometry(w, h).translate(x, (y0 + y1) / 2, z + out));
    for (const side of [-1, 1]) this.add(new THREE.PlaneGeometry(out, h).rotateY((side * Math.PI) / 2).translate(x + (side * w) / 2, (y0 + y1) / 2, z + out / 2));
  }
  /** Four walls in lifts from height to height, closed on top. Between two lifts there is no floor: its edge would show as a bright line. */
  shell(x: number, ys: readonly number[], z: number, sx: number, sz: number): void {
    for (let i = 1; i < ys.length; i++) {
      const g = new THREE.BoxGeometry(sx, ys[i] - ys[i - 1], sz).toNonIndexed().translate(x, (ys[i] + ys[i - 1]) / 2, z);
      // Six corners a side, in the order +x, -x, +y, -y, +z, -z.
      const sides = i === ys.length - 1 ? [0, 1, 2, 4, 5] : [0, 1, 4, 5];
      const out = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) {
        out.setAttribute(name, new THREE.Float32BufferAttribute(sides.flatMap((s) => Array.from(a.array.slice(s * 6 * a.itemSize, (s + 1) * 6 * a.itemSize))), a.itemSize));
      }
      this.list.push(out);
    }
  }
  add(g: THREE.BufferGeometry): void {
    this.list.push(g);
  }
  /** Leaves out the triangles that lie wholly in or against a solid block: the backs of mouldings and pilasters. */
  dropInside(solid: THREE.Box3): void {
    const at = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.list.forEach((g, n) => {
      const flat = g.index ? g.toNonIndexed() : g;
      const keep: number[] = [];
      for (let i = 0; i < flat.attributes.position.count; i += 3) {
        if (!at.every((v, k) => solid.containsPoint(v.fromBufferAttribute(flat.attributes.position, i + k)))) keep.push(i, i + 1, i + 2);
      }
      const out = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(flat.attributes)) {
        out.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c))), a.itemSize));
      }
      this.list[n] = out;
    });
  }
  /** Corners its mesh will have. */
  corners(): number {
    return this.list.reduce((n, g) => n + (g.index ?? g.attributes.position).count, 0);
  }
  /** `shade`: how light the surface is at a height, baked into its corners. */
  mesh(material: THREE.Material, name: string, shade?: (y: number) => number, tint: readonly number[] = [1, 1, 1]): THREE.Mesh | null {
    if (this.list.length === 0) return null;
    const flat = this.list.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new THREE.Mesh(mergeGeometries(flat), material);
    for (const g of new Set([...this.list, ...flat])) g.dispose();
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    if (shade) {
      const at = mesh.geometry.attributes.position;
      const colour = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) {
        const s = shade(at.getY(i));
        // Dirt is brown: it takes more of the blue than of the red.
        colour.set([s * tint[0], s * (0.9 + 0.1 * s) * tint[1], s * (0.76 + 0.24 * s) * tint[2]], i * 3);
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    }
    return mesh;
  }
}

/** Lays a repeating picture on upright faces in metres, so that it runs on from one piece to the next. `up`: how high the piece will stand. */
function metreUv(g: THREE.BufferGeometry, metres: number, up = 0): void {
  const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) : p.getX(i)) / metres, (Math.abs(n.getY(i)) > 0.7 ? p.getZ(i) : p.getY(i) + up) / metres);
}

/**
 * A scroll that eases a pier or a raised middle down to the balustrade, as at Meek's: a large volute against it, a small one at its
 * foot, a hollow line between. It begins at `x0` on height `y0` and runs out `long` to the `side`; `front` is where its face lies.
 */
function scroll(x0: number, y0: number, side: 1 | -1, R: number, long: number, thick: number, front: number, stone: Parts, joint: Parts): void {
  const r = R * 0.36;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, R * 1.2);
  s.absarc(R, R, R, Math.PI * 0.94, Math.PI * 0.3, true);
  s.quadraticCurveTo(R * 2.15, r * 1.9, long - r * 1.3, r * 1.75);
  s.absarc(long - r, r, r, Math.PI * 0.6, -Math.PI / 2, true);
  s.closePath();
  const outline = new THREE.Shape(s.getPoints(7).map((q) => new THREE.Vector2(x0 + side * q.x, y0 + q.y)));
  stone.add(new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false }).translate(0, 0, front - thick));
  // The line cut into the face winds in towards an eye.
  for (const [cx, cy, big, turns, steps, start] of [[R, R, R * 0.8, 1.8, 20, Math.PI * 0.25], [long - r, r, r * 0.72, 1.1, 8, Math.PI * 0.6]]) {
    const at = (k: number, edge: 1 | -1): [number, number, number] => {
      const t = k / steps;
      const [a, far] = [start + t * turns * Math.PI * 2, big * (1 - 0.78 * t) + edge * R * 0.055 * (1 - 0.5 * t)];
      return [x0 + side * (cx + Math.cos(a) * far), y0 + cy + Math.sin(a) * far, front + 0.012];
    };
    const points: number[] = [];
    for (let k = 0; k < steps; k++) {
      const [a, b, c, d] = [at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1)];
      // Wound to face the street on either side.
      points.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((points.length / 3) * 2).fill(0), 2));
    g.computeVertexNormals();
    joint.add(g);
  }
}

function crownShape(kind: 'round' | 'triangle' | 'raised' | 'attic', w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  if (kind === 'round') s.absarc(0, 0, w / 2, Math.PI, 0, true);
  else if (kind === 'triangle') s.lineTo(0, h);
  else {
    // A raised middle with a low gable on it.
    s.lineTo(-w / 2, h * 0.6);
    s.lineTo(0, h);
    s.lineTo(w / 2, h * 0.6);
  }
  s.lineTo(w / 2, 0);
  s.closePath();
  return s;
}

/** The urn on a parapet, after the photograph of about 1882 (REF-037): foot, stem, cup, a wide rim, a domed cover and its tip. Stands on y 0. */
export const urnGeometry = (): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[0.14, 0], [0.055, 0.12], [0.18, 0.29], [0.215, 0.4], [0.255, 0.44], [0.18, 0.65], [0.05, 0.79], [0, 0.95]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
/** A turned baluster: narrow neck, full belly low down. */
const baluster = (h: number): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[0.1, 0], [0.12, 0.32], [0.06, 1]].map(([r, y]) => new THREE.Vector2(r, y * h)), 5);

/** The ground floor of a banded front, with a joint along every course that breaks upwards round each arch, as in the photograph. */
function bandedGround(w: number, zf: number, openings: readonly Opening[], stone: Parts, joint: Parts): void {
  const P = M.band;
  const Q = M.quoin;
  const list = [...openings].sort((a, b) => a.u - b.u);
  const arch = (o: Opening) => {
    const r = o.w / 2 + 0.04;
    return { u: o.u, r, spring: o.y1 - o.w / 2, foot: isDoorway(o.kind) ? P.from : o.y0 };
  };
  const arches = list.map(arch);
  const skin = new THREE.Shape();
  skin.moveTo(-w / 2, P.from);
  for (const [i, a] of arches.entries()) {
    if (!isDoorway(list[i].kind)) continue;
    skin.lineTo(a.u - a.r, P.from);
    skin.lineTo(a.u - a.r, a.spring);
    skin.absarc(a.u, a.spring, a.r, Math.PI, 0, true);
    skin.lineTo(a.u + a.r, P.from);
  }
  skin.lineTo(w / 2, P.from);
  skin.lineTo(w / 2, P.top);
  skin.lineTo(-w / 2, P.top);
  skin.closePath();
  for (const [i, a] of arches.entries()) {
    if (isDoorway(list[i].kind)) continue;
    const hole = new THREE.Path();
    hole.moveTo(a.u - a.r, a.foot);
    hole.lineTo(a.u + a.r, a.foot);
    hole.lineTo(a.u + a.r, a.spring);
    hole.absarc(a.u, a.spring, a.r, 0, Math.PI, false);
    hole.closePath();
    skin.holes.push(hole);
  }
  stone.add(new THREE.ExtrudeGeometry(skin, { depth: P.out, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, zf));
  // Plinth between the doors, and the course over the arches.
  const doors = arches.filter((_, i) => isDoorway(list[i].kind));
  let from = -w / 2;
  for (const a of [...doors, { u: w / 2, r: 0 }]) {
    stone.box((from + a.u - a.r) / 2, 0, P.plinth, zf + (P.out + 0.08) / 2, a.u - a.r - from, P.out + 0.08);
    from = a.u + a.r;
  }
  stone.box(0, P.top, P.top + P.course, zf + (P.out + 0.08) / 2, w, P.out + 0.08);

  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.03) return;
    joint.add(new THREE.PlaneGeometry(len, P.joint).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, zf + P.out + 0.02));
  };
  const courses: number[] = [];
  for (let y = P.plinth + P.everyM; y < P.top - 0.1; y += P.everyM) courses.push(y);
  const ends = w / 2 - Q.w;
  /** Where the joint at height y meets an arch: at its jamb, or where the stone round the arch turns up. */
  const reach = (a: (typeof arches)[number], y: number): number => {
    const dy = y - a.spring;
    if (dy <= 0) return a.r;
    const angle = Math.min(Math.asin(Math.min(1, dy / (a.r + 0.35))), 1.15);
    return dy / Math.tan(angle);
  };
  for (const y of courses) {
    let x = -ends;
    for (const a of [...arches, null]) {
      const to = a ? a.u - reach(a, y) : ends;
      if (to > x) line(x, y, to, y);
      if (!a) break;
      const dy = y - a.spring;
      if (dy > 0) {
        const away = reach(a, y);
        const k = a.r / Math.hypot(away, dy);
        for (const side of [-1, 1]) line(a.u + side * away * k, a.spring + dy * k, a.u + side * away, y);
      }
      x = a.u + reach(a, y);
    }
  }
  // The key stone over each arch.
  for (const a of arches) for (const side of [-1, 1]) line(a.u + side * a.r * 0.13, a.spring + a.r * 0.99, a.u + side * 0.19, P.top);
  // Blocks at both ends, cut apart by deep channels, the upright one now left, now right.
  for (const side of [-1, 1]) {
    const middle = side * (w / 2 - Q.w / 2);
    joint.add(new THREE.PlaneGeometry(Q.w, P.top - P.plinth).translate(middle, (P.top + P.plinth) / 2, zf + P.out + 0.02));
    [P.plinth, ...courses].forEach((y, i) => {
      const y1 = Math.min(y + P.everyM, P.top) - Q.gap;
      if (y1 - y < 0.12) return;
      const cut = Q.w * Q.splits[i % 2];
      const at = middle - Q.w / 2;
      stone.box(at + (cut - Q.gap / 2) / 2, y, y1, zf + P.out + Q.out / 2, cut - Q.gap / 2, Q.out);
      stone.box(at + (cut + Q.gap / 2 + Q.w) / 2, y, y1, zf + P.out + Q.out / 2, Q.w - cut - Q.gap / 2, Q.out);
    });
  }
}

export interface RowStoreBuilt {
  group: THREE.Group;
  /** Tops of the chimneys in the building's frame, one a flue. */
  flues: THREE.Vector3[];
  wallTop: number;
}

/**
 * One store in its own frame: x along the front, z towards the street, y from its floor. `footY` is how far the walls go down below it,
 * `groundAt(x, z)` the ground in the same frame, for the steps at the doors; `openings` its doors and windows (openings.ts).
 */
export function buildRowStore(b: BuildingSpec, mats: RowMaterials, sign: { u0: number; u1: number; v0: number; v1: number; aspect: number }, footY: number, groundAt: (x: number, z: number) => number, openings: readonly Opening[]): RowStoreBuilt {
  const row = b.row!;
  const front = row.front;
  const [w, d, zf] = [b.w, b.d, b.d / 2];
  const top = rowWallTop(b);
  // `trim` throws shadows; `relief` lies flat on the wall or is too fine for its shadow to be missed, and throws none.
  const [wall, trim, relief, base, joint] = [new Parts(), new Parts(), new Parts(), new Parts(), new Parts()];
  // Damp and mud up to knee height, soot under the cornice, and no two stores weathered alike.
  const age = 0.9 + 0.1 * Math.abs(Math.sin(b.x * 3.1 + b.z * 1.7));
  const [damp, dry, sooty] = [0.42, 1.25, top - 0.8];
  const shade = (y: number) => age * (y < dry ? 0.66 + 0.34 * Math.max(0, (y - 0.1) / (dry - 0.1)) : y > sooty && y <= top + 0.01 ? 1 - 0.16 * ((y - sooty) / (top - sooty)) : 1);
  const rough = front.stone === 'rubble';
  const wallMat = rough ? mats.rubble : mats.wall;
  const tint = rough ? M.rubble.paint.map((c) => c / mats.rubbleMean) : M.worn;
  const stoneD = row.ironFrom ?? d;
  // A gable, on the street or at the back, begins 4 cm above the wall head: the wall goes up to meet it, or daylight shows between the two.
  wall.shell(0, [damp, dry, sooty, top + 0.05], zf - stoneD / 2, w, stoneD);
  const sheet = new Parts();
  if (stoneD < d) {
    // A little into the gable, or daylight shows between the two.
    const UP = 0.12;
    const g = new THREE.BoxGeometry(w, top + UP - damp, d - stoneD).toNonIndexed().translate(0, (top + UP + damp) / 2, -stoneD / 2);
    const [p, uv] = [g.attributes.position, g.attributes.uv];
    const corner = (i: number): [number, number, number] => [p.getX(i), p.getY(i), p.getZ(i)];
    for (let i = 0; i < p.count; i += 3) ironUv(corner(i), corner(i + 1), corner(i + 2)).forEach(([u, v], k) => uv.setXY(i + k, u * IRON_UV[0], v * IRON_UV[1]));
    sheet.add(g);
  }
  base.box(0, footY, 0.42, 0, w, d);

  if (front.bands) bandedGround(w, zf, openings.filter((o) => o.wall === 'front' && o.storey === 0), relief, joint);
  const lines = pierLines(front.bays, w);
  const wallHead = b.floors * FLOOR_H - 0.06;
  if (front.bays.piers === 'flat' && !(front.bands && b.floors === 1)) {
    const P = M.pilaster;
    for (const x of lines) {
      const cx = Math.max(-w / 2 + P.w / 2 + 0.06, Math.min(w / 2 - P.w / 2 - 0.06, x));
      relief.box(cx, front.bands ? FLOOR_H + 0.12 : 0.42 + P.baseH, wallHead - P.capH, zf + P.out / 2, P.w, P.out);
      if (!front.bands) relief.box(cx, 0, 0.42 + P.baseH, zf + P.out / 2 + 0.04, P.w + 0.1, P.out + 0.08);
      relief.box(cx, wallHead - P.capH, wallHead - P.capH * 0.45, zf + P.out / 2 + 0.03, P.w + 0.08, P.out + 0.06);
      relief.box(cx, wallHead - P.capH * 0.45, wallHead, zf + P.out / 2 + 0.07, P.w + 0.18, P.out + 0.14);
    }
  }
  // Piers of cut blocks.
  const blockPiers = front.bays.piers === 'quoined' ? lines.map((x) => Math.max(-w / 2 + M.blocks.w / 2 + 0.07, Math.min(w / 2 - M.blocks.w / 2 - 0.07, x))) : [];
  for (const x of blockPiers) {
    const B = M.blocks;
    const [y0, y1] = [B.foot.h, wallHead - B.cap.h];
    relief.box(x, 0, y0, zf + (B.out + B.foot.over) / 2, B.w + 2 * B.foot.over, B.out + B.foot.over);
    joint.stone(x, y0, y1, zf, B.w - 2 * B.deep, B.out - B.deep);
    const n = Math.round((y1 - y0) / B.everyM);
    for (let i = 0; i < n; i++) relief.stone(x, y0 + ((y1 - y0) * i) / n + (i ? B.gap : 0), y0 + ((y1 - y0) * (i + 1)) / n, zf, B.w, B.out);
    relief.box(x, y1 + B.gap, y1 + B.cap.h * 0.5, zf + B.out / 2, B.w, B.out);
    relief.box(x, y1 + B.cap.h * 0.5, wallHead, zf + (B.out + B.cap.over) / 2, B.w + 2 * B.cap.over, B.out + B.cap.over);
    // The name band breaks forward with it.
    relief.stone(x, wallHead, top, zf, B.w, B.out * 0.8);
  }
  // Rough walls have dressed stones at the corners and beside the openings, bonded into them. Between two of them the rough wall shows.
  if (rough) {
    const T = M.toothed;
    // All in the wall's courses: where a corner has its long stone, the opening beside it has its short one.
    const jamb = (x: number, side: 1 | -1, y0: number, y1: number, first: 0 | 1) => {
      for (let k = Math.round((y0 - 0.42) / T.everyM); 0.42 + (k + 0.5) * T.everyM < y1; k++) {
        const [from, long] = [0.42 + k * T.everyM, (k + first) % 2 === 0 ? T.long : T.short];
        relief.stone(x + (side * long) / 2, Math.max(from, y0) + T.gap, Math.min(from + T.everyM, y1), zf, long, T.out);
      }
    };
    jamb(-w / 2, 1, 0.42, wallHead, 0);
    jamb(w / 2, -1, 0.42, wallHead, 0);
    for (const o of openings) {
      if (o.wall !== 'front') continue;
      const foot = isDoorway(o.kind) ? 0.42 : o.y0;
      const head = isArched(o.kind) ? o.y1 - o.w / 2 : o.y1;
      for (const side of [-1, 1] as const) jamb(o.u + side * (o.w / 2 + TRIMS.stone.jambM - 0.03), side, foot, head, 1);
    }
  }
  // One blind arch over each pair of windows.
  const pairs = openings.filter((o) => o.wall === 'front' && o.kind === 'paired arch');
  for (let i = 0; i < pairs.length; i += 2) {
    const R = M.relief;
    const [a, c] = [pairs[i], pairs[i + 1]];
    const [mid, half, spring] = [(a.u + c.u) / 2, (c.u - a.u + a.w) / 2 + 0.12, a.y1 - a.w / 2 + 0.1];
    const ring = new THREE.Shape();
    ring.absellipse(0, 0, half + R.ring, R.rise + R.ring, 0, Math.PI, false);
    ring.absellipse(0, 0, half, R.rise, Math.PI, 0, true);
    ring.closePath();
    relief.add(new THREE.ExtrudeGeometry(ring, { depth: R.out, bevelEnabled: false, curveSegments: 8 }).translate(mid, spring, zf));
    relief.add(new THREE.CylinderGeometry(R.rose, R.rose * 1.15, 0.1, 8).rotateX(Math.PI / 2).translate(mid, spring + R.rise * 0.72, zf + 0.05));
  }
  for (let f = 1; f < b.floors; f++) relief.box(0, f * FLOOR_H - 0.12, f * FLOOR_H + 0.12, zf + 0.05, w, 0.1);

  let signY = b.floors * FLOOR_H + M.nameBand * 0.5;
  let signH: number = M.nameBand * 0.72;
  let signW = w * 0.86;
  let signZ = zf + 0.03;
  if (front.top === 'gable') {
    const rise = ridgeHeight(b.roof, w, d);
    // Raked copings close to the wall, each on a stone at its foot, and the name in the gable (H-128: Maude's two gables stand open to the street).
    const K = M.coping;
    const depth = K.back + K.out;
    for (const side of [-1, 1]) {
      trim.add(new THREE.BoxGeometry(Math.hypot(w / 2, rise), K.thick, depth).rotateZ(-side * Math.atan2(rise, w / 2)).translate((side * w) / 4, top + rise / 2 + K.lift, zf + K.out - depth / 2));
      trim.box(side * (w / 2 - K.kneeler.w / 2), top - K.kneeler.h, top + K.lift, zf + K.out - depth / 2, K.kneeler.w, depth);
    }
    [signY, signH, signW] = [top + rise * 0.3, 0.7, w * 0.5];
  } else {
    const C = M.cornice[front.cornice];
    trim.box(0, top, top + C.h * 0.45, zf + C.out * 0.25 - 0.2, w, C.out * 0.5 + 0.4);
    trim.box(0, top + C.h * 0.45, top + C.h, zf + C.out * 0.5 - 0.2, w, C.out + 0.4);
    if (front.cornice === 'heavy' && !(front.bands && b.floors === 1)) {
      const n = Math.floor(w / 1.05);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        if (blockPiers.every((p) => Math.abs(p - x) > M.blocks.w / 2 + 0.11)) relief.box(x, top - 0.24, top, zf + 0.13, 0.22, 0.26);
      }
    }
    const [y0, y1] = [top + C.h, top + C.h + (front.top === 'low' ? M.parapet.low : M.parapet.h)];
    const T = ROOF.parapetThick;
    for (const x of blockPiers) {
      const B = M.blocks;
      trim.box(x, top, top + C.h, zf + (C.out + B.forward) / 2, B.w + 0.16, C.out + B.forward);
      trim.box(x, y0, y1 + 0.1, zf - T / 2 + 0.06, B.w, T + 0.12);
    }
    const C2 = front.crown === 'round' ? M.lunette : M.crown;
    // Over cut piers the crown stands on the two in the middle.
    const middle = blockPiers.length % 2 === 0 && blockPiers.length > 2 ? blockPiers[blockPiers.length / 2] - blockPiers[blockPiers.length / 2 - 1] : 0;
    const crownW = !front.crown ? 0 : middle ? middle + (front.crown === 'round' ? 0.08 - M.lunette.pier.w : M.blocks.w) : Math.min(C2.maxW, w * C2.share);
    if (front.top === 'balustrade') {
      const B = M.baluster;
      trim.box(0, y0, y0 + 0.16, zf - T / 2, w, T);
      trim.box(0, y1 - 0.18, y1, zf - T / 2, w, T + 0.06);
      const piers = [-w / 2 + 0.3, w / 2 - 0.3];
      for (const x of piers) trim.box(x, y0 + 0.16, y1 - 0.18, zf - T / 2, 0.6, T);
      const n = Math.floor((w - 1.2) / B.everyM);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.6 + ((i + 0.5) * (w - 1.2)) / n;
        if (Math.abs(x) > crownW / 2 + (front.crown === 'round' ? M.lunette.pier.w : 0)) relief.add(baluster(y1 - y0 - 0.34).translate(x, y0 + 0.16, zf - T / 2));
      }
      if (crownW) wall.box(0, y0 + 0.16, y1 - 0.18, zf - T / 2, crownW, T - 0.02);
    } else {
      wall.box(0, y0, y1 - M.parapet.coping, zf - T / 2, w, T);
      trim.box(0, y1 - M.parapet.coping, y1, zf - T / 2, w, T + 0.14);
    }
    /** An urn on its square block. */
    const standUrn = (x: number, y: number, size: number) => {
      const U = M.urn.block;
      trim.box(x, y, y + U.h * size, zf - T / 2, U.w * size, U.w * size);
      relief.add(urnGeometry().scale(size, size, size).translate(x, y + U.h * size, zf - T / 2));
    };
    /** The two scrolls at `x` from the middle, on the balustrade. */
    const scrollsBeside = (x: number, R: number, long: number) => {
      for (const side of [-1, 1] as const) scroll(side * x, y1, side, R, long, T * 0.8, zf - T * 0.1, relief, joint);
    };
    if (b.roof.parapetRound) {
      wall.box(0, top, y1, -zf + T / 2, w, T);
      for (const side of [-1, 1]) wall.box(side * (w / 2 - T / 2), top, y1, 0, T, d - 2 * T);
    }
    if (front.crown) {
      const solid = (width: number, high: number, depth: number, z: number) => {
        const g = new THREE.ExtrudeGeometry(crownShape(front.crown!, width, high), { depth, bevelEnabled: false, curveSegments: 14 });
        if (front.crown === 'round') g.scale(1, (2 * high) / width, 1);
        return g.translate(0, y1, z);
      };
      const h = Math.min(C2.h, crownW * 0.32);
      if (front.crown === 'round') {
        const R = M.lunette.rim;
        wall.add(solid(crownW - 2 * R, h - R, T, zf - T + 0.04));
        // The rim: the arch less a smaller arch.
        const ring = new THREE.Shape();
        ring.absellipse(0, 0, crownW / 2, h, 0, Math.PI, false);
        ring.absellipse(0, 0, crownW / 2 - R, h - R, Math.PI, 0, true);
        ring.closePath();
        trim.add(new THREE.ExtrudeGeometry(ring, { depth: T + 0.2, bevelEnabled: false, curveSegments: 14 }).translate(0, y1, zf - T - 0.02));
        // A pier with an urn on each side of it, and the name across parapet and arch.
        const P = M.lunette.pier;
        for (const side of [-1, 1]) {
          const x = side * (crownW / 2 + P.w / 2 - 0.04);
          trim.box(x, y0, y1 + P.over, zf - T / 2 + 0.05, P.w, T + 0.2);
          trim.box(x, y1 + P.over, y1 + P.over + 0.14, zf - T / 2 + 0.05, P.w + 0.16, T + 0.36);
          standUrn(x, y1 + P.over + 0.14, 1.2);
        }
        const foot = front.top === 'balustrade' ? y0 : y1;
        [signY, signH, signW, signZ] = [foot + (y1 + h - R - foot) * 0.42, (y1 + h - foot) * 0.42, crownW * 0.78, zf + 0.06];
        if (front.scrolls) scrollsBeside(crownW / 2 + P.w - 0.04, 0.24, 0.95);
      } else if (front.crown === 'attic') {
        // A second, taller parapet over the middle: a panel for the name between two piers, a moulding on top.
        const A = M.attic;
        const half = crownW / 2;
        wall.box(0, y1, y1 + A.h, zf - T / 2, crownW, T);
        for (const [foot, tall, out] of [[y1 - 0.06, 0.12, 0.2], [y1 + A.h - 0.02, 0.1, 0.16], [y1 + A.h + 0.08, 0.1, 0.24]]) trim.box(0, foot, foot + tall, zf - T / 2 + out / 2, crownW + out, T + out);
        for (const side of [-1, 1]) {
          trim.box(side * (half - A.pier / 2), y1 + 0.06, y1 + A.h - 0.02, zf - T / 2 + 0.05, A.pier, T + 0.1);
          trim.box(side * (half - A.pier / 2), y1 + A.h + 0.18, y1 + A.h + 0.36, zf - T / 2 + 0.05, A.pier, T + 0.14);
        }
        [signY, signH, signW, signZ] = [y1 + A.h / 2 + 0.02, A.h * 0.78, crownW - 2 * A.pier - 0.1, zf + 0.03];
        if (front.scrolls) scrollsBeside(half + 0.02, 0.42, 1.7);
      } else trim.add(solid(crownW, h, T + 0.1, zf - T - 0.05));
      // A raised middle carries the name, as at Meek's.
      if (front.crown === 'raised' && front.top === 'balustrade') [signY, signH, signW, signZ] = [(y0 + y1 + h * 0.5) / 2, y1 - y0 + h * 0.35, (middle ? middle - M.blocks.w : crownW) * 0.94, zf + 0.08];
    }
    if (front.urns) {
      const n = Math.max(1, Math.round(w / M.urn.everyM));
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + 0.3 + (i * (w - 0.6)) / n;
        if (Math.abs(x) < crownW / 2 + 1) continue;
        standUrn(x, y1, 1);
      }
    }
  }

  // The long side walls on the wharf road: piers between the openings, a course under the eaves, the name painted between them.
  if (row.side) {
    const [side, m] = [row.side.wall === 'left' ? -1 : 1, M.sidePier];
    const deep = stoneD - 0.6;
    const taken = [...openings.filter((o) => o.wall === row.side!.wall && o.storey === 0).map((o) => ({ s: side < 0 ? d / 2 - o.u : d / 2 + o.u, half: o.w / 2 + 0.3 }))];
    const n = Math.max(1, Math.round(deep / m.everyM));
    for (let i = 0; i <= n; i++) {
      const s = 0.3 + (deep * i) / n;
      if (taken.some((t) => Math.abs(t.s - s) < t.half + m.w / 2)) continue;
      const [x, z] = [side * (w / 2 + m.out / 2), zf - s];
      trim.box(x, 0.42, dry, z, m.out, m.w);
      trim.box(x, dry, top - 0.3, z, m.out, m.w);
    }
    trim.box(side * (w / 2 + 0.09), top - 0.3, top - 0.04, zf - stoneD / 2, 0.18, stoneD);
    base.box(side * (w / 2 + 0.06), footY, 0.5, 0, 0.12, d);
  }

  // Steps of the door's own width where the ground outside lies lower than the floor.
  for (const o of openings) {
    if (!isDoorway(o.kind) || o.storey > 0) continue;
    const { x: fx, z: fz, nx, nz } = o.frame;
    // Along the wall u runs to the right as seen from outside.
    const [tx, tz] = [nz, -nx];
    const place = (out: number): [number, number] => [fx + tx * o.u + nx * out, fz + tz * o.u + nz * out];
    const drop = -groundAt(...place(0.3));
    const steps = Math.ceil((drop - 0.05) / M.step.rise);
    for (let k = 0; k < steps; k++) {
      const [x, z] = place(((steps - k) * M.step.tread) / 2 + 0.1);
      const [along, deep] = [o.w + 0.3, (steps - k) * M.step.tread + 0.2];
      base.box(x, -drop - 0.3, -drop + ((k + 1) * (drop + 0.03)) / steps, z, Math.abs(tx) * along + Math.abs(nx) * deep, Math.abs(tz) * along + Math.abs(nz) * deep);
    }
  }

  for (const parts of [trim, relief]) parts.dropInside(new THREE.Box3(new THREE.Vector3(-w / 2 - 0.001, 0.42, -d / 2 - 0.001), new THREE.Vector3(w / 2 + 0.001, top, zf + 0.001)));

  const group = new THREE.Group();
  const flues: THREE.Vector3[] = [];
  for (let i = 0; i < row.chimneys; i++) {
    const [x, z] = [w * (i % 2 ? 0.3 : -0.3), -d * 0.2];
    const y1 = top + roofHeightAt(b.roof, w, d, x, z) + ROOF.stackClear;
    wall.box(x, top, y1, z, 0.9, 0.9);
    trim.box(x, y1, y1 + 0.18, z, 1.08, 1.08);
    trim.add(new THREE.CylinderGeometry(0.15, 0.19, 0.6, 8).translate(x, y1 + 0.48, z));
    flues.push(new THREE.Vector3(x, y1 + 0.78, z));
  }

  // The roof and its lantern (townRoofs.ts).
  const shape = roofShape(b.roof, w, d);
  for (const [points, material, name] of [[shape.iron, mats.iron, 'roof'], [shape.wall, row.ironFrom ? mats.sheet : wallMat, 'gables'], [shape.pale, mats.trim, 'lantern'], [shape.glass, mats.glass, 'dormers']] as const) {
    if (points.length === 0) continue;
    const g = new THREE.BufferGeometry();
    const uv: number[] = [];
    const scale = points === shape.iron || material === mats.sheet ? IRON_UV : [1 / 8, 1 / 8];
    for (let k = 0; k < points.length; k += 3) for (const [u, v] of ironUv(points[k], points[k + 1], points[k + 2])) uv.push(u * scale[0], v * scale[1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    // Gables and lanterns are of the walls' stone and boards, which take their shade from the corners.
    if (material === mats.rubble) metreUv(g, M.rubble.metres, top);
    if (material === wallMat || material === mats.trim) g.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(() => (material === wallMat ? [age * tint[0], age * 0.99 * tint[1], age * 0.97 * tint[2]] : [age, age * 0.99, age * 0.97])), 3));
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.position.y = top;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  const fit = Math.min(signW, signH * sign.aspect);
  const boards = [new THREE.PlaneGeometry(fit, fit / sign.aspect).translate(0, signY, signZ)];
  if (row.sideName && row.side) {
    // Two bays of the side wall, over the doors.
    const side = row.side.wall === 'left' ? -1 : 1;
    const long = Math.min(11, 1.25 * sign.aspect);
    boards.push(new THREE.PlaneGeometry(long, long / sign.aspect).rotateY((side * Math.PI) / 2).translate(side * (w / 2 + 0.2), top - 1.05, zf - Math.max(long / 2 + 1.2, d * 0.28)));
  }
  for (const board of boards) {
    const uv = board.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, sign.u0 + uv.getX(i) * (sign.u1 - sign.u0), sign.v0 + uv.getY(i) * (sign.v1 - sign.v0));
    const name = new THREE.Mesh(board, mats.sign);
    name.name = 'sign';
    group.add(name);
  }
  const walls = wall.mesh(wallMat, 'walls', shade, tint);
  if (rough && walls) metreUv(walls.geometry, M.rubble.metres);
  for (const mesh of [walls, base.mesh(mats.base, 'base', shade), trim.mesh(mats.trim, 'trim', shade, M.wornTrim), relief.mesh(mats.trim, 'relief', shade, M.wornTrim), sheet.mesh(mats.sheet, 'sheets'), joint.mesh(mats.joint, 'joints')]) if (mesh) group.add(mesh);
  // Painted shade throws none.
  for (const mesh of group.children) if (mesh.name === 'joints' || mesh.name === 'relief') mesh.castShadow = false;
  return { group, flues, wallTop: top };
}

/** Lettering painted on the stone: all names of the rows on one picture. No canvas in Node: null. */
export function rowSignAtlas(names: readonly { title: string; subtitle: string }[]): { map: THREE.CanvasTexture | null; cell: (i: number) => { u0: number; u1: number; v0: number; v1: number; aspect: number } } {
  const [W, H] = [1024, 96];
  // How much of its line each name fills: the board is cut to the lettering.
  const wide = names.map(() => W);
  const cell = (i: number) => {
    const half = wide[i] / W / 2;
    return { u0: 0.5 - half, u1: 0.5 + half, v0: 1 - (i + 1) / names.length, v1: 1 - i / names.length, aspect: wide[i] / H };
  };
  if (typeof document === 'undefined') return { map: null, cell };
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H * names.length;
  const ctx = canvas.getContext('2d')!;
  names.forEach(({ title, subtitle }, i) => {
    const y = i * H;
    // A band of old paint, dark letters on it, both worn.
    ctx.fillStyle = '#d9cfb8';
    ctx.fillRect(0, y, W, H);
    ctx.fillStyle = 'rgba(38,31,24,0.86)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const write = (text: string, px: number, cy: number, weight: string) => {
      ctx.font = `${weight} ${px}px Georgia, serif`;
      ctx.fillText(text, W / 2, cy, W - 40);
      return Math.min(W, ctx.measureText(text).width + 56);
    };
    wide[i] = Math.max(write(title.toUpperCase(), 52, y + 36, 'bold'), write(subtitle.toUpperCase(), 23, y + 78, 'normal'));
    for (let k = 0; k < 260; k++) {
      const a = Math.sin(k * 127.1 + i * 311.7) * 43758.5453;
      const c = Math.sin(k * 269.5 + i * 183.3) * 24634.6345;
      ctx.fillStyle = 'rgba(217,207,184,0.55)';
      ctx.fillRect((a - Math.floor(a)) * W, y + (c - Math.floor(c)) * H, 9, 1.6);
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.name = 'row-sign-atlas';
  return { map, cell };
}

/**
 * Close-boarded fences round the yards of the stores, on every side no building closes. One mesh a yard, so that those out of view are not
 * drawn. A board is its two faces: its edges are 3 cm deep. Its shadow is that of a plain wall.
 */
export function buildYardFences(groundAt: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh[] {
  const F = M.fence;
  const inset = 0.1;
  return HARBOUR_YARDS.flatMap((yard) => {
    const [boards, shade] = [new Parts(), new Parts()];
    /** `out`: which way the outside lies, across the fence. */
    const run = (x0: number, z0: number, x1: number, z1: number, out: 1 | -1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / F.everyM));
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const long = len / n;
      const pitch = long / F.boards;
      const face = out * (F.post / 2 + F.rail.thick + 0.01);
      const rail = out * (F.post / 2 + F.rail.thick / 2);
      for (let i = 0; i < n; i++) {
        const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / n, z0 + ((z1 - z0) * (i + 0.5)) / n];
        const y = groundAt(x, z);
        // Upright boards of uneven height with a gap between two.
        for (let k = 0; k < F.boards; k++) {
          const off = (k + 0.5) * pitch - long / 2;
          const tall = F.h + 0.05 * Math.sin((i * F.boards + k) * 12.9);
          for (const turn of alongX ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2]) {
            boards.add(new THREE.PlaneGeometry(pitch - 0.025, tall + 0.25).rotateY(turn).translate(alongX ? x + off : x + face, y + (tall - 0.25) / 2, alongX ? z + face : z + off));
          }
        }
        for (const at of F.rail.at) boards.box(alongX ? x : x + rail, y + at - F.rail.h / 2, y + at + F.rail.h / 2, alongX ? z + rail : z, alongX ? long : F.rail.thick, alongX ? F.rail.thick : long);
        boards.box(x0 + ((x1 - x0) * i) / n, y - 0.3, y + F.h - 0.06, z0 + ((z1 - z0) * i) / n, F.post, F.post);
        shade.box(x, y - 0.25, y + F.h, z, alongX ? long : 0.03, alongX ? 0.03 : long);
      }
    };
    const r: Yard = yard;
    const [a, b, c, d] = [r.minX + inset, r.maxX - inset, r.minZ + inset, r.maxZ - inset];
    if (!r.open.includes('north')) run(a, c, b, c, -1);
    if (!r.open.includes('south')) run(a, d, b, d, 1);
    if (!r.open.includes('west')) run(a, c, a, d, -1);
    if (!r.open.includes('east')) run(b, c, b, d, 1);
    const seen = boards.corners();
    boards.list.push(...shade.list);
    const fence = boards.mesh(material, `yard-fence ${yard.id}`);
    if (!fence) return [];
    const upTo = (from: number, to: number) => Uint32Array.from({ length: to - from }, (_, i) => from + i);
    fence.geometry.setIndex(new THREE.BufferAttribute(upTo(0, seen), 1));
    setShadowShape(fence.geometry, upTo(seen, fence.geometry.attributes.position.count));
    throwSimpleShadow(fence);
    return [fence];
  });
}
