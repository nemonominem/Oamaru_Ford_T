import * as THREE from 'three';
import { hiddenBehind, type Block } from './behindBuildings';
import { coarserIndices } from './coarserSkin';
import { joinedWith, partsOf } from './joinStill';
import { IN_SIGHT_MASK, isOutOfSight } from './outOfSight';
import { setShadowShape } from './shadowShape';

/**
 * C-139: the one place that decides what is not drawn. The rules, the measurements behind them and how to add an
 * object are in docs/TECHNICAL.md §4.1. Presentation only: nothing here is read by the simulation.
 *
 *  1. Map-wide pieces are cut into tiles, so three.js skips the tiles out of view. Same triangles, no visible change.
 *  2. Actors far from the camera leave out parts, and corners of round parts, too small to see.
 *  3. Actors far from the camera and wholly behind one building are not drawn (behindBuildings.ts).
 */
export const DRAW_RULES = {
  /** Side of a ground tile (a multiple of the 2 m ground cell). */
  groundTileM: 40,
  /** Side of the squares in which the pieces of roads, kerbs and footpaths are joined (joinStill.ts): few triangles, many pieces. */
  streetTileM: 40,
  /** Side of a tile of repeated things (fence, lamps, poles, grass). Larger: each tile is a draw call per part. */
  instanceTileM: 80,
  /** Repeated things below this many triangles in all stay whole. */
  instanceMinTriangles: 1000,
  /**
   * From `fromM` on, a part inside a sphere of `hiddenRadiusM` is not drawn, and a round part keeps only the corners
   * that hold its outline within `outlineErrorM`. Both limits are the same angle at every tier: 0.67 and 0.33
   * thousandths of the distance, about 0.8 and 0.4 of a pixel in a window 1,080 pixels high at the 50 degree driving view.
   */
  tiers: [
    { fromM: 45, hiddenRadiusM: 0.03, outlineErrorM: 0.015 },
    { fromM: 100, hiddenRadiusM: 0.067, outlineErrorM: 0.033 },
    { fromM: 160, hiddenRadiusM: 0.107, outlineErrorM: 0.053 },
  ],
  /** From here on a stone front is drawn plainly: mouldings of three lines, stones without margins (rowStores.ts). Its carved ornament follows `tiers`. */
  frontFineToM: 85,
  /** A white statue on a tall monument stands against the sky, where every lost corner shows: it keeps its full shape for the length of a street. */
  statueFineToM: 160,
  /** The size of a carved ornament (the smaller of width and height) for which its plain shape is good at `tiers`: a capital of a shop. The metre-high ones of the banks keep their leaves further. */
  ornamentMadeForM: 0.4,
  /**
   * Skinned models made of one mesh (the paddock sheep, sheepFigure.ts) are swapped whole for lighter versions
   * (meshSimplify.ts). From `fromM` on: the summed error allowed when simplifying, and the shortest time between two
   * poses on screen. What the sheep then differs from the full model by is measured in tests/sheepFlock.test.mjs.
   */
  skinnedTiers: [
    { fromM: 0, errorM: 0.015, poseEverySec: 0 },
    { fromM: 14, errorM: 0.033, poseEverySec: 0 },
    { fromM: 35, errorM: 0.067, poseEverySec: 1 / 30 },
    { fromM: 80, errorM: 0.12, poseEverySec: 1 / 12 },
  ],
  /**
   * Skinned figures given to createDistanceTiers() as TieredSkin: from `fromM` on, triangles are joined as long as the surface moves by
   * at most `outlineErrorM`. That is a third to a quarter of the angle allowed above: these surfaces carry their colours and shading on
   * their corners, so a moved corner shows more than a moved outline. They start nearer because one of them has thousands of triangles.
   */
  skinTiers: [
    { fromM: 12, outlineErrorM: 0.002 },
    { fromM: 24, outlineErrorM: 0.003 },
    { fromM: 45, outlineErrorM: 0.004 },
    { fromM: 125, outlineErrorM: 0.014 },
    { fromM: 200, outlineErrorM: 0.022 },
  ],
  /** The harness gets this share of the error above: its straps are 2 to 4 cm wide and stand free against light grass, where a strap a pixel wider shows. */
  harnessErrorShare: 0.2,
  /**
   * The generated street people (people/generatedBody.ts), at the distances of skinTiers: what joining their triangles may cost in all,
   * movement of the surface and change of colour together, the head reckoned 2.6 times its size, so the numbers are larger than above.
   * Measured on the finished figures in a picture 600 pixels high: at most 5 pixels of a person 49 m away change by more than 24 of 255.
   * The picture check (tools/visual/refshots.mjs) holds the whole street: at most 20 changed in one block of 16 x 16. A person of body, head and built hat has some 2,150
   * triangles from 24 to 125 m, no more than one built from rings, so a new body costs a street nothing (27 Dec 2026). `shadow`: number of the shape that throws the shadow.
   * `builtOn`: the same distances for the hat, throat and things in the hand, which are built (people/figure.ts).
   */
  generatedPeople: {
    errorM: [0.018, 0.023, 0.023, 0.035, 0.12],
    shadow: 5,
    builtOn: [
      { outlineErrorM: 0.0055, hiddenRadiusM: 0.004 },
      { outlineErrorM: 0.0055, hiddenRadiusM: 0.004 },
      { outlineErrorM: 0.008, hiddenRadiusM: 0.012 },
      { outlineErrorM: 0.018, hiddenRadiusM: 0.035 },
      { outlineErrorM: 0.03, hiddenRadiusM: 0.055 },
    ],
  },
  /** Whoever rides (TieredSkin.riding) counts as this many times as far: the sides and benches hide the half of them. The chase camera is 6 m away, so a dog on the back seat is drawn whole and whoever sits in front is not (C-200: with the street 40 m wide there is more in the picture, and the dogs' share of what may change was the largest). */
  ridingCountsAs: 1.7,
  /** The shape that throws a TieredSkin's shadow at every distance: half a cell of the shadow map (render/shadowShape.ts). */
  skinShadowErrorM: 0.016,
  /** The same for the player's car and its driver, seen from close by. */
  carShadowErrorM: 0.016,
  /**
   * Gilles and Amanda in the player's car (riderTiers.ts): beyond `fromM` their surface may move by `errorM`, least on the head, because
   * these two have faces people know. A corner whose surface faces one unit another way counts as `normalMetres` of error, or round sleeves
   * lose their shading. `onFootErrorM`: walking, legs and coat tails are not hidden by the car, and coarser ones let daylight through. `fittingErrorM`: the steering wheel, 3,900 triangles near. `hatErrorM`: a hat made in code (headgear.ts), whose round brim shows every corner left out. The chase camera is 6 m and more away, the driver's and bonnet views under 2 m.
   */
  riders: { fromM: 4.5, errorM: { head: 0.002, body: 0.005, hands: 0.007, legs: 0.05 }, onFootErrorM: { body: 0.002, legs: 0.004 }, normalMetres: 0.01, fittingErrorM: 0.001, hatErrorM: 0.0006 },
  /**
   * From `fromM` on, an actor behind a building is not drawn. Nearer than that its shadow could still fall into view round the corner: the
   * shadow map follows the car and ends about 60 m from it. `marginM` is added to the actor on every side for arms, tails and a stagger.
   */
  behindBuildings: { fromM: 75, marginM: 0.3 },
  /** A tier changes this far past its distance, and back this far before it, so nothing flickers on the line. */
  hysteresis: 0.05,
  /** An actor group whose children stand further than this from its middle is split into its children. */
  groupSpreadM: 3,
} as const;

