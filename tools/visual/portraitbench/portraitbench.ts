// One figure of the roster, head and shoulders, as on the start card's "Who is driving?". Served by the Vite dev server:
//   http://localhost:3000/tools/visual/portraitbench/?who=amanda&yaw=90&size=700
// `yaw` turns them, degrees (-18 on the card); `close` is the head alone.
// tools/visual/portraits.mjs takes the pictures into public/portraits/. window.__portraitReady turns true once it is drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadModel } from '../../../src/sim/assetModels';
import { cloneFigure } from '../../../src/sim/figureClone';
import { companyRow, type CompanyId } from '../../../src/sim/roster';
import { settleShape } from '../../../src/sim/seatedShape';

const ask = new URLSearchParams(location.search);
const SIZE = Number(ask.get('size') ?? 384);
const { figure } = companyRow((ask.get('who') ?? 'gilles') as CompanyId);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a342b);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(1.4, 2.6, 2.2);
scene.add(sun);

const { scene: model } = await loadModel(figure!.model);
const person = cloneFigure(model);
settleShape(person, false);
person.rotation.y = THREE.MathUtils.degToRad(Number(ask.get('yaw') ?? -18.3));
scene.add(person);
const h = figure!.heightM;
const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 10);
camera.position.set(0, h * 0.94, 1.35);
camera.lookAt(0, h * 0.9, 0);
if (ask.has('close')) {
  camera.position.y = h * 1.0;
  camera.lookAt(0, h * 0.945, 0);
  camera.zoom = 1.35;
  camera.updateProjectionMatrix();
}
renderer.render(scene, camera);
(window as unknown as { __portraitReady: boolean }).__portraitReady = true;
