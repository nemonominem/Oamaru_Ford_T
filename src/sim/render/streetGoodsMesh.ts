/**
 * C-159: draws the goods of streetGoods.ts. One builder for every case, sack, bale, tin and hand truck in the game,
 * wherever it stands (road, footpath, Race barricade). What a thing is, how big, and where it stands in its group all
 * come from that table; this file only knows how each form is put together.
 *
 * No textures: boards, battens, stencil marks and worn jute are geometry and vertex colours, drawn by one material.
 * A case is about 110 to 250 triangles, a sack 140, a bale 430, a hand truck 200.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  GOODS, GOODS_GROUPS, GOODS_PAINT,
  type GoodsGroupId, type GoodsItem, type GoodsKindId, type GoodsPaintKey,
} from '../streetGoods';

type Tint = THREE.Color | ((x: number, y: number, z: number) => THREE.Color);
type Face = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

const paint = (key: GoodsPaintKey, shade = 1): THREE.Color => new THREE.Color(GOODS_PAINT[key]).multiplyScalar(shade);

/** Repeatable numbers in 0..1, so a thing looks the same on every visit and in every picture. */
export function dice(seed: number): () => number {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Collects coloured pieces and hands them back as one geometry (position, normal, color; no uv). */
export class Pieces {
  private readonly list: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    g.deleteAttribute('uv');
    const pos = g.attributes.position;
    const colour = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const c = typeof tint === 'function' ? tint(pos.getX(i), pos.getY(i), pos.getZ(i)) : tint;
      colour[i * 3] = c.r;
      colour[i * 3 + 1] = c.g;
      colour[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    this.list.push(g);
  }

  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, tint: Tint): void {
    this.add(new THREE.BoxGeometry(sx, sy, sz), tint, new THREE.Matrix4().makeTranslation(cx, cy, cz));
  }

  /**
   * A flat rectangle on one face of a box of size l x h x w that stands on the origin: `a` and `b` are its middle on that
   * face (along x or z, then along y or z), `out` how far it stands off the face.
   */
  plate(size: readonly [number, number, number], face: Face, a: number, b: number, wide: number, high: number, out: number, tint: Tint): void {
    const [l, h, w] = size;
    const m = new THREE.Matrix4();
    const at = new THREE.Matrix4();
    if (face === '+z') at.makeTranslation(a, b, w / 2 + out);
    else if (face === '-z') { m.makeRotationY(Math.PI); at.makeTranslation(a, b, -w / 2 - out); }
    else if (face === '+x') { m.makeRotationY(Math.PI / 2); at.makeTranslation(l / 2 + out, b, a); }
    else if (face === '-x') { m.makeRotationY(-Math.PI / 2); at.makeTranslation(-l / 2 - out, b, a); }
    else if (face === '+y') { m.makeRotationX(-Math.PI / 2); at.makeTranslation(a, h + out, b); }
    else { m.makeRotationX(Math.PI / 2); at.makeTranslation(a, -out, b); }
    this.add(new THREE.PlaneGeometry(wide, high), tint, at.multiply(m));
  }

  done(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.list);
    if (!merged) throw new Error('streetGoodsMesh: pieces do not merge');
    return merged;
  }
}

/** Stencil letters by their strokes on a field of 1 by 1, from the lower left: [x, y, wide, high]. No word is spelt. */
const T = 0.22;
const STENCIL: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0, 0, T, 1], [T, 0, 0.6, T]], // L
  [[0, 1 - T, 0.9, T], [0.45 - T / 2, 0, T, 0.72]], // T
  [[0, 0, T, 1], [0.7, 0, T, 1], [T + 0.05, 0.4, 0.4, T]], // H
  [[0, 0, T, 1], [T + 0.05, 0, 0.5, T], [T + 0.05, 1 - T, 0.5, T]], // C
  [[0, 0, T, 1], [T + 0.05, 1 - T, 0.5, T], [T + 0.05, 0.4, 0.36, T]], // F
  [[0.3, 0, T, 1]], // 1
];
/** A row of stencilled letters and figures. */
function markRow(p: Pieces, size: readonly [number, number, number], face: Face, mid: number, y: number, room: number, high: number, rand: () => number): void {
  const black = paint('mark');
  const widths: number[] = [];
  let total = 0;
  while (widths.length < 9) {
    const wide = high * (0.55 + 0.5 * rand());
    if (total + wide > room) break;
    widths.push(wide);
    total += wide + high * 0.28;
  }
  let at = mid - total / 2;
  for (const wide of widths) {
    for (const [x, up, sx, sy] of STENCIL[Math.floor(rand() * STENCIL.length)]) p.plate(size, face, at + (x + sx / 2) * wide, y + (up + sy / 2 - 0.5) * high, sx * wide, sy * high, 0.006, black);
    at += wide + high * 0.28;
  }
}

