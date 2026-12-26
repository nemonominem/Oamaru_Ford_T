import * as THREE from 'three';
import { BREAKWATER_LIGHT, CAPE_FOOT, harbourWork } from './harbour1914';
import { HARBOUR_WATER_SURFACE_Y } from './terrain';

/**
 * C-190: draws the harbour works of harbour1914.ts. Nobody can walk or drive on them, so there are no colliders.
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

/** The mean colour of the grain picture (textures.ts, wornEarth). Paints are divided by it, so each comes out as written here. */
const GRAIN_MEAN = new THREE.Color(0xb3a48c);

const PAINT = {
  concreteTop: 0x5f5d55,
  concreteSide: 0x45443e,
  concreteWet: 0x23251f,
  weed: 0x1d2117,
  rail: 0x4a4038,
  gravel: 0xa39a86,
  boulder: 0x7d776b,
  rock: 0x746c5d,
  scrub: 0x57523a,
  lattice: 0xcfcdc4,
  iron: 0x3b3d3f,
} as const;
type Paint = keyof typeof PAINT;

/** A fixed value from 0 to 1 for a place: the same stone has the same shade in every run. */
function chance(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

type Shade = number | ((p: THREE.Vector3) => number);

/** Scrub and rough grass lie in patches, darker where they are thick. */
const scrubPatches = (p: THREE.Vector3) =>
  0.9 + 0.13 * Math.sin(p.x * 0.31 + 1.7 * Math.sin(p.z * 0.23)) + 0.1 * Math.sin(p.z * 0.47 + p.x * 0.13) + 0.14 * (chance(p.x, p.z) - 0.5);

/** Collects flat faces. Corners are not shared, so every face keeps its own shade, as cast blocks and broken stone have. */
class Skin {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly paints = Object.fromEntries(Object.entries(PAINT).map(([k, hex]) => {
    const c = new THREE.Color(hex);
    return [k, c.setRGB(c.r / GRAIN_MEAN.r, c.g / GRAIN_MEAN.g, c.b / GRAIN_MEAN.b)];
  })) as Record<Paint, THREE.Color>;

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
    const [acrossM, alongM] = paint.startsWith('concrete') ? GRAIN_CONCRETE_M : GRAIN_GROUND_M;
    [a, b, c].forEach((p, i) => {
      const at = round?.[i] ?? n;
      this.position.push(p.x, p.y, p.z);
      this.normal.push(at.x, at.y, at.z);
      // The grain lies along the face it is on: from above on what lies flat, along the wall on what stands.
      const flat = Math.abs(n.y) > 0.6;
      const along = Math.abs(n.x) > Math.abs(n.z) ? p.z : p.x;
      this.uv.push((flat ? p.x : along) / acrossM, (flat ? p.z : p.y) / alongM);
      const lit = typeof shade === 'number' ? shade : shade(p);
      this.color.push(col.r * lit, col.g * lit, col.b * lit);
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

export interface HarbourWorks {
  group: THREE.Group;
  /** The light of the breakwater; the world turns it up at night with the street lamps. */
  lightMaterial: THREE.MeshStandardMaterial;
}

export function buildHarbourWorks(grain: THREE.Texture, track: <T extends { dispose: () => void }>(item: T) => T): HarbourWorks {
  const group = new THREE.Group();
  group.name = 'harbour-works';
  const material = track(new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.95 }));
  material.name = 'harbour-works';
  const add = (name: string, draw: (skin: Skin) => void) => {
    const skin = new Skin();
    draw(skin);
    const mesh = new THREE.Mesh(track(skin.build()), material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  let lamp = new THREE.Vector3();
  add('breakwater', (skin) => {
    breakwater(skin);
    lamp = lightTower(skin);
  });
  add('cape-foot', capeFoot);

  const lightMaterial = track(new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xff9a2e, emissiveIntensity: 0.4, roughness: 0.25 }));
  const light = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 10, 8)), lightMaterial);
  light.name = 'breakwater-light';
  light.position.copy(lamp);
  group.add(light);
  return { group, lightMaterial };
}
