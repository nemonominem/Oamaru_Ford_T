// The Triumph (src/sim/vehicles/triumph.ts) alone, under plain light. Served by the Vite dev server: /tools/visual/motorcyclebench/
//   running=1: off its stand, as in the Race; rider=1 puts its rider on it; eye=x,y,z&look=x,y,z&fov=26; w, h the size. window.__motorcycleReady when drawn, window.__motorcycleTriangles its cost.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { putRiderOn } from '../../../src/sim/mountedRider';
import { createStreetPeople } from '../../../src/sim/people/streetPerson';
import { createTriumphModel, TRIUMPH_CONTROLS, TRIUMPH_RUNNING, triumphGeometry } from '../../../src/sim/vehicles/triumph';

const q = new URLSearchParams(location.search);
const point = (name: string, d: number[]) => (q.get(name)?.split(',').map(Number) ?? d) as [number, number, number];
const [W, H] = [Number(q.get('w') ?? 1000), Number(q.get('h') ?? 640)];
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
sun.position.set(-3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const geometry = triumphGeometry();
const machine = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
machine.castShadow = machine.receiveShadow = true;
const running = q.has('running');
scene.add(running ? createTriumphModel((x) => x).machine().group : machine);
if (q.has('rider')) {
  const rider = putRiderOn(scene as unknown as THREE.Group, 'triumph', running ? TRIUMPH_RUNNING : TRIUMPH_CONTROLS, createStreetPeople((x) => x));
  for (let i = 0; i < 100; i++) rider.ride({ dt: 1 / 60, elapsed: i / 60, movedM: running ? 0.1 : 0, speedMps: running ? 8 : 0, parked: !running }, 5);
}
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 26), W / H, 0.05, 60);
camera.position.set(...point('eye', [-5, 0.75, 0]));
camera.lookAt(...point('look', [0, 0.46, 0]));
renderer.render(scene, camera);
Object.assign(window, { __motorcycleReady: true, __motorcycleTriangles: geometry.index!.count / 3 });
