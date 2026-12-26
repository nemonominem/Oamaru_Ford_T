// The body of the vehicle in play on the one rig the game drives (U-077).
//
//   modelTGeometry.ts  the rig: chassis, wheels' hubs and spin groups, cab (wheel, levers, pedals, driver), lamps' light
//   vehicleSpecs.ts    where the wheels and the cab stand
//   VehicleBody        what a vehicle looks like: a body, a wheel, and the places of its lamps, crank and radiator cap
//
// The Ford's body is built with the rig; another one is built the first time it is chosen, so who never takes the bus never
// pays for it. Driver, pedals and steering are the same objects in every vehicle, and so are the lights: three.js compiles
// its shaders for a number of lights, which must not change.
import * as THREE from 'three';
import type { ModelTRig } from '../modelTGeometry';
import { FITTINGS } from '../modelTFittings';
import { DRAW_RULES } from '../render/drawBudget';
import { shadowWithoutPicture, simplifyShadows } from '../render/shadowShape';
import { FORD } from './fordTable';
import { BUS, buildSearleBusBody } from './searleBus';
import { VEHICLE_SPECS, type VehicleId } from './vehicleSpecs';

type Track = <T extends { dispose: () => void }>(item: T) => T;

export interface VehicleBody {
  group: THREE.Object3D;
  /** What turns on each hub, in the order of `wheelHubs`. */
  wheels: THREE.Object3D[];
  /** Middle of the left head lamp; the right one is its mirror. */
  headLamp: { x: number; y: number; z: number };
  crank: { y: number; z: number };
  /** Where it steams from when it boils. */
  radiatorCap: THREE.Vector3;
  /** Eye of the view over the bonnet, clear of the windscreen. */
  bonnetEye: THREE.Vector3;
  /** Added to the chase camera's height and distance behind the Ford. */
  chase: { up: number; back: number };
}

const BUILDERS: Record<Exclude<VehicleId, 'model-t'>, (track: Track, isSoftwareGl: boolean) => VehicleBody> = {
  'searle-bus': (track, isSoftwareGl) => {
    const { chassis, wheel } = buildSearleBusBody(track, isSoftwareGl);
    return {
      group: chassis,
      wheels: [wheel(1), wheel(-1), wheel(1), wheel(-1)], // the hubs' order: left, right
      headLamp: BUS.headLamp,
      crank: BUS.crank,
      radiatorCap: new THREE.Vector3(0, BUS.radiator.crown + 0.06, BUS.radiator.z + 0.04),
      bonnetEye: new THREE.Vector3(0, 1.42, BUS.screen.z + 0.1),
      chase: BUS.chase,
    };
  },
};

export interface VehicleRig {
  /** Puts the rig in the shape of a vehicle. Cheap when it is that already: call it every frame. */
  show: (id: VehicleId) => void;
  shown: () => VehicleId;
  body: () => VehicleBody;
  dispose: () => void;
}

export function createVehicleRig(rig: ModelTRig, isSoftwareGl: boolean): VehicleRig {
  const disposables: { dispose: () => void }[] = [];
  const track: Track = (item) => {
    disposables.push(item);
    return item;
  };
  const bodies: Partial<Record<VehicleId, VehicleBody>> = {
    'model-t': {
      group: rig.bodyGroup,
      wheels: rig.wheelDress,
      headLamp: FITTINGS.headLamp,
      crank: { y: rig.handCrank.position.y, z: rig.handCrank.position.z },
      radiatorCap: new THREE.Vector3(0, FORD.radiator.crown + 0.04, (FORD.radiator.front + FORD.radiator.back) / 2),
      bonnetEye: new THREE.Vector3(0, FORD.bonnet.crown + 0.27, FORD.dash.front + 0.06),
      chase: { up: 0, back: 0 },
    },
  };
  let shown: VehicleId = 'model-t';

  const throwShadow = (o: THREE.Object3D) => {
    simplifyShadows(o, DRAW_RULES.carShadowErrorM);
    o.traverse((m) => (m as THREE.Mesh).isMesh && m.castShadow && shadowWithoutPicture(m as THREE.Mesh));
  };
  const build = (id: Exclude<VehicleId, 'model-t'>): VehicleBody => {
    const body = BUILDERS[id](track, isSoftwareGl);
    throwShadow(body.group);
    rig.chassisGroup.add(body.group);
    body.wheels.forEach((w, i) => {
      throwShadow(w);
      rig.wheelSpinGroups[i].add(w);
    });
    return body;
  };

  const show = (id: VehicleId) => {
    if (id === shown) return;
    const from = bodies[shown]!;
    for (const o of [from.group, ...from.wheels]) o.visible = false;
    const body = (bodies[id] ??= build(id as Exclude<VehicleId, 'model-t'>));
    for (const o of [body.group, ...body.wheels]) o.visible = true;
    shown = id;

    const { cab, chassis, sitUp } = VEHICLE_SPECS[id];
    rig.cab.position.set(...cab);
    rig.driverSeat.position.y = sitUp;
    rig.wheelHubs.forEach((hub, i) => {
      hub.position.x = (i % 2 === 0 ? 1 : -1) * chassis.halfTrack;
      hub.position.z = ((i < 2 ? 1 : -1) * chassis.wheelbase) / 2;
    });
    rig.frontAxle.position.z = chassis.wheelbase / 2;
    rig.rearAxle.position.z = rig.diffMesh.position.z = -chassis.wheelbase / 2;
    const ford = FITTINGS.headLamp;
    rig.headBeams.forEach((beam, i) => {
      const side = i === 0 ? -1 : 1;
      beam.position.set(side * (body.headLamp.x - ford.x), body.headLamp.y - ford.y, body.headLamp.z - ford.z);
    });
    rig.handCrank.position.set(0, body.crank.y, body.crank.z);
  };

  return { show, shown: () => shown, body: () => bodies[shown]!, dispose: () => disposables.forEach((d) => d.dispose()) };
}
