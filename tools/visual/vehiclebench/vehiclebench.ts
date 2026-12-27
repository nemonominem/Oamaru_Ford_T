// A vehicle alone, under plain light (U-077). Served by the Vite dev server: /tools/visual/vehiclebench/?vehicle=searle-bus&cam=photo
//   cam=photo   the camera of the bus's glass negative (H-092), solved from the picture: for a side by side with it
//   eye=x,y,z&look=x,y,z&fov=30   from anywhere, in place of cam
//   solved=x,y,z,yaw,pitch,roll,focal&size=w,h&scale=2&steer=rad   the camera (and turn of the front wheels) that tools/measure/camera.py found: to lay over that photograph
//   cam=left | rear | front | top | cab, or card: the picture on the start card (tools/visual/portraits.mjs)
// vehicle=buick-25 is the other motorists' car (C-198), &coat=grey, &hood=up, &tier=1..3 for its shapes further off;
//   cam=photo    the camera of the photograph its widths were solved from (REF in HISTORY.md, H-130)
//   cam=maker    from the side, as in the maker's catalogue
// Prints its triangles by part in window.__vehicleReport; window.__vehicleReady when drawn.
import * as THREE from 'three';
import { createDistanceTiers } from '../../../src/sim/render/drawBudget';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildFordModelT } from '../../../src/sim/modelTGeometry';
import { createVehicleRig } from '../../../src/sim/vehicles/vehicleRig';
import { BUICK_LENS, createBuickModel, type HoodState } from '../../../src/sim/vehicles/buick25';
import { BUICK_COATS, type BuickCoat } from '../../../src/sim/vehicles/buickTable';
import { buildRivalWheel } from '../../../src/sim/rivalCar';
import { validVehicle } from '../../../src/sim/vehicles/vehicleSpecs';

const q = new URLSearchParams(location.search);
/** Solved with 34 in tyres on a 56 in track; angles about y, then x, then z (rad); picture 786 x 580, focal length in its pixels. */
const PHOTO = { at: [-6.773, 1.813, 6.116], yaw: 0.816, pitch: -0.1, roll: 0.091, focal: 1619.4, size: [786, 580] };
const isBuick = q.get('vehicle') === 'buick-25';
const SCALE = 1.5;
const view = q.get('cam') ?? 'photo';
const solved = q.get('solved')?.split(',').map(Number);
const size = q.get('size')?.split(',').map(Number);
const [W, H] = size ? size.map((n) => Math.round(n * Number(q.get('scale') ?? 1))) : view === 'card' ? [384, 384] : isBuick ? [1300, 760] : [Math.round(PHOTO.size[0] * SCALE), Math.round(PHOTO.size[1] * SCALE)];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c0bf);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 0.8));
const sun = new THREE.DirectionalLight(0xfff4e2, 2.4);
sun.position.set(-5, 7, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);

const ford = isBuick ? null : buildFordModelT(false);
const rig = ford && createVehicleRig(ford, false);
let body: THREE.Object3D;
let wheel: THREE.Object3D;
let report = {};
if (ford && rig) {
  rig.show(validVehicle(q.get('vehicle')));
  ford.driverRig.root.visible = false; // nobody in it
  ford.setSky(scene.environment!);
  ford.setTopUp(q.get('hood') === 'up');
  // The front wheels as the photographed car's stood; the bus on its glass negative has them turned.
  const steer = Number(q.get('steer') ?? (view === 'photo' && !solved ? 0.295 : 0));
  for (const knuckle of ford.frontKnuckles) knuckle.rotation.y = steer;
  scene.add(ford.root);
  body = rig.body().group;
  wheel = rig.body().wheels[0];
} else {
  const hood = (q.get('hood') ?? 'down') as HoodState;
  const t0 = performance.now();
  const model = createBuickModel((x) => x, new THREE.MeshStandardMaterial({ ...BUICK_LENS, emissiveIntensity: 0.04 }));
  const buildMs = performance.now() - t0;
  const coat = q.get('coat') ?? 'blue';
  const car = model.car((coat in BUICK_COATS ? coat : 'blue') as BuickCoat, hood);
  const iron = new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.5 });
  car.group.add(buildRivalWheel((x) => x, new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.5 }), iron).group);
  const tier = Number(q.get('tier') ?? 0);
  if (tier) {
    const tiers = createDistanceTiers();
    const holder = new THREE.Group();
    holder.add(car.group);
    tiers.addActors(holder);
    const far = new THREE.PerspectiveCamera(50);
    far.position.z = [0, 60, 130, 200][tier];
    tiers.update(far);
  }
  scene.add(car.group);
  body = car.group;
  wheel = car.wheels[0];
  report = { triangles: model.triangles(hood), buildMs };
}
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
if (isBuick && view === 'photo') {
  // measure/fit.py: eye, yaw, pitch, roll and focal length for the picture of 1300 x 760.
  const [at, yaw, pitch, roll, focal] = [[3.781, 1.9, 4.753], -2.45, -0.194, 0.027, 1595];
  camera.position.fromArray(at);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / focal));
  camera.lookAt(at[0] + Math.sin(yaw) * Math.cos(pitch), at[1] + Math.sin(pitch), at[2] + Math.cos(yaw) * Math.cos(pitch));
  camera.rotateZ(roll);
} else if (view === 'maker') {
  camera.position.set(28, 1.0, -0.2);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(1.4 / 28));
  camera.lookAt(0, 1.0, -0.2);
} else if (view === 'photo' && ford) {
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(PHOTO.size[1] / 2 / PHOTO.focal));
  camera.position.fromArray(PHOTO.at);
  // The solve ran with x along the car and z to its right; this turns its axes into the game's.
  const solved = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PHOTO.pitch, PHOTO.yaw, PHOTO.roll, 'YXZ'));
  const toGame = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  camera.quaternion.setFromRotationMatrix(toGame.multiply(solved));
} else {
  const at = { left: [6.5, 1.7, 3.5], rear: [-3.6, 2.2, -7.5], front: [1.6, 1.6, 8], top: [-4, 6, -3], cab: [-3, 2, 1.2], card: [-6, 2, 7.6] }[view] ?? [6, 2, 4];
  camera.position.fromArray(at);
  camera.lookAt(0, view === 'cab' ? 1.2 : 1.05, view === 'cab' ? 0 : -0.4);
  if (view === 'card') camera.fov = q.get('vehicle') === 'searle-bus' ? 27 : 25;
}
const point = (name: string) => q.get(name)?.split(',').map(Number) as [number, number, number] | undefined;
const eye = point('eye');
if (eye) {
  camera.position.set(...eye);
  camera.lookAt(...(point('look') ?? [0, 1, 0]));
  camera.fov = Number(q.get('fov') ?? 30);
}
if (solved) {
  const [x, y, z, yaw, pitch, roll, focal] = solved;
  camera.position.set(x, y, z);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / (focal * W)));
  camera.up.set(0, 1, 0);
  camera.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
  camera.rotateZ(roll);
}
camera.updateProjectionMatrix();
renderer.render(scene, camera);
const tris = (o: THREE.Object3D) => {
  const out: Record<string, number> = {};
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry;
    if (g) out[m.name] = (out[m.name] ?? 0) + (g.index?.count ?? g.attributes.position.count) / 3;
  });
  return out;
};
const w = window as unknown as Record<string, unknown>;
w.__vehicleReport = { body: tris(body), wheel: tris(wheel), draws: renderer.info.render, ...report };
w.__vehicleReady = true;
