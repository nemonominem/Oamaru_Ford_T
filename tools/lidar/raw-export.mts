import '../../tests/setup-node.mjs';
import {
  TOWN_PLACE, PLAN_STREETS, PLAN_PLOTS, PLAN_MEMORIAL, PLAN_RAILWAY, PLAN_CREEK,
  PLAN_FRONT_HALF, toGame,
} from '../../src/sim/townPlan.ts';
import { TOWN_BUILDINGS } from '../../src/sim/townBuildings.ts';
import { ROAD_RIBBON_SPECS, FOOTPATH_RECTS } from '../../src/sim/terrain.ts';
import { TROOPERS_MEMORIAL, MEMORIAL } from '../../src/sim/troopersMemorial.ts';
import { MAIN_LINE_Z, LEVEL_CROSSING_ROADS } from '../../src/sim/railway.ts';
import { HARBOUR_SEA_ROW, TYNE_EAST_ROW, footprint, storePlace, NORTH_SCALE } from '../../src/sim/harbourStreet.ts';
import { cornersOf } from '../../src/sim/streetFrame.ts';

const world = (part: 'old' | 'thames', p: readonly [number, number]) => {
  const q = toGame(part, p[0], p[1]);
  return [q.x, q.z];
};
const centre = (box: number[][]) => [
  box.reduce((s, p) => s + p[0], 0) / box.length,
  box.reduce((s, p) => s + p[1], 0) / box.length,
];
const corners = (x: number, z: number, w: number, d: number, yaw: number) =>
  [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [
    x + (Math.cos(yaw) * u + Math.sin(yaw) * v) / 2,
    z + (-Math.sin(yaw) * u + Math.cos(yaw) * v) / 2,
  ]);
const withCentre = (box: number[][]) => ({ centre: centre(box), box });

const sourcedStreets = PLAN_STREETS.map((s) => ({
  id: s.id, name: s.name, part: s.part, wide: s.wide, basis: s.basis,
  points: s.line.map((p, i) => ({ point: `p${i}`, plan: [p[0], p[1]], world: world(s.part, p) })),
}));
const sourcedPlots = PLAN_PLOTS.map((p) => {
  const side = p.side === 'west' ? -1 : 1;
  const along = (p.from + p.to) / 2;
  const frontX = side * (PLAN_FRONT_HALF + p.backM);
  const middleX = side * (PLAN_FRONT_HALF + p.backM + p.deepM / 2);
  const backX = side * (PLAN_FRONT_HALF + p.backM + p.deepM);
  const pointRows: Array<readonly [string, number, number]> = [
    ['front', frontX, along], ['middle', middleX, along],
    ['corner-front-from', frontX, p.from], ['corner-front-to', frontX, p.to],
    ['corner-back-from', backX, p.from], ['corner-back-to', backX, p.to],
  ];
  const points = pointRows.map(([point, x, y]) => ({ point, plan: [x, y], world: world('thames', [x, y]) }));
  return { id: p.id, name: p.name, trade: p.trade, side: p.side, from: p.from, to: p.to, deepM: p.deepM, backM: p.backM, sheet: p.sheet, points };
});
const linePoints = (line: readonly (readonly [number, number])[], part: 'old' | 'thames' = 'thames') =>
  line.map((p, i) => ({ point: `p${i}`, plan: [p[0], p[1]], world: world(part, p) }));
const memorialPoints = (id: string, plan: readonly [number, number], basis: string, owner: string) => ({
  id, plan: [plan[0], plan[1]], world: world('thames', plan), basis, owner,
});

// Plan railway crossing with the sourced Thames Street centreline x=0.
let planRailwayThames: { plan: number[]; world: number[]; segment: number } | null = null;
for (let i = 0; i < PLAN_RAILWAY.length - 1; i++) {
  const a = PLAN_RAILWAY[i], b = PLAN_RAILWAY[i + 1];
  if ((a[0] <= 0 && b[0] >= 0) || (a[0] >= 0 && b[0] <= 0)) {
    const t = Math.abs(b[0] - a[0]) < 1e-12 ? 0 : (0 - a[0]) / (b[0] - a[0]);
    const y = a[1] + t * (b[1] - a[1]);
    planRailwayThames = { plan: [0, y], world: world('thames', [0, y]), segment: i };
    break;
  }
}

