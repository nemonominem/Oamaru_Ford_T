// C-123: what the player sees, checked against the car's own body.
//
// The collision code works on simplified shapes (circles, boxes). This audit ignores them and looks at
// the rendered meshes instead: it measures the Model T's real footprint from its own geometry, then
// lists every other visible mesh (people, carts, posts, crates) whose footprint overlaps it at a
// height where the two could touch. It is QA only (window.__oamaruQa.carIntrusionAudit) and walks
// the scene, so it is not called per frame.

import * as THREE from 'three';
import { partsOf } from '../sim/render/joinStill';

export interface CarIntrusion {
  /** Name chain from the scene root down to the mesh, for finding the source. */
  path: string;
  /** Top-level group under the audited root (traffic, world, passengers). */
  root: string;
  /** How far the mesh's footprint reaches into the car's footprint, in metres (smallest SAT overlap). */
  depthM: number;
  /** Mesh centre in car-local coordinates: x right(+)/left, z forward(+)/back. */
  localX: number;
  localZ: number;
  heightM: number;
}

export interface CarIntrusionAuditResult {
  car: { x: number; z: number; yaw: number };
  /** Car footprint measured from the rendered car meshes (car-local, metres). */
  carFootprint: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
  intrusions: CarIntrusion[];
  meshesChecked: number;
}

type V2 = { x: number; z: number };

const _m = new THREE.Matrix4();
const _inst = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _sphere = new THREE.Sphere();

function boxCorners(b: THREE.Box3): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    out.push(
      new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)
    );
  }
  return out;
}

function convexHull(points: V2[]): V2[] {
  const pts = points.slice().sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
  if (pts.length < 3) return pts;
  const cross = (o: V2, a: V2, b: V2) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lower: V2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: V2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Smallest overlap between two convex polygons over all separating axes; <= 0 means apart. */
function satOverlap(a: V2[], b: V2[]): number {
  let best = Infinity;
  const polys = [a, b];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      let ax = -(q.z - p.z);
      let az = q.x - p.x;
      const len = Math.hypot(ax, az);
      if (len < 1e-9) continue;
      ax /= len;
      az /= len;
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const v of a) { const d = v.x * ax + v.z * az; aMin = Math.min(aMin, d); aMax = Math.max(aMax, d); }
      for (const v of b) { const d = v.x * ax + v.z * az; bMin = Math.min(bMin, d); bMax = Math.max(bMax, d); }
      const o = Math.min(aMax, bMax) - Math.max(aMin, bMin);
      if (o <= 0) return o;
      best = Math.min(best, o);
    }
  }
  return best;
}

function namePath(obj: THREE.Object3D, stop: THREE.Object3D): string {
  const parts: string[] = [];
  let o: THREE.Object3D | null = obj;
  while (o && o !== stop) {
    parts.push(o.name || o.type);
    o = o.parent;
  }
  return parts.reverse().join('/');
}

/** Light cones, glows, beacons and sprites are not solid. */
function isSolid(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    if (m.transparent && m.opacity < 0.95) return false;
    if (m.depthWrite === false) return false;
    if ((m as THREE.Material & { blending?: number }).blending === THREE.AdditiveBlending) return false;
  }
  return true;
}

