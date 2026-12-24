/**
 * C-159: draws the goods of streetGoods.ts. One builder for every case, sack, bale, tin and hand truck in the game,
 * wherever it stands (road, footpath, Race barricade). What a thing is, how big, and where it stands in its group all
 * come from that table; this file only knows how each form is put together.
 *
 * No textures: boards, battens, stencil marks and worn jute are geometry and vertex colours, drawn by one material.
 * A case is about 110 to 250 triangles, a sack 140, a bale 150, a hand truck 200.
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
function dice(seed: number): () => number {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Collects coloured pieces and hands them back as one geometry (position, normal, color; no uv). */
class Pieces {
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

/** A row of stencil blocks standing for lettering: block sizes vary, no word is spelt. */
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
    p.plate(size, face, at + wide / 2, y, wide, high, 0.006, black);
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

/** A pressed bale in its pack: a block with bulged faces and drawn-in corners, darker caps, the owner's brand in blocks. */
function baleGeometry(kind: GoodsKindId, rand: () => number): THREE.BufferGeometry {
  const spec = GOODS[kind];
  const size = spec.size;
  const [l, h, w] = size;
  const bulge = (x: number, y: number, z: number): [number, number, number] => {
    const [u, v, s] = [x / (l / 2), y / (h / 2), z / (w / 2)];
    const corner = (Math.abs(u) > 0.99 ? 1 : 0) + (Math.abs(v) > 0.99 ? 1 : 0) + (Math.abs(s) > 0.99 ? 1 : 0) >= 2 ? 0.975 : 1;
    return [
      x * (1 + 0.035 * (1 - v * v) * (1 - s * s)) * corner,
      y * (1 + 0.04 * (1 - u * u) * (1 - s * s)) * corner + h / 2,
      z * (1 + 0.04 * (1 - u * u) * (1 - v * v)) * corner,
    ];
  };
  const block = new THREE.BoxGeometry(l, h, w, 4, 3, 3);
  const pos = block.attributes.position;
  const nor = block.attributes.normal;
  const colour = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const cap = Math.abs(nor.getX(i)) > 0.5;
    const c = paint(spec.paint, (cap ? 0.86 : 0.95) + 0.1 * rand());
    colour.set([c.r, c.g, c.b], i * 3);
    pos.setXYZ(i, ...bulge(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  block.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  block.computeVertexNormals();
  const p = new Pieces();
  const flat = block.toNonIndexed();
  const kept = flat.attributes.color.clone();
  p.add(flat, paint(spec.paint));
  flat.setAttribute('color', kept);
  // Brand and number: letters three inches (76 mm) high at least, on the head and on one face (H-086).
  const LETTER = 0.085;
  const head = bulge(l / 2, 0, 0)[0] - l / 2;
  const face = bulge(0, 0, w / 2)[2] - w / 2;
  const grown: [number, number, number] = [l + 2 * head, h, w];
  markRow(p, grown, '+x', 0, h * 0.62, w * 0.5, LETTER, rand);
  markRow(p, grown, '+x', 0, h * 0.4, w * 0.3, LETTER, rand);
  const wide: [number, number, number] = [l, h, w + 2 * face];
  markRow(p, wide, '+z', 0, h * 0.6, l * 0.3, LETTER, rand);
  markRow(p, wide, '+z', 0, h * 0.4, l * 0.2, LETTER, rand);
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
