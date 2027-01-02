// How each part of a store's front is made (C-196): boxes, mouldings, arches, urns, scrolls. What stands where comes placed in metres
// from frontLayout.ts; nothing here knows a store. rowStores.ts joins what is gathered here into a handful of meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FrontLayout, Placed } from '../frontLayout';
import type { Breaks, Motif, Runs } from '../frontMeasures';
import { isDoorway, type Opening } from '../openings';
import { ROOF } from '../townRoofs';
import { Skin, archMoulding, dressedStone, endCap, insetOutline, levelMoulding, squareMoulding } from './mouldings';
import { gate, railing } from './ironwork';
import { CAPITAL_FACE, ORNAMENTS, type OrnamentShape } from './ornaments';
import type { GasLight } from '../streetLamp';

/** All in metres. */
const M = {
  /** The openings' own green (openingsMaterial.ts), over the light stone of the fronts. */
  frameGreen: [0.028, 0.085, 0.058],
  /** The bars of the sashes in it (H-031), as uRed of openingsMaterial.ts. */
  sashRed: [0.225, 0.031, 0.03],
  /** How light painted iron is beside the stone. */
  iron: 0.2,
  /** Glass that is seen from far below, and slates that have gone green. */
  pane: [0.05, 0.06, 0.07],
  /** Glass high under the sky, seen from the street: it mirrors it. */
  skyPane: [0.2, 0.22, 0.23],
  slates: [0.13, 0.2, 0.16],
  pilaster: { cap: 0.3, foot: 0.4 },
  /** Joints every `everyM` over a plinth, heavy blocks at both ends; the skin of dressed stone stands `out` before the wall. */
  band: { from: 0.42, plinth: 0.94, everyM: 0.42, out: 0.2, joint: 0.045, round: 0.5 },
  quoin: { gap: 0.06, out: 0.12, splits: [0.36, 0.58] },
  /** A pier of cut blocks: a foot, courses parted by channels cut into the pier, a cap; the cornice breaks forward over it. */
  blocks: { everyM: 0.5, gap: 0.045, deep: 0.05, foot: 0.5, cap: 0.26, over: 0.05, forward: 0.1 },
  baluster: { foot: 0.14, coping: 0.15 },
  bracket: { w: 0.2, share: 0.62 },
  rose: 0.17,
} as const;
/** Of the arcs: pieces to a half round. */
const ARC = 12;
/** Pediments stand against the sky, where corners show. */
const ARC_SKY = 28;

export type Point = [x: number, y: number];
/** Between the smooth margin of a dressed stone and its worked face, m. */
const SUNK = 0.012;
/** The joint round a dressed stone, and how far before the wall its ground lies, m. */
const [JOINT, BED] = [0.012, 0.132];
/** Pieces to a half round where a moulding is seen from near. */
const ARC_FINE = 20;
/** Circle through both ends of an arch and its crown. */
export function archCircle(half: number, rise: number): { r: number; drop: number } {
  const r = (half * half + rise * rise) / (2 * rise);
  return { r, drop: r - rise };
}
/** Points of the arch from left to right: ends at x0 and x1 on `spring`, crown at `top`. `inset` moves it in, round the same middle. */
export function archPoints(x0: number, x1: number, spring: number, top: number, inset = 0, n: number = ARC): Point[] {
  const { r, drop } = archCircle((x1 - x0) / 2, top - spring);
  const [cx, cy, R] = [(x0 + x1) / 2, spring - drop, r - inset];
  const from = Math.asin(Math.max(-1, Math.min(1, drop / R)));
  const steps = Math.max(5, Math.round((n * (Math.PI - 2 * from)) / Math.PI));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI - from - ((Math.PI - 2 * from) * i) / steps;
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  });
}
const shapeOf = (points: readonly Point[]): THREE.Shape => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/** Gathers boxes and solids of one material. */
export class Parts {
  readonly list: THREE.BufferGeometry[] = [];
  /** `covered`: the side that lies on another stone or on the ground, where nobody sees it. */
  box(x: number, y0: number, y1: number, z: number, sx: number, sz: number, covered?: 'top' | 'foot'): void {
    const g = new THREE.BoxGeometry(sx, y1 - y0, sz).translate(x, (y0 + y1) / 2, z);
    // Six corners a side in the index, in the order +x, -x, +y, -y, +z, -z.
    if (covered) g.setIndex(Array.from(g.index!.array).filter((_, i) => Math.floor(i / 6) !== (covered === 'top' ? 2 : 3)));
    this.list.push(g);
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
    const { min, max } = solid;
    this.list.forEach((g, n) => {
      const p = g.attributes.position.array;
      const inside = new Uint8Array(p.length / 3);
      for (let i = 0; i < inside.length; i++) {
        const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
        inside[i] = +(x >= min.x && x <= max.x && y >= min.y && y <= max.y && z >= min.z && z <= max.z);
      }
      const index = g.index?.array;
      const corners = index?.length ?? inside.length;
      const keep = new Uint32Array(corners);
      let kept = 0;
      for (let i = 0; i < corners; i += 3) {
        const [a, b, c] = index ? [index[i], index[i + 1], index[i + 2]] : [i, i + 1, i + 2];
        if (inside[a] && inside[b] && inside[c]) continue;
        keep[kept++] = a;
        keep[kept++] = b;
        keep[kept++] = c;
      }
      if (kept === corners) return;
      const out = new THREE.BufferGeometry();
      for (const [name, { array, itemSize }] of Object.entries(g.attributes)) {
        const to = new Float32Array(kept * itemSize);
        for (let i = 0; i < kept; i++) for (let c = 0; c < itemSize; c++) to[i * itemSize + c] = array[keep[i] * itemSize + c];
        out.setAttribute(name, new THREE.BufferAttribute(to, itemSize));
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
    // Mouldings bring the light in their hollows with them (mouldings.ts); all else sees the whole sky.
    const lit = flat.flatMap((g) => (g.attributes.lit ? Array.from(g.attributes.lit.array) : new Array<number>(g.attributes.position.count).fill(1)));
    const dye = flat.flatMap((g) => (g.attributes.dye ? Array.from(g.attributes.dye.array) : new Array<number>(g.attributes.position.count * 3).fill(1)));
    for (const g of flat) { g.deleteAttribute('lit'); g.deleteAttribute('dye'); }
    const mesh = new THREE.Mesh(mergeGeometries(flat), material);
    for (const g of new Set([...this.list, ...flat])) g.dispose();
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    if (shade) {
      const at = mesh.geometry.attributes.position;
      const colour = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) {
        // Dirt is brown: it takes more of the blue than of the red. A hollow is only darker: browned as well, brackets looked gilded in the sun.
        const dirt = shade(at.getY(i));
        const s = dirt * lit[i] ** 1.5;
        colour.set([s * tint[0] * dye[i * 3], s * (0.9 + 0.1 * dirt) * tint[1] * dye[i * 3 + 1], s * (0.76 + 0.24 * dirt) * tint[2] * dye[i * 3 + 2]], i * 3);
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    }
    return mesh;
  }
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
  const outline = new THREE.Shape(s.getPoints(5).map((q) => new THREE.Vector2(x0 + side * q.x, y0 + q.y)));
  stone.add(new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false }).translate(0, 0, front - thick));
  // The line cut into the face winds in towards an eye.
  for (const [cx, cy, big, turns, steps, start] of [[R, R, R * 0.8, 1.6, 14, Math.PI * 0.25], [long - r, r, r * 0.72, 1.1, 6, Math.PI * 0.6]]) {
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

/** The urn on a parapet, 1 m high on y 0: outline read off Meek's right-hand urn in the photograph of about 1882 (REF-037): foot, stem, bowl, rim, stepped lid, knob. */
export const urnGeometry = (): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[0.27, 0], [0.25, 0.05], [0.09, 0.1], [0.078, 0.21], [0.25, 0.29], [0.26, 0.41], [0.295, 0.46], [0.295, 0.51], [0.21, 0.56], [0.19, 0.64], [0.12, 0.69], [0.1, 0.83], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
const URN = { h: 1, w: 0.59 };
/** A turned baluster: full belly low down, narrow neck, a cap (REF-037); as shares of its height (Harbour Board, street view 2025), the belly no wider than leaves a gap. */
const baluster = (h: number, every: number, belly = 0.18): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[0.1, 0], [belly, 0.3], [0.07, 0.78], [0.12, 1]].map(([r, y]) => new THREE.Vector2(r * Math.min(h, (every * 0.41) / belly), y * h)), 5);

/** A wall cut in courses up to `top`, with a joint along each that breaks upwards round every arch, as in the photograph. */
export function bandedWall(w: number, zf: number, openings: readonly Opening[], top: number, ends: number, stone: Parts, joint: Parts, every: number = M.band.everyM, plinth: number = M.band.plinth): void {
  const P = { ...M.band, everyM: every, plinth };
  const Q = M.quoin;
  const list = [...openings].sort((a, b) => a.u - b.u);
  const arches = list.map((o) => {
    const half = o.w / 2 + 0.04;
    const rise = (o.rise * half) / (o.w / 2);
    const { r, drop } = archCircle(half, rise);
    const spring = o.y1 - o.rise;
    return { u: o.u, half, r, spring, crown: spring + rise, middle: spring - drop, door: isDoorway(o.kind), foot: isDoorway(o.kind) ? P.from : o.y0 };
  });
  type Arch = (typeof arches)[number];
  const outline = (a: Arch): Point[] => [[a.u - a.half, a.foot], ...archPoints(a.u - a.half, a.u + a.half, a.spring, a.crown), [a.u + a.half, a.foot]];
  const skin = shapeOf([[-w / 2, P.from], ...arches.filter((a) => a.door).flatMap(outline), [w / 2, P.from], [w / 2, top], [-w / 2, top]]);
  for (const a of arches) if (!a.door) skin.holes.push(new THREE.Path(outline(a).reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  stone.add(new THREE.ExtrudeGeometry(skin, { depth: P.out, bevelEnabled: false }).translate(0, 0, zf));
  // Plinth between the doors.
  let from = -w / 2;
  for (const a of [...arches.filter((q) => q.door), { u: w / 2, half: 0 }]) {
    stone.box((from + a.u - a.half) / 2, 0, P.plinth, zf + (P.out + 0.08) / 2, a.u - a.half - from, P.out + 0.08);
    from = a.u + a.half;
  }
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.03) return;
    joint.add(new THREE.PlaneGeometry(len, P.joint).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, zf + P.out + 0.02));
  };
  const courses: number[] = [];
  for (let y = P.plinth + P.everyM; y < top - 0.1; y += P.everyM) courses.push(y);
  const end = w / 2 - ends;
  /** Where the joint at height y meets an arch: at its jamb, or where the stones round the arch end; null: it runs over it. */
  const reach = (a: Arch, y: number): number | null => {
    if (y <= a.spring) return y > a.foot ? a.half : null;
    const up = y - a.middle;
    if (up > a.r + P.round) return null;
    return up / Math.tan(Math.min(Math.asin(Math.min(1, up / (a.r + 0.35))), 1.15));
  };
  for (const y of courses) {
    let x = -end;
    for (const a of arches) {
      const away = reach(a, y);
      if (away === null) continue;
      if (a.u - away > x) line(x, y, a.u - away, y);
      if (y > a.spring) {
        const up = y - a.middle;
        const k = a.r / Math.hypot(away, up);
        for (const side of [-1, 1]) line(a.u + side * away * k, a.middle + up * k, a.u + side * away, y);
      }
      x = Math.max(x, a.u + away);
    }
    if (end > x) line(x, y, end, y);
  }
  // The key stone over each arch.
  for (const a of arches) for (const side of [-1, 1]) line(a.u + side * 0.08, a.crown, a.u + side * 0.14, Math.min(top, a.crown + P.round));
  if (!ends) return;
  // Blocks at both ends, cut apart by deep channels, the upright one now left, now right.
  for (const side of [-1, 1]) {
    const middle = side * (w / 2 - ends / 2);
    joint.add(new THREE.PlaneGeometry(ends, top - P.plinth).translate(middle, (top + P.plinth) / 2, zf + P.out + 0.02));
    [P.plinth, ...courses].forEach((y, i) => {
      const y1 = Math.min(y + P.everyM, top) - Q.gap;
      if (y1 - y < 0.12) return;
      const cut = ends * Q.splits[i % 2];
      const at = middle - ends / 2;
      stone.stone(at + (cut - Q.gap / 2) / 2, y, y1, zf + P.out, cut - Q.gap / 2, Q.out);
      stone.stone(at + (cut + Q.gap / 2 + ends) / 2, y, y1, zf + P.out, ends - cut - Q.gap / 2, Q.out);
    });
  }
}

