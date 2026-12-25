import * as THREE from 'three';

/**
 * The cloth with a number plate that a racing animal wears over its back (the ewe C-145, Barnaby C-168): one row of measures an
 * animal, fitted to the skin of its model.
 */
export interface ClothRow {
  /** Standing: from z0 to z1 along the back and `angle` down each side of the line through the body at y. */
  z0: number;
  z1: number;
  y: number;
  angle: number;
  liftM: number;
  along: number;
  around: number;
  /** The number plate on each side, in cells of the cloth: from the middle of the back outwards, and along it. */
  plate: { fromMid: number; toMid: number; fromAlong: number; toAlong: number };
}
export const RACE_CLOTHS = {
  ewe: { z0: -0.13, z1: 0.1, y: 0.49, angle: 1.95, liftM: 0.012, along: 8, around: 26, plate: { fromMid: 4, toMid: 11, fromAlong: 2, toAlong: 6 } },
  horse: { z0: -0.36, z1: 0.24, y: 1.15, angle: 1.75, liftM: 0.012, along: 10, around: 26, plate: { fromMid: 5, toMid: 11, fromAlong: 2, toAlong: 8 } },
} satisfies Record<string, ClothRow>;

/**
 * A cloth laid over the back, moving with the body: a net of points found by looking outwards from inside the body,
 * smoothed over folds and lifted off it. The same net gives the cloth and, on each side, the plate.
 */
export function raceCloth(body: THREE.BufferGeometry, row: ClothRow): { cloth: THREE.BufferGeometry; plate: THREE.BufferGeometry } {
  const { z0, z1, y, angle, liftM, along, around, plate } = row;
  const pos = body.getAttribute('position');
  const index = body.index!;
  const near: THREE.Triangle[] = [];
  const corners: number[][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const f = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const zs = f.map((v) => pos.getZ(v));
    if (Math.max(...zs) < z0 || Math.min(...zs) > z1) continue;
    near.push(new THREE.Triangle(...(f.map((v) => new THREE.Vector3().fromBufferAttribute(pos, v)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])));
    corners.push(f);
  }
  const cols = around + 1;
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  let out: number[] = [];
  const turn = (c: number) => ((c / around) * 2 - 1) * angle;
  for (let a = 0; a <= along; a++) {
    for (let c = 0; c < cols; c++) {
      ray.origin.set(0, y, THREE.MathUtils.lerp(z0, z1, a / along));
      ray.direction.set(Math.sin(turn(c)), Math.cos(turn(c)), 0);
      let far = 0;
      for (const t of near) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) far = Math.max(far, hit.distanceTo(ray.origin));
      out.push(far);
    }
  }
  const around3 = (list: number[], pick: (near: number[]) => number) =>
    list.map((_, i) => {
      const a = Math.floor(i / cols);
      const c = i % cols;
      const seen: number[] = [];
      for (let da = -1; da <= 1; da++) for (let dc = -1; dc <= 1; dc++) {
        if (a + da >= 0 && a + da <= along && c + dc >= 0 && c + dc < cols) seen.push(list[(a + da) * cols + c + dc]);
      }
      return pick(seen);
    });
  const mean = (l: number[]) => l.reduce((p, q) => p + q, 0) / l.length;
  // It lies on the ridges of the fleece, not in its folds.
  out = around3(around3(around3(out, (l) => Math.max(...l)), mean), mean);
  const positions: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const v = new THREE.Vector3();
  const on = new THREE.Vector3();
  const share = new THREE.Vector3();
  const at = new THREE.Vector3();
  let best = 0;
  out.forEach((far, i) => {
    const c = i % cols;
    v.set(Math.sin(turn(c)) * (far + liftM), y + Math.cos(turn(c)) * (far + liftM), THREE.MathUtils.lerp(z0, z1, Math.floor(i / cols) / along));
    positions.push(v.x, v.y, v.z);
    // It moves as the skin under it does: the weights of the nearest point of the skin, between the three corners it lies in.
    let bestM = Infinity;
    for (let t = 0; t < near.length; t++) {
      near[t].closestPointToPoint(v, on);
      const d = on.distanceToSquared(v);
      if (d < bestM && near[t].getBarycoord(on, share)) [best, bestM] = [t, d], at.copy(share);
    }
    const sum = new Map<number, number>();
    corners[best].forEach((k, n) => {
      for (let w = 0; w < 4; w++) {
        const bone = body.getAttribute('skinIndex').getComponent(k, w);
        sum.set(bone, (sum.get(bone) ?? 0) + at.getComponent(n) * body.getAttribute('skinWeight').getComponent(k, w));
      }
    });
    const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const total = top.reduce((p, [, w]) => p + w, 0);
    for (let k = 0; k < 4; k++) {
      joints.push(top[k]?.[0] ?? 0);
      weights.push((top[k]?.[1] ?? 0) / total);
    }
  });
  const net = (lift: number, wanted: (a: number, fromMid: number) => boolean) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const faces: number[] = [];
    for (let a = 0; a < along; a++) for (let c = 0; c < around; c++) {
      if (!wanted(a, c < around / 2 ? around / 2 - 1 - c : c - around / 2)) continue;
      const i = a * cols + c;
      faces.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    if (lift) for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * lift, p.getY(i) + n.getY(i) * lift, p.getZ(i) + n.getZ(i) * lift);
    return geo;
  };
  return {
    cloth: net(0, () => true),
    plate: net(0.006, (a, m) => a >= plate.fromAlong && a < plate.toAlong && m >= plate.fromMid && m < plate.toMid),
  };
}
