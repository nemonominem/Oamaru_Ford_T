// Friends and dogs in the world: whoever of the roster (roster.ts) is not at the wheel stands in the street, can be picked up
// there, rides along and is set down again. No fares: they have nowhere to go (passengers.ts has those).
//
//   roster.ts   who there is, where they stand, what they say
//   seating.ts  who gets which seat, from the car's seat list and the riders in order of claim
//   company.ts  the figures: one in the street and one in the car for a person, never both in sight; dogs are the traffic's
//
// In the Race only Baa-bara rides, so the company watches from the street and nobody is offered a lift.
import * as THREE from 'three';
import { loadModel } from './assetModels';
import { keepFigureOutsideCar } from './carFootprint';
import { VEHICLE_SEATS, seatIn, seatPerson, type VehicleSeat } from './carSeats';
import { variedLine } from './linePools';
import { createPlacard } from './pickupMarker';
import { spotIsFree } from './propColliders';
import type { RiderTiers } from './render/riderTiers';
import {
  COMPANY,
  companyRiders,
  companyRow,
  driverRow,
  say,
  whereabouts,
  whoSpeaks,
  type CompanyId,
  type CompanyRow,
  type DriverId,
  type PersonFigure,
  type RideEvent,
  type Whereabouts,
} from './roster';
import { assignSeats, type Rider } from './seating';
import { settleShape } from './seatedShape';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';
import { getRenderedGroundHeight } from './terrain';
import type { TrialMode, VehicleState } from './types';
import type { VehicleId } from './vehicles/vehicleSpecs';

/** Seconds between two remarks: on something that has just happened, and on nothing in particular. */
export const COMPANY_PAUSE_SEC = { event: 9, idle: 42 } as const;

const PERSON_RADIUS = 0.34;
/** From how far somebody can be called over to the car, m. */
const CALL_WITHIN_M = 8;
/** The name plate over the nearest of them. */
const NAMED_WITHIN_M = 45;
/** Further from the camera than this a person in the street is not drawn. */
const DRAWN_WITHIN_M = 120;
/** Set down somewhere, a person stays until the car is this far off, then is back at their own place. */
const GONE_HOME_M = 80;
/** Just set down, nobody is offered the seat again for this long, or the key would only take them back in. */
const STRETCH_LEGS_SEC = 6;
const HEAD_TURN = 0.8;

/** The traffic's side of a riding dog (oamaruTraffic.ts). */
export interface DogRides {
  rideDog: (id: string, seat: THREE.Object3D | null) => boolean;
  dogPlace: (id: string) => { x: number; z: number } | null;
}

export interface Waiting {
  row: CompanyRow;
  x: number;
  z: number;
  distM: number;
}

export interface Company {
  /** What stands in the street; the caller adds it to the scene. */
  group: THREE.Group;
  setDriver: (id: DriverId) => void;
  /** Once a frame. `first`: whoever has a better claim to a seat, a fare or the player on Arthur's tour. `pickUp`: whether the driver may stop for company. */
  update: (now: { dt: number; elapsed: number; car: VehicleState; camera: THREE.Vector3; trialMode: TrialMode; first: readonly Rider[]; pickUp: boolean }) => void;
  /** The nearest friend or dog the driver can call over, with a seat free for them. */
  waiting: () => Waiting | null;
  /** Everybody who waits in the street, for the map. */
  inStreet: () => Waiting[];
  aboard: () => readonly CompanyId[];
  /** Seat of everybody aboard, by id. */
  seats: () => Readonly<Record<string, string>>;
  /** How a line of somebody aboard is captioned. */
  placeOf: (id: CompanyId) => string;
  where: (id: CompanyId) => Whereabouts;
  /** Whether somebody else still fits in, such as a fare. */
  roomFor: (rider: Rider) => boolean;
  board: (id: CompanyId) => boolean;
  setDown: (id: CompanyId) => void;
  /** Everybody out and back to their places. */
  resetAll: () => void;
  /** A saved scene: `ids` ride, except whoever drives now. */
  restore: (ids: readonly CompanyId[]) => void;
  remark: (event: RideEvent, n: number) => { row: CompanyRow; text: string; place: string } | null;
  /** For the seat audit: a person's figure on a seat, posed; `putBack` ends it. */
  auditRig: (id: CompanyId, seatId: string) => THREE.Group;
  putBack: () => void;
  dispose: () => void;
}

