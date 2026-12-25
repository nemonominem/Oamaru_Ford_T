// Searle's bus alone, under plain light (U-076). Served by the Vite dev server: /tools/visual/busbench/?cam=photo
//   cam=photo   the camera of the glass negative (H-092), solved from the picture: for a side by side with it
//   cam=left | rear | front | top
// Prints its triangles by part in window.__busReport; window.__busReady when drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { VEHICLE_SPECS } from '../../../src/sim/vehicles/vehicleSpecs';
import { buildSearleBusBody } from '../../../src/sim/vehicles/searleBus';

const q = new URLSearchParams(location.search);
/** Solved with 34 in tyres on a 56 in track; angles about y, then x, then z (rad); picture 786 x 580, focal length in its pixels. */
const PHOTO = { at: [-6.773, 1.813, 6.116], yaw: 0.816, pitch: -0.1, roll: 0.091, focal: 1619.4, size: [786, 580] };
const SCALE = 1.5;
const [W, H] = [Math.round(PHOTO.size[0] * SCALE), Math.round(PHOTO.size[1] * SCALE)];
const renderer = new THREE.WebGLRenderer({ antialias: true });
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

const bus = buildSearleBusBody((x) => x);
const { wheelbase, halfTrack, wheelRadius } = VEHICLE_SPECS['searle-bus'].chassis;
const wheels = [0, 1, 2, 3].map((i) => {
  const w = bus.wheel();
  w.position.set((i % 2 ? -1 : 1) * halfTrack, wheelRadius, ((i < 2 ? 1 : -1) * wheelbase) / 2);
  return w;
});
scene.add(bus.chassis, ...wheels);
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
const view = q.get('cam') ?? 'photo';
if (view === 'photo') {
  for (const w of wheels.slice(0, 2)) w.rotation.y = 0.295;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(PHOTO.size[1] / 2 / PHOTO.focal));
  camera.position.fromArray(PHOTO.at);
  // The solve ran with x along the car and z to its right; this turns its axes into the game's.
  const solved = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(PHOTO.pitch, PHOTO.yaw, PHOTO.roll, 'YXZ'));
  const toGame = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  camera.quaternion.setFromRotationMatrix(toGame.multiply(solved));
} else {
  const at = { left: [6.5, 1.7, 3.5], rear: [-3.6, 2.2, -7.5], front: [1.6, 1.6, 8], top: [-4, 6, -3], cab: [-3, 2, 1.2] }[view] ?? [6, 2, 4];
  camera.position.fromArray(at);
  camera.lookAt(0, view === 'cab' ? 1.2 : 1.05, view === 'cab' ? 0 : -0.4);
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
w.__busReport = { chassis: tris(bus.chassis), wheel: tris(wheels[0]), draws: renderer.info.render, bounds: Object.fromEntries(Object.entries(bus.partBounds).map(([k, b]) => [k, [...b.min.toArray(), ...b.max.toArray()].map((n) => +n.toFixed(2))])) };
w.__busReady = true;
