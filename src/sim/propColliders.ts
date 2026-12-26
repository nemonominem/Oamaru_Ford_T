// C-123: every post the car can reach is solid.
//
// Two sources feed one registry:
// 1. Declared colliders in terrain.ts (STATIC_PROP_COLLIDERS: tree guards, telegraph poles, wharf
//    bollards; ROAD_OBSTRUCTIONS: crates, road repairs, churns). These exist without a renderer, so the Node sim tests see them.
// 2. Derived colliders, read once from the built world: every solid, visible mesh (or mesh instance)
//    that stands on the ground, is at least 0.6 m tall and at most 0.6 m across gets a circle that
//    covers its footprint. Gas lamps, verandah posts, kiosk legs, notice posts and any post added
//    later become solid without anyone having to remember to list them. Before this, a post was
//    solid only if someone had copied its coordinates into terrain.ts, and most had not.
//
// A collider with a planting day (the tree guards, H-068) is solid from that day on. stepVehiclePhysics() says what day it is,
// so the car, the traffic and the tests all go by the date of the game; until it has, everything stands.
//
// Physics asks for the colliders near the car through a 4 m grid, so a few thousand posts cost
// the same per step as the old fixed list.

import * as THREE from 'three';
import { ROAD_OBSTRUCTIONS, STATIC_PROP_COLLIDERS, type StaticPropCollider } from './terrain';
import { stands } from './vegetation';

export interface PropCollider extends StaticPropCollider {
  label?: string;
}

const CELL_M = 4;
const grid = new Map<string, PropCollider[]>();
const all: PropCollider[] = [];
let today = Infinity;
let standing: PropCollider[] | null = null;
const EMPTY: PropCollider[] = [];

function cellKey(cx: number, cz: number): string {
  return cx + ',' + cz;
}

function insert(c: PropCollider): void {
  all.push(c);
  standing = null;
  const minX = Math.floor((c.x - c.radius) / CELL_M);
  const maxX = Math.floor((c.x + c.radius) / CELL_M);
  const minZ = Math.floor((c.z - c.radius) / CELL_M);
  const maxZ = Math.floor((c.z + c.radius) / CELL_M);
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gz = minZ; gz <= maxZ; gz++) {
      const k = cellKey(gx, gz);
      let list = grid.get(k);
      if (!list) {
        list = [];
        grid.set(k, list);
      }
      list.push(c);
    }
  }
}

for (const c of STATIC_PROP_COLLIDERS) insert(c);
for (const o of ROAD_OBSTRUCTIONS) insert({ x: o.x, z: o.z, radius: o.radius, label: `Road obstruction (${o.kind})` });
const declaredCount = all.length;

const _near: PropCollider[] = [];
const _seen = new Set<PropCollider>();

/**
 * Colliders whose circle could touch a car centred at (x, z). The returned array is reused by the
 * next call; read it before calling again.
 */
export function getStaticPropCollidersNear(x: number, z: number, reachM = 2.2): readonly PropCollider[] {
  _near.length = 0;
  _seen.clear();
  const minX = Math.floor((x - reachM) / CELL_M);
  const maxX = Math.floor((x + reachM) / CELL_M);
  const minZ = Math.floor((z - reachM) / CELL_M);
  const maxZ = Math.floor((z + reachM) / CELL_M);
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gz = minZ; gz <= maxZ; gz++) {
      const list = grid.get(cellKey(gx, gz)) ?? EMPTY;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (_seen.has(c) || !stands(c, today)) continue;
        _seen.add(c);
        _near.push(c);
      }
    }
  }
  return _near;
}

/** A spot is free for a figure of radius `r` when no post or tree guard stands there (C-123). */
export function spotIsFree(x: number, z: number, r: number): boolean {
  return getStaticPropCollidersNear(x, z, r + 0.6).every((c) => Math.hypot(c.x - x, c.z - z) >= c.radius + r);
}

/** All colliders whatever the day, declared first, then derived (QA and tests). */
export function getAllPropColliders(): readonly PropCollider[] {
  return all;
}

