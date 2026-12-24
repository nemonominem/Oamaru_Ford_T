import { BOUNDARY_FENCE_OFFSET } from './boundaryFence';
import { COUNTRY_ROADS, countryRoad, pointOnRoad } from './countryRoads';

// C-157 (Gilles, 24 Dec 2026: "These houses are too basic. NZ houses would have been Victorian style"):
// the houses beyond the boundary fence, as plain numbers. No three.js here: countryside.ts turns the triangles
// into meshes, and the tests read the same triangles.
//
//   HOUSE_KINDS    what each kind of house is made of (sizes, roof, verandah, bay, lean-to)
//   COUNTRY_HOUSES which house stands where: a road, a distance along it, a side and a setback
//   PAINT          every colour a house can use
//   houseParts()   one house as a list of solid parts in its own frame (x across the front, y up from
//                  the floor, z towards the road)
//   houseTriangles() the same parts in the world, standing on the ground it is given
//
// Sources for the forms (HISTORY.md H-085, and the research notes of 24 Dec 2026 on the qa branch,
// extra/2026-12-24/research/09-houses-on-the-town-edges-1914.md):
//   [A] Heritage New Zealand List 9701, Dalgety, Rattray and Company Manager's Cottage (Former), 44 Tyne Street,
//       1861: "single storey colonial cottage of a form typical of the 1860s", symmetrical front, a central door
//       with a multi-pane double-hung sash window each side, a veranda across the front, a cat-slide at the rear,
//       an external brick chimney on a gable end; "A typical cottage was two small rooms under a gable roof,
//       with a lean-to at the rear"; its privy began as a separate closet outside.
//   [C] BRANZ Renovate, villa pages: hip roof at 30 to 45 degrees in corrugated iron; bay options none or a
//       single bay facing the street with a gable over it; a veranda across the front, its roof below the eaves
//       and generally curved, butting into the bay; posts 4 by 4 inches; fretwork trim; stud 3 to 3.6 m;
//       double-hung sashes; weatherboards; kitchen in a lean-to; wash-house and privy in separate sheds behind.
//   H-031 (Waitaki District Council): walls cream, fawn, pale green or beige; doors and sashes dark red with
//       dark green or brown frames and sills; iron roofs unpainted or dark red.
//   Outbuildings on the outskirts (stable, shed): Otago Daily Times advertisements 1910 to 1915, in the notes.
// Assumed (ours), not in any source read: every size not given above (all of the cottage's and shed's, widths
// and depths of the villas); two panes over two in each sash; a light over a villa's door; boxed eaves; two
// chimneys through a villa's roof and where they stand; the 40 degree bay gable, its bargeboards and finial;
// the 20 degree lean-to; the fretwork drawn as one pale band; the colour of verandah timber and base boards;
// how many windows a side wall has; the steps; the shed as a kind; where each house stands and which kind is
// where. Our choice, not a finding: only timber cottages and villas here. The notes say stone houses in
// Oamaru were few and mostly large; where they stood on the town's edges in 1914 is not known.

export type P3 = [number, number, number];
export type GroundFn = (x: number, z: number) => number;

export const PAINT = {
  // H-031: rendered and weatherboard walls cream, dark cream, fawn, pale green or beige; [D] adds grey.
  cream: 0xd6ccab,
  darkCream: 0xc4b68f,
  fawn: 0xb39d79,
  paleGreen: 0xa3ae92,
  // H-031: corrugated iron roofs unpainted or red oxide.
  redOxide: 0x7a4034,
  iron: 0x878c8d,
  // H-031: doors and sashes dark red; frames and sills dark green or brown.
  door: 0x6a2a25,
  sash: 0x6a2a25,
  frame: 0x4f3f30,
  // Ours.
  trim: 0xe2dac2, // verandah posts, frieze, bargeboards, finial
  glass: 0x1e2428,
  brick: 0x87543f,
  base: 0x6b6358, // base boards between the floor and the ground
  deck: 0x77684f, // verandah floor, shed doors
  shedWall: 0x857862, // unpainted boards
} as const;
export type PaintKey = keyof typeof PAINT;
export type WallPaint = 'cream' | 'darkCream' | 'fawn' | 'paleGreen' | 'shedWall';
export type RoofPaint = 'redOxide' | 'iron';

