// Where people sit in the Model T, chassis frame (metres, +X left, +Y up, +Z forward), and how a skinned figure is
// put on a seat. One table for the passengers (passengers.ts), the companion (companion.ts) and the player on
// Arthur's tour (modelTGeometry.ts). The driver is posed on the wheel and pedals instead (driverRig.ts).
import * as THREE from 'three';
import { seatedPlacement, type FigurePlacement, type LayeredPivot } from './skinnedFigure';

export type CarSeat = 'front' | 'rear';

interface Seat {
  /** Origin of the seated rig: the cushion under the hips. */
  at: THREE.Vector3;
  /** Car floor under the feet, from that origin. */
  floorY: number;
  /** Hip-to-ankle distance as a share of the leg: the room for the legs (skinnedFigure.ts). */
  legReach?: number;
  shinScale?: number;
}

export const CAR_SEATS: Readonly<Record<CarSeat, Seat>> = {
  // Both benches are low and close to what stands in front of them (dash rear face z 0.15, front seat back z -0.59), so
  // the legs fold and the lower legs, down in the footwell, are drawn a fifth smaller; at full size the skirt and boots
  // came out through the dash. Both numbers are the best of a sweep over the posed figure (25 Dec 2026).
  // Front bench beside the driver (right-hand drive: he sits at x -0.23). Floor y 0.50, as the seat audit has it.
  front: { at: new THREE.Vector3(0.235, 0.65, -0.25), floorY: -0.15, legReach: 0.35, shinScale: 0.8 },
  // The rear bench, behind the front passenger.
  rear: { at: new THREE.Vector3(0.22, 0.66, -1.02), floorY: -0.16, legReach: 0.35, shinScale: 0.8 },
};

/** The player on the front bench while Arthur drives. His coat is wider than the hand-built figure's, so he sits clear of the body
 *  side, and his thighs are long: back against the seat, or his knees go into the dash. */
export const PLAYER_BESIDE_ARTHUR = { x: 0.2, z: -0.31, legReach: 0.5 } as const;

/** Hip joint above the bench cushion for a seated skinned figure (thigh thickness under the joint). */
const HIP_ABOVE_CUSHION = 0.1;

/** Hip height of a generated figure standing at rest: 0.97 m at the 1.72 m reference figure (figure.py joints). */
const standingHipY = (heightM: number) => (0.97 * heightM) / 1.72;

/** Placement on `seat` for a generated figure of the spec's `organic.height`. */
export function seatFigure(heightM: number, seat: CarSeat, layer: LayeredPivot[] = ['head']): FigurePlacement {
  const { floorY, legReach, shinScale } = CAR_SEATS[seat];
  return { ...seatedPlacement(standingHipY(heightM), HIP_ABOVE_CUSHION, { floorY, layer }), legReach, shinScale };
}
