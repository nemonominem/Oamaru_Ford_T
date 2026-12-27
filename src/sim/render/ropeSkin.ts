import * as THREE from 'three';

type Point = readonly [number, number, number];

/**
 * C-221: ropes as closed skins, all in one mesh. Neighbouring lengths share their ring of vertices, so a rope cannot come
 * apart at a bend, and both its ends are shut. `lay()` moves the ropes to new points (the same number each time).
 */
export function ropeSkin(ropes: readonly (readonly Point[])[], radius: number, sides: number): { geometry: THREE.BufferGeometry; lay: (ropes: readonly (readonly Point[])[]) => void } {
  const rings = ropes.reduce((n, r) => n + r.length, 0);
  const position = new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(rings * sides * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  let first = 0;
  for (const { length } of ropes) {
    const at = (ring: number, side: number) => first + ring * sides + (side % sides);
    for (let k = 0; k + 1 < length; k++) {
      for (let s = 0; s < sides; s++) index.push(at(k, s), at(k, s + 1), at(k + 1, s), at(k, s + 1), at(k + 1, s + 1), at(k + 1, s));
    }
    for (let s = 1; s + 1 < sides; s++) index.push(at(0, 0), at(0, s + 1), at(0, s), at(length - 1, 0), at(length - 1, s), at(length - 1, s + 1));
    first += length * sides;
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', position).setAttribute('normal', normal).setIndex(index);

  const [here, along, next, across, up, out] = Array.from({ length: 6 }, () => new THREE.Vector3());
  const lay = (now: readonly (readonly Point[])[]) => {
    let v = 0;
    for (const points of now) {
      across.set(0, 0, 0);
      points.forEach((p, k) => {
        here.fromArray(p);
        along.set(0, 0, 0);
        if (k > 0) along.add(next.fromArray(points[k - 1]).sub(here).normalize().negate());
        if (k + 1 < points.length) along.add(next.fromArray(points[k + 1]).sub(here).normalize());
        along.normalize();
        // Carried on from ring to ring, so the skin does not twist.
        if (k === 0) across.set(-along.z, 0, along.x);
        across.addScaledVector(along, -across.dot(along)).normalize();
        up.crossVectors(along, across);
        for (let s = 0; s < sides; s++) {
          const a = (s / sides) * Math.PI * 2;
          out.copy(across).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
          normal.setXYZ(v, out.x, out.y, out.z);
          position.setXYZ(v++, here.x + out.x * radius, here.y + out.y * radius, here.z + out.z * radius);
        }
      });
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  };
  lay(ropes);
  return { geometry, lay };
}
