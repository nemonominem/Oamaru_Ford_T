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
// Sources for the forms (HISTORY.md H-084):
//   [A] Heritage New Zealand List 9701, Dalgety, Rattray and Company Manager's Cottage (Former), 44 Tyne Street,
//       about 1861: "single storey colonial cottage of a form typical of the 1860s", main gable with a cat-slide
//       at the rear, a veranda across the front, "a central front door flanked by multi-pane double hung sash
//       windows", an external brick chimney on a gable end; timber and iron.
//   [B] Heritage New Zealand List 4888, Cumbria (Fortification Farm, Alma, 10 km from Oamaru): 1860s timber
//       cottage, "single-gabled with a cat slide roof", "central door and flanking multi-pane windows".
//   [C] BRANZ Renovate, villa building form: hip roof at 30 to 45 degrees in corrugated iron; central door on the
//       street front; veranda across the front, its roof set below the eaves and generally curved, butting into
//       the bay; a single bay facing the street with a gable over it; stud 3 to 3.6 m; double-hung sashes;
//       a lean-to with a skillion roof at the rear.
//   [D] Te Ara, Housing (B. Schrader): cottages rectangular with a gabled or hipped roof; corrugated iron from
//       the 1850s; verandahs from the 1860s; bay windows from the 1870s; painted in stone-like hues, creams,
//       fawns and greys, with red-oxide roofs; lean-to additions.
//   H-031 for the colours of walls, doors, sashes, frames and roofs.
// Assumed (ours): every size not given above, the cottage's and shed's proportions, the colour of verandah
// timber, how many windows a side wall has, and where each house stands. No stone houses here: [A] to [D] put
// timber cottages and villas at a town's edge; the stone houses of Oamaru belong to the centre and the hill.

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
  base: 0x574f47, // base boards between the floor and the ground
  deck: 0x77684f, // verandah floor, shed doors
  shedWall: 0x857862, // unpainted boards
} as const;
export type PaintKey = keyof typeof PAINT;
export type WallPaint = 'cream' | 'darkCream' | 'fawn' | 'paleGreen' | 'shedWall';
export type RoofPaint = 'redOxide' | 'iron';

export type HouseKindId = 'cottage' | 'squareVilla' | 'bayVilla' | 'shed';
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
  windows: boolean;
}

export const HOUSE_KINDS: Record<HouseKindId, HouseKind> = {
  // [A], [B]: gabled timber cottage, verandah across the front, cat-slide lean-to behind, chimney on a gable end.
  cottage: { w: 8.4, d: 4.6, stud: 2.6, roof: 'gable', pitchDeg: 40, eave: 0.3, verandah: 1.5, leanTo: 2.4, leanToWidth: 1, bayW: 0, bayOut: 0, chimneys: 'gableEnd', windows: true },
  // [C]: villa with no bay: hip roof, verandah across the whole front, lean-to behind.
  squareVilla: { w: 9.6, d: 8, stud: 3.2, roof: 'hip', pitchDeg: 35, eave: 0.4, verandah: 1.8, leanTo: 2.6, leanToWidth: 0.7, bayW: 0, bayOut: 0, chimneys: 'inside', windows: true },
  // [C]: single-bay villa: the bay faces the street under its own gable and the verandah butts into it.
  bayVilla: { w: 10.4, d: 8.4, stud: 3.3, roof: 'hip', pitchDeg: 35, eave: 0.4, verandah: 1.8, leanTo: 2.6, leanToWidth: 0.7, bayW: 3.8, bayOut: 1.5, chimneys: 'inside', windows: true },
  // A farm shed: boards and iron, doors in the front gable.
  shed: { w: 5, d: 8, stud: 2.6, roof: 'gable', pitchDeg: 30, eave: 0.2, verandah: 0, leanTo: 0, leanToWidth: 0, bayW: 0, bayOut: 0, chimneys: 'none', windows: false },
};

/** Pitch of a lean-to's and a cat-slide's roof, degrees, and height of the floor above the highest ground. */
const LEAN_TO_PITCH_DEG = 20;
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
export const COUNTRY_HOUSES: readonly CountryHouse[] = [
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
  const side = k.chimneys === 'gableEnd' ? 0.9 : 0;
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
  /** True: too small to see from further than FINE_DETAIL_DISTANCE_M, and left out there. */
  fine: boolean;
}
/** Glazing bars and fretwork are 4 to 6 cm wide: under a pixel past 45 m (the far-actor line of DRAW_RULES). */
export const FINE_DETAIL_DISTANCE_M = 45;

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

