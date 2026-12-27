// Driver rig bench (U-057): the Model T and its skinned driver alone, under plain light, with the camera and the
// steering lock taken from the URL. For close looks at hands, arms and wheel that the game cameras cannot give.
// Served by the Vite dev server: http://localhost:3000/tools/visual/rigbench/?steer=0.3&cam=driver
//   steer  front-wheel angle in radians (physics max 0.56; the rim turns 2.2x)
//   cam    driver | over | side | front | free (free: eye=x,y,z&at=x,y,z in chassis metres)
//   who    player | arthur
//   driver  gilles | amanda | archie | ...: who the player is (roster.ts)
//   vehicle  model-t (default) | searle-bus
//   aboard  amanda, ...: friends along for the ride; fare=1 takes the front seat first, so they sit behind
//   rider  a model id (passenger-lady-1914, ...) on the front seat with its clip sitLap (clip=walk, idle: on foot); bare=1 hides the car
//   env=1  studio reflections and a ground plane (C-131 part 2b: brass and enamel need something to reflect)
//   phases=8  with rider and clip: as many of them in a row, each stopped at the next moment of the clip's round; row=x (default) | z is the
//          way the row runs, apart=1.1 its spacing in metres
//   night=1  dark, with the car lamps lit as at a fast idle
//   still=1  no drawing loop once ready: only window.__shoot() draws
// window.__rigReady turns true once the driver GLB is on and a frame has been drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getModelStatus, loadModel, type ModelId } from '../../../src/sim/assetModels';
import { seatFigure, seatIn } from '../../../src/sim/carSeats';
import { buildCompany } from '../../../src/sim/company';
import { driverRow, type CompanyId, type DriverId } from '../../../src/sim/roster';
import { attachSkinnedFigure, type FigureClip, type SkinnedFigure } from '../../../src/sim/skinnedFigure';
import { DRIVER_POSTURE } from '../../../src/sim/driverRig';
import { buildFordModelT } from '../../../src/sim/modelTGeometry';
import { createInitialVehicleState } from '../../../src/sim/physics';
import { createVehicleRig } from '../../../src/sim/vehicles/vehicleRig';
import type { VehicleId } from '../../../src/sim/vehicles/vehicleSpecs';

const q = new URLSearchParams(location.search);
const steer = Number(q.get('steer') ?? 0);
const who = (q.get('who') ?? 'player') as 'player' | 'arthur';
const W = Number(q.get('w') ?? 960);
const H = Number(q.get('h') ?? 600);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const night = q.get('night') === '1';
const studio = q.get('env') === '1';
scene.background = new THREE.Color(night ? 0x0b0e14 : 0xcfd6da);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, night ? 0.06 : studio ? 0.7 : 1.6));
const sun = new THREE.DirectionalLight(0xffffff, night ? 0.12 : 2.2);
sun.position.set(2, 5, 3);
scene.add(sun);
if (studio) {
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = night ? 0.03 : 0.6;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x8d8678, roughness: 0.95 })
  );
  scene.add(ground);
}

const car = buildFordModelT(false);
if (scene.environment) car.setSky(scene.environment);
// The whole car when it stands on the ground (wheels hang off the root); the chassis alone for the hand views.
scene.add(studio ? car.root : car.chassisGroup);
if (night) car.setLamps({ lit: true, night: 1 });
car.setOccupantMode(who === 'player' ? 'player-driver' : 'arthur-driver', q.get('first') === '1');

if (q.get('vehicle')) createVehicleRig(car, false).show(q.get('vehicle') as VehicleId);