export type HouseKindId = 'cottage' | 'squareVilla' | 'bayVilla' | 'shed' | 'washHouse' | 'privy';
export interface HouseKind {
  /** Width of the front and depth of the main body, m. */
  w: number;
  d: number;
  /** Floor to top of wall, m. [C]: 3 to 3.6 for a villa. */
  stud: number;
  roof: 'gable' | 'hip';
  pitchDeg: number;
  eave: number;
  /** Depth of the front verandah, 0 for none. */
  verandah: number;
  /** Depth of the rear lean-to, 0 for none, and the part of the width it takes. */
  leanTo: number;
  leanToWidth: number;
  /** Width and projection of the front bay, 0 for none. */
  bayW: number;
  bayOut: number;
  /** Chimneys: 'gableEnd' outside an end wall [A], 'inside' through the roof. */
  chimneys: 'gableEnd' | 'inside' | 'none';
  /** 'house': a panelled door between sash windows; 'pair': a pair of shed doors; 'plank': one plank door. */
  front: 'house' | 'pair' | 'plank';
  /** True: a wash-house and a privy stand behind it [A], [C]. */
  outbuildings: boolean;
}

export const HOUSE_KINDS: Record<HouseKindId, HouseKind> = {
  // [A], [B]: gabled timber cottage, verandah across the front, cat-slide lean-to behind, chimney on a gable end.
  cottage: { w: 8.4, d: 4.6, stud: 2.6, roof: 'gable', pitchDeg: 40, eave: 0.3, verandah: 1.5, leanTo: 2.4, leanToWidth: 1, bayW: 0, bayOut: 0, chimneys: 'gableEnd', front: 'house', outbuildings: true },
  // [C] (bay option "none"): hip roof, verandah across the whole front, lean-to behind.
  squareVilla: { w: 9.6, d: 8, stud: 3.2, roof: 'hip', pitchDeg: 35, eave: 0.4, verandah: 1.8, leanTo: 2.6, leanToWidth: 0.7, bayW: 0, bayOut: 0, chimneys: 'inside', front: 'house', outbuildings: true },
  // [C]: single-bay villa: the bay faces the street under its own gable and the verandah butts into it.
  bayVilla: { w: 10.4, d: 8.4, stud: 3.3, roof: 'hip', pitchDeg: 35, eave: 0.4, verandah: 1.8, leanTo: 2.6, leanToWidth: 0.7, bayW: 3.8, bayOut: 1.5, chimneys: 'inside', front: 'house', outbuildings: true },
  // A farm shed: boards and iron, doors in the front gable.
  shed: { w: 5, d: 8, stud: 2.6, roof: 'gable', pitchDeg: 30, eave: 0.2, verandah: 0, leanTo: 0, leanToWidth: 0, bayW: 0, bayOut: 0, chimneys: 'none', front: 'pair', outbuildings: false },
  // [A], [C]: the wash-house and the privy are separate sheds behind the house. Sizes ours.
  washHouse: { w: 3, d: 2.4, stud: 2.1, roof: 'gable', pitchDeg: 25, eave: 0.15, verandah: 0, leanTo: 0, leanToWidth: 0, bayW: 0, bayOut: 0, chimneys: 'none', front: 'plank', outbuildings: false },
  privy: { w: 1.2, d: 1.2, stud: 2, roof: 'gable', pitchDeg: 30, eave: 0.1, verandah: 0, leanTo: 0, leanToWidth: 0, bayW: 0, bayOut: 0, chimneys: 'none', front: 'plank', outbuildings: false },
};