interface Person {
  row: CompanyRow;
  figure: PersonFigure;
  asked: boolean;
  street: { group: THREE.Group; headPivot: THREE.Object3D; figure: SkinnedFigure | null };
  car: { group: THREE.Group; headPivot: THREE.Object3D; figure: SkinnedFigure | null; seat: VehicleSeat | null };
  /** Where they were set down, until they are home again. */
  setDownAt: { x: number; z: number; yaw: number } | null;
}

const pivotRig = (name: string, kind: string) => {
  const group = new THREE.Group();
  group.name = name;
  group.userData.kind = kind;
  group.visible = false;
  const headPivot = new THREE.Object3D();
  group.add(headPivot);
  return { group, headPivot, figure: null as SkinnedFigure | null };
};

export function buildCompany(options: { chassis: THREE.Group; riders: RiderTiers; dogs: DogRides; driver: DriverId }): Company {
  const { chassis, riders, dogs } = options;
  let driver = options.driver;
  /** The vehicle in play, from the last update: its seat list says how many ride and where. */
  let vehicle: VehicleId = 'model-t';
  let mode: TrialMode = 'pre-race';
  let first: readonly Rider[] = [];
  let now = 0;
  let aboard: CompanyId[] = [];
  let seats: Record<string, string> = {};
  let near: Waiting | null = null;
  const restedAt = new Map<CompanyId, number>();
  const carAt = { x: 0, z: 0, yaw: 0 };

  const group = new THREE.Group();
  group.name = 'company';
  const people = COMPANY.filter((row) => row.figure).map((row): Person => {
    const street = pivotRig(`street-${row.id}`, 'waiting passengers');
    const car = { ...pivotRig(`aboard-${row.id}`, "player's car"), seat: null };
    group.add(street.group);
    chassis.add(car.group);
    return { row, figure: row.figure!, asked: false, street, car, setDownAt: null };
  });

  // Where dogs sit: they ride with the chassis.
  const cushions = new Map<string, THREE.Object3D>();
  const cushionOf = (seatId: string) => {
    const name = `cushion-${vehicle}-${seatId}`;
    let cushion = cushions.get(name);
    if (!cushion) {
      const seat = seatIn(vehicle, seatId);
      cushion = new THREE.Object3D();
      cushion.name = name;
      cushion.position.copy(seat.cushion);
      cushion.rotation.y = seat.yaw ?? 0;
      chassis.add(cushion);
      cushions.set(name, cushion);
    }
    return cushion;
  };
  const dogOn = new Map<CompanyId, THREE.Object3D>();

  // One plate for all, over the nearest: each plate of its own would be another texture.
  const placard = createPlacard('#73e09f');
  let named: CompanyId | null = null;
  placard.sprite.visible = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.96, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5ecb8b, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
  );
  const marker = new THREE.Group();
  marker.add(ring, placard.sprite);
  marker.visible = false;
  group.add(marker);

  const where = (id: CompanyId) => whereabouts(id, driver, aboard, mode);

  /** Loads a person's two figures the first time they are not at the wheel. No model, no person: nobody stands in for them. */
  const bring = (p: Person) => {
    if (p.asked) return;
    p.asked = true;
    loadModel(p.figure.model).then(
      (gltf) => {
        const standing = { offset: new THREE.Vector3(), scale: 1, layer: ['head' as const] };
        p.street.figure = attachSkinnedFigure(p.street, gltf, 'idle', standing);
        settleShape(p.street.figure.root, false);
        p.car.figure = attachSkinnedFigure(p.car, gltf, 'sitLap', seatPerson(p.figure, p.car.seat ?? seatIn(vehicle, 'front'), p.car.group.position));
        settleShape(p.car.figure.root, true);
        riders.add(p.street.figure.root);
        riders.add(p.car.figure.root);
      },
      () => undefined
    );
  };

  const reseat = () => {
    let got = assignSeats(VEHICLE_SEATS[vehicle], [...first, ...companyRiders(aboard)]);
    while (!got && aboard.length) {
      setDown(aboard[aboard.length - 1]);
      got = assignSeats(VEHICLE_SEATS[vehicle], [...first, ...companyRiders(aboard)]);
    }
    seats = got ?? {};
    for (const { id, kind } of COMPANY) {
      if (kind !== 'dog') continue;
      const seat = where(id) === 'aboard' && seats[id] ? cushionOf(seats[id]) : undefined;
      if (seat === dogOn.get(id)) continue;
      if (!dogs.rideDog(id, seat ?? null)) continue;
      if (seat) dogOn.set(id, seat);
      else dogOn.delete(id);
    }
  };

  const roomFor = (rider: Rider) => assignSeats(VEHICLE_SEATS[vehicle], [...first, rider, ...companyRiders(aboard)]) !== null;

  const placeOf = (row: CompanyRow): { x: number; z: number } | null => {
    if (row.kind === 'dog') return dogs.dogPlace(row.id);
    const p = people.find((q) => q.row === row)!;
    return p.setDownAt ?? (p.street.figure ? row.street : null);
  };

  const inStreet = () =>
    COMPANY.flatMap((row): Waiting[] => {
      const at = where(row.id) === 'street' ? placeOf(row) : null;
      return at ? [{ row, x: at.x, z: at.z, distM: Math.hypot(at.x - carAt.x, at.z - carAt.z) }] : [];
    });

  function setDown(id: CompanyId) {
    if (!aboard.includes(id)) return;
    aboard = aboard.filter((a) => a !== id);
    restedAt.set(id, now + STRETCH_LEGS_SEC);
    const p = people.find((q) => q.row.id === id);
    if (!p) return;
    // On the kerb side, which is the left; else on the other side.
    const beside = (side: number) => ({ x: carAt.x + Math.cos(carAt.yaw) * side, z: carAt.z - Math.sin(carAt.yaw) * side, yaw: carAt.yaw });
    const spots = [beside(1.5), beside(-1.5)];
    p.setDownAt = spots.find((s) => spotIsFree(s.x, s.z, PERSON_RADIUS)) ?? spots[0];
  }

  const sitDown = (p: Person, seatId: string) => {
    const seat = seatIn(vehicle, seatId);
    if (p.car.seat !== seat) {
      p.car.seat = seat;
      p.car.figure?.place(seatPerson(p.figure, seat, p.car.group.position));
    }
    p.car.group.rotation.y = seat.yaw ?? 0;
    p.car.group.visible = true;
  };

  const ride = (p: Person, dt: number, car: VehicleState) => {
    sitDown(p, seats[p.row.id]);
    const { group: rig, headPivot } = p.car;
    const shake = Math.max(0, Math.sin(now * 14)) * Math.min(0.05, car.speedMps * 0.004) * 0.3;
    const seat = seatIn(vehicle, seats[p.row.id]);
    rig.position.y = seat.at.y + shake;
    // The lean is across the vehicle: sideways for who faces ahead, to and fro on a side bench.
    const lean = THREE.MathUtils.clamp(-car.roll * 0.22 - car.yawRate * 0.03, -0.04, 0.04);
    rig.rotation.z = lean * Math.cos(seat.yaw ?? 0);
    // They look at the street, more to their own side (+X), and now and then at the driver; into a bend with the car.
    const glance = THREE.MathUtils.smoothstep(Math.sin(now * 0.37), 0.72, 0.9);
    const street = 0.16 + 0.2 * Math.sin(now * 0.53) + 0.08 * Math.sin(now * 1.31);
    const toDriver = seat.id === 'front' ? -0.62 : -0.3;
    headPivot.rotation.y = THREE.MathUtils.lerp(street, toDriver, glance) + THREE.MathUtils.clamp(car.yawRate * 0.25, -0.2, 0.2);
    headPivot.rotation.x = 0.03 * Math.sin(now * 0.9);
    p.car.figure?.update(dt);
  };

  const stand = (p: Person, dt: number, car: VehicleState, camera: THREE.Vector3) => {
    if (p.setDownAt && Math.hypot(p.setDownAt.x - car.x, p.setDownAt.z - car.z) > GONE_HOME_M) p.setDownAt = null;
    const spot = p.setDownAt ?? p.row.street;
    const rig = p.street.group;
    rig.visible = Math.hypot(spot.x - camera.x, spot.z - camera.z) < DRAWN_WITHIN_M;
    if (!rig.visible) return;
    const at = keepFigureOutsideCar(spot.x, spot.z, PERSON_RADIUS, car, undefined, undefined, spotIsFree);
    rig.position.set(at.x, getRenderedGroundHeight(at.x, at.z), at.z);
    rig.rotation.y = spot.yaw;
    // The head follows the car while it is in front of them.
    const toCar = Math.atan2(car.x - at.x, car.z - at.z) - spot.yaw;
    const turn = Math.atan2(Math.sin(toCar), Math.cos(toCar));
    const want = Math.abs(turn) < 2 ? THREE.MathUtils.clamp(turn, -HEAD_TURN, HEAD_TURN) : 0;
    p.street.headPivot.rotation.y = THREE.MathUtils.damp(p.street.headPivot.rotation.y, want, 3, dt);
    p.street.figure?.update(dt);
  };

  const mark = (pickUp: boolean) => {
    const shown = !pickUp ? null : inStreet().reduce<Waiting | null>((best, w) => (w.distM < (best?.distM ?? NAMED_WITHIN_M) ? w : best), null);
    marker.visible = shown !== null;
    if (!shown) return;
    if (named !== shown.row.id) {
      named = shown.row.id;
      placard.write(shown.row.name, shown.row.kind === 'dog' ? 'Would like a ride' : 'Pick up for a ride');
    }
    marker.position.set(shown.x, getRenderedGroundHeight(shown.x, shown.z) + 0.05, shown.z);
    placard.float(shown.distM, shown.row.kind === 'dog' ? 1.5 : 2.6, Math.sin(now * 2.4));
  };

  const update: Company['update'] = (f) => {
    now = f.elapsed;
    mode = f.trialMode;
    vehicle = f.car.vehicle;
    first = f.first;
    carAt.x = f.car.x;
    carAt.z = f.car.z;
    carAt.yaw = f.car.yaw;
    if (mode === 'race') aboard = [];
    reseat();
    for (const p of people) {
      const at = where(p.row.id);
      if (at !== 'wheel') bring(p);
      p.street.group.visible = false;
      p.car.group.visible = false;
      if (at === 'aboard') ride(p, f.dt, f.car);
      else if (at === 'street') stand(p, f.dt, f.car, f.camera);
    }
    const pickUp = f.pickUp && mode !== 'race';
    near =
      !pickUp
        ? null
        : inStreet().reduce<Waiting | null>(
            (best, w) =>
              w.distM < (best?.distM ?? CALL_WITHIN_M) && now >= (restedAt.get(w.row.id) ?? 0) && roomFor({ id: w.row.id, kind: w.row.kind }) ? w : best,
            null
          );
    mark(pickUp);
  };

  const board = (id: CompanyId) => {
    const row = companyRow(id);
    if (mode === 'race' || where(id) !== 'street' || !roomFor({ id, kind: row.kind })) return false;
    aboard = [...aboard, id];
    const p = people.find((q) => q.row.id === id);
    if (p) p.setDownAt = null;
    reseat();
    return true;
  };

  const resetAll = () => {
    aboard = [];
    restedAt.clear();
    for (const p of people) p.setDownAt = null;
    reseat();
  };

  return {
    group,
    setDriver: (id) => {
      driver = id;
      aboard = aboard.filter((a) => a !== driverRow(id).id);
      reseat();
    },
    update,
    waiting: () => near,
    inStreet,
    aboard: () => aboard,
    seats: () => seats,
    placeOf: (id) => seatIn(vehicle, seats[id]).place,
    where,
    roomFor,
    board,
    setDown: (id) => {
      setDown(id);
      reseat();
    },
    resetAll,
    restore: (ids) => {
      resetAll();
      aboard = ids.filter((id) => id !== driverRow(driver).id); // the next update seats them, or not in the Race
    },
    remark: (event, n) => {
      const row = whoSpeaks(aboard, n);
      if (!row) return null;
      const pool = row.remarks[event];
      return {
        row,
        text: say(variedLine(`company:${row.id}`, (c) => pool[c % pool.length], n), driver),
        place: seatIn(vehicle, seats[row.id]).place,
      };
    },
    auditRig: (id, seatId) => {
      const p = people.find((q) => q.row.id === id)!;
      sitDown(p, seatId);
      p.car.figure?.update(0);
      return p.car.group;
    },
    putBack: () => {
      for (const p of people) {
        const seat = where(p.row.id) === 'aboard' ? seats[p.row.id] : null;
        if (seat) sitDown(p, seat);
        else p.car.group.visible = false;
      }
    },
    dispose: () => {
      placard.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    },
  };
}