const driver = (q.get('driver') ?? 'gilles') as DriverId;
const aboard = (q.get('aboard')?.split(',') ?? []) as CompanyId[];
car.setPlayer(driverRow(driver).figure);
const company = buildCompany({ chassis: car.chassisGroup, riders: car.riders, dogs: { rideDog: () => false, dogPlace: () => null, pairOnFoot: () => undefined }, driver });
company.restore(aboard);
// A figure alone on the front seat, whoever it is in the game. tall= is its organic.height.
const riderId = q.get('rider') as ModelId | null;
let rider: SkinnedFigure | null = null;
let riderReady = false;
if (riderId) {
  const clip = (q.get('clip') ?? 'sitLap') as FigureClip;
  const sits = clip.startsWith('sit');
  const phases = Number(q.get('phases') ?? 1);
  const apart = Number(q.get('apart') ?? 1.1);
  loadModel(riderId).then((gltf) => {
    for (let i = 0; i < phases; i++) {
      const group = new THREE.Group();
      const headPivot = new THREE.Object3D();
      group.add(headPivot);
      group.position.copy(seatIn('model-t', 'front').at);
      if (!sits) group.position.y = 0;
      if (phases > 1) group.position.set(0, 0, 0)[q.get('row') === 'z' ? 'setZ' : 'setX']((i - (phases - 1) / 2) * apart);
      scene.add(group);
      const figure = attachSkinnedFigure({ group, headPivot }, gltf, clip, sits ? seatFigure(Number(q.get('tall') ?? 1.65), seatIn('model-t', 'front')) : { offset: new THREE.Vector3(), scale: 1, layer: ['head'] });
      if (phases === 1) rider = figure;
      else figure.update((i / phases) * gltf.animations.find((a) => a.name === clip)!.duration);
    }
    riderReady = true;
  });
}
const standing = createInitialVehicleState();

// Cameras in chassis metres (+X car's left, +Y up, +Z forward). Driver's eye: the cockpit camera's seat point.
const CAMS: Record<string, [number[], number[], number]> = {
  driver: [[-0.23, 1.62, -0.42], [-0.23, 1.15, 0.25], 62],
  over: [[-0.23, 1.75, -0.25], [-0.23, 1.2, 0.0], 50],
  side: [[-1.4, 1.35, -0.05], [-0.23, 1.15, -0.1], 40],
  front: [[-0.23, 1.45, 0.75], [-0.23, 1.15, -0.2], 50],
  // C-131 part 2b: the whole car, for its lamps, script and running boards.
  'car-front': [[2.1, 1.35, 3.3], [0.1, 0.78, 0.55], 36],
  'car-radiator': [[0.3, 1.25, 2.9], [0, 0.95, 1.3], 27],
  'car-side': [[3.6, 1.0, -0.05], [0, 0.72, -0.05], 48],
  'car-board': [[1.55, 1.15, 0.05], [0.64, 0.42, -0.1], 48],
  'car-rear': [[1.5, 1.3, -3.4], [0.05, 0.75, -0.8], 38],
  'car-driver-side': [[-2.2, 1.45, 2.6], [-0.2, 0.8, 0.3], 38],
  // C-154: the sheet-metal panels. Over the bonnet from the driver's eye, a front mudguard close, and the car from
  // behind and above at the distance the chase camera keeps.
  'car-bonnet': [[-0.23, 1.5, -0.35], [0, 1.0, 1.2], 55],
  'car-mudguard': [[1.9, 1.05, 2.3], [0.66, 0.68, 1.15], 30],
  'car-mudguard-rear': [[1.7, 0.95, -2.5], [0.66, 0.66, -1.2], 30],
  'car-chase': [[0, 2.3, -6.4], [0, 0.9, 0.2], 42],
};
let eye: number[], at: number[], fov: number;
if (q.get('cam') === 'free') {
  eye = (q.get('eye') ?? '-0.23,1.6,-0.4').split(',').map(Number);
  at = (q.get('at') ?? '-0.23,1.2,0').split(',').map(Number);
  fov = Number(q.get('fov') ?? 50);
} else {
  [eye, at, fov] = CAMS[q.get('cam') ?? 'driver'] ?? CAMS.driver;
}
const camera = new THREE.PerspectiveCamera(fov, W / H, 0.05, 50);
// The driver's own views and those by hand are in the frame of the driver's place, so they stay right wherever it stands in the car.
const atDriver = ['driver', 'over', 'side', 'front'].includes(q.get('cam') ?? 'driver') ? car.cab.position : new THREE.Vector3();
camera.position.fromArray(eye).add(atDriver);
camera.lookAt(new THREE.Vector3().fromArray(at).add(atDriver));

