/**
 * C-175: draws the road repair of roadRepair.ts as three meshes: trestle with the lantern's ironwork, its globe, and the
 * heap with the shovel. Trestle and heap share the goods material (vertex colours), so no new kind of material is needed.
 */
import * as THREE from 'three';
import { ROAD_REPAIR as R } from '../roadRepair';
import { Pieces, dice } from './streetGoodsMesh';

const colour = (hex: number, shade = 1): THREE.Color => new THREE.Color(hex).multiplyScalar(shade);
const UP = new THREE.Vector3(0, 1, 0);

/** A straight piece from a to b: `make` builds it upright, its middle on the origin, for the given length. */
function strut(p: Pieces, a: THREE.Vector3, b: THREE.Vector3, tint: THREE.Color, make: (length: number) => THREE.BufferGeometry): void {
  const along = b.clone().sub(a);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  p.add(make(along.length()), tint, m.setPosition(a.clone().add(b).multiplyScalar(0.5)));
}

/** `drop`: how far the lowest ground under the group lies below its origin, so the legs reach it on a slope. */
function trestleGeometry(seed: number, drop: number): THREE.BufferGeometry {
  const rand = dice(seed);
  const p = new Pieces();
  const { rail, legs, z, tieY } = R.trestle;
  const wood = (): THREE.Color => colour(R.colours.timber, 0.85 + 0.25 * rand());
  p.box(0, rail.middleY, z, rail.length, rail.height, rail.thick, wood());
  for (const x of [-legs.x, legs.x]) {
    for (const side of [-1, 1]) {
      const top = new THREE.Vector3(x, legs.topY, z + side * legs.topSpread);
      const foot = new THREE.Vector3(x, 0, z + side * legs.footSpread);
      const down = foot.clone().sub(top).normalize();
      foot.addScaledVector(down, drop / -down.y);
      strut(p, top, foot, wood(), (l) => new THREE.BoxGeometry(legs.section, l, legs.section * 0.7));
      // Bolt head on the outside of each leg.
      p.box(x, rail.middleY + 0.01, z + side * (legs.topSpread + 0.032), 0.022, 0.022, 0.012, colour(R.colours.lampIron));
    }
    const spread = THREE.MathUtils.lerp(legs.footSpread, legs.topSpread, tieY / legs.topY);
    p.box(x + legs.section * 0.5 + 0.01, tieY, z, 0.02, 0.07, spread * 2 + 0.06, wood());
  }

  // The lantern: tank, burner, two side tubes, chimney and hood, guard wires, and the handle over a hook in the rail.
  const L = R.lantern;
  const iron = colour(R.colours.lampIron);
  const light = colour(R.colours.lampIron, 1.7);
  const at = (y: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(L.x, y, z);
  const drum = (rTop: number, rBottom: number, h: number, bottom: number, tint: THREE.Color): void =>
    p.add(new THREE.CylinderGeometry(rTop, rBottom, h, 12), tint, at(bottom + h / 2));
  const b = L.bottomY;
  drum(L.tankRadius, L.tankRadius, 0.055, b, iron);
  drum(0.035, L.tankRadius, 0.018, b + 0.055, light);
  drum(0.03, 0.035, 0.03, b + 0.07, iron);
  drum(0.038, 0.046, 0.022, b + 0.198, light);
  drum(0.032, 0.032, 0.035, b + 0.22, iron);
  drum(0.012, 0.05, 0.022, b + 0.255, light);
  const wire = (r: number) => (l: number) => new THREE.CylinderGeometry(r, r, l, 5);
  const v = (x: number, y: number, dz = 0): THREE.Vector3 => new THREE.Vector3(L.x + x, y, z + dz);
  for (const s of [-1, 1]) {
    strut(p, v(s * 0.066, b + 0.05), v(s * 0.078, b + 0.1), iron, wire(0.008));
    strut(p, v(s * 0.078, b + 0.1), v(s * 0.078, b + 0.21), iron, wire(0.008));
    strut(p, v(s * 0.078, b + 0.21), v(s * 0.028, b + 0.245), iron, wire(0.008));
    // Handle: up from the shoulders to the hook.
    strut(p, v(s * 0.078, b + 0.2), v(s * 0.05, L.topY - 0.03), light, wire(0.003));
    strut(p, v(s * 0.05, L.topY - 0.03), v(0, L.topY), light, wire(0.003));
    // Guard wires before and behind the globe.
    strut(p, v(-0.07, b + 0.13, s * 0.052), v(0.07, b + 0.13, s * 0.052), light, wire(0.0025));
    strut(p, v(-0.07, b + 0.165, s * 0.052), v(0.07, b + 0.165, s * 0.052), light, wire(0.0025));
  }
  strut(p, v(0, L.topY - 0.006), v(0, rail.middleY - rail.height / 2 + 0.005), iron, wire(0.005));
  return p.done();
}

/** The globe: a small barrel of glass, narrower at the ends. */
function globeGeometry(): THREE.BufferGeometry {
  const L = R.lantern;
  const profile = [[0.034, -0.058], [0.046, -0.035], [L.globeRadius, -0.005], [0.045, 0.03], [0.034, 0.056]];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 12).translate(L.x, L.globeMiddleY, R.trestle.z);
}