/** Cuts a surface along level lines, so that light and dirt baked into its corners can change there. */
function cutAt(g: THREE.BufferGeometry, ys: readonly number[]): THREE.BufferGeometry {
  let faces: number[][][] = [];
  const flat = g.index ? g.toNonIndexed() : g;
  const [p, n] = [flat.attributes.position, flat.attributes.normal];
  for (let i = 0; i < p.count; i += 3) faces.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k), n.getX(i + k), n.getY(i + k), n.getZ(i + k)]));
  for (const y of ys) {
    faces = faces.flatMap((f) => {
      const part = (above: boolean): number[][] => f.flatMap((a, k) => {
        const b = f[(k + 1) % f.length];
        const inside = (q: number[]) => (above ? q[1] >= y : q[1] <= y);
        const cross = (a[1] - y) * (b[1] - y) < 0 ? [a.map((v, c) => (c === 1 ? y : v + ((b[c] - v) * (y - a[1])) / (b[1] - a[1])))] : [];
        return [...(inside(a) ? [a] : []), ...cross];
      });
      return [part(false), part(true)].filter((q) => q.length > 2);
    });
  }
  const corners = faces.flatMap((f) => Array.from({ length: f.length - 2 }, (_, k) => [f[0], f[k + 1], f[k + 2]]).flat());
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.slice(0, 3)), 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.slice(3)), 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap((c) => [(c[0] + c[2]) / STONE_M[0], c[1] / STONE_M[1]]), 2));
  return out;
}
/** Lays the wall's picture of cut stone on a surface in metres. */
export function metresUv(g: THREE.BufferGeometry): void {
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / STONE_M[0], p.getY(i) / STONE_M[1]);
}
const STONE_M = [8, 5.5] as const;
/** The face of a wall whose openings lie `deep` behind it, with the holes cut for them: from its back at zf - deep to zf. */
export function piercedWall(w: number, y0: number, y1: number, zf: number, deep: number, voids: FrontLayout['voids'], cuts: readonly number[]): THREE.BufferGeometry {
  const holes = voids.map(({ box: [a, b, c, d], arch }): Point[] => [[a, b], [c, b], [c, d], ...(arch ? archPoints(arch[0], arch[1], d, arch[2], 0, ARC_FINE).reverse() : []), [a, d]]);
  // A doorway is open at its foot: there the outline runs round it.
  const doors = holes.filter((h) => h[0][1] <= 0.01).sort((a, b) => a[0][0] - b[0][0]);
  const shape = shapeOf([[-w / 2, y0], ...doors.flatMap((h): Point[] => [[h[0][0], y0], ...[...h.slice(2)].reverse(), [h[1][0], y0]]), [w / 2, y0], [w / 2, y1], [-w / 2, y1]]);
  for (const h of holes) if (!doors.includes(h)) shape.holes.push(new THREE.Path([...h].reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  return cutAt(new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }).translate(0, 0, zf - deep), cuts);
}

export interface FrontStone {
  /** Of the wall's own stone. */
  wall: Parts;
  /** Dressed stone: `trim` throws shadows, `relief` lies flat on the wall, under a bolder moulding, or is too fine for its shadow to be missed. */
  trim: Parts;
  relief: Parts;
  /** Shade in channels and cut lines. */
  joint: Parts;
  /** Drawn for the distance: no margins, outlines of three lines. */
  far?: boolean;
  /** Where plain faces go that look the same near and far: a front of mouldings draws them once. Else they are `relief`. */
  faces?: Parts;
  /** How deep the openings lie: ends of mouldings go back that far. */
  reveal?: number;
  /** Ends of mouldings on a portico go back to the wall, those along the wall of a free building to its rear, m. */
  root?: number;
  /** Takes the things that are modelled once for all fronts (ornaments.ts), each with its place in the building. */
  ornaments?: { shape: OrnamentShape | GasLight; at: THREE.Matrix4 }[];
  /** Takes the dials, whose hands go: where each lies and its radius, m. */
  clocks?: { at: THREE.Matrix4; r: number }[];
}

