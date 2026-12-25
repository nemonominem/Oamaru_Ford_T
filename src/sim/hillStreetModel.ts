import * as THREE from 'three';
import { SNOW, SnowPaint, countryGroundHeight } from './countryside';
import { LeafClump, buildGardenPlan, clumpHeart, scatter } from './hillGardens';
import { HILL_STREET, HILL_VILLAS, HillVilla, VILLA_DEPTHS } from './hillStreet';
import { FLOOR_ABOVE_FRONT_M, VillaGround, VillaPart, VillaRole, villaChimneys, villaParts } from './hillVillas';
import type { P3 } from './houseSolids';
import type { Chimney } from './render/chimneySmoke';

// U-071: draws the hill street. Data in hillStreet.ts, shapes in hillVillas.ts and hillGardens.ts; here only meshes.
// One villa is six meshes (boards, iron, glass, curtains, painted timber and masonry, fine parts), so four villas cost about 24 draw calls and
// one out of view costs nothing. Fine parts are left out beyond FINE_PARTS_M, where they are under a pixel or two.

type Track = <T extends { dispose: () => void }>(item: T) => T;

const FINE_PARTS_M = 55;
/** Beyond this the hedges and shrubs are drawn with a third of their leaf cards, each larger, and beds and flowers are left out. */
const GARDEN_M = 60;
const FAR_LEAVES = { every: 3, scale: 1.6 } as const;
/** Flowers from mid November to the end of March (day of the year). */
const FLOWERS = { from: 319, to: 90 } as const;
/** Pitch of the weatherboards and of the iron's corrugations as drawn. Real iron is 0.076 m; at that it only shimmers. */
const BOARD_M = 0.19;
const CORRUGATION_M = 0.115;
/** Colours that are the same for every villa. */
const COMMON: Record<'glass' | 'brick' | 'pot' | 'stone' | 'deck' | 'curtain', number> = {
  glass: 0x1d2529,
  brick: 0x8d5b45,
  pot: 0xb5623c,
  stone: 0x8c8676,
  deck: 0x7d776a,
  curtain: 0xc9c6b8,
};

/** Light and dark down one weatherboard (its shadow line at the bottom), and across one corrugation of the iron. */
const boardTone = (t: number): number => (t < 0.09 ? 0.5 : t < 0.16 ? 0.8 : 0.93 + 0.07 * t);
const ironTone = (t: number): number => 0.86 + 0.14 * Math.cos(t * Math.PI * 2);

/**
 * The street's one picture, made of numbers (no canvas, so the tests can build it). Three uses share it, because the number of
 * pictures a view may hold is budgeted (tools/visual/budget-baseline.json):
 *   up and down   one weatherboard: walls read it at u 0, where the iron's tone is 1
 *   across        one corrugation: roofs read it at v IRON_V, on the plain part of the board
 *   see-through   a sprig of leaves with holes between them: only the leaf cards look at it, walls and roofs are solid
 */
const IRON_V = 0.7;
function streetTexture(track: Track): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const g = Math.round(255 * boardTone((y + 0.5) / n) * ironTone(x / n));
      data.set([g, g, g, 0], (y * n + x) * 4);
    }
  }
  const rand = scatter(5501);
  for (let leaf = 0; leaf < 34; leaf++) {
    const a = rand() * Math.PI * 2;
    const reach = Math.sqrt(rand()) * 0.36 * n;
    const [cx, cy] = [n / 2 + Math.cos(a) * reach, n / 2 + Math.sin(a) * reach];
    const turn = a + (rand() - 0.5) * 1.4;
    const [long, wide] = [7 + rand() * 4, 2.4 + rand() * 1.4];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [dx, dy] = [x - cx, y - cy];
        const p = (dx * Math.cos(turn) + dy * Math.sin(turn)) / long;
        const q = (-dx * Math.sin(turn) + dy * Math.cos(turn)) / (wide * (1 - 0.5 * Math.max(0, p)));
        if (p * p + q * q <= 1) data[(y * n + x) * 4 + 3] = 255;
      }
    }
  }
  const tex = track(new THREE.DataTexture(data, n, n, THREE.RGBAFormat));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // No anisotropy: far away the lines should melt into their mean, not shimmer.
  tex.needsUpdate = true;
  return tex;
}

