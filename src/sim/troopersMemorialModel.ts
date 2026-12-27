import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel, standInFor } from './assetModels';
import { DRAW_RULES } from './render/drawBudget';
import { bringIntoSight } from './render/outOfSight';
import { coarserIndices } from './render/coarserSkin';
import { setShadowShape, throwSimpleShadow } from './render/shadowShape';
import type { LetterCell, Lettering } from './render/storeLetters';
import { MEMORIAL, MEMORIAL_INSCRIPTION, MEMORIAL_LAMPS } from './troopersMemorial';

/**
 * C-065, C-228: the South African War (Troopers') Memorial in two meshes of one material: the stonework, built here, and the
 * marble carving, a generated model (tools/assets/builders/memorial_*.py). Every size is in MEMORIAL (troopersMemorial.ts),
 * measured on photographs of 1905 and on the written sizes (H-158). Guesses: the depth of the mouldings, the back.
 *
 * Written in real metres, origin on the road, front (lion and tablet) at +z, which is south in the game.
 */
/** Glass of a lamp by day, and of one that does not burn. */
export const MEMORIAL_GLASS = 0xaeb8b2;

const STONE = {
  bluestone: 0x77756f,
  blockStone: 0x56524d,
  darkGranite: 0x4b4744,
  greyGranite: 0x8f8c86,
  redGranite: 0x5e3a33,
  tablet: 0x161d1a,
  letters: 0xa8986a,
  marble: 0xe2ded3,
  marbleShade: 0xc9c4b8,
  pierGranite: 0x80756c,
  iron: 0x1c1f1e,
  glass: MEMORIAL_GLASS,
} as const;

/** Upright joints in the four courses of the curved base, from the foot, as shares of the half width: read off Waitaki 100658; the other three sides are taken to be the same. */
const SWEEP_JOINTS: readonly (readonly number[])[] = [[-0.62, -0.22, 0.2, 0.6], [-0.42, 0, 0.42], [-0.66, -0.28, 0.2, 0.62], [-0.5, -0.02, 0.48]];

type V3 = readonly [number, number, number];
type Track = <T extends { dispose: () => void }>(item: T) => T;
/** The four slabs between the columns, from the middle. */
const SLAB_HALF = MEMORIAL.order.half - 0.06;

/** Glass of a corner lantern: six panes, wider at the top. Real metres, on the lamp's own axis. */
const lanternGlass = () => new THREE.CylinderGeometry(0.25, 0.115, 0.42, 6, 1, true).translate(0, MEMORIAL_LAMPS.flameM, 0);

/** The glass of the lamps that burn, for a material that glows with the street's lamps. */
export function buildMemorialLitGlass(track: Track, glow: THREE.Material): THREE.Mesh {
  const panes = MEMORIAL_LAMPS.lit.map(([x, z]) => lanternGlass().translate(x * MEMORIAL_LAMPS.at, 0, z * MEMORIAL_LAMPS.at));
  const merged = track(mergeGeometries(panes));
  panes.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, glow);
  mesh.name = 'troopers-memorial-lamps';
  return mesh;
}

/** The inscription as one cell of the letter picture that the stores' names are on (storeLetters.ts). */
export const memorialLettering = (): Lettering => ({
  text: 'memorial', style: 'gilt', bow: 0, w: MEMORIAL.order.panelHalf * 2, h: MEMORIAL.order.top - MEMORIAL.pedestal.top, lines: MEMORIAL_INSCRIPTION, pxPerM: 320,
});
/** Its sheet of letters, on the slab at the front. */
export function buildMemorialInscription(track: Track, cell: LetterCell, sign: THREE.Material): THREE.Mesh {
  const { w, h } = memorialLettering();
  const g = track(new THREE.PlaneGeometry(w, h));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? cell.u1 : cell.u0, uv.getY(i) ? cell.v1 : cell.v0);
  const mesh = new THREE.Mesh(g.translate(0, MEMORIAL.pedestal.top + h / 2, SLAB_HALF + 0.004), sign);
  mesh.name = 'troopers-memorial-inscription';
  return mesh;
}

