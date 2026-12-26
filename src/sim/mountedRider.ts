/**
 * The one place that joins a rider and his vehicle (C-167), as cartDriver.ts does for the carts: he is built and dressed as his row in
 * people/riding.ts says and put on the vehicle's seat; the vehicle's controls lead his hands and feet.
 */
import type * as THREE from 'three';
import type { ControlsNow, RiderControls, RiderId } from './people/riding';
import type { StreetPeople, StreetPerson } from './people/streetPerson';

export interface MountedRider {
  person: StreetPerson;
  /** One step: ground covered, speed over it, what the controls do, and where something worth a look is (people/motion.ts). */
  ride: (now: { dt: number; elapsed: number; movedM: number; speedMps: number; alarmed?: boolean; lookYaw?: number } & Partial<ControlsNow>, watcherM: number) => void;
  /** How far he lets the vehicle lean over on his foot, radians to the left. */
  tilt: () => number;
  /** The vehicle has been put somewhere else (a new race, a restored scene). */
  reset: (speedMps: number) => void;
}

export function putRiderOn(vehicle: THREE.Group, id: RiderId, controls: RiderControls, people: StreetPeople): MountedRider {
  const { person, rider } = people.rider(id, controls);
  person.group.position.set(...rider.seat);
  vehicle.add(person.group);
  // First among the vehicle's parts, so that an ordinary part casts the next shadow after his. three.js picks the shadow program for the
  // first unskinned thing after a skinned one: if that happens to be two-sided (a flag, a lamp), it compiles one more program.
  vehicle.children.unshift(vehicle.children.pop()!);
  return {
    person,
    ride: ({ wheel = 0, crank = 0, rock = 0, parked = false, ...now }, watcherM) => {
      rider.now.wheel = wheel;
      rider.now.crank = crank;
      rider.now.rock = rock;
      rider.now.parked = parked;
      person.act({ action: 'drive', ...now }, watcherM);
    },
    tilt: () => rider.tilt,
    reset: (speedMps) => rider.reset(speedMps),
  };
}
