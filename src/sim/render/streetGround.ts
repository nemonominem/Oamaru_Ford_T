/**
 * How roads and raised footpaths are drawn (C-234): one piece of ground from one rectangle. A rectangle in a slanting street is written and
 * built as if the street ran due north, and laid in its place at the end (`layIn`), so pictures, kerbs and corners know nothing of the angle.
 * Only the height of the ground is asked for in the world. What lies where is in `terrain.ts`; `oamaruWorld.ts` gives the materials.
 */
import * as THREE from 'three';
import { worldX, worldZ, type FramedGround, type StreetFrame } from '../streetFrame';
import type { FootpathSurface, KerbKind, ThamesKerbside } from '../thamesStreet';
import { KERB_SHEET } from './palette';

/** Height of the bare ground at a place. */
export type HeightAt = (x: number, z: number) => number;
type GroundRect = Pick<FramedGround, 'xMin' | 'xMax' | 'zMin' | 'zMax'>;

/** The ground's height asked for in street metres. */
export const heightIn = (frame: StreetFrame | undefined, height: HeightAt): HeightAt => (x, z) => height(worldX(frame, x, z), worldZ(frame, x, z));

/** Puts a mesh that was built and placed in street metres where the street lies. */
export function layIn<T extends THREE.Object3D>(frame: StreetFrame | undefined, mesh: T): T {
  if (!frame) return mesh;
  const { x, z } = mesh.position;
  mesh.position.set(worldX(frame, x, z), mesh.position.y, worldZ(frame, x, z));
  mesh.rotation.y += frame.yaw;
  return mesh;
}

/** The fewest even pieces that hold a line within `within` metres of its true height: level ground needs one, not one every two metres. */
const fewestPieces = (most: number, height: (t: number) => number, within: number): number => {
  const steps = most * 2;
  const y = Array.from({ length: steps + 1 }, (_, i) => height(i / steps));
  const strays = (n: number) => y.some((h, i) => {
    const at = (i / steps) * n;
    const k = Math.min(n - 1, Math.floor(at));
    return Math.abs(THREE.MathUtils.lerp(height(k / n), height((k + 1) / n), at - k) - h) > within;
  });
  let n = 1;
  while (n < most && strays(n)) n++;
  return n;
};
/** The same for a piece of ground: checked along seven lines each way. */
const fewestSquares = ({ xMin, xMax, zMin, zMax }: GroundRect, mostX: number, mostZ: number, height: HeightAt, within = 0.005): [number, number] => {
  const lines = [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6, 1];
  const y = (tx: number, tz: number) => height(THREE.MathUtils.lerp(xMin, xMax, tx), THREE.MathUtils.lerp(zMin, zMax, tz));
  return [
    Math.max(...lines.map((l) => fewestPieces(mostX, (t) => y(t, l), within))),
    Math.max(...lines.map((l) => fewestPieces(mostZ, (t) => y(l, t), within))),
  ];
};
/** Where a road needs its rows of corners, 0 to 1 along it: far apart where the ground is even, `most` rows at the closest. */
const rowsAlong = (most: number, height: (t: number, line: number) => number, within = 0.005): number[] => {
  const lines = [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6, 1];
  const steps = most * 2;
  const y = lines.map((l) => Array.from({ length: steps + 1 }, (_, i) => height(i / steps, l)));
  const holds = (a: number, b: number) => y.every((h) => {
    for (let i = a + 1; i < b; i++) if (Math.abs(THREE.MathUtils.lerp(h[a], h[b], (i - a) / (b - a)) - h[i]) > within) return false;
    return true;
  });
  const rows = [0];
  while (rows[rows.length - 1] < steps) {
    const a = rows[rows.length - 1];
    let b = Math.min(a + 2, steps);
    while (b < steps && holds(a, b + 1)) b++;
    rows.push(b);
  }
  return rows.map((i) => i / steps);
};

/** How a road's picture lies on it: a corner in street metres and the metres one picture covers. Left out: once over the whole piece. */
export interface PictureLie {
  xOrigin?: number;
  xSpan?: number;
  zOrigin?: number;
  zSpan?: number;
}

