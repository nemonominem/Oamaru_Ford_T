// Draws the joined stores of Harbour Street and Tyne Street from their rows (C-196): harbourRows.ts says how a front is put together,
// this file knows how each part is made. Everything of one building is a handful of meshes; the town joins the whole row afterwards.
// Party walls: nothing but the front reaches past the building's own width, so two neighbours never overlap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOOR_H, bayCount, bayWidth, type BuildingSpec } from '../townBuildings';
import { HARBOUR_YARDS, type Yard } from '../harbourStreet';
import { ROOF, ironUv, ridgeHeight, roofHeightAt, roofShape } from '../townRoofs';

/** All in metres. */
const M = {
  /** The band over the top windows that carries the name; under an open gable the name stands in the gable. */
  nameBand: 1.3,
  pilaster: { w: 0.5, out: 0.12, capH: 0.34, baseH: 0.42 },
  band: { from: 0.95, everyM: 0.46, h: 0.38, out: 0.1, windowHalfM: 0.8, doorHalfM: 1.06, overHeads: 3.72 },
  quoin: { w: 0.62, h: 0.42, out: 0.17 },
  cornice: { heavy: { h: 0.42, out: 0.46 }, plain: { h: 0.2, out: 0.16 } },
  parapet: { h: 1.05, coping: 0.14 },
  baluster: { everyM: 0.42, w: 0.16 },
  crown: { share: 0.4, maxW: 5.2, h: 1.05 },
  /** A round pediment is a low arch with a moulded rim, and carries the name. */
  lunette: { share: 0.42, maxW: 7, h: 1.9, rim: 0.24 },
  urn: { everyM: 5, h: 0.72 },
  step: 0.95,
  fence: { h: 1.7, everyM: 2.4, boards: 8 },
} as const;

const rowWallTop = (b: BuildingSpec): number => b.floors * FLOOR_H + (b.row!.front.top === 'gable' ? 0.1 : M.nameBand);

export interface RowMaterials {
  wall: THREE.Material;
  base: THREE.Material;
  trim: THREE.Material;
  iron: THREE.Material;
  glass: THREE.Material;
  sign: THREE.Material;
  fence: THREE.Material;
}

