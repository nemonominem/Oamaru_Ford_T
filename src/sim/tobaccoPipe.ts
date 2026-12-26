// Captain Pike's tobacco pipe (C-195): one mesh that lies in a figure's closed left hand.
//
// A briar with a bent stem of black vulcanite and a silver band, the kind a Dunedin tobacconist advertised for Christmas 1914 (HISTORY.md H-125; the bent stem and the band are ours).
// Its own frame: the foot of the bowl at 0, the bowl along +Y, the stem towards -Z. BOWL is the bowl's turned outline from the foot over the rim down to the
// tobacco, STEM the stem's line from the bowl to the bit. IN_HAND puts it on the bone grip_L: the foot of the bowl on the closed forefinger, and turned
// so that the clip sitPipe (tools/assets/builders/figure.py) ends with the bit between his lips; tests/passengerProps.test.mjs holds it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BRIAR = 0x5b2d18;
const CHAR = 0x1d1713;
const TOBACCO = 0x3d2b1c;
const BAND = 0xb4b0a4;
const VULCANITE = 0x16130f;

/** [radius, height, what it is made of from there on], metres. */
export const BOWL: readonly (readonly [radius: number, height: number, hex: number])[] = [
  [0, -0.002, BRIAR], [0.011, 0, BRIAR], [0.0172, 0.009, BRIAR], [0.0188, 0.022, BRIAR], [0.0178, 0.04, BRIAR], [0.0165, 0.047, CHAR], [0.0112, 0.0465, CHAR],
  [0.0108, 0.039, TOBACCO], [0, 0.041, TOBACCO],
];
/** [towards the lips, height, half width, half thickness, what it is made of from there on]. */
export const STEM: readonly (readonly [along: number, height: number, wide: number, thick: number, hex: number])[] = [
  [0.012, 0.012, 0.0082, 0.0082, BRIAR], [0.03, 0.0125, 0.0064, 0.0064, BRIAR], [0.05, 0.0155, 0.0062, 0.0062, BAND], [0.055, 0.0165, 0.0062, 0.0062, VULCANITE],
  [0.078, 0.023, 0.005, 0.0044, VULCANITE], [0.1, 0.0315, 0.0052, 0.003, VULCANITE], [0.1175, 0.0378, 0.0062, 0.0021, VULCANITE], [0.12, 0.0386, 0.0062, 0.0024, VULCANITE],
];
/** Where the lips close on it. */
export const BIT = new THREE.Vector3(0, 0.0372, -0.116);
/** Where the smoke rises. */
export const RIM = new THREE.Vector3(0, 0.05, 0);
export const IN_HAND = { position: new THREE.Vector3(0, 0.036, 0), quaternion: new THREE.Quaternion(0.2512, 0.8532, 0.0945, 0.4472) } as const;

const AROUND_BOWL = 12;
const AROUND_STEM = 7;

/** Rings of corners joined to a skin; the first and last ring are closed by their own size or left open where nobody sees in. */
function skin(rings: THREE.Vector3[][], colours: readonly number[]): THREE.BufferGeometry {
  const around = rings[0].length;
  const position: number[] = [], colour: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  // Every band between two rings has corners of its own, so that briar, band and vulcanite meet at a sharp edge.
  for (let r = 0; r + 1 < rings.length; r++) {
    c.setHex(colours[r]);
    const first = position.length / 3;
    for (const ring of [rings[r], rings[r + 1]]) for (const p of ring) position.push(p.x, p.y, p.z), colour.push(c.r, c.g, c.b);
    for (let k = 0; k < around; k++) {
      const [a, b] = [first + k, first + ((k + 1) % around)];
      index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const turn = (k: number, around: number) => (2 * Math.PI * k) / around;

export interface TobaccoPipe {
  mesh: THREE.Mesh;
  dispose: () => void;
}

export function buildTobaccoPipe(): TobaccoPipe {
  const bowl = skin(
    BOWL.map(([r, y]) => Array.from({ length: AROUND_BOWL }, (_, k) => new THREE.Vector3(Math.cos(turn(k, AROUND_BOWL)) * r, y, Math.sin(turn(k, AROUND_BOWL)) * r))),
    BOWL.map((b) => b[2])
  );
  const rings = STEM.map(([along, y, wide, thick]) =>
    Array.from({ length: AROUND_STEM }, (_, k) => new THREE.Vector3(Math.cos(turn(k, AROUND_STEM)) * wide, y + Math.sin(turn(k, AROUND_STEM)) * thick, -along))
  );
  const end = STEM[STEM.length - 1];
  rings.push(rings[rings.length - 1].map(() => new THREE.Vector3(0, end[1], -end[0])));
  const stem = skin(rings, STEM.map((s) => s[4]));
  const geometry = mergeGeometries([bowl, stem]);
  bowl.dispose();
  stem.dispose();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'tobacco pipe';
  mesh.castShadow = true;
  mesh.position.copy(IN_HAND.position);
  mesh.quaternion.copy(IN_HAND.quaternion);
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
