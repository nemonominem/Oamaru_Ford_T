import * as THREE from 'three';
import { BREAKWATER_LIGHT, CAPE_FOOT, HARBOUR_SHORE, HOLMES_WHARF, MOLE_STONE, SHORE_PROFILES, harbourWork, type HarbourWork, type ShoreKind } from './harbour1914';
import { HARBOUR_WATER_SURFACE_Y, getRenderedGroundHeight, getTerrainHeightAndSurface, harbourShoreY } from './terrain';
import { patches } from './render/grass';
import { GRASS_PALETTE } from './render/palette';
import type { StoneMaterial } from './render/stoneMaterial';
import type { StonePicture } from './render/stonePicture';

/**
 * C-190 to C-192: draws the harbour works and the shore of harbour1914.ts. Nobody can walk or drive on them, so there are
 * no colliders here; the car stops at the top of the shore by the boxes in terrain.ts.
 * Every part is one skin in one mesh per material: all stone, concrete and iron share one material, with their colours on
 * the corners and one grain picture over them. Colour carries what the sea does: weed and wet below, pale and dry on top.
 */
const SEA = HARBOUR_WATER_SURFACE_Y;
/** The skins go down this far, under the lowest trough of the swell. */
const FOOT_Y = SEA - 1.1;
/** One repeat of the grain picture, metres: across and along the face. Its lines are cracks, so on concrete they are drawn
 * out into the streaks the sea leaves: down the walls, and lengthwise on the top. On stone and grass they stay fine. */
const GRAIN_CONCRETE_M = [2.5, 20] as const;
const GRAIN_GROUND_M = [2, 2] as const;
const GRAIN_BOARDS_M = [1.3, 20] as const;
/** The same for the picture of loose stones (render/stonePicture.ts), whose stones are 1 to 6 hundredths of a repeat, half-length: shingle
 * of a few centimetres, broken stone up to 35. On a single block it is only its rough skin. */
const STONES_M: Partial<Record<string, readonly [number, number]>> = { gravel: [0.7, 0.7], shingle: [1.1, 1.1], coarseShingle: [1.9, 1.9], brokenStone: [3.2, 3.2], block: [0.5, 0.5] };
const BOARDED: readonly string[] = ['plank', 'timber', 'shedWall', 'shedRoof'];

/** The mean colour of the grain picture (textures.ts, wornEarth). Paints are divided by it, so each comes out as written here. */
const GRAIN_MEAN = new THREE.Color(0xb3a48c);

const PAINT = {
  concreteTop: 0x5f5d55,
  concreteSide: 0x45443e,
  concreteWet: 0x23251f,
  weed: 0x1d2117,
  rail: 0x4a4038,
  gravel: 0x7e6e54,
  shingle: 0x8f8b82,
  coarseShingle: 0x87847c,
  brokenStone: 0x827867,
  block: 0x8a806f,
  boulder: 0x7d776b,
  rock: 0x746c5d,
  scrub: 0x57523a,
  sleeper: 0x6b6252,
  plank: 0x7d7263,
  timber: 0x3c342b,
  shedWall: 0x8c8474,
  shedRoof: 0x5e5d5a,
  lattice: 0xcfcdc4,
  iron: 0x3b3d3f,
} as const;
type Paint = keyof typeof PAINT;