/** A piece of road, on the ground, with no more corners than its unevenness asks for. */
export function roadRibbon(
  rect: FramedGround,
  [mostX, mostZ]: readonly [number, number],
  heightInWorld: HeightAt,
  material: THREE.Material,
  yLift: number,
  uvOpts?: PictureLie,
  tint?: (x: number, z: number) => readonly [number, number, number]
): THREE.Mesh {
  const { xMin, xMax, zMin, zMax } = rect;
  const height = heightIn(rect.frame, heightInWorld);
  const w = xMax - xMin;
  const d = zMax - zMin;
  const cx = (xMin + xMax) * 0.5;
  const cz = (zMin + zMax) * 0.5;
  // A tinted road needs its corners for the colour.
  const even = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
  const y = (tx: number, tz: number) => height(xMin + w * tx, zMin + d * tz);
  const tx = tint ? even(mostX) : rowsAlong(mostX, (t, line) => y(t, line));
  const tz = tint ? even(mostZ) : rowsAlong(mostZ, (t, line) => y(line, t));
  const geo = new THREE.PlaneGeometry(w, d, tx.length - 1, tz.length - 1);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  // Its corners come row by row from the north, each row from the west.
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [tx[i % tx.length], tz[Math.floor(i / tx.length)]];
    p.setX(i, (u - 0.5) * w);
    p.setZ(i, (v - 0.5) * d);
    uv.setXY(i, u, 1 - v);
  }
  for (let i = 0; i < p.count; i++) {
    const wx = cx + p.getX(i);
    const wz = cz + p.getZ(i);
    const h = height(wx, wz);
    p.setY(i, h + yLift);
    if (uvOpts && uv) {
      const u = uvOpts.xOrigin !== undefined && uvOpts.xSpan ? (wx - uvOpts.xOrigin) / uvOpts.xSpan : uv.getX(i);
      const v = uvOpts.zOrigin !== undefined && uvOpts.zSpan ? (wz - uvOpts.zOrigin) / uvOpts.zSpan : uv.getY(i);
      uv.setXY(i, u, v);
    }
  }
  uv.needsUpdate = true;
  if (tint) {
    const at = Array.from({ length: p.count }, (_, i) => tint(cx + p.getX(i), cz + p.getZ(i)));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(at.flat(), 3));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(cx, 0, cz);
  mesh.receiveShadow = true;
  return layIn(rect.frame, mesh);
}

/** Metres that the gravel's picture covers. */
const GRAVEL_PICTURE_M = 4.8;
/** Puts a box of the road's edge on a cell of the kerb sheet, its stones running along the street. */
export const layOnSheet = (geo: THREE.BoxGeometry, side: readonly [number, number], alongX: boolean, at: number, longM: number = KERB_SHEET.longM, top = side) => {
  const { position: p, uv, normal: n } = geo.attributes;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  for (let i = 0; i < p.count; i++) {
    const [along, across, lo, hi] = alongX ? [p.getX(i), p.getZ(i), min.z, max.z] : [p.getZ(i), p.getX(i), min.x, max.x];
    const share = Math.abs(n.getY(i)) > 0.5 ? (across - lo) / (hi - lo) : (p.getY(i) - min.y) / (max.y - min.y);
    const cell = n.getY(i) > 0.5 ? top : side;
    uv.setXY(i, cell[0] + (0.06 + 0.88 * share) * (cell[1] - cell[0]), (along + at) / longM);
  }
};
/** The joints of the sheet's kerb stand 1.2 to 1.7 m apart; a beam's timbers are three times as long. */
const KERB_PIECES: Readonly<Record<KerbKind, number>> = { stone: 1, beam: 3 };

export interface FootpathMaterials {
  ground: (surface: FootpathSurface) => THREE.Material;
  skirt: THREE.Material;
  kerb: THREE.Material;
}