const pose = () => {
  car.steeringWheel.rotation.y = steer * 2.2;
  car.chassisGroup.updateMatrixWorld(true);
  const fare = q.get('fare') === '1' ? { id: 'fare', kind: 'person' as const } : null;
  company.update({ dt: 1 / 60, elapsed: performance.now() / 1000, car: standing, camera: camera.position, trialMode: 'pre-race', fare, lesson: who !== 'player', seatSwap: null, dogInFront: false, pickUp: false });
  car.updateOccupants(0, 0, steer, performance.now() / 1000, 0, 0, 0);
  car.chassisGroup.updateMatrixWorld(true);
  rider?.update(1 / 60);
  if (q.get('bare') === '1') car.root.visible = car.chassisGroup.visible = false;
};
/** One picture of the driver with the wheel held at `steerRad`, for a script that takes many (armshots.mjs); `from` and `to` in the frame of the driver's place. `until`: seconds of pose clock, later each time. */
(window as unknown as { __shoot: unknown }).__shoot = (steerRad: number, from: number[], to: number[], angle: number, until: number) => {
  car.steeringWheel.rotation.y = steerRad * 2.2;
  for (const t of [until - 1, until - 0.5, until]) {
    car.chassisGroup.updateMatrixWorld(true);
    car.updateOccupants(0, 0, steerRad, t, 0, 0, 0);
  }
  car.chassisGroup.updateMatrixWorld(true);
  const eyeAt = new THREE.PerspectiveCamera(angle, W / H, 0.05, 50);
  eyeAt.position.fromArray(from).add(car.cab.position);
  eyeAt.lookAt(new THREE.Vector3().fromArray(to).add(car.cab.position));
  renderer.render(scene, eyeAt);
  return renderer.domElement.toDataURL('image/jpeg', 0.9);
};
/** What the driver sees of himself: the game's cockpit camera (OamaruViewport.tsx) with the head turned by `yaw` and nodded by `pitch` (radians, negative = down). */
(window as unknown as { __see: unknown }).__see = (steerRad: number, yaw: number, pitch: number, until: number) => {
  const rig = car.driverRig.skinned!;
  car.setOccupantMode('player-driver', true);
  car.steeringWheel.rotation.y = steerRad * 2.2;
  for (const t of [until - 1, until - 0.5, until]) {
    car.chassisGroup.updateMatrixWorld(true);
    car.updateOccupants(0, 0, steerRad, t, 0, yaw, pitch);
  }
  car.chassisGroup.updateMatrixWorld(true);
  const portrait = THREE.MathUtils.clamp((1 - W / H) / 0.5, 0, 1);
  const eyes = new THREE.PerspectiveCamera(DRIVER_POSTURE.lens.fov + portrait * DRIVER_POSTURE.lens.portrait, W / H, 0.05, 50);
  rig.eyeAt(pitch, yaw, eyes.position).add(car.cab.position);
  eyes.lookAt(new THREE.Vector3(0, -1, 14).applyEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ')).add(eyes.position));
  renderer.render(scene, eyes);
  return renderer.domElement.toDataURL('image/jpeg', 0.9);
};
let frames = 0;
const tick = () => {
  pose();
  renderer.render(scene, camera);
  const rig = who === 'player' ? car.driverRig : car.arthurDriverRig;
  if (rig.skinned && (!riderId || riderReady) && Object.values(getModelStatus()).every((s) => s !== 'pending') && ++frames > 30) (window as unknown as { __rigReady: boolean }).__rigReady = true;
  if (q.get('still') !== '1' || frames <= 30) requestAnimationFrame(tick);
};
tick();
