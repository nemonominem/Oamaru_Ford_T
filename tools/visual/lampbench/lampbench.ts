// The gas lamp and the telegraph pole alone (C-208). Served by the Vite dev server: /tools/visual/lampbench/
//   (nothing)    from the camera of the photograph they were measured on (HISTORY.md H-137), to lay over it with tools/measure/lay_over.py:
//                the part of Burton Brothers 2854 with the near lamp, enlarged so that the lamp is 933 pixels high
//   &view=near   a lamp and the head of a pole from close by
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TELEGRAPH_POLE, lampShapes, poleShapes } from '../../../src/sim/streetLamp';

/**
 * Solved from the feet and tips of the two lamps, both 4.35 m high: they give the horizon and the height of the eye. `at`: metres to the right of
 * the line of sight, and ahead. The focal length is assumed; it moves the lamps nearer or further, not their outlines by more than a pixel.
 */
const PHOTO = { size: [920, 1180], horizon: 800, eye: 1.61, focal: 1931, middle: 460, lamps: [[281, 9.0], [207, 44.2]], pole: [190, 44.2], lean: 0.015, turn: (46 * Math.PI) / 180 } as const;
const near = new URLSearchParams(location.search).get('view') === 'near';
const [W, H] = near ? [1200, 900] : PHOTO.size;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9c0bf);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 0.8));
const sun = new THREE.DirectionalLight(0xfff4e2, 2.4);
sun.position.set(-5, 7, 5);
scene.add(sun);

const iron = new THREE.MeshStandardMaterial({ color: 0x1d2022, roughness: 0.55, metalness: 0.7 });
const glow = new THREE.MeshStandardMaterial({ color: 0xffdf9e, emissive: 0xffae42, emissiveIntensity: 0.42, roughness: 0.24 });
const paint = new THREE.MeshStandardMaterial({ color: TELEGRAPH_POLE.color, roughness: 0.85 });
const wood = new THREE.MeshStandardMaterial({ color: 0x4e3e2d, roughness: 0.92 });
const cup = new THREE.MeshStandardMaterial({ color: 0x7cb8b0, roughness: 0.22, metalness: 0.06 });
const lampShape = lampShapes();
const poleShape = poleShapes();
const lamp = () => new THREE.Group().add(new THREE.Mesh(lampShape.iron[0], iron), new THREE.Mesh(lampShape.glass[0], glow));
const pole = () => new THREE.Group().add(new THREE.Mesh(poleShape.pole[0], paint), new THREE.Mesh(poleShape.arms[0], wood), new THREE.Mesh(poleShape.insulators[0]!, cup));

const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
if (near) {
  const post = lamp();
  post.position.x = -0.9;
  const head = pole();
  head.position.set(0.9, -4.6, 0);
  scene.add(post, head);
  camera.position.set(0, 2.6, 9.5);
  camera.lookAt(0, 2.2, 0);
} else {
  const place = (o: THREE.Object3D, [x, far]: readonly [number, number]) => {
    o.position.set(((x - PHOTO.middle) * far) / PHOTO.focal, 0, -far);
    scene.add(o);
  };
  PHOTO.lamps.forEach((at, i) => {
    const post = lamp();
    post.rotation.set(0, PHOTO.turn, i === 0 ? PHOTO.lean : 0, 'ZYX'); // the near one leans a little
    place(post, at);
  });
  place(pole(), PHOTO.pole);
  camera.position.set(0, PHOTO.eye, 0);
  // Level camera, its horizon where the photograph has it: the upright lines of the picture stay upright.
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / PHOTO.focal));
  camera.setViewOffset(W, H, 0, H / 2 - PHOTO.horizon, W, H);
}
camera.updateProjectionMatrix();
renderer.render(scene, camera);
const w = window as unknown as Record<string, unknown>;
w.__vehicleReady = true;
