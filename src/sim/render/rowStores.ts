// Draws the joined stores of Harbour Street and Tyne Street from their rows (C-196): frontLayout.ts says where each part of a
// front lies, frontParts.ts how it is made; walls, roof, side walls, steps and chimneys are here. Everything of one building is a handful of meshes; the town joins the whole row afterwards.
// Party walls: nothing but the front reaches past the building's own width, so two neighbours never overlap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PANE_AIR_M, frontLayout, type FrontFace } from '../frontLayout';
import type { BuildingSpec } from '../townBuildings';
import { HARBOUR_YARDS, type Yard } from '../harbourStreet';
import { TRIMS, isDoorway, type Opening } from '../openings';
import { BOARD, Parts, bandedWall, breakForward, drawPart, frontCarvings, hungBoard, metresUv, piercedWall, type FrontStone, type Point } from './frontParts';
import { WORM } from './reliefPicture';
import type { LetterCell, Lettering } from './storeLetters';
import { setShadowShape, throwSimpleShadow } from './shadowShape';
import { insetPlan, type Spot } from '../planShape';
import { ROOF, ironUv, naveShape, openFront, ridgeHeight, roofHeightAt, roofShape } from '../townRoofs';

/** All in metres. */
const M = {
  sidePier: { everyM: 5.2, w: 0.55, out: 0.14 },
  /** Dressed stones at the corners and openings of a rough wall: a long one, then a short one, bonded into it. */
  toothed: { everyM: 0.33, long: 0.34, short: 0.17, out: 0.035, gap: 0.018 },
  /** Rough greystone: its paint, over the picture of a laid wall that repeats every `metres`. */
  rubble: { paint: [0.31, 0.27, 0.215], metres: 2.1 },
  /** Thirty years of coal smoke and rain on the whitestone; mouldings are washed cleaner. */
  worn: [0.9, 0.86, 0.79],
  wornTrim: [0.95, 0.92, 0.87],
  /** The same stone as the mouldings, over the picture of cut blocks, which is darker. */
  face: [1.1, 1.13, 1.17],
  /** The capping along an open gable: how far it stands out over the street and above the iron. */
  verge: { thick: 0.2, out: 0.16, back: 0.2, lift: 0.03 },
  step: { tread: 0.32, rise: 0.19 },
  /** Boards on the street side, nailed to two rails that run from post to post behind them. */
  fence: { h: 1.7, everyM: 2.4, boards: 8, post: 0.12, rail: { h: 0.1, thick: 0.05, at: [0.38, 1.36] } },
} as const;

/** Shares of the iron's picture a metre takes, across the corrugations and along them. */
const IRON_UV = [1 / 30.7, 1 / 24] as const;

export interface RowMaterials {
  wall: THREE.Material;
  /** Rough stone in mortar, and the mean light of its picture, to be divided out of the paint. */
  rubble: THREE.Material;
  rubbleMean: number;
  base: THREE.Material;
  trim: THREE.Material;
  /** `trim` with the light baked into the corners. */
  carved: THREE.Material;
  iron: THREE.Material;
  glass: THREE.Material;
  sign: THREE.Material;
  fence: THREE.Material;
  /** Corrugated iron of a shed's walls. */
  sheet: THREE.Material;
  /** Shade in the channels of a banded front. */
  joint: THREE.Material;
}

/** Lays a repeating picture on upright faces in metres, so that it runs on from one piece to the next. `up`: how high the piece will stand. */
function metreUv(g: THREE.BufferGeometry, metres: number, up = 0): void {
  const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) : p.getX(i)) / metres, (Math.abs(n.getY(i)) > 0.7 ? p.getZ(i) : p.getY(i) + up) / metres);
}