/** Gathers boxes and solids of one material. */
class Parts {
  readonly list: THREE.BufferGeometry[] = [];
  box(x: number, y0: number, y1: number, z: number, sx: number, sz: number): void {
    this.list.push(new THREE.BoxGeometry(sx, y1 - y0, sz).translate(x, (y0 + y1) / 2, z));
  }
  add(g: THREE.BufferGeometry): void {
    this.list.push(g);
  }
  mesh(material: THREE.Material, name: string): THREE.Mesh | null {
    if (this.list.length === 0) return null;
    const flat = this.list.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new THREE.Mesh(mergeGeometries(flat), material);
    for (const g of new Set([...this.list, ...flat])) g.dispose();
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

function crownShape(kind: 'round' | 'triangle' | 'raised', w: number, h: number): THREE.Shape {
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

export interface RowStoreBuilt {
  group: THREE.Group;
  /** Tops of the chimneys in the building's frame, one a flue. */
  flues: THREE.Vector3[];
  wallTop: number;
}

/**
 * One store in its own frame: x along the front, z towards the street, y from its floor. `footY` is how far the walls go down below it,
 * `groundAt(x, z)` the ground in the same frame, for the steps at the doors.
 */
export function buildRowStore(b: BuildingSpec, mats: RowMaterials, sign: { u0: number; u1: number; v0: number; v1: number; aspect: number }, footY: number, groundAt: (x: number, z: number) => number): RowStoreBuilt {
  const row = b.row!;
  const front = row.front;
  const [w, d, zf] = [b.w, b.d, b.d / 2];
  const top = rowWallTop(b);
  const [wall, trim, base] = [new Parts(), new Parts(), new Parts()];
  wall.box(0, 0.42, top, 0, w, d);
  base.box(0, footY, 0.42, 0, w, d);

  const bays = bayCount(b);
  const bay = bayWidth(b);
  const lines = Array.from({ length: bays + 1 }, (_, i) => (i - bays / 2) * bay);
  if (front.bands) {
    // Channelled courses on the piers between the openings, one unbroken course over their heads, dressed blocks at both ends.
    const P = M.band;
    const mid = Math.floor(bays / 2);
    const clear = (k: number) => (k === mid ? P.doorHalfM : P.windowHalfM);
    const centre = (k: number) => (k - bays / 2 + 0.5) * bay;
    for (let k = 0; k <= bays; k++) {
      const x0 = k === 0 ? -w / 2 : centre(k - 1) + clear(k - 1);
      const x1 = k === bays ? w / 2 : centre(k) - clear(k);
      for (let y = P.from; y + P.h < P.overHeads; y += P.everyM) wall.box((x0 + x1) / 2, y, y + P.h, zf + P.out / 2, x1 - x0, P.out);
      base.box((x0 + x1) / 2, 0, P.from - 0.06, zf + P.out / 2 + 0.03, x1 - x0, P.out + 0.06);
    }
    wall.box(0, P.overHeads, P.overHeads + 0.34, zf + P.out / 2, w, P.out);
    const Q = M.quoin;
    for (const side of [-1, 1]) {
      for (let i = 0, y = P.from; y + Q.h < P.overHeads + 0.4; i++, y += Q.h + 0.04) {
        const qw = i % 2 ? Q.w : Q.w * 0.62;
        trim.box(side * (w / 2 - qw / 2), y, y + Q.h, zf + Q.out / 2, qw, Q.out);
      }
    }
  }
  if (front.pilasters) {
    const P = M.pilaster;
    for (const x of lines) {
      const cx = Math.max(-w / 2 + P.w / 2 + 0.06, Math.min(w / 2 - P.w / 2 - 0.06, x));
      const y1 = b.floors * FLOOR_H - 0.06;
      trim.box(cx, 0.42 + P.baseH, y1 - P.capH, zf + P.out / 2, P.w, P.out);
      trim.box(cx, 0, 0.42 + P.baseH, zf + P.out / 2 + 0.04, P.w + 0.1, P.out + 0.08);
      trim.box(cx, y1 - P.capH, y1 - P.capH * 0.45, zf + P.out / 2 + 0.03, P.w + 0.08, P.out + 0.06);
      trim.box(cx, y1 - P.capH * 0.45, y1, zf + P.out / 2 + 0.07, P.w + 0.18, P.out + 0.14);
    }
  }
  for (let f = 1; f < b.floors; f++) trim.box(0, f * FLOOR_H - 0.12, f * FLOOR_H + 0.12, zf + 0.05, w, 0.1);

  let signY = b.floors * FLOOR_H + M.nameBand * 0.5;
  let signH: number = M.nameBand * 0.72;
  let signW = w * 0.86;
  let signZ = zf + 0.03;
  if (front.top === 'gable') {
    const rise = ridgeHeight(b.roof, w, d);
    // Raked copings and the name in the gable (H-128: Maude's two gables stand open to the street).
    for (const side of [-1, 1]) {
      const len = Math.hypot(w / 2, rise);
      const g = new THREE.BoxGeometry(len, 0.18, 0.3).rotateZ(-side * Math.atan2(rise, w / 2)).translate((side * w) / 4, top + rise / 2, zf + 0.06);
      trim.add(g);
    }
    [signY, signH, signW] = [top + rise * 0.3, 0.7, w * 0.5];
  } else {
    const C = M.cornice[front.cornice];
    trim.box(0, top, top + C.h * 0.45, zf + C.out * 0.25 - 0.2, w, C.out * 0.5 + 0.4);
    trim.box(0, top + C.h * 0.45, top + C.h, zf + C.out * 0.5 - 0.2, w, C.out + 0.4);
    if (front.cornice === 'heavy') {
      const n = Math.floor(w / 0.8);
      for (let i = 0; i < n; i++) trim.box(-w / 2 + ((i + 0.5) * w) / n, top - 0.24, top, zf + 0.13, 0.22, 0.26);
    }
    const [y0, y1] = [top + C.h, top + C.h + M.parapet.h];
    const T = ROOF.parapetThick;
    const C2 = front.crown === 'round' ? M.lunette : M.crown;
    const crownW = front.crown ? Math.min(C2.maxW, w * C2.share) : 0;
    if (front.top === 'balustrade') {
      const B = M.baluster;
      trim.box(0, y0, y0 + 0.16, zf - T / 2, w, T);
      trim.box(0, y1 - 0.18, y1, zf - T / 2, w, T + 0.06);
      const piers = [-w / 2 + 0.3, w / 2 - 0.3];
      for (const x of piers) trim.box(x, y0 + 0.16, y1 - 0.18, zf - T / 2, 0.6, T);
      const n = Math.floor((w - 1.2) / B.everyM);
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.6 + ((i + 0.5) * (w - 1.2)) / n;
        if (Math.abs(x) > crownW / 2) trim.box(x, y0 + 0.16, y1 - 0.18, zf - T / 2, B.w, B.w);
      }
      if (crownW) wall.box(0, y0 + 0.16, y1 - 0.18, zf - T / 2, crownW, T - 0.02);
    } else {
      wall.box(0, y0, y1 - M.parapet.coping, zf - T / 2, w, T);
      trim.box(0, y1 - M.parapet.coping, y1, zf - T / 2, w, T + 0.14);
    }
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
        [signY, signH, signW, signZ] = [y1 + h * 0.36, h * 0.46, crownW * 0.7, zf + 0.06];
      } else trim.add(solid(crownW, h, T + 0.1, zf - T - 0.05));
    }
    if (front.urns) {
      const n = Math.max(1, Math.round(w / M.urn.everyM));
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + 0.3 + (i * (w - 0.6)) / n;
        if (Math.abs(x) < crownW / 2 + 0.4) continue;
        trim.add(new THREE.LatheGeometry([[0.14, 0], [0.1, 0.12], [0.26, 0.4], [0.2, 0.56], [0.05, M.urn.h]].map(([r, y]) => new THREE.Vector2(r, y)), 8).translate(x, y1, zf - T / 2));
      }
    }
  }

  // A step at each street door where the ground lies lower than the floor.
  for (const side of row.through ? [1, -1] : [1]) {
    const z = side * (zf + M.step / 2);
    const low = Math.min(groundAt(-1.5, z), groundAt(1.5, z));
    if (low < -0.06) base.box(0, low - 0.3, 0.04, z, 3.2, M.step);
  }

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
  for (const [points, material, name] of [[shape.iron, mats.iron, 'roof'], [shape.wall, mats.wall, 'gables'], [shape.pale, mats.trim, 'lantern'], [shape.glass, mats.glass, 'dormers']] as const) {
    if (points.length === 0) continue;
    const g = new THREE.BufferGeometry();
    const uv: number[] = [];
    const scale = points === shape.iron ? [1 / 30.7, 1 / 24] : [1 / 8, 1 / 8];
    for (let k = 0; k < points.length; k += 3) for (const [u, v] of ironUv(points[k], points[k + 1], points[k + 2])) uv.push(u * scale[0], v * scale[1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.position.y = top;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  const fit = Math.min(signW, signH * sign.aspect);
  const board = new THREE.PlaneGeometry(fit, fit / sign.aspect).translate(0, signY, signZ);
  const uv = board.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, sign.u0 + uv.getX(i) * (sign.u1 - sign.u0), sign.v0 + uv.getY(i) * (sign.v1 - sign.v0));
  const name = new THREE.Mesh(board, mats.sign);
  name.name = 'sign';
  group.add(name);
  for (const mesh of [wall.mesh(mats.wall, 'walls'), base.mesh(mats.base, 'base'), trim.mesh(mats.trim, 'trim')]) if (mesh) group.add(mesh);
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

/** Close-boarded fences round the yards of the stores, on every side no building closes. */
export function buildYardFences(groundAt: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh {
  const parts = new Parts();
  const F = M.fence;
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / F.everyM));
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let i = 0; i < n; i++) {
      const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / n, z0 + ((z1 - z0) * (i + 0.5)) / n];
      const y = groundAt(x, z);
      const long = len / n;
      // Upright boards of uneven height with a gap between two.
      const pitch = long / F.boards;
      for (let k = 0; k < F.boards; k++) {
        const off = (k + 0.5) * pitch - long / 2;
        const tall = F.h + 0.05 * Math.sin((i * F.boards + k) * 12.9);
        parts.box(alongX ? x + off : x, y - 0.25, y + tall, alongX ? z : z + off, alongX ? pitch - 0.025 : 0.03, alongX ? 0.03 : pitch - 0.025);
      }
      parts.box(x0 + ((x1 - x0) * i) / n, y - 0.3, y + F.h + 0.14, z0 + ((z1 - z0) * i) / n, 0.14, 0.14);
    }
  };
  const inset = 0.1;
  for (const y of HARBOUR_YARDS) {
    const r: Yard = y;
    const [a, b, c, d] = [r.minX + inset, r.maxX - inset, r.minZ + inset, r.maxZ - inset];
    if (!r.open.includes('north')) run(a, c, b, c);
    if (!r.open.includes('south')) run(a, d, b, d);
    if (!r.open.includes('west')) run(a, c, a, d);
    if (!r.open.includes('east')) run(b, c, b, d);
  }
  return parts.mesh(material, 'yard-fences')!;
}