/** A fixed value from 0 to 1 for a place: the same stone has the same shade in every run. */
function chance(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** How much of its paint a place gives back: one share for all light, or one each for red, green and blue. */
type Share = number | readonly [number, number, number];
type Shade = number | ((p: THREE.Vector3) => Share);

/** Scrub and rough grass lie in patches, darker where they are thick. */
const scrubPatches = (p: THREE.Vector3) =>
  0.9 + 0.13 * Math.sin(p.x * 0.31 + 1.7 * Math.sin(p.z * 0.23)) + 0.1 * Math.sin(p.z * 0.47 + p.x * 0.13) + 0.14 * (chance(p.x, p.z) - 0.5);

/** Collects flat faces. Corners are not shared, so every face keeps its own shade, as cast blocks and broken stone have. */
class Skin {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly paints: Record<Paint, THREE.Color>;

  /** `mean`: the mean colour of the picture the skin is drawn with. */
  constructor(mean: THREE.Color) {
    this.paints = Object.fromEntries(Object.entries(PAINT).map(([k, hex]) => {
      const c = new THREE.Color(hex);
      return [k, c.setRGB(c.r / mean.r, c.g / mean.g, c.b / mean.b)];
    })) as Record<Paint, THREE.Color>;
  }

  /** A face with corners a, b, c, d, anticlockwise seen from outside. `shade` lightens or darkens its paint, for the whole
   * face or by place. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, shade: Shade = 1, round?: readonly THREE.Vector3[]): void {
    this.tri(a, b, c, paint, shade, round && [round[0], round[1], round[2]]);
    this.tri(a, c, d, paint, shade, round && [round[0], round[2], round[3]]);
  }

  /** `round`: the normals of the corners, for ground that is to look rounded and not broken. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, paint: Paint, shade: Shade = 1, round?: readonly THREE.Vector3[]): void {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-10) return;
    n.normalize();
    const col = this.paints[paint];
    const [acrossM, alongM] = STONES_M[paint] ?? (paint.startsWith('concrete') ? GRAIN_CONCRETE_M : BOARDED.includes(paint) ? GRAIN_BOARDS_M : GRAIN_GROUND_M);
    [a, b, c].forEach((p, i) => {
      const at = round?.[i] ?? n;
      this.position.push(p.x, p.y, p.z);
      this.normal.push(at.x, at.y, at.z);
      // The grain lies along the face it is on: from above on what lies flat, along the wall on what stands.
      const flat = Math.abs(n.y) > 0.6;
      const along = Math.abs(n.x) > Math.abs(n.z) ? p.z : p.x;
      this.uv.push((flat ? p.x : along) / acrossM, (flat ? p.z : p.y) / alongM);
      const lit = typeof shade === 'number' ? shade : shade(p);
      const [red, green, blue] = typeof lit === 'number' ? [lit, lit, lit] : lit;
      this.color.push(col.r * red, col.g * green, col.b * blue);
    });
  }

  /** A straight bar of square section between two points, without its ends. */
  bar(from: THREE.Vector3, to: THREE.Vector3, thickM: number, paint: Paint): void {
    const dir = new THREE.Vector3().subVectors(to, from).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize().multiplyScalar(thickM / 2);
    const up = new THREE.Vector3().crossVectors(dir, side).normalize().multiplyScalar(thickM / 2);
    const ring = (p: THREE.Vector3) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, u]) => p.clone().addScaledVector(side, s).addScaledVector(up, u));
    const [f, t] = [ring(from), ring(to)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(f[i], f[j], t[j], t[i], paint);
    }
  }

  /** A weathered block about `sizeM` across, without the underside: rings of corners, each knocked off its place, on a stone
   * that leans. Its edges are blunted by the light: the corners' normals lie between the face's and straight outwards.
   * `rings` 3 has a belly and is for those seen close by; large ones have six
   * sides. */
  stone(at: THREE.Vector3, sizeM: number, key: number, paint: Paint, shade: Shade, rings: 2 | 3): void {
    const turn = chance(key, 41) * Math.PI;
    const sides = sizeM > 0.5 ? 6 : 4;
    const [leanX, leanZ] = [(chance(key, 39) - 0.5) * 0.7, (chance(key, 40) - 0.5) * 0.7];
    /** Height and reach of each ring, as shares of the size. */
    const shape = rings === 3 ? [[-0.42, 0.5], [0.04, 0.58], [0.34, 0.38]] : [[-0.42, 0.58], [0.26, 0.46]];
    const corners = shape.map(([h, reach], ring) => Array.from({ length: sides }, (_, i) => {
      const k = 42 + ring * 9 + i;
      const a = turn + ring * 0.35 + (i * Math.PI * 2) / sides + ((chance(key, k) - 0.5) * 2.4) / sides;
      const out = sizeM * reach * (0.84 + 0.32 * chance(key, k + 30));
      const [dx, dz] = [Math.cos(a) * out, -Math.sin(a) * out];
      return new THREE.Vector3(at.x + dx, at.y + sizeM * (h + 0.16 * (chance(key, k + 60) - 0.5)) + (ring > 0 ? dx * leanX + dz * leanZ : 0), at.z + dz);
    }));
    const middle = at.clone().setY(at.y - sizeM * 0.12);
    const blunt = (...face: THREE.Vector3[]) => {
      const flat = new THREE.Vector3().subVectors(face[1], face[0]).cross(new THREE.Vector3().subVectors(face[2], face[0])).normalize();
      return face.map((p) => new THREE.Vector3().subVectors(p, middle).normalize().multiplyScalar(sides === 6 ? 2 : 1.3).add(flat).normalize());
    };
    for (let ring = 1; ring < rings; ring++) {
      const [low, high] = [corners[ring - 1], corners[ring]];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(low[i], low[j], high[j], high[i], paint, shade, blunt(low[i], low[j], high[j], high[i]));
      }
    }
    const top = corners[rings - 1];
    for (let i = 2; i < sides; i++) this.tri(top[0], top[i - 1], top[i], paint, shade, blunt(top[0], top[i - 1], top[i]));
  }

  /** What is added from here on is too small to see from far off (DETAIL_WITHIN_M). */
  detailFrom: number | null = null;
  startDetail(): void {
    this.detailFrom = this.position.length / 3;
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    return geo;
  }
}

/** Two rails along a line, at the line's own height. The gauge is the railway's. */
function rails(skin: Skin, at: (alongM: number) => THREE.Vector3, side: THREE.Vector3, fromM: number, toM: number): void {
  const HALF_GAUGE = 0.5335;
  for (const s of [-1, 1]) {
    const move = side.clone().multiplyScalar(s * HALF_GAUGE);
    skin.bar(at(fromM).add(move).setY(at(fromM).y + 0.05), at(toM).add(move).setY(at(toM).y + 0.05), 0.1, 'rail');
  }
}

interface Along {
  length: number;
  /** A point `m` metres from the shore end, `right` metres to the right of the line, at height y. */
  at: (m: number, right: number, y: number) => THREE.Vector3;
  /** One metre to the right. */
  right: THREE.Vector3;
}

