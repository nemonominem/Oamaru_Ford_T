// A vehicle of the harbour train alone, under plain light (C-217). Served by the Vite dev server: /tools/visual/trainbench/?vehicle=loco-nzr-f-1914
//   eye=x,y,z&look=x,y,z&fov=30   from anywhere; the engine's front is +z, its left +x, heights from the rail top
//   solved=x,y,z,yaw,pitch,roll,focal&size=w,h&scale=2   the camera that tools/measure/camera.py found: to lay over that photograph
//   at=z         where the vehicle's middle lies in the photograph's frame
//   turn=rad     how far the wheels have turned (the rods follow)
// window.__benchReady when drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadModel, type ModelId } from '../../../src/sim/assetModels';
import { RAIL_FLANGE_DEPTH, findRailRig, poseRailRig } from '../../../src/sim/railStock';

const q = new URLSearchParams(location.search);
const list = (name: string) => q.get(name)?.split(',').map(Number);
const solved = list('solved');
const [W, H] = (list('size') ?? [1100, 740]).map((n) => Math.round(n * Number(q.get('scale') ?? 1)));
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c0bf);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.2));
const sun = new THREE.DirectionalLight(0xfff4e2, 3);
sun.position.set(8, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2).translate(0, -0.12, 0), new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
for (const s of [-1, 1]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 60).translate(s * 0.56, -0.06, 0), new THREE.MeshStandardMaterial({ color: 0x6d6459, roughness: 0.6, metalness: 0.5 }));
  scene.add(rail);
}
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 30), W / H, 0.1, 200);
if (solved) {
  const [x, y, z, yaw, pitch, roll, focal] = solved;
  camera.position.set(x, y, z);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / W / (2 * focal)));
  camera.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
  camera.rotateZ(roll);
} else {
  const [x, y, z] = list('eye') ?? [9, 2.4, 9];
  const [a, b, c] = list('look') ?? [0, 1.5, 0];
  camera.position.set(x, y, z);
  camera.lookAt(a, b, c);
}
camera.updateProjectionMatrix();
const { scene: root } = await loadModel((q.get('vehicle') ?? 'loco-nzr-f-1914') as ModelId);
root.position.set(0, -RAIL_FLANGE_DEPTH, Number(q.get('at') ?? 0));
root.traverse((o) => { o.castShadow = o.receiveShadow = true; });
poseRailRig(findRailRig(root), Number(q.get('turn') ?? 0));
scene.add(root);
renderer.render(scene, camera);
Object.assign(window, { __benchReady: true });