/** Share of a column that is fluted, and the radius of a capital's scroll, m: Waitaki 100061 and 100658. */
const COLUMN_FLUTED = 0.47;
const SCROLL = 0.068;

const CARVING_MODEL = 'memorial-statues-1905';
/** Where each carved piece of the model stands: x, y, z and how far it is turned. The trophy is on the front and on the rear. */
export const CARVING_PLACES: readonly { piece: 'lion' | 'trooper' | 'trophy'; at: V3; turn: number }[] = [
  { piece: 'lion', at: [0, MEMORIAL.block.foot, MEMORIAL.lionZ], turn: 0 },
  { piece: 'trooper', at: [0, MEMORIAL.rock.top, 0], turn: 0 },
  { piece: 'trophy', at: [0, MEMORIAL.cap.top, MEMORIAL.frieze.half], turn: 0 },
  { piece: 'trophy', at: [0, MEMORIAL.cap.top, -MEMORIAL.frieze.half], turn: Math.PI },
];

/** The pieces of the loaded model, each in its place, as one shape for the mesh of the carving. */
export function placeCarving(model: THREE.Object3D): THREE.BufferGeometry {
  model.updateMatrixWorld(true);
  const placed = CARVING_PLACES.map(({ piece, at, turn }) => {
    const mesh = model.getObjectByName(piece) as THREE.Mesh | undefined;
    if (!mesh?.isMesh) throw new Error(`memorial: no ${piece} in the model`);
    // Packed corners are whole numbers in a small range: written out before they are moved.
    const g = new THREE.BufferGeometry();
    const index = mesh.geometry.index!;
    g.setIndex(Array.from({ length: index.count }, (_, i) => index.getX(i)));
    for (const name of ['position', 'normal', 'color'] as const) {
      const from = mesh.geometry.getAttribute(name);
      const to = new Float32Array(from.count * 3);
      for (let i = 0; i < from.count; i++) to.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
      g.setAttribute(name, new THREE.BufferAttribute(to, 3));
    }
    return g.applyMatrix4(mesh.matrixWorld).rotateY(turn).translate(...at);
  });
  const joined = mergeGeometries(placed);
  placed.forEach((g) => g.dispose());
  return joined;
}

