// Where people sit in the Model T, chassis frame (metres, +X left, +Y up, +Z forward), and how a skinned figure is
// put on a seat. One table for the fares (passengers.ts), friends and dogs (company.ts) and the player on Arthur's tour
// (modelTGeometry.ts). Who gets which seat is seating.ts. The driver is posed on the wheel and pedals instead (driverRig.ts).
import * as THREE from 'three';
import type { PersonFigure } from './roster';
import type { SeatRule } from './seating';
import { VEHICLE_SPECS, type VehicleId } from './vehicles/vehicleSpecs';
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
  /** Which way they face, from ahead towards the left; a seat along the side of a bus looks across it. */
  yaw?: number;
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

/**
 * Searle's bus: the seat beside the driver as in the Ford, three places on each side bench, facing in, and the floor of
 * the gangway for dogs. The two benches are set off by a quarter of a place, so knees do not meet. Benches: BUS in vehicles/searleBus.ts.
 */
const besideBusDriver = (): VehicleSeat => {
  const [front] = MODEL_T_SEATS;
  const cab = new THREE.Vector3(...VEHICLE_SPECS['searle-bus'].cab);
  return { ...front, at: front.at.clone().add(cab), cushion: front.cushion.clone().add(cab) };
};
const onSideBench = (id: string, side: 1 | -1, z: number): VehicleSeat => ({
  id, accepts: ['person', 'dog'], place: 'On the side bench',
  at: new THREE.Vector3(side * 0.37, 0.95, z), cushion: new THREE.Vector3(side * 0.36, 1.0, z),
  floorY: -0.42, yaw: (-side * Math.PI) / 2, legReach: 0.8,
});
const onBusFloor = (id: string, z: number): VehicleSeat => ({
  id, accepts: ['dog'], place: 'On the floor', at: new THREE.Vector3(0, 0.53, z), cushion: new THREE.Vector3(0, 0.53, z), floorY: 0, yaw: Math.PI,
});
export const SEARLE_BUS_SEATS: readonly VehicleSeat[] = [
  besideBusDriver(),
  onSideBench('left1', 1, -1.22), onSideBench('right1', -1, -1.34), onSideBench('left2', 1, -1.74),
  onSideBench('right2', -1, -1.86), onSideBench('left3', 1, -2.26), onSideBench('right3', -1, -2.36),
  onBusFloor('floor1', -1.5), onBusFloor('floor2', -2.2),
];

export const VEHICLE_SEATS: Readonly<Record<VehicleId, readonly VehicleSeat[]>> = {
  'model-t': MODEL_T_SEATS,
  'searle-bus': SEARLE_BUS_SEATS,
};

export function seatIn(vehicle: VehicleId, id: string): VehicleSeat {
  const seat = VEHICLE_SEATS[vehicle].find((s) => s.id === id);
  if (!seat) throw new Error(`no seat "${id}" in ${VEHICLE_SPECS[vehicle].name}`);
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
export function seatPerson(person: PersonFigure, seat: VehicleSeat, at: THREE.Vector3): FigurePlacement {
  // A figure's own corrections are for the low benches with little room for the legs, not for a side bench.
  const { dx, dz, legReach } = (seat.yaw === undefined && person.onSeat) || { dx: 0, dz: 0, legReach: seat.legReach };
  at.copy(seat.at).add(new THREE.Vector3(dx, 0, dz));
  return { ...seatFigure(person.heightM, seat), legReach };
}
