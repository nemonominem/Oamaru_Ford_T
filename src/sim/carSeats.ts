// Where people sit in the Model T, chassis frame (metres, +X left, +Y up, +Z forward), and how a skinned figure is
// put on a seat. One table for the fares (passengers.ts), friends and dogs (company.ts) and the player on Arthur's tour
// (modelTGeometry.ts). Who gets which seat is seating.ts. The driver is posed on the wheel and pedals instead (driverRig.ts).
import * as THREE from 'three';
import type { PersonFigure } from './roster';
import type { SeatRule } from './seating';
import { seatedPlacement, type FigurePlacement, type LayeredPivot } from './skinnedFigure';

/** A seat of any vehicle: a vehicle is its list of these, in the order they fill up. */
export interface VehicleSeat extends SeatRule {
  /** Origin of a seated person's rig: a little under the top of the cushion, under the hips. */
  at: THREE.Vector3;
  /** Top of the cushion where an animal sits. */
  cushion: THREE.Vector3;
  /** How a line is captioned from here. */
  place: string;
  /** Floor under the feet, from `at`. */
  floorY: number;
  /** Hip-to-ankle distance as a share of the leg: the room for the legs (skinnedFigure.ts). */
  legReach?: number;
  shinScale?: number;
}

// Both benches are low and close to what stands in front of them (dash rear face z 0.15, front seat back z -0.59), so
// the legs fold and the lower legs, down in the footwell, are drawn a fifth smaller; at full size the skirt and boots
// came out through the dash. Both numbers are the best of a sweep over the posed figure (25 Dec 2026).
const LEG_ROOM = { legReach: 0.35, shinScale: 0.8 };

export const MODEL_T_SEATS: readonly VehicleSeat[] = [
  // Beside the driver (right-hand drive: the driver sits at x -0.23). Floor y 0.50, as the seat audit has it.
  {
    id: 'front', accepts: ['person', 'sheep', 'dog'], place: 'Beside you',
    at: new THREE.Vector3(0.235, 0.65, -0.25), cushion: new THREE.Vector3(0.235, 0.7, -0.25), floorY: -0.15, ...LEG_ROOM,
  },
  // The rear bench, behind the front passenger.
  {
    id: 'rear', accepts: ['person', 'dog'], place: 'On the back seat',
    at: new THREE.Vector3(0.22, 0.66, -1.02), cushion: new THREE.Vector3(0.24, 0.71, -0.96), floorY: -0.16, ...LEG_ROOM,
  },
  // The rear bench behind the driver.
  {
    id: 'rearRight', accepts: ['dog'], place: 'On the back seat',
    at: new THREE.Vector3(-0.22, 0.66, -1.02), cushion: new THREE.Vector3(-0.2, 0.71, -0.96), floorY: -0.16, ...LEG_ROOM,
  },
];

export function modelTSeat(id: string): VehicleSeat {
  const seat = MODEL_T_SEATS.find((s) => s.id === id);
  if (!seat) throw new Error(`the Model T has no seat "${id}"`);
  return seat;
}

/** Hip joint above the bench cushion for a seated skinned figure (thigh thickness under the joint). */
const HIP_ABOVE_CUSHION = 0.1;

/** Hip height of a generated figure standing at rest: 0.97 m at the 1.72 m reference figure (figure.py joints). */
const standingHipY = (heightM: number) => (0.97 * heightM) / 1.72;

/** Placement on `seat` for a generated figure of the spec's `organic.height`. */
export function seatFigure(heightM: number, seat: VehicleSeat, layer: LayeredPivot[] = ['head']): FigurePlacement {
  const { floorY, legReach, shinScale } = seat;
  return { ...seatedPlacement(standingHipY(heightM), HIP_ABOVE_CUSHION, { floorY, layer }), legReach, shinScale };
}

/** Puts a person of the roster on a seat: writes the rig group's place to `at` and returns the figure's placement in it. */
export function seatPerson(person: PersonFigure, seatId: string, at: THREE.Vector3): FigurePlacement {
  const seat = modelTSeat(seatId);
  const { dx, dz, legReach } = person.onSeat ?? { dx: 0, dz: 0, legReach: seat.legReach };
  at.copy(seat.at).add(new THREE.Vector3(dx, 0, dz));
  return { ...seatFigure(person.heightM, seat), legReach };
}