/** Outlines of the wedge stones round an arch, against the clock. */
function wedgeOutlines(p: Extract<Placed['part'], { is: 'wedges' }>, mid: number, foot: number, unit: number): Point[][] {
  const at = (deg: number, r: number, side: 1 | -1): Point => [mid + side * Math.cos((deg * Math.PI) / 180) * r * unit, foot + Math.sin((deg * Math.PI) / 180) * r * unit];
  return p.joints.slice(1).flatMap((b, i) => {
    const a = p.joints[i];
    // A hair's breadth between two stones, where the joint shows.
    const gap = Math.max(0.35, ((0.007 / (a[1] * unit)) * 180) / Math.PI);
    // Back and belly of a stone are bent: one corner more in the middle of each.
    const half = (a[0] + b[0]) / 2;
    const right: Point[] = [at(a[0] + gap, a[1], 1), at(a[0] + gap, a[2], 1), at(half, (a[2] + b[2]) / 2, 1), at(b[0] - gap, b[2], 1), at(b[0] - gap, b[1], 1), at(half, (a[1] + b[1]) / 2, 1)];
    return [right, right.map(([x, y]): Point => [2 * mid - x, y]).reverse()];
  });
}
const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const keyOutline = (p: Extract<Placed['part'], { is: 'key' }>, x0: number, y0: number, x1: number, y1: number): Point[] => {
  const cut = ((x1 - x0) * (1 - p.foot)) / 2;
  return [[x0 + cut, y0], [x1 - cut, y0], [x1, y1], [x0, y1]];
};

const LEAF_THICK = 0.24;
/** Its face before the wall, m: flush with the block it stands on, or whoever looks up from the street sees only its tip. */
const LEAF_OUT = 0.1;
/** Middle, size and turn of each rough stone round an opening: jambs on both sides, then three round the arch. */
function roughStones(p: Extract<Placed['part'], { is: 'rough stones' }>, x0: number, x1: number, y1: number, at: Placed['at']): [x: number, y: number, w: number, h: number, turn: number][] {
  const [i0, , i1, top] = [...at(p.inner[0], p.inner[1]), ...at(p.inner[2], p.inner[3])];
  const list: ReturnType<typeof roughStones> = p.jambs.flatMap(([a, b]) => {
    const [ya, yb] = [at(0, a)[1], at(0, b)[1]];
    return [[(x0 + i0) / 2, (ya + yb) / 2, i0 - x0, yb - ya, 0], [(i1 + x1) / 2, (ya + yb) / 2, x1 - i1, yb - ya, 0]] as ReturnType<typeof roughStones>;
  });
  const [mid, r, deep] = [(i0 + i1) / 2, (i1 - i0) / 2, y1 - top];
  for (const a of [Math.PI / 4, 0, -Math.PI / 4]) list.push([mid - Math.sin(a) * (r + deep / 2), top - r + Math.cos(a) * (r + deep / 2), r * 0.46, deep, a]);
  return list;
}

