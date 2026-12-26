// Shade in the corners of a thing built once: less light under a roof, behind a seat, inside a mudguard (U-077).
//
//   merged meshes with colours  ->  a coarse grid of what is solid  ->  from every corner, how much of the open sky and
//   surroundings the shape itself hides  ->  the corner's colour, darkened
//
// Worked out from the shape when it is built, so it can't fall behind it, and it costs nothing while drawing. The dust of an
// unsealed road goes on in the same pass: most low down, and on what lies level.
import * as THREE from 'three';

export interface ShadeRules {
  /** Edge of a cell of the grid, metres. */
  cell: number;
  /** How far a corner looks, in cells. */
  reach: number;
  /** Share of the light that a corner hidden on all sides loses. */
  depth: number;
  dust: { color: THREE.Color; /** Share of dust at the foot and what it falls to at `top` metres. */ foot: number; top: number; level: number };
}

const DIRECTIONS = (() => {
  const out: THREE.Vector3[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) out.push(new THREE.Vector3(x, y, z).normalize());
  return out;
})();

export function shadeBody(meshes: readonly THREE.Mesh[], rules: ShadeRules): void {
  const bounds = new THREE.Box3();
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    bounds.union(m.geometry.boundingBox!);
  }
  bounds.expandByScalar(rules.cell);
  const { min } = bounds;
  const size = bounds.getSize(new THREE.Vector3()).divideScalar(rules.cell).ceil();
  const solid = new Uint8Array(size.x * size.y * size.z);
  const cellOf = (x: number, y: number, z: number) => {
    const i = Math.floor((x - min.x) / rules.cell);
    const j = Math.floor((y - min.y) / rules.cell);
    const k = Math.floor((z - min.z) / rules.cell);
    return i < 0 || j < 0 || k < 0 || i >= size.x || j >= size.y || k >= size.z ? -1 : i + size.x * (j + size.y * k);
  };
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const m of meshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i + 2 < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1).sub(a);
      c.fromBufferAttribute(p, i + 2).sub(a);
      const n = Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / (rules.cell * 0.8));
      for (let u = 0; u <= n; u++)
        for (let v = 0; u + v <= n; v++) {
          const at = cellOf(a.x + (b.x * u + c.x * v) / n, a.y + (b.y * u + c.y * v) / n, a.z + (b.z * u + c.z * v) / n);
          if (at >= 0) solid[at] = 1;
        }
    }
  }

  const n = new THREE.Vector3();
  for (const m of meshes) {
    const { position: p, normal, color } = m.geometry.attributes;
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i);
      n.fromBufferAttribute(normal, i);
      let hidden = 0;
      let all = 0;
      for (const d of DIRECTIONS) {
        const facing = d.dot(n);
        if (facing < 0.2) continue;
        all += facing;
        // Start clear of the corner's own surface.
        for (let s = 1.2; s <= rules.reach; s += 1) {
          const at = cellOf(a.x + (n.x * 1.3 + d.x * s) * rules.cell, a.y + (n.y * 1.3 + d.y * s) * rules.cell, a.z + (n.z * 1.3 + d.z * s) * rules.cell);
          if (at >= 0 && solid[at]) {
            hidden += facing * (1 - 0.6 * (s / rules.reach));
            break;
          }
        }
      }
      const light = 1 - rules.depth * (all > 0 ? hidden / all : 0);
      const { dust } = rules;
      const low = Math.max(0, 1 - a.y / dust.top);
      const share = Math.min(0.85, dust.foot * low * low + dust.level * Math.max(0, n.y) ** 3);
      color.setXYZ(
        i,
        THREE.MathUtils.lerp(color.getX(i), dust.color.r, share) * light,
        THREE.MathUtils.lerp(color.getY(i), dust.color.g, share) * light,
        THREE.MathUtils.lerp(color.getZ(i), dust.color.b, share) * light,
      );
    }
    color.needsUpdate = true;
  }
}