/** Pitch of a lean-to's and a cat-slide's roof and of a bay's gable, degrees. */
const LEAN_TO_PITCH_DEG = 20;
const BAY_PITCH_DEG = 40;
/** Thickness of a roof sheet with its battens, and how far a gable roof oversails its end walls. */
const SHEET_M = 0.07;
const VERGE_M = 0.25;
/** A gable-end chimney: how far it stands out from the wall, and its width along the wall. */
const END_CHIMNEY = { outM: 0.6, alongM: 1.1 } as const;
/** How far behind a house its wash-house and privy stand, m from the back of the lean-to. */
const WASH_HOUSE_BEHIND_M = 2.5;
const PRIVY_BEHIND_M = 6;
/** Height of the floor above the highest ground under the house. */
export const FLOOR_ABOVE_GROUND_M = 0.3;
/** The base boards reach this far below the lowest ground under the house. */
export const BASE_BELOW_GROUND_M = 0.3;

export interface CountryHouse {
  id: string;
  kind: HouseKindId;
  /** The road it faces, metres past the boundary fence along it, the side (-1: smaller x or z, +1: larger). */
  road: string;
  along: number;
  side: -1 | 1;
  /** From the road's edge to the front wall, m. */
  setback: number;
  wall: WallPaint;
  roof: RoofPaint;
  /** Which end the bay and the gable-end chimney are on. */
  mirror: boolean;
  /** Houses of one cluster are drawn as one set of meshes, so a cluster out of view costs nothing. */
  cluster: string;
}

/** Generic unnamed houses (MOOD.md 2.5: nothing named until the old photographs are reviewed). */
const DWELLINGS: readonly CountryHouse[] = [
  // The last houses of the town along the north road: villas nearest the town, a cottage further out.
  { id: 'north-1', kind: 'bayVilla', road: 'north-road', along: 14, side: -1, setback: 6, wall: 'cream', roof: 'redOxide', mirror: false, cluster: 'north' },
  { id: 'north-2', kind: 'squareVilla', road: 'north-road', along: 26, side: 1, setback: 6, wall: 'fawn', roof: 'iron', mirror: false, cluster: 'north' },
  { id: 'north-3', kind: 'cottage', road: 'north-road', along: 38, side: -1, setback: 5, wall: 'paleGreen', roof: 'redOxide', mirror: true, cluster: 'north' },
  { id: 'north-4', kind: 'bayVilla', road: 'north-road', along: 54, side: 1, setback: 6, wall: 'darkCream', roof: 'iron', mirror: true, cluster: 'north' },
  // Along the inland road.
  { id: 'inland-1', kind: 'squareVilla', road: 'inland-road', along: 13, side: -1, setback: 6, wall: 'darkCream', roof: 'redOxide', mirror: false, cluster: 'inland' },
  { id: 'inland-2', kind: 'cottage', road: 'inland-road', along: 30, side: 1, setback: 5, wall: 'cream', roof: 'iron', mirror: false, cluster: 'inland' },
  { id: 'inland-3', kind: 'bayVilla', road: 'inland-road', along: 46, side: -1, setback: 6, wall: 'paleGreen', roof: 'iron', mirror: true, cluster: 'inland' },
  // The homestead at the end of the farm track, with its shed across the yard.
  { id: 'homestead', kind: 'bayVilla', road: 'homestead-track', along: 50, side: -1, setback: 4, wall: 'cream', roof: 'redOxide', mirror: false, cluster: 'homestead' },
  { id: 'homestead-shed', kind: 'shed', road: 'homestead-track', along: 51, side: 1, setback: 5, wall: 'shedWall', roof: 'iron', mirror: false, cluster: 'homestead' },
];

/** The wash-house and the privy behind a dwelling [A], [C]: placed from the dwelling's own row. */
function outbuildingsOf(house: CountryHouse): CountryHouse[] {
  const k = HOUSE_KINDS[house.kind];
  if (!k.outbuildings) return [];
  const back = house.setback + k.d + k.leanTo;
  return [
    { ...house, id: `${house.id}-wash-house`, kind: 'washHouse', along: house.along - k.w / 2 + HOUSE_KINDS.washHouse.w / 2, setback: back + WASH_HOUSE_BEHIND_M, wall: 'shedWall', roof: 'iron', mirror: false },
    { ...house, id: `${house.id}-privy`, kind: 'privy', along: house.along + k.w / 2 - HOUSE_KINDS.privy.w / 2, setback: back + PRIVY_BEHIND_M, wall: 'shedWall', roof: 'iron', mirror: false },
  ];
}

