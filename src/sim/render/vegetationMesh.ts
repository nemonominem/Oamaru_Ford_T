import * as THREE from 'three';
import { buildWireFence, plotFencePosts, wirePieces } from '../boundaryFence';
import { FOLIAGE_ATLAS, FOLIAGE_CELLS } from '../foliageCells';
import {
  PLANTED_PLOTS,
  PLANT_KINDS,
  SHADE,
  STREET_TREES,
  TREE_GUARD,
  allPlants,
  cardExtent,
  GUARD_DENSITY,
  crownShade,
  guardShade,
  inShadowBox,
  layPatch,
  leafState,
  patchShare,
  pictureOf,
  roofPieces,
  shadeStrength,
  stands,
  verandahShade,
  type LeafState,
  type Plant,
  type PlantKindId,
  type PlantedPlot,
  type ShadePatch,
  type ShadowBox,
  type StreetTree,
  type SunDirection,
  type VerandahRoof,
} from '../vegetation';
import { DRAW_RULES } from './drawBudget';

/**
 * Draws what vegetation.ts lists (docs/TECHNICAL.md §4.5). Each site has one instanced mesh of cards for each kind on it. All
 * pictures are in one atlas under one material. Shade beyond the shadow map is one mesh of soft patches a tile. Nothing here
 * decides where a tree stands, since when, or when it is bare.
 */
type Track = <T extends { dispose: () => void }>(item: T) => T;
const STATES: readonly LeafState[] = ['leaf', 'autumn', 'bare'];

/** A card whose trunk is nearer to the camera than this share of its height is not drawn: the camera would look out of its leaves. */
const TOO_NEAR = 0.5;
/**
 * Turns a card about its foot to face the camera, in the shader: the matrices stay still, so a site out of view costs nothing.
 * `snow` (0 to 1) whitens what the light falls on and leaves the depth of the crown dark.
 */
const faceTheCamera =
  (snow: { value: number }, snowTint: { value: THREE.Color }): THREE.Material['onBeforeCompile'] =>
  (shader) => {
    Object.assign(shader.uniforms, { snow, snowTint });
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
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', 'uniform float snow;\nuniform vec3 snowTint;\n#include <common>')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, snowTint, snow * smoothstep(0.012, 0.09, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))));`,
      );
  };

/**
 * The same card in the shadow map, where it faces the sun instead: the picture itself throws the shadow, leaf by leaf, and a bare
 * tree that of its twigs. Seen from the sun a metre of height is `upSeen.x` long. The crown is round, so it keeps its full height
 * about its own middle (`crownMid`); the trunk runs from there to the foot. The view here is that of the shadow map's camera.
 */
const faceTheSun: THREE.Material['onBeforeCompile'] = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', 'attribute float crownMid;\n#include <common>').replace(
    '#include <project_vertex>',
    /* glsl */ `vec2 upSeen = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).yz;
      float tall = instanceMatrix[1][1];
      float mid = crownMid * tall;
      vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mvPosition.xyz += vec3(position.x * instanceMatrix[0][0], mid * upSeen.x + position.y * tall - mid, mid * upSeen.y);
      gl_Position = projectionMatrix * mvPosition;`,
  );
};

/** u and v of a point of the atlas given in pixels from its top left. */
const uvAt = (x: number, y: number): [number, number] => [x / FOLIAGE_ATLAS.width, 1 - y / FOLIAGE_ATLAS.height];

/**
 * The card of a kind one metre tall, in rows from the foot up: foot, lower end of the crown, top. The front faces +z before the
 * shader turns it.
 */
