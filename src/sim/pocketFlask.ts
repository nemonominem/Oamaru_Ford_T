// The flask in Archie's breast pocket (U-078; HISTORY.md H-134): one small mesh on the bone `chest`, put there once when the model is loaded
// (assetModels.ts), so that every copy of the figure has it: at the wheel, on a bench, in the street, on the portrait.
//
// Flat glass in a stitched leather cover, with a metal cap, as the two in New Zealand museums. Only what stands out of the pocket is made.
import * as THREE from 'three';
import type { ModelId } from './assetModels';

/** Half width and half depth of an oval ring at `y` metres above the edge of the pocket. Two rings at one height make a step. */
type Ring = { y: number; half: [number, number]; hex: number };
const LEATHER = 0x3c2415;
const STITCH = 0x5f4129;
const METAL = 0xa9a69a;
const METAL_SHADE = 0x77756c;

export const FLASK: readonly Ring[] = [
  // The cover runs in behind the edge of the pocket, so that the cloth cuts it off in one clean line.
  { y: -0.014, half: [0.021, 0.0055], hex: LEATHER },
  { y: -0.004, half: [0.0225, 0.0095], hex: LEATHER },
  { y: 0.012, half: [0.0225, 0.0095], hex: LEATHER },
  { y: 0.0135, half: [0.0229, 0.0099], hex: STITCH },
  { y: 0.015, half: [0.0225, 0.0095], hex: LEATHER },
  { y: 0.021, half: [0.0195, 0.0088], hex: LEATHER },
  { y: 0.0245, half: [0.0125, 0.0082], hex: LEATHER },
  { y: 0.0245, half: [0.0105, 0.0085], hex: METAL_SHADE },
  { y: 0.026, half: [0.0112, 0.0092], hex: METAL },
  { y: 0.038, half: [0.0112, 0.0092], hex: METAL },
  { y: 0.0395, half: [0.01, 0.0082], hex: METAL },
  { y: 0.0395, half: [0, 0], hex: METAL },
];
const AROUND = 12;

/** Whose pocket: the middle of its edge in the frame of the bone `chest`, metres, and how far the flask leans back and to his left and
 *  is turned to his left, as the chest is there, degrees. */
export const IN_POCKET: Partial<Record<ModelId, { at: [number, number, number]; backDeg: number; leftDeg: number; turnDeg: number }>> = {
  'driver-archie-1914': { at: [0.164, -0.003, 0.0715], backDeg: 11, leftDeg: 6, turnDeg: 13 },
};

function flaskGeometry(): THREE.BufferGeometry {
  const place: number[] = [], colour: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  FLASK.forEach(({ y, half, hex }, k) => {
    c.setHex(hex);
    for (let i = 0; i < AROUND; i++) {
      const a = (2 * Math.PI * i) / AROUND;
      place.push(Math.sin(a) * half[0], y, Math.cos(a) * half[1]);
      colour.push(c.r, c.g, c.b);
      const next = (i + 1) % AROUND;
      if (k) index.push((k - 1) * AROUND + i, (k - 1) * AROUND + next, k * AROUND + next, (k - 1) * AROUND + i, k * AROUND + next, k * AROUND + i);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2 });

/** Puts the flask into the pocket of a model that has just been loaded, if IN_POCKET names one. */
export function putInPocket(id: ModelId, model: THREE.Object3D): void {
  const pocket = IN_POCKET[id];
  const bone = pocket && model.getObjectByName('chest');
  if (!pocket || !bone) return;
  const flask = new THREE.Mesh(flaskGeometry(), material);
  flask.name = 'flask';
  flask.position.set(...pocket.at);
  const rad = THREE.MathUtils.degToRad;
  flask.rotation.set(-rad(pocket.backDeg), rad(pocket.turnDeg), -rad(pocket.leftDeg), 'YXZ');
  bone.add(flask);
}