/** Every building: the dwellings and shed of the table, and each dwelling's wash-house and privy. */
export const COUNTRY_HOUSES: readonly CountryHouse[] = DWELLINGS.flatMap((h) => [h, ...outbuildingsOf(h)]);

export interface HousePlacement {
  x: number;
  z: number;
  /** Turn about the vertical: the front (the house's own +z) points along (sin yaw, cos yaw), as the car's heading does. */
  yaw: number;
}

/** Where a house stands and which way it faces: always the road in its row. */
export function housePlacement(house: CountryHouse): HousePlacement {
  const road = countryRoad(house.road);
  const kind = HOUSE_KINDS[house.kind];
  const lateral = house.side * (road.width / 2 + house.setback + kind.d / 2);
  const p = pointOnRoad(road, BOUNDARY_FENCE_OFFSET, house.along, lateral);
  // North road: the side axis is x, so a house on the -x side faces +x. West road: the side axis is z.
  const yaw = road.side === 'north' ? (house.side < 0 ? Math.PI / 2 : -Math.PI / 2) : house.side < 0 ? 0 : Math.PI;
  return { x: p.x, z: p.z, yaw };
}

const toWorld = (at: HousePlacement, floor: number, p: P3): P3 => {
  const c = Math.cos(at.yaw);
  const s = Math.sin(at.yaw);
  return [at.x + p[0] * c + p[2] * s, floor + p[1], at.z - p[0] * s + p[2] * c];
};

/** The corners of everything the house covers (body, verandah, bay, lean-to, gable-end chimney), in the world. */
export function houseFootprint(house: CountryHouse): [number, number][] {
  const k = HOUSE_KINDS[house.kind];
  const at = housePlacement(house);
  const side = k.chimneys === 'gableEnd' ? END_CHIMNEY.outM + 0.06 : 0;
  const front = k.d / 2 + Math.max(k.verandah, k.bayOut);
  const back = -k.d / 2 - k.leanTo;
  const corners: P3[] = [
    [-k.w / 2 - side, 0, back],
    [k.w / 2 + side, 0, back],
    [k.w / 2 + side, 0, front],
    [-k.w / 2 - side, 0, front],
  ];
  return corners.map((c) => {
    const w = toWorld(at, 0, c);
    return [w[0], w[2]];
  });
}

