// A vehicle alone, under plain light (U-077). Served by the Vite dev server: /tools/visual/vehiclebench/?vehicle=searle-bus&cam=photo
//   cam=photo   the camera of the bus's glass negative (H-092), solved from the picture: for a side by side with it
//   eye=x,y,z&look=x,y,z&fov=30   from anywhere, in place of cam
//   cam=left | rear | front | top | cab, or card: the picture on the start card (tools/visual/portraits.mjs)
// Prints its triangles by part in window.__vehicleReport; window.__vehicleReady when drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildFordModelT } from '../../../src/sim/modelTGeometry';
import { createVehicleRig } from '../../../src/sim/vehicles/vehicleRig';
import { validVehicle } from '../../../src/sim/vehicles/vehicleSpecs';

const q = new URLSearchParams(location.search);
/** Solved with 34 in tyres on a 56 in track; angles about y, then x, then z (rad); picture 786 x 580, focal length in its pixels. */
const PHOTO = { at: [-6.773, 1.813, 6.116], yaw: 0.816, pitch: -0.1, roll: 0.091, focal: 1619.4, size: [786, 580] };
const SCALE = 1.5;
const view = q.get('cam') ?? 'photo';
const [W, H] = view === 'card' ? [384, 384] : [Math.round(PHOTO.size[0] * SCALE), Math.round(PHOTO.size[1] * SCALE)];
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

const ford = buildFordModelT(false);
const rig = createVehicleRig(ford, false);
rig.show(validVehicle(q.get('vehicle')));
ford.driverRig.root.visible = false; // nobody in it
scene.add(ford.root);
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
if (view === 'photo') {
  for (const k of ford.frontKnuckles) k.rotation.y = 0.295;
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
  if (view === 'card') camera.fov = q.get('vehicle') === 'searle-bus' ? 27 : 23;
}
const point = (name: string) => q.get(name)?.split(',').map(Number) as [number, number, number] | undefined;
const eye = point('eye');
if (eye) {
  camera.position.set(...eye);
  camera.lookAt(...(point('look') ?? [0, 1, 0]));
  camera.fov = Number(q.get('fov') ?? 30);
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
w.__vehicleReport = { body: tris(rig.body().group), wheel: tris(rig.body().wheels[0]), draws: renderer.info.render };
w.__vehicleReady = true;
