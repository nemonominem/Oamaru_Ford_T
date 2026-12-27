import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { thinOut } from './render/drawBudget';
import { throwSimpleShadow } from './render/shadowShape';
import { MEMORIAL, MEMORIAL_LAMPS } from './troopersMemorial';

/**
 * C-065, C-221: the South African War (Troopers') Memorial as one mesh (one draw call). Every size is in MEMORIAL
 * (troopersMemorial.ts), measured on photographs of 1905 and on the written sizes (H-158). Guesses: the depth of the
 * mouldings, the lion's and the trooper's own limbs, the back. The lines on the front slab are marks, not names.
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

type V3 = readonly [number, number, number];

/** Glass of a corner lantern: six panes, wider at the top. Real metres, on the lamp's own axis. */
const lanternGlass = () => new THREE.CylinderGeometry(0.25, 0.115, 0.42, 6, 1, true).translate(0, MEMORIAL_LAMPS.flameM, 0);

/** The glass of the lamps that burn, for a material that glows with the street's lamps. */
export function buildMemorialLitGlass(track: <T extends { dispose: () => void }>(item: T) => T, glow: THREE.Material): THREE.Mesh {
  const panes = MEMORIAL_LAMPS.lit.map(([x, z]) => lanternGlass().translate(x * MEMORIAL_LAMPS.at, 0, z * MEMORIAL_LAMPS.at));
  const merged = track(mergeGeometries(panes));
  panes.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, glow);
  mesh.name = 'troopers-memorial-lamps';
  return mesh;
}

/**
 * The stonework with its lamps, and the lion with its basin as a mesh of its own, so that a carved model can take the
 * lion's place (C-065, ISSUES.md).
 */