const DRIVING_VIEW_TAN = Math.tan((25 * Math.PI) / 180);

function indexed(source: THREE.BufferGeometry, index: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(source.attributes)) geo.setAttribute(name, source.attributes[name]);
  geo.setIndex(index);
  return geo;
}

// ---------------------------------------------------------------------------
// 1. Tiles
// ---------------------------------------------------------------------------

/**
 * How far a corner inside a block of ground may lie from the two triangles that stand for the block, in each attribute (`other`: the rest).
 * The height is less than the ripple of gravel and setts, which on a 2 m grid is only a waver no one can see; the colour is a step or two of 255.
 */
const LEVEL_WITHIN: Readonly<Record<string, number>> = { position: 0.008, normal: 0.02, color: 0.012, other: 0.05 };

type Patch = readonly [x0: number, z0: number, x1: number, z1: number];

/**
 * Triangles of a block of the grid that keep every corner on its rim which a neighbour uses: with one left out, the two edges would part
 * and the sky would shine through. `rim`: those corners, anticlockwise seen from above. Cuts off one true corner of the rectangle after another, the
 * smallest first.
 */
function trianglesOfRim(rim: (readonly [number, number])[]): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = [];
  const turn = (a: readonly number[], b: readonly number[], c: readonly number[]) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const left = [...rim];
  while (left.length > 3) {
    let best = -1;
    let least = Infinity;
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]];
      if (!turn(a, b, c)) continue;
      // What stays must not be a mere line.
      const rest = left.filter((_, k) => k !== i);
      if (!rest.some((p) => turn(rest[0], rest[1], p) > 0)) continue;
      const cut = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (cut < least) [least, best] = [cut, i];
    }
    out.push(left[(best + left.length - 1) % left.length], left[best], left[(best + 1) % left.length]);
    left.splice(best, 1);
  }
  return [...out, ...left];
}

