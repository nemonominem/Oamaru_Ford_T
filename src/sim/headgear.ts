// Hats of the people who ride in a motor (U-089): who wears what is the table WORN, what a hat is made of the table HATS.
//
// The rule: in the open air everybody has a hat on, in the motor and on foot, and nobody wears goggles in town (HISTORY.md H-124; MOOD.md
// §2.1). A figure whose model already has its hat says so in its row; for a bareheaded model the hat is made here and put on once, when the
// file is loaded (assetModels.ts). Every copy of the figure then has it: at the wheel, on a bench, in the street, on its portrait.
// The motorists and cyclists of the traffic are street people: their hats are in people/riding.ts, held by the same test
// (tests/headgear.test.mjs).
//
// Hair does not come through: tuckHair() presses what stands above the hat's band into the crown and drops the faces nobody can see.
// The hat hangs on the bone `head`, one mesh of coloured corners, no material of a new kind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelId } from './assetModels';

/** Plait and tweed are never one flat colour: each corner is up to this share lighter or darker. */
const UNEVEN = 0.13;
const uneven = (i: number, j: number) => 1 + UNEVEN * (2 * ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) ** 2 - 0.66);

/** A ring round the head: size as a multiple of the band, height above it in metres, colour; `out` metres are added to the size. */
type Ring = { size: number; y: number; hex: number; out?: number };
interface HatShape {
  /** From the lining at the middle outwards, over the edge and up to the top. A new list starts a crease. */
  skins: readonly (readonly Ring[])[];
  /** The crown inside, metres above the band: hair is kept below it. */
  crownM: number;
  /** How far front and back of the soft part hang down or stand up, metres; the band itself stays level. */
  dipFront: number;
  dipBack: number;
  /** A peak over the eyes: reach beyond the band, drop at its edge, half of its spread in degrees. */
  peak?: { reachM: number; dropM: number; halfDeg: number; hex: number; underHex: number };
  /** A flat bow on the ribbon, on this side (degrees from the front, + to their left). */
  bow?: { atDeg: number; hex: number };
}

const TWEED = 0x4f463a;
const TWEED_LIGHT = 0x5a5042;
const TWEED_SHADE = 0x352e26;
const LINING = 0x211c18;
const STRAW = 0xb49a66;
const STRAW_DARK = 0x9c8252;
const RIBBON = 0x4a141c;

export const HATS = {
  /** A motorist's tweed cap, wide and soft on the band, as the driver of Searle's bus wears his. */
  motoringCap: {
    skins: [
      [{ size: 0, y: 0.01, hex: LINING }, { size: 0.98, y: 0.008, hex: LINING }],
      [{ size: 0.98, y: 0.008, hex: TWEED_SHADE }, { size: 1.01, y: 0, hex: TWEED_SHADE }, { size: 1.03, y: 0.012, hex: TWEED }, { size: 1.07, y: 0.02, hex: TWEED_SHADE }],
      [
        { size: 1.07, y: 0.02, hex: TWEED_SHADE }, { size: 1.18, y: 0.021, hex: TWEED_SHADE }, { size: 1.255, y: 0.028, hex: TWEED }, { size: 1.27, y: 0.036, hex: TWEED_LIGHT },
        { size: 1.22, y: 0.047, hex: TWEED }, { size: 1.05, y: 0.059, hex: TWEED_LIGHT }, { size: 0.75, y: 0.069, hex: TWEED }, { size: 0.4, y: 0.074, hex: TWEED_LIGHT }, { size: 0.09, y: 0.075, hex: TWEED },
      ],
      [{ size: 0.09, y: 0.074, hex: TWEED_SHADE }, { size: 0.08, y: 0.079, hex: TWEED }, { size: 0, y: 0.08, hex: TWEED }],
    ],
    crownM: 0.06,
    dipFront: -0.02,
    dipBack: -0.008,
    peak: { reachM: 0.056, dropM: 0.026, halfDeg: 66, hex: TWEED, underHex: TWEED_SHADE },
  },
  /** A lady's wide summer straw with a dark ribbon, plaited in rings. */
  wideStraw: {
    skins: [
      [{ size: 0, y: 0.01, hex: LINING }, { size: 0.98, y: 0.008, hex: LINING }],
      [
        { size: 0.98, y: 0.008, hex: STRAW_DARK }, { size: 1, y: 0, hex: STRAW_DARK }, { size: 1, out: 0.065, y: -0.002, hex: STRAW_DARK },
        { size: 1, out: 0.092, y: -0.009, hex: STRAW_DARK },
      ],
      [
        { size: 1, out: 0.092, y: -0.009, hex: STRAW_DARK }, { size: 1, out: 0.094, y: -0.006, hex: STRAW }, { size: 1, out: 0.082, y: 0.001, hex: STRAW_DARK }, { size: 1, out: 0.066, y: 0.004, hex: STRAW },
        { size: 1, out: 0.036, y: 0.006, hex: STRAW_DARK }, { size: 1.07, y: 0.006, hex: STRAW },
      ],
      [{ size: 1.09, y: 0.006, hex: RIBBON }, { size: 1.085, y: 0.036, hex: RIBBON }, { size: 1.05, y: 0.038, hex: RIBBON }],
      [
        { size: 1.05, y: 0.036, hex: STRAW_DARK }, { size: 1.035, y: 0.054, hex: STRAW }, { size: 1.01, y: 0.068, hex: STRAW_DARK }, { size: 0.93, y: 0.079, hex: STRAW },
        { size: 0.72, y: 0.085, hex: STRAW_DARK }, { size: 0.4, y: 0.087, hex: STRAW }, { size: 0, y: 0.088, hex: STRAW_DARK },
      ],
    ],
    crownM: 0.076,
    dipFront: 0,
    dipBack: 0,
    bow: { atDeg: 78, hex: RIBBON },
  },
} as const satisfies Record<string, HatShape>;
export type HatKind = keyof typeof HATS;

