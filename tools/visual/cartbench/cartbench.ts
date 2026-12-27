// A horse-drawn cart alone, with its man and its horse. Served by the Vite dev server: /tools/visual/cartbench/?cart=grain
//   cart     milk | bread | grain | brewery (src/sim/cartKinds.ts)
//   view     side | front | rear | top
//   solved=x,y,z,yaw,pitch,roll,focal&size=w,h   the camera that tools/measure/camera.py found, to lay over the photograph with lay_over.py.
//            Its frame has the axle at z = 0 and the wheel 1.40 m across: `wheel=1.4` scales it to the wheel of the cart that is drawn.
//   horse=0  the cart without horse and man
// window.__benchReady turns true once the models are in and a frame has been drawn.
import * as THREE from 'three';
import { loadModel, modelsPending } from '../../../src/sim/assetModels';
import { createCartWorkshop } from '../../../src/sim/cartBodies';
import { putDriverOn } from '../../../src/sim/cartDriver';
import { CART_JOINT, CART_KINDS, type CartKindId } from '../../../src/sim/cartKinds';
import { createCharacterPool } from '../../../src/sim/characterModels';
import { createHorseStable, HORSE_MODEL } from '../../../src/sim/harnessedHorse';
import { createStreetPeople } from '../../../src/sim/people/streetPerson';
import { slicesUnderWay } from '../../../src/sim/render/slices';

const q = new URLSearchParams(location.search);
const id = (q.get('cart') ?? 'grain') as CartKindId;
const kind = CART_KINDS[id];
const solved = q.get('solved')?.split(',').map(Number);
const [W, H] = q.get('size')?.split(',').map(Number) ?? [1100, 760];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = !solved;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc4c9c9);
scene.add(new THREE.HemisphereLight(0xe8f0f6, 0x9a8f7a, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.8);
sun.position.set(-6, 7, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
sun.shadow.normalBias = 0.02;
scene.add(sun);
if (!solved) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa79d8b, roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

const keep = <T extends { dispose: () => void }>(t: T) => t;
const cart = createCartWorkshop(keep).build(id);
scene.add(cart.group);
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
if (solved) {
  const k = (kind.wheel.radius * 2) / Number(q.get('wheel') ?? 1.4);
  const [x, y, z, yaw, pitch, roll, focal] = solved;
  camera.position.set(x * k, y * k, z * k + kind.axle.z);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / (focal * W)));
  const ahead = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(camera.position.clone().add(ahead));
  camera.rotateZ(roll);
} else {
  camera.position.set(...(({ side: [-9.5, 1.7, 1.4], front: [-4.5, 2, 8.6], rear: [-5, 2.4, -7.2], top: [-4.5, 7, 0.6] } as const)[q.get('view') ?? 'side'] as [number, number, number]));
  camera.lookAt(0, 1.15, 0.75);
}
camera.updateProjectionMatrix();

const frame = () => renderer.render(scene, camera);
const done = () => ((window as unknown as Record<string, unknown>).__benchReady = true);
if (q.get('horse') === '0') {
  frame();
  done();
} else {
  const stable = createHorseStable(createCharacterPool(), { load: () => loadModel(HORSE_MODEL) });
  const horse = stable.add(0x6d3b22);
  horse.group.position.set(0, 0, CART_JOINT.horseZ);
  scene.add(horse.group);
  const driver = putDriverOn(cart, horse, createStreetPeople(keep));
  let quiet = 0;
  let elapsed = 0;
  const tick = () => {
    for (let i = 0; i < 4; i++) {
      elapsed += 1 / 60;
      horse.move(1 / 60, 0);
      driver.drive({ dt: 1 / 60, elapsed, movedM: 0, speedMps: 0 }, 1);
    }
    stable.drawFrame(camera);
    frame();
    quiet = modelsPending() === 0 && !slicesUnderWay() ? quiet + 1 : 0;
    if (quiet > 12) done();
    else requestAnimationFrame(tick);
  };
  tick();
}