/**
 * Cuts a grid made by PlaneGeometry(…, segX, segZ) into tiles of `cells` x `cells`. All tiles read the same vertices, so their
 * seams stay closed. Inside a tile, a block of cells that is level enough in every attribute (LEVEL_WITHIN) is drawn as one:
 * most of the streets, the lots and the harbour bed. `mergeFlat` false keeps every triangle, for a surface its shader moves (the sea).
 */
export function tileGround(geo: THREE.BufferGeometry, segX: number, segZ: number, cells: number, mergeFlat = true): THREE.BufferGeometry[] {
  const pos = geo.attributes.position;
  const row = segX + 1;
  if (pos.count !== row * (segZ + 1)) throw new Error(`tileGround: ${pos.count} vertices do not fit ${segX} x ${segZ}`);
  // The grid is even along x and z, and so is uv: of the position only the height is looked at.
  const judged = Object.keys(geo.attributes).filter((n) => n !== 'uv').flatMap((n) => {
    const a = geo.attributes[n];
    return (n === 'position' ? [1] : Array.from({ length: a.itemSize }, (_, c) => c)).map((c) => ({ a, c, within: LEVEL_WITHIN[n] ?? LEVEL_WITHIN.other }));
  });
  const isLevel = ([x0, z0, x1, z1]: Patch): boolean =>
    judged.every(({ a, c, within }) => {
      const at = (x: number, z: number) => a.getComponent(x + row * z, c);
      const [pa, pb, pc, pd] = [at(x0, z0), at(x0, z1), at(x1, z1), at(x1, z0)];
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const [u, v] = [(x - x0) / (x1 - x0), (z - z0) / (z1 - z0)];
          const there = u + v <= 1 ? pa + (pd - pa) * u + (pb - pa) * v : pc + (pb - pc) * (1 - u) + (pd - pc) * (1 - v);
          if (Math.abs(at(x, z) - there) > within) return false;
        }
      }
      return true;
    });
  /** The block whole, or halved across its longer side until each piece is level or one cell. */
  const blocksOf = (b: Patch): Patch[] => {
    const [x0, z0, x1, z1] = b;
    const [w, h] = [x1 - x0, z1 - z0];
    if ((w === 1 && h === 1) || (mergeFlat && isLevel(b))) return [b];
    const [xm, zm] = [x0 + (w >> 1), z0 + (h >> 1)];
    return w >= h ? [...blocksOf([x0, z0, xm, z1]), ...blocksOf([xm, z0, x1, z1])] : [...blocksOf([x0, z0, x1, zm]), ...blocksOf([x0, zm, x1, z1])];
  };
  const plan: { block: Patch; pieces: Patch[] }[] = [];
  const used = new Uint8Array(pos.count);
  for (let z0 = 0; z0 < segZ; z0 += cells) {
    for (let x0 = 0; x0 < segX; x0 += cells) {
      const block: Patch = [x0, z0, Math.min(segX, x0 + cells), Math.min(segZ, z0 + cells)];
      const pieces = blocksOf(block);
      for (const [xa, za, xb, zb] of pieces) for (const i of [xa + row * za, xa + row * zb, xb + row * zb, xb + row * za]) used[i] = 1;
      plan.push({ block, pieces });
    }
  }
  const v = new THREE.Vector3();
  return plan.map(({ block: [x0, z0, x1, z1], pieces }) => {
    const box = new THREE.Box3();
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) box.expandByPoint(v.fromBufferAttribute(pos, x + row * z));
    const index: number[] = [];
    for (const [xa, za, xb, zb] of pieces) {
      const rim: [number, number][] = [];
      const step = (x: number, z: number) => used[x + row * z] && rim.push([x, z]);
      for (let z = za; z < zb; z++) step(xa, z);
      for (let x = xa; x < xb; x++) step(x, zb);
      for (let z = zb; z > za; z--) step(xb, z);
      for (let x = xb; x > xa; x--) step(x, za);
      // Four corners: along the same diagonal as PlaneGeometry.
      const corners = rim.length === 4 ? [rim[0], rim[1], rim[3], rim[1], rim[2], rim[3]] : trianglesOfRim(rim);
      index.push(...corners.map(([x, z]) => x + row * z));
    }
    const tile = indexed(geo, index);
    tile.boundingBox = box;
    tile.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return tile;
  });
}

const trianglesOf = (geo: THREE.BufferGeometry) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

/**
 * Replaces every large, still InstancedMesh under `root` by one per tile, in the same place in the tree. Call it once the
 * world is built. Left whole: meshes with `frustumCulled = false` (their matrices change per frame) and small sets.
 */