export function cardGeometry(kind: PlantKindId, state: LeafState): THREE.BufferGeometry {
  const e = cardExtent(kind, state);
  const { crown } = PLANT_KINDS[kind];
  const c = FOLIAGE_CELLS[pictureOf(kind, state)];
  const middle = (crown.from + crown.to) / 2;
  // A shrub without a trunk is all crown.
  const rows = crown.from > 0.05 ? [e.bottom, crown.from, e.top] : [e.bottom, e.top];
  const pos: number[] = [];
  const uv: number[] = [];
  const mid: number[] = [];
  const index: number[] = [];
  rows.forEach((y, i) => {
    pos.push(e.left, y, 0, e.right, y, 0);
    const down = c.y + (c.h * (e.top - y)) / (e.top - e.bottom);
    uv.push(...uvAt(c.x, down), ...uvAt(c.x + c.w, down));
    mid.push(...(i ? [middle, middle] : [0, 0]));
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(rows.flatMap(() => [0, 0, 1, 0, 0, 1]), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('crownMid', new THREE.Float32BufferAttribute(mid, 1));
  geo.setIndex(index);
  // The card may turn any way about its foot.
  const reach = Math.max(-e.left, e.right);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (e.top + e.bottom) / 2, 0), Math.hypot(reach, (e.top - e.bottom) / 2));
  return geo;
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
  /** Its patch for a sun on a day of the year, null when it throws none. */
  patch(sun: SunDirection, day: number): ShadePatch | null;
  /** How strong the patch is, 0 to 1, on a day of the year. */
  share(patch: ShadePatch, day: number): number;
  soft: boolean;
  y: number;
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
  /** For the checks: the plants that stand today, and what is drawn as shade just now. */
  stats(): { plants: number; patches: number; patchesDrawn: number; darkness: number };
}

export function buildVegetation(opts: {
  track: Track;
  atlas: THREE.Texture;
  whitePaint: THREE.Material;
  roofs: readonly VerandahRoof[];
  ground: (x: number, z: number) => number;
}): Vegetation {
  const { track, ground } = opts;
  const group = new THREE.Group();
  group.name = 'vegetation';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // Both sides: a mirrored card shows its back. Its shadow is thrown by either side too.
  const cardMat = track(
    new THREE.MeshStandardMaterial({ map: opts.atlas, roughness: 0.92, metalness: 0, alphaTest: 0.4, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }),
  );
  const snow = { value: 0 };
  const snowTint = { value: new THREE.Color(0xffffff) };
  cardMat.onBeforeCompile = faceTheCamera(snow, snowTint);
  cardMat.name = 'foliage-cards';
  const shadowMat = track(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: opts.atlas, alphaTest: 0.4, side: THREE.DoubleSide }));
  shadowMat.onBeforeCompile = faceTheSun;
  shadowMat.name = 'foliage-shadows';

  // ---- plants: one mesh for each kind on each site
  const plants = allPlants();
  const cards = new Map<string, THREE.BufferGeometry>();
  const card = (kind: PlantKindId, state: LeafState) => {
    const key = `${kind}:${state}`;
    let geo = cards.get(key);
    if (!geo) cards.set(key, (geo = track(cardGeometry(kind, state))));
    return geo;
  };
  const seasonal: { mesh: THREE.InstancedMesh; kind: PlantKindId }[] = [];
  /** Planted in the course of the year: shown from its day on. A piece holds plants of one day only. */
  const dated: { mesh: THREE.InstancedMesh; plantedDay: number }[] = [];
  const bySite = new Map<string, Plant[]>();
  for (const p of plants) {
    const key = `${p.site}/${p.kind}${p.plantedDay === undefined ? '' : ` from day ${p.plantedDay}`}`;
    const list = bySite.get(key);
    if (list) list.push(p);
    else bySite.set(key, [p]);
  }
  for (const [key, list] of bySite) {
    const { kind, plantedDay } = list[0];
    const mesh = new THREE.InstancedMesh(card(kind, 'leaf'), cardMat, list.length);
    mesh.name = `plants ${key}`;
    list.forEach((p, i) => {
      dummy.position.set(p.x, ground(p.x, p.z), p.z);
      // Width on both level axes: the card turns. Negative on both is half a turn: the picture from behind.
      dummy.scale.set(p.heightM * p.wide, p.heightM, p.heightM * p.wide);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const k = Math.sin(p.x * 3.7 + p.z * 1.9);
      mesh.setColorAt(i, tint.setRGB(0.93 + 0.05 * k, 0.94 + 0.03 * k, 0.9 - 0.03 * k));
    });
    mesh.castShadow = true;
    mesh.customDepthMaterial = shadowMat;
    mesh.computeBoundingSphere();
    group.add(mesh);
    if ((mesh.geometry.index!.count / 3) * list.length >= DRAW_RULES.instanceMinTriangles) throw new Error(`${mesh.name}: large enough to be cut into tiles, which would lose its seasons; split the site`);
    if (STATES.some((s) => pictureOf(kind, s) !== pictureOf(kind, 'leaf'))) seasonal.push({ mesh, kind });
    if (plantedDay !== undefined) dated.push({ mesh, plantedDay });
  }

  // ---- guards and fences
  const guardGeo = track(guardGeometry());
  // So many to a mesh that the draw budget does not cut it into tiles: the tiles would lose the planting day.
  const guardsPerMesh = Math.floor((DRAW_RULES.instanceMinTriangles - 1) / (guardGeo.getAttribute('position').count / 3));
  const guardSets = new Map<string, StreetTree[]>();
  for (const t of STREET_TREES) {
    let n = 0;
    const keyOf = () => `${t.site} ${n} from day ${t.plantedDay}`;
    while ((guardSets.get(keyOf())?.length ?? 0) >= guardsPerMesh) n++;
    guardSets.set(keyOf(), [...(guardSets.get(keyOf()) ?? []), t]);
  }
  for (const [key, trees] of guardSets) {
    const { plantedDay } = trees[0];
    const guards = new THREE.InstancedMesh(guardGeo, opts.whitePaint, trees.length);
    guards.name = `tree guards ${key}`;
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
    dated.push({ mesh: guards, plantedDay });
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
      // Alpha of each corner: how strong the patch is.
      vertexColors: true,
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
  for (const p of plants)
    addSource(p.x, p.z, { patch: (sun, onDay) => (stands(p, onDay) ? crownShade(p, sun) : null), share: (patch, onDay) => patchShare(p, patch, leafState(p.kind, onDay)), soft: true, y: ground(p.x, p.z) });
  for (const t of STREET_TREES)
    addSource(t.x, t.z, { patch: (sun, onDay) => (stands(t, onDay) ? guardShade(t, sun) : null), share: () => GUARD_DENSITY, soft: false, y: ground(t.x, t.z) });
  for (const r of opts.roofs.flatMap(roofPieces))
    addSource(r.x, r.z, { patch: (sun) => verandahShade(r, sun), share: () => 1, soft: false, y: ground(r.x + r.outX, r.z + r.outZ) });
  for (const [key, tile] of tiles) {
    const n = tile.sources.length;
    const { geometry } = tile.mesh;
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 12), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(tile.sources.flatMap((s) => patchUv(s.soft)), 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 16).fill(1), 4));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(n * 6), 1));
    geometry.setDrawRange(0, 0);
    tile.mesh.name = `shade ${key}`;
    tile.mesh.renderOrder = 1;
    shade.add(tile.mesh);
  }

  let day = -1;
  /** The sun the last round of laying began with, and the tile it has come to. */
  const laidFor = new THREE.Vector3();
  let next = 0;
  const boxAt = new THREE.Vector3(Infinity, 0, 0);
  let boxWas: boolean | null = null;
  const now = new THREE.Vector3();
  const list = [...tiles.values()];
  const chosen = new Map<ShadeTile, number>();
  /** The sun moves this far before the patches are laid again, a tile a frame; past the second they are all laid at once. */
  const SUN_STEP_COS = Math.cos((0.4 * Math.PI) / 180);
  const SUN_JUMP_COS = Math.cos((4 * Math.PI) / 180);
  /** The shadow map moves this far before it is asked again which patches it replaces. */
  const BOX_STEP_M = 1;

  const lay = (tile: ShadeTile, sun: SunDirection) => {
    const { position, color } = tile.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    tile.patches = tile.sources.map((s) => s.patch(sun, day));
    tile.patches.forEach((patch, i) => {
      if (!patch) return;
      const { soft, share } = tile.sources[i];
      const strong = share(patch, day);
      layPatch(patch, soft ? 1 / SHADE.softEdge : 1, ground).forEach(([x, y, z], k) => {
        position.setXYZ(i * 4 + k, x, y, z);
        color.setW(i * 4 + k, strong);
      });
    });
    // A source without a patch keeps its corners on another one's, so the tile's sphere stays round what is drawn.
    const first = Math.max(0, tile.patches.findIndex(Boolean));
    tile.patches.forEach((patch, i) => {
      if (!patch) for (let k = 0; k < 4; k++) position.copyAt(i * 4 + k, position, first * 4);
    });
    position.needsUpdate = true;
    color.needsUpdate = true;
    tile.mesh.geometry.computeBoundingSphere();
  };
  const choose = (tile: ShadeTile, sun: SunDirection, box: ShadowBox | null) => {
    const index = tile.mesh.geometry.index!;
    let n = 0;
    tile.patches.forEach((patch, i) => {
      if (!patch || (box && inShadowBox(box, sun, patch.x, tile.sources[i].y, patch.z))) return;
      for (const k of [0, 1, 2, 0, 2, 3]) index.setX(n++, i * 4 + k);
    });
    index.needsUpdate = true;
    tile.mesh.geometry.setDrawRange(0, n);
    tile.mesh.visible = n > 0;
    chosen.set(tile, n / 6);
  };

  return {
    group,
    shade,
    update(dayOfYear, sun, sunlight, box) {
      if (dayOfYear !== day) {
        day = dayOfYear;
        for (const { mesh, kind } of seasonal) mesh.geometry = card(kind, leafState(kind, day));
        for (const { mesh, plantedDay } of dated) mesh.visible = stands({ plantedDay }, day);
        laidFor.set(0, 0, 0); // every patch again, now or when shade next shows
      }
      const darkness = shadeStrength(sun, sunlight);
      shadeMat.opacity = darkness;
      shade.visible = darkness > 0.01;
      if (!shade.visible) return;
      const same = laidFor.dot(now.set(sun.x, sun.y, sun.z));
      const all = same < SUN_JUMP_COS;
      if (all || (next >= list.length && same < SUN_STEP_COS)) {
        laidFor.copy(now);
        next = 0;
      }
      const fresh = list.slice(next, all ? list.length : next + 1);
      next += fresh.length;
      for (const tile of fresh) lay(tile, sun);
      const moved = box ? Math.hypot(box.x - boxAt.x, box.z - boxAt.z) > BOX_STEP_M : boxWas !== false;
      if (moved) {
        boxWas = box !== null;
        boxAt.set(box?.x ?? Infinity, 0, box?.z ?? 0);
      }
      for (const tile of moved ? list : fresh) choose(tile, sun, box);
    },
    setSnow: (tintTo, amount) => {
      snowTint.value.copy(tintTo);
      snow.value = amount;
    },
    stats: () => ({
      plants: plants.filter((p) => stands(p, day)).length,
      patches: list.reduce((n, t) => n + t.sources.length, 0),
      patchesDrawn: shade.visible ? [...chosen.values()].reduce((a, n) => a + n, 0) : 0,
      darkness: shadeMat.opacity,
    }),
  };
}