function visibleChain(obj: THREE.Object3D): boolean {
  let o: THREE.Object3D | null = obj;
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

/**
 * @param carRoot   the car's root object (its world matrix gives the car pose)
 * @param roots     scene groups to check against the car (traffic, world, passengers)
 * @param exclude   objects inside `roots` that ride with the car (seated passengers)
 * @param minDepthM overlaps shallower than this are ignored (default 0.04 m)
 */
export function auditCarIntrusions(
  carRoot: THREE.Object3D,
  roots: { name: string; object: THREE.Object3D }[],
  groundYAt: (x: number, z: number) => number,
  exclude: (obj: THREE.Object3D) => boolean = () => false,
  minDepthM = 0.04
): CarIntrusionAuditResult {
  carRoot.updateWorldMatrix(true, true);
  _inv.copy(carRoot.matrixWorld).invert();

  // 1. The car's footprint, from its own meshes, in car-local space (x right... as built, z forward).
  const fp = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, topY: -Infinity };
  carRoot.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !visibleChain(mesh) || !mesh.geometry || !isSolid(mesh)) return;
    if (exclude(mesh)) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    _m.multiplyMatrices(_inv, mesh.matrixWorld);
    for (const c of boxCorners(mesh.geometry.boundingBox!)) {
      c.applyMatrix4(_m);
      fp.minX = Math.min(fp.minX, c.x);
      fp.maxX = Math.max(fp.maxX, c.x);
      fp.minZ = Math.min(fp.minZ, c.z);
      fp.maxZ = Math.max(fp.maxZ, c.z);
      fp.topY = Math.max(fp.topY, c.y);
    }
  });
  const carPoly: V2[] = [
    { x: fp.minX, z: fp.minZ },
    { x: fp.maxX, z: fp.minZ },
    { x: fp.maxX, z: fp.maxZ },
    { x: fp.minX, z: fp.maxZ },
  ];
  const carPos = new THREE.Vector3().setFromMatrixPosition(carRoot.matrixWorld);
  const carGroundY = groundYAt(carPos.x, carPos.z);
  const reach = Math.hypot(Math.max(-fp.minX, fp.maxX), Math.max(-fp.minZ, fp.maxZ)) + 0.5;

  const intrusions: CarIntrusion[] = [];
  let checked = 0;

  const test = (mesh: THREE.Mesh, world: THREE.Matrix4, rootName: string, rootObj: THREE.Object3D) => {
    const bb = mesh.geometry.boundingBox!;
    _sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(world);
    if (_sphere.center.distanceTo(carPos) - _sphere.radius > reach) return;
    checked++;
    const pts: V2[] = [];
    let minY = Infinity, maxY = -Infinity;
    _m.multiplyMatrices(_inv, world);
    for (const c of boxCorners(bb)) {
      const w = c.clone().applyMatrix4(world);
      minY = Math.min(minY, w.y);
      maxY = Math.max(maxY, w.y);
      c.applyMatrix4(_m);
      pts.push({ x: c.x, z: c.z });
    }
    const hull = convexHull(pts);
    if (hull.length < 3) return;
    // Ground sheets, roads and building blocks are not things that stand in the car's way.
    let area = 0;
    for (let i = 0; i < hull.length; i++) {
      const p = hull[i], q = hull[(i + 1) % hull.length];
      area += p.x * q.z - q.x * p.z;
    }
    area = Math.abs(area) * 0.5;
    if (area > 40) return;
    // Must stand between 0.25 m above the car's ground and the car's roof.
    if (maxY < carGroundY + 0.25 || minY > carGroundY + fp.topY) return;
    if (maxY - minY < 0.12) return;
    const depth = satOverlap(hull, carPoly);
    if (depth < minDepthM) return;
    let cx = 0, cz = 0;
    for (const p of hull) { cx += p.x; cz += p.z; }
    intrusions.push({
      path: namePath(mesh, rootObj),
      root: rootName,
      depthM: Number(depth.toFixed(3)),
      localX: Number((cx / hull.length).toFixed(2)),
      localZ: Number((cz / hull.length).toFixed(2)),
      heightM: Number((maxY - minY).toFixed(2)),
    });
  };

  for (const r of roots) {
    r.object.updateWorldMatrix(true, true);
    r.object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || exclude(mesh) || !visibleChain(mesh) || !isSolid(mesh)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const inst = mesh as unknown as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, _inst);
          _v.setFromMatrixPosition(_inst).applyMatrix4(mesh.matrixWorld);
          if (_v.distanceTo(carPos) > reach + 6) continue;
          test(mesh, new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, _inst), r.name, r.object);
        }
      } else {
        for (const part of partsOf(mesh)) {
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
          test(part, part.matrixWorld, r.name, r.object);
        }
      }
    });
  }

  // One line per owner object is enough to find a source; keep the deepest mesh of each.
  const byOwner = new Map<string, CarIntrusion>();
  for (const it of intrusions) {
    const owner = it.root + ':' + it.path.split('/').slice(0, 2).join('/');
    const prev = byOwner.get(owner);
    if (!prev || it.depthM > prev.depthM) byOwner.set(owner, it);
  }
  const yaw = Math.atan2(carRoot.matrixWorld.elements[8], carRoot.matrixWorld.elements[10]);
  return {
    car: { x: Number(carPos.x.toFixed(2)), z: Number(carPos.z.toFixed(2)), yaw: Number(yaw.toFixed(3)) },
    carFootprint: {
      minX: Number(fp.minX.toFixed(3)),
      maxX: Number(fp.maxX.toFixed(3)),
      minZ: Number(fp.minZ.toFixed(3)),
      maxZ: Number(fp.maxZ.toFixed(3)),
      topY: Number(fp.topY.toFixed(3)),
    },
    intrusions: [...byOwner.values()].sort((a, b) => b.depthM - a.depthM),
    meshesChecked: checked,
  };
}

/**
 * Plan footprint of each direct child of `root`, in that child's own frame (x across, z along its
 * heading), from its solid visible meshes. QA only: it shows how long a dray or a cart really is,
 * to check the collision shape against it.
 */
export function measureChildFootprints(root: THREE.Object3D, near?: { x: number; z: number; r: number }) {
  root.updateWorldMatrix(true, true);
  const out: { name: string; x: number; z: number; yaw: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  const inv = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  for (const child of root.children) {
    if (!visibleChain(child)) continue;
    const pos = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld);
    if (near && Math.hypot(pos.x - near.x, pos.z - near.z) > near.r) continue;
    inv.copy(child.matrixWorld).invert();
    const fp = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    child.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || !visibleChain(mesh) || !isSolid(mesh)) return;
      if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      m.multiplyMatrices(inv, mesh.matrixWorld);
      for (const c of boxCorners(mesh.geometry.boundingBox!)) {
        c.applyMatrix4(m);
        fp.minX = Math.min(fp.minX, c.x);
        fp.maxX = Math.max(fp.maxX, c.x);
        fp.minZ = Math.min(fp.minZ, c.z);
        fp.maxZ = Math.max(fp.maxZ, c.z);
      }
    });
    if (!Number.isFinite(fp.minX)) continue;
    const r2 = (v: number) => Number(v.toFixed(2));
    out.push({
      name: child.name || child.type,
      x: r2(pos.x), z: r2(pos.z),
      yaw: r2(Math.atan2(child.matrixWorld.elements[8], child.matrixWorld.elements[10])),
      minX: r2(fp.minX), maxX: r2(fp.maxX), minZ: r2(fp.minZ), maxZ: r2(fp.maxZ),
    });
  }
  return out;
}