export function tileInstances(root: THREE.Object3D): number {
  const found: THREE.InstancedMesh[] = [];
  root.traverse((o) => {
    const inst = o as THREE.InstancedMesh;
    if (!inst.isInstancedMesh || !inst.frustumCulled || inst.children.length) return;
    if (trianglesOf(inst.geometry) * inst.count >= DRAW_RULES.instanceMinTriangles) found.push(inst);
  });
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  let tiles = 0;
  for (const inst of found) {
    const byTile = new Map<string, number[]>();
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m);
      const key = `${Math.floor(m.elements[12] / DRAW_RULES.instanceTileM)},${Math.floor(m.elements[14] / DRAW_RULES.instanceTileM)}`;
      const list = byTile.get(key);
      if (list) list.push(i);
      else byTile.set(key, [i]);
    }
    if (byTile.size < 2) continue;
    const holder = new THREE.Group();
    holder.name = inst.name;
    holder.userData = inst.userData;
    holder.visible = inst.visible;
    holder.position.copy(inst.position);
    holder.quaternion.copy(inst.quaternion);
    holder.scale.copy(inst.scale);
    for (const list of byTile.values()) {
      const tile = new THREE.InstancedMesh(inst.geometry, inst.material, list.length);
      list.forEach((from, to) => {
        inst.getMatrixAt(from, m);
        tile.setMatrixAt(to, m);
        if (inst.instanceColor) {
          inst.getColorAt(from, colour);
          tile.setColorAt(to, colour);
        }
      });
      tile.name = inst.name;
      tile.castShadow = inst.castShadow;
      tile.receiveShadow = inst.receiveShadow;
      tile.renderOrder = inst.renderOrder;
      tile.computeBoundingSphere();
      holder.add(tile);
      tiles++;
    }
    const parent = inst.parent!;
    parent.children[parent.children.indexOf(inst)] = holder;
    holder.parent = parent;
    inst.parent = null;
    inst.dispose();
  }
  return tiles;
}

// ---------------------------------------------------------------------------
// 2. Distance tiers
// ---------------------------------------------------------------------------

interface RoundGrid {
  rows: number;
  cols: number;
  /** Vertex number at a row and column (the last column closes the ring on the first). */
  at: (row: number, col: number) => number;
  /** Rows drawn as a single point: the quad beside them is one triangle. */
  firstRowIsPoint: boolean;
  lastRowIsPoint: boolean;
  /** Rows also run round a ring (torus tube). */
  rowsClose: boolean;
  flip: boolean;
  caps: { centre: number; ring: number; up: boolean }[];
}

interface RoundParameters {
  widthSegments: number;
  heightSegments: number;
  thetaStart: number;
  thetaLength: number;
  radius: number;
  radiusTop: number;
  radiusBottom: number;
  radialSegments: number;
  tubularSegments: number;
  openEnded?: boolean;
}

/** How three.js lays out the vertices of its round shapes. tests/drawBudget.test.mjs checks this against three itself. */
function roundGrid(geo: THREE.BufferGeometry): RoundGrid | null {
  const p = (geo as unknown as { parameters?: RoundParameters }).parameters;
  const count = geo.attributes.position?.count;
  if (!p || !geo.index) return null;
  if (geo.type === 'SphereGeometry') {
    const cols = p.widthSegments;
    const rows = p.heightSegments;
    if (count !== (cols + 1) * (rows + 1)) return null;
    return {
      rows, cols, at: (r, c) => r * (cols + 1) + c, flip: false, rowsClose: false, caps: [],
      firstRowIsPoint: !(p.thetaStart > 0),
      lastRowIsPoint: !(p.thetaStart + p.thetaLength < Math.PI),
    };
  }
  if (geo.type === 'CylinderGeometry' || geo.type === 'ConeGeometry') {
    const top = geo.type === 'ConeGeometry' ? 0 : p.radiusTop;
    const bottom = geo.type === 'ConeGeometry' ? p.radius : p.radiusBottom;
    const cols = p.radialSegments;
    const rows = p.heightSegments;
    const caps: RoundGrid['caps'] = [];
    let next = (cols + 1) * (rows + 1);
    for (const [radius, up] of [[top, true], [bottom, false]] as const) {
      if (p.openEnded || !(radius > 0)) continue;
      caps.push({ centre: next, ring: next + cols, up });
      next += cols + cols + 1;
    }
    if (count !== next) return null;
    return {
      rows, cols, at: (r, c) => r * (cols + 1) + c, flip: true, rowsClose: false, caps,
      firstRowIsPoint: !(top > 0),
      lastRowIsPoint: !(bottom > 0),
    };
  }
  if (geo.type === 'TorusGeometry') {
    const cols = p.tubularSegments;
    const rows = p.radialSegments;
    if (count !== (cols + 1) * (rows + 1)) return null;
    return { rows, cols, at: (r, c) => r * (cols + 1) + c, flip: false, rowsClose: true, caps: [], firstRowIsPoint: false, lastRowIsPoint: false };
  }
  return null;
}

/** Every `step`-th line of 0…n, ends kept. */
function picks(n: number, step: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  out.push(n);
  return out;
}