/** The stonework with its lamps, and the marble carving. `carving.setFar` changes it for its plainer shape, from the distance at which the carved fronts change. */
export function buildTroopersMemorial(track: Track): { stone: THREE.Mesh; carving: { mesh: THREE.Mesh; setFar: (far: boolean) => void } } {
  const stoneParts: THREE.BufferGeometry[] = [];
  const standIn: THREE.BufferGeometry[] = [];
  let parts = stoneParts;
  const tint = new THREE.Color();
  const add = (geo: THREE.BufferGeometry, color: number, tone = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    tint.setHex(color).multiplyScalar(tone);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  };
  const box = (w: number, h: number, d: number, color: number, at: V3, turn: V3 = [0, 0, 0], tone = 1) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(at[0], at[1], at[2]);
    add(g, color, tone);
  };
  /** An egg shape: `r` are its half sizes. */
  const lump = (r: V3, at: V3, turn: V3 = [0, 0, 0], tone = 1, w = 9, h = 6) => {
    const g = new THREE.SphereGeometry(1, w, h);
    g.scale(r[0], r[1], r[2]).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(at[0], at[1], at[2]);
    add(g, STONE.marble, tone);
  };
  const up = new THREE.Vector3(0, 1, 0);
  /** A tapered limb from `a` to `b`. */
  const limb = (a: V3, b: V3, ra: number, rb: number, color: number = STONE.marble, tone = 1, sides = 7) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(rb, ra, dir.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    g.translate(from.x + dir.x / 2, from.y + dir.y / 2, from.z + dir.z / 2);
    add(g, color, tone);
  };
  /** Turned shape on a vertical axis. */
  const turned = (profile: readonly [number, number][], color: number, at: V3, sides = 12, tone = 1) => {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
    add(g.translate(at[0], at[1], at[2]), color, tone);
  };

  /**
   * Four sides of masonry between two square outlines, laid in blocks of slightly different tone, as the joints and
   * stones show in the photographs. `half` gives the half width at each height.
   */
  const masonry = (heights: readonly number[], half: (y: number) => number, blocks: number, color: number, spread: number) => {
    for (let c = 0; c + 1 < heights.length; c++) {
      const [y0, y1] = [heights[c], heights[c + 1]];
      const [h0, h1] = [half(y0), half(y1)];
      for (let s = 0; s < 4; s++) {
        for (let b = 0; b < blocks; b++) {
          const shift = c % 2 && b > 0 ? 0.5 / blocks : 0;
          const shiftEnd = c % 2 && b + 1 < blocks ? 0.5 / blocks : 0;
          const u0 = (b / blocks + shift) * 2 - 1;
          const u1 = ((b + 1) / blocks + shiftEnd) * 2 - 1;
          const g = new THREE.BufferGeometry();
          const p = [u0 * h0, y0, h0, u1 * h0, y0, h0, u1 * h1, y1, h1, u0 * h0, y0, h0, u1 * h1, y1, h1, u0 * h1, y1, h1];
          g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
          g.computeVertexNormals();
          g.rotateY((s * Math.PI) / 2);
          add(g, color, 1 - spread / 2 + spread * (((c * 7 + b * 5 + s * 3) % 8) / 7));
        }
      }
    }
  };
  const flat = (h: number) => () => h;
  const lid = (half: number, y: number, color: number, tone = 1) => {
    const g = new THREE.PlaneGeometry(half * 2, half * 2);
    add(g.rotateX(-Math.PI / 2).translate(0, y, 0), color, tone);
  };

  // ---------------------------------------------------------------- the stonework
  const M = MEMORIAL;
  /** A square slab between two heights. */
  const slab = (half: number, y0: number, y1: number, color: number, tone = 1) =>
    box(half * 2, y1 - y0, half * 2, color, [0, (y0 + y1) / 2, 0], [0, 0, 0], tone);
  // Starts below the road, so the crown and the fall of the street leave no gap.
  masonry([-0.4, M.foot.top], flat(M.foot.half), 5, STONE.bluestone, 0.14);
  lid(M.foot.half, M.foot.top, STONE.bluestone, 1.08);
  masonry([M.foot.top, M.step.top], flat(M.step.half), 4, STONE.bluestone, 0.14);
  lid(M.step.half, M.step.top, STONE.bluestone, 1.08);
  masonry([M.step.top, M.lip.top], flat(M.lip.half), 3, STONE.bluestone, 0.12);
  const splay = (y: number) => M.lip.half - ((y - M.lip.top) / (M.block.foot - M.lip.top)) * (M.lip.half - M.block.half);
  masonry([M.lip.top, M.block.foot], splay, 3, STONE.bluestone, 0.1);
  // The platform of the lion, in two tiers, standing out of the slope.
  const { platformHalf, lowerHalf, front } = M.lion;
  box(lowerHalf * 2, M.lip.top - M.step.top, front - 1.8, STONE.bluestone, [0, (M.lip.top + M.step.top) / 2, (front + 1.8) / 2], [0, 0, 0], 0.96);
  box(platformHalf * 2, M.block.foot - M.lip.top, front - 1.86, STONE.bluestone, [0, (M.block.foot + M.lip.top) / 2, (front + 1.74) / 2], [0, 0, 0], 0.92);
  masonry([M.block.foot, (M.block.foot + M.block.top) / 2 + 0.06, M.block.top], flat(M.block.half), 2, STONE.blockStone, 0.1);
  // Weathered shoulder and the ox moulding, then the curve in four courses, steep at the top.
  masonry([M.block.top, M.block.top + 0.1], (y) => M.block.half - (y - M.block.top) * 1.4, 1, STONE.blockStone, 0);
  slab(M.sweep.footHalf + 0.08, M.block.top + 0.08, M.sweep.foot, STONE.greyGranite, 0.92);
  const { footHalf, topHalf, foot, top } = M.sweep;
  const sweep = (y: number) => topHalf + (footHalf - topHalf) * Math.pow(Math.max(0, 1 - (y - foot) / (top - foot)), 2.1);
  masonry([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => foot + ((top - foot) * i) / 8), sweep, 4, STONE.greyGranite, 0.13);
  // Joints of its four courses, as dark lines: across, and between the stones of each course, on every side.
  const course = (i: number) => foot + ((top - foot) * i) / 4;
  for (const i of [1, 2, 3]) slab(sweep(course(i)) + 0.004, course(i) - 0.007, course(i) + 0.007, STONE.greyGranite, 0.55);
  SWEEP_JOINTS.forEach((joints, i) => {
    for (const u of joints)
      for (let side = 0; side < 4; side++)
        for (const [y0, y1] of [[course(i), course(i + 0.5)], [course(i + 0.5), course(i + 1)]]) {
          const [z0, z1, h] = [sweep(y0) + 0.004, sweep(y1) + 0.004, 0.006];
          const [x0, x1] = [u * z0, u * z1];
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([x0 - h, y0, z0, x0 + h, y0, z0, x1 + h, y1, z1, x0 - h, y0, z0, x1 + h, y1, z1, x1 - h, y1, z1], 3));
          g.computeVertexNormals();
          add(g.rotateY((side * Math.PI) / 2), STONE.greyGranite, 0.55);
        }
  });
  slab(topHalf + 0.03, top, top + 0.06, STONE.greyGranite, 0.94);
  slab(M.cap.half, top + 0.06, M.cap.top, STONE.greyGranite, 1.08);
  slab(M.frieze.half, M.cap.top, M.frieze.top, STONE.marble, 0.97);
  // Socle and pedestal: a pier under each column, the middle lying back.
  slab(M.socle.half - 0.06, M.frieze.top, M.socle.top, STONE.greyGranite, 0.96);
  slab(M.pedestal.half - 0.07, M.socle.top, M.pedestal.top - 0.1, STONE.darkGranite, 0.85);
  const pierHalf = 0.175;
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const under = (half: number, w: number, y0: number, y1: number, color: number, tone: number) =>
        box(w * 2, y1 - y0, w * 2, color, [x * (half - w), (y0 + y1) / 2, z * (half - w)], [0, 0, 0], tone);
      under(M.socle.half, pierHalf + 0.05, M.frieze.top, M.socle.top, STONE.greyGranite, 1.04);
      under(M.pedestal.half, pierHalf, M.socle.top, M.pedestal.top - 0.1, STONE.darkGranite, 1.1);
      under(M.pedestal.capHalf, pierHalf + 0.09, M.pedestal.top - 0.1, M.pedestal.top, STONE.darkGranite, 1.45);
    }
  slab(M.pedestal.capHalf - 0.07, M.pedestal.top - 0.1, M.pedestal.top - 0.005, STONE.darkGranite, 1.4);
  // Each pier and the middle of the pedestal has a polished panel in a paler, axed border.
  for (let side = 0; side < 4; side++)
    for (const [x, half, out] of [[-1, 0.13, 0], [0, 0.375, -0.07], [1, 0.13, 0]] as const) {
      const [y0, y1, z] = [M.socle.top + 0.07, M.pedestal.top - 0.17, M.pedestal.half + out + 0.003];
      const at = x * (M.pedestal.half - pierHalf);
      const face = (w: number, h: number, lift: number, tone: number) => add(new THREE.PlaneGeometry(w, h).translate(at, (y0 + y1) / 2, z + lift).rotateY((side * Math.PI) / 2), STONE.darkGranite, tone);
      face(half * 2, y1 - y0, 0, 1.75);
      face(half * 2 - 0.05, y1 - y0 - 0.05, 0.003, 0.62);
    }
  // Four slabs, and a red column with an Ionic cap at each corner: fluted below, plain above.
  const { half: at, column: r, panelHalf, top: capTop } = M.order;
  const from = M.pedestal.top;
  slab(SLAB_HALF, from, capTop, STONE.tablet);
  for (const x of [-at, at])
    for (const z of [-at, at]) {
      turned([[r * 1.3, 0], [r * 1.3, 0.05], [r * 1.12, 0.06], [r * 1.2, 0.1], [r * 1.02, 0.14]], STONE.redGranite, [x, from, z], 12, 0.86);
      // Flutes up to a little over half way, a plain polished shaft above them.
      const [y0, y1] = [from + 0.14, from + COLUMN_FLUTED * (capTop - from)];
      for (let i = 0; i < 24; i++) {
        const rib = (k: number) => { const q = k % 2 ? r * 0.86 : r; return [x + Math.sin((k * Math.PI) / 12) * q, z + Math.cos((k * Math.PI) / 12) * q]; };
        const [[ax, az], [bx, bz]] = [rib(i), rib(i + 1)];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], 3));
        g.computeVertexNormals();
        add(g, STONE.redGranite, i % 2 ? 0.95 : 0.78);
      }
      turned([[0, y1 - from], [r * 1.04, y1 - from], [r * 0.9, capTop - from - 0.16]], STONE.redGranite, [x, from, z], 10, 1.12);
      // Ionic capital: a slab, and scrolls that hang out over the corners.
      box(r * 2.7, 0.045, r * 2.7, STONE.redGranite, [x, capTop - 0.0225, z], [0, 0, 0], 1.25);
      turned([[r * 0.95, capTop - from - 0.17], [r * 1.2, capTop - from - 0.1], [r * 1.2, capTop - from - 0.045]], STONE.redGranite, [x, from, z], 10, 1.1);
      for (const turn of [0, 1, 2, 3]) {
        const a = Math.PI / 4 + (turn * Math.PI) / 2;
        const scroll = new THREE.CylinderGeometry(SCROLL, SCROLL, 0.07, 10).rotateX(Math.PI / 2).rotateY(a + Math.PI / 2);
        add(scroll.translate(x + Math.sin(a) * r * 1.85, capTop - 0.045 - SCROLL, z + Math.cos(a) * r * 1.85), STONE.redGranite, 1.2);
      }
    }
  // Entablature: architrave, frieze, stepped cornice, and a gable on each face against the attic.
  const E = M.entablature;
  slab(E.half, capTop, capTop + 0.09, STONE.marble, 0.92);
  slab(E.half - 0.03, capTop + 0.09, E.top - 0.24, STONE.marble, 0.97);
  slab(E.half + 0.06, E.top - 0.24, E.top - 0.16, STONE.marble, 0.92);
  slab(E.corniceHalf - 0.06, E.top - 0.16, E.top - 0.08, STONE.marble, 0.98);
  slab(E.corniceHalf, E.top - 0.08, E.top, STONE.marble, 1.03);
  const gable = (half: number, high: number) => new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, high)]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const field = new THREE.ExtrudeGeometry(gable(E.half * 0.62, E.gable - 0.05), { depth: E.corniceHalf - 0.1, bevelEnabled: false });
    add(field.rotateY(a).translate(0, E.top, 0), STONE.marble, 0.84);
    const slope = Math.atan2(E.gable, E.half * 0.68);
    for (const x of [-1, 1]) {
      const long = Math.hypot(E.gable, E.half * 0.68);
      const g = new THREE.BoxGeometry(long + 0.03, 0.085, E.corniceHalf).rotateZ(-x * slope);
      add(g.translate(x * E.half * 0.34, E.top + E.gable / 2, E.corniceHalf / 2).rotateY(a), STONE.marble, 1.02);
    }
  }
  slab(M.attic.half, E.top, E.top + 0.31, STONE.marble, 0.97);
  slab(M.attic.half - 0.035, E.top + 0.31, M.attic.top, STONE.marble, 1);
  // Rock as the pick left it, under the trooper: a block whose faces go in and out.
  const rock = new THREE.BoxGeometry(M.rock.half * 2, M.rock.top - M.attic.top, M.rock.half * 2, 5, 2, 5).toNonIndexed();
  const lumpy = rock.attributes.position;
  for (let i = 0; i < lumpy.count; i++) {
    const [x, y, z] = [lumpy.getX(i), lumpy.getY(i), lumpy.getZ(i)];
    const inwards = 0.045 * (0.5 + 0.5 * Math.sin(x * 23 + y * 31 + z * 41 + Math.sin(x * 57 - z * 37) * 2));
    const middle = Math.hypot(x, z) < M.rock.half * 0.7; // where he stands it is level
    const upper = y > 0.1 && !middle;
    lumpy.setXYZ(i, x * (1 - inwards * 1.6), y - (upper ? inwards : 0), z * (1 - inwards * 1.6));
  }
  rock.computeVertexNormals();
  add(rock.translate(0, (M.rock.top + M.attic.top) / 2, 0), STONE.marble, 0.93);

  // Fluted basin of the fountain, standing out in front of the lion on a corbel.
  const bowl = M.basin;
  turned([[0, -0.66], [0.05, -0.64], [0.09, -0.56], [0.2, -0.45], [0.21, -0.42], [0.29, -0.41], [0.345, -0.34], [0.355, -0.28], [0.32, -0.22], [0.315, -0.09], [bowl.radius, -0.045], [bowl.radius, 0], [0.33, -0.03], [0, -0.08]], STONE.marble, [0, bowl.rim, front - 0.12], 16, 0.97);
  // Flutes of its belly.
  for (let i = -5; i <= 5; i++) lump([0.032, 0.06, 0.03], [Math.sin(i * 0.28) * 0.338, bowl.rim - 0.315, front - 0.12 + Math.cos(i * 0.28) * 0.338], [0, i * 0.28, 0], 1.03, 5, 4);

  // ---------------------------------------------------------------- the four corner lamps on their piers, and the side rails
  /** Bar without ends, for thin iron. */
  const bar = (a: V3, b: V3, r: number) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), 3, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    add(g.translate(from.x + dir.x / 2, from.y + dir.y / 2, from.z + dir.z / 2), STONE.iron);
  };
  const { flameM: F, lit } = MEMORIAL_LAMPS;
  const { at: P, half: pierFoot, topHalf: pierTopHalf, top: T, lampTop } = M.pier;
  for (const x of [-P, P])
    for (const z of [-P, P]) {
      const high = T - M.foot.top;
      const pier = new THREE.CylinderGeometry(pierTopHalf * Math.SQRT2, pierFoot * Math.SQRT2, high, 4, 1, true).toNonIndexed();
      pier.computeVertexNormals();
      add(pier.rotateY(Math.PI / 4).translate(x, M.foot.top + high / 2, z), STONE.pierGranite);
      box(pierTopHalf * 2 + 0.02, 0.05, pierTopHalf * 2 + 0.02, STONE.pierGranite, [x, T - 0.02, z], [0, 0, 0], 1.12);
      // Flared foot, slender post with two collars, the bar for the lamplighter's ladder.
      turned([[0.17, T], [0.15, T + 0.08], [0.075, T + 0.2], [0.07, T + 0.42], [0.085, T + 0.46], [0.05, T + 0.52], [0.042, T + 1.2], [0.07, T + 1.27], [0.04, T + 1.35], [0.04, F - 0.32], [0.12, F - 0.22]], STONE.iron, [x, 0, z], 6);
      bar([x - 0.3, T + 1.3, z], [x + 0.3, T + 1.3, z], 0.02);
      // Lantern: bars on the edges of the glass, a crown of small spikes, a domed top with a finial.
      if (!lit.some(([lx, lz]) => lx * P === x && lz * P === z)) add(lanternGlass().translate(x, 0, z), STONE.glass);
      for (let i = 0; i < 6; i++) {
        const [s, c] = [Math.sin((i * Math.PI) / 3), Math.cos((i * Math.PI) / 3)];
        bar([x + s * 0.122, F - 0.22, z + c * 0.122], [x + s * 0.258, F + 0.21, z + c * 0.258], 0.013);
        add(new THREE.ConeGeometry(0.034, 0.12, 3, 1, true).translate(x + s * 0.27, F + 0.27, z + c * 0.27), STONE.iron);
      }
      turned([[0.31, F + 0.2], [0.29, F + 0.24], [0.12, F + 0.31], [0.105, F + 0.36], [0.02, F + 0.42], [0, lampTop]], STONE.iron, [x, 0, z], 6);
    }
  // Stanchions, twisted rail and hung chains on the three closed sides; the south side is open to the fountain.
  const K = M.stanchion;
  const y0 = M.foot.top;
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const place = (u: number, y: number): V3 => [Math.sin(a) * P + Math.cos(a) * u, y, Math.cos(a) * P - Math.sin(a) * u];
    const ends = [-P + pierFoot, -P / 3, P / 3, P - pierFoot];
    for (const u of [-P / 3, P / 3]) {
      const [x, , z] = place(u, 0);
      turned([[0.05, y0], [0.028, y0 + 0.08], [0.025, y0 + K.chain - 0.04], [0.05, y0 + K.chain], [0.025, y0 + K.chain + 0.05], [0, y0 + K.high]], STONE.iron, [x, 0, z], 5);
    }
    for (let i = 0; i < 3; i++) {
      bar(place(ends[i], y0 + K.rail), place(ends[i + 1], y0 + K.rail), 0.018);
      for (let j = 0; j < 5; j++) {
        const hang = (t: number) => place(ends[i] + (ends[i + 1] - ends[i]) * t, y0 + K.chain - K.sag * 4 * t * (1 - t));
        bar(hang(j / 5), hang((j + 1) / 5), 0.022);
      }
    }
  }

  // Plain shapes in the place of the carving, seen only if its model cannot be had.
  parts = standIn;
  const [feet, paws, L] = [M.rock.top, M.block.foot, M.lionZ];
  box(M.lion.half * 2, 0.1, 0.7, STONE.marble, [0, paws + 0.05, L]);
  lump([0.85, 0.25, 0.24], [0.1, paws + 0.35, L], [0, 0, -0.15]);
  lump([0.3, 0.42, 0.28], [-0.7, paws + 0.7, L]);
  lump([0.2, 0.2, 0.2], [-0.5, paws + 0.95, L + 0.16]);
  for (const s of [-1, 1]) limb([s * 0.14, feet, 0], [s * 0.1, feet + 1, 0], 0.09, 0.14);
  limb([0, feet + 0.95, 0], [0, feet + 1.85, 0], 0.22, 0.2);
  limb([-0.47, feet + 1.17, 0.16], [0.79, feet + 1.42, 0.5], 0.03, 0.02, STONE.marble, 1, 5);
  lump([0.11, 0.15, 0.12], [-0.03, feet + 2.05, 0]);
  turned([[0.18, 0], [0.12, 0.03], [0.1, M.top - feet - 2.14], [0, M.top - feet - 2.14]], STONE.marble, [-0.03, feet + 2.14, 0], 9);

  const material = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  const finish = (list: THREE.BufferGeometry[], name: string): THREE.Mesh => {
    const merged = track(mergeGeometries(list));
    list.forEach((g) => g.dispose());
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const stone = finish(stoneParts, 'troopers-memorial');
  const mesh = finish(standIn, 'troopers-memorial-carving');
  let shapes = [mesh.geometry, mesh.geometry];
  let isFar = false;
  standInFor(CARVING_MODEL, mesh);
  loadModel(CARVING_MODEL).then(({ scene }) => {
    const near = track(placeCarving(scene));
    const at = near.getAttribute('position').array;
    const [shadow, far] = coarserIndices(at, near.index!.array, [DRAW_RULES.skinShadowErrorM, DRAW_RULES.tiers[0].outlineErrorM], near.getAttribute('color').array);
    const plain = track(new THREE.BufferGeometry());
    for (const name of ['position', 'normal', 'color']) plain.setAttribute(name, near.getAttribute(name));
    plain.setIndex(far);
    shapes = [near, plain];
    for (const g of shapes) {
      g.computeBoundingSphere();
      setShadowShape(g, shadow);
    }
    mesh.geometry = shapes[isFar ? 1 : 0];
    throwSimpleShadow(mesh);
    bringIntoSight(mesh);
  }).catch(() => undefined); // the stand-in stays
  return { stone, carving: { mesh, setFar: (now) => { mesh.geometry = shapes[(isFar = now) ? 1 : 0]; } } };
}