// Live main line z=MAIN_LINE_Z against the sourced, transformed Thames centreline.
const thamesWorld = PLAN_STREETS.find((s) => s.id === 'thames')!.line.map((p) => world('thames', p));
let liveMainlineSourcedThames: { world: number[]; segment: number } | null = null;
for (let i = 0; i < thamesWorld.length - 1; i++) {
  const a = thamesWorld[i], b = thamesWorld[i + 1];
  if ((a[1] <= MAIN_LINE_Z && b[1] >= MAIN_LINE_Z) || (a[1] >= MAIN_LINE_Z && b[1] <= MAIN_LINE_Z)) {
    const t = Math.abs(b[1] - a[1]) < 1e-12 ? 0 : (MAIN_LINE_Z - a[1]) / (b[1] - a[1]);
    liveMainlineSourcedThames = { world: [a[0] + t * (b[0] - a[0]), MAIN_LINE_Z], segment: i };
    break;
  }
}

const buildings = TOWN_BUILDINGS.map((b, i) => {
  const [w, d] = b.facing === 'east' || b.facing === 'west' ? [b.d, b.w] : [b.w, b.d];
  const yaw = (b as { yaw?: number }).yaw ?? 0;
  const [ox, oz] = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] }[b.facing].map((v) => (v * b.d) / 2);
  const front = [b.x + Math.cos(yaw) * ox + Math.sin(yaw) * oz, b.z - Math.sin(yaw) * ox + Math.cos(yaw) * oz];
  const box = corners(b.x, b.z, w, d, yaw);
  return { id: b.row?.id ?? `building-${i}`, name: b.title, measured: !!b.row, front, middle: [b.x, b.z], box };
});
const roads = ROAD_RIBBON_SPECS.map((r) => ({ id: r.id, ...withCentre(cornersOf(r)) }));
const footpaths = FOOTPATH_RECTS.map((r, index) => ({ index, kerbEdge: r.kerbEdge, ...withCentre(cornersOf(r)) }));
const mh = MEMORIAL.foot.half;
const currentMemorialBox = [
  [TROOPERS_MEMORIAL.x - mh, TROOPERS_MEMORIAL.z - mh],
  [TROOPERS_MEMORIAL.x + mh, TROOPERS_MEMORIAL.z - mh],
  [TROOPERS_MEMORIAL.x + mh, TROOPERS_MEMORIAL.z + mh],
  [TROOPERS_MEMORIAL.x - mh, TROOPERS_MEMORIAL.z + mh],
];
const crossings = LEVEL_CROSSING_ROADS.map((c) => ({
  id: c.id, halfWidth: c.halfWidth,
  points: [
    { point: 'centre', world: [c.x, MAIN_LINE_Z] },
    { point: 'left', world: [c.x - c.halfWidth, MAIN_LINE_Z] },
    { point: 'right', world: [c.x + c.halfWidth, MAIN_LINE_Z] },
  ],
}));
const frontages = [...HARBOUR_SEA_ROW, ...TYNE_EAST_ROW].map((b) => {
  const f = footprint(b);
  const sourceAlongM = b.to - b.from;
  const builtAlongM = f.maxZ - f.minZ;
  return {
    id: b.id, occupant: b.occupant, row: HARBOUR_SEA_ROW.includes(b) ? 'harbour-sea' : 'tyne-east',
    sourceAlongM, builtAlongM, scale: builtAlongM / sourceAlongM,
    footprint: f, store: storePlace(b.id),
  };
});

console.log(JSON.stringify({
  layout: process.env.OAMARU_TOWN ?? 'now', place: TOWN_PLACE, northScale: NORTH_SCALE,
  sourced: {
    streets: sourcedStreets, plots: sourcedPlots,
    memorial: [
      memorialPoints('plan-508', [0, 508], 'PLAN_MEMORIAL until C-270', 'kept for the baseline of 30 Dec 2026'),
      memorialPoints('plan-1914', PLAN_MEMORIAL, 'sourced PLAN_MEMORIAL', 'PLAN_MEMORIAL'),
      memorialPoints('centreline-489.6', [0, 489.6], 'constructed centred comparison; not a sourced position', 'constructed comparison only; not PLAN_MEMORIAL or the REF-094 OSM node'),
      memorialPoints('osm-node-489.6', [3.0, 489.6], 'sourced REF-094 actual modern OSM node', 'REF-094 actual modern OSM node'),
    ],
    railway: linePoints(PLAN_RAILWAY), creekWest: linePoints(PLAN_CREEK.west), creekEast: linePoints(PLAN_CREEK.east),
    planRailwayThames,
  },
  current: {
    buildings, roads, footpaths,
    memorial: { id: TROOPERS_MEMORIAL.id, centre: [TROOPERS_MEMORIAL.x, TROOPERS_MEMORIAL.z], box: currentMemorialBox, half: mh, heightM: TROOPERS_MEMORIAL.heightM },
    crossings, liveMainlineSourcedThames,
  },
  frontages,
}));