/** The furthest any skipped vertex lies from the straight line that replaces it, over `lines` + 1 parallel lines of vertices. */
function outlineError(geo: THREE.BufferGeometry, lines: number, kept: number[], at: (line: number, i: number) => number): number {
  const pos = geo.attributes.position;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();
  const near = new THREE.Vector3();
  const seg = new THREE.Line3(a, b);
  let worst = 0;
  for (let line = 0; line <= lines; line++) {
    for (let k = 1; k < kept.length; k++) {
      a.fromBufferAttribute(pos, at(line, kept[k - 1]));
      b.fromBufferAttribute(pos, at(line, kept[k]));
      for (let i = kept[k - 1] + 1; i < kept[k]; i++) {
        v.fromBufferAttribute(pos, at(line, i));
        worst = Math.max(worst, seg.closestPointToPoint(v, true, near).distanceTo(v));
      }
    }
  }
  return worst;
}

function coarsest(n: number, minKept: number, fits: (kept: number[]) => boolean): number[] {
  for (let step = Math.floor(n / minKept); step > 1; step--) {
    const kept = picks(n, step);
    if (fits(kept)) return kept;
  }
  return picks(n, 1);
}

/**
 * A cheaper version of a three.js sphere, cylinder, cone or torus: the same vertices, joined by fewer triangles, with no
 * skipped vertex further than `maxErrorM` from the line that replaces it. Any scaling or turning baked into the vertices is
 * kept. Returns null when the shape is of another kind or nothing can be left out. `maxErrorM` 0 gives the full shape back.
 */
export function coarserRound(geo: THREE.BufferGeometry, maxErrorM: number): THREE.BufferGeometry | null {
  const g = roundGrid(geo);
  if (!g) return null;
  const full = maxErrorM <= 0;
  const minRows = g.rowsClose ? 3 : g.firstRowIsPoint && g.lastRowIsPoint ? 2 : 1;
  const cols = full ? picks(g.cols, 1) : coarsest(g.cols, 4, (k) => outlineError(geo, g.rows, k, (r, c) => g.at(r, c)) <= maxErrorM);
  const rows = full ? picks(g.rows, 1) : coarsest(g.rows, minRows, (k) => outlineError(geo, g.cols, k, (c, r) => g.at(r, c)) <= maxErrorM);
  if (!full && cols.length === g.cols + 1 && rows.length === g.rows + 1) return null;
  const index: number[] = [];
  for (let r = 1; r < rows.length; r++) {
    for (let c = 1; c < cols.length; c++) {
      const tl = g.at(rows[r - 1], cols[c - 1]);
      const tr = g.at(rows[r - 1], cols[c]);
      const bl = g.at(rows[r], cols[c - 1]);
      const br = g.at(rows[r], cols[c]);
      const upper = !(g.firstRowIsPoint && r === 1);
      const lower = !(g.lastRowIsPoint && r === rows.length - 1);
      if (g.rowsClose) index.push(bl, tl, br, tl, tr, br);
      else if (g.flip) {
        if (upper) index.push(tl, bl, tr);
        if (lower) index.push(bl, br, tr);
      } else {
        if (upper) index.push(tr, tl, br);
        if (lower) index.push(tl, bl, br);
      }
    }
  }
  for (const cap of g.caps) {
    for (let c = 1; c < cols.length; c++) {
      const i = cap.ring + cols[c - 1];
      const j = cap.ring + cols[c];
      const centre = cap.centre + cols[c - 1];
      if (cap.up) index.push(i, j, centre);
      else index.push(j, i, centre);
    }
  }
  const out = indexed(geo, index);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingBox) geo.computeBoundingBox();
  out.boundingSphere = geo.boundingSphere!.clone();
  out.boundingBox = geo.boundingBox!.clone();
  return out;
}

/** A skinned mesh and its shapes, one per DRAW_RULES.skinTiers and the full one first. */
export interface TieredSkin {
  mesh: THREE.SkinnedMesh;
  shapes: readonly THREE.BufferGeometry[];
  /** In a vehicle at the moment. */
  riding?: boolean;
}

/** The shapes of a skinned mesh for each distance, each with its simpler shadow: all on the same vertices, so they share weights, colours and buffers. `errorShare`: how much of the allowed error this mesh may use. */
export function skinShapes(geo: THREE.BufferGeometry, errorShare = 1): THREE.BufferGeometry[] {
  const colour = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const errors = [...DRAW_RULES.skinTiers.map((t) => t.outlineErrorM * errorShare), DRAW_RULES.skinShadowErrorM];
  const coarser = coarserIndices(geo.getAttribute('position').array, geo.index!.array, errors, colour?.array);
  const shadow = coarser.pop()!;
  const shapes = [geo, ...coarser.map((index) => indexed(geo, index))];
  for (const shape of shapes) setShadowShape(shape, shadow);
  return shapes;
}

