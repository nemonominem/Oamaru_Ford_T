import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { thinOut } from './render/drawBudget';
import { throwSimpleShadow } from './render/shadowShape';
import { MEMORIAL_LAMPS, MEMORIAL_SCALE } from './troopersMemorial';

/**
 * C-065: the South African War (Troopers') Memorial as one mesh (one draw call). The outline, the lion and its basin, the
 * trooper's stance, hat, bandolier and rifle, the red corner columns and the black name tablet follow the photographs of
 * 1986 and 2008 on nzhistory.govt.nz (H-038); sizes are measured off them against the 12 m height, so they are estimates.
 * The lines on the tablet are marks, not names: the inscription has not been read. The corner lamps and the side rails
 * follow two postcards sent on 24 August 1914; the kerb and flower bed of the later photographs are left out.
 *
 * Written in real metres, origin on the road, front (lion and tablet) at +z, which is south in the game.
 */
/** Glass of a lamp by day, and of one that does not burn. */
export const MEMORIAL_GLASS = 0xaeb8b2;

const STONE = {
  bluestone: 0x77756f,
  darkGranite: 0x4b4744,
  greyGranite: 0x8f8c86,
  redGranite: 0x6f3a31,
  tablet: 0x17171b,
  letters: 0x9d9a90,
  marble: 0xe2ded3,
  marbleShade: 0xc9c4b8,
  pierGranite: 0x80756c,
  iron: 0x1c1f1e,
  glass: MEMORIAL_GLASS,
} as const;

type V3 = readonly [number, number, number];

/** Foot and top of the dark block, and the full height, real metres (off the postcard of 1914). */
const BLOCK_FOOT_M = 1.34;
const BLOCK_TOP_M = 2.92;
const MEMORIAL_TOP_M = 12;
/** Middle line of the lion and its plinth, towards the street. */
const LION_Z = 2.14;

/** Glass of a corner lantern: six panes, wider at the top. Real metres, on the lamp's own axis. */
const lanternGlass = () => new THREE.CylinderGeometry(0.235, 0.105, 0.5, 6, 1, true).translate(0, MEMORIAL_LAMPS.flameM, 0);