/** Everything of a front that is carved in low relief, as pictures: middle, size, how far out, turn. */
export function frontCarvings(parts: readonly Placed[]): { motif: Motif; x: number; y: number; w: number; h: number; out: number; turn: number; /** Only this much of the picture, laid in metres, `coarse` times larger. */ outline?: Point[]; coarse?: number }[] {
  const worked = (outline: Point[], out: number, margin: number, coarse = 1): ReturnType<typeof frontCarvings>[number] => {
    const field = insetOutline(outline, margin);
    const [xs, ys] = [field.map((q) => q[0]), field.map((q) => q[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { motif: coarse > 1 ? 'deep worm' : 'worm', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, out: out - SUNK + 0.004, turn: 0, outline: field, coarse };
  };
  return parts.flatMap((q): ReturnType<typeof frontCarvings> => (q.fore ? carved(q).map((c) => ({ ...c, out: c.out + q.fore })) : carved(q)));
  function carved({ part: p, box: [x0, y0, x1, y1], unit, at }: Placed): ReturnType<typeof frontCarvings> {
    const [x, y, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
    if (p.is === 'carving') return [{ motif: p.motif, x, y, w, h, out: p.out ?? 0.03, turn: 0 }];
    if (p.is === 'leaf') return [{ motif: 'leaf', x, y, w, h, out: (p.out ?? LEAF_OUT) + 0.01, turn: 0 }];
    if (p.is === 'pier' && p.capital) return [{ motif: 'capital', x, y: y1 - p.capital * unit * 0.57, w: w + 0.12, h: p.capital * unit * 0.86, out: p.out + 0.07, turn: 0 }];
    if (p.is === 'wedges' && p.face === 'worm') return wedgeOutlines(p, x, y0, unit).map((o) => worked(o, p.out, p.margin * unit, p.coarse));
    if (p.is === 'key' && p.face === 'worm') return [worked(keyOutline(p, x0, y0, x1, y1), p.out, (p.margin ?? 0) * unit, p.coarse)];
    if (p.is === 'stone' && p.face === 'worm') return [worked(rectangle(x0, y0, x1, y1), p.out, p.margin * unit, p.coarse)];
    if (p.is === 'rough stones') return roughStones(p, x0, x1, y1, at).map(([sx, sy, sw, sh, turn]) => ({ motif: 'pits', x: sx, y: sy, w: sw, h: sh, out: p.out + 0.01, turn }));
    return [];
  }
}

const arcPath = (cx: number, cy: number, r: number, n: number): { p: Point; n: Point }[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (Math.PI * i) / n; return { p: [cx + Math.cos(a) * r, cy + Math.sin(a) * r], n: [Math.cos(a), Math.sin(a)] }; });

/** Front and sides of a pilaster from y0 to y1 with `n` hollows cut into its face; they end a little short of base and cap. */
function flutedFace(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, n: number): THREE.BufferGeometry {
  const g = new Skin();
  const pitch = (x1 - x0) / (n + 0.4);
  const half = pitch * 0.3;
  const end = Math.min(half * 1.6, (y1 - y0) * 0.05);
  const [a, b] = [y0 + end, y1 - end];
  const across = (l: number, r: number, c: number, d: number) => g.flat([[l, c, z1], [r, c, z1], [r, d, z1], [l, d, z1]]);
  g.flat([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [0.9, 0.5, 0.5, 0.9]);
  g.flat([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [0.5, 0.9, 0.9, 0.5]);
  across(x0, x1, y0, a);
  across(x0, x1, b, y1);
  let from = x0;
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.7) * pitch;
    across(from, c - half, a, b);
    from = c + half;
    // The hollow: three faces, the middle one deepest and darkest.
    const at: [number, number, number][] = [[c - half, z1, 0.8], [c - half * 0.5, z1 - half * 0.45, 0.66], [c + half * 0.5, z1 - half * 0.45, 0.66], [c + half, z1, 0.8]];
    for (let k = 1; k < 4; k++) {
      const [p, q] = [at[k - 1], at[k]];
      g.flat([[p[0], a, p[1]], [q[0], a, q[1]], [q[0], b, q[1]], [p[0], b, p[1]]], [p[2], q[2], q[2], p[2]]);
    }
  }
  across(from, x1, a, b);
  return g.geometry();
}
/** A twisted roll along a line: strands of length `lay` lie aslant round it. `at(t)`: a point of its middle, and which way is outward there. */
function rope(at: (t: number) => { c: readonly number[]; n: readonly number[] }, long: number, half: number, out: number, z: number, lay: number): THREE.BufferGeometry {
  const g = new Skin();
  const strands = Math.max(3, Math.round(long / lay));
  const AROUND = 4;
  // Seen from the street a strand is a bulge that runs from one edge of the roll to the other, a strand's length further on.
  const point = (t: number, s: number, swell: number): number[] => {
    const { c, n } = at(Math.min(1, Math.max(0, t)));
    const a = Math.PI * s;
    const r = swell;
    return [c[0] - n[0] * Math.cos(a) * half * r, c[1] - n[1] * Math.cos(a) * half * r, z + Math.sin(a) * out * r];
  };
  const steps = [[0, 0.8, 0.4], [0.3, 1, 1], [0.7, 1, 1], [1, 0.8, 0.4]];
  for (let i = -1; i < strands; i++) for (let k = 0; k < AROUND; k++) {
    const [s0, s1] = [k / AROUND, (k + 1) / AROUND];
    for (let m = 1; m < steps.length; m++) {
      const [p, q] = [steps[m - 1], steps[m]];
      const t = (f: number, s: number) => (i + f + s) / strands;
      if (t(q[0], s1) <= 0 || t(p[0], s0) >= 1) continue;
      // Along the line runs to the right: outward (s) is up.
      g.flat([point(t(p[0], s0), s0, p[1]), point(t(q[0], s0), s0, q[1]), point(t(q[0], s1), s1, q[1]), point(t(p[0], s1), s1, p[1])], [p[2], q[2], q[2], p[2]]);
    }
  }
  return g.geometry();
}

/** Where the board of a hanging sign has its middle: height, and how far along the arm. */
/** A hanging board, m: how thick it is, and its dark rim. */
export const BOARD = { thick: 0.032, rim: 0.022 } as const;
export const hungBoard = (p: Extract<Placed['part'], { is: 'hung sign' }>, top: number, zf: number): [y: number, z: number] => [top - 0.12 - p.size[1] / 2, zf + p.reach - p.size[0] / 2 - 0.05];

/** A flat shape that looks the other way, its outline where it was. */
function turnedBack(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = Array.from(g.index!.array);
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  g.setIndex(index);
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setZ(i, -n.getZ(i));
  return g;
}

/** Draws one part of a front whose wall stands at zf and ends at `top`. What begins there or higher stands on the wall, a parapet thick. */
export function drawPart({ part: p, box: [x0, y0, x1, y1], unit, at, mitre }: Placed, zf: number, top: number, to: FrontStone): void {
  const { wall, trim, relief, joint, faces = relief } = to;
  const [mid, w, h] = [(x0 + x1) / 2, x1 - x0, y1 - y0];
  const stands = y0 > top - 0.02;
  const back = stands ? ROOF.parapetThick : 0;
  /** A slab from its back to `out` before the wall. */
  const slab = (into: Parts, a: number, b: number, from: number, till: number, out: number, more = 0, covered?: 'top' | 'foot') =>
    into.box((a + b) / 2, from, till, zf + (out - back - more) / 2, b - a, out + back + more, covered);
  const extrude = (into: Parts, points: readonly Point[], out: number) => into.add(new THREE.ExtrudeGeometry(shapeOf(points), { depth: back + out, bevelEnabled: false }).translate(0, 0, zf - back));
  /** A moulding laid on a stone face `from` before the wall: no back, it would lie on that face. */
  const laid = (into: Parts, points: readonly Point[], from: number, out: number) => {
    const g = new THREE.ExtrudeGeometry(shapeOf(points), { depth: out - from, bevelEnabled: false });
    const at = g.attributes.position;
    const keep = Array.from({ length: at.count / 3 }, (_, i) => i * 3).filter((i) => at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2) > 1e-6).flatMap((i) => [i, i + 1, i + 2]);
    into.add(g.setIndex(keep).toNonIndexed().translate(0, 0, zf + from));
  };
  const far = to.far ?? false;
  /** In another colour than the stone's. */
  const dyed = (g: THREE.BufferGeometry, colour: readonly number[]) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.setAttribute('dye', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => colour).flat(), 3));
    relief.add(flat);
  };
  const reveal = to.reveal ?? 0;
  const stone = (outline: Point[], out: number, margin: number, onWall = false) => relief.add(dressedStone(outline, zf, out, margin, SUNK, far || margin === 0, onWall).stone);
  const bed = (outline: Point[], out: number = Infinity) => joint.add(new THREE.ShapeGeometry(shapeOf(insetOutline(outline, -JOINT))).translate(0, 0, zf + Math.min(BED, out - 0.03)));
  /** How much further out a thing at x stands, and under a pediment how much higher, with the slope there. */
  const breakAt = (breaks: Breaks | undefined, x: number) => breaks?.find(([a, b]) => x > at(a, 0)[0] && x < at(b, 0)[0])?.[2] ?? 0;
  const climb = (rake: number | undefined, x: number): [up: number, lean: number] => (rake ? [rake * (w / 2 - Math.abs(x - mid)), Math.abs(x - mid) < 0.01 ? 0 : x < mid ? rake : -rake] : [0, 0]);
  /** Where the things of a row stand, and how much further out: as measured, or evenly along the box. All of one run stand on one piece of the wall, also those a little past its corners. */
  const middles = (step: number, breaks?: Breaks, runs?: Runs): [x: number, more: number][] => {
    if (!runs) { const n = Math.max(1, Math.round(w / step)); return Array.from({ length: n }, (_, i) => x0 + ((i + 0.5) * w) / n).map((c) => [c, breakAt(breaks, c)]); }
    return runs.flatMap(([a, b, n]) => Array.from({ length: n }, (_, i): [number, number] => [at(a + ((b - a) * i) / Math.max(1, n - 1), 0)[0], breakAt(breaks, at((a + b) / 2, 0)[0])]));
  };
  /** The same round both ends of the wall, in the end wall's own frame (x along it, z out of it): one over the corner as on the front, the rest at the step of the front's last run. */
  const roundEnds = (runs?: Runs, returns?: number): { by: THREE.Matrix4; along: number[] }[] => {
    if (!runs || !returns) return [];
    return ([-1, 1] as const).map((side) => {
      const [a, b, n] = runs[side < 0 ? 0 : runs.length - 1];
      const [step, past] = [((b - a) * unit) / (n - 1), side < 0 ? x0 - at(a, 0)[0] : at(b, 0)[0] - x1];
      const count = Math.floor((returns + past - step / 4) / step) + 1;
      return { by: new THREE.Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(side < 0 ? x0 : x1, 0, zf), along: Array.from({ length: count }, (_, i) => -side * (past - i * step)) };
    });
  };
  switch (p.is) {
    case 'moulding': {
      const into = p.shadow ? trim : relief;
      into.add(levelMoulding(p.profile, x0, x1, y0, y1, zf + (p.on ?? 0), p.out - (p.on ?? 0), p.breaks?.map(([a, b, more]) => [at(a, 0)[0], at(b, 0)[0], more] as const), p.turned ?? false, far, (p.on ?? 0) + (p.returns ?? p.back ?? to.root ?? (stands ? back : reveal)), mitre));
      // Its two ends round the corner look to the back.
      if (p.returns) for (const side of [-1, 1]) {
        const cap = endCap(p.profile, y0, y1, p.out, far);
        if (side > 0) into.add(turnedBack(cap).translate(x1, 0, zf - p.returns));
        else into.add(cap.rotateY(Math.PI).translate(x0, 0, zf - p.returns));
      }
      break;
    }
    case 'arch moulding': {
      const ring = p.ring * unit;
      const { r, drop } = archCircle((x1 - x0) / 2, h);
      const [cy, inner] = [y0 - drop, r - ring];
      const from = Math.asin(Math.max(-1, Math.min(1, drop / r)));
      const n = Math.max(6, Math.round(((far ? 10 : ARC_FINE) * (Math.PI - 2 * from)) / Math.PI));
      const path = Array.from({ length: n + 1 }, (_, i) => {
        const a = Math.PI - from - ((Math.PI - 2 * from) * i) / n;
        return { p: [mid + Math.cos(a) * inner, cy + Math.sin(a) * inner] as Point, n: [Math.cos(a), Math.sin(a)] as Point };
      });
      relief.add(archMoulding(p.profile, path, ring, zf + (p.base ?? 0), p.out, far));
      break;
    }
    case 'wedges':
      // The joints between them lie in the shade.
      if (!far) for (const o of wedgeOutlines(p, mid, y0, unit)) bed(o, p.out);
      for (const o of wedgeOutlines(p, mid, y0, unit)) stone(o, p.out, p.margin * unit);
      break;
    case 'key':
      stone(keyOutline(p, x0, y0, x1, y1), p.out, (p.margin ?? 0) * unit);
      break;
    case 'stone':
      if (!far) bed(rectangle(x0, y0, x1, y1), p.out);
      stone(rectangle(x0, y0, x1, y1), p.out, p.margin * unit);
      break;
    case 'timber': {
      if (far) break;
      {
        const deep = p.sash ? 0.03 : p.slim ? 0.05 : 0.1;
        dyed(new THREE.BoxGeometry(w, y1 - y0, deep).translate(mid, (y0 + y1) / 2, zf + p.out - deep / 2), p.sash ? M.sashRed : M.frameGreen);
      }
      break;
    }
    case 'frame': {
      if (far) break;
      // Four sides of a moulding that slopes to the panel, mitred.
      const [o, i] = [rectangle(x0, y0, x1, y1), insetOutline(rectangle(x0, y0, x1, y1), p.rim * unit)];
      const mean = insetOutline(o, p.rim * unit * 0.5);
      const [z0, z1] = [zf + p.from, zf + p.from + p.out];
      const g = new Skin();
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        for (const [a, za, b, zb] of [[o, z0, o, z1], [o, z1, mean, z1], [mean, z1, i, z0 + 0.002]] as const) g.flat([[...a[k], za], [...a[j], za], [...b[j], zb], [...b[k], zb]]);
      }
      relief.add(g.geometry());
      break;
    }
    case 'forward wall': {
      const cuts = p.arches.map(([u, v, r]) => ({ c: at(u, v), r: r * unit })).sort((a, b) => a.c[0] - b.c[0]);
      const n = far ? 10 : 22;
      const outline: Point[] = [[x0, y0], ...cuts.flatMap(({ c, r }): Point[] => [...(c[1] > y0 + 0.01 ? [[c[0] - r, y0] as Point] : []), ...Array.from({ length: n + 1 }, (_, i): Point => [c[0] - Math.cos((Math.PI * i) / n) * r, c[1] + Math.sin((Math.PI * i) / n) * r]), ...(c[1] > y0 + 0.01 ? [[c[0] + r, y0] as Point] : [])]), [x1, y0], [x1, y1], [x0, y1]];
      const g = new THREE.ExtrudeGeometry(shapeOf(outline), { depth: p.out + (p.back ?? 0), bevelEnabled: false }).translate(0, 0, zf - (p.back ?? 0));
      metresUv(g);
      faces.add(g);
      break;
    }
    case 'plate': {
      const back = p.back ?? 0;
      const shape = shapeOf(p.points.map(([u, v]) => at(u, v)));
      for (const hole of p.holes ?? []) shape.holes.push(new THREE.Path(hole.map(([u, v]) => new THREE.Vector2(...at(u, v)))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: p.out + back, bevelEnabled: false }).translate(0, 0, zf - back);
      metresUv(g);
      faces.add(g);
      break;
    }
    case 'ornament': {
      const deep = p.deep ?? w * ORNAMENTS[p.shape].deep;
      const turn = ((p.turn ?? 0) * Math.PI) / 180;
      // A column between two lights stands half out of the wall behind them, however shallow the reveal is.
      const engaged = to.reveal && (p.shape === 'column' || p.shape === 'capital' || p.shape === 'ionic');
      const from = engaged ? Math.max(p.from ?? 0, 0.02 - to.reveal!) : p.from ?? 0;
      const m = new THREE.Matrix4().makeTranslation(mid, turn ? (y0 + y1) / 2 : y0, zf + from);
      if (turn) m.multiply(new THREE.Matrix4().makeRotationZ(turn)).multiply(new THREE.Matrix4().makeTranslation(0, -h / 2, 0));
      to.ornaments?.push({ shape: p.shape, at: m.multiply(new THREE.Matrix4().makeScale(w, h, deep)) });
      break;
    }
    case 'street lamp':
      to.ornaments?.push({ shape: 'street lamp', at: new THREE.Matrix4().makeTranslation(mid, y0, zf + p.from) });
      break;
    case 'lantern':
      to.ornaments?.push({ shape: 'lantern', at: new THREE.Matrix4().makeTranslation(mid, y0, zf + p.from).multiply(new THREE.Matrix4().makeScale(h, h, h)) });
      break;
    case 'course':
      slab(relief, x0, x1, y0, y1, p.out);
      break;
    case 'cornice': {
      slab(relief, x0, x1, y0, y0 + h * 0.45, p.out * 0.5, 0.2, 'top');
      slab(trim, x0, x1, y0 + h * 0.45, y1, p.out, 0.2);
      const B = M.bracket;
      for (let i = 0; i < (p.blocks ?? 0); i++) relief.box(x0 + ((i + 0.5) * w) / p.blocks!, y0, y0 + h * 0.45, zf + (p.out * B.share) / 2, B.w, p.out * B.share, 'top');
      break;
    }
    case 'row': {
      if (far) break;
      for (const [c, more] of middles(p.every * unit, p.breaks, p.runs)) {
        const [up, lean] = climb(p.rake, c);
        // Under a slope its sides stay upright and its top follows the slope.
        const slant = new THREE.Matrix4().set(1, 0, 0, 0, lean, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        to.ornaments?.push({ shape: p.shape, at: new THREE.Matrix4().makeTranslation(c, y0 + up, zf + p.from + more).multiply(slant).multiply(new THREE.Matrix4().makeScale(p.wide * unit, h, p.deep)) });
      }
      for (const { by, along } of roundEnds(p.runs, p.returns)) for (const c of along) {
        to.ornaments?.push({ shape: p.shape, at: by.clone().multiply(new THREE.Matrix4().makeTranslation(c, y0, p.from)).multiply(new THREE.Matrix4().makeScale(p.wide * unit, h, p.deep)) });
      }
      break;
    }
    case 'pane': {
      const rise = (p.rise ?? 0) * unit;
      const z = zf + p.out;
      const outline: Point[] = [[x0, y0], [x1, y0], ...(rise ? archPoints(x0, x1, y1 - rise, y1, 0, 12).reverse() : [[x1, y1], [x0, y1]] as Point[])];
      dyed(new THREE.ShapeGeometry(shapeOf(outline)).translate(0, 0, z), p.bare ? M.skyPane : M.pane);
      if (!far && !p.bare) for (const [cx, cy, bw, bh] of [[mid, (y0 + y1) / 2, 0.05, h], [mid, (y0 + y1) / 2, w, 0.06], [mid, y0 + 0.04, w, 0.08]]) dyed(new THREE.PlaneGeometry(bw, bh).translate(cx, cy, z + 0.02), M.frameGreen);
      break;
    }
    case 'shade':
      joint.add(new THREE.PlaneGeometry(w, h).translate(mid, (y0 + y1) / 2, zf + p.out + 0.006));
      break;
    case 'clock': {
      const [r, ring] = [w / 2, p.ring * unit];
      const n = far ? 16 : 36;
      const path = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (Math.PI * 2 * i) / n; return { p: [mid + Math.cos(a) * r, (y0 + y1) / 2 + Math.sin(a) * r] as Point, n: [Math.cos(a), Math.sin(a)] as Point }; });
      relief.add(archMoulding('archivolt', path, ring, zf + p.from, 0.16, far));
      to.clocks?.push({ at: new THREE.Matrix4().makeTranslation(mid, (y0 + y1) / 2, zf + p.from), r });
      break;
    }
    case 'slope': {
      const half = (p.top * unit) / 2;
      const [z0, z1] = [zf + p.from, zf + p.from - p.in];
      const rows = far ? 1 : 9;
      const g = new Skin();
      // Rows of slates: each lies a little over the next one below.
      for (let i = 0; i < rows; i++) {
        const [s, t] = [i / rows, (i + 1) / rows];
        const [a, b] = [w / 2 + (half - w / 2) * s, w / 2 + (half - w / 2) * t];
        const lap = far ? 0 : 0.05;
        const z = (q: number) => z0 + (z1 - z0) * q;
        g.flat([[mid - a, y0 + h * s, z(s) + lap], [mid + a, y0 + h * s, z(s) + lap], [mid + b, y0 + h * t, z(t)], [mid - b, y0 + h * t, z(t)]], [1, 1, 0.8, 0.8]);
        if (lap) g.flat([[mid - a, y0 + h * s, z(s)], [mid + a, y0 + h * s, z(s)], [mid + a, y0 + h * s, z(s) + lap], [mid - a, y0 + h * s, z(s) + lap]], [0.45, 0.45, 0.45, 0.45]);
      }
      dyed(g.geometry(), M.slates);
      break;
    }
    case 'railing':
    case 'gate': {
      if (far) break;
      const pieces = p.is === 'gate' ? gate(p.open ? p.open : w, h) : railing(p.head ?? 'ball', w, h, p.every * unit);
      for (const g of pieces) {
        // A leaf that stands open hangs on the left end of its box and goes back from there.
        if (p.is === 'gate' && p.open) g.translate(p.open / 2, 0, 0).rotateY(Math.PI / 2).translate(-w / 2, 0, 0);
        const flat = g.translate(mid, y0, zf + p.out);
        flat.setAttribute('lit', new THREE.Float32BufferAttribute(new Array(flat.attributes.position.count).fill(M.iron), 1));
        relief.add(flat);
      }
      break;
    }
    case 'block':
      if (p.back !== undefined) faces.box(mid, y0, y1, zf + ((p.out ?? 0) - p.back) / 2, w, (p.out ?? 0) + p.back);
      // Set back from the wall's face, in a recess.
      else if (p.out && p.out < 0) faces.box(mid, y0, y1, zf + p.out - 0.1, w, 0.2);
      else if (stands && !p.out) slab(wall, x0, x1, y0, y1, 0);
      else slab(stands ? trim : faces, x0, x1, y0, y1, p.out ?? 0.05);
      break;
    case 'pier': {
      if (p.style === 'flat') {
        const foot = M.pilaster.foot;
        const cap = p.capital ? p.capital * unit : M.pilaster.cap;
        const low = y0 < 0.1 ? foot + 0.42 : y0 + 0.24;
        relief.stone(mid, low, y1 - cap, zf, w, p.out);
        relief.box(mid, y0, low, zf + (p.out + 0.06) / 2, w + 0.1, p.out + 0.06, 'foot');
        // A carved capital is a bell of stone under a thin slab, its leaves a picture on it (frontCarvings()).
        const slabH = p.capital ? cap * 0.14 : cap * 0.45;
        relief.box(mid, y1 - cap, y1 - slabH, zf + (p.out + 0.05) / 2, w + 0.06, p.out + 0.05, 'top');
        relief.box(mid, y1 - slabH, y1, zf + (p.out + 0.12) / 2, w + 0.16, p.out + 0.12);
        break;
      }
      const B = M.blocks;
      const ground = y0 < 0.1;
      const [a, b] = [ground ? B.foot : y0, y1 - B.cap];
      if (ground) relief.box(mid, 0, a, zf + (p.out + B.over) / 2, w + 2 * B.over, p.out + B.over, 'foot');
      joint.stone(mid, a, b, zf, w - 2 * B.deep, p.out - B.deep);
      const n = Math.max(1, Math.round((b - a) / B.everyM));
      for (let i = 0; i < n; i++) relief.stone(mid, a + ((b - a) * i) / n + (i ? B.gap : 0), a + ((b - a) * (i + 1)) / n, zf, w, p.out);
      relief.box(mid, b, y1, zf + (p.out + B.over) / 2, w + 2 * B.over, p.out + B.over);
      break;
    }
    case 'balustrade': {
      const B = M.baluster;
      const T = ROOF.parapetThick;
      const [foot, coping] = [p.foot ? p.foot * unit : B.foot, p.coping ? p.coping * unit : B.coping];
      relief.box(mid, y0, y0 + foot, zf - T / 2, w, T, 'foot');
      trim.box(mid, y1 - coping, y1, zf - T / 2, w, T + 0.06);
      for (let i = 0; i < p.n; i++) relief.add(baluster(h - foot - coping, w / p.n, p.belly).translate(x0 + ((i + 0.5) * w) / p.n, y0 + foot, zf - T / 2));
      break;
    }
    case 'arch': {
      const ring = p.ring * unit;
      // Over a window eight pieces to the half circle are enough, over a cart door twelve.
      const n = w < 2.4 ? 8 : ARC;
      extrude(relief, [...archPoints(x0, x1, y0, y1, 0, n), ...archPoints(x0, x1, y0, y1, ring, n).reverse()], p.out);
      if (p.key) {
        // A key stone, wider at its head, from the inner edge to just over the ring.
        const [k0, k1, half] = [y1 - ring * 1.15, y1 + ring * 0.35, Math.max(0.07, ring * 0.42)];
        extrude(relief, [[mid - half * 0.8, k0], [mid + half * 0.8, k0], [mid + half * 1.2, k1], [mid - half * 1.2, k1]], p.out + 0.06);
      }
      if (p.rose) relief.add(new THREE.CylinderGeometry(M.rose, M.rose * 1.2, 0.08, 8).rotateX(Math.PI / 2).translate(mid, y1 - ring - M.rose * 1.35, zf + 0.04));
      break;
    }
    case 'round': {
      const [spring, rim] = [at(0, p.spring)[1], p.rim * unit];
      const small = w < 2;
      const arc = (inset: number) => archPoints(x0, x1, spring, y1, inset, small ? 9 : ARC_SKY * 0.6);
      extrude(wall, [[x0, y0], [x1, y0], ...arc(0).reverse()], 0);
      const out = p.out ?? 0.24;
      extrude(relief, [...arc(0), ...arc(rim).reverse()], small ? out : out * 0.5);
      if (!small) laid(relief, [...arc(0), ...arc(rim * 0.5).reverse()], out * 0.5, out);
      break;
    }
    case 'hood': {
      const [S, H] = [at(0, p.shoulder)[1], p.half * unit];
      /** The moulding from its underside at `s`, `r` high; `legs` of its own width down to the foot. */
      const band = (s: number, r: number, legs: boolean): Point[] => {
        const inner = archPoints(mid - H, mid + H, s, y1 - r, 0, ARC_SKY);
        const c = archCircle(H, y1 - r - s);
        const o = Math.sqrt((c.r + r) ** 2 - (r + c.drop) ** 2);
        const foot: [Point[], Point[]] = legs ? [[[x1, y0], [x1 - r, y0], [x1 - r, s]], [[x0 + r, s], [x0 + r, y0], [x0, y0]]] : [[[x1, s]], [[x0, s]]];
        return [[x0, s + r], ...archPoints(mid - o, mid + o, s + r, y1, 0, ARC_SKY), [x1, s + r], ...foot[0], ...inner.reverse(), ...foot[1]];
      };
      const R = p.rim * unit;
      if (!p.body) {
        laid(relief, band(S, R, true), 0, p.out);
        break;
      }
      extrude(wall, [[x0, y0], [x1, y0], [x1, S], ...archPoints(mid - H, mid + H, S, y1 - R, 0, ARC_SKY).reverse(), [x0, S]], 0);
      extrude(relief, band(S, R, false), p.out * 0.5);
      laid(trim, band(S + R * 0.45, R * 0.55, false), p.out * 0.5, p.out);
      break;
    }
    case 'rough stones': {
      for (const [x, y, sx, sy, turn] of roughStones(p, x0, x1, y1, at)) {
        relief.add(new THREE.BoxGeometry(sx, sy, p.out).rotateZ(turn).translate(x, y, zf + p.out / 2));
      }
      break;
    }
    case 'triangle': {
      const rim = p.rim * unit;
      if (p.profile) {
        // A raking moulding: both feet cut level, mitred at the top.
        const long = Math.hypot(w / 2, h);
        const [foot, top] = [(rim * long) / h, (rim * long) / (w / 2)];
        const to = (inner: Point, outer: Point) => ({ p: inner, n: [(outer[0] - inner[0]) / rim, (outer[1] - inner[1]) / rim] as Point });
        relief.add(archMoulding(p.profile, [to([x0 + foot, y0], [x0, y0]), to([mid, y1 - top], [mid, y1]), to([x1 - foot, y0], [x1, y0])], rim, zf, p.out, far));
        break;
      }
      extrude(relief, [[x0, y0], [x1, y0], [mid, y1]], p.out * 0.45);
      const e = rim * 1.3;
      for (const [a, b] of [[x0, mid], [x1, mid]]) extrude(trim, a < b ? [[a, y0], [a + e * 1.4, y0], [b, y1 - e], [b, y1]] : [[b, y1], [b, y1 - e], [a - e * 1.4, y0], [a, y0]], p.out);
      break;
    }
    case 'outline': {
      const points = p.points.map(([u, v]) => at(u, v));
      const outline: Point[] = [[x0, y0], ...points, [x1, y0]];
      if (p.back === undefined) extrude(wall, outline, 0);
      else {
        const g = new THREE.ExtrudeGeometry(shapeOf(outline), { depth: p.back + (p.out ?? 0), bevelEnabled: false }).translate(0, 0, zf - p.back);
        metresUv(g);
        faces.add(g);
      }
      break;
    }
    case 'urn':
      relief.add(urnGeometry().scale(w / URN.w, h / URN.h, w / URN.w).translate(mid, y0, zf + 0.06 - (w * 0.27) / URN.w));
      break;
    case 'globe':
      relief.add(new THREE.CylinderGeometry(w * 0.2, w * 0.28, h * 0.2, 6, 1, true).translate(mid, y0 + h * 0.1, zf - ROOF.parapetThick / 2));
      relief.add(new THREE.SphereGeometry(w / 2, 8, 6).scale(1, (h * 0.85) / w, 1).translate(mid, y1 - h * 0.425, zf - ROOF.parapetThick / 2));
      break;
    case 'ball':
      relief.add(new THREE.SphereGeometry(w / 2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / (w / 2), 1).translate(mid, y0, zf - ROOF.parapetThick / 2));
      break;
    case 'leaf': {
      // An acanthus leaf cut free; its ribs are a picture on it (frontCarvings()).
      const half: Point[] = [[0.2, 0], [0.47, 0.18], [0.4, 0.3], [0.5, 0.44], [0.36, 0.52], [0.44, 0.76], [0.2, 0.7], [0.14, 0.84]];
      const leaf: Point[] = [...half.map(([u, v]): Point => [-u, v]), [0, 1], ...[...half].reverse()];
      relief.add(new THREE.ExtrudeGeometry(shapeOf(leaf.map(([u, v]): Point => [mid + u * w, y0 + v * h])), { depth: LEAF_THICK, bevelEnabled: false }).translate(0, 0, zf + (p.out ?? LEAF_OUT) - LEAF_THICK));
      break;
    }
    case 'scroll': {
      const T = ROOF.parapetThick;
      scroll(p.side > 0 ? x0 : x1, y0, p.side, h / 2, w, T * 0.8, zf - T * 0.1, relief, joint);
      break;
    }
    case 'teeth': {
      // Teeth between shadow and light: from afar the cornice's own shade is all that is left of them.
      if (far) break;
      const step = p.every * unit;
      if (p.ring) {
        // Along an arch: each tooth stands on the way to its middle.
        const { r, drop } = archCircle(w / 2, h);
        const half = Math.asin(Math.min(1, w / 2 / r));
        const n = Math.max(1, Math.round((2 * half * r) / step));
        const inner = r - p.ring * unit;
        const g = new Skin();
        const [z0, z1] = [zf + (p.from ?? 0), zf + (p.from ?? 0) + p.out];
        for (let i = 0; i < n; i++) {
          const c = -half + ((i + 0.5) * 2 * half) / n;
          const d = (half / n) * 0.58;
          const on = (a: number, q: number, z: number) => [mid + Math.sin(a) * q, y0 - drop + Math.cos(a) * q, z];
          const [a, b] = [c - d, c + d];
          g.flat([on(a, inner, z1), on(b, inner, z1), on(b, r, z1), on(a, r, z1)], [0.95, 0.95, 0.8, 0.8]);
          g.flat([on(b, inner, z1), on(b, inner, z0), on(b, r, z0), on(b, r, z1)], [0.7, 0.45, 0.4, 0.6]);
          g.flat([on(a, inner, z0), on(a, inner, z1), on(a, r, z1), on(a, r, z0)], [0.45, 0.7, 0.6, 0.4]);
          g.flat([on(a, inner, z0), on(b, inner, z0), on(b, inner, z1), on(a, inner, z1)], [0.5, 0.5, 0.6, 0.6]);
        }
        relief.add(g.geometry());
        break;
      }
      const half = (step * (p.share ?? 0.58)) / 2;
      const tooth = (g: Skin, c: number, z0: number, up = 0, lean = 0) => {
        const [a, b, z1] = [c - half, c + half, z0 + p.out];
        const [a0, a1, b0, b1] = [y0 + up + lean * (a - c), y1 + up + lean * (a - c), y0 + up + lean * (b - c), y1 + up + lean * (b - c)];
        g.flat([[a, a0, z1], [b, b0, z1], [b, b1, z1], [a, a1, z1]], [0.95, 0.95, 0.8, 0.8]);
        g.flat([[b, b0, z1], [b, b0, z0], [b, b1, z0], [b, b1, z1]], [0.7, 0.45, 0.4, 0.6]);
        g.flat([[a, a0, z0], [a, a0, z1], [a, a1, z1], [a, a1, z0]], [0.45, 0.7, 0.6, 0.4]);
        g.flat([[a, a0, z0], [b, b0, z0], [b, b0, z1], [a, a0, z1]], [0.5, 0.5, 0.6, 0.6]);
      };
      const g = new Skin();
      for (const [c, more] of middles(step, p.breaks, p.runs)) tooth(g, c, zf + (p.from ?? 0) + more, ...climb(p.rake, c));
      relief.add(g.geometry());
      for (const { by, along } of roundEnds(p.runs, p.returns)) {
        const side = new Skin();
        // The one over the corner is the front's own, and shows its side here.
        for (const c of along.slice(1)) tooth(side, c, p.from ?? 0);
        relief.add(side.geometry().applyMatrix4(by));
      }
      break;
    }
    case 'joints': {
      if (far) break;
      const cuts = p.arches.map(([a, b, c, d]) => ({ mid: at((a + c) / 2, 0)[0], half: ((c - a) / 2) * unit, spring: b * unit, rise: (d - b) * unit })).sort((a, b) => a.mid - b.mid);
      for (let y = y0; y < y1; y += p.every * unit) {
        let x = x0;
        const line = (to: number) => { if (to - x > 0.05) joint.add(new THREE.PlaneGeometry(to - x, 0.035).translate((x + to) / 2, y, zf + (p.out ?? 0) + 0.008)); };
        for (const c of cuts) {
          const up = y - c.spring;
          if (up >= c.rise) continue;
          const { r, drop } = archCircle(c.half, c.rise);
          const away = up <= 0 ? c.half - p.ring * unit : Math.sqrt(Math.max(0, r * r - (up + drop) ** 2));
          line(c.mid - away);
          x = c.mid + away;
        }
        line(x1);
      }
      break;
    }
    case 'pilaster': {
      const on = p.on ?? 0;
      const [foot, base, cap] = [(p.foot ?? 0) * unit, (p.base ?? 0) * unit, (p.cap ?? 0) * unit];
      const over = Math.min(0.06, Math.max(0.03, w * 0.08));
      const spread = p.spread ?? over;
      const head = (p.head ?? 0) * unit;
      const [a, b] = [y0 + foot + base, y1 - cap - head];
      if (foot) stone(rectangle(x0 - spread, y0, x1 + spread, y0 + foot), p.out + over, 0);
      if (base) relief.add(levelMoulding('base', x0, x1, y0 + foot, a, zf + p.out, over, [], true, far, p.out - on));
      if (p.courses && !far) {
        // The channels between its stones lie in the shade.
        joint.stone(mid, a, b, zf, w - 0.05, p.out - 0.05);
        const high = (b - a) / p.courses;
        for (let i = 0; i < p.courses; i++) {
          const [c, d] = [a + i * high + 0.018, a + (i + 1) * high - 0.018];
          if (p.alternate) {
            if (i % 2) stone(rectangle(x0, c - 0.018, x1, d + 0.018), p.out - 0.03, 0);
            else relief.add(dressedStone(rectangle(x0 - 0.05, c, x1 + 0.05, d), zf + p.out - 0.06, 0.09, (p.margin ?? 0) * unit, SUNK, false).stone);
            continue;
          }
          const cuts = p.split && i % 2 ? [[x0, mid - 0.018], [mid + 0.018, x1]] : [[x0, x1]];
          for (const [l, r] of cuts) relief.add(dressedStone(rectangle(l, c, r, d), zf + p.out - 0.06, 0.06, (p.margin ?? 0) * unit, SUNK, !p.margin).stone);
        }
      } else if (p.flutes && !far) {
        relief.add(flutedFace(x0, x1, a, b, zf + on, zf + p.out, p.flutes));
      } else stone(p.taper ? [[x0, a], [x1, a], [mid + (w / 2) * p.taper, b], [mid - (w / 2) * p.taper, b]] : rectangle(x0, a, x1, b), p.out, 0, on > 0);
      if (head) stone(rectangle(x0, b + cap, x1, y1), p.out, 0);
      if (p.capital) {
        const wide = (p.wide ?? 0) * unit || w * 1.5;
        if (p.stand) {
          // Its back may end before the wall or in it: a plain core behind it closes the gap.
          const deep = p.stand / (1 - CAPITAL_FACE);
          const back = zf + p.out - CAPITAL_FACE * deep;
          if (back > zf) stone(rectangle(mid - wide * 0.36, b, mid + wide * 0.36, y1 - head), back - zf + 0.03, 0);
          to.ornaments?.push({ shape: p.capital, at: new THREE.Matrix4().makeTranslation(mid, b, back).multiply(new THREE.Matrix4().makeScale(wide, cap, deep)) });
        } else to.ornaments?.push({ shape: p.capital, at: new THREE.Matrix4().makeTranslation(mid, b, zf + on).multiply(new THREE.Matrix4().makeScale(wide, cap, (p.out - on) * 1.9)) });
      } else if (cap) relief.add(levelMoulding(p.capProfile ?? 'impost', x0, x1, b, b + cap, zf + p.out, Math.max(0.07, cap * 0.45), [], true, far, p.out - on));
      break;
    }
    case 'surround': {
      const ring = p.ring * unit;
      const z = zf + (p.from ?? 0);
      if (p.round) {
        const r = w / 2;
        const inner = r - ring;
        const spring = y1 - r;
        const n = far ? 8 : ARC_FINE;
        const path = [{ p: [mid - inner, y0] as Point, n: [-1, 0] as Point }, ...Array.from({ length: n + 1 }, (_, i) => {
          const a = Math.PI - (Math.PI * i) / n;
          return { p: [mid + Math.cos(a) * inner, spring + Math.sin(a) * inner] as Point, n: [Math.cos(a), Math.sin(a)] as Point };
        }), { p: [mid + inner, y0] as Point, n: [1, 0] as Point }];
        relief.add(archMoulding(p.profile, path, ring, z, p.out, far));
      } else if (p.rise) {
        // Straight sides with a shoulder, then a flat arch: outer and inner arc about one middle.
        const rise = p.rise * unit;
        const { r } = archCircle(w / 2, rise);
        const c = y1 - r;
        const small = r - ring;
        const [outer, inner] = [Math.asin(w / 2 / r), Math.asin((w / 2 - ring) / small)];
        const n = far ? 4 : 10;
        const to = (inn: Point, out: Point) => ({ p: inn, n: [(out[0] - inn[0]) / ring, (out[1] - inn[1]) / ring] as Point });
        const arc = (t: number) => to([mid + small * Math.sin(inner * t), c + small * Math.cos(inner * t)], [mid + r * Math.sin(outer * t), c + r * Math.cos(outer * t)]);
        relief.add(archMoulding(p.profile, [to([x0 + ring, y0], [x0, y0]), ...Array.from({ length: n + 1 }, (_, i) => arc((2 * i) / n - 1)), to([x1 - ring, y0], [x1, y0])], ring, z, p.out, far));
      } else relief.add(squareMoulding(p.profile, x0, x1, y0, y1, ring, z, p.out, far));
      break;
    }
    case 'rope': {
      const z = zf + (p.from ?? 0);
      const thick = p.ring ? p.ring * unit : h;
      if (far) {
        if (p.ring) relief.add(archMoulding('plain', arcPath(mid, y0, w / 2 - thick, 8), thick, z, p.out, true));
        else relief.add(levelMoulding('neck', x0, x1, y0, y1, z, p.out, [], false, true));
        break;
      }
      const R = w / 2 - thick / 2;
      relief.add(rope(p.ring
        ? (t) => { const a = Math.PI * (1 - t); return { c: [mid + Math.cos(a) * R, y0 + Math.sin(a) * R], n: [Math.cos(a), Math.sin(a)] }; }
        : (t) => ({ c: [x0 + w * t, (y0 + y1) / 2], n: [0, 1] }), p.ring ? Math.PI * R : w, thick / 2, p.out, z, p.lay * unit));
      break;
    }
    case 'niches': {
      const [foot, head, step] = [y0 + p.foot * unit, y0 + p.head * unit, w / p.n];
      const half = (step * p.wide) / 2;
      const plate = shapeOf(rectangle(x0, y0, x1, y1));
      for (let i = 0; i < p.n && !far; i++) {
        const c = x0 + (i + 0.5) * step;
        // Straight sides, a small shoulder, a round head.
        const r = half * 0.78;
        plate.holes.push(new THREE.Path([[c - half, foot], [c - half, head - half * 1.3], [c - r, head - r], ...Array.from({ length: 5 }, (_, k): Point => { const a = Math.PI * (1 - (k + 1) / 6); return [c + Math.cos(a) * r, head - r + Math.sin(a) * r]; }), [c + r, head - r], [c + half, head - half * 1.3], [c + half, foot]].map(([x, y]) => new THREE.Vector2(x, y))));
      }
      const deep = p.deep;
      if (far) slab(relief, x0, x1, y0, y1, 0);
      else {
        relief.add(new THREE.ExtrudeGeometry(plate, { depth: deep, bevelEnabled: false }).translate(0, 0, zf - deep));
        faces.box(mid, y0, y1, zf - (deep + back) / 2, w, back - deep);
      }
      break;
    }
    case 'fanlight': {
      if (far) break;
      // Dark timber: the shade baked into its corners paints it.
      // Never behind the opening itself, whose glass and room begin at the back of the reveal.
      const z = zf + Math.max(p.from, 0.02 - (to.reveal ?? 0));
      const bar = (a: Point, b: Point, thick: number) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [nx, ny] = [(-(b[1] - a[1]) / len) * thick / 2, ((b[0] - a[0]) / len) * thick / 2];
        const g = new Skin();
        const lit = [0.3, 0.3, 0.3, 0.3];
        const c: Point[] = [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]];
        g.flat(c.map((q) => [...q, z]), lit);
        g.flat([[...c[1], z], [...c[0], z], [...c[0], z - 0.05], [...c[1], z - 0.05]], lit);
        g.flat([[...c[3], z], [...c[2], z], [...c[2], z - 0.05], [...c[3], z - 0.05]], lit);
        relief.add(g.geometry());
      };
      bar([x0, y0 + 0.07], [x1, y0 + 0.07], 0.14);
      const { r, drop } = archCircle(w / 2, h);
      if (p.upright) {
        for (let i = 1; i <= p.bars; i++) {
          const x = x0 + (w * i) / (p.bars + 1);
          bar([x, y0 + 0.14], [x, y0 - drop + Math.sqrt(r * r - (x - mid) ** 2)], 0.055);
        }
        break;
      }
      for (let i = 1; i <= p.bars; i++) {
        const a = Math.PI * (1 - i / (p.bars + 1));
        const [dx, dy] = [Math.cos(a), Math.sin(a)];
        // From the hub to the arch.
        const far = -drop * dy + Math.sqrt(Math.max(0, r * r - drop * drop * dx * dx));
        bar([mid + dx * 0.05, y0 + 0.14 + dy * 0.05], [mid + dx * far, y0 + dy * far], 0.055);
      }
      const hub = new THREE.CircleGeometry(0.17, 8, 0, Math.PI).translate(mid, y0 + 0.13, z + 0.01);
      hub.setAttribute('lit', new THREE.Float32BufferAttribute(new Array(hub.attributes.position.count).fill(0.3), 1));
      relief.add(hub);
      break;
    }
    case 'hung sign': {
      const [reach, [bw, bh]] = [p.reach, p.size];
      const iron = (g: THREE.BufferGeometry, lit = 0.22) => { const f = g.toNonIndexed(); f.setAttribute('lit', new THREE.Float32BufferAttribute(new Array(f.attributes.position.count).fill(lit), 1)); relief.add(f); };
      iron(new THREE.BoxGeometry(0.035, 0.05, reach).translate(mid, y1, zf + reach / 2));
      iron(new THREE.BoxGeometry(0.05, 0.62, 0.03).translate(mid, y1 - 0.12, zf + 0.015));
      if (!far) {
        // The stay from the foot of the wall plate to the middle of the arm, bent in a bow.
        const bow = Array.from({ length: 7 }, (_, i) => { const a = (Math.PI / 2) * (i / 6); return [0.03 + (1 - Math.cos(a)) * reach * 0.55, y1 - 0.38 + Math.sin(a) * 0.36] as Point; });
        for (let i = 1; i < bow.length; i++) {
          const [a, b] = [bow[i - 1], bow[i]];
          iron(new THREE.BoxGeometry(0.02, 0.025, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.01).rotateX(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(mid, (a[1] + b[1]) / 2, zf + (a[0] + b[0]) / 2));
        }
        for (const s of [-1, 1]) iron(new THREE.BoxGeometry(0.015, 0.1, 0.015).translate(mid, y1 - 0.07, zf + reach - bw / 2 - 0.05 + s * bw * 0.4));
      }
      // A pale board with a dark rim: in the stone's own colour its edge read as a second board behind the first.
      const at = hungBoard(p, y1, zf);
      iron(new THREE.BoxGeometry(BOARD.thick - 0.004, bh, bw).translate(mid, ...at));
      iron(new THREE.BoxGeometry(BOARD.thick, bh - 2 * BOARD.rim, bw - 2 * BOARD.rim).translate(mid, ...at), 0.95);
      break;
    }
    case 'opening':
    case 'letters':
    case 'carving':
      break;
  }
}
/** The cornice steps forward over a pier that carries it. */
export function breakForward(pier: Placed, cornice: Placed, zf: number, trim: Parts): void {
  if (cornice.part.is !== 'cornice') return;
  const [x0, , x1] = pier.box;
  const [, y0, , y1] = cornice.box;
  const out = cornice.part.out + M.blocks.forward;
  trim.box((x0 + x1) / 2, y0, y1, zf + out / 2, x1 - x0 + 0.14, out);
}