export function buildTroopersMemorial(track: <T extends { dispose: () => void }>(item: T) => T): { stone: THREE.Mesh; lion: THREE.Mesh } {
  const stoneParts: THREE.BufferGeometry[] = [];
  /** The trooper, drawn 2.42 m high from his own feet, then set on the rock and brought to the written height. */
  const manParts: THREE.BufferGeometry[] = [];
  const lionParts: THREE.BufferGeometry[] = [];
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
  // Bed joints of its three courses, as dark lines.
  for (const i of [1, 2]) {
    const y = foot + ((top - foot) * i) / 3;
    slab(sweep(y) + 0.004, y - 0.007, y + 0.007, STONE.greyGranite, 0.55);
  }
  slab(topHalf + 0.03, top, top + 0.06, STONE.greyGranite, 0.94);
  slab(M.cap.half, top + 0.06, M.cap.top, STONE.greyGranite, 1.08);
  slab(M.frieze.half, M.cap.top, M.frieze.top, STONE.marble, 0.97);
  // Socle and pedestal: a pier under each column, the middle lying back.
  slab(M.socle.half - 0.06, M.frieze.top, M.socle.top, STONE.greyGranite, 0.96);
  slab(M.pedestal.half - 0.07, M.socle.top, M.pedestal.top - 0.1, STONE.darkGranite, 0.85);
  const pierHalf = 0.21;
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const under = (half: number, w: number, y0: number, y1: number, color: number, tone: number) =>
        box(w * 2, y1 - y0, w * 2, color, [x * (half - w), (y0 + y1) / 2, z * (half - w)], [0, 0, 0], tone);
      under(M.socle.half, pierHalf + 0.05, M.frieze.top, M.socle.top, STONE.greyGranite, 1.04);
      under(M.pedestal.half, pierHalf, M.socle.top, M.pedestal.top - 0.1, STONE.darkGranite, 1.1);
      under(M.pedestal.capHalf, pierHalf + 0.09, M.pedestal.top - 0.1, M.pedestal.top, STONE.darkGranite, 1.45);
    }
  slab(M.pedestal.capHalf - 0.07, M.pedestal.top - 0.1, M.pedestal.top - 0.005, STONE.darkGranite, 1.4);
  // Four slabs, and a red column with an Ionic cap at each corner: fluted below, plain above.
  const { half: at, column: r, panelHalf, top: capTop } = M.order;
  const from = M.pedestal.top;
  slab(at - 0.06, from, capTop, STONE.tablet);
  for (const x of [-at, at])
    for (const z of [-at, at]) {
      turned([[r * 1.35, 0], [r * 1.35, 0.05], [r * 1.05, 0.11], [r, 0.14], [r, 1.05]], STONE.redGranite, [x, from, z], 12, 0.86);
      turned([[r * 1.04, 1.05], [r * 0.9, capTop - from - 0.14]], STONE.redGranite, [x, from, z], 12, 1.12);
      box(r * 2.5, 0.05, r * 2.5, STONE.redGranite, [x, capTop - 0.025, z], [0, 0, 0], 1.25);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const g = new THREE.CylinderGeometry(0.06, 0.06, r * 2.3, 8).rotateX(dx ? Math.PI / 2 : 0).rotateZ(dz ? Math.PI / 2 : 0);
        add(g.translate(x + dx * r * 0.95, capTop - 0.09, z + dz * r * 0.95), STONE.redGranite, 1.15);
      }
    }
  // Lettering on the front slab: rows of marks, widest at the top, where the dedication stands over the names.
  const rows = [0.34, 0.08, 0.86, 0.92, 0.86, 0.4, 0.62, 0.6, 0.66, 0.36, 0.4, 0.62, 0.42, 0.62, 0.34, 0.36, 0.46, 0.4, 0.34, 0.32, 0.36, 0.34];
  rows.forEach((w, i) => {
    const y = capTop - 0.12 - i * 0.095;
    const wide = w * panelHalf * 2;
    const right = i > 5 ? panelHalf * 0.72 - wide / 2 : 0;
    for (const [a, b] of i < 6 ? [[0, 0.46], [0.5, 1]] : [[0, 0.4], [0.5, 1]]) {
      const g = new THREE.PlaneGeometry(wide * (b - a), 0.034);
      add(g.translate(right + wide * ((a + b) / 2 - 0.5), y, at - 0.057), STONE.letters);
    }
  });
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
    const field = new THREE.ExtrudeGeometry(gable(E.half * 0.72, E.gable - 0.05), { depth: E.corniceHalf - 0.1, bevelEnabled: false });
    add(field.rotateY(a).translate(0, E.top, 0), STONE.marble, 0.94);
    const slope = Math.atan2(E.gable, E.half * 0.8);
    for (const x of [-1, 1]) {
      const long = Math.hypot(E.gable, E.half * 0.8);
      const g = new THREE.BoxGeometry(long, 0.06, E.corniceHalf).rotateZ(-x * slope);
      add(g.translate(x * E.half * 0.4, E.top + E.gable / 2, E.corniceHalf / 2).rotateY(a), STONE.marble, 1.02);
    }
  }
  slab(M.attic.half, E.top, M.attic.top, STONE.marble, 0.98);
  // Rough rock under the trooper.
  slab(M.rock.half - 0.03, M.attic.top, M.rock.top - 0.07, STONE.marble, 0.88);
  for (const [x, z, a] of [[-0.24, 0.2, 0.4], [0.22, 0.22, 1.3], [0.2, -0.22, 2.2], [-0.2, -0.2, 0.9], [0, 0, 0.2]]) {
    const g = new THREE.DodecahedronGeometry(1, 0);
    add(g.scale(0.27, 0.15, 0.27).rotateY(a).translate(x, M.rock.top - 0.13, z), STONE.marble, 0.9 + 0.05 * a);
  }

  // ---------------------------------------------------------------- the trophy, front and rear: rifles, shields, crown, leaves
  for (const f of [-1, 1]) {
    const z = f * (M.frieze.half + 0.02);
    const y = (M.cap.top + M.frieze.top) / 2;
    for (const s of [-1, 1]) {
      limb([s * 0.86, y + 0.07, z], [s * 0.1, y - 0.1, z + f * 0.03], 0.022, 0.035, STONE.marbleShade, 1, 5);
      for (let i = 0; i < 5; i++) lump([0.1, 0.06, 0.05], [s * (0.2 + i * 0.1), y - 0.05 + (i % 2) * 0.08, z], [0, 0, s * 0.6], 0.88, 6, 4);
      lump([0.11, 0.13, 0.05], [s * 0.1, y - 0.03, z + f * 0.02], [0, 0, s * 0.2], 1, 8, 5);
    }
    lump([0.09, 0.08, 0.06], [0, y + 0.13, z + f * 0.01], [0, 0, 0], 1.02, 8, 5);
  }

  // ---------------------------------------------------------------- the lion, lying along the front with its head up
  parts = lionParts;
  // Seen from the front: head at the left (-x), hind quarters at the right, basin in the middle.
  const L = 2.1; // z of its long axis, on the third step's front
  box(3.0, 0.08, 0.6, STONE.marble, [0.02, 1.02, L], [0, 0, 0], 0.95);
  lump([0.8, 0.3, 0.26], [0.22, 1.36, L - 0.03], [0, 0, -0.14], 0.97, 10, 7);
  lump([0.42, 0.34, 0.27], [0.86, 1.32, L], [0, 0, -0.35], 1, 10, 7);
  // Mane: one thick mass from the crown to the chest, with long locks hanging over it.
  lump([0.4, 0.56, 0.3], [-0.8, 1.52, L], [0, 0, 0.12], 0.95, 11, 8);
  lump([0.37, 0.4, 0.31], [-0.82, 1.92, L], [0, 0, 0.15], 0.96, 12, 8);
  for (const [x, y, z, t, len] of [[-1.08, 1.8, 0.14, 0.12, 0.34], [-1.12, 1.45, 0.12, 0.06, 0.32], [-0.94, 1.62, 0.25, 0.05, 0.4], [-0.78, 1.38, 0.27, -0.05, 0.34], [-0.62, 1.5, 0.24, -0.15, 0.32], [-0.5, 1.36, 0.17, -0.25, 0.24]])
    lump([0.085, len, 0.07], [x, y, L + z], [0, 0, t], 0.93, 6, 6);
  // Head turned a little to the street: brow, long muzzle, nose, chin; the ears lie in the mane.
  lump([0.23, 0.22, 0.2], [-0.62, 1.99, L + 0.12], [0, -0.3, 0], 1, 10, 7);
  lump([0.15, 0.13, 0.14], [-0.49, 1.92, L + 0.18], [0, -0.3, -0.1], 1, 9, 6);
  lump([0.045, 0.04, 0.06], [-0.355, 1.97, L + 0.23], [0, -0.3, 0], 0.72, 6, 4);
  lump([0.13, 0.08, 0.11], [-0.5, 1.8, L + 0.17], [0, -0.3, -0.05], 0.88, 7, 5);
  for (const z of [0.2, -0.12]) lump([0.05, 0.055, 0.05], [-0.8, 2.25, L + z], [0, 0, 0.3], 0.94, 6, 4);
  // Fore paws to the left, a hind paw and the tail to the right.
  for (const z of [0.18, -0.12]) {
    limb([-0.8, 1.22, L + z], [-1.32, 1.13, L + z + 0.04], 0.12, 0.085, STONE.marble, 0.98);
    lump([0.14, 0.075, 0.1], [-1.4, 1.12, L + z + 0.04], [0, 0, 0], 1, 8, 5);
  }
  limb([0.9, 1.2, L + 0.16], [1.3, 1.12, L + 0.2], 0.12, 0.07, STONE.marble, 0.98);
  lump([0.16, 0.065, 0.09], [1.4, 1.12, L + 0.2], [0, 0, 0], 1, 8, 5);
  limb([1.18, 1.3, L - 0.05], [1.5, 1.1, L + 0.02], 0.05, 0.03, STONE.marble, 0.92, 5);
  // Fluted basin of the fountain, standing out in front of the body on a corbel. In the memorial's own frame, not the lion's.
  parts = stoneParts;
  const bowl = M.basin;
  turned([[0, -0.64], [0.05, -0.62], [0.1, -0.54], [0.23, -0.45], [0.24, -0.41], [0.28, -0.41], [0.335, -0.33], [0.345, -0.25], [0.31, -0.14], [0.32, -0.07], [bowl.radius, -0.04], [bowl.radius, 0], [0.33, -0.03], [0, -0.08]], STONE.marble, [0, bowl.rim, front - 0.12], 16, 0.97);
  // Flutes of its belly.
  for (let i = -5; i <= 5; i++) lump([0.026, 0.09, 0.03], [Math.sin(i * 0.28) * 0.335, bowl.rim - 0.28, front - 0.12 + Math.cos(i * 0.28) * 0.335], [0, i * 0.28, 0], 1.03, 5, 4);

  parts = manParts;
  // ---------------------------------------------------------------- "Trooper Jack", about 2.35 m, facing the street
  const Y = 9.73;
  // Boots, puttees and breeches, feet apart; a tree stump behind the left leg holds the marble up.
  for (const s of [-1, 1]) {
    lump([0.09, 0.07, 0.17], [s * 0.19, Y + 0.05, 0.07], [0, s * 0.25, 0], 0.96, 7, 5);
    limb([s * 0.19, Y + 0.05, 0], [s * 0.17, Y + 0.56, 0.02], 0.085, 0.105, STONE.marble, 0.95);
    limb([s * 0.17, Y + 0.54, 0.02], [s * 0.11, Y + 1.12, 0], 0.115, 0.165, STONE.marble, 1);
  }
  limb([0.08, Y - 0.05, -0.17], [0.05, Y + 0.95, -0.13], 0.13, 0.09, STONE.marble, 0.82, 6);
  // Tunic: skirt, belt, chest, collar.
  turned([[0.27, 0], [0.235, 0.27], [0.24, 0.34], [0.275, 0.58], [0.2, 0.74], [0.09, 0.79], [0.085, 0.86]], STONE.marble, [0, Y + 0.9, 0], 11);
  turned([[0.24, 0], [0.262, 0.02], [0.262, 0.07], [0.24, 0.09]], STONE.marbleShade, [0, Y + 1.15, 0], 11, 0.92);
  // Bandolier from the left shoulder to the right hip.
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = 0.17 - t * 0.36;
    box(0.1, 0.085, 0.06, STONE.marbleShade, [x, Y + 1.58 - t * 0.34, 0.255 - Math.abs(x) * 0.28], [0, x * 0.9, 0.72], 0.9);
  }
  // Right hand up on the bandolier, left hand under the rifle, which he holds across his body.
  limb([-0.27, Y + 1.56, 0], [-0.44, Y + 1.24, 0.1], 0.095, 0.08);
  limb([-0.44, Y + 1.24, 0.1], [-0.17, Y + 1.42, 0.3], 0.078, 0.055);
  lump([0.065, 0.06, 0.06], [-0.15, Y + 1.43, 0.31], [0, 0, 0], 1, 7, 5);
  limb([0.27, Y + 1.56, 0], [0.42, Y + 1.24, 0.12], 0.095, 0.08);
  limb([0.42, Y + 1.24, 0.12], [0.24, Y + 1.25, 0.36], 0.078, 0.055);
  lump([0.065, 0.06, 0.06], [0.22, Y + 1.26, 0.38], [0, 0, 0], 1, 7, 5);
  limb([-0.42, Y + 1.0, 0.27], [-0.16, Y + 1.1, 0.33], 0.075, 0.04, STONE.marbleShade, 0.92, 5);
  limb([-0.16, Y + 1.1, 0.33], [0.42, Y + 1.33, 0.4], 0.04, 0.032, STONE.marbleShade, 0.92, 5);
  limb([0.42, Y + 1.33, 0.4], [0.82, Y + 1.49, 0.44], 0.018, 0.016, STONE.marbleShade, 0.92, 5);
  // Head, turned to his left, under a felt hat with a plume at the side.
  lump([0.105, 0.14, 0.12], [0.01, Y + 1.88, 0.02], [0, 0.35, 0], 1.02, 10, 7);
  lump([0.024, 0.035, 0.03], [0.055, Y + 1.87, 0.135], [0, 0, 0], 1, 5, 4);
  const hat = new THREE.LatheGeometry(
    [[0, 0.235], [0.09, 0.225], [0.125, 0.17], [0.135, 0.04], [0.24, 0.0], [0.245, -0.015], [0.13, 0.01]].map(([r, y]) => new THREE.Vector2(r, y)),
    13
  );
  add(hat.rotateZ(0.07).translate(0.01, Y + 1.97, 0.02), STONE.marble, 0.97);
  lump([0.05, 0.13, 0.08], [-0.12, Y + 2.14, 0.04], [0, 0, 0.35], 0.9, 6, 5);

  parts = stoneParts;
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
        add(new THREE.ConeGeometry(0.034, 0.12, 3, 1, true).translate(x + s * 0.3, F + 0.27, z + c * 0.3), STONE.iron);
      }
      turned([[0.315, F + 0.2], [0.29, F + 0.24], [0.12, F + 0.31], [0.105, F + 0.36], [0.02, F + 0.42], [0, lampTop]], STONE.iron, [x, 0, z], 6);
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

  // The trooper was drawn from 9.73 m; his plume's top was measured then at `drawnTop`.
  const drawnTop = Math.max(...manParts.map((g) => (g.computeBoundingBox(), g.boundingBox!.max.y)));
  const grow = (M.top - M.rock.top) / (drawnTop - 9.73);
  for (const g of manParts) g.translate(0, -9.73, 0).scale(grow, grow, grow).translate(0, M.rock.top, 0);
  // The lion was drawn on a step at 1 m with its long axis at L: set on the platform, at the measured length and height.
  const box3 = new THREE.Box3();
  for (const g of lionParts) box3.union((g.computeBoundingBox(), g.boundingBox!));
  const size = box3.getSize(new THREE.Vector3());
  const middle = box3.getCenter(new THREE.Vector3());
  for (const g of lionParts)
    g.translate(-middle.x, -box3.min.y, -L).scale((M.lion.half * 2) / size.x, M.lion.high / size.y, 1).translate(0, M.block.foot, 2.25);

  const material = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  const finish = (list: THREE.BufferGeometry[], name: string): THREE.Mesh => {
    const merged = track(mergeGeometries(list));
    list.forEach((g) => g.dispose());
      merged.computeBoundingSphere();
    // The lion only: on the stone, the raised letters and the statue's outline against the sky are the first to go, and that showed.
    if (list === lionParts) thinOut(merged, track, 0.12);
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    if (list === lionParts) throwSimpleShadow(mesh);
    else mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  return { stone: finish([...stoneParts, ...manParts], 'troopers-memorial'), lion: finish(lionParts, 'troopers-memorial-lion') };
}