const FAR_SHAPES = new WeakMap<THREE.BufferGeometry, readonly (THREE.BufferGeometry | null)[]>();
/**
 * For shapes that three.js did not make (a cart, a street person, each merged into one mesh): their own cheaper versions, one per tier, built to
 * that tier's limits, or null where nothing of it is worth drawing. The caller owns and disposes them.
 */
export function setFarShapes(geo: THREE.BufferGeometry, perTier: readonly (THREE.BufferGeometry | null)[]): void {
  if (perTier.length !== DRAW_RULES.tiers.length) throw new Error(`setFarShapes: ${perTier.length} shapes for ${DRAW_RULES.tiers.length} tiers`);
  FAR_SHAPES.set(geo, perTier);
}

/**
 * Lighter shapes for a built thing that keeps its colours on its corners (a monument, a cart): one for each distance, off by at most what a
 * round part may be there (`share` of it, for fine figures against the sky), and one that throws its shadow (hang the mesh up with throwSimpleShadow). All on the same corners. `track` disposes them.
 */
export function thinOut(geo: THREE.BufferGeometry, track: <T extends { dispose: () => void }>(item: T) => T, share = 1): void {
  const position = geo.getAttribute('position').array;
  const index = geo.index?.array ?? Uint32Array.from({ length: position.length / 3 }, (_, i) => i);
  const normal = geo.getAttribute('normal').array;
  const [shadow] = coarserIndices(position, index, [DRAW_RULES.skinShadowErrorM], undefined, normal);
  const far = coarserIndices(position, index, DRAW_RULES.tiers.map((t) => t.outlineErrorM * share), geo.getAttribute('color')?.array, normal);
  const shapes = far.map((i) => track(indexed(geo, i)));
  for (const shape of [geo, ...shapes]) setShadowShape(shape, shadow);
  setFarShapes(geo, shapes);
}

interface TieredPart {
  mesh: THREE.Mesh;
  /** Geometry per tier, near first; null means not drawn. */
  shapes: (THREE.BufferGeometry | null)[];
}

/** Something that fits its own shape to the camera. `zoom` multiplies distances; for comparisons `full` asks for every part, `picked` for these meshes only. */
export type DrawFollower = (camera: THREE.PerspectiveCamera, zoom: number, full: boolean, picked?: ((mesh: THREE.Mesh) => boolean) | null) => void;

export interface DistanceTiers {
  /** Registers each actor under `group`; a group spread wide (a barrier with its crowd) is split into its children. */
  addActors: (group: THREE.Object3D) => void;
  /**
   * Chooses each actor's tier for this camera. Call it before rendering. For comparisons only: `full` draws every part, or, given a
   * test, the parts it picks, so that a changed picture can be traced to one kind of figure.
   */
  update: (camera: THREE.PerspectiveCamera, full?: boolean | ((mesh: THREE.Mesh) => boolean)) => void;
  /** Calls `follower` in every update(), after the camera's matrices are fresh. */
  follow: (follower: DrawFollower) => void;
  counts: () => number[];
  /** How many actors and skinned figures a building hides now. */
  hidden: () => number;
  /** Actors with a part further out than was measured when they were added, which could then be left out while in view. For the tests. */
  outgrown: () => string[];
  dispose: () => void;
}

/** How far an actor's meshes reach from its own origin, m: sideways, and down and up. */
interface Reach {
  side: number;
  down: number;
  up: number;
}

const _middle = new THREE.Vector3();
const _size = new THREE.Vector3();
function reachOf(root: THREE.Object3D, meshes: readonly THREE.Mesh[]): Reach {
  const reach = { side: 0, down: 0, up: 0 };
  const at = root.matrixWorld.elements;
  for (const mesh of meshes) {
    // A figure's own sphere has room for its movements; the geometry's fits one pose.
    const own = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh).boundingSphere : null;
    if (!own && !mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const sphere = own ?? mesh.geometry.boundingSphere!;
    mesh.getWorldScale(_size);
    const r = sphere.radius * Math.max(Math.abs(_size.x), Math.abs(_size.y), Math.abs(_size.z));
    _middle.copy(sphere.center).applyMatrix4(mesh.matrixWorld);
    reach.side = Math.max(reach.side, Math.hypot(_middle.x - at[12], _middle.z - at[14]) + r);
    reach.down = Math.max(reach.down, at[13] - _middle.y + r);
    reach.up = Math.max(reach.up, _middle.y - at[13] + r);
  }
  return reach;
}

interface Actor {
  root: THREE.Object3D;
  tier: number;
  mixed: boolean;
  parts: TieredPart[];
  /** Everything drawn under the root but the TieredSkins, and the layers it is on. */
  drawn: { mesh: THREE.Mesh; layers: number }[];
  /** Some of it waits for a model (outOfSight.ts): what is hidden is settled again at every update until it has come. */
  waiting: boolean;
  reach: Reach;
  /** Number of the building that hides it, or -1. */
  behind: number;
}

