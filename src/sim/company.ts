// Friends and dogs in the world: whoever of the roster (roster.ts) is not at the wheel rides along or is in the street, where
// they can be picked up and set down again. No fares: they have nowhere to go (passengers.ts has those).
//
//   roster.ts   who there is, who belongs together, who claims which row (claims()), what they say
//   seating.ts  who gets which seat, from the vehicle's seat list and the claims
//   pairWalk.ts where a pair on foot is
//   company.ts  the figures: one in the street and one in the car for a person, never both in sight; dogs are the traffic's
//
// In the Race nobody is picked up but Baa-bara: the driver's partner is aboard as always, the rest stay in the street.
import * as THREE from 'three';
import { loadModel } from './assetModels';
import { keepFigureOutsideCar } from './carFootprint';
import { VEHICLE_SEATS, seatIn, seatPerson, type VehicleSeat } from './carSeats';
import { variedLine } from './linePools';
import type { TwoOnFoot } from './dogPlay';
import { walkAt } from './pairWalk';
import { createPlacard } from './pickupMarker';
import { spotIsFree } from './propColliders';
import type { RiderTiers } from './render/riderTiers';
import {
  COMPANY,
  PAIRS,
  claims,
  companyRow,
  driverRow,
  partnerOf,
  sayableTo,
  partyOf,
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
import { partnerInSwap, type OnFoot } from './seatSwap';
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
/** Somebody out walking stops and looks when the car is this near, m. */
const STOP_FOR_CAR_M = 14;
/** The name plate over the nearest of them. */
const NAMED_WITHIN_M = 45;
/** Further from the camera than this a person in the street is not drawn. */
const DRAWN_WITHIN_M = 120;
/** Set down somewhere, a person stays until the car is this far off, then is back at their own place. */
const GONE_HOME_M = 80;
/** Just set down, nobody is offered the seat again for this long, or the key would only take them back in. */
const STRETCH_LEGS_SEC = 6;
const HEAD_TURN = 0.8;

/** The plate stays with whoever has it until somebody else is nearer by this much, or it would jump between two dogs side by side. */
const PLATE_STAYS_M = 3;

/** The nearest who is free to come, but the one it was before as long as they are nearly as near. */
export function steadyNearest<T extends { row: { id: CompanyId }; distM: number; busy?: boolean }>(waiting: readonly T[], before: CompanyId | null, withinM: number): T | null {
  const off = (w: T) => w.distM - (w.row.id === before ? PLATE_STAYS_M : 0);
  return waiting.reduce<T | null>((best, w) => (!w.busy && w.distM < withinM && (!best || off(w) < off(best)) ? w : best), null);
}

/** The traffic's side of a riding dog (oamaruTraffic.ts). */
export interface DogRides {
  rideDog: (id: string, seat: THREE.Object3D | null) => boolean;
  /** `busy`: in a round of the ball game, or running; not offered a ride. */
  dogPlace: (id: string) => { x: number; z: number; busy?: boolean } | null;
  /** The pair on foot, whom the dogs go with (dogPlay.ts), or null; and whether they are in the car: the ball is theirs. */
  pairOnFoot: (at: TwoOnFoot | null, inCar: boolean) => void;
}

export interface Waiting {
  row: CompanyRow;
  x: number;
  z: number;
  distM: number;
  /** In a round of the ball game, or running: neither named nor offered a ride. */
  busy: boolean;
}

export interface Company {
  /** What stands in the street; the caller adds it to the scene. */
  group: THREE.Group;
  setDriver: (id: DriverId) => void;
  /** Once a frame. `lesson`: Arthur has the wheel; `seatSwap`: 0 to 1 while the player walks round to it after that (seatSwap.ts). `pickUp`: whether the driver may stop for company. */
  update: (now: { dt: number; elapsed: number; car: VehicleState; camera: THREE.Vector3; trialMode: TrialMode; fare: Rider | null; lesson: boolean; seatSwap: number | null; dogInFront: boolean; pickUp: boolean }) => void;
  /** The nearest friend or dog the driver can call over, with a seat free for them. */
  waiting: () => Waiting | null;
  /** Everybody who waits in the street, for the map. */
  inStreet: () => Waiting[];
  /** Friends and dogs picked up, whom the passenger key sets down again. Not the driver's partner, who is always there. */
  boarded: () => readonly CompanyId[];
  /** Everybody of the roster who rides, the driver's partner first. */
  riding: () => readonly CompanyId[];
  /** Seat of everybody aboard, a fare included, by id. */
  seats: () => Readonly<Record<string, string>>;
  /** How a line of somebody aboard is captioned. */
  placeOf: (id: CompanyId) => string;
  where: (id: CompanyId) => Whereabouts;
  /** Whether this fare still fits in. */
  roomForFare: (fare: Rider) => boolean;
  /** In and out, together with whoever belongs to them (partyOf). */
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
  let fare: Rider | null = null;
  let lesson = false;
  let dogInFront = false;
  let now = 0;
  let boarded: CompanyId[] = [];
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

  const where = (id: CompanyId) => whereabouts(id, driver, boarded, mode);
  const riding = () => {
    const partner = partnerOf(driver);
    return partner ? [partner, ...boarded] : boarded;
  };
  const seatsFor = (more: { fare?: Rider; boarded?: readonly CompanyId[] } = {}) =>
    assignSeats(VEHICLE_SEATS[vehicle], claims({ driver, lesson, fare, boarded, dogInFront, ...more }));
  /** Seconds each pair has walked: the clock stands while they watch the car. */
  const walked = PAIRS.map(() => 0);

  /** Loads a person's two figures the first time they are not at the wheel. No model, no person: nobody stands in for them. */
  const bring = (p: Person) => {
    if (p.asked) return;
    p.asked = true;
    loadModel(p.figure.model).then(
      (gltf) => {
        const standing = { offset: new THREE.Vector3(), scale: 1, layer: ['head' as const] };
        p.street.figure = attachSkinnedFigure(p.street, gltf, p.figure.waits ?? 'idle', standing);
        settleShape(p.street.figure.root, false);
        p.car.figure = attachSkinnedFigure(p.car, gltf, 'sitLap', seatPerson(p.figure, p.car.seat ?? seatIn(vehicle, 'front'), p.car.group.position));
        settleShape(p.car.figure.root, true);
        riders.add(p.street.figure.root, true);
        riders.add(p.car.figure.root);
      },
      () => undefined
    );
  };

  const reseat = () => {
    let got = seatsFor();
    while (!got && boarded.length) {
      setDown(boarded[boarded.length - 1]);
      got = seatsFor();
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

  const canBoard = (id: CompanyId) => seatsFor({ boarded: [...boarded, ...partyOf(id)] }) !== null;

  /** Where a person on foot is now: where they were set down, on their walk, or at their own place. */
  const spotOf = (p: Person): { x: number; z: number; yaw: number; walking: boolean } => {
    if (p.setDownAt) return { ...p.setDownAt, walking: false };
    const i = PAIRS.findIndex((pair) => pair.ids.includes(p.row.id));
    if (i < 0) return { ...p.row.street, walking: false };
    const { ids, abreastM, walk } = PAIRS[i];
    return walkAt(walk, walked[i], ids.indexOf(p.row.id) * abreastM);
  };

  const placeOf = (row: CompanyRow): { x: number; z: number; busy?: boolean } | null => {
    if (row.kind === 'dog') return dogs.dogPlace(row.id);
    const p = people.find((q) => q.row === row)!;
    return p.street.figure ? spotOf(p) : null;
  };

  const inStreet = () =>
    COMPANY.flatMap((row): Waiting[] => {
      const at = where(row.id) === 'street' ? placeOf(row) : null;
      return at ? [{ row, x: at.x, z: at.z, distM: Math.hypot(at.x - carAt.x, at.z - carAt.z), busy: !!at.busy }] : [];
    });

  function setDown(id: CompanyId) {
    if (!boarded.includes(id)) return;
    const party = partyOf(id);
    boarded = boarded.filter((a) => !party.includes(a));
    // On the kerb side, which is the left, one behind the other; else on the other side.
    const beside = (side: number, behind: number) => ({
      x: carAt.x + Math.cos(carAt.yaw) * side - Math.sin(carAt.yaw) * behind,
      z: carAt.z - Math.sin(carAt.yaw) * side - Math.cos(carAt.yaw) * behind,
      yaw: carAt.yaw,
    });
    const spots = [1.5, -1.5].map((side) => party.map((_, i) => beside(side, i * 0.8)));
    const free = spots.find((places) => places.every((s) => spotIsFree(s.x, s.z, PERSON_RADIUS))) ?? spots[0];
    party.forEach((one, i) => {
      restedAt.set(one, now + STRETCH_LEGS_SEC);
      const p = people.find((q) => q.row.id === one);
      if (p) p.setDownAt = free[i];
    });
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
    // They look at the street, more to their own side, and now and then at whoever is beside them; into a bend with the car.
    const glance = THREE.MathUtils.smoothstep(Math.sin(now * 0.37), 0.72, 0.9);
    const side = seat.yaw === undefined && seat.at.x < 0 ? -1 : 1;
    const street = side * (0.16 + 0.2 * Math.sin(now * 0.53) + 0.08 * Math.sin(now * 1.31));
    const toDriver = side * (seat.row === 'front' ? -0.62 : -0.3);
    headPivot.rotation.y = THREE.MathUtils.lerp(street, toDriver, glance) + THREE.MathUtils.clamp(car.yawRate * 0.25, -0.2, 0.2);
    headPivot.rotation.x = 0.03 * Math.sin(now * 0.9);
    p.car.figure?.update(dt);
  };

  const stand = (p: Person, dt: number, car: VehicleState, camera: THREE.Vector3) => {
    if (p.setDownAt && Math.hypot(p.setDownAt.x - car.x, p.setDownAt.z - car.z) > GONE_HOME_M) p.setDownAt = null;
    const spot = spotOf(p);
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
    const { figure } = p.street;
    if (!figure) return;
    // The walk goes by the ground covered, so the feet stay put; stood aside for the car, nobody steps on the spot.
    if (spot.walking && walkedOn.has(p.row.id)) figure.walk(PAIRS.find((pair) => pair.ids.includes(p.row.id))!.walk.speedMps * dt);
    else figure.play(p.figure.waits ?? 'idle');
    figure.update(dt);
  };

  /** Pairs on foot walk on, unless the car is there to be looked at. */
  const walkedOn = new Set<CompanyId>();
  const walkOn = (dt: number) => {
    walkedOn.clear();
    let onFoot: TwoOnFoot | null = null;
    PAIRS.forEach(({ ids }, i) => {
      const two = people.filter((p) => ids.includes(p.row.id));
      if (two.some((p) => p.setDownAt || where(p.row.id) !== 'street')) return;
      if (two.some((p) => Math.hypot(spotOf(p).x - carAt.x, spotOf(p).z - carAt.z) < STOP_FOR_CAR_M)) {
        onFoot = { ...spotOf(two[0]), watching: true };
        return;
      }
      walked[i] += dt;
      ids.forEach((id) => walkedOn.add(id));
      if (two.length) onFoot = { ...spotOf(two[0]), watching: false };
    });
    dogs.pairOnFoot(onFoot, PAIRS[0].ids.every((id) => where(id) !== 'street'));
  };

  /** From the back seat to the front one, on foot beside the car. */
  let changedM = 0;
  const changeSeats = (p: Person, place: OnFoot, dt: number, car: VehicleState) => {
    const rig = p.street.group;
    const [cos, sin] = [Math.cos(car.yaw), Math.sin(car.yaw)];
    const x = car.x + cos * place.x + sin * place.z;
    const z = car.z - sin * place.x + cos * place.z;
    rig.visible = true;
    rig.position.set(x, getRenderedGroundHeight(x, z), z);
    rig.rotation.y = car.yaw + place.yaw;
    p.street.headPivot.rotation.y = 0;
    p.street.figure?.walk(Math.max(0, place.walkedM - changedM));
    changedM = place.walkedM;
    p.street.figure?.update(dt);
  };

  const mark = (pickUp: boolean) => {
    const shown = pickUp ? steadyNearest(inStreet(), named, NAMED_WITHIN_M) : null;
    marker.visible = shown !== null;
    if (!shown) {
      named = null;
      return;
    }
    if (named !== shown.row.id) {
      named = shown.row.id;
      placard.write(partyOf(shown.row.id).map((id) => companyRow(id).name).join(' and '), shown.row.kind === 'dog' ? 'Would like a ride' : 'Pick up for a ride');
    }
    marker.position.set(shown.x, getRenderedGroundHeight(shown.x, shown.z) + 0.05, shown.z);
    placard.float(shown.distM, shown.row.kind === 'dog' ? 1.5 : 2.6, Math.sin(now * 2.4));
  };

  const update: Company['update'] = (f) => {
    now = f.elapsed;
    mode = f.trialMode;
    vehicle = f.car.vehicle;
    fare = f.fare;
    const swap = f.seatSwap === null ? null : partnerInSwap(f.seatSwap);
    lesson = f.lesson || (swap !== null && swap.at !== 'front');
    dogInFront = f.dogInFront;
    carAt.x = f.car.x;
    carAt.z = f.car.z;
    carAt.yaw = f.car.yaw;
    if (mode === 'race') boarded = [];
    reseat();
    walkOn(f.dt);
    for (const p of people) {
      const at = where(p.row.id);
      if (at !== 'wheel') bring(p);
      p.street.group.visible = false;
      p.car.group.visible = false;
      if (at === 'aboard' && swap?.at === 'foot') changeSeats(p, swap.place, f.dt, f.car);
      else if (at === 'aboard') ride(p, f.dt, f.car);
      else if (at === 'street') stand(p, f.dt, f.car, f.camera);
    }
    const pickUp = f.pickUp && mode !== 'race';
    mark(pickUp);
    // The key takes the one with the plate, if there is a seat.
    near = pickUp ? steadyNearest(inStreet().filter((w) => now >= (restedAt.get(w.row.id) ?? 0) && canBoard(w.row.id)), named, CALL_WITHIN_M) : null;
  };

  const board = (id: CompanyId) => {
    if (mode === 'race' || where(id) !== 'street' || !canBoard(id)) return false;
    const party = partyOf(id);
    boarded = [...boarded, ...party];
    for (const p of people) if (party.includes(p.row.id)) p.setDownAt = null;
    reseat();
    return true;
  };

  const resetAll = () => {
    boarded = [];
    restedAt.clear();
    for (const p of people) p.setDownAt = null;
    reseat();
  };

  return {
    group,
    setDriver: (id) => {
      driver = id;
      const taken = partyOf(driverRow(id).id);
      boarded = boarded.filter((a) => !taken.includes(a));
      reseat();
    },
    update,
    waiting: () => near,
    inStreet,
    boarded: () => boarded,
    riding,
    seats: () => seats,
    placeOf: (id) => seatIn(vehicle, seats[id]).place,
    where,
    roomForFare: (one) => seatsFor({ fare: one }) !== null,
    board,
    setDown: (id) => {
      setDown(id);
      reseat();
    },
    resetAll,
    restore: (ids) => {
      resetAll();
      const taken = partyOf(driverRow(driver).id);
      // One of a pair brings the other along, as in board(). The next update seats them, or not in the Race.
      boarded = [...new Set(ids.flatMap(partyOf))].filter((id) => !taken.includes(id));
    },
    remark: (event, n) => {
      const row = whoSpeaks(riding(), n);
      if (!row) return null;
      const pool = sayableTo(row.remarks[event], driver);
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
