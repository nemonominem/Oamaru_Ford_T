// The bulb horns of the bus and the Ford (C-223): whatever is turned on a line, and the rubber bulb with its collar.
// The bulb's outline is the bus's, read off its photograph (H-159); `R` is its largest radius. No picture shows the Ford's bulb: guess.
import * as THREE from 'three';
import { V } from './skins';

export type Outline = readonly (readonly [radius: number, along: number])[];

/** An outline turned about the line from `from` towards `to`; the second number of each point runs along it, in metres from `from`. */
export function turnedOn(from: THREE.Vector3, to: THREE.Vector3, outline: Outline, sides: number): THREE.BufferGeometry {
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize());
  return new THREE.LatheGeometry(outline.map(([r, d]) => new THREE.Vector2(r, d)), sides).applyQuaternion(turn).translate(from.x, from.y, from.z);
}

/** Share of R out from the line, and of R along it from the middle of the bulb: a pear with a neck. */
const PEAR: Outline = [[0.31, -2.06], [0.35, -1.78], [0.52, -1.33], [0.76, -0.87], [0.95, -0.36], [1, 0.04], [0.93, 0.4], [0.7, 0.75], [0.36, 0.95], [0, 1.01]];
/** The brass collar over the neck's end; the first point meets the tube. */
const COLLAR = [[null, -2.79], [0.28, -2.67], [0.345, -2.55], [0.345, -2.14], [0.365, -2.08], [0.31, -1.98]] as const;

/** How far before the bulb's middle its collar starts. */
export const collarStart = (R: number): number => -COLLAR[0][1] * R;

/** Bulb and collar on the end of a tube of radius `tube` that comes along the line from `from` to the bulb's middle. */
export function rubberBulb(from: THREE.Vector3, middle: THREE.Vector3, R: number, tube: number) {
  const mid = from.distanceTo(middle);
  const pear = new THREE.CatmullRomCurve3(PEAR.map(([r, d]) => V(r * R, mid + d * R, 0)), false, 'centripetal').getPoints(16);
  return {
    rubber: turnedOn(from, middle, pear.map((p) => [Math.max(0, p.x), p.y] as const), 20),
    collar: turnedOn(from, middle, COLLAR.map(([r, d]) => [r === null ? tube : r * R, mid + d * R] as const), 14),
  };
}