/** A roof sheet 7 cm thick between two points of an outline, pushed along an axis: it has an underside. */
function sheet(a: [number, number], b: [number, number], axis: 'x' | 'z', from: number, to: number, thick = 0.07): P3[] {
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
  const m = house.mirror ? -1 : 1;
  const front = d / 2;
  const back = -d / 2;
  const leanW = w * k.leanToWidth;
  const leanBackH = stud - k.leanTo * leanTan;

  // Base boards under everything with a floor, then the walls.
  const floorBack = back - k.leanTo;
  add('base', box(0, -baseDepth / 2, (front + back) / 2, w - 0.08, baseDepth, d - 0.08));
  if (k.leanTo > 0) add('base', box(0, -baseDepth / 2, (back + floorBack) / 2, leanW - 0.08, baseDepth, k.leanTo));
  add(house.wall, box(0, stud / 2, 0, w, stud, d));

  // A window or door on a wall: `out` is how far its face stands proud of the wall.
  type Face = 'front' | 'left' | 'right';
  const onWall = (face: Face, u: number, y: number, su: number, sy: number, out: number, thick: number, frontZ = front): P3[] =>
    face === 'front'
      ? box(u, y, frontZ + out - thick / 2, su, sy, thick)
      : box((face === 'right' ? 1 : -1) * (w / 2 + out - thick / 2), y, u, thick, sy, su);
  // [A], [C], [D]: a double-hung sash, two panes over two. H-031: frame brown, sashes dark red.
  const sashWindow = (face: Face, u: number, frontZ = front) => {
    const ww = 0.95;
    const wh = stud > 3 ? 1.75 : 1.4;
    const y = (stud > 3 ? 0.85 : 0.8) + wh / 2;
    add('frame', onWall(face, u, y, ww + 0.18, wh + 0.18, 0.05, 0.05, frontZ));
    add('glass', onWall(face, u, y, ww, wh, 0.07, 0.04, frontZ));
    add('sash', onWall(face, u, y, ww, 0.06, 0.09, 0.03, frontZ), true);
    add('sash', onWall(face, u, y, 0.045, wh, 0.09, 0.03, frontZ), true);
    // H-031: frames and sills dark green or brown.
    add('frame', onWall(face, u, y - wh / 2 - 0.12, ww + 0.26, 0.06, 0.12, 0.12, frontZ), true);
  };

  // The roof.
  const bayX = m * (w / 2 - k.bayW / 2);
  let ridgeY = stud;
  if (k.roof === 'gable') {
    // The ridge runs along the longer side: across the front for a cottage [A], front to back for the shed.
    const alongFront = w >= d;
    const half = (alongFront ? d : w) / 2;
    const run = (alongFront ? w : d) / 2;
    const axis = alongFront ? 'x' : 'z';
    const rise = half * tan;
    ridgeY = stud + rise;
    const eaveY = stud - k.eave * tan;
    // The gable ends are wall, not roof.
    add(house.wall, extrude([[-half, stud], [half, stud], [0, ridgeY]], axis, -run, run));
    add(house.roof, sheet([0, ridgeY + 0.07], [half + k.eave, eaveY + 0.07], axis, -run - 0.25, run + 0.25));
    if (alongFront && k.leanTo > 0) {
      // [A], [B]: the cat-slide. The rear slope carries on over the lean-to at a lower pitch.
      add(house.roof, sheet([0, ridgeY + 0.07], [-half, stud + 0.07], axis, -run - 0.25, run + 0.25));
      add(house.roof, sheet([-half, stud + 0.07], [floorBack - k.eave, leanBackH - k.eave * leanTan + 0.07], axis, -run - 0.25, run + 0.25));
    } else {
      add(house.roof, sheet([0, ridgeY + 0.07], [-half - k.eave, eaveY + 0.07], axis, -run - 0.25, run + 0.25));
    }
  } else {
    // [C]: a hip roof over the main body, with boxed eaves at the top of the wall.
    const rw = w + 2 * k.eave;
    const rd = d + 2 * k.eave;
    ridgeY = stud + hipRise(rw, rd, k.pitchDeg);
    add(house.roof, hipRoof(stud, rw, rd, k.pitchDeg));
  }

  // The rear lean-to: walls up to its skillion roof [C].
  if (k.leanTo > 0) {
    add(house.wall, extrude([[back, 0], [back, stud], [floorBack, leanBackH], [floorBack, 0]], 'x', -leanW / 2, leanW / 2));
    if (k.roof === 'hip') {
      add(house.roof, sheet([back, stud + 0.07], [floorBack - 0.25, leanBackH - 0.25 * leanTan + 0.07], 'x', -leanW / 2 - 0.2, leanW / 2 + 0.2));
    }
  }

  // [C]: the bay faces the street under its own gable, which comes out of the main roof.
  let verandahFrom = -w / 2;
  let verandahTo = w / 2;
  if (k.bayW > 0) {
    const bayFront = front + k.bayOut;
    const bayRise = (k.bayW / 2) * Math.tan((40 * Math.PI) / 180);
    const eaveY = stud - k.eave * Math.tan((40 * Math.PI) / 180);
    add(house.wall, box(bayX, stud / 2, front + k.bayOut / 2, k.bayW, stud, k.bayOut));
    add(house.wall, extrude([[bayX - k.bayW / 2, stud], [bayX + k.bayW / 2, stud], [bayX, stud + bayRise]], 'z', 0, bayFront));
    for (const s of [-1, 1]) {
      const eaveX = bayX + s * (k.bayW / 2 + k.eave);
      add(house.roof, sheet([bayX, stud + bayRise + 0.07], [eaveX, eaveY + 0.07], 'z', 0, bayFront + 0.3));
      // Bargeboards on the gable and a finial at its top.
      add('trim', sheet([bayX, stud + bayRise + 0.05], [eaveX, eaveY + 0.05], 'z', bayFront + 0.3, bayFront + 0.35, 0.2), true);
    }
    add('trim', box(bayX, stud + bayRise + 0.4, bayFront + 0.32, 0.07, 0.8, 0.07), true);
    if (k.windows) {
      sashWindow('front', bayX - 0.75, bayFront);
      sashWindow('front', bayX + 0.75, bayFront);
    }
    if (m > 0) verandahTo = bayX - k.bayW / 2;
    else verandahFrom = bayX + k.bayW / 2;
  }

  // [A], [C], [D]: the verandah across the front. Its roof starts below the eaves and curves down at the edge.
  if (k.verandah > 0) {
    const v = k.verandah;
    const vw = verandahTo - verandahFrom;
    const vx = (verandahFrom + verandahTo) / 2;
    const y0 = stud - 0.3;
    const drop = 0.32;
    const postTop = y0 - drop - 0.05;
    add('deck', box(vx, -0.06, front + v / 2, vw, 0.12, v));
    add('base', box(vx, -0.12 - (baseDepth - 0.12) / 2, front + v / 2, vw - 0.2, baseDepth - 0.12, v - 0.2));
    const mid = front + v * 0.6;
    const edge = front + v + 0.15;
    add(house.roof, sheet([front, y0], [mid, y0 - drop * 0.3], 'x', verandahFrom - (k.bayW > 0 && m < 0 ? 0 : 0.15), verandahTo + (k.bayW > 0 && m > 0 ? 0 : 0.15), 0.05));
    add(house.roof, sheet([mid, y0 - drop * 0.3], [edge, y0 - drop], 'x', verandahFrom - (k.bayW > 0 && m < 0 ? 0 : 0.15), verandahTo + (k.bayW > 0 && m > 0 ? 0 : 0.15), 0.05));
    const posts = Math.max(2, Math.round(vw / 2.4) + 1);
    for (let i = 0; i < posts; i++) {
      const px = verandahFrom + 0.1 + ((vw - 0.2) * i) / (posts - 1);
      add('trim', box(px, postTop / 2, front + v - 0.08, 0.1, postTop, 0.1));
    }
    // The fretwork frieze between the posts, as one pale band.
    add('trim', box(vx, postTop - 0.11, front + v - 0.08, vw - 0.2, 0.2, 0.04), true);
  }

  // The front door in the middle of the street front [A], [C], with a light over it on a villa.
  if (k.windows) {
    add('frame', onWall('front', 0, 1.06, 1.1, 2.12, 0.04, 0.04));
    add('door', onWall('front', 0, 1.0, 0.9, 2.0, 0.07, 0.05));
    if (stud > 3) add('glass', onWall('front', 0, 2.36, 0.9, 0.42, 0.06, 0.04), true);
    // One window each side of the door; a bay takes the place of the one on its side.
    for (const s of [-1, 1]) if (!(k.bayW > 0 && s === m)) sashWindow('front', s * w * 0.27);
    // Side walls: one window on a cottage's free end, two on a villa's side.
    const sideAt = k.roof === 'hip' ? [-d * 0.22, d * 0.22] : [0];
    for (const face of ['left', 'right'] as const) {
      if (k.chimneys === 'gableEnd' && (face === 'right') === (m > 0)) continue;
      for (const u of sideAt) sashWindow(face, u);
    }
  } else {
    // The shed: a pair of doors in the front gable.
    add('deck', onWall('front', 0, 1.15, 2.6, 2.3, 0.04, 0.05));
  }

  // Chimneys.
  if (k.chimneys === 'gableEnd') {
    // [A]: an external brick chimney on a gable end, rising past the ridge.
    const top = ridgeY + 0.9;
    add('brick', box(m * (w / 2 + 0.3), (top - baseDepth) / 2, 0, 0.6, top + baseDepth, 1.1));
    add('brick', box(m * (w / 2 + 0.3), top + 0.05, 0, 0.72, 0.1, 1.22), true);
  } else if (k.chimneys === 'inside') {
    const top = ridgeY + 0.7;
    for (const s of [-1, 1]) {
      add('brick', box(s * w * 0.18, (stud + top) / 2, -d * 0.1, 0.55, top - stud, 0.55));
      add('brick', box(s * w * 0.18, top + 0.05, -d * 0.1, 0.67, 0.1, 0.67), true);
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