/** The day of 1914 (1 to 365) it is in the game. Returns what stands from now on and did not before. */
export function setPropDay(dayOfYear: number): readonly PropCollider[] {
  if (dayOfYear === today) return EMPTY;
  const added = all.filter((c) => stands(c, dayOfYear) && !stands(c, today));
  if (added.length > 0 || all.some((c) => stands(c, today) && !stands(c, dayOfYear))) standing = null;
  today = dayOfYear;
  return added;
}

/** The colliders that stand today. The same array until one is added or a day changes what stands. */
export function getStandingPropColliders(): readonly PropCollider[] {
  standing ??= all.filter((c) => stands(c, today));
  return standing;
}

/** True when an existing collider covers a circle all year, so that a post inside it adds nothing. */
function covered(x: number, z: number, r: number): boolean {
  const list = getStaticPropCollidersNear(x, z, r + 0.5);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.plantedDay === undefined && Math.hypot(c.x - x, c.z - z) + r <= c.radius + 0.03) return true;
  }
  return false;
}

/** Tests: drop every derived collider. */
export function clearDerivedPropColliders(): void {
  const keep = all.slice(0, declaredCount);
  all.length = 0;
  standing = null;
  grid.clear();
  for (const c of keep) insert(c);
}

export function registerPropColliders(list: readonly PropCollider[]): number {
  let added = 0;
  for (const c of list) {
    if (covered(c.x, c.z, c.radius)) continue;
    insert(c);
    added++;
  }
  return added;
}

/** Limits for what counts as a post. */
export const POST_RULE = {
  minHeightM: 0.6,
  maxAcrossM: 0.6,
  /** The base must be within this of the ground under it (so roof finials and hanging signs are skipped). */
  baseToGroundM: 0.4,
} as const;

const _bb = new THREE.Box3();
const _m = new THREE.Matrix4();
const _inst = new THREE.Matrix4();

function isSolidVisible(mesh: THREE.Mesh): boolean {
  let o: THREE.Object3D | null = mesh;
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    if (m.transparent && m.opacity < 0.95) return false;
    if (m.depthWrite === false) return false;
    // Alpha-tested cards (foliage, flags) are pictures, not posts.
    if (m.alphaTest > 0) return false;
  }
  return true;
}

/**
 * Reads the built world and returns a collider for every free-standing post in it (see the file note).
 * `groundAt` is the rendered ground height; `labelOf` may name a mesh for contact logs.
 */
export function derivePostColliders(
  root: THREE.Object3D,
  groundAt: (x: number, z: number) => number
): PropCollider[] {
  root.updateWorldMatrix(true, true);
  const out: PropCollider[] = [];
  const consider = (mesh: THREE.Mesh, world: THREE.Matrix4) => {
    _bb.copy(mesh.geometry.boundingBox!).applyMatrix4(world);
    // A post with something wider on top (a gas lamp) says how thick it is where cars and people meet it.
    const own: number | undefined = mesh.userData.postRadiusM ?? mesh.parent?.userData.postRadiusM;
    const across = own !== undefined ? own * 2 : Math.max(_bb.max.x - _bb.min.x, _bb.max.z - _bb.min.z);
    const height = _bb.max.y - _bb.min.y;
    if (across > POST_RULE.maxAcrossM || height < POST_RULE.minHeightM) return;
    const cx = (_bb.min.x + _bb.max.x) * 0.5;
    const cz = (_bb.min.z + _bb.max.z) * 0.5;
    if (Math.abs(_bb.min.y - groundAt(cx, cz)) > POST_RULE.baseToGroundM) return;
    let named: THREE.Object3D | null = mesh;
    while (named && !named.name && named !== root) named = named.parent;
    const r = own ?? Math.hypot(_bb.max.x - _bb.min.x, _bb.max.z - _bb.min.z) * 0.5;
    const label = named && named !== root && named.name ? named.name : 'Street post';
    out.push({ x: cx, z: cz, radius: Math.max(0.06, r), label });
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !isSolidVisible(mesh)) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const inst = mesh as unknown as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, _inst);
        _m.multiplyMatrices(mesh.matrixWorld, _inst);
        consider(mesh, _m);
      }
    } else {
      consider(mesh, mesh.matrixWorld);
    }
  });
  return out;
}