/** A nailed board case: boards with dark between them, battens on the ends (and round a big one), stencil marks. */
function caseGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const size = spec.size;
  const [l, h, w] = size;
  const p = new Pieces();
  const board = (): THREE.Color => paint(spec.paint, 0.86 + 0.22 * rand());
  const GAP = 0.007;
  p.box(0, h / 2, 0, l - 0.01, h - 0.01, w - 0.01, paint('gap'));
  const topBoards = Math.max(2, Math.round(w / 0.11));
  for (let i = 0; i < topBoards; i++) p.plate(size, '+y', 0, -w / 2 + ((i + 0.5) * w) / topBoards, l, w / topBoards - GAP, 0, board());
  p.plate(size, '-y', 0, 0, l, w, 0, paint(spec.paint, 0.7));
  const sideBoards = Math.max(2, Math.round(h / 0.12));
  const boardH = h / sideBoards;
  for (let i = 0; i < sideBoards; i++) {
    const y = (i + 0.5) * boardH;
    p.plate(size, '+z', 0, y, l, boardH - GAP, 0, board());
    p.plate(size, '-z', 0, y, l, boardH - GAP, 0, board());
    p.plate(size, '+x', 0, y, w, boardH - GAP, 0, board());
    p.plate(size, '-x', 0, y, w, boardH - GAP, 0, board());
  }
  // Battens: two uprights on each end; a big case is framed top and bottom as well and battened on its sides.
  const big = h >= 0.55;
  const BATTEN = big ? 0.07 : 0.045;
  const PROUD = 0.02;
  for (const sx of [-1, 1]) {
    const x = sx * (l / 2 + PROUD / 2);
    for (const sz of [-1, 1]) p.box(x, h / 2, sz * (w / 2 - BATTEN / 2), PROUD, h, BATTEN, board());
    if (big) for (const y of [BATTEN / 2, h - BATTEN / 2]) p.box(x, y, 0, PROUD, BATTEN, w - 2 * BATTEN, board());
  }
  if (l >= 0.85)
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) p.box(sx * (l / 2 - BATTEN / 2), h / 2, sz * (w / 2 + PROUD / 2), BATTEN, h, PROUD, board());
  // Marks on one side and one end, on a board, clear of the battens.
  const markH = Math.min(0.06, boardH * 0.5);
  const row = Math.floor(sideBoards / 2);
  markRow(p, size, '+z', 0, (row + 0.5) * boardH, l * 0.55, markH, rand);
  if (big) markRow(p, size, '+z', -l * 0.12, (row - 0.5) * boardH, l * 0.3, markH * 0.7, rand);
  markRow(p, size, '+x', 0, (row + 0.5) * boardH, (w - 2 * BATTEN) * 0.8, markH * 0.8, rand);
  return p.done();
}

/** A filled sack lying flat: a pillow with a flatter underside, darker where it has lain, ears at the sewn mouth. */
function sackGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const [l, t, w] = spec.size;
  const small = l < 0.8;
  const [around, rings] = small ? [8, 4] : [10, 6];
  const under = t * 0.3;
  const over = t - under;
  const power = (c: number, e: number): number => Math.sign(c) * Math.abs(c) ** e;
  const positions: number[] = [];
  const colours: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const lat = -Math.PI / 2 + (Math.PI * j) / rings;
    for (let i = 0; i < around; i++) {
      const lon = (2 * Math.PI * i) / around;
      const lump = j === 0 || j === rings ? 0 : (rand() - 0.5) * 0.02;
      const x = (l / 2) * power(Math.cos(lat) * Math.cos(lon), 0.5) + lump;
      const z = (w / 2) * power(Math.cos(lat) * Math.sin(lon), 0.62) + lump;
      const up = power(Math.sin(lat), 0.75);
      positions.push(x, under + up * (up > 0 ? over : under), z);
      const shade = (0.9 + 0.14 * rand()) * (up < -0.2 ? 0.78 : 1) * (x > l * 0.4 ? 0.9 : 1);
      const c = paint(spec.paint, shade);
      colours.push(c.r, c.g, c.b);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      const c = a + around;
      const d = b + around;
      if (j > 0) index.push(a, c, b);
      if (j < rings - 1) index.push(b, c, d);
    }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  const p = new Pieces();
  const flat = body.toNonIndexed();
  const kept = flat.attributes.color.clone();
  p.add(flat, paint(spec.paint));
  flat.setAttribute('color', kept); // the worn colours, not one flat tint
  if (!small)
    for (const sz of [-1, 1]) {
      const ear = new THREE.ConeGeometry(0.04, 0.11, 4);
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(sz * 0.7, 0, -1.1));
      m.setPosition(l / 2 - 0.05, under + over * 0.35, sz * w * 0.36);
      p.add(ear, paint(spec.paint, 0.82), m);
    }
  return p.done();
}