/** Triangles gathered for one mesh. */
class Batch {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colours: number[] = [];
  private readonly c = new THREE.Color();
  /** `lines`: how the surface's lines run: 'boards' level along a wall, 'iron' down a slope. */
  add(tris: readonly P3[], dx: number, dy: number, dz: number, colour?: number, lines?: 'boards' | 'iron', colourAt?: (x: number, z: number) => number): void {
    if (colour !== undefined) this.c.set(colour);
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(n[0], n[1], n[2]);
      if (len < 1e-9) continue;
      const flat = Math.hypot(n[0], n[2]) || 1;
      for (const p of [a, b, c]) {
        this.positions.push(p[0] + dx, p[1] + dy, p[2] + dz);
        this.normals.push(n[0] / len, n[1] / len, n[2] / len);
        if (colourAt) this.c.set(colourAt(p[0], p[2]));
        if (colour !== undefined) this.colours.push(this.c.r, this.c.g, this.c.b);
        if (lines === 'boards') this.uvs.push(0, p[1] / BOARD_M);
        // Corrugations are counted along the level line of the slope.
        else if (lines === 'iron') this.uvs.push((p[0] * n[2] - p[2] * n[0]) / flat / CORRUGATION_M, IRON_V);
      }
    }
  }
  mesh(track: Track, material: THREE.Material, name: string): THREE.Mesh {
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    if (this.uvs.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (this.colours.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Main floor of a villa, m above datum: a fixed height over the ground at its front steps. */
export function villaFloorY(v: HillVilla): number {
  return countryGroundHeight(v.x, HILL_STREET.frontWallZ + VILLA_DEPTHS.verandah) + FLOOR_ABOVE_FRONT_M;
}

/** Lowest ground under a villa's front and under all of it, below its main floor. */
export function villaGround(v: HillVilla): VillaGround {
  const f = HILL_STREET.frontWallZ;
  const D = VILLA_DEPTHS;
  const floor = villaFloorY(v);
  let front = Infinity;
  let back = Infinity;
  for (let i = 0; i <= 4; i++) {
    const x = v.x + (i / 4 - 0.5) * v.w;
    for (const z of [f, f + D.verandah, f + D.verandah + D.bay]) front = Math.min(front, countryGroundHeight(x, z) - floor);
    for (const z of [f - D.body, f - D.body - D.backVerandah]) back = Math.min(back, countryGroundHeight(x, z) - floor);
  }
  return { front, back };
}

const colourOf = (v: HillVilla, role: VillaRole): number => {
  switch (role) {
    case 'wall': case 'roof': case 'trim': case 'accent': case 'frieze': case 'door':
      return v.paint[role];
    default:
      return COMMON[role];
  }
};

/**
 * The clumps' leaf cards as one instanced mesh. The material is made like the town's cabbage-tree cards (picture, colour per card,
 * see-through, both sides), so it needs no shader of its own (tools/visual/budget-baseline.json).
 */
function leafCards(clumps: readonly LeafClump[], geo: THREE.BufferGeometry, material: THREE.Material, far: boolean): THREE.InstancedMesh {
  const rand = scatter(8123);
  const places: { matrix: THREE.Matrix4; colour: THREE.Color }[] = [];
  const dummy = new THREE.Object3D();
  const n = new THREE.Vector3();
  for (const k of clumps) {
    for (let i = 0; i < k.cards; i++) {
      // Points spread evenly over the clump, most of them near its surface. The lowest part is left open.
      const v = 1 - ((i + 0.5) / k.cards) * 1.75;
      const a = i * 2.39996 + rand() * 0.5;
      const q = Math.sqrt(Math.max(0, 1 - v * v));
      const depth = 0.62 + 0.4 * rand();
      n.set(q * Math.cos(a), v, q * Math.sin(a));
      const turn = [(rand() - 0.5) * 2.4, (rand() - 0.3) * 1.8, (rand() - 0.5) * 2.4, rand() * Math.PI * 2, 0.8 + rand() * 0.45, 0.85 + rand() * 0.3];
      if (far && i % FAR_LEAVES.every) continue;
      // Each card looks outward, a little up and a little aside, turned any way about that.
      dummy.position.set(k.x + n.x * k.rx * depth, k.y + n.y * k.ry * depth, k.z + n.z * k.rz * depth);
      dummy.lookAt(dummy.position.x + n.x + turn[0], dummy.position.y + n.y + turn[1], dummy.position.z + n.z + turn[2]);
      dummy.rotateZ(turn[3]);
      dummy.scale.setScalar(k.cardM * turn[4] * (far ? FAR_LEAVES.scale : 1));
      dummy.updateMatrix();
      // Darker inside and underneath: the light the clump keeps from itself.
      const shade = (0.55 + 0.3 * (v + 0.75)) * (0.62 + (0.55 * (depth - 0.62)) / 0.4) * turn[5];
      places.push({ matrix: dummy.matrix.clone(), colour: new THREE.Color(k.colour).multiplyScalar(shade) });
    }
  }
  const inst = new THREE.InstancedMesh(geo, material, places.length);
  inst.name = far ? 'hill-street-leaves-far' : 'hill-street-leaves';
  places.forEach((p, i) => {
    inst.setMatrixAt(i, p.matrix);
    inst.setColorAt(i, p.colour);
  });
  inst.receiveShadow = true;
  inst.computeBoundingSphere();
  return inst;
}

/** One thing up close and another from `fromM` on, by the distance to a middle point. Both are built in world places. */
function byDistance(name: string, middle: P3, near: THREE.Object3D, far: THREE.Object3D, fromM: number): THREE.LOD {
  const lod = new THREE.LOD();
  lod.name = name;
  lod.position.set(...middle);
  for (const o of [near, far]) o.position.set(-middle[0], -middle[1], -middle[2]);
  lod.addLevel(near, 0);
  lod.addLevel(far, fromM, 0.05);
  return lod;
}

export interface HillStreet {
  group: THREE.Group;
  chimneys: Chimney[];
  /** Snow on the roofs (0 to 1, as the countryside's), lamps behind the curtains (0 to 1), and flowers by the time of year. */
  setAtmosphere: (snowCover: number, windows: number, dayOfYear: number) => void;
}

export function buildHillStreet(track: Track): HillStreet {
  const group = new THREE.Group();
  group.name = 'hill-street';
  const snow = new SnowPaint();
  const sheet = streetTexture(track);
  const paintMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  const glassMat = track(new THREE.MeshStandardMaterial({ color: COMMON.glass, roughness: 0.18, metalness: 0.1 }));
  // Lace in the lower sashes: a kerosene lamp or gaslight behind it after dark.
  const curtainMat = track(new THREE.MeshStandardMaterial({ color: COMMON.curtain, roughness: 1, emissive: 0xffb765, emissiveIntensity: 0 }));
  const chimneys: Chimney[] = [];

  for (const v of HILL_VILLAS) {
    const floor = villaFloorY(v);
    const f = HILL_STREET.frontWallZ;
    const parts: VillaPart[] = villaParts(v, villaGround(v));
    const [wall, roof, glass, curtain, solid, fine] = [new Batch(), new Batch(), new Batch(), new Batch(), new Batch(), new Batch()];
    for (const p of parts) {
      if (p.role === 'wall') wall.add(p.tris, v.x, floor, f, undefined, 'boards');
      else if (p.role === 'roof') roof.add(p.tris, v.x, floor, f, undefined, 'iron');
      else if (p.role === 'glass') glass.add(p.tris, v.x, floor, f);
      else if (p.role === 'curtain') curtain.add(p.tris, v.x, floor, f);
      else (p.fine ? fine : solid).add(p.tris, v.x, floor, f, colourOf(v, p.role));
    }
    const villa = new THREE.Group();
    villa.name = `hill-villa-${v.id}`;
    const wallMesh = wall.mesh(track, track(new THREE.MeshStandardMaterial({ color: v.paint.wall, map: sheet, roughness: 0.88 })), `hill-villa-${v.id}-boards`);
    const roofMesh = roof.mesh(track, track(new THREE.MeshStandardMaterial({ color: v.paint.roof, map: sheet, roughness: 0.85 })), `hill-villa-${v.id}-iron`);
    const solidMesh = solid.mesh(track, paintMat, `hill-villa-${v.id}-timber`);
    for (const m of [wallMesh, roofMesh, solidMesh]) m.castShadow = true;
    snow.paint(roofMesh, SNOW.roof);
    const lod = byDistance(`hill-villa-${v.id}-fine`, [v.x, floor, f], fine.mesh(track, paintMat, `hill-villa-${v.id}-fine-parts`), new THREE.Group(), FINE_PARTS_M);
    villa.add(wallMesh, roofMesh, glass.mesh(track, glassMat, `hill-villa-${v.id}-glass`), curtain.mesh(track, curtainMat, `hill-villa-${v.id}-curtains`), solidMesh, lod);
    group.add(villa);
    villaChimneys(v).forEach((c, flue) => chimneys.push({ building: 'HILL VILLA', flue, x: v.x + c.x, y: floor + c.top + 0.4, z: f + c.z }));
  }

  const plan = buildGardenPlan(countryGroundHeight);
  const layers = { fence: new Batch(), green: new Batch(), bloom: new Batch(), lawn: new Batch() };
  for (const p of plan.parts) layers[p.layer].add(p.tris, 0, 0, 0, p.colour, undefined, p.colourAt);
  const fence = layers.fence.mesh(track, paintMat, 'hill-street-fences');
  fence.castShadow = true;
  const green = layers.green.mesh(track, paintMat, 'hill-street-strap-leaves');
  const bloom = layers.bloom.mesh(track, paintMat, 'hill-street-blooms');
  const lawn = layers.lawn.mesh(track, paintMat, 'hill-street-lawns');
  group.add(lawn);
  // One pass: three.js draws a see-through two-sided material twice, with two shader programs. Depth and alphaTest sort these cards.
  const leafMat = track(new THREE.MeshStandardMaterial({ map: sheet, transparent: true, forceSinglePass: true, alphaTest: 0.4, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
  // A dark heart in every clump: it throws the clump's shadow and closes the gaps, and the cards need no shadow pass of their own.
  const hearts = new Batch();
  for (const k of plan.clumps) hearts.add(clumpHeart(k), 0, 0, 0, new THREE.Color(k.colour).multiplyScalar(0.42).getHex());
  const heartMesh = hearts.mesh(track, paintMat, 'hill-street-clump-hearts');
  heartMesh.castShadow = true;
  group.add(heartMesh);
  const near = new THREE.Group();
  const card = track(new THREE.PlaneGeometry(1, 1));
  near.add(leafCards(plan.clumps, card, leafMat, false), green, bloom);
  // In a group of its own: tileInstances() may put tiles in the mesh's place.
  const far = new THREE.Group();
  far.add(leafCards(plan.clumps, card, leafMat, true));
  group.add(fence, byDistance('hill-street-gardens', [HILL_STREET.minX + HILL_STREET.plotW * 2, villaFloorY(HILL_VILLAS[1]), HILL_STREET.frontWallZ], near, far, GARDEN_M));
  return {
    group,
    chimneys,
    setAtmosphere: (snowCover, windows, dayOfYear) => {
      snow.set(snowCover);
      curtainMat.emissiveIntensity = windows * 0.62;
      lawn.visible = snowCover < 0.15;
      bloom.visible = snowCover < 0.25 && (dayOfYear >= FLOWERS.from || dayOfYear <= FLOWERS.to);
    },
  };
}
