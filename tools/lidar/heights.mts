import '../../tests/setup-node.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getRenderedGroundHeight, getTerrainHeightAndSurface, WORLD_EDGE } from '../../src/sim/terrain.ts';
import { OUT_ROOT, outputPath } from './paths.mts';

type Layout = '1911' | 'now';
type Target = {
  key: string;
  kind: string;
  id: string;
  point: string;
  focus: string[];
  worldByLayout: Record<Layout, [number, number] | null>;
};
type HeightRow = {
  key: string;
  kind: string;
  id: string;
  point: string;
  focus: string[];
  world: [number, number];
  height: number;
  baseHeight: number;
  outsideWorldEdge: boolean;
  gameSlopeX: number;
  gameSlopeZ: number;
  gameGradient: number;
  surface: string;
  onWater: boolean;
  gameRelativeToCorner: number;
  baseRelativeToCorner: number;
  renderedMinusBase: number;
};

const root = OUT_ROOT;
const layout: Layout = process.env.OAMARU_TOWN === '1911' ? '1911' : 'now';
const out = outputPath(`heights-${layout}.json`);
const data = JSON.parse(readFileSync(join(root, 'targets.json'), 'utf8')) as { targets: Target[] };
const h = (x: number, z: number) => getRenderedGroundHeight(x, z);
const base = (x: number, z: number) => getTerrainHeightAndSurface(x, z, true, true).height;
const rows: HeightRow[] = [];
for (const t of data.targets) {
  const w = t.worldByLayout[layout];
  if (!w) continue;
  const [x, z] = w;
  const height = h(x, z);
  const baseHeight = base(x, z);
  const d = 0.5;
  const dx = (h(x + d, z) - h(x - d, z)) / (2 * d);
  const dz = (h(x, z + d) - h(x, z - d)) / (2 * d);
  const sample = getTerrainHeightAndSurface(x, z);
  const outsideWorldEdge = x < WORLD_EDGE.minX || x > WORLD_EDGE.maxX || z < WORLD_EDGE.minZ || z > WORLD_EDGE.maxZ;
  rows.push({
    key: t.key, kind: t.kind, id: t.id, point: t.point, focus: t.focus,
    world: w, height, baseHeight, outsideWorldEdge,
    gameSlopeX: dx, gameSlopeZ: dz, gameGradient: Math.hypot(dx, dz),
    surface: sample.surface, onWater: sample.surface === 'water',
    gameRelativeToCorner: 0, baseRelativeToCorner: 0, renderedMinusBase: 0,
  });
}
const corner = rows.find((r) => r.key === 'datum-corner');
if (!corner) throw new Error('datum-corner missing');
const cornerBase = base(corner.world[0], corner.world[1]);
for (const r of rows) {
  r.gameRelativeToCorner = r.height - corner.height;
  r.baseRelativeToCorner = r.baseHeight - cornerBase;
  r.renderedMinusBase = r.height - r.baseHeight;
}
const bad = rows.filter((r) => ![r.height, r.baseHeight, r.gameRelativeToCorner, r.baseRelativeToCorner].every(Number.isFinite));
if (bad.length) throw new Error(`non-finite heights: ${bad.map((r) => r.key).join(',')}`);
const result = {
  layout,
  datum: 'game-relative; each row minus getRenderedGroundHeight() at datum-corner in this same layout',
  baseDatum: 'baseRelativeToCorner uses getTerrainHeightAndSurface(x,z,true,true) at the same corner; it still includes water/shore rules and is not pure landform everywhere',
  cornerWorld: corner.world,
  cornerHeight: corner.height,
  cornerBase,
  worldEdge: WORLD_EDGE,
  caveats: [
    'outsideWorldEdge rows are extrapolated by the current total height function, not built ground',
    layout === '1911' ? '1911 is hybrid: ribbons/walks switch, but hardcoded now-layout street-classification rectangles and gutter spans still affect base heights' : 'now layout uses its own typed street-classification rectangles',
    'renderedMinusBase separates surface/lift effects from the base sample; it is not a 1914 correction',
  ],
  rows,
};
writeFileSync(out, JSON.stringify(result, null, 1));
const missingEither = data.targets.filter((t) => !t.worldByLayout['1911'] && !t.worldByLayout.now).map((t) => t.key);
const outside = rows.filter((r) => r.outsideWorldEdge);
console.log(`layout ${layout}: ${rows.length} current-height rows; corner world ${corner.world}; corner height ${corner.height} m game datum; corner base ${cornerBase}`);
console.log(`height range ${Math.min(...rows.map((r) => r.height))}..${Math.max(...rows.map((r) => r.height))} m; relative range ${Math.min(...rows.map((r) => r.gameRelativeToCorner))}..${Math.max(...rows.map((r) => r.gameRelativeToCorner))} m`);
console.log(`non-finite ${bad.length}; targets with no world in either layout ${missingEither.length}; outside WORLD_EDGE ${outside.length}; water ${rows.filter((r) => r.onWater).length}`);
console.log(`outside keys ${outside.map((r) => r.key).join(',')}`);
console.log(`surfaces ${JSON.stringify(rows.reduce((a: Record<string, number>, r) => ((a[r.surface] = (a[r.surface] ?? 0) + 1), a), {}))}`);
console.log(`caveats ${JSON.stringify(result.caveats)}`);
console.log(`output ${out}`);
