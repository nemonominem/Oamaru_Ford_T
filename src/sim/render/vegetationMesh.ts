import * as THREE from 'three';
import { buildWireFence, plotFencePosts, wirePieces } from '../boundaryFence';
import { FOLIAGE_ATLAS, FOLIAGE_CELLS } from '../foliageCells';
import {
  CROWN_DENSITY,
  PLANTED_PLOTS,
  PLANT_KINDS,
  SHADE,
  STREET_TREES,
  TREE_GUARD,
  allPlants,
  cardExtent,
  crownShade,
  inShadowBox,
  layPatch,
  leafState,
  pictureOf,
  shadeStrength,
  verandahShade,
  type LeafState,
  type Plant,
  type PlantKindId,
  type PlantedPlot,
  type ShadePatch,
  type ShadowBox,
  type SunDirection,
  type VerandahRoof,
} from '../vegetation';
import { DRAW_RULES } from './drawBudget';

/**
 * Draws what vegetation.ts lists (docs/TECHNICAL.md §4.5). Each site has, for each kind on it, one instanced mesh of cards and one
 * hidden shape that only the shadow map sees. All pictures are in one atlas under one material. Shade beyond the shadow map is one
 * mesh of soft patches a tile. Nothing here decides where a tree stands or when it is bare.
 */
type Track = <T extends { dispose: () => void }>(item: T) => T;
const STATES: readonly LeafState[] = ['leaf', 'autumn', 'bare'];