/**
 * A wool bale in its jute pack: stuffed, so its faces belly out and its edges are round; both end caps sewn on, a seam along the
 * top where the flaps meet, corners pulled out in tufts, the brand on every upright side. Flat faces and sharp edges read as a
 * cardboard box (Gilles, 24 Dec 2026).
 */
function baleGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const [l, h, w] = spec.size;
  const ROUND = 0.1;
  const BELLY = 0.055;
  const CAP_AT = 0.8;
  // The half size before the faces belly out, so that the fullest point is the size in the table.
  const half = [l, h, w].map((v) => v / 2 / (1 + BELLY));
  /** A point of the pack from its place on a cube of -1 to 1, `out` metres proud of the skin. */
  const skin = (u: number, v: number, s: number, out = 0): THREE.Vector3 => {
    const at = new THREE.Vector3(u * half[0], v * half[1], s * half[2]);
    const core = new THREE.Vector3(
      THREE.MathUtils.clamp(at.x, ROUND - half[0], half[0] - ROUND),
      THREE.MathUtils.clamp(at.y, ROUND - half[1], half[1] - ROUND),
      THREE.MathUtils.clamp(at.z, ROUND - half[2], half[2] - ROUND)
    );
    const off = at.sub(core);
    const p = off.length() > 1e-6 ? core.add(off.setLength(ROUND + out)) : core;
    p.x *= 1 + BELLY * (1 - v * v) * (1 - s * s);
    // The side it lies on is pressed flat.
    p.y = v <= -0.99 ? -half[1] - out : p.y * (1 + BELLY * (1 - u * u) * (1 - s * s));
    p.z *= 1 + BELLY * (1 - u * u) * (1 - v * v);
    p.y += half[1];
    return p;
  };
  const across = (u: number): number => Math.sign(u) * (Math.abs(u) > 0.99 ? 1 : Math.abs(u) > 0.5 ? CAP_AT : 0.28);
  const block = new THREE.BoxGeometry(2, 2, 2, 5, 4, 4);
  const pos = block.attributes.position;
  const colour = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [u, v, s] = [across(pos.getX(i)), pos.getY(i), pos.getZ(i)];
    const q = skin(u, v, s);
    pos.setXYZ(i, q.x, q.y, q.z);
    const edge = [u, v, s].filter((c) => Math.abs(c) > 0.99).length >= 2;
    // Worn at the edges, dirty where it lay, uneven like coarse jute everywhere.
    const c = paint(spec.paint, (0.86 + 0.24 * rand()) * (edge ? 0.84 : 1) * (v < -0.6 ? 0.76 : 1));
    colour.set([c.r, c.g, c.b], i * 3);
  }
  block.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  block.computeVertexNormals();
  // One normal and one colour at a corner shared by several faces: a round edge, not a fold.
  const shared = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((c) => Math.round(c * 1e4)).join();
    const list = shared.get(key);
    if (list) list.push(i);
    else shared.set(key, [i]);
  }
  const nor = block.attributes.normal;
  const n = new THREE.Vector3();
  for (const list of shared.values()) {
    n.set(0, 0, 0);
    for (const i of list) n.add(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)));
    n.normalize();
    for (const i of list) {
      nor.setXYZ(i, n.x, n.y, n.z);
      colour.copyWithin(i * 3, list[0] * 3, list[0] * 3 + 3);
    }
  }
  const p = new Pieces();
  const flat = block.toNonIndexed();
  const kept = flat.attributes.color.clone();
  p.add(flat, paint(spec.paint));
  flat.setAttribute('color', kept);

  /** A sewn seam: a dark band along points of the cube, `side` its half width on the cube. */
  const seam = (along: readonly (readonly [number, number, number])[], side: readonly [number, number, number]): void => {
    const tris: number[] = [];
    const at = ([u, v, s]: readonly [number, number, number], k: number) => skin(u + side[0] * k, v + side[1] * k, s + side[2] * k, 0.007);
    for (let i = 0; i + 1 < along.length; i++) {
      const [a, b, c, d] = [at(along[i], -1), at(along[i], 1), at(along[i + 1], 1), at(along[i + 1], -1)];
      for (const q of [a, b, c, a, c, d]) tris.push(q.x, q.y, q.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    g.computeVertexNormals();
    p.add(g, paint(spec.paint, 0.5));
  };
  const steps = [-1, -0.5, 0, 0.5, 1];
  for (const end of [-1, 1]) {
    const u = end * CAP_AT;
    // Up one side, over the top and down the other, wound so that it faces out.
    const ring = [...steps.map((v) => [u, v, -1] as const), ...steps.slice(1).map((s) => [u, 1, s] as const), ...steps.slice(0, -1).reverse().map((v) => [u, v, 1] as const)];
    seam(ring, [-0.018, 0, 0]);
  }
  seam([-CAP_AT, -0.28, 0.28, CAP_AT].map((u) => [u, 1, 0] as const), [0, 0, 0.03]);

  // The four corners of each cap are gathered and tied off.
  for (const u of [-1, 1]) for (const v of [-1, 1]) for (const s of [-1, 1]) {
    const tuft = new THREE.ConeGeometry(0.035, 0.1, 4, 1, true);
    const at = skin(u, v < 0 ? -0.8 : 1, s, -0.01);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(u, v < 0 ? 0 : 0.7, s).normalize()));
    p.add(tuft, paint(spec.paint, 0.74 + 0.12 * rand()), m.setPosition(at));
  }

  // Brand and number: letters three inches (76 mm) high at least, on both heads and both sides (H-086).
  const LETTER = 0.095;
  for (const face of ['+x', '-x', '+z', '-z'] as const) {
    const room = face[1] === 'x' ? w * 0.5 : l * 0.34;
    markRow(p, spec.size, face, 0, h * 0.62, room, LETTER, rand);
    if (face[0] === '+') markRow(p, spec.size, face, 0, h * 0.42, room * 0.6, LETTER, rand);
  }
  return p.done();
}