/** A heap of broken road metal, 18 inches high, with the shovel standing in it. `drop` as for the trestle. */
function heapGeometry(seed: number, drop: number): THREE.BufferGeometry {
  const rand = dice(seed + 5);
  const p = new Pieces();
  const H = R.heap;
  const [cx, cz] = H.at;
  const rise = (d: number): number => H.height * Math.max(0, 1 - Math.pow(d, 1.35));
  const RINGS = [0, 0.17, 0.34, 0.5, 0.66, 0.82, 1];
  const SIDES = 22;
  const wobble = Array.from({ length: SIDES }, () => 0.88 + 0.12 * rand());
  const point = (ring: number, side: number): THREE.Vector3 => {
    const d = RINGS[ring];
    const a = (side / SIDES) * Math.PI * 2;
    const w = 1 - (1 - wobble[side % SIDES]) * d;
    const bump = ring === 0 || ring === RINGS.length - 1 ? 0 : 0.016 * Math.sin(side * 2.4 + ring * 1.9);
    return new THREE.Vector3(cx + Math.cos(a) * H.halfLength * d * w, ring === RINGS.length - 1 ? -drop : rise(d) + bump, cz + Math.sin(a) * H.halfWidth * d * w);
  };
  const tris: number[] = [];
  const face = (...q: THREE.Vector3[]): void => { for (const c of q) tris.push(c.x, c.y, c.z); };
  for (let r = 0; r + 1 < RINGS.length; r++)
    for (let s = 0; s < SIDES; s++) {
      const [a, b, c, d] = [point(r, s), point(r, s + 1), point(r + 1, s + 1), point(r + 1, s)];
      if (r > 0) face(a, b, c);
      face(a, c, d);
    }
  const mound = new THREE.BufferGeometry();
  mound.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  // Each facet leans its own way, as loose stone catches the light: no smooth dome.
  mound.computeVertexNormals();
  p.add(mound, (x, y, z) => colour(R.colours.metal, 0.6 + 0.4 * Math.abs(Math.sin(x * 137 + z * 253 + y * 91))));
  // Broken stones over it, a few rolled to the foot.
  for (let i = 0; i < H.stones; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 1.02;
    const size = 0.02 + 0.026 * rand() * rand();
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    m.setPosition(cx + Math.cos(a) * H.halfLength * d * 0.92, rise(d) + size * 0.2, cz + Math.sin(a) * H.halfWidth * d * 0.92);
    p.add(new THREE.IcosahedronGeometry(size, 0).scale(1.3, 0.8, 1), colour(R.colours.metal, 0.65 + 0.5 * rand()), m);
  }
  // The shovel: blade in the heap, ash shaft, T handle.
  const S = R.shovel;
  const foot = new THREE.Vector3(S.x, 0.2, S.z);
  const lean = new THREE.Vector3(Math.sin(S.lean), Math.cos(S.lean), 0);
  const along = (l: number): THREE.Vector3 => foot.clone().addScaledVector(lean, l);
  strut(p, along(0), along(0.3), colour(R.colours.blade), (l) => new THREE.BoxGeometry(0.02, l, 0.2));
  strut(p, along(0.28), along(S.length), colour(R.colours.shaft), (l) => new THREE.CylinderGeometry(0.016, 0.018, l, 7));
  const top = along(S.length);
  strut(p, top.clone().add(new THREE.Vector3(0, 0, -0.06)), top.clone().add(new THREE.Vector3(0, 0, 0.06)), colour(R.colours.shaft, 0.85), (l) => new THREE.CylinderGeometry(0.015, 0.015, l, 7));
  return p.done();
}

/** Children in the order LOOSE_PROP_PARTS names them: 0 trestle and lantern, 1 globe, 2 heap and shovel. */
export function roadRepairMeshes(
  paint: THREE.Material,
  glass: THREE.Material,
  seed: number,
  drop: number,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Mesh[] {
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, shadow: boolean): THREE.Mesh => {
    const m = new THREE.Mesh(track(geo), mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    return m;
  };
  return [
    mesh(trestleGeometry(seed, drop), paint, 'road-repair-trestle', true),
    mesh(globeGeometry(), glass, 'road-repair-globe', false),
    mesh(heapGeometry(seed, drop), paint, 'road-repair-heap', true),
  ];
}