/** A card whose trunk is nearer to the camera than this share of its height is not drawn: the camera would look out of its leaves. */
const TOO_NEAR = 0.5;
/** Turns a card about its foot to face the camera, in the shader: the matrices stay still, so a site out of view costs nothing. */
const faceTheCamera: THREE.Material['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <beginnormal_vertex>',
      /* glsl */ `vec2 toEye = cameraPosition.xz - (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      float eyeM = length(toEye);
      toEye = eyeM > 1e-3 ? toEye / eyeM : vec2(0.0, 1.0);
      #include <beginnormal_vertex>
      objectNormal = vec3(toEye.x, 0.0, toEye.y);`,
    )
    .replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      transformed = vec3(position.x * toEye.y, position.y, -position.x * toEye.x) * step(${TOO_NEAR} * length(instanceMatrix[1].xyz), eyeM);`,
    );
};

/** u and v of a point of the atlas given in pixels from its top left. */
const uvAt = (x: number, y: number): [number, number] => [x / FOLIAGE_ATLAS.width, 1 - y / FOLIAGE_ATLAS.height];

/** The card of a kind one metre tall. The front faces +z before the shader turns it. */
export function cardGeometry(kind: PlantKindId, state: LeafState): THREE.BufferGeometry {
  const e = cardExtent(kind, state);
  const c = FOLIAGE_CELLS[pictureOf(kind, state)];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([e.left, e.bottom, 0, e.right, e.bottom, 0, e.right, e.top, 0, e.left, e.top, 0], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...uvAt(c.x, c.y + c.h), ...uvAt(c.x + c.w, c.y + c.h), ...uvAt(c.x + c.w, c.y), ...uvAt(c.x, c.y)], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  // The card may turn any way about its foot.
  const reach = Math.max(-e.left, e.right);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (e.top + e.bottom) / 2, 0), Math.hypot(reach, (e.top - e.bottom) / 2));
  return geo;
}

/** Reach of the crown on its way round, as shares of its half width: uneven, so its shadow is that of leaves and not of a nut. */
const CROWN_LOBES = [1, 0.84, 1.05, 0.9, 1.02, 0.8, 1.04, 0.88];
const CROWN_SIDES = CROWN_LOBES.length;
/** What throws the shadow of a kind one metre tall: a three-sided trunk and a crown, both closed. Bare trees keep the trunk. */
export function shadowGeometry(kind: PlantKindId, state: LeafState): THREE.BufferGeometry {
  const { crown, trunkM, heightM } = PLANT_KINDS[kind];
  const pos: number[] = [];
  const index: number[] = [];
  const ring = (sides: number, r: number, y: number, lobe: (i: number) => number = () => 1) => {
    const first = pos.length / 3;
    for (let i = 0; i < sides; i++) pos.push(Math.cos((i / sides) * 2 * Math.PI) * r * lobe(i), y, Math.sin((i / sides) * 2 * Math.PI) * r * lobe(i));
    return first;
  };
  const point = (y: number) => pos.push(0, y, 0) / 3 - 1;
  const join = (sides: number, a: number, b: number) => {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      index.push(a + i, b + i, a + j, a + j, b + i, b + j);
    }
  };
  const bareTop = CROWN_DENSITY[state] < 0.5;
  if (trunkM > 0) {
    const r = trunkM / ((heightM[0] + heightM[1]) / 2);
    const top = bareTop ? crown.to : (crown.from + crown.to) / 2;
    join(3, ring(3, r, 0), ring(3, bareTop ? r * 0.3 : r, top));
  }
  if (!bareTop) {
    const h = crown.to - crown.from;
    const low = ring(CROWN_SIDES, crown.halfWidth, crown.from + h * 0.3, (i) => CROWN_LOBES[i]);
    const high = ring(CROWN_SIDES, crown.halfWidth * 0.82, crown.from + h * 0.72, (i) => CROWN_LOBES[(i + 3) % CROWN_SIDES]);
    const foot = point(crown.from);
    const tip = point(crown.to);
    join(CROWN_SIDES, low, high);
    for (let i = 0; i < CROWN_SIDES; i++) {
      const j = (i + 1) % CROWN_SIDES;
      index.push(foot, low + i, low + j, tip, high + j, high + i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.setDrawRange(0, 0); // not drawn; opened for the shadow map alone (drawInShadowOnly)
  return geo;
}

function drawInShadowOnly(mesh: THREE.Mesh): void {
  mesh.castShadow = true;
  mesh.onBeforeShadow = (_r, _o, _c, _s, geo) => geo.setDrawRange(0, Infinity);
  mesh.onAfterShadow = (_r, _o, _c, _s, geo) => geo.setDrawRange(0, 0);
}

type P3 = [number, number, number];
/** Flat faces, each seen from the side its corners run anticlockwise. */
class Faces {
  readonly pos: number[] = [];
  quad(a: P3, b: P3, c: P3, d: P3): void {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  /** A square timber from a to b, without its ends unless `cap`. */
  timber(a: P3, b: P3, half: number, cap = false): void {
    const at = ([x, y, z]: P3, u: number, v: number): P3 => [x + u * half, y, z + v * half];
    const ring = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
    ring.forEach(([u, v], i) => {
      const [p, q] = ring[(i + 1) % 4];
      this.quad(at(a, u, v), at(a, p, q), at(b, p, q), at(b, u, v));
    });
    if (cap) this.quad(at(b, 1, 1), at(b, 1, -1), at(b, -1, -1), at(b, -1, 1));
  }
  /** A board on edge from a to b (its middle line), `half` tall either way: seen from both sides, no thickness. */
  board(a: P3, b: P3, half: number): void {
    const [a0, a1, b0, b1]: P3[] = [[a[0], a[1] - half, a[2]], [a[0], a[1] + half, a[2]], [b[0], b[1] - half, b[2]], [b[0], b[1] + half, b[2]]];
    this.quad(a0, b0, b1, a1);
    this.quad(b0, a0, a1, b1);
  }
  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.computeVertexNormals();
    return geo;
  }
}

/** The white guard round a street tree: four battens leaning in, two rows of rails. */
export function guardGeometry(): THREE.BufferGeometry {
  const g = TREE_GUARD;
  const f = new Faces();
  const halfAt = (y: number) => g.baseHalf + ((g.topHalf - g.baseHalf) * y) / g.heightM;
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  for (const [u, v] of corners) f.timber([u * halfAt(-0.12), -0.12, v * halfAt(-0.12)], [u * g.topHalf, g.heightM, v * g.topHalf], g.battenM / 2, true);
  for (const y of g.railsAt) {
    const h = halfAt(y) + g.battenM / 2;
    corners.forEach(([u, v], i) => {
      const [p, q] = corners[(i + 1) % 4];
      f.board([u * h, y, v * h], [p * h, y, q * h], g.railM / 2);
    });
  }
  return f.geometry();
}

/** A white post-and-rail fence round a plot, as one piece. */
function whiteRail(plot: PlantedPlot, ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const f = new Faces();
  const posts = plotFencePosts(plot).map((p): P3 => [p.x, ground(p.x, p.z), p.z]);
  for (const [x, y, z] of posts.slice(0, -1)) f.timber([x, y - 0.15, z], [x, y + 1.05, z], 0.05, true);
  // Rails run straight past every post they would miss by no more than 2 cm, as the wires do.
  for (const [from, to] of wirePieces(posts.map(([x, y, z]) => ({ x, y, z })), () => true)) {
    const [a, b] = [posts[from], posts[to]];
    for (const h of [0.5, 0.94]) f.board([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.05);
  }
  return f.geometry();
}

interface ShadeSource {
  /** Its patch for a sun, null when it throws none. */
  patch(sun: SunDirection): ShadePatch | null;
  soft: boolean;
  y: number;
  sheds?: PlantKindId;
}
interface ShadeTile {
  mesh: THREE.Mesh;
  sources: ShadeSource[];
  patches: (ShadePatch | null)[];
}

export interface Vegetation {
  group: THREE.Group;
  shade: THREE.Group;
  /** Leaf, shade and season for this frame. `box` null: no shadow map, so every patch is drawn. */
  update(dayOfYear: number, sun: SunDirection, sunlight: number, box: ShadowBox | null): void;
  setSnow(tint: THREE.Color, amount: number): void;
  /** For the checks: what is drawn as shade just now. */
  stats(): { plants: number; patches: number; patchesDrawn: number; darkness: number };
}

export function buildVegetation(opts: {
  track: Track;
  atlas: THREE.Texture;
  whitePaint: THREE.Material;
  timber: THREE.Material;
  roofs: readonly VerandahRoof[];
  ground: (x: number, z: number) => number;
}): Vegetation {
  const { track, ground } = opts;
  const group = new THREE.Group();
  group.name = 'vegetation';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const cardMat = track(new THREE.MeshStandardMaterial({ map: opts.atlas, roughness: 0.92, metalness: 0, alphaTest: 0.4 }));
  cardMat.onBeforeCompile = faceTheCamera;
  cardMat.name = 'foliage-cards';

  // ---- plants: one card mesh and one shadow shape for each kind on each site
  const plants = allPlants();
  const once = (make: typeof cardGeometry) => {
    const made = new Map<string, THREE.BufferGeometry>();
    return (kind: PlantKindId, state: LeafState) => {
      const key = `${kind}:${state}`;
      let geo = made.get(key);
      if (!geo) made.set(key, (geo = track(make(kind, state))));
      return geo;
    };
  };
  const card = once(cardGeometry);
  const shadow = once(shadowGeometry);
  const seasonal: { mesh: THREE.InstancedMesh; kind: PlantKindId; shape: typeof card }[] = [];
  const bySite = new Map<string, Plant[]>();
  for (const p of plants) {
    const key = `${p.site}/${p.kind}`;
    const list = bySite.get(key);
    if (list) list.push(p);
    else bySite.set(key, [p]);
  }
  for (const [key, list] of bySite) {
    const { kind } = list[0];
    const cards = new THREE.InstancedMesh(card(kind, 'leaf'), cardMat, list.length);
    const caster = new THREE.InstancedMesh(shadow(kind, 'leaf'), opts.timber, list.length);
    cards.name = `plants ${key}`;
    caster.name = `plant shadows ${key}`;
    list.forEach((p, i) => {
      dummy.position.set(p.x, ground(p.x, p.z), p.z);
      dummy.scale.setScalar(p.heightM);
      dummy.updateMatrix();
      cards.setMatrixAt(i, dummy.matrix);
      caster.setMatrixAt(i, dummy.matrix);
      const k = Math.sin(p.x * 3.7 + p.z * 1.9);
      cards.setColorAt(i, tint.setRGB(0.93 + 0.05 * k, 0.94 + 0.03 * k, 0.9 - 0.03 * k));
    });
    drawInShadowOnly(caster);
    for (const mesh of [cards, caster]) {
      mesh.computeBoundingSphere();
      group.add(mesh);
      if ((mesh.geometry.index!.count / 3) * list.length >= DRAW_RULES.instanceMinTriangles) throw new Error(`${mesh.name}: large enough to be cut into tiles, which would lose its seasons; split the site`);
    }
    if (STATES.some((s) => pictureOf(kind, s) !== pictureOf(kind, 'leaf')))
      seasonal.push({ mesh: cards, kind, shape: card }, { mesh: caster, kind, shape: shadow });
  }

  // ---- guards and fences
  const guardGeo = track(guardGeometry());
  for (const site of new Set(STREET_TREES.map((t) => t.site))) {
    const trees = STREET_TREES.filter((t) => t.site === site);
    const guards = new THREE.InstancedMesh(guardGeo, opts.whitePaint, trees.length);
    guards.name = `tree guards ${site}`;
    trees.forEach((t, i) => {
      const h = TREE_GUARD.baseHalf;
      dummy.position.set(t.x, Math.min(ground(t.x - h, t.z - h), ground(t.x + h, t.z - h), ground(t.x - h, t.z + h), ground(t.x + h, t.z + h)), t.z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      guards.setMatrixAt(i, dummy.matrix);
    });
    guards.castShadow = true;
    guards.computeBoundingSphere();
    group.add(guards);
  }
  for (const plot of PLANTED_PLOTS) {
    const fence = plot.fence === 'white-rail' ? new THREE.Mesh(track(whiteRail(plot, ground)), opts.whitePaint) : buildWireFence(track, plotFencePosts(plot));
    fence.name = `fence ${plot.id}`;
    if (fence instanceof THREE.Mesh) fence.castShadow = true;
    group.add(fence);
  }

  // ---- shade beyond the shadow map
  const shade = new THREE.Group();
  shade.name = 'shade';
  const shadeMat = track(new THREE.MeshBasicMaterial({
      map: opts.atlas,
      color: new THREE.Color().setRGB(...SHADE.tint, THREE.SRGBColorSpace),
      // Multiplies what is there, so shade is as blue on the pale road as the shadow map's and never lightens dark grass.
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
  const cell = FOLIAGE_CELLS.shade;
  /** Corner order of layPatch: far left, far right, near right, near left. A hard-edged patch uses the even middle of the disc. */
  const patchUv = (soft: boolean): number[] => {
    const r = soft ? cell.w / 2 : cell.w * 0.12;
    const [cx, cy] = [cell.x + cell.w / 2, cell.y + cell.h / 2];
    return ([[-r, -r], [r, -r], [r, r], [-r, r]] as const).flatMap(([x, y]) => uvAt(cx + x, cy + y));
  };
  const tiles = new Map<string, ShadeTile>();
  const addSource = (x: number, z: number, source: ShadeSource) => {
    const key = `${Math.floor(x / DRAW_RULES.instanceTileM)},${Math.floor(z / DRAW_RULES.instanceTileM)}`;
    let tile = tiles.get(key);
    if (!tile) tiles.set(key, (tile = { mesh: new THREE.Mesh(track(new THREE.BufferGeometry()), shadeMat), sources: [], patches: [] }));
    tile.sources.push(source);
  };
  for (const p of plants) addSource(p.x, p.z, { patch: (sun) => crownShade(p, sun), soft: true, y: ground(p.x, p.z), sheds: p.kind });
  for (const r of opts.roofs) addSource(r.x, r.z, { patch: (sun) => verandahShade(r, sun), soft: false, y: ground(r.x + r.outX, r.z + r.outZ) });
  for (const [key, tile] of tiles) {
    const n = tile.sources.length;
    const { geometry } = tile.mesh;
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 12), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(tile.sources.flatMap((s) => patchUv(s.soft)), 2));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(n * 6), 1));
    geometry.setDrawRange(0, 0);
    tile.mesh.name = `shade ${key}`;
    tile.mesh.renderOrder = 1;
    shade.add(tile.mesh);
  }

  let day = -1;
  const laidFor = new THREE.Vector3();
  const boxAt = new THREE.Vector3(Infinity, 0, 0);
  let boxWas: boolean | null = null;
  let patchesDrawn = 0;
  const now = new THREE.Vector3();
  /** The sun moves this far before the patches are laid again, the shadow map this far before they are chosen again. */
  const SUN_STEP_COS = Math.cos((0.4 * Math.PI) / 180);
  const BOX_STEP_M = 1;

  const layAll = (sun: SunDirection) => {
    for (const tile of tiles.values()) {
      const pos = tile.mesh.geometry.attributes.position as THREE.BufferAttribute;
      tile.patches = tile.sources.map((s) => s.patch(sun));
      tile.patches.forEach((patch, i) => {
        if (!patch) return;
        layPatch(patch, tile.sources[i].soft ? 1 / SHADE.softEdge : 1, ground).forEach(([x, y, z], k) => pos.setXYZ(i * 4 + k, x, y, z));
      });
      pos.needsUpdate = true;
      const first = tile.patches.findIndex(Boolean);
      // A source without a patch keeps its corners on another one's, so the tile's sphere stays round what is drawn.
      tile.patches.forEach((patch, i) => {
        if (!patch) for (let k = 0; k < 4; k++) pos.copyAt(i * 4 + k, pos, Math.max(0, first) * 4);
      });
      tile.mesh.geometry.computeBoundingSphere();
    }
  };
  const choose = (sun: SunDirection, box: ShadowBox | null) => {
    patchesDrawn = 0;
    for (const tile of tiles.values()) {
      const index = tile.mesh.geometry.index!;
      let n = 0;
      tile.patches.forEach((patch, i) => {
        const s = tile.sources[i];
        if (!patch || (s.sheds && CROWN_DENSITY[leafState(s.sheds, day)] < 0.5)) return;
        if (box && inShadowBox(box, sun, patch.x, s.y, patch.z)) return;
        for (const k of [0, 1, 2, 0, 2, 3]) index.setX(n++, i * 4 + k);
      });
      index.needsUpdate = true;
      tile.mesh.geometry.setDrawRange(0, n);
      tile.mesh.visible = n > 0;
      patchesDrawn += n / 6;
    }
  };

  return {
    group,
    shade,
    update(dayOfYear, sun, sunlight, box) {
      let again = false;
      if (dayOfYear !== day) {
        day = dayOfYear;
        for (const { mesh, kind, shape } of seasonal) mesh.geometry = shape(kind, leafState(kind, day));
        again = true;
      }
      const darkness = shadeStrength(sun, sunlight);
      shadeMat.opacity = darkness;
      shade.visible = darkness > 0.01;
      if (!shade.visible) return;
      if (laidFor.dot(now.set(sun.x, sun.y, sun.z)) < SUN_STEP_COS) {
        laidFor.copy(now);
        layAll(sun);
        again = true;
      }
      const moved = box ? Math.hypot(box.x - boxAt.x, box.z - boxAt.z) > BOX_STEP_M : boxWas !== false;
      if (!again && !moved) return;
      boxWas = box !== null;
      if (box) boxAt.set(box.x, box.y, box.z);
      choose(sun, box);
    },
    setSnow: (tintTo, amount) => void cardMat.color.setHex(0xffffff).lerp(tintTo, amount),
    stats: () => ({ plants: plants.length, patches: [...tiles.values()].reduce((n, t) => n + t.sources.length, 0), patchesDrawn: shade.visible ? patchesDrawn : 0, darkness: shadeMat.opacity }),
  };
}