/** A four-gallon tin: square, dull where it stood in the wet, a screw cap in one corner of the top. */
function tinGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const [l, h, w] = spec.size;
  const p = new Pieces();
  const shade = 0.9 + 0.15 * rand();
  p.box(0, h / 2, 0, l, h, w, (_x, y) => paint(spec.paint, y < 0.01 ? shade * 0.6 : shade));
  // Pressed rim round the top and the bottom, as the seams of a soldered tin stand proud.
  for (const y of [0.008, h - 0.008]) p.box(0, y, 0, l + 0.008, 0.016, w + 0.008, paint(spec.paint, shade * 0.8));
  p.add(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 6), paint('iron', 1.6), new THREE.Matrix4().makeTranslation(l / 2 - 0.055, h + 0.01, w / 2 - 0.055));
  return p.done();
}

/** A two-wheeled hand truck standing on its toe plate: two rails, three slats, iron wheels, plate and axle. */
function handTruckGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const [l, h] = spec.size;
  const p = new Pieces();
  const wood = (): THREE.Color => paint(spec.paint, 0.88 + 0.2 * rand());
  const iron = paint('iron');
  const railX = l / 2 - 0.08;
  for (const sx of [-1, 1]) {
    p.box(sx * railX, 0.08 + (h - 0.12) / 2, -0.03, 0.04, h - 0.12, 0.035, wood());
    p.box(sx * railX, h - 0.03, -0.085, 0.035, 0.035, 0.15, wood());
    p.add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), iron, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(sx * (l / 2 - 0.016), 0.09, -0.085));
  }
  for (const y of [0.28, 0.6, 0.92]) p.box(0, y, -0.005, 2 * railX + 0.04, 0.06, 0.018, wood());
  p.box(0, 0.09, -0.085, l - 0.06, 0.025, 0.025, iron);
  p.box(0, 0.008, 0.075, 2 * railX, 0.014, 0.2, iron);
  p.box(0, 0.06, -0.02, 2 * railX, 0.1, 0.012, iron);
  return p.done();
}