function alongWork(work: HarbourWork): Along {
  const [root, end] = [work.line[0], work.line[work.line.length - 1]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const dir = new THREE.Vector3().subVectors(end, root).normalize();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  return { length: root.distanceTo(end), right, at: (m, r, y) => root.clone().addScaledVector(dir, m).addScaledVector(right, r).setY(y) };
}

/** What the mole's two drawings share: its line, half its flat top, its foot and the height of the top. */
function moleShape() {
  const work = harbourWork('north-mole');
  const half = work.topWidthM / 2;
  return { ...alongWork(work), half, foot: half + (work.topY - FOOT_Y) * work.batter, Y: work.topY };
}

/** The stone of the mole: a bank of rubble with boulders on it, in the shore's stone picture. */
function moleStones(skin: Skin): void {
  const { length, at, half, foot, Y } = moleShape();
  /** Weather and water: pale and dry on top, dark towards the sea. */
  const tide = (p: THREE.Vector3) => 0.3 + 0.62 * THREE.MathUtils.smoothstep(p.y, SEA - 0.1, Y + 0.7);

  // The bank: rubble too small to draw stone by stone, heaped a little above the track.
  const RUBBLE_M = 2.6;
  const cols = Math.round(length / RUBBLE_M);
  const ring = (c: number, side: number): THREE.Vector3[] => {
    const m = (c * length) / cols;
    const rough = (k: number, by: number) => (chance(c * 2 + (side > 0 ? 1 : 0), k) - 0.5) * 2 * by;
    return [
      at(m, side * half * 0.8, Y),
      at(m + rough(1, 0.4), side * (half + 0.55 + rough(2, 0.2)), Y + 0.3 + rough(3, 0.2)),
      at(m + rough(4, 0.4), side * (half + 1.6 + rough(5, 0.3)), Y - 0.75 + rough(6, 0.25)),
      at(m, side * foot, FOOT_Y),
    ];
  };
  /** Outwards from the bank at a corner, so that its light runs over it without edges. */
  const up = (c: number, side: number, k: number) => {
    const [before, here, after] = [ring(Math.max(c - 1, 0), side), ring(c, side), ring(Math.min(c + 1, cols), side)];
    const down = new THREE.Vector3().subVectors(here[Math.min(k + 1, 3)], here[Math.max(k - 1, 0)]);
    return down.cross(new THREE.Vector3().subVectors(after[k], before[k])).multiplyScalar(side).normalize();
  };
  for (let c = 1; c <= cols; c++) {
    for (const side of [-1, 1]) {
      const [w, e] = [ring(c - 1, side), ring(c, side)];
      for (let k = 0; k < 3; k++) {
        // Every corner its own shade: from the quay the heap looks mottled, not laid in sheets.
        const lit = (p: THREE.Vector3) => (0.5 + 0.4 * chance(p.x, p.z)) * tide(p);
        const round = [up(c - 1, side, k), up(c - 1, side, k + 1), up(c, side, k + 1), up(c, side, k)];
        if (side > 0) skin.quad(w[k], w[k + 1], e[k + 1], e[k], 'brokenStone', lit, round);
        else skin.quad(e[k], e[k + 1], w[k + 1], w[k], 'brokenStone', lit, [round[3], round[2], round[1], round[0]]);
      }
    }
  }
  skin.quad(at(length, half, Y + 0.2), at(length + 3, foot, FOOT_Y), at(length + 3, -foot, FOOT_Y), at(length, -half, Y + 0.2), 'brokenStone', (p) => 0.6 * tide(p));

  skin.startDetail();
  // The blocks on it, knee to waist high, in three rows a side: on the shoulder, on the slope, at the water. Close together
  // by the shore, where people stand beside them; fewer and larger towards the sea. None where the wharf stands.
  const { smallM, largeM, everyM } = MOLE_STONE;
  const wharf = (m: number) => m > HOLMES_WHARF.fromM + 2 && m < HOLMES_WHARF.toM + 0.6;
  const block = (m: number, r: number, y: number, key: number, far: number) => {
    const size = (1 + far) * (smallM + (largeM - smallM) * chance(key, 7) ** 1.5);
    const shade = 0.55 + 0.4 * chance(key, 8);
    skin.stone(at(m, r, y), size, key, 'block', (p) => shade * (0.75 + 0.5 * chance(p.x, p.y + p.z)) * tide(p), far < 0.14 ? 3 : 2);
  };
  for (const side of [-1, 1]) {
    [[half + 0.6, Y + 0.32], [half + 1.55, Y - 0.6], [half + 2.55, SEA + 0.25]].forEach(([r, y], row) => {
      let along = 1.4 + (row % 2) * 0.5 * everyM;
      for (let i = 0; along < length + 1; i++) {
        const key = i * 6 + row * 2 + (side > 0 ? 1 : 0);
        const far = along / length;
        const m = along + 0.6 * (chance(key, 1) - 0.5) * everyM;
        along += everyM * (1.08 + (row === 2 ? 14 : 9.5) * far * far);
        if (side > 0 && wharf(m)) continue;
        block(m, side * (r + 0.7 * (chance(key, 2) - 0.5)), y + 0.35 * (chance(key, 3) - 0.5), key, far);
      }
    });
  }
  for (let i = 0; i < 6; i++) block(length + 0.6 + 1.6 * chance(i, 31), ((i % 3) - 1) * 1.7, Y - Math.floor(i / 3) * 1.05, 5000 + i, 0.8);
}

/** What lies on the mole: earth, one track on sleepers, the gate at its shore end, and Holmes Wharf beside it. */
function northMole(skin: Skin): void {
  const { length, at, right, half, Y } = moleShape();
  railGate(skin);
  const EARTH_M = 8;
  for (let m = 0; m < length; m += EARTH_M) {
    const to = Math.min(length, m + EARTH_M);
    skin.quad(at(m, -half * 0.8, Y), at(m, half * 0.8, Y), at(to, half * 0.8, Y), at(to, -half * 0.8, Y), 'gravel', 0.22);
  }

  // One track, its sleepers on the stone.
  const last = length - 3;
  for (let m = 2; m < last; m += m < length * 0.5 ? 0.78 : 1.56) {
    // Hewn sleepers of 7 ft, proud of the earth, laid by a gang: square to the rails to a finger's breadth, ends a hand out of line.
    const [l, k] = [1.03 + 0.1 * chance(m, 6), 1.03 + 0.1 * chance(m, 9)];
    const skew = (chance(m, 12) - 0.5) * 0.03;
    const shade = 0.75 + 0.55 * chance(m, 5);
    const corner = (away: number, r: number, y: number) => at(m + away + (skew * r) / l, r, Y + y);
    const [T, D] = [0.13, 0.22];
    skin.quad(corner(0, -l, T), corner(0, k, T), corner(D, k, T), corner(D, -l, T), 'sleeper', shade);
    if (m > length * 0.3) continue;
    skin.quad(corner(D, -l, T), corner(D, k, T), corner(D, k, 0), corner(D, -l, 0), 'sleeper', shade * 0.45);
    skin.quad(corner(0, k, T), corner(0, -l, T), corner(0, -l, 0), corner(0, k, 0), 'sleeper', shade * 0.6);
  }
  rails(skin, (m) => at(m, 0, Y + 0.13), right, 1.2, last);

  holmesWharf(skin);
}

/** Holmes Wharf: a timber deck on piles along the inner side of the mole, with its shed and flagstaff. */
function holmesWharf(skin: Skin): void {
  const W = HOLMES_WHARF;
  const { at } = alongWork(harbourWork('north-mole'));
  const Y = harbourWork('holmes-wharf').topY;
  const outer = (m: number) => W.innerM + W.widthM * THREE.MathUtils.clamp((m - W.fromM) / (W.fullFromM - W.fromM), 0, 1);
  const DECK_M = 0.45;
  const stops: number[] = [];
  for (let m: number = W.fromM; m < W.toM - 0.5; m += 2.9) stops.push(m);
  stops.push(W.toM);
  for (let i = 1; i < stops.length; i++) {
    const [m0, m1] = [stops[i - 1], stops[i]];
    skin.quad(at(m0, W.innerM - 0.3, Y), at(m0, outer(m0), Y), at(m1, outer(m1), Y), at(m1, W.innerM - 0.3, Y), 'plank', 0.86 + 0.26 * chance(i, 11));
    skin.quad(at(m0, outer(m0), Y + 0.22), at(m0, outer(m0), Y - DECK_M), at(m1, outer(m1), Y - DECK_M), at(m1, outer(m1), Y + 0.22), 'timber');
  }
  const o = outer(W.toM);
  skin.quad(at(W.toM, o, Y), at(W.toM, o, Y - DECK_M), at(W.toM, W.innerM, Y - DECK_M), at(W.toM, W.innerM, Y), 'timber');
  for (let m = W.fromM + 5; m <= W.toM; m += W.pileEveryM) {
    for (const r of [outer(m) - 0.15, outer(m) - 3.2]) if (r > W.innerM + 1.5) skin.bar(at(m, r, FOOT_Y), at(m, r, Y - 0.1), 0.34, 'timber');
  }

  const S = W.shed;
  const [m0, m1] = [S.atM - S.lengthM / 2, S.atM + S.lengthM / 2];
  const [r0, r1] = [W.innerM + 1, W.innerM + 1 + S.widthM];
  const mid = (r0 + r1) / 2;
  const [wall, ridge] = [Y + S.wallM, Y + S.ridgeM];
  skin.quad(at(m0, r1, wall), at(m0, r1, Y), at(m1, r1, Y), at(m1, r1, wall), 'shedWall');
  skin.quad(at(m1, r0, wall), at(m1, r0, Y), at(m0, r0, Y), at(m0, r0, wall), 'shedWall');
  skin.quad(at(m0, r0, wall), at(m0, r0, Y), at(m0, r1, Y), at(m0, r1, wall), 'shedWall');
  skin.quad(at(m1, r1, wall), at(m1, r1, Y), at(m1, r0, Y), at(m1, r0, wall), 'shedWall');
  skin.tri(at(m0, mid, ridge), at(m0, r0, wall), at(m0, r1, wall), 'shedWall');
  skin.tri(at(m1, mid, ridge), at(m1, r1, wall), at(m1, r0, wall), 'shedWall');
  const EAVE_M = 0.3;
  const low = wall - (EAVE_M * (S.ridgeM - S.wallM)) / (S.widthM / 2);
  skin.quad(at(m0 - EAVE_M, mid, ridge), at(m0 - EAVE_M, r1 + EAVE_M, low), at(m1 + EAVE_M, r1 + EAVE_M, low), at(m1 + EAVE_M, mid, ridge), 'shedRoof');
  skin.quad(at(m1 + EAVE_M, mid, ridge), at(m1 + EAVE_M, r0 - EAVE_M, low), at(m0 - EAVE_M, r0 - EAVE_M, low), at(m0 - EAVE_M, mid, ridge), 'shedRoof');
  for (const [a, b] of [[0.22, 0.4], [0.62, 0.8]]) {
    const [d0, d1] = [m0 + S.lengthM * a, m0 + S.lengthM * b];
    skin.quad(at(d0, r1 + 0.03, Y + 2.4), at(d0, r1 + 0.03, Y), at(d1, r1 + 0.03, Y), at(d1, r1 + 0.03, Y + 2.4), 'timber');
  }

  const pole = (y: number) => at(W.flagstaff.atM, W.innerM + 1.2, y);
  skin.bar(pole(Y), pole(Y + W.flagstaff.heightM), 0.16, 'lattice');
  const YARD_Y = Y + W.flagstaff.heightM * 0.68;
  skin.bar(at(W.flagstaff.atM, W.innerM - 0.5, YARD_Y), at(W.flagstaff.atM, W.innerM + 2.9, YARD_Y), 0.1, 'lattice');
}

/** The breakwater: concrete cast in lengths, dark and weedy at the water, with one track on its flat top. */
function breakwater(skin: Skin): void {
  const work = harbourWork('breakwater');
  const [root, end] = work.line.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const length = root.distanceTo(end);
  const along = new THREE.Vector3().subVectors(end, root).normalize();
  const right = new THREE.Vector3(-along.z, 0, along.x);
  const half = work.topWidthM / 2;
  const CAST_M = 5;
  const casts = Math.round(length / CAST_M);
  /** Heights of the bands on the sides, and what each band looks like. */
  const levels = [work.topY, work.topY - 0.75, SEA + 0.75, SEA + 0.2, FOOT_Y];
  const bands: Paint[] = ['concreteSide', 'concreteSide', 'concreteWet', 'weed'];
  const point = (m: number, side: number, y: number) =>
    root.clone().addScaledVector(along, m).addScaledVector(right, side * (half + (work.topY - y) * work.batter)).setY(y);

  for (let i = 0; i < casts; i++) {
    const [m0, m1] = [(i * length) / casts, ((i + 1) * length) / casts];
    skin.quad(point(m0, -1, work.topY), point(m0, 1, work.topY), point(m1, 1, work.topY), point(m1, -1, work.topY), 'concreteTop', 0.93 + 0.12 * chance(i, 1));
    for (const side of [-1, 1]) {
      bands.forEach((paint, k) => {
        const shade = 0.88 + 0.2 * chance(i, k * 3 + side);
        const [a, b, c, d] = [point(m0, side, levels[k]), point(m0, side, levels[k + 1]), point(m1, side, levels[k + 1]), point(m1, side, levels[k])];
        if (side > 0) skin.quad(a, b, c, d, paint, shade);
        else skin.quad(d, c, b, a, paint, shade);
      });
    }
  }
  bands.forEach((paint, k) => {
    skin.quad(point(length, 1, levels[k]), point(length, 1, levels[k + 1]), point(length, -1, levels[k + 1]), point(length, -1, levels[k]), paint);
  });
  rails(skin, (m) => root.clone().addScaledVector(along, m).addScaledVector(right, -0.9).setY(work.topY), right, 0, length - 12);
}

/** The lattice light tower: four legs that lean in, a ring and crossed braces on every tier, a gallery and the lantern's iron. */
function lightTower(skin: Skin): THREE.Vector3 {
  const work = harbourWork('breakwater');
  const L = BREAKWATER_LIGHT;
  const [root, end] = work.line.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const foot = end.clone().addScaledVector(new THREE.Vector3().subVectors(root, end).normalize(), L.insetM).setY(work.topY);
  const LANTERN_M = 1.3;
  const legsM = L.heightM - LANTERN_M;
  const corner = (tier: number, i: number) => {
    const t = tier / L.tiers;
    const half = THREE.MathUtils.lerp(L.footM, L.headM, t) / 2;
    const [sx, sz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4];
    return foot.clone().add(new THREE.Vector3(sx * half, t * legsM, sz * half));
  };
  for (let i = 0; i < 4; i++) {
    skin.bar(corner(0, i), corner(L.tiers, i), 0.13, 'lattice');
    for (let t = 0; t < L.tiers; t++) {
      skin.bar(corner(t + 1, i), corner(t + 1, i + 1), 0.08, 'lattice');
      skin.bar(corner(t, i), corner(t + 1, i + 1), 0.06, 'lattice');
      skin.bar(corner(t, i + 1), corner(t + 1, i), 0.06, 'lattice');
    }
  }
  const top = foot.clone().setY(foot.y + legsM);
  const disc = (y: number, r: number, to: number, toR: number, paint: Paint) => {
    const N = 8;
    const p = (i: number, h: number, rad: number) => new THREE.Vector3(top.x + Math.cos((i / N) * Math.PI * 2) * rad, top.y + h, top.z + Math.sin((i / N) * Math.PI * 2) * rad);
    for (let i = 0; i < N; i++) skin.quad(p(i, y, r), p(i, to, toR), p(i + 1, to, toR), p(i + 1, y, r), paint);
  };
  disc(0, 0, 0, 0.85, 'iron');
  disc(0, 0.85, 0.1, 0.85, 'iron');
  disc(0.1, 0.85, 0.1, 0, 'iron');
  disc(0.1, 0.3, 0.4, 0.3, 'iron');
  disc(0.95, 0.42, LANTERN_M, 0, 'iron');
  return top.setY(top.y + 0.68);
}

/** A smooth wander between -1 and 1 along the shore, for ribs and gullies. */
const wander = (x: number, seed: number) => 0.6 * Math.sin(x * 0.19 + seed) + 0.4 * Math.sin(x * 0.47 + seed * 2.3);

/** The end of the cape: gravel quay with a track, cut rock above it, scrub up to the ridge and down the far side to the sea. */
function capeFoot(skin: Skin): void {
  const S = CAPE_FOOT.sections;
  const STEP_M = 3;
  const [x0, x1] = [S[0][0], S[S.length - 1][0]];
  const cols = Math.round((x1 - x0) / STEP_M);
  const section = (x: number) => {
    let i = 1;
    while (i < S.length - 1 && x > S[i][0]) i++;
    const t = THREE.MathUtils.clamp((x - S[i - 1][0]) / (S[i][0] - S[i - 1][0]), 0, 1);
    return S[i].map((v, k) => THREE.MathUtils.lerp(S[i - 1][k], v, t));
  };
  const Q = CAPE_FOOT.quayY;
  const { rockShare } = CAPE_FOOT;
  /** From north to south: under water, water's edge, quay's edge, quay's back, two steps of cut rock, brow, slope, ridge,
   * and down to the open sea. The faces between them; those on the slope settle their own paint. */
  const rowPaint: Paint[] = ['weed', 'boulder', 'gravel', 'rock', 'rock', 'scrub', 'scrub', 'scrub', 'scrub', 'rock', 'weed'];
  const column = (c: number): THREE.Vector3[] => {
    const x = x0 + ((x1 - x0) * c) / cols;
    const [, north, back, crest, south, ridgeY] = section(x);
    const rough = (k: number, by: number) => (chance(c, k) - 0.5) * 2 * by;
    // High ground is more broken than low ground.
    const steep = THREE.MathUtils.clamp((ridgeY - 3) / 14, 0, 1);
    const rib = wander(x, 1.3) * 2.4 * steep;
    const top = ridgeY + wander(x, 4.1) * 1.1 * steep + rough(9, 0.45);
    const rockTop = THREE.MathUtils.lerp(Q, top, rockShare + 0.16 * wander(x, 2.2));
    const run = crest - back;
    const p = (z: number, y: number) => new THREE.Vector3(x + (y > Q ? rough(20 + Math.round(y), 0.5) : 0), y, z);
    return [
      p(north - 3.2, FOOT_Y),
      p(north - 1.7 + rough(1, 0.6), SEA + 0.35 + rough(2, 0.25)),
      p(north + rough(3, 0.3), Q),
      p(back, Q),
      p(back + run * 0.12 + rib * 0.6 + rough(4, 0.7), THREE.MathUtils.lerp(Q, rockTop, 0.5) + rough(5, 0.5)),
      p(back + run * 0.27 + rib + rough(6, 0.9), rockTop + rough(7, 0.4)),
      p(back + run * 0.6 + rib * 0.6 + rough(8, 0.8), THREE.MathUtils.lerp(rockTop, top, 0.62)),
      p(crest + rough(10, 1.2), top),
      p(THREE.MathUtils.lerp(crest, south, 0.45) + rough(11, 1), top * 0.72 + rough(12, 0.5)),
      p(THREE.MathUtils.lerp(crest, south, 0.8) + rough(13, 1), top * 0.36 + rough(14, 0.5)),
      p(south - 1.5 + rough(15, 1), SEA + 0.6 + rough(16, 0.4)),
      p(south + 1, FOOT_Y),
    ];
  };
  const grid = Array.from({ length: cols + 1 }, (_, c) => column(c));
  const roundAt = (c: number, k: number) => {
    const alongX = new THREE.Vector3().subVectors(grid[Math.min(c + 1, cols)][k], grid[Math.max(c - 1, 0)][k]);
    const alongZ = new THREE.Vector3().subVectors(grid[c][k + 1], grid[c][k - 1]);
    return alongZ.cross(alongX).normalize();
  };
  for (let c = 1; c <= cols; c++) {
    const [w, e] = [grid[c - 1], grid[c]];
    for (let k = 0; k < w.length - 1; k++) {
      let paint = rowPaint[k];
      // On low ground the scrub comes down to the quay; on the slope it stops at the brow.
      if (k === 3 || k === 4) paint = Math.max(w[7].y, e[7].y) < 8 && chance(c, k + 40) < 0.75 ? 'scrub' : 'rock';
      const grown = paint === 'scrub';
      const round = grown ? [roundAt(c - 1, k), roundAt(c - 1, k + 1), roundAt(c, k + 1), roundAt(c, k)] : undefined;
      // Broken stone differs from face to face, scrub from place to place.
      skin.quad(w[k], w[k + 1], e[k + 1], e[k], paint, grown ? scrubPatches : 0.8 + 0.36 * chance(c, k + 20), round);
    }
  }
  const outer = grid[cols];
  // The outer end, closed towards the sea.
  const hub = new THREE.Vector3(x1 + 3, FOOT_Y, (S[S.length - 1][1] + S[S.length - 1][4]) / 2);
  for (let k = 0; k < outer.length - 1; k++) skin.tri(outer[k], outer[k + 1], hub, k < 1 || k > 9 ? 'weed' : 'rock', 0.9);
  const side = new THREE.Vector3(0, 0, 1);
  // One track along the quay, straight enough to be laid in four pieces.
  const nodes = [S[0], S[3], S[6], S[S.length - 1]].map(([x, north]) => new THREE.Vector3(x, Q, north + 5));
  for (let i = 1; i < nodes.length; i++) {
    const [a, b] = [nodes[i - 1], nodes[i]];
    rails(skin, (m) => a.clone().lerp(b, m / a.distanceTo(b)), side, 0, a.distanceTo(b));
  }
}

/** Where the drawing has corners across the shore; closer together where the edge breaks and where the sea leaves its marks. */
const SHORE_ROWS: Record<ShoreKind, readonly number[]> = {
  stone: [101.8, 102.35, 102.9, 103.4, 104, 104.8, 105.8, 106.8, 108.2],
  beach: [101.8, 102, 102.6, 103.6, 104.5, 105.4, 106.4, 107, 107.4, 107.8, 108.4, 109, 109.8, 111, 115],
  wharfHead: SHORE_PROFILES.wharfHead.map(([x]) => x),
  moleRoot: SHORE_PROFILES.moleRoot.map(([x]) => x),
};

/** The strips of the beach where the large stones lie. */
const COARSE_ROWS: readonly number[] = [3, 4, 10, 11, 12];

/** What dry grass is to shingle: the first stones lie in the grass, so the beach begins in its colour. */
const GRASS_IN_SHINGLE = (() => {
  const [grass, shingle] = [new THREE.Color(GRASS_PALETTE.dry.color), new THREE.Color(PAINT.shingle)];
  return [grass.r / shingle.r, grass.g / shingle.g, grass.b / shingle.b] as const;
})();

/** One stretch of the town shore (HARBOUR_SHORE): the ground from the road's edge to under the sea, with its loose stone. */
function shoreStretch(skin: Skin, index: number): void {
  const { kind, zMin, zMax } = HARBOUR_SHORE.stretches[index];
  const beach = kind === 'beach';
  const head = kind === 'wharfHead' || kind === 'moleRoot';
  const xs = SHORE_ROWS[kind];
  /** The strip from here on is stone; before it lies loose gravel. */
  const stoneFrom = kind === 'stone' ? 1 : 3;
  const cols = Math.max(1, Math.round((zMax - zMin) / (beach ? 2.6 : 1.7)));
  const { smoothstep } = THREE.MathUtils;
  /** -1 to 1, slowly to and fro along the shore: no edge of it runs straight. */
  const wander = (z: number, everyM: number, seed: number) => 2 * patches(z, seed, everyM, seed) - 1;

  const row = (c: number): THREE.Vector3[] => {
    const z = zMin + ((zMax - zMin) * c) / cols;
    // The ends stay where the table puts them, so that two stretches meet.
    const end = c === 0 || c === cols;
    return xs.map((x0, k) => {
      const rough = (key: number, by: number) => (end || head ? 0 : (chance(c + index * 100, k + key) - 0.5) * 2 * by);
      if (k === 0) {
        // Where no road comes up to the shore, the skin reaches back to x 101, from where the ground mesh dips under it, and
        // the shingle thins out over the grass. Along the road the gravel is thrown a little over its edge.
        const open = getTerrainHeightAndSurface(x0 - 0.05, z).surface === 'grass';
        const back = open ? 0.85 + (beach && !end ? 2.4 * patches(z, 3, 6, 31) : 0) : end ? 0.2 : 0.12 + 0.4 * chance(c + index * 100, 30);
        const x = x0 - back;
        return new THREE.Vector3(x, Math.max(harbourShoreY(x0, z), getRenderedGroundHeight(x - 0.05, z) + (open ? 0.02 : 0.035)), z);
      }
      const edge = xs[0] - (beach && !end ? 0.35 + 2.4 * patches(z, 3, 6, 31) : 0);
      const x = beach && k === 1 ? edge + 0.2 : x0 + (end || head ? 0 : (beach ? 0.45 * wander(z, 9, 5) : 0.3 * wander(z, 4, 7) + rough(9, 0.14)));
      const heap = end || head ? 0 : beach ? rough(0, 0.04) : k < stoneFrom + 1 ? rough(0, 0.05) : 0.13 * wander(z, 3, 11 + (k >> 1)) + rough(0, 0.12);
      return new THREE.Vector3(x, harbourShoreY(x, z) + heap, z);
    });
  };
  const grid = Array.from({ length: cols + 1 }, (_, c) => row(c));

  /** Dark where the sea keeps the stones wet, up to a line that is nowhere level. */
  const wet = (p: THREE.Vector3) => 1 - smoothstep(p.y, SEA + 0.25, SEA + 0.62 + 0.25 * wander(p.z, 5, 13));
  const byTheSea = (lit: number, p: THREE.Vector3): Share => {
    const w = wet(p);
    return [lit * (1 - 0.6 * w), lit * (1 - 0.57 * w), lit * (1 - 0.6 * w)];
  };
  const stones = (p: THREE.Vector3) => byTheSea(0.78 + 0.3 * patches(p.x, p.z, 2.6, 17) + 0.2 * (chance(p.x, p.z) - 0.5), p);
  const trodden = (p: THREE.Vector3) => 0.84 + 0.3 * patches(p.x, p.z, 3.4, 23);
  /** Weed and sticks left by the last tides, in broken lines; low growth in dark patches higher up (photograph 102941). */
  const strand = (p: THREE.Vector3, atX: number, seed: number) =>
    (1 - smoothstep(Math.abs(p.x - 0.45 * wander(p.z, 9, 5) - atX), 0.1, 0.35)) * smoothstep(patches(p.z, seed, 3.5, seed), 0.3, 0.5);
  const shingle = (k: number) => (p: THREE.Vector3): Share => {
    if (k === 0) return GRASS_IN_SHINGLE;
    const growth = smoothstep(patches(p.x, p.z, 4.5, 192), 0.5, 0.68) * (1 - smoothstep(p.x, 104.6, 106.4));
    const lit = (0.8 + 0.4 * patches(p.x, p.z, 3.1, 41)) * (1 - 0.4 * growth) * (1 - 0.55 * strand(p, 107.4, 51)) * (1 - 0.35 * strand(p, 104.5, 61));
    return byTheSea(lit, p);
  };
  const up = (c: number, k: number) => {
    const alongZ = new THREE.Vector3().subVectors(grid[Math.min(c + 1, cols)][k], grid[Math.max(c - 1, 0)][k]);
    const alongX = new THREE.Vector3().subVectors(grid[c][Math.min(k + 1, xs.length - 1)], grid[c][Math.max(k - 1, 0)]);
    return alongZ.cross(alongX).normalize();
  };
  for (let c = 1; c <= cols; c++) {
    for (let k = 0; k < xs.length - 1; k++) {
      const corners = [grid[c - 1][k], grid[c][k], grid[c][k + 1], grid[c - 1][k + 1]] as const;
      const round = [up(c - 1, k), up(c, k), up(c, k + 1), up(c - 1, k + 1)];
      if (!beach) skin.quad(...corners, k < stoneFrom ? 'gravel' : 'brokenStone', k < stoneFrom ? trodden : stones, round);
      else {
        const inland = (p: THREE.Vector3) => shingle(k === 0 && (p === corners[0] || p === corners[1]) ? 0 : 1)(p);
        // The sea sorts them: the coarse ones on the bank and along the water, the fine ones between.
        skin.quad(...corners, COARSE_ROWS.includes(k) ? 'coarseShingle' : 'shingle', inland, round);
      }
    }
  }

  // A few real stones break the outline of the band. On the beach, cobbles thrown up on the bank, up to the boundary fence.
  skin.startDetail();
  const from = Math.max(zMin, -176);
  const [perM, xFrom, spreadM, smallest, largest] = beach ? [1.6, 102.2, 6.4, 0.1, 0.32] : head ? [1.3, 102.75, 0.7, 0.14, 0.4] : [3.4, 102.3, 4.6, 0.16, 0.45];
  for (let i = 0; i < (zMax - from) * perM; i++) {
    const key = 9000 + index * 1700 + i;
    const z = from + (zMax - from) * chance(key, 2);
    if (kind === 'moleRoot' && Math.abs(z - RAILS_LEAVE_Z) < 1.9) continue;
    // Most lie near the top of the band, which is what is seen from the road.
    const x = xFrom + spreadM * chance(key, 1) ** (kind === 'stone' ? 1.7 : 1);
    const size = smallest + (largest - smallest) * chance(key, 7) ** 2;
    const lit = 0.7 + 0.45 * chance(key, 8);
    skin.stone(new THREE.Vector3(x, harbourShoreY(x, z) + size * 0.1, z), size, key, beach ? 'shingle' : 'block', (p) => byTheSea(lit, p), 2);
  }
}

/** Where the mole's track crosses the line of stones. */
const RAILS_LEAVE_Z = (() => {
  const [[x0, z0], [x1, z1]] = harbourWork('north-mole').line;
  return z0 + ((102.95 - x0) * (z1 - z0)) / (x1 - x0);
})();

/** A closed timber gate over the track, or nothing would tell why the car stops there. A guess, not on record. */
function railGate(skin: Skin): void {
  const at = (z: number, up: number) => new THREE.Vector3(102.95, harbourShoreY(102.95, RAILS_LEAVE_Z) + up, RAILS_LEAVE_Z + z);
  for (const z of [-1.9, 1.9]) skin.bar(at(z, -0.2), at(z, 1.3), 0.2, 'plank');
  for (const up of [0.35, 0.72, 1.1]) skin.bar(at(-1.9, up), at(1.9, up), 0.11, 'plank');
  skin.bar(at(-1.8, 0.35), at(1.8, 1.1), 0.09, 'plank');
}

export interface HarbourWorks {
  group: THREE.Group;
  /** The ground of the town shore, for whatever is set down on it. */
  shore: THREE.Mesh[];
  /** The light of the breakwater; the world turns it up at night with the street lamps. */
  lightMaterial: THREE.MeshStandardMaterial;
}

/** Loose stones are drawn when the nearest part of their mesh is nearer than this. From there the mole's blocks are about 8 pixels
 * high in a window 1,080 pixels high and half lost in the haze, the smaller ones of the shore about 7. They stand last in the mesh, so leaving them out costs nothing. */
const DETAIL_WITHIN_M = { mole: 110, shore: 85 };

function leaveOutDetail(mesh: THREE.Mesh, detailFrom: number, withinM: number): void {
  const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute);
  const eye = new THREE.Vector3();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const far = box.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld)) > withinM;
    mesh.geometry.setDrawRange(0, far ? detailFrom : Infinity);
  };
}