/** The glass of the lamps that burn, for a material that glows with the street's lamps. */
export function buildMemorialLitGlass(track: <T extends { dispose: () => void }>(item: T) => T, glow: THREE.Material): THREE.Mesh {
  const panes = MEMORIAL_LAMPS.lit.map(([x, z]) => lanternGlass().translate(x * MEMORIAL_LAMPS.at, 0, z * MEMORIAL_LAMPS.at));
  const merged = track(mergeGeometries(panes));
  panes.forEach((g) => g.dispose());
  merged.scale(MEMORIAL_SCALE, MEMORIAL_SCALE, MEMORIAL_SCALE);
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
  /** From the top of the dark block up: drawn on the sizes of the later photographs, then set on the block below. */
  const upperParts: THREE.BufferGeometry[] = [];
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
  // Starts below the road, so the crown and the fall of the street leave no gap.
  masonry([-0.4, 0.32], flat(3.2), 4, STONE.bluestone, 0.14);
  lid(3.2, 0.32, STONE.bluestone, 1.08);
  masonry([0.32, 0.64], flat(2.78), 4, STONE.bluestone, 0.14);
  lid(2.78, 0.64, STONE.bluestone, 1.08);
  masonry([0.64, 0.98], flat(2.5), 3, STONE.bluestone, 0.12);
  lid(2.5, 0.98, STONE.bluestone, 1.08);
  // Sloping stone from the top step to the foot of the dark block, with the lion's plinth standing out of it.
  masonry([0.98, BLOCK_FOOT_M], (y) => 2.42 - ((y - 0.98) / (BLOCK_FOOT_M - 0.98)) * 0.48, 4, STONE.bluestone, 0.1);
  box(2.76, BLOCK_FOOT_M - 0.9, 0.62, STONE.bluestone, [0.02, (BLOCK_FOOT_M + 0.9) / 2, LION_Z], [0, 0, 0], 0.94);
  masonry([BLOCK_FOOT_M, 2.12, BLOCK_TOP_M], flat(1.92), 3, STONE.darkGranite, 0.12);
  parts = upperParts;
  box(3.98, 0.12, 3.98, STONE.greyGranite, [0, 2.64, 0], [0, 0, 0], 0.86);
  // The sweep: steep at the top, flaring at the foot.
  const sweep = (y: number) => 1.1 + 0.78 * Math.pow(1 - (y - 2.7) / 1.8, 2.1);
  masonry([2.7, 2.98, 3.27, 3.58, 3.9, 4.2, 4.5], sweep, 4, STONE.greyGranite, 0.16);
  box(2.42, 0.1, 2.42, STONE.greyGranite, [0, 4.54, 0], [0, 0, 0], 1.05);
  box(2.56, 0.1, 2.56, STONE.greyGranite, [0, 4.64, 0], [0, 0, 0], 1.08);
  // White block with the carved trophy.
  box(2.16, 0.42, 2.16, STONE.marble, [0, 4.9, 0], [0, 0, 0], 0.97);
  box(1.96, 0.18, 1.96, STONE.darkGranite, [0, 5.2, 0], [0, 0, 0], 1.15);
  box(1.8, 0.62, 1.8, STONE.darkGranite, [0, 5.6, 0]);
  box(1.94, 0.14, 1.94, STONE.darkGranite, [0, 5.98, 0], [0, 0, 0], 1.2);
  // Shaft with a black tablet on each face and a red column on each corner.
  box(1.36, 2.4, 1.36, STONE.darkGranite, [0, 7.25, 0], [0, 0, 0], 0.9);
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const face = new THREE.BoxGeometry(1.2, 2.2, 0.05);
    add(face.translate(0, 7.24, 0.69).rotateY(a), STONE.tablet);
    const [x, z] = [s < 2 ? 0.76 : -0.76, s % 2 ? 0.76 : -0.76];
    turned([[0.15, 0], [0.15, 0.1], [0.11, 0.16], [0.095, 2.12]], STONE.redGranite, [x, 6.05, z], 8);
    turned([[0.1, 0], [0.17, 0.1], [0.19, 0.16], [0, 0.16]], STONE.marble, [x, 8.17, z], 8);
  }
  // Lettering on the front tablet: rows of marks, widest at the top, where the dedication stands over the names.
  const rows = [0.4, 0.86, 0.92, 0.8, 0.34, 0.6, 0.62, 0.55, 0.64, 0.58, 0.6, 0.52, 0.63, 0.57, 0.6, 0.54, 0.61, 0.5];
  rows.forEach((w, i) => {
    const y = 8.16 - i * 0.112;
    const split = i < 5 ? 0.5 : 0.36;
    for (const [from, to] of [[0, split - 0.05], [split + 0.04, 1]]) {
      const g = new THREE.PlaneGeometry(w * (to - from), 0.042);
      add(g.translate(w * ((from + to) / 2 - 0.5), y, 0.722), STONE.letters);
    }
  });
  // Entablature, cornice and the low gables that carry the figure's rock.
  box(1.78, 0.3, 1.78, STONE.marble, [0, 8.48, 0], [0, 0, 0], 0.94);
  box(1.96, 0.1, 1.96, STONE.marble, [0, 8.68, 0]);
  box(2.16, 0.12, 2.16, STONE.marble, [0, 8.79, 0], [0, 0, 0], 1.02);
  const gable = new THREE.Shape([new THREE.Vector2(-0.95, 0), new THREE.Vector2(0.95, 0), new THREE.Vector2(0, 0.36)]);
  for (const a of [0, Math.PI / 2]) {
    const g = new THREE.ExtrudeGeometry(gable, { depth: 1.9, bevelEnabled: false });
    add(g.translate(0, 8.85, -0.95).rotateY(a), STONE.marble, 0.98);
  }
  box(1.12, 0.6, 1.12, STONE.marble, [0, 9.14, 0]);
  // Rough rock under the trooper.
  for (const [x, z, r, a] of [[-0.24, 0.1, 0.34, 0.4], [0.22, 0.14, 0.33, 1.3], [0.02, -0.2, 0.38, 2.2], [0.02, 0.28, 0.24, 0.9]]) {
    const g = new THREE.DodecahedronGeometry(1, 0);
    add(g.scale(r, 0.2, r).rotateY(a).translate(x, 9.55, z), STONE.marble, 0.9 + 0.05 * a);
  }

  // ---------------------------------------------------------------- the trophy: crossed rifles, flags and leaves
  for (const s of [-1, 1]) {
    limb([s * -0.62, 4.82, 1.1], [s * 0.56, 5.02, 1.12], 0.035, 0.018, STONE.marbleShade, 1, 5);
    for (let i = 0; i < 4; i++) lump([0.13, 0.075, 0.06], [s * (0.14 + i * 0.15), 4.88 + (i % 2) * 0.07, 1.1], [0, 0, s * 0.6], 0.88, 6, 4);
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
  // Fluted basin of the fountain, standing out in front of the body.
  turned([[0, 0], [0.2, 0.0], [0.24, 0.05], [0.4, 0.14], [0.42, 0.26], [0.35, 0.33], [0.36, 0.42], [0.5, 0.48], [0.5, 0.53], [0.42, 0.5], [0, 0.44]], STONE.marble, [0.14, 1.0, L + 0.36], 14, 0.97);

  parts = upperParts;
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
  const { at: P, flameM: F, lit } = MEMORIAL_LAMPS;
  for (const x of [-P, P])
    for (const z of [-P, P]) {
      const pier = new THREE.CylinderGeometry(0.2 * Math.SQRT2, 0.232 * Math.SQRT2, 1.4, 4, 1, true).toNonIndexed();
      pier.computeVertexNormals();
      add(pier.rotateY(Math.PI / 4).translate(x, 1.0, z), STONE.pierGranite);
      box(0.43, 0.09, 0.43, STONE.pierGranite, [x, 1.74, z], [0, 0, 0], 1.12);
      // Flared foot, slender post with one collar, the bar for the lamplighter's ladder.
      turned([[0.19, 1.78], [0.18, 1.88], [0.1, 1.98], [0.055, 2.2], [0.048, 2.88], [0.085, 2.93], [0.035, 3.0], [0.032, 3.22], [0.11, 3.28]], STONE.iron, [x, 0, z], 6);
      bar([x - 0.3, 3.08, z], [x + 0.3, 3.08, z], 0.018);
      // Lantern: bars on the edges of the glass, a crown of small spikes, a pointed top.
      if (!lit.some(([lx, lz]) => lx * P === x && lz * P === z)) add(lanternGlass().translate(x, 0, z), STONE.glass);
      for (let i = 0; i < 6; i++) {
        const [s, c] = [Math.sin((i * Math.PI) / 3), Math.cos((i * Math.PI) / 3)];
        bar([x + s * 0.112, F - 0.26, z + c * 0.112], [x + s * 0.243, F + 0.25, z + c * 0.243], 0.013);
        add(new THREE.ConeGeometry(0.032, 0.15, 3, 1, true).translate(x + s * 0.265, F + 0.34, z + c * 0.265), STONE.iron);
      }
      turned([[0.285, F + 0.25], [0.27, F + 0.29], [0.1, F + 0.45], [0.075, F + 0.55], [0.02, F + 0.62], [0, F + 0.74]], STONE.iron, [x, 0, z], 6);
    }
  for (const x of [-P, P]) {
    for (const z of [-0.9, 0.9]) turned([[0.04, 0.3], [0.03, 0.98], [0.06, 1.03], [0, 1.16]], STONE.iron, [x, 0, z], 5);
    for (const y of [0.62, 0.92]) bar([x, y, -P + 0.24], [x, y, P - 0.24], 0.02);
  }

  // What was drawn above 2.58 m stands on the block's top and still ends at the full height.
  const squeeze = (MEMORIAL_TOP_M - BLOCK_TOP_M) / (MEMORIAL_TOP_M - 2.58);
  for (const g of upperParts) g.translate(0, -MEMORIAL_TOP_M, 0).scale(1, squeeze, 1).translate(0, MEMORIAL_TOP_M, 0);
  // The lion was drawn 3 m long on the step at 1 m, its middle line at L.
  for (const g of lionParts) g.translate(0, BLOCK_FOOT_M - 0.98, LION_Z - L).scale(0.9, 1, 1);

  const material = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  const finish = (list: THREE.BufferGeometry[], name: string): THREE.Mesh => {
    const merged = track(mergeGeometries(list));
    list.forEach((g) => g.dispose());
    merged.scale(MEMORIAL_SCALE, MEMORIAL_SCALE, MEMORIAL_SCALE);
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
  return { stone: finish([...stoneParts, ...upperParts], 'troopers-memorial'), lion: finish(lionParts, 'troopers-memorial-lion') };
}