/** A TieredSkin is a horse, its harness, a dog or a person: this holds the largest of them, whichever way it stands. */
const SKIN_REACH: Reach = { side: 2.4, down: 0.3, up: 2.8 };

/**
 * `skins` is read at every update, so a model that loads later can add itself. `solids`: the bodies of the buildings, which hide what
 * stands behind them.
 */
export function createDistanceTiers(skins: readonly TieredSkin[] = [], solids: readonly Block[] = []): DistanceTiers {
  const tiers = DRAW_RULES.tiers;
  const actors: Actor[] = [];
  const hiddenSkins = new Map<THREE.Mesh, { layers: number; behind: number }>();
  const box: Block = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
  /** Which building hides what stands at m (a world matrix) from an eye at e, d metres off. */
  const behindOf = (m: ArrayLike<number>, reach: Reach, e: ArrayLike<number>, d: number, guess: number): number => {
    const { fromM, marginM } = DRAW_RULES.behindBuildings;
    if (d < fromM || !solids.length) return -1;
    const side = reach.side + marginM;
    box.minX = m[12] - side;
    box.maxX = m[12] + side;
    box.minY = m[13] - reach.down - marginM;
    box.maxY = m[13] + reach.up + marginM;
    box.minZ = m[14] - side;
    box.maxZ = m[14] + side;
    return hiddenBehind(solids, e[12], e[13], e[14], box, guess);
  };
  const made: THREE.BufferGeometry[] = [];
  const followers: DrawFollower[] = [];
  const cache = new Map<string, THREE.BufferGeometry | null>();
  const scale = new THREE.Vector3();

  const shapeFor = (geo: THREE.BufferGeometry, tier: number, size: number): THREE.BufferGeometry => {
    // Sizes are rounded up to the next tenth, so one cheap version serves every figure of about the same height.
    const step = Math.ceil(size * 10 - 1e-6) / 10;
    const key = `${geo.uuid}|${tier}|${step}`;
    let shape = cache.get(key);
    if (shape === undefined) {
      shape = coarserRound(geo, tiers[tier].outlineErrorM / step);
      cache.set(key, shape);
      if (shape) made.push(shape);
    }
    return shape ?? geo;
  };

  /** What a mesh of the size it stands in the world looks like in each tier: null is not drawn. */
  const farShapes = (mesh: THREE.Mesh): (THREE.BufferGeometry | null)[] => {
    const geo = mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    mesh.getWorldScale(scale);
    const size = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
    const radius = geo.boundingSphere!.radius * size;
    return tiers.map((t, i) => (radius <= t.hiddenRadiusM ? null : shapeFor(geo, i, size)));
  };
  /** The same for parts joined into one mesh (joinStill.ts): each part by its own size, as if it stood alone. */
  const farShapesJoined = (mesh: THREE.Mesh): (THREE.BufferGeometry | null)[] => {
    const parts = new Map(partsOf(mesh).map((part) => [part, farShapes(part)]));
    let before: THREE.BufferGeometry | null = mesh.geometry;
    return tiers.map((_, i) => {
      const same = [...parts].every(([part, far]) => far[i] === (i ? far[i - 1] : part.geometry));
      if (same) return before;
      before = joinedWith(mesh, (part) => parts.get(part)![i]);
      if (before) made.push(before);
      return before;
    });
  };

  const addActor = (root: THREE.Object3D) => {
    const parts: TieredPart[] = [];
    const drawn: Actor['drawn'] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry;
      const own = FAR_SHAPES.get(geo);
      if (own || !(mesh as THREE.SkinnedMesh).isSkinnedMesh) drawn.push({ mesh, layers: isOutOfSight(mesh) ? IN_SIGHT_MASK : mesh.layers.mask });
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;
      if (own) {
        parts.push({ mesh, shapes: [geo, ...own] });
        return;
      }
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mesh.material)) return;
      const shapes = [geo, ...(partsOf(mesh).length > 1 ? farShapesJoined(mesh) : farShapes(mesh))];
      if (shapes.some((s) => s !== geo)) parts.push({ mesh, shapes });
    });
    const still = drawn.every(({ mesh }) => !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh);
    // Instances have no sphere of their own yet: an actor with some is never taken for hidden.
    if (drawn.length) actors.push({ root, tier: 0, mixed: false, waiting: drawn.some(({ mesh }) => isOutOfSight(mesh)), parts, drawn, reach: still ? reachOf(root, drawn.map((p) => p.mesh)) : { side: Infinity, down: Infinity, up: Infinity }, behind: -1 });
  };

  return {
    addActors: (group) => {
      group.updateWorldMatrix(true, true);
      for (const child of group.children) {
        const spread = child.children.reduce((m, c) => Math.max(m, Math.hypot(c.position.x, c.position.z)), 0);
        if (spread > DRAW_RULES.groupSpreadM) child.children.forEach(addActor);
        else addActor(child);
      }
    },
    update: (camera, wanted = false) => {
      const picked = typeof wanted === 'function' ? wanted : null;
      const full = wanted === true;
      camera.updateWorldMatrix(true, false);
      const e = camera.matrixWorld.elements;
      const zoom = Math.tan((camera.fov * Math.PI) / 360) / DRIVING_VIEW_TAN;
      for (const { mesh, shapes, riding } of skins) {
        const waits = isOutOfSight(mesh);
        mesh.updateWorldMatrix(true, false);
        const m = mesh.matrixWorld.elements;
        const d = Math.hypot(m[12] - e[12], m[13] - e[13], m[14] - e[14]) * zoom;
        const seenFrom = riding ? d * DRAW_RULES.ridingCountsAs : d;
        const now = shapes.indexOf(mesh.geometry);
        let tier = 0;
        DRAW_RULES.skinTiers.forEach((t, i) => {
          if (!full && seenFrom >= t.fromM * (now > i ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis)) tier = i + 1;
        });
        mesh.geometry = shapes[picked?.(mesh) ? 0 : tier];
        const was = hiddenSkins.get(mesh);
        const behind = waits || full || picked?.(mesh) ? -1 : behindOf(m, SKIN_REACH, e, d / zoom, was?.behind ?? -1);
        if (behind >= 0) {
          if (was) was.behind = behind;
          else {
            hiddenSkins.set(mesh, { layers: mesh.layers.mask, behind });
            mesh.layers.mask = 0;
          }
        } else if (was) {
          mesh.layers.mask = was.layers;
          hiddenSkins.delete(mesh);
        }
      }
      for (const actor of actors) {
        // three.js refreshes matrixWorld only while it renders; an actor may just have been moved across the town.
        actor.root.updateWorldMatrix(true, false);
        const w = actor.root.matrixWorld.elements;
        const d = Math.hypot(w[12] - e[12], w[13] - e[13], w[14] - e[14]) * zoom;
        let tier = 0;
        for (let i = 0; i < tiers.length && !full; i++) {
          const line = tiers[i].fromM * (actor.tier > i ? 1 - DRAW_RULES.hysteresis : 1 + DRAW_RULES.hysteresis);
          if (d >= line) tier = i + 1;
        }
        const wasBehind = actor.behind;
        actor.behind = full ? -1 : behindOf(w, actor.reach, e, d / zoom, wasBehind);
        const hidden = actor.behind >= 0;
        if (tier === actor.tier && hidden === (wasBehind >= 0) && !actor.mixed && !actor.waiting && !picked) continue;
        actor.waiting = false;
        for (const { mesh, layers } of actor.drawn) {
          if (!isOutOfSight(mesh)) mesh.layers.mask = hidden && !picked?.(mesh) ? 0 : layers;
          else if (mesh.parent) actor.waiting = true;
        }
        actor.tier = tier;
        actor.mixed = picked !== null;
        for (const part of actor.parts) {
          const shape = part.shapes[picked?.(part.mesh) ? 0 : tier];
          // Layers, not `visible`: other code shows and hides figures through `visible`.
          if (!shape && !isOutOfSight(part.mesh)) part.mesh.layers.mask = 0;
          if (shape) part.mesh.geometry = shape;
        }
      }
      for (const follower of followers) follower(camera, zoom, full, picked);
    },
    follow: (follower) => void followers.push(follower),
    counts: () => {
      const n = new Array(tiers.length + 1).fill(0);
      for (const actor of actors) n[actor.tier]++;
      return n;
    },
    // A person whose generated body has arrived counts once: the built one is no longer in the scene.
    hidden: () => hiddenSkins.size + actors.filter((a) => a.behind >= 0 && a.drawn.some(({ mesh }) => mesh.parent)).length,
    outgrown: () =>
      actors.filter((a) => {
        a.root.updateWorldMatrix(true, true);
        const now = reachOf(a.root, a.drawn.map((p) => p.mesh));
        const room = DRAW_RULES.behindBuildings.marginM;
        return now.side > a.reach.side + room || now.down > a.reach.down + room || now.up > a.reach.up + room;
      }).map((a) => `${a.root.userData.kind ?? ''} ${a.root.name || a.root.type}`),
    dispose: () => {
      // Back to the first shapes, so the owners dispose what they made.
      for (const actor of actors) {
        for (const part of actor.parts) part.mesh.geometry = part.shapes[0]!;
        for (const { mesh, layers } of actor.drawn) if (!isOutOfSight(mesh)) mesh.layers.mask = layers;
      }
      hiddenSkins.forEach(({ layers }, mesh) => (mesh.layers.mask = layers));
      hiddenSkins.clear();
      made.forEach((g) => g.dispose());
      actors.length = 0;
      followers.length = 0;
      cache.clear();
    },
  };
}
