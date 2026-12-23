import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KEEPER_HUT } from './railway';

/**
 * C-026: the crossing keeper's hut on Thames Street. That a keeper worked the crossing is documented (H-014); no
 * photograph or description of the hut has been found, so this is a plain railway shelter of the time, unlabelled:
 * weatherboards on a timber base, a corrugated iron gable, a stove pipe, one window up the line and one down it.
 * Local +x faces away from the road, the door opens on the road side. Origin on the ground.
 */
export function buildKeeperHut(track: <T extends { dispose: () => void }>(item: T) => T): THREE.Group {
  const hut = new THREE.Group();
  hut.name = 'crossing-keeper-hut';
  const paint = track(new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.9 }));
  const trim = track(new THREE.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.88 }));
  const iron = track(new THREE.MeshStandardMaterial({ color: 0x7c7f7c, roughness: 0.6, metalness: 0.45 }));
  const dark = track(new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 0.7 }));
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hut.add(mesh);
    return mesh;
  };
  const W = KEEPER_HUT.half * 2 - 0.16;
  const EAVES = 2.05;
  const RIDGE = 2.65;
  box(W + 0.1, 0.42, W + 0.1, trim, 0, 0, 0);

  // Lapped boards: one mesh, each course a thin wedge standing proud of the one above it.
  const course = 0.17;
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const h = W / 2;
  for (let y = 0.2; y < EAVES - 0.01; y += course) {
    const y1 = Math.min(EAVES, y + course);
    const o = h + 0.022;
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      quad([ax * o, y, az * o], [bx * o, y, bz * o], [bx * h, y1, bz * h], [ax * h, y1, az * h]);
      quad([ax * h, y, az * h], [bx * h, y, bz * h], [bx * o, y, bz * o], [ax * o, y, az * o]);
    }
  }
  // Gable ends (the ridge runs along the railway, x).
  for (const s of [-1, 1]) {
    const a = [s * h, EAVES, s * h];
    const b = [s * h, EAVES, -s * h];
    pos.push(...a, ...b, s * h, RIDGE, 0);
  }
  const walls = track(new THREE.BufferGeometry());
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  walls.computeVertexNormals();
  const wallMesh = new THREE.Mesh(walls, paint);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  hut.add(wallMesh);
  for (const [cx, cz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    box(0.09, EAVES - 0.2, 0.09, trim, cx * (h + 0.01), (EAVES + 0.2) / 2, cz * (h + 0.01));
  }

  // Corrugated iron: a real wave across each slope, so it reads as iron at walking distance.
  const run = h + 0.2;
  const slope = Math.hypot(run, (RIDGE - EAVES) * (run / h));
  const pitch = Math.atan2(RIDGE - EAVES, h);
  const sheet = track(new THREE.PlaneGeometry(W + 0.4, slope, 96, 1));
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.0762) * Math.PI * 2) * 0.011);
  sheet.computeVertexNormals();
  iron.side = THREE.DoubleSide;
  for (const s of [-1, 1]) {
    const roof = new THREE.Mesh(sheet, iron);
    roof.rotation.order = 'YXZ';
    roof.rotation.set(-Math.PI / 2 + pitch, s > 0 ? 0 : Math.PI, 0);
    roof.position.set(0, RIDGE + 0.03 - (Math.sin(pitch) * slope) / 2, (s * Math.cos(pitch) * slope) / 2);
    roof.castShadow = true;
    hut.add(roof);
  }
  box(W + 0.42, 0.04, 0.2, iron, 0, RIDGE + 0.045, 0);
  const pipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8)), dark);
  pipe.position.set(0.5, RIDGE + 0.2, -0.35);
  const cowl = new THREE.Mesh(track(new THREE.ConeGeometry(0.12, 0.12, 8)), dark);
  cowl.position.set(0.5, RIDGE + 0.74, -0.35);
  hut.add(pipe, cowl);

  // Door on the road side, standing open on the dark inside; a step; a window on each of the two track sides.
  box(0.03, 1.72, 0.7, dark, -h - 0.02, 1.08, 0.2);
  for (const z of [-0.19, 0.59]) box(0.06, 1.8, 0.07, trim, -h - 0.03, 1.1, z);
  box(0.06, 0.08, 0.85, trim, -h - 0.03, 1.99, 0.2);
  const door = box(0.04, 1.7, 0.68, trim, -h - 0.33, 1.08, 0.66);
  door.rotation.y = Math.PI / 2 - 0.25;
  box(0.34, 0.16, 0.8, trim, -h - 0.2, 0.1, 0.2);
  for (const s of [-1, 1]) {
    box(0.62, 0.62, 0.03, dark, 0.1, 1.4, s * (h + 0.02));
    box(0.7, 0.06, 0.07, trim, 0.1, 1.07, s * (h + 0.03));
    box(0.7, 0.06, 0.06, trim, 0.1, 1.73, s * (h + 0.03));
    for (const x of [-0.24, 0.1, 0.44]) box(0.035, 0.62, 0.05, trim, x, 1.4, s * (h + 0.03));
  }
  // One mesh per material: four draw calls instead of thirty-odd.
  hut.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const child of hut.children as THREE.Mesh[]) {
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geo.deleteAttribute('uv');
    geo.applyMatrix4(child.matrixWorld);
    const mat = child.material as THREE.Material;
    parts.set(mat, [...(parts.get(mat) ?? []), geo]);
  }
  hut.clear();
  for (const [mat, geos] of parts) {
    const mesh = new THREE.Mesh(track(mergeGeometries(geos)), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hut.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  return hut;
}