/** All lettering of a store: its front's, and the name painted large on the wall along the wharf road. */
export function storeLetters(b: BuildingSpec): { place: 'front' | 'side' | 'hung'; face?: FrontFace; lettering: Lettering; x: number; y: number; out: number; turn?: number; outline?: Point[]; coarse?: number }[] {
  const list: ReturnType<typeof storeLetters> = frontLayout(b).parts.flatMap(({ part, fore, box: [x0, y0, x1, y1] }) => part.is === 'letters'
    ? [{ place: 'front' as const, lettering: { text: part.text, style: part.style, bow: part.bow ?? 0, set: part.set, w: x1 - x0, h: y1 - y0 }, x: (x0 + x1) / 2, y: (y0 + y1) / 2, out: (part.out ?? 0.03) + fore }]
    : []);
  for (const { motif, w, h, ...at } of frontCarvings(frontLayout(b).parts)) list.push({ place: 'front', lettering: { text: '', style: 'raised', motif, bow: 0, w, h }, ...at });
  for (const face of frontLayout(b).faces) for (const { motif, w, h, ...at } of frontCarvings(face.parts)) list.push({ place: 'front', face, lettering: { text: '', style: 'raised', motif, bow: 0, w, h }, ...at });
  if (frontLayout(b).plan) for (const face of frontLayout(b).faces) for (const { part, box: [x0, y0, x1, y1] } of face.parts) if (part.is === 'letters') {
    list.push({ place: 'front', face, lettering: { text: part.text, style: part.style, bow: part.bow ?? 0, set: part.set, w: x1 - x0, h: y1 - y0 }, x: (x0 + x1) / 2, y: (y0 + y1) / 2, out: part.out ?? 0.03 });
  }
  // Two lines on both faces of a hanging board, the first one larger; x is how far they stand before the wall.
  for (const { part, box: [x0, , x1, y1] } of frontLayout(b).parts) if (part.is === 'hung sign') {
    const [y, z] = hungBoard(part, y1, 0);
    const [w, h] = [part.size[0] * 0.88, part.size[1]];
    for (const turn of [-1, 1]) for (const [text, up, high] of [[part.text, 0.17, 0.4], [part.second, -0.24, 0.26]] as const) {
      list.push({ place: 'hung', lettering: { text, style: 'painted', bow: 0, w, h: h * high }, x: z, y: y + h * up, out: (x0 + x1) / 2 + turn * (BOARD.thick / 2 + 0.003), turn });
    }
  }
  if (b.row!.sideName && b.row!.side) {
    const w = Math.min(11, b.d * 0.4);
    list.push({ place: 'side', lettering: { text: b.title.toUpperCase(), style: 'painted', bow: 0, w, h: Math.min(0.9, w / (b.title.length * 0.62)) }, x: Math.max(w / 2 + 1.2, b.d * 0.28), y: -1.05, out: 0.2 });
  }
  return list;
}

export interface RowStoreBuilt {
  group: THREE.Group;
  /** Tops of the chimneys in the building's frame, one a flue. */
  flues: THREE.Vector3[];
  wallTop: number;
  /** What is modelled once for all fronts and stands here too, in the building's frame. */
  ornaments: NonNullable<FrontStone['ornaments']>;
  /** Dials whose hands go by the hour, in the building's frame, with their radius, m. */
  clocks: NonNullable<FrontStone['clocks']>;
  /** Swaps a front of real mouldings for its plain shape and back. */
  setFar?: (far: boolean) => void;
}

/** From a face's own frame, its plane upright before the axis, to the building's. */
const faceTurn = (f: FrontFace): THREE.Matrix4 => new THREE.Matrix4().makeRotationY((f.turn * Math.PI) / 2).setPosition(f.axis[0], 0, f.axis[1]);

/**
 * One store in its own frame: x along the front, z towards the street, y from its floor. `footY` is how far the walls go down below it,
 * `groundAt(x, z)` the ground in the same frame, for the steps at the doors; `openings` its doors and windows (openings.ts).
 */