/** One thing as it normally stands or lies, its underside on the origin. */
export function goodsKindGeometry(kind: GoodsKindId, seed: number): THREE.BufferGeometry {
  const rand = dice(seed);
  const form = GOODS[kind].form;
  if (form === 'case') return caseGeometry(kind, rand);
  if (form === 'sack') return sackGeometry(kind, rand);
  if (form === 'bale') return baleGeometry(kind, rand);
  if (form === 'tin') return tinGeometry(kind, rand);
  return handTruckGeometry(kind, rand);
}

/** One item of a group, turned, leant and placed in the group's frame (goodsBox() describes the same space). */
export function goodsItemGeometry(item: GoodsItem, seed: number): THREE.BufferGeometry {
  const [l, h, w] = GOODS[item.kind].size;
  const geo = goodsKindGeometry(item.kind, seed);
  const m = new THREE.Matrix4();
  if (item.turn === 'end') m.makeRotationZ(Math.PI / 2).setPosition(h / 2, l / 2, 0);
  else if (item.turn === 'side') m.makeRotationX(Math.PI / 2).setPosition(0, w / 2, -h / 2);
  // A lean is towards the wall behind the group (-z), about the foot of the thing.
  const lean = new THREE.Matrix4().makeRotationX(-(item.lean ?? 0));
  const place = new THREE.Matrix4().makeRotationY(item.yaw).setPosition(item.at[0], item.y ?? 0, item.at[1]);
  geo.applyMatrix4(place.multiply(lean).multiply(m));
  return geo;
}

/** Left for right about the middle of a footpath group (x 0.4), so the mirrored group covers the same stretch of wall. */
const mirror = (item: GoodsItem): GoodsItem => ({ ...item, at: [0.8 - item.at[0], item.at[1]], yaw: -item.yaw });

export interface GoodsBuilder {
  readonly material: THREE.MeshStandardMaterial;
  /** One mesh per item, in the order of the table: for a group in the road, whose things come loose one by one. */
  looseGroup(id: GoodsGroupId): THREE.Mesh[];
  /** The whole group as one mesh, shared by every place that shows it: for the groups on the footpath. */
  standingGroup(id: GoodsGroupId, mirrored?: boolean): THREE.Mesh;
  /** One thing by itself, its underside on the mesh's origin. */
  single(kind: GoodsKindId, seed?: number): THREE.Mesh;
  dispose(): void;
}

export function createGoodsBuilder(): GoodsBuilder {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  material.name = 'street-goods';
  const made: THREE.BufferGeometry[] = [];
  const standing = new Map<string, THREE.BufferGeometry>();
  const mesh = (geo: THREE.BufferGeometry, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const seedOf = (id: string, i: number): number => [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) | 0, 7) + i * 977;
  return {
    material,
    looseGroup: (id) =>
      GOODS_GROUPS[id].items.map((item, i) => {
        const geo = goodsItemGeometry(item, seedOf(id, i));
        made.push(geo);
        return mesh(geo, `goods-${id}-${i}-${item.kind}`);
      }),
    standingGroup: (id, mirrored = false) => {
      const key = `${id}/${mirrored ? 'm' : 'n'}`;
      let geo = standing.get(key);
      if (!geo) {
        const items: readonly GoodsItem[] = GOODS_GROUPS[id].items;
        const merged = mergeGeometries(items.map((item, i) => goodsItemGeometry(mirrored ? mirror(item) : item, seedOf(key, i))));
        if (!merged) throw new Error(`streetGoodsMesh: group ${id} does not merge`);
        geo = merged;
        standing.set(key, geo);
        made.push(geo);
      }
      return mesh(geo, `goods-${id}`);
    },
    single: (kind, seed = 1) => {
      const geo = goodsKindGeometry(kind, seed);
      made.push(geo);
      return mesh(geo, `goods-${kind}`);
    },
    dispose: () => {
      for (const geo of made) geo.dispose();
      material.dispose();
    },
  };
}
