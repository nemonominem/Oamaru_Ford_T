// The Troopers' Memorial alone, under plain light (C-228). Served by the Vite dev server: /tools/visual/memorialbench/
//   eye=x,y,z&look=x,y,z&fov=30   from anywhere; its front, with the lion, is +z, heights from the road
//   solved=x,y,z,yaw,pitch,roll,focal&size=w,h&scale=2   the camera of a photograph (joint in tools/measure/solid/troopers-memorial.json)
//   sun=x,y,z    where the light comes from, as in the photograph
//   exposure=n   how light the picture is
// window.__benchReady when drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadModel } from '../../../src/sim/assetModels';
import { letterAtlas } from '../../../src/sim/render/storeLetters';
import { buildMemorialInscription, buildMemorialLitGlass, buildTroopersMemorial, memorialLettering } from '../../../src/sim/troopersMemorialModel';

const q = new URLSearchParams(location.search);
const list = (name: string) => q.get(name)?.split(',').map(Number);
const solved = list('solved');
const [W, H] = (list('size') ?? [1100, 740]).map((n) => Math.round(n * Number(q.get('scale') ?? 1)));
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(q.get('exposure') ?? 0.36); // white marble keeps its folds
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c0bf);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.2));
const sun = new THREE.DirectionalLight(0xfff4e2, 3);
const [sx, sy, sz] = list('sun') ?? [-7, 14, 9];
sun.position.set(sx, sy, sz);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 13, bottom: -9 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 30), W / H, 0.1, 200);
if (solved) {
  const [x, y, z, yaw, pitch, roll, focal] = solved;
  camera.position.set(x, y, z);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / W / (2 * focal)));
  camera.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch));
  camera.rotateZ(roll);
} else {
  const [x, y, z] = list('eye') ?? [9, 3, 18];
  const [a, b, c] = list('look') ?? [0, 6, 0];
  camera.position.set(x, y, z);
  camera.lookAt(a, b, c);
}
camera.updateProjectionMatrix();
const keep = <T,>(thing: T) => thing;
const { stone, carving } = buildTroopersMemorial(keep);
const glass = buildMemorialLitGlass(keep, new THREE.MeshStandardMaterial({ color: 0xd8dcd6, roughness: 0.3 }));
carving.setFar(q.has('far'));
for (const mesh of [stone, carving.mesh, glass]) {
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
const letters = letterAtlas([memorialLettering()]);
scene.add(buildMemorialInscription(keep, letters.cell(memorialLettering()), new THREE.MeshStandardMaterial({ map: letters.map, roughness: 0.9, transparent: true, alphaTest: 0.01, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
await loadModel('memorial-statues-1905').catch(console.error);
await new Promise((done) => setTimeout(done, 50));
renderer.render(scene, camera);
Object.assign(window, { __benchReady: true });
