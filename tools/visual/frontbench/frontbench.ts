/**
 * One front of Harbour Street or Tyne Street alone, to work on its table without loading the town (C-211):
 *   npx vite --port 4180, then /tools/visual/frontbench/?front=exchange&box=0,0,1,0.75&px=1400[&far=1]     (box: left, foot, right, top in shares of its width)
 *   /tools/visual/frontbench/?ornaments=1     every shape of ornaments.ts side by side
 * Doors and windows are plain dark panes here. window.__front holds the triangles once the picture stands.
 */
import * as THREE from 'three';
import { TOWN_BUILDINGS } from '../../../src/sim/townBuildings';
import { layoutOpenings } from '../../../src/sim/openings';
import { buildRowStore, storeLetters, type RowMaterials } from '../../../src/sim/render/rowStores';
import { frontLayout } from '../../../src/sim/frontLayout';
import { letterAtlas } from '../../../src/sim/render/storeLetters';
import { ORNAMENTS, ornamentShapes, type OrnamentShape } from '../../../src/sim/render/ornaments';

const ask = new URLSearchParams(location.search);
const px = Number(ask.get('px') ?? 1400);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9db4c8);
scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x8a7d68, 1.5));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const stone = new THREE.MeshStandardMaterial({ color: 0xcbbd9f, vertexColors: true, roughness: 0.92 });
const plain = new THREE.MeshStandardMaterial({ color: 0xcbbd9f, roughness: 0.92 });
let triangles = 0;
const count = (g: THREE.BufferGeometry): number => (g.index ?? g.attributes.position).count / 3;
let [view, middle]: [readonly number[], number] = [[0, 0, 1, 1], 0];

if (ask.has('ornaments')) {
  const names = Object.keys(ORNAMENTS) as OrnamentShape[];
  const wide: Partial<Record<OrnamentShape, number>> = { boss: 1, rosette: 3, cartouche: 2.4, slopeRight: 2.3, slopeLeft: 2.3, archSpray: 2.8, yearCrest: 3, crest: 1.8, column: 0.25, baluster: 0.4 };
  let x = 0;
  names.forEach((n, i) => {
    const g = ornamentShapes(n)[0]!;
    const w = wide[n] ?? 1;
    if (i % 7 === 0) x = 0;
    const mesh = new THREE.Mesh(g, stone);
    mesh.scale.set(w, 1, n === 'column' || n === 'baluster' ? 0.25 : ['rosette', 'archSpray', 'keyleaf', 'slopeRight', 'slopeLeft', 'yearCrest'].includes(n) ? 0.2 : 0.4);
    mesh.position.set(x + w / 2, -Math.floor(i / 7) * 1.25, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    x += w + 0.2;
  });
  view = [-0.2, -1.25 * Math.floor((names.length - 1) / 7) - 0.2, 12, 1.2];
} else {
  const index = TOWN_BUILDINGS.findIndex((b) => b.row?.id === ask.get('front'));
  const spec = TOWN_BUILDINGS[index];
  const letters = letterAtlas(storeLetters(spec).map((l) => l.lettering));
  const mats = Object.fromEntries(['wall', 'rubble', 'base', 'trim', 'carved', 'iron', 'glass', 'fence', 'sheet'].map((k) => [k, stone])) as unknown as RowMaterials;
  mats.rubbleMean = 0.5;
  mats.base = plain;
  mats.iron = mats.glass = plain;
  mats.joint = new THREE.MeshStandardMaterial({ color: 0x7a705f, roughness: 1, polygonOffset: true, polygonOffsetUnits: -2 });
  mats.sign = new THREE.MeshStandardMaterial({ map: letters.map, transparent: true, alphaTest: 0.01, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const plan = layoutOpenings(spec, index);
  const store = buildRowStore(spec, mats, letters.cell, -0.3, () => -0.02, plan);
  if (ask.has('far')) store.setFar?.(true);
  scene.add(store.group);
  store.group.traverse((o) => { if (o instanceof THREE.Mesh) triangles += count(o.geometry); });
  for (const o of store.ornaments) {
    if (o.shape === 'lantern' || o.shape === 'street lamp') continue;
    const g = ornamentShapes(o.shape)[ask.has('far') ? 1 : 0];
    if (!g) continue;
    const mesh = new THREE.Mesh(g, stone);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(o.at);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    triangles += count(g);
  }
  const pane = new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.5 });
  for (const o of plan) {
    const shape = new THREE.Shape();
    shape.moveTo(-o.w / 2, o.y0);
    shape.lineTo(o.w / 2, o.y0);
    shape.lineTo(o.w / 2, o.y1 - o.rise);
    if (o.rise) {
      const r = ((o.w / 2) ** 2 + o.rise ** 2) / (2 * o.rise);
      const a = Math.asin(Math.min(1, (r - o.rise) / r));
      shape.absarc(0, o.y1 - r, r, a, Math.PI - a, false);
    }
    shape.lineTo(-o.w / 2, o.y1 - o.rise);
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), pane);
    // Along the wall u runs to the right as seen from outside.
    mesh.position.set(o.frame.x + o.frame.nz * o.u + o.frame.nx * 0.02, 0, o.frame.z - o.frame.nx * o.u + o.frame.nz * 0.02);
    mesh.rotation.y = Math.atan2(o.frame.nx, o.frame.nz);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const [u0, v0, u1, v1] = (ask.get('box') ?? '-0.02,0,1.02,0.75').split(',').map(Number);
  view = [(u0 - 0.5) * spec.w, v0 * spec.w, (u1 - 0.5) * spec.w, v1 * spec.w];
  middle = plan.find((q) => q.wall === 'front')!.frame.z + (frontLayout(spec).reveal ?? 0);
}
const [x0, y0, x1, y1] = view;
const [w, h] = [px, Math.round((px * (y1 - y0)) / (x1 - x0))];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(w, h);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const long = Math.max(x1 - x0, y1 - y0);
const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
sun.target.position.set(cx, cy, middle);
sun.position.set(cx - long * 0.7, cy + long * 1.1, middle + long * 0.9);
Object.assign(sun.shadow.camera, { left: -long, right: long, top: long, bottom: -long, near: 0.1, far: long * 4 });
sun.shadow.camera.updateProjectionMatrix();
// From the photograph's own side of the street, a little below the middle, as one looks up at it.
const tall = Number(ask.get('eye') ?? 0);
const away = 40;
// `turn`: degrees round the building against the clock seen from above, for its other sides.
const turn = (Number(ask.get('turn') ?? 0) * Math.PI) / 180;
const camera = new THREE.PerspectiveCamera((Math.atan((y1 - y0) / 2 / away) * 360) / Math.PI, w / h, 1, 200);
camera.position.set(cx + Math.sin(turn) * away, cy - tall, middle + Math.cos(turn) * away);
camera.lookAt(cx, cy, middle);
renderer.render(scene, camera);
(window as unknown as { __front: number }).__front = triangles || 1;