const pictureOf = (kind: ShoreKind): StonePicture => (kind === 'beach' ? 'shingle' : 'broken');

export function buildHarbourWorks(grain: THREE.Texture, stone: Record<StonePicture, StoneMaterial>, track: <T extends { dispose: () => void }>(item: T) => T): HarbourWorks {
  const group = new THREE.Group();
  group.name = 'harbour-works';
  const worksMaterial = track(new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.95 }));
  worksMaterial.name = 'harbour-works';
  const mean = (of: StonePicture) => new THREE.Color(stone[of].mean, stone[of].mean, stone[of].mean);
  const add = (name: string, draw: (skin: Skin) => void, material: THREE.Material = worksMaterial, mean = GRAIN_MEAN) => {
    const skin = new Skin(mean);
    draw(skin);
    const mesh = new THREE.Mesh(track(skin.build()), material);
    mesh.name = name;
    mesh.receiveShadow = true;
    if (skin.detailFrom !== null) leaveOutDetail(mesh, skin.detailFrom, name === 'north-mole-stones' ? DETAIL_WITHIN_M.mole : DETAIL_WITHIN_M.shore);
    group.add(mesh);
    return mesh;
  };
  let lamp = new THREE.Vector3();
  add('breakwater', (skin) => {
    breakwater(skin);
    lamp = lightTower(skin);
  });
  add('cape-foot', capeFoot);
  add('north-mole', northMole);
  add('north-mole-stones', moleStones, stone.broken.material, mean('broken'));
  const shore = HARBOUR_SHORE.stretches.map((stretch, i) => add(`harbour-shore-${i}`, (skin) => shoreStretch(skin, i), stone[pictureOf(stretch.kind)].material, mean(pictureOf(stretch.kind))));

  const lightMaterial = track(new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xff9a2e, emissiveIntensity: 0.4, roughness: 0.25 }));
  const light = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 10, 8)), lightMaterial);
  light.name = 'breakwater-light';
  light.position.copy(lamp);
  group.add(light);
  return { group, shore, lightMaterial };
}
