// Captain Pike's telescope (C-173): one mesh that lies in a figure's closed hand.
//
// A hand telescope of one draw: a brass barrel covered with leather, and a draw tube with the eyepiece that slides into it. TELESCOPE
// says what it is made of from the object glass to the eye; the hand is at 0 and the eye on the +Y side, which is where the bone
// grip_R points when sitSpyglass (tools/assets/builders/figure.py) brings the hand to the eye. EYE_M must stay the distance between the two
// in that clip; tests/passengerProps.test.mjs holds it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** From the middle of the hand to the eyepiece when it is drawn out, metres. */
export const EYE_M = 0.165;
/** How far the draw tube slides in. */
const SLIDE_M = 0.085;

type Part = { from: number; to: number; radius: number; endRadius?: number; hex: number; slides?: true };
const BRASS = 0xb08d3e;
const LEATHER = 0x3b2417;
const GLASS = 0x1c2a30;
const BLACK = 0x17140f;

/** Radius of the covered barrel: the bar round which the hand was closed (specs/passenger-captain-1914.json, gripBarRadius). */
export const BARREL_RADIUS = 0.016;
export const TELESCOPE: readonly Part[] = [
  { from: -0.196, to: -0.194, radius: 0.0165, hex: GLASS },
  { from: -0.2, to: -0.17, radius: 0.019, hex: BRASS },
  { from: -0.17, to: 0.058, radius: BARREL_RADIUS, hex: LEATHER },
  { from: 0.058, to: 0.072, radius: 0.0175, hex: BRASS },
  { from: 0.072, to: EYE_M - 0.016, radius: 0.0125, hex: BRASS, slides: true },
  { from: EYE_M - 0.016, to: EYE_M, radius: 0.0125, endRadius: 0.0155, hex: BLACK, slides: true },
];
const AROUND = 12;

function shape(open: boolean): THREE.BufferGeometry {
  const colour = new THREE.Color();
  const parts = TELESCOPE.map((p) => {
    const slide = p.slides && !open ? SLIDE_M : 0;
    const geometry = new THREE.CylinderGeometry(p.endRadius ?? p.radius, p.radius, p.to - p.from, AROUND);
    geometry.translate(0, (p.from + p.to) / 2 - slide, 0);
    colour.setHex(p.hex);
    const n = geometry.attributes.position.count;
    geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => colour.toArray()[i % 3]), 3));
    return geometry;
  });
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export interface Telescope {
  mesh: THREE.Mesh;
  /** Drawn out to look through, or pushed together. */
  open: (drawn: boolean) => void;
  dispose: () => void;
}

export function buildTelescope(): Telescope {
  const drawn = shape(true), shut = shape(false);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const mesh = new THREE.Mesh(shut, material);
  mesh.name = 'telescope';
  mesh.castShadow = true;
  return {
    mesh,
    open: (yes) => {
      mesh.geometry = yes ? drawn : shut;
    },
    dispose: () => {
      for (const d of [drawn, shut, material]) d.dispose();
    },
  };
}
