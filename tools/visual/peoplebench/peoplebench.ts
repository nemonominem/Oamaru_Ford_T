// Street people bench (C-141): the town's bystanders alone, under plain light, in fixed poses, for before/after pictures.
// Served by the Vite dev server: http://localhost:3000/tools/visual/peoplebench/?set=styles
//   set    styles (one of each) | walk (one walker, eight moments of the cycle) | neighbours (six of `who`) | react | generated (those who wear a generated body)
//   who    a style for walk and neighbours, e.g. lady
//   built=1  nobody gets a generated body (generatedBody.ts), for comparison
//   old=1  the same line-up from characterModels.ts, as the street had it before C-141
//   far=N  camera N metres away (default close), yaw=radians turns the figures
// window.__benchReady turns true once a frame has been drawn.
import * as THREE from 'three';
import { createCharacterPool, type HumanPreset } from '../../../src/sim/characterModels';
import { loadModel, modelsPending } from '../../../src/sim/assetModels';
import { generatedFor } from '../../../src/sim/people/generatedBody';
import { slicesUnderWay } from '../../../src/sim/render/slices';
import { createStreetPeople } from '../../../src/sim/people/streetPerson';
import { strideM, type ActionId } from '../../../src/sim/people/motion';
import { dressFor, type StreetStyle } from '../../../src/sim/people/outfits';

const q = new URLSearchParams(location.search);
const set = q.get('set') ?? 'styles';
const who = (q.get('who') ?? 'gentleman') as StreetStyle;
const old = q.get('old') === '1';
const far = Number(q.get('far') ?? 0);
const yaw = Number(q.get('yaw') ?? (set === 'walk' ? Math.PI / 2 : 0.45));
const W = Number(q.get('w') ?? 1280);
const H = Number(q.get('h') ?? 480);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9cfd0);
scene.add(new THREE.HemisphereLight(0xe8f0f6, 0x9a8f7a, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dc, 2.8);
sun.position.set(4, 7, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 5, bottom: -5 });
sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa79d8b, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);

const keep = <T extends { dispose: () => void }>(t: T) => t;
const people = createStreetPeople(keep, undefined, { load: q.get('built') === '1' ? () => Promise.reject(new Error('built=1')) : loadModel });
const pool = createCharacterPool();

type Row = { style: StreetStyle; variant: number; action: ActionId; cycle?: number; at: number };
const STYLE_LIST: StreetStyle[] = ['gentleman', 'lady', 'worker', 'farmer', 'constable', 'lady', 'newsboy', 'schoolgirl', 'mechanic', 'gentleman'];
/** Ten people who wear a generated body, no two with the same hat, body and head. */
const wearers = (): Row[] =>
  ([['gentleman', 4], ['lady', 4], ['worker', 2]] as const).flatMap(([style, n]) => {
    const seen = new Set<string>();
    return Array.from({ length: 80 }, (_, variant) => ({ style, variant })).filter((p) => {
      const d = dressFor(p.style, p.variant);
      const layers = generatedFor(d, p.variant);
      const look = layers && `${layers.body} ${layers.head} ${d.hat}`;
      return look && !seen.has(look) && seen.add(look);
    }).slice(0, n);
  }).map((p, i) => ({ ...p, action: i % 3 === 2 ? 'walk' : i % 3 ? 'talk' : 'stand', cycle: i % 3 === 2 ? 0.1 + i * 0.05 : undefined, at: 30 + i * 9 }));
const rows: Row[] =
  set === 'generated'
    ? wearers()
    : set === 'walk'
    ? Array.from({ length: 8 }, (_, i) => ({ style: who, variant: Number(q.get('v') ?? 0), action: 'walk' as const, cycle: i / 8, at: 0 }))
    : set === 'neighbours'
      ? Array.from({ length: 8 }, (_, i) => ({ style: who, variant: i, action: 'stand' as const, at: 40 + i * 3 }))
      : set === 'react'
        ? (['talk', 'cheer', 'startled', 'threaten', 'stagger', 'stand', 'halt', 'timing'] as ActionId[]).map((action, i) => ({ style: action === 'halt' || action === 'timing' ? 'constable' : STYLE_LIST[i], variant: i, action, at: 12.3 }))
        : STYLE_LIST.map((style, i) => ({ style, variant: i + 1, action: 'stand' as const, at: 30 + i * 9 }));

const gap = set === 'walk' ? 1.5 : 1.15;
rows.forEach((r, i) => {
  let group: THREE.Object3D;
  if (old) {
    const rig = pool.buildHuman((r.style === 'schoolgirl' ? 'schoolboy' : r.style) as HumanPreset, r.variant);
    if (r.cycle !== undefined) {
      // The street's walk before C-141 (oamaruTraffic.ts, PIVOT_GAITS.human).
      const phase = r.cycle * Math.PI * 2;
      const s = Math.sin(phase) * 0.48;
      rig.leftLeg.rotation.x = s;
      rig.rightLeg.rotation.x = -s;
      rig.leftKnee.rotation.x = Math.max(0, -Math.cos(phase)) * 0.48;
      rig.rightKnee.rotation.x = Math.max(0, Math.cos(phase)) * 0.48;
      rig.leftArm.rotation.x = -s * 0.65;
      rig.rightArm.rotation.x = s * 0.65;
      rig.leftElbow.rotation.x = -0.25 - Math.max(0, -s) * 0.25;
      rig.rightElbow.rotation.x = -0.25 - Math.max(0, s) * 0.25;
    } else {
      rig.leftElbow.rotation.x = rig.rightElbow.rotation.x = -0.15;
    }
    group = rig.group;
  } else {
    const p = people.create(r.style, r.variant);
    if (r.cycle !== undefined) {
      p.motion.phase = r.cycle;
      p.act({ action: 'walk', dt: 1, elapsed: 0, movedM: 0, speedMps: 1.3 });
      p.act({ action: 'walk', dt: 1, elapsed: 0, movedM: strideM(p.motion.build, p.motion.gait, 1.3), speedMps: 1.3 });
    } else for (let k = 0; k < 40; k++) p.act({ action: r.action, dt: 0.05, elapsed: r.at + k * 0.05 });
    group = p.group;
  }
  group.position.x = (i - (rows.length - 1) / 2) * gap;
  group.rotation.y = yaw;
  scene.add(group);
});

const span = rows.length * gap;
const camera = new THREE.PerspectiveCamera(20, W / H, 0.1, 200);
const fit = span / 2 / (Math.tan((10 * Math.PI) / 180) * (W / H));
camera.position.set(0, 1.7, far || fit);
camera.lookAt(0, 0.92, 0);
if (far) {
  camera.fov = 50;
  camera.updateProjectionMatrix();
}
let frames = 0;
const tick = () => {
  renderer.render(scene, camera);
  if (modelsPending() || slicesUnderWay()) frames = 0;
  if (++frames > 4) {
    Object.assign(window, { __benchReady: true, __benchInfo: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } });
    return;
  }
  requestAnimationFrame(tick);
};
tick();