/** Where the band sits on a head: its middle from the head joint, half its width and depth (metres), and its tilt (degrees, + looks up). */
interface Fit {
  at: readonly [number, number, number];
  half: readonly [number, number];
  tiltDeg: number;
}
type Worn = { hat: HatKind; fit: Fit } | { inModel: string } | { none: string };

/** Everybody who can be in the player's motor. A new figure needs a row (tests/headgear.test.mjs). */
export const WORN: Partial<Record<ModelId, Worn>> = {
  'driver-gilles-1914': { hat: 'motoringCap', fit: { at: [0.02, 0.131, -0.036], half: [0.092, 0.108], tiltDeg: 4 } },
  'passenger-amanda-1914': { hat: 'wideStraw', fit: { at: [-0.004, 0.112, -0.056], half: [0.088, 0.104], tiltDeg: 6 } },
  'driver-archie-1914': { inModel: 'bowler' },
  'driver-upperlip-1914': { inModel: 'flat black straw' },
  'driver-arthur-1914': { inModel: 'flat cap' },
  'passenger-lady-1914': { inModel: 'wide straw, black ribbon' },
  'passenger-schoolboy-1914': { inModel: 'flat cap' },
  'passenger-captain-1914': { inModel: 'peaked cap' },
  'passenger-sheep-1914': { none: 'a sheep, with her rosette' },
};

const AROUND = 28;
const _c = new THREE.Color();

function surface(positions: number[], colours: number[], index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The hat about the middle of its band, +Y up, +Z ahead. */
function hatGeometry(hat: HatShape, [halfX, halfZ]: Fit['half']): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const skin of hat.skins) {
    const positions: number[] = [], colours: number[] = [], index: number[] = [];
    skin.forEach(({ size, y, hex, out = 0 }, j) => {
      _c.setHex(hex);
      for (let i = 0; i < AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const soft = Math.min(1, Math.max(0, size - 1) / 0.25); // nothing at the band, all of it at the widest
        const dip = soft * (Math.cos(a) > 0 ? hat.dipFront : hat.dipBack) * Math.cos(a) ** 2;
        positions.push(Math.sin(a) * (halfX * size + out), y + dip, Math.cos(a) * (halfZ * size + out));
        const shade = uneven(i, y * 1000);
        colours.push(_c.r * shade, _c.g * shade, _c.b * shade);
        if (j === 0) continue;
        const [p, q] = [(j - 1) * AROUND, j * AROUND], n = (i + 1) % AROUND;
        if (skin[j - 1].size > 0) index.push(p + i, p + n, q + i);
        if (size > 0) index.push(p + n, q + n, q + i);
      }
    });
    parts.push(surface(positions, colours, index));
  }
  if (hat.peak) for (const under of [false, true]) parts.push(peakGeometry(hat.peak, halfX, halfZ, under));
  if (hat.bow) parts.push(bowGeometry(hat.bow, halfX, halfZ));
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function peakGeometry(peak: NonNullable<HatShape['peak']>, halfX: number, halfZ: number, under: boolean): THREE.BufferGeometry {
  const across = 12, deep = 3;
  const positions: number[] = [], colours: number[] = [], index: number[] = [];
  _c.setHex(under ? peak.underHex : peak.hex);
  for (let j = 0; j <= deep; j++)
    for (let i = 0; i <= across; i++) {
      const side = (i / across) * 2 - 1;
      const a = THREE.MathUtils.degToRad(side * peak.halfDeg);
      const out = (j / deep) * peak.reachM * Math.sqrt(1 - side * side);
      const drop = (j / deep) ** 1.4 * peak.dropM * (1 - side * side) + 0.006 * side * side;
      positions.push(Math.sin(a) * (halfX * 1.01 + out * 0.55), 0.008 - drop - (under ? 0.003 : 0), Math.cos(a) * halfZ * 1.01 + out);
      colours.push(_c.r, _c.g, _c.b);
      if (!i || !j) continue;
      const q = j * (across + 1) + i, p = q - across - 1;
      const faces = [p - 1, q - 1, p, p, q - 1, q]; // seen from above
      index.push(...(under ? faces.reverse() : faces));
    }
  return surface(positions, colours, index);
}

