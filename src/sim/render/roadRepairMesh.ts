/**
 * C-177: draws the road repair of roadRepair.ts: trestle with the lantern's ironwork, its globe, the heap, and its stones with
 * the shovel. Trestle and stones share the goods material (vertex colours); globe and heap are plain materials of kinds the
 * street already has, so no new shader is needed.
 */
import * as THREE from 'three';
import { ROAD_REPAIR as R, heapHeight } from '../roadRepair';
import { DRAW_RULES } from './drawBudget';
import { simplifyShadows } from './shadowShape';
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

/** The heap: a smooth mound over heapHeight(), printed with the road's own macadam picture. `drop` as for the trestle. */
function moundGeometry(drop: number): THREE.BufferGeometry {
  const PRINTS = 20; // the macadam picture is set to repeat this often for one step of uv (textures.ts)
  const H = R.heap;
  const RINGS = 10;
  const SIDES = 28;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const put = (x: number, y: number, z: number): void => {
    pos.push(x, y, z);
    // The picture's two wheel tracks run along v at a quarter and three quarters of u: they fall outside the heap or on its foot.
    uv.push(((z - H.at[1]) / H.printM + 0.5) / PRINTS, (x + y * 0.5) / H.printM / PRINTS);
  };
  put(H.at[0], heapHeight(H.at[0], H.at[1]), H.at[1]);
  for (let r = 1; r <= RINGS; r++)
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2;
      const d = r / RINGS;
      const x = H.at[0] + Math.cos(a) * H.halfLength * d;
      const z = H.at[1] + Math.sin(a) * H.halfWidth * d;
      const h = heapHeight(x, z);
      put(x, h > 0 ? h : -drop, z);
    }
  for (let s = 0; s < SIDES; s++) index.push(0, 1 + ((s + 1) % SIDES), 1 + s);
  for (let r = 0; r + 1 < RINGS; r++)
    for (let s = 0; s < SIDES; s++) {
      const [a, b] = [1 + r * SIDES + s, 1 + r * SIDES + ((s + 1) % SIDES)];
      index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** What stands out of the heap: single stones bedded in it, a few rolled to its foot, and the shovel. */
function stonesAndShovelGeometry(seed: number): THREE.BufferGeometry {
  const rand = dice(seed + 5);
  const p = new Pieces();
  const H = R.heap;
  for (let i = 0; i < H.stones; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 1.04;
    const size = 0.014 + 0.022 * rand() * rand();
    const x = H.at[0] + Math.cos(a) * H.halfLength * d * 0.95;
    const z = H.at[1] + Math.sin(a) * H.halfWidth * d * 0.95;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    // Two thirds of a stone lie in the heap; on the road it lies on it.
    const h = heapHeight(x, z);
    m.setPosition(x, h > 0.02 ? h - size * 0.25 : size * 0.4, z);
    p.add(new THREE.IcosahedronGeometry(size, 0).scale(1.3, 0.8, 1), colour(R.colours.metal, 0.75 + 0.4 * rand()), m);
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

/**
 * The light on the road and the heap: a sheet laid over both, its picture (the halo of the street lamps) read by the
 * distance from the flame, so it falls off over the heap as over the ground. `ground` gives the road's height in the group's frame.
 */
export function lampPoolGeometry(ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const L = R.lantern;
  const reach = R.light.poolM;
  const N = 36;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const x = L.x + (i / N - 0.5) * 2 * reach;
      const z = R.trestle.z + (j / N - 0.5) * 2 * reach;
      const h = heapHeight(x, z);
      const y = Math.max(ground(x, z), h) + 0.02;
      pos.push(x, y, z);
      // The tank throws its own shade straight down, so the bright middle of the picture is left out.
      const far = Math.min(1, 0.13 + (0.87 * Math.hypot(x - L.x, y - L.globeMiddleY, z - R.trestle.z)) / reach);
      uv.push(0.5 + 0.5 * far, 0.5); // from the middle of the picture outwards, whatever the direction
      if (i < N && j < N) {
        const a = j * (N + 1) + i;
        index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Children in the order LOOSE_PROP_PARTS names them: 0 trestle and lantern, 1 globe, 2 heap, 3 its stones and the shovel. */
export function roadRepairMeshes(
  mats: { paint: THREE.Material; glass: THREE.Material; gravel: THREE.Material },
  seed: number,
  drop: number,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Mesh[] {
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, shadow: boolean): THREE.Mesh => {
    const m = new THREE.Mesh(track(geo), mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    // The stones of the heap are smaller than a cell of the shadow map: whole, they cost 2,200 triangles that nobody sees.
    simplifyShadows(m, DRAW_RULES.skinShadowErrorM);
    return m;
  };
  return [
    mesh(trestleGeometry(seed, drop), mats.paint, 'road-repair-trestle', true),
    mesh(globeGeometry(), mats.glass, 'road-repair-globe', false),
    mesh(moundGeometry(drop), mats.gravel, 'road-repair-heap', true),
    mesh(stonesAndShovelGeometry(seed), mats.paint, 'road-repair-stones', true),
  ];
}