/** Lowest and highest ground under a house: its corners, edge middles and middle. */
export function groundUnder(house: CountryHouse, ground: GroundFn): { min: number; max: number } {
  const c = houseFootprint(house);
  let min = Infinity;
  let max = -Infinity;
  const take = (x: number, z: number) => {
    const h = ground(x, z);
    min = Math.min(min, h);
    max = Math.max(max, h);
  };
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    take(a[0], a[1]);
    take((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  take((c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2);
  return { min, max };
}

/** Floor level: FLOOR_ABOVE_GROUND_M over the highest ground under the house, as a house on piles sits. */
export const floorLevel = (house: CountryHouse, ground: GroundFn): number => groundUnder(house, ground).max + FLOOR_ABOVE_GROUND_M;

export interface HousePart {
  paint: PaintKey;
  /** Triangles in the house's own frame, three points each, wound to face outward. */
  tris: P3[];
  /** True: 4 to 6 cm across (glazing bars, sills). The caller leaves these out where they are under a pixel. */
  fine: boolean;
}

/** A convex solid from its corner points and faces (each face a convex polygon, any winding): triangles facing outward. */
function solid(points: P3[], faces: number[][]): P3[] {
  const centre: P3 = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) centre[i] += p[i] / points.length;
  const out: P3[] = [];
  for (const face of faces) {
    for (let k = 1; k < face.length - 1; k++) {
      const a = points[face[0]];
      const b = points[face[k]];
      const c = points[face[k + 1]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const m = [(a[0] + b[0] + c[0]) / 3 - centre[0], (a[1] + b[1] + c[1]) / 3 - centre[1], (a[2] + b[2] + c[2]) / 3 - centre[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) out.push(a, b, c);
      else out.push(a, c, b);
    }
  }
  return out;
}

/** A box by its centre and sizes. */
function box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): P3[] {
  const x0 = cx - sx / 2;
  const x1 = cx + sx / 2;
  const y0 = cy - sy / 2;
  const y1 = cy + sy / 2;
  const z0 = cz - sz / 2;
  const z1 = cz + sz / 2;
  return solid(
    [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ],
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]
  );
}

/**
 * A convex outline pushed along an axis. Along 'x' the outline is given as (z, y) points and runs from x = from
 * to x = to; along 'z' it is given as (x, y) points.
 */
function extrude(outline: [number, number][], axis: 'x' | 'z', from: number, to: number): P3[] {
  const at = (p: [number, number], t: number): P3 => (axis === 'x' ? [t, p[1], p[0]] : [p[0], p[1], t]);
  const n = outline.length;
  const points: P3[] = [...outline.map((p) => at(p, from)), ...outline.map((p) => at(p, to))];
  const faces: number[][] = [outline.map((_, i) => i), outline.map((_, i) => n + i)];
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
  return solid(points, faces);
}

/** A hip roof on a w x d base at height y0: the ridge runs along the longer side, the four slopes rise at one pitch. */
function hipRoof(y0: number, w: number, d: number, pitchDeg: number): P3[] {
  const rise = (Math.min(w, d) / 2) * Math.tan((pitchDeg * Math.PI) / 180);
  const rx = Math.max(0, (w - d) / 2);
  const rz = Math.max(0, (d - w) / 2);
  return solid(
    [
      [-w / 2, y0, -d / 2], [w / 2, y0, -d / 2], [w / 2, y0, d / 2], [-w / 2, y0, d / 2],
      [-rx, y0 + rise, -rz], [rx, y0 + rise, rz],
    ],
    // Base, then the two long slopes and the two hips: which is which depends on the way the ridge runs.
    w >= d ? [[0, 1, 2, 3], [3, 2, 5, 4], [1, 0, 4, 5], [0, 3, 4], [2, 1, 5]] : [[0, 1, 2, 3], [1, 2, 5, 4], [3, 0, 4, 5], [2, 3, 5], [0, 1, 4]]
  );
}
/** Height of a hip roof's ridge above its base. */
export const hipRise = (w: number, d: number, pitchDeg: number): number => (Math.min(w, d) / 2) * Math.tan((pitchDeg * Math.PI) / 180);

/** A roof sheet SHEET_M thick between two points of an outline, pushed along an axis: it has an underside. */
function sheet(a: [number, number], b: [number, number], axis: 'x' | 'z', from: number, to: number, thick = SHEET_M): P3[] {
  return extrude([a, b, [b[0], b[1] - thick], [a[0], a[1] - thick]], axis, from, to);
}

/**
 * One house as solid parts in its own frame: x across the front, y up from the floor (0), z towards the road,
 * with the front wall at z = d / 2. `baseDepth` is how far the base boards reach below the floor.
 */
export function houseParts(house: CountryHouse, baseDepth: number): HousePart[] {
  const k = HOUSE_KINDS[house.kind];
  const parts: HousePart[] = [];
  const add = (paint: PaintKey, tris: P3[], fine = false) => parts.push({ paint, tris, fine });
  const { w, d, stud } = k;
  const tan = Math.tan((k.pitchDeg * Math.PI) / 180);
  const leanTan = Math.tan((LEAN_TO_PITCH_DEG * Math.PI) / 180);
  const bayTan = Math.tan((BAY_PITCH_DEG * Math.PI) / 180);
  const m = house.mirror ? -1 : 1;
  const front = d / 2;
  const back = -d / 2;
  const leanW = w * k.leanToWidth;
  const leanBackH = stud - k.leanTo * leanTan;
  const floorBack = back - k.leanTo;
  /** Base boards from the floor down to below the lowest ground, under one floor-level part. */
  const base = (cx: number, cz: number, sx: number, sz: number) => add('base', box(cx, -baseDepth / 2, cz, sx - 0.08, baseDepth, sz - 0.08));

  // The walls, on their base boards.
  base(0, 0, w, d);
  if (k.leanTo > 0) base(0, (back + floorBack) / 2, leanW, k.leanTo + 0.08);
  add(house.wall, box(0, stud / 2, 0, w, stud, d));

  // A window or door on a wall: `out` is how far its face stands proud of the wall.
  type Face = 'front' | 'left' | 'right';
  const onWall = (face: Face, u: number, y: number, su: number, sy: number, out: number, thick: number, frontZ = front): P3[] =>
    face === 'front'
      ? box(u, y, frontZ + out - thick / 2, su, sy, thick)
      : box((face === 'right' ? 1 : -1) * (w / 2 + out - thick / 2), y, u, thick, sy, su);
  // [A], [C]: a double-hung sash. H-031: frame and sill brown, sashes dark red. Two panes over two is ours.
  const SASH_W = 0.95;
  const sashWindow = (face: Face, u: number, frontZ = front) => {
    const wh = stud > 3 ? 1.75 : 1.4;
    const y = (stud > 3 ? 0.85 : 0.8) + wh / 2;
    add('frame', onWall(face, u, y, SASH_W + 0.18, wh + 0.18, 0.05, 0.05, frontZ));
    add('glass', onWall(face, u, y, SASH_W, wh, 0.07, 0.04, frontZ));
    add('sash', onWall(face, u, y, SASH_W, 0.06, 0.09, 0.03, frontZ), true);
    add('sash', onWall(face, u, y, 0.045, wh, 0.09, 0.03, frontZ), true);
    add('frame', onWall(face, u, y - wh / 2 - 0.12, SASH_W + 0.26, 0.06, 0.12, 0.12, frontZ), true);
  };
  const frontWindowAt = w * 0.27;

  // The roof.
  const bayX = m * (w / 2 - k.bayW / 2);
  let ridgeY = stud;
  if (k.roof === 'gable') {
    // The ridge runs along the longer side: across the front for a cottage [A], front to back for a shed.
    const alongFront = w >= d;
    const half = (alongFront ? d : w) / 2;
    const run = (alongFront ? w : d) / 2;
    const axis = alongFront ? 'x' : 'z';
    const rise = half * tan;
    ridgeY = stud + rise;
    const eaveY = stud - k.eave * tan;
    // The gable ends are wall, not roof.
    add(house.wall, extrude([[-half, stud], [half, stud], [0, ridgeY]], axis, -run, run));
    add(house.roof, sheet([0, ridgeY + SHEET_M], [half + k.eave, eaveY + SHEET_M], axis, -run - VERGE_M, run + VERGE_M));
    if (alongFront && k.leanTo > 0) {
      // [A]: the cat-slide. The rear slope carries on over the lean-to at a lower pitch.
      add(house.roof, sheet([0, ridgeY + SHEET_M], [-half, stud + SHEET_M], axis, -run - VERGE_M, run + VERGE_M));
      add(house.roof, sheet([-half, stud + SHEET_M], [floorBack - k.eave, leanBackH - k.eave * leanTan + SHEET_M], axis, -run - VERGE_M, run + VERGE_M));
    } else {
      add(house.roof, sheet([0, ridgeY + SHEET_M], [-half - k.eave, eaveY + SHEET_M], axis, -run - VERGE_M, run + VERGE_M));
    }
  } else {
    // [C]: a hip roof over the main body. Boxed eaves at the top of the wall are ours.
    const rw = w + 2 * k.eave;
    const rd = d + 2 * k.eave;
    ridgeY = stud + hipRise(rw, rd, k.pitchDeg);
    add(house.roof, hipRoof(stud, rw, rd, k.pitchDeg));
  }

  // The rear lean-to: walls up to its skillion roof [C].
  if (k.leanTo > 0) {
    add(house.wall, extrude([[back, 0], [back, stud], [floorBack, leanBackH], [floorBack, 0]], 'x', -leanW / 2, leanW / 2));
    if (k.roof === 'hip') {
      add(house.roof, sheet([back, stud + SHEET_M], [floorBack - VERGE_M, leanBackH - VERGE_M * leanTan + SHEET_M], 'x', -leanW / 2 - 0.2, leanW / 2 + 0.2));
    }
  }

  // [C]: the bay faces the street under its own gable, which comes out of the main roof.
  let verandahFrom = -w / 2;
  let verandahTo = w / 2;
  if (k.bayW > 0) {
    const bayFront = front + k.bayOut;
    const bayRise = (k.bayW / 2) * bayTan;
    const eaveY = stud - k.eave * bayTan;
    base(bayX, front + k.bayOut / 2, k.bayW, k.bayOut + 0.08);
    add(house.wall, box(bayX, stud / 2, front + k.bayOut / 2, k.bayW, stud, k.bayOut));
    add(house.wall, extrude([[bayX - k.bayW / 2, stud], [bayX + k.bayW / 2, stud], [bayX, stud + bayRise]], 'z', 0, bayFront));
    for (const s of [-1, 1]) {
      const eaveX = bayX + s * (k.bayW / 2 + k.eave);
      // Both sheets run back into the main roof. On the house's end side the overhang starts outside the main eave: behind it the
      // sheet stops at the wall line, or it would hang below that eave.
      const top: [number, number] = [bayX, stud + bayRise + SHEET_M];
      if (s === m) add(house.roof, sheet(top, [bayX + (s * k.bayW) / 2, stud + SHEET_M], 'z', 0, front + k.eave));
      add(house.roof, sheet(top, [eaveX, eaveY + SHEET_M], 'z', s === m ? front + k.eave : 0, bayFront + 0.3));
      // Bargeboards on the gable and a finial at its top (ours).
      add('trim', sheet([bayX, stud + bayRise + 0.05], [eaveX, eaveY + 0.05], 'z', bayFront + 0.3, bayFront + 0.35, 0.2));
    }
    add('trim', box(bayX, stud + bayRise + 0.4, bayFront + 0.32, 0.07, 0.8, 0.07));
    if (k.front === 'house') {
      sashWindow('front', bayX - 0.75, bayFront);
      sashWindow('front', bayX + 0.75, bayFront);
    }
    if (m > 0) verandahTo = bayX - k.bayW / 2;
    else verandahFrom = bayX + k.bayW / 2;
  }

  // [A], [C]: the verandah across the front. Its roof starts below the eaves and curves down at the edge.
  if (k.verandah > 0) {
    const v = k.verandah;
    const vw = verandahTo - verandahFrom;
    const vx = (verandahFrom + verandahTo) / 2;
    const y0 = stud - 0.3;
    const drop = 0.32;
    const thick = 0.05;
    const mid = front + v * 0.6;
    const edge = front + v + 0.15;
    const postZ = front + v - 0.08;
    // The posts reach the underside of the roof where they stand, 1 cm into the sheet.
    const roofAtPosts = y0 - drop * 0.3 - (drop * 0.7 * (postZ - mid)) / (edge - mid);
    const postTop = roofAtPosts - thick + 0.01;
    add('deck', box(vx, -0.06, front + v / 2, vw, 0.12, v));
    add('base', box(vx, -0.12 - (baseDepth - 0.12) / 2, front + v / 2 - 0.02, vw - 0.2, baseDepth - 0.12, v - 0.04));
    const endA = verandahFrom - (k.bayW > 0 && m < 0 ? 0 : 0.15);
    const endB = verandahTo + (k.bayW > 0 && m > 0 ? 0 : 0.15);
    add(house.roof, sheet([front, y0], [mid, y0 - drop * 0.3], 'x', endA, endB, thick));
    add(house.roof, sheet([mid, y0 - drop * 0.3], [edge, y0 - drop], 'x', endA, endB, thick));
    // [C]: 4 by 4 inch posts: one at each end, one each side of the door where there is room, none before a window.
    const postXs = [verandahFrom + 0.1, verandahTo - 0.1];
    for (const px of [-0.85, 0.85]) if (px > verandahFrom + 1 && px < verandahTo - 1) postXs.push(px);
    for (const px of postXs) add('trim', box(px, postTop / 2, postZ, 0.1, postTop, 0.1));
    // The fretwork frieze between the posts, as one pale band (ours).
    add('trim', box(vx, postTop - 0.1, postZ, vw - 0.2, 0.2, 0.04));
    // Steps from the verandah down to the path: each one is solid down to the foot of the base boards, so none hangs in the air.
    const steps = Math.min(9, Math.ceil(baseDepth / 0.18));
    for (let i = 1; i <= steps; i++) {
      const tread = -0.12 - (i - 1) * 0.18;
      if (tread <= -baseDepth) break;
      add('deck', box(0, (tread - baseDepth) / 2, front + v + i * 0.28 - 0.14, 1.5, tread + baseDepth, 0.28));
    }
  }

  if (k.front === 'house') {
    // The front door in the middle of the street front [A], [C]. The light over a villa's door is ours.
    const light = stud > 3;
    add('frame', onWall('front', 0, light ? 1.33 : 1.06, 1.1, light ? 2.66 : 2.12, 0.04, 0.04));
    add('door', onWall('front', 0, 1.0, 0.9, 2.0, 0.07, 0.05));
    if (light) add('glass', onWall('front', 0, 2.33, 0.9, 0.46, 0.06, 0.04));
    // One window each side of the door; a bay takes the place of the one on its side.
    for (const s of [-1, 1]) if (!(k.bayW > 0 && s === m)) sashWindow('front', s * frontWindowAt);
    // Side walls: one window on a cottage's free end, two on a villa's side (ours).
    const sideAt = k.roof === 'hip' ? [-d * 0.22, d * 0.22] : [0];
    for (const face of ['left', 'right'] as const) {
      if (k.chimneys === 'gableEnd' && (face === 'right') === (m > 0)) continue;
      for (const u of sideAt) sashWindow(face, u);
    }
  } else if (k.front === 'pair') {
    // The shed: a pair of doors in the front gable.
    add('deck', onWall('front', 0, 1.15, 2.6, 2.3, 0.04, 0.05));
  } else {
    add('deck', onWall('front', 0, 0.95, 0.75, 1.9, 0.04, 0.05));
  }

  // Chimneys.
  if (k.chimneys === 'gableEnd') {
    // [A]: an external brick chimney on a gable end, rising past the ridge.
    const top = ridgeY + 0.9;
    const cx = m * (w / 2 + END_CHIMNEY.outM / 2);
    add('brick', box(cx, (top - baseDepth) / 2, 0, END_CHIMNEY.outM, top + baseDepth, END_CHIMNEY.alongM));
    add('brick', box(cx, top + 0.05, 0, END_CHIMNEY.outM + 0.12, 0.1, END_CHIMNEY.alongM + 0.12));
  } else if (k.chimneys === 'inside') {
    // Two brick chimneys through the roof (how many and where is ours).
    const top = ridgeY + 0.7;
    for (const s of [-1, 1]) {
      add('brick', box(s * w * 0.18, (stud + top) / 2, -d * 0.1, 0.55, top - stud, 0.55));
      add('brick', box(s * w * 0.18, top + 0.05, -d * 0.1, 0.67, 0.1, 0.67));
    }
  }
  return parts;
}

/** Distance beyond which a house is drawn without its fine parts is decided by the caller, who knows the map. */
export function houseTriangles(house: CountryHouse, ground: GroundFn, withFineParts: boolean): Map<PaintKey, number[]> {
  const g = groundUnder(house, ground);
  const floor = g.max + FLOOR_ABOVE_GROUND_M;
  const baseDepth = floor - g.min + BASE_BELOW_GROUND_M;
  const at = housePlacement(house);
  const out = new Map<PaintKey, number[]>();
  for (const part of houseParts(house, baseDepth)) {
    if (part.fine && !withFineParts) continue;
    let list = out.get(part.paint);
    if (!list) out.set(part.paint, (list = []));
    for (const p of part.tris) list.push(...toWorld(at, floor, p));
  }
  return out;
}

/** The clusters, in the order of the table. */
export const houseClusters = (): string[] => [...new Set(COUNTRY_HOUSES.map((h) => h.cluster))];
/** Every road a house faces exists. */
export const housesOnKnownRoads = (): boolean => COUNTRY_HOUSES.every((h) => COUNTRY_ROADS.some((r) => r.id === h.road));