/** Two loops and a knot, lying against the ribbon. */
function bowGeometry(bow: NonNullable<HatShape['bow']>, halfX: number, halfZ: number): THREE.BufferGeometry {
  const a = THREE.MathUtils.degToRad(bow.atDeg);
  const loops = [-1, 1].map((s) => new THREE.SphereGeometry(1, 7, 5).scale(0.026, 0.0135, 0.006).rotateZ(s * 0.25).translate(s * 0.024, 0, 0));
  const knot = new THREE.SphereGeometry(1, 6, 4).scale(0.008, 0.01, 0.008);
  const merged = mergeGeometries([...loops, knot].map((g) => (g.deleteAttribute('uv'), g)));
  merged.rotateY(a).translate(Math.sin(a) * halfX * 1.1, 0.022, Math.cos(a) * halfZ * 1.1);
  _c.setHex(bow.hex);
  merged.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: merged.attributes.position.count }, () => _c.toArray()).flat(), 3));
  return merged;
}

/** From the frame of the head bone to that of the hat's band. */
function bandFrame({ at, tiltDeg }: Fit): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(-tiltDeg)).setPosition(...at);
}

/** Hair keeps this share of the crown's width: the rest is felt and air. */
const HAIR_IN_CROWN = 0.93;
/** Below the band the hair swells out again over this height, metres. */
const SWELLS_M = 0.022;
/** Faces wholly above this height are inside the closed crown: above its lining, so nobody sees them. */
const UNSEEN_M = 0.016;

/** How far out hair may stand at height `y` above the band, as a share of the band's own size. */
export const hairLimit = (y: number, crownM: number): number =>
  y >= 0 ? HAIR_IN_CROWN * Math.sqrt(Math.max(0, 1 - (y / crownM) ** 2)) : HAIR_IN_CROWN + (-y / SWELLS_M) * 0.3;

function tuckHair(mesh: THREE.SkinnedMesh, boneAt: number, fit: Fit, crownM: number): void {
  const geometry = mesh.geometry;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const toBand = bandFrame(fit).invert().multiply(mesh.skeleton.boneInverses[boneAt]).multiply(mesh.bindMatrix);
  const back = toBand.clone().invert();
  const moved = Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3));
  const heights = new Float32Array(position.count).fill(-Infinity);
  const p = new THREE.Vector3();
  for (let v = 0; v < position.count; v++) {
    let weight = 0;
    for (let k = 0; k < 4; k++) if (skinIndex.getComponent(v, k) === boneAt) weight += skinWeight.getComponent(v, k);
    if (weight < 0.5) continue;
    p.fromArray(moved, v * 3).applyMatrix4(toBand);
    if (p.y < -SWELLS_M) continue;
    heights[v] = p.y;
    if (p.y > crownM * HAIR_IN_CROWN) p.y = crownM * HAIR_IN_CROWN;
    const out = Math.hypot(p.x / fit.half[0], p.z / fit.half[1]);
    const most = hairLimit(p.y, crownM);
    if (out > most) (p.x *= most / out), (p.z *= most / out);
    p.applyMatrix4(back).toArray(moved, v * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(moved, 3));
  const index = geometry.index!.array;
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const face = [index[i], index[i + 1], index[i + 2]];
    if (!face.every((v) => heights[v] > UNSEEN_M)) kept.push(...face);
  }
  geometry.setIndex(kept);
}

/** One material for all hats: cloth and straw differ by their colours alone. */
const hatMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

/** Puts the hat on a model that has just been loaded, if WORN gives it one. Once: the copies of the model have it too. */
export function putOnHat(id: ModelId, model: THREE.Object3D): void {
  const worn = WORN[id];
  if (!worn || !('hat' in worn)) return;
  const bone = model.getObjectByName('head');
  if (!bone) return;
  const shape: HatShape = HATS[worn.hat];
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    const at = mesh.isSkinnedMesh ? mesh.skeleton.bones.findIndex((b) => b.name === 'head') : -1;
    if (at >= 0) tuckHair(mesh, at, worn.fit, shape.crownM);
  });
  const hat = new THREE.Mesh(hatGeometry(shape, worn.fit.half), hatMaterial);
  hat.name = 'hat';
  hat.castShadow = true;
  hat.receiveShadow = true;
  hat.applyMatrix4(bandFrame(worn.fit));
  bone.add(hat);
}

/** The hat hanging on the figure of `mesh`, if this file made it one. */
export const hatOn = (mesh: THREE.SkinnedMesh): THREE.Mesh | undefined =>
  mesh.skeleton.bones.find((b) => b.name === 'head')?.children.find((o): o is THREE.Mesh => o.name === 'hat');