export function buildRowStore(b: BuildingSpec, mats: RowMaterials, cellOf: (l: Lettering) => LetterCell, footY: number, at: (x: number, z: number) => number, plan: readonly Opening[]): RowStoreBuilt {
  const row = b.row!;
  const front = row.front;
  const layout = frontLayout(b);
  const { fore } = layout;
  // Without its portico: the wall stands at zf, what is on columns before it, and all is moved back into the building's own frame at the end.
  const [w, d, zf] = [b.w, b.d - fore, (b.d - fore) / 2];
  const groundAt = (x: number, z: number) => at(x, z - fore / 2);
  const openings = fore ? plan.map((o) => ({ ...o, frame: { ...o.frame, z: o.frame.z + fore / 2 } })) : plan;
  const top = layout.levels[layout.levels.length - 1];
  const ground = layout.levels[1];
  // `trim` throws shadows; `relief` lies flat on the wall or is too fine for its shadow to be missed, and throws none.
  const [wall, trim, relief, base, joint] = [new Parts(), new Parts(), new Parts(), new Parts(), new Parts()];
  // Damp and mud up to knee height, soot under the cornice, and no two stores weathered alike.
  const age = 0.9 + 0.1 * Math.abs(Math.sin(b.x * 3.1 + b.z * 1.7));
  const [damp, dry, sooty] = [0.42, 1.25, top - 0.8];
  const shade = (y: number) => age * (y < dry ? 0.66 + 0.34 * Math.max(0, (y - 0.1) / (dry - 0.1)) : y > sooty && y <= top + 0.01 ? 1 - 0.16 * ((y - sooty) / (top - sooty)) : 1);
  const { reveal, voids } = layout;
  // The wall behind a pierced front: a hand's breadth behind the panes, which hide it, so that neither flickers through the other from afar.
  const back = reveal && reveal + PANE_AIR_M;
  /** Middle of a wall along the front. */
  const at0 = (p: { from: Spot; to: Spot }) => (p.from[0] + p.to[0]) / 2;
  const rough = front.stone === 'rubble';
  const wallMat = rough ? mats.rubble : mats.wall;
  const tint = rough ? M.rubble.paint.map((c) => c / mats.rubbleMean) : M.worn;
  const stoneD = row.ironFrom ?? d;
  // A gable, on the street or at the back, begins 4 cm above the wall head: the wall goes up to meet it, or daylight shows between the two.
  // Where the openings lie deep in the wall, the wall proper ends behind them and its pierced face stands before it.
  // So it is at a side wall with deep openings of its own.
  const richSides = back && !layout.plan ? layout.faces.filter((f) => f.name === 'left' || f.name === 'right') : [];
  /** How far the wall proper ends behind each side. */
  const [behindLeft, behindRight] = ['left', 'right'].map((name) => (richSides.some((f) => f.name === name) ? back : 0));
  const face = new Parts();
  if (layout.plan) {
    // Every wall a face of its own with the holes of its openings, and a plain body behind them that carries the roof.
    for (const p of layout.plan) {
      const [open, by] = [p.name === 'front' ? voids.map(({ box: [a, b, c, e], arch }) => ({ box: [a - at0(p), b, c - at0(p), e] as const, arch: arch && ([arch[0] - at0(p), arch[1] - at0(p), arch[2]] as const) })) : layout.faces.find((f) => f.name === p.name)?.voids ?? [], new THREE.Matrix4().makeRotationY(p.yaw).setPosition((p.from[0] + p.to[0]) / 2, 0, (p.from[1] + p.to[1]) / 2)];
      face.add(piercedWall(p.length, footY, top, 0, back, open, [0.1, dry, sooty]).applyMatrix4(by));
    }
    const core = new THREE.ExtrudeGeometry(new THREE.Shape(insetPlan(layout.plan.map((p) => p.from), back).map(([x, z]) => new THREE.Vector2(x, -z))), { depth: top - 0.02 - footY, bevelEnabled: false });
    wall.add(core.rotateX(-Math.PI / 2).translate(0, footY, 0));
  } else wall.shell((behindLeft - behindRight) / 2, [damp, dry, sooty, top + 0.05], zf - back - (stoneD - back) / 2, w - behindLeft - behindRight, stoneD - back);
  if (reveal && !layout.plan) face.add(piercedWall(w, footY, top + (openFront(b.roof.kind) ? 0.05 : 0), zf, back, voids, [0.1, dry, sooty]));
  for (const f of richSides) face.add(piercedWall(d, footY, top, f.half, back, f.voids, [0.1, dry, sooty]).applyMatrix4(faceTurn(f)));
  const sheet = new Parts();
  if (stoneD < d) {
    // A little into the gable, or daylight shows between the two.
    const UP = 0.12;
    const g = new THREE.BoxGeometry(w, top + UP - damp, d - stoneD).toNonIndexed().translate(0, (top + UP + damp) / 2, -stoneD / 2);
    const [p, uv] = [g.attributes.position, g.attributes.uv];
    const corner = (i: number): [number, number, number] => [p.getX(i), p.getY(i), p.getZ(i)];
    for (let i = 0; i < p.count; i += 3) ironUv(corner(i), corner(i + 1), corner(i + 2)).forEach(([u, v], k) => uv.setXY(i + k, u * IRON_UV[0], v * IRON_UV[1]));
    sheet.add(g);
  }
  if (!layout.plan) base.box(0, footY, 0.42, -back / 2, w, d - back);
  if (fore) base.box(layout.zero + layout.unit / 2, footY, 0.02, zf + fore / 2, layout.unit, fore);

  const street = openings.filter((o) => o.wall === 'front');
  if (layout.bands) bandedWall(w, zf, street.filter((o) => o.storey === 0), layout.bands.to, layout.bands.ends, relief, joint, layout.bands.every, layout.bands.plinth);
  const ornaments: RowStoreBuilt['ornaments'] = [];
  const clocks: RowStoreBuilt['clocks'] = [];
  // A front of real mouldings is drawn a second time, plainly, for the distance and for its shadow.
  const fine = layout.parts.some(({ part }) => part.is === 'moulding');
  const [farTrim, farRelief] = [new Parts(), new Parts()];
  for (const part of layout.parts) {
    // Its attic and pediment are of the same dressed stone as its mouldings.
    const round = layout.free && !part.fore && part.box[0] < 0.01 - w / 2 && part.box[2] > w / 2 - 0.01;
    const root = part.fore && part.box[1] < top - 0.02 ? part.fore : round ? d : undefined;
    drawPart(part, zf + part.fore, top, { wall: fine ? face : wall, trim, relief, joint, ornaments, reveal, root, faces: fine ? face : undefined });
    if (fine) drawPart(part, zf + part.fore, top, { wall: new Parts(), trim: farTrim, relief: farRelief, joint: new Parts(), faces: new Parts(), far: true, reveal, root });
    // Teeth and modillions stand along the other sides as well.
    if (round && (part.part.is === 'teeth' || part.part.is === 'row')) for (const [turn, half, out] of [[Math.PI / 2, d / 2, w / 2], [-Math.PI / 2, d / 2, w / 2]]) {
      const [stones, set] = [new Parts(), [] as RowStoreBuilt['ornaments']];
      drawPart({ ...part, box: [-half, part.box[1], half, part.box[3]] }, out, top, { wall: stones, trim: stones, relief: stones, joint: stones, ornaments: set });
      const by = new THREE.Matrix4().makeRotationY(turn);
      for (const g of stones.list) relief.add(g.applyMatrix4(by));
      for (const o of set) ornaments.push({ ...o, at: o.at.premultiply(by) });
    }
  }
  // Walls round the corner and the sides of a tower are drawn as a front is, then turned into their places.
  for (const f of layout.faces) {
    const by = faceTurn(f);
    for (const far of [false, true]) {
      const into = { wall: new Parts(), trim: new Parts(), relief: new Parts(), joint: new Parts(), faces: new Parts() };
      const [set, dials] = [[] as typeof ornaments, [] as typeof clocks];
      // Whatever begins over the wall's top stands on it: in a tower nothing does.
      for (const part of f.parts) drawPart(part, f.half, layout.plan || richSides.includes(f) ? top : Infinity, { ...into, ...(far ? { far } : { ornaments: set, clocks: dials }), reveal });
      const to = far ? { trim: farTrim, relief: farRelief } : { wall: face, trim, relief, joint, faces: face };
      for (const [name, parts] of Object.entries(to)) for (const g of into[name as keyof typeof into].list) parts.add(g.applyMatrix4(by));
      for (const o of set) ornaments.push({ ...o, at: o.at.premultiply(by) });
      for (const c of dials) clocks.push({ ...c, at: c.at.premultiply(by) });
    }
  }
  if (layout.tower) {
    const { x, z, half, foot, top: head } = layout.tower;
    face.box(x, foot, head, z, half * 2, half * 2);
  }
  const crown = layout.parts.find((q) => q.part.is === 'cornice' && q.box[1] > top - 0.02);
  if (crown) for (const q of layout.parts) if (q.part.is === 'pier' && q.part.style === 'blocks' && Math.abs(q.box[3] - top) < 0.05) breakForward(q, crown, zf, trim);
  // Rough walls have dressed stones at the corners and beside the openings, bonded into them; a measured front has its own in its table. Between two of them the rough wall shows.
  if (rough && !layout.measured) {
    const T = M.toothed;
    // All in the wall's courses: where a corner has its long stone, the opening beside it has its short one.
    const jamb = (x: number, side: 1 | -1, y0: number, y1: number, first: 0 | 1) => {
      for (let k = Math.round((y0 - 0.42) / T.everyM); 0.42 + (k + 0.5) * T.everyM < y1; k++) {
        const [from, long] = [0.42 + k * T.everyM, (k + first) % 2 === 0 ? T.long : T.short];
        relief.stone(x + (side * long) / 2, Math.max(from, y0) + T.gap, Math.min(from + T.everyM, y1), zf, long, T.out);
      }
    };
    jamb(-w / 2, 1, 0.42, ground - 0.2, 0);
    jamb(w / 2, -1, 0.42, ground - 0.2, 0);
    for (const o of street) {
      const foot = isDoorway(o.kind) ? 0.42 : o.y0;
      const head = o.y1 - o.rise;
      for (const side of [-1, 1] as const) jamb(o.u + side * (o.w / 2 + TRIMS.stone.jambM - 0.03), side, foot, head, 1);
    }
  }
  if (openFront(b.roof.kind)) {
    // The edge of the iron over an open gable: its top line is the roof's own, as measured, so that the gable keeps its height.
    const E = M.verge;
    const [foot, ridge] = [roofHeightAt(b.roof, w, d, w / 2, zf), ridgeHeight(b.roof, w, d)];
    const [slant, depth] = [Math.atan2(ridge - foot, w / 2), E.back + E.out];
    // One piece from eaves to eaves, mitred at the ridge.
    const [low, high, thick] = [top + foot + E.lift, top + ridge + E.lift, E.thick / Math.cos(slant)];
    const line = [[-w / 2, low], [0, high], [w / 2, low], [w / 2, low - thick], [0, high - thick], [-w / 2, low - thick]] as const;
    trim.add(new THREE.ExtrudeGeometry(new THREE.Shape(line.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, zf + E.out - depth));
  } else if (b.roof.parapetRound) {
    // The parapet goes round the other three sides, plain.
    const T = ROOF.parapetThick;
    const high = Math.max(...layout.parts.filter((q) => /^(balustrade|parapet)/.test(q.name)).map((q) => q.box[3]));
    wall.box(0, top, high, -zf + T / 2, w, T);
    for (const side of [-1, 1]) wall.box(side * (w / 2 - T / 2), top, high, 0, T, d - 2 * T);
  }

  // The long side walls on the wharf road: piers between the openings, a course under the eaves, the name painted between them.
  if (row.side) {
    const [side, m] = [row.side.wall === 'left' ? -1 : 1, M.sidePier];
    const deep = stoneD - 0.6;
    const taken = [...openings.filter((o) => o.wall === row.side!.wall && o.storey === 0).map((o) => ({ s: side < 0 ? d / 2 - o.u : d / 2 + o.u, half: o.w / 2 + 0.3 }))];
    const n = Math.max(1, Math.round(deep / m.everyM));
    for (let i = 0; i <= n; i++) {
      const s = 0.3 + (deep * i) / n;
      if (taken.some((t) => Math.abs(t.s - s) < t.half + m.w / 2)) continue;
      const [x, z] = [side * (w / 2 + m.out / 2), zf - s];
      relief.box(x, 0.42, dry, z, m.out, m.w);
      relief.box(x, dry, top - 0.3, z, m.out, m.w);
    }
    trim.box(side * (w / 2 + 0.09), top - 0.3, top - 0.04, zf - stoneD / 2, 0.18, stoneD);
    base.box(side * (w / 2 + 0.06), footY, 0.5, 0, 0.12, d);
  }

  // Steps of the door's own width where the ground outside lies lower than the floor.
  for (const o of openings) {
    // A portico or a forecourt has steps of its own in its table.
    if (!isDoorway(o.kind) || o.storey > 0 || (fore && o.wall === 'front')) continue;
    const { x: fx, z: fz, nx, nz } = o.frame;
    // Along the wall u runs to the right as seen from outside.
    const [tx, tz] = [nz, -nx];
    const deep = o.wall === 'front' ? reveal : o.bare ? reveal : 0;
    const place = (out: number): [number, number] => [fx + tx * o.u + nx * (out + deep), fz + tz * o.u + nz * (out + deep)];
    const drop = -groundAt(...place(0.3));
    const steps = Math.ceil((drop - 0.05) / M.step.rise);
    for (let k = 0; k < steps; k++) {
      const [x, z] = place(((steps - k) * M.step.tread) / 2 + 0.1);
      const [along, deep] = [o.w + 0.3, (steps - k) * M.step.tread + 0.2];
      const [low, high] = [-drop - 0.3, -drop + ((k + 1) * (drop + 0.03)) / steps];
      base.add(new THREE.BoxGeometry(along, high - low, deep).rotateY(Math.atan2(nx, nz)).translate(x, (low + high) / 2, z));
    }
  }

  if (!layout.plan) for (const parts of [trim, relief, farTrim, farRelief]) parts.dropInside(new THREE.Box3(new THREE.Vector3(-w / 2 - 0.001, footY, -d / 2 - 0.001), new THREE.Vector3(w / 2 + 0.001, top, zf - back + 0.001)));

  const group = new THREE.Group();
  const flues: THREE.Vector3[] = [];
  for (let i = 0; i < row.chimneys; i++) {
    const spec = i === 0 ? row.chimney : undefined;
    if (spec) {
      // Measured on the picture (harbourRows.ts RowPlace.chimney): stack, dentil band, cap cornice in two lifts, gabled top.
      const [x, z] = [w * spec.x, d / 2 - spec.behindM];
      const [sw, sd, sh] = spec.stack;
      const [bw, bd, bh] = spec.band;
      const [cw, cd, ch] = spec.cap;
      const [gw, gd, gh] = spec.gable;
      const yb = top + sh;
      wall.box(x, top, yb, z, sw, sd);
      trim.box(x, yb, yb + bh, z, bw, bd);
      const teeth = (n: number, at: (k: number) => readonly [number, number, number, number]) => {
        for (let k = 0; k < n; k++) {
          const [tx, tz, sx, sz] = at(k);
          trim.box(tx, yb + bh * 0.15, yb + bh * 0.85, tz, sx, sz);
        }
      };
      const nf = Math.max(2, Math.round(bw / 0.19));
      teeth(nf, (k) => [x - bw / 2 + ((k + 0.5) * bw) / nf, z + bd / 2 + 0.03, (bw / nf) * 0.55, 0.06]);
      const ns = Math.max(2, Math.round(bd / 0.19));
      teeth(ns, (k) => [x + bw / 2 + 0.03, z - bd / 2 + ((k + 0.5) * bd) / ns, 0.06, (bd / ns) * 0.55]);
      teeth(ns, (k) => [x - bw / 2 - 0.03, z - bd / 2 + ((k + 0.5) * bd) / ns, 0.06, (bd / ns) * 0.55]);
      const yc = yb + bh;
      trim.box(x, yc, yc + ch * 0.45, z, cw * 0.9, cd * 0.9);
      trim.box(x, yc + ch * 0.45, yc + ch, z, cw, cd);
      const yg = yc + ch;
      trim.box(x, yg, yg + gh * 0.15, z, gw, gd);
      const gable = new THREE.Shape();
      gable.moveTo(-gw / 2, 0);
      gable.lineTo(gw / 2, 0);
      gable.lineTo(0, gh * 0.85);
      gable.closePath();
      trim.add(new THREE.ExtrudeGeometry(gable, { depth: gd, bevelEnabled: false }).translate(x, yg + gh * 0.15, z - gd / 2));
      flues.push(new THREE.Vector3(x, yg + gh, z));
      continue;
    }
    const [x, z] = row.stackAt ? [w * row.stackAt[0], d / 2 - row.stackAt[1]] : [w * (i % 2 ? 0.3 : -0.3), -d * 0.2];
    const y1 = top + (row.stackAt ? row.stackAt[2] - 0.18 : roofHeightAt(b.roof, w, d, x, z) + ROOF.stackClear);
    wall.box(x, top, y1, z, 0.9, 0.9);
    trim.box(x, y1, y1 + 0.18, z, 1.08, 1.08);
    const pot = row.stackAt ? 0 : 0.6;
    if (pot) trim.add(new THREE.CylinderGeometry(0.15, 0.19, pot, 8).translate(x, y1 + 0.48, z));
    flues.push(new THREE.Vector3(x, y1 + 0.18 + pot, z));
  }

  // The roof and its lantern (townRoofs.ts).
  // Over a wall that has a dormer of stone in its own table stand no plain ones.
  const stoneDormer = (name: string) => (name === 'front' ? layout.parts : layout.faces.find((f) => f.name === name)?.parts ?? []).some((q) => q.name.startsWith('dormer'));
  const shape = roofShape(b.roof, w, d, layout.plan?.map((p) => ({ from: p.from, dormers: !stoneDormer(p.name) })));
  if (layout.nave) {
    const { front: out, deep } = layout.nave;
    const nave = naveShape(layout.nave, zf + out - deep, zf + out);
    for (const key of ['iron', 'wall'] as const) shape[key].push(...nave[key].map(([x, y, z]): (typeof shape)['iron'][number] => [x, y - top, z]));
  }
  for (const [points, material, name] of [[shape.iron, mats.iron, 'roof'], [shape.wall, row.ironFrom ? mats.sheet : wallMat, 'gables'], [shape.pale, mats.trim, 'lantern'], [shape.glass, mats.glass, 'dormers']] as const) {
    if (points.length === 0) continue;
    const g = new THREE.BufferGeometry();
    const uv: number[] = [];
    const scale = points === shape.iron || material === mats.sheet ? IRON_UV : [1 / 8, 1 / 8];
    for (let k = 0; k < points.length; k += 3) for (const [u, v] of ironUv(points[k], points[k + 1], points[k + 2])) uv.push(u * scale[0], v * scale[1]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    // Gables and lanterns are of the walls' stone and boards, which take their shade from the corners.
    if (material === mats.rubble) metreUv(g, M.rubble.metres, top);
    if (material === wallMat || material === mats.trim) g.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(() => (material === wallMat ? [age * tint[0], age * 0.99 * tint[1], age * 0.97 * tint[2]] : [age, age * 0.99, age * 0.97])), 3));
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.position.y = top;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  const boards: THREE.BufferGeometry[] = [];
  for (const { place, face: on, lettering, x, y, out, turn, outline, coarse = 1 } of storeLetters(b)) {
    const before = on ? on.half : zf;
    const turned = (g: THREE.BufferGeometry) => (on ? g.applyMatrix4(faceTurn(on)) : g);
    const c = cellOf(lettering);
    if (outline) {
      // A piece of the picture, laid in metres; another piece for every stone.
      const face = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([px, py]) => new THREE.Vector2(px, py))));
      const [wide, high] = [(coarse * WORM.w) / WORM.perM, (coarse * WORM.h) / WORM.perM];
      const [free, up] = [Math.max(0, wide - lettering.w), Math.max(0, high - lettering.h)];
      const [du, dv] = [free * (0.5 + 0.5 * Math.sin(x * 37 + y * 11)), up * (0.5 + 0.5 * Math.sin(x * 23 + y * 41))];
      const [at, uv] = [face.attributes.position, face.attributes.uv];
      for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u0 + Math.min(1, (at.getX(i) - x + lettering.w / 2 + du) / wide) * (c.u1 - c.u0), c.v0 + Math.min(1, (at.getY(i) - y + lettering.h / 2 + dv) / high) * (c.v1 - c.v0));
      boards.push(turned(face.translate(0, 0, before + out)));
      continue;
    }
    const board = new THREE.PlaneGeometry(lettering.w, lettering.h);
    if (place === 'hung') board.rotateY((turn! * Math.PI) / 2).translate(out, y, zf + x);
    else if (place === 'front') board.rotateZ(turn ?? 0).translate(x, y, before + out);
    else {
      const side = row.side!.wall === 'left' ? -1 : 1;
      board.rotateY((side * Math.PI) / 2).translate(side * (w / 2 + out), top + y, zf - x);
    }
    const uv = board.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u0 + uv.getX(i) * (c.u1 - c.u0), c.v0 + uv.getY(i) * (c.v1 - c.v0));
    boards.push(turned(board));
  }
  if (boards.length) {
    const signs = new THREE.Mesh(mergeGeometries(boards), mats.sign);
    boards.forEach((g) => g.dispose());
    signs.name = 'sign';
    group.add(signs);
  }
  if (fine) face.list.forEach(metresUv);
  const walls = wall.mesh(wallMat, 'walls', shade, tint);
  if (rough && walls) metreUv(walls.geometry, M.rubble.metres);
  for (const mesh of [walls, face.mesh(mats.wall, 'face', shade, M.face), base.mesh(mats.base, 'base', shade), sheet.mesh(mats.sheet, 'sheets'), joint.mesh(mats.joint, 'joints')]) if (mesh) group.add(mesh);
  let setFar: RowStoreBuilt['setFar'];
  if (fine) {
    const [near, plain, thrown] = [new Parts(), new Parts(), farTrim.corners()];
    near.list.push(...trim.list, ...relief.list);
    plain.list.push(...farTrim.list, ...farRelief.list);
    const front = near.mesh(mats.carved, 'front', shade, M.wornTrim)!;
    const far = plain.mesh(mats.carved, 'front', shade, M.wornTrim)!.geometry;
    // Both shapes lie in one buffer, the near one first; what throws the shadow is the first part of the plain one.
    const [a, b] = [front.geometry.attributes.position.count, far.attributes.position.count];
    const both = mergeGeometries([front.geometry, far]);
    const upTo = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
    const shape = (from: number, n: number) => {
      const g = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(both.attributes)) g.setAttribute(name, at);
      g.setIndex(upTo(from, n));
      setShadowShape(g, upTo(a, thrown));
      return g;
    };
    const shapes = [shape(0, a), shape(a, b)];
    front.geometry = shapes[0];
    front.userData.moves = true;
    throwSimpleShadow(front);
    group.add(front);
    setFar = (now) => { front.geometry = shapes[now ? 1 : 0]; };
  } else for (const mesh of [trim.mesh(mats.trim, 'trim', shade, M.wornTrim), relief.mesh(mats.trim, 'relief', shade, M.wornTrim)]) if (mesh) group.add(mesh);
  // Painted shade throws none.
  for (const mesh of group.children) if (mesh.name === 'joints' || mesh.name === 'relief') mesh.castShadow = false;
  if (fore) {
    group.position.z = -fore / 2;
    const back = new THREE.Matrix4().makeTranslation(0, 0, -fore / 2);
    flues.forEach((f) => f.applyMatrix4(back));
    for (const o of [...ornaments, ...clocks]) o.at.premultiply(back);
  }
  return { group, flues, wallTop: top, ornaments, clocks, setFar };
}