/** A raised footpath: its top, which one walks on, and its edges, the skirts down into the ground and the kerb at the road. */
export function footpathBlock(
  rect: FramedGround & { kerbEdge: 'north' | 'south' | 'east' | 'west' },
  { surface, kerb, kerbM }: Pick<ThamesKerbside, 'surface' | 'kerb' | 'kerbM'>,
  heightInWorld: HeightAt,
  materials: FootpathMaterials
): { top: THREE.Mesh; edges: THREE.Mesh[] } {
  const { xMin, xMax, zMin, zMax, kerbEdge } = rect;
  const height = heightIn(rect.frame, heightInWorld);
  const edges: THREE.Mesh[] = [];
  const w = xMax - xMin;
  const d = zMax - zMin;
  const cx = (xMin + xMax) * 0.5;
  const cz = (zMin + zMax) * 0.5;
  const [segsX, segsZ] = fewestSquares(rect, Math.max(4, Math.round(w / 3)), Math.max(2, Math.round(d / 2)), height);

  // Its top, matching getRenderedGroundHeight(wx, wz)
  const topGeo = new THREE.PlaneGeometry(w, d, segsX, segsZ);
  topGeo.rotateX(-Math.PI / 2);
  const tp = topGeo.attributes.position;
  // It ends under the kerb: drawn up to the kerb's face it showed through from further off, as a pale line.
  const [west, east, north, south] = (['west', 'east', 'north', 'south'] as const).map((edge) => (edge === (kerbEdge === 'north' ? 'south' : kerbEdge === 'south' ? 'north' : kerbEdge) ? kerbM / 2 : 0));
  for (let i = 0; i < tp.count; i++) {
    const wx = THREE.MathUtils.clamp(cx + tp.getX(i), xMin + west, xMax - east);
    const wz = THREE.MathUtils.clamp(cz + tp.getZ(i), zMin + north, zMax - south);
    const h = height(wx, wz) + 0.144;
    tp.setXYZ(i, wx - cx, h, wz - cz);
    topGeo.attributes.uv.setXY(i, wx / GRAVEL_PICTURE_M, wz / GRAVEL_PICTURE_M);
  }
  topGeo.computeVertexNormals();
  const topMesh = new THREE.Mesh(topGeo, materials.ground(surface));
  topMesh.position.set(cx, 0, cz);
  topMesh.receiveShadow = true;

  // Solid vertical stone side skirts extending 0.34m down into the ground so edges never levitate
  const skirtDepth = 0.34;
  const addSideSkirt = (sx1: number, sz1: number, sx2: number, sz2: number, segs: number) => {
    const sGeo = new THREE.PlaneGeometry(Math.hypot(sx2 - sx1, sz2 - sz1), skirtDepth, segs, 1);
    const sp = sGeo.attributes.position;
    const dx = sx2 - sx1;
    const dz = sz2 - sz1;
    const len = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < sp.count; i++) {
      const u = sp.getX(i) / len + 0.5;
      const v = sp.getY(i); // +skirtDepth/2 top, -skirtDepth/2 bottom
      const wx = sx1 + dx * u;
      const wz = sz1 + dz * u;
      const topY = height(wx, wz) + 0.144;
      const y = v > 0 ? topY : topY - skirtDepth;
      sp.setXYZ(i, wx, y, wz);
    }
    sGeo.computeVertexNormals();
    const sMesh = new THREE.Mesh(sGeo, materials.skirt);
    sMesh.receiveShadow = true;
    edges.push(sMesh);
  };
  addSideSkirt(xMin, zMax, xMax, zMax, segsX); // South edge (+Z)
  addSideSkirt(xMax, zMin, xMin, zMin, segsX); // North edge (-Z)
  addSideSkirt(xMax, zMax, xMax, zMin, segsZ); // East edge (+X)
  addSideSkirt(xMin, zMin, xMin, zMax, segsZ); // West edge (-X)

  // The kerb: long stones on edge, a finger's breadth above the gravel they hold
  const isEW = kerbEdge === 'north' || kerbEdge === 'south';
  const len = isEW ? w : d;
  const inset = kerbM / 2 - 0.015; // its face stands clear of the skirt behind it
  const [kx, kz] = isEW ? [cx, kerbEdge === 'north' ? zMax - inset : zMin + inset] : [kerbEdge === 'east' ? xMax - inset : xMin + inset, cz];
  // One beam, bent to the ground where the path is not level: level blocks stood out of it on a slope. No more pieces than hold it within 2 cm.
  const kerbY = (t: number) => (isEW ? height(xMin + w * t, kz) : height(kx, zMin + d * t));
  const kerbSegs = fewestPieces(Math.max(1, Math.ceil(len / 2)), kerbY, 0.02);
  const kGeo = new THREE.BoxGeometry(isEW ? len + 0.04 : kerbM, 0.34, isEW ? kerbM : len + 0.04, isEW ? kerbSegs : 1, 1, isEW ? 1 : kerbSegs);
  const under = kGeo.groups[3]; // it lies in the ground
  kGeo.setIndex(Array.from(kGeo.index!.array).filter((_, i) => i < under.start || i >= under.start + under.count));
  kGeo.clearGroups();
  layOnSheet(kGeo, KERB_SHEET.kerb, isEW, isEW ? kx : kz, KERB_SHEET.longM * KERB_PIECES[kerb], kerb === 'beam' ? KERB_SHEET.slab : KERB_SHEET.kerb); // a beam's top is worn grey
  const kp = kGeo.attributes.position;
  for (let i = 0; i < kp.count; i++) {
    const kh = isEW ? height(kx + kp.getX(i), kz) : height(kx, kz + kp.getZ(i));
    kp.setY(i, kp.getY(i) + kh + 0.156 - 0.17);
  }
  kGeo.computeVertexNormals();
  const kMesh = new THREE.Mesh(kGeo, materials.kerb);
  kMesh.position.set(kx, 0, kz);
  kMesh.receiveShadow = true;
  edges.push(kMesh);
  return { top: layIn(rect.frame, topMesh), edges: edges.map((m) => layIn(rect.frame, m)) };
}
