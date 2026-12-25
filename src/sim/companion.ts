// Amanda, who rides with the driver (asked for by Gilles, 24 Dec 2026). She is not one of the fares of passengers.ts:
// nobody picks her up or sets her down. She sits beside him, moves to the rear bench when somebody takes the front
// seat, and stays out of the Race, where only Baa-bara rides.
import * as THREE from 'three';
import { CAR_SEATS, seatFigure, type CarSeat } from './carSeats';
import { variedLine } from './linePools';
import type { PassengerRideEvent } from './passengers';
import type { RiderTiers } from './render/riderTiers';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';
import { loadModel } from './assetModels';
import type { TrialMode, VehicleState } from './types';

export const COMPANION = { name: 'Amanda', voiceRole: 'Amanda', place: 'Beside you' } as const;
const HEIGHT_M = 1.62; // organic.height of tools/assets/specs/passenger-amanda-1914.json

/** Seconds between two remarks: on something that has just happened, and on nothing in particular. */
export const COMPANION_PAUSE_SEC = { event: 9, idle: 42 } as const;

/** Where she sits, or null when she is not in the car. */
export function companionSeat(trialMode: TrialMode, frontSeatTaken: boolean): CarSeat | null {
  if (trialMode === 'race') return null;
  return frontSeatTaken ? 'rear' : 'front';
}

/** What she says (PERSONALITIES.md): dry, good-humoured, on his side. She never names a thing that may not be near. */
export const COMPANION_LINES: Readonly<Record<Exclude<PassengerRideEvent, 'race_pressure'>, readonly string[]>> = {
  bump: [
    'I believe the road is the flat part, Gilles.',
    'Was that one for the collection?',
    'Still here. Slightly further to the left, but still here.',
    'The springs would like a word with you.',
    'You found it. I knew you would.',
  ],
  speeding: [
    'Lovely. I shall do my hair again when we stop.',
    'Are we late, or is this simply how you drive?',
    'I am not frightened. I am only holding on out of interest.',
    'If you mean to fly, do warn me first.',
    'At this rate we shall arrive before we set out.',
  ],
  horn: [
    'Do it again, there is somebody who did not turn round.',
    'It sounds like a goose with opinions.',
    'Very musical. Is there a second note?',
    'They heard you. I think everybody heard you.',
  ],
  skid: [
    'Were we meant to be facing this way?',
    'That was nearly a waltz.',
    'I had a very good view of where we have been.',
    'Do let the front of the motor go first.',
  ],
  near_piper: [
    'Give him room. He needs all his breath.',
    'I like the tune. I should like it better from further off.',
    'Slowly past the piper, please. He startles.',
    'He has not seen us. Or he has, and is playing louder.',
  ],
  slow_cruise: [
    'This is the right speed for looking at things.',
    'No hurry at all. I packed for the whole afternoon.',
    'Isn’t it pleasant when all the wheels point the same way?',
    'You drive quite nicely when you think nobody is watching.',
    'I could get used to this. The seat, less so.',
    'Somebody waved. I waved back for both of us.',
  ],
};

export function pickCompanionLine(event: PassengerRideEvent, cursor: number): string {
  const pool = COMPANION_LINES[event === 'race_pressure' ? 'speeding' : event];
  return variedLine('companion', (c) => pool[c % pool.length], cursor);
}

export interface Companion {
  /** Once a frame. `seat` from companionSeat(). */
  update: (dt: number, elapsed: number, state: VehicleState, seat: CarSeat | null) => void;
  /** Where she sits now, or null. */
  seat: () => CarSeat | null;
  /** For the seat audit: her figure on each seat, posed. */
  auditRig: (seat: CarSeat) => THREE.Group;
}

export function buildCompanion(chassis: THREE.Group, riders: RiderTiers): Companion {
  // One figure for each seat would cost a second skeleton, so one figure changes places.
  const group = new THREE.Group();
  group.name = 'companion';
  group.visible = false;
  group.userData.kind = "player's car";
  chassis.add(group);
  const headPivot = new THREE.Object3D();
  group.add(headPivot);
  let figure: SkinnedFigure | null = null;
  let seated: CarSeat | null = null;

  loadModel('passenger-amanda-1914').then(
    (gltf) => {
      figure = attachSkinnedFigure({ group, headPivot }, gltf, 'sitLap', seatFigure(HEIGHT_M, seated ?? 'front'));
      riders.add(figure.root);
    },
    () => undefined // no model, no Amanda: there is no hand-built figure of her
  );

  const sit = (seat: CarSeat | null) => {
    group.visible = seat !== null;
    if (seat === seated || seat === null) {
      seated = seat;
      return;
    }
    seated = seat;
    group.position.copy(CAR_SEATS[seat].at);
    figure?.place(seatFigure(HEIGHT_M, seat));
  };

  const update: Companion['update'] = (dt, elapsed, state, seat) => {
    sit(seat);
    if (seat === null) return;
    const shake = Math.max(0, Math.sin(elapsed * 14)) * Math.min(0.05, state.speedMps * 0.004) * 0.3;
    group.position.y = CAR_SEATS[seat].at.y + shake;
    group.rotation.z = THREE.MathUtils.clamp(-state.roll * 0.22 - state.yawRate * 0.03, -0.04, 0.04);
    // She looks at the street, more to her own side (+X), and now and then at the driver; into a bend with the car.
    const glance = THREE.MathUtils.smoothstep(Math.sin(elapsed * 0.37), 0.72, 0.9);
    const street = 0.16 + 0.2 * Math.sin(elapsed * 0.53) + 0.08 * Math.sin(elapsed * 1.31);
    const toDriver = seat === 'front' ? -0.62 : -0.3;
    headPivot.rotation.y = THREE.MathUtils.lerp(street, toDriver, glance) + THREE.MathUtils.clamp(state.yawRate * 0.25, -0.2, 0.2);
    headPivot.rotation.x = 0.03 * Math.sin(elapsed * 0.9);
    figure?.update(dt);
  };

  return {
    update,
    seat: () => seated,
    auditRig: (seat) => {
      sit(seat);
      figure?.update(0);
      return group;
    },
  };
}