/**
 * Close-boarded fences round the yards of the stores, on every side no building closes. One mesh a yard, so that those out of view are not
 * drawn. A board is its two faces: its edges are 3 cm deep. Its shadow is that of a plain wall.
 */
export function buildYardFences(groundAt: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh[] {
  const F = M.fence;
  const inset = 0.1;
  return HARBOUR_YARDS.flatMap((yard) => {
    const [boards, shade] = [new Parts(), new Parts()];
    /** `out`: which way the outside lies, across the fence. */
    const run = (x0: number, z0: number, x1: number, z1: number, out: 1 | -1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / F.everyM));
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const long = len / n;
      const pitch = long / F.boards;
      const face = out * (F.post / 2 + F.rail.thick + 0.01);
      const rail = out * (F.post / 2 + F.rail.thick / 2);
      for (let i = 0; i < n; i++) {
        const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / n, z0 + ((z1 - z0) * (i + 0.5)) / n];
        const y = groundAt(x, z);
        // Upright boards of uneven height with a gap between two.
        for (let k = 0; k < F.boards; k++) {
          const off = (k + 0.5) * pitch - long / 2;
          const tall = F.h + 0.05 * Math.sin((i * F.boards + k) * 12.9);
          for (const turn of alongX ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2]) {
            boards.add(new THREE.PlaneGeometry(pitch - 0.025, tall + 0.25).rotateY(turn).translate(alongX ? x + off : x + face, y + (tall - 0.25) / 2, alongX ? z + face : z + off));
          }
        }
        for (const at of F.rail.at) boards.box(alongX ? x : x + rail, y + at - F.rail.h / 2, y + at + F.rail.h / 2, alongX ? z + rail : z, alongX ? long : F.rail.thick, alongX ? F.rail.thick : long);
        boards.box(x0 + ((x1 - x0) * i) / n, y - 0.3, y + F.h - 0.06, z0 + ((z1 - z0) * i) / n, F.post, F.post);
        shade.box(x, y - 0.25, y + F.h, z, alongX ? long : 0.03, alongX ? 0.03 : long);
      }
    };
    const r: Yard = yard;
    const [a, b, c, d] = [r.minX + inset, r.maxX - inset, r.minZ + inset, r.maxZ - inset];
    if (!r.open.includes('north')) run(a, c, b, c, -1);
    if (!r.open.includes('south')) run(a, d, b, d, 1);
    if (!r.open.includes('west')) run(a, c, a, d, -1);
    if (!r.open.includes('east')) run(b, c, b, d, 1);
    const seen = boards.corners();
    boards.list.push(...shade.list);
    const fence = boards.mesh(material, `yard-fence ${yard.id}`);
    if (!fence) return [];
    const upTo = (from: number, to: number) => Uint32Array.from({ length: to - from }, (_, i) => from + i);
    fence.geometry.setIndex(new THREE.BufferAttribute(upTo(0, seen), 1));
    setShadowShape(fence.geometry, upTo(seen, fence.geometry.attributes.position.count));
    throwSimpleShadow(fence);
    return [fence];
  });
}
