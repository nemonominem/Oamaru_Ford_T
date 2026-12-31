import '../../tests/setup-node.mjs';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  getRenderedGroundHeight,
  getTerrainHeightAndSurface,
  gutterDipAt,
  sampleGroundModel,
} from '../../src/sim/terrain.ts';
import { GROUND_MESH, GROUND_MESH_STEP_M } from '../../src/sim/countryside.ts';
import { TOWN_PLACE } from '../../src/sim/townPlan.ts';
import { evidenceFields } from './evidence.mjs';
import { OUT_ROOT, fromRepo } from './paths.mts';

type Layout = '1911' | 'now';
type Point = [number, number];
type Target = {
  key: string;
  kind: string;
  id: string;
  point: string;
  focus: string[];
  owner: string;
  planByLayout: Record<Layout, Point | null>;
  worldByLayout: Record<Layout, Point | null>;
};
type EvidenceRow = {
  layout: Layout;
  key: string;
  demHeight: number | null;
  demRelativeToCorner: number | null;
  margin: number | null;
  withinMargin: boolean | null;
  classification: string;
  flags: string[];
};
type RowType = 'target' | 'grid';

const layout: Layout = process.env.OAMARU_TOWN === '1911' ? '1911' : 'now';
const inputRoot = fromRepo(process.env.OAMARU_LIDAR_INPUT ?? 'sheets/lidar-elevation-baseline');
const outputRoot = OUT_ROOT;
mkdirSync(outputRoot, { recursive: true });
const options = { meshReachM: GROUND_MESH_STEP_M, groundMesh: GROUND_MESH };
const targets = (JSON.parse(readFileSync(join(inputRoot, 'targets.json'), 'utf8')) as { targets: Target[] }).targets;
const evidence = (JSON.parse(readFileSync(join(inputRoot, 'elevation-join.json'), 'utf8')) as { rows: EvidenceRow[] }).rows
  .filter((row) => row.layout === layout);

function assertSameKeys(expected: Iterable<string>, actual: Iterable<string>, label: string): void {
  const expectedRows = [...expected];
  const actualRows = [...actual];
  const expectedSet = new Set(expectedRows);
  const actualSet = new Set(actualRows);
  const missing = [...expectedSet].filter((key) => !actualSet.has(key));
  const extra = [...actualSet].filter((key) => !expectedSet.has(key));
  if (expectedRows.length !== expectedSet.size || actualRows.length !== actualSet.size || missing.length || extra.length) {
    throw new Error(`${label}: expected ${expectedRows.length}/${expectedSet.size}, actual ${actualRows.length}/${actualSet.size}; missing ${missing.slice(0, 5)}; extra ${extra.slice(0, 5)}`);
  }
}

const expectedTargets = targets.filter((target) => target.worldByLayout[layout] !== null);
assertSameKeys(expectedTargets.map((target) => target.key), expectedTargets.map((target) => target.key), `${layout} target keys`);
assertSameKeys(expectedTargets.map((target) => target.key), evidence.map((row) => row.key), `${layout} target/DEM evidence keys`);
const evidenceByKey = new Map(evidence.map((row) => [row.key, row]));

const requiredSampleFields = [
  'baseHeight', 'baseSampleHeight', 'renderedHeight', 'meshHeight', 'surface',
  'roadLift', 'roadId', 'gutterDip', 'gutterSide', 'gutterSpanIndex', 'gutterRuleId',
  'gutterTableOwnerId', 'meshGutterRuleId', 'meshGutterTableOwnerId', 'footpathLift', 'footpathId',
  'potholeDip', 'potholeId', 'railBump', 'railRuleIds', 'bumpAmplitude', 'rutPull',
  'drivable', 'detailed', 'farGround', 'coverage', 'rule', 'ruleId',
] as const;

function legacyMismatchFields(x: number, z: number, sample: ReturnType<typeof sampleGroundModel>): string[] {
  const full = getTerrainHeightAndSurface(x, z);
  const base = getTerrainHeightAndSurface(x, z, true, true);
  const rendered = getRenderedGroundHeight(x, z);
  const dip = gutterDipAt(x, z, GROUND_MESH_STEP_M);
  const mesh = x > 107 ? -1.8 : dip > 0 ? base.height - dip - 0.1 : base.height;
  const pairs: Array<readonly [string, unknown, unknown]> = [
    ['fullHeight', sample.fullHeight, full.height],
    ['baseSampleHeight', sample.baseSampleHeight, base.height],
    ['renderedHeight', sample.renderedHeight, rendered],
    ['meshHeight', sample.meshHeight, mesh],
    ['surface', sample.surface, full.surface],
    ['baseSampleSurface', sample.baseSampleSurface, base.surface],
    ['baseSampleBumpAmplitude', sample.baseSampleBumpAmplitude, base.bumpAmplitude],
    ['baseSampleRutPull', sample.baseSampleRutPull, base.rutPull],
    ['bumpAmplitude', sample.bumpAmplitude, full.bumpAmplitude],
    ['rutPull', sample.rutPull, full.rutPull],
  ];
  return pairs.filter(([, actual, expected]) => actual !== expected).map(([field]) => field);
}

function nonFinitePaths(value: unknown, path = '', output: string[] = []): string[] {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) output.push(path);
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => nonFinitePaths(item, `${path}[${index}]`, output));
    return output;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) nonFinitePaths(item, path ? `${path}.${key}` : key, output);
  }
  return output;
}

function increment(record: Record<string, number>, key: string): void {
  record[key] = (record[key] ?? 0) + 1;
}

function sorted(record: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

async function main(): Promise<void> {
  const counts = {
    target: { rows: 0, coverage: {} as Record<string, number>, surface: {} as Record<string, number>, rule: {} as Record<string, number> },
    grid: { rows: 0, coverage: {} as Record<string, number>, surface: {} as Record<string, number>, rule: {} as Record<string, number> },
  };
  const examples: string[] = [];
  let nonFiniteCount = 0;
  let nonFiniteRows = 0;
  let missingFieldCount = 0;
  let legacyMismatchFieldCount = 0;
  let legacyMismatchRowCount = 0;
  let accepted1914NullRows = 0;
  let nullMarginRows = 0;
  let corner: { sample: ReturnType<typeof sampleGroundModel>; evidence: EvidenceRow } | null = null;

  async function emit(stream: ReturnType<typeof createWriteStream>, hash: ReturnType<typeof createHash>, rowType: RowType, row: Record<string, unknown>): Promise<void> {
    const sample = row as unknown as ReturnType<typeof sampleGroundModel>;
    for (const field of requiredSampleFields) {
      if (!(field in sample)) {
        missingFieldCount += 1;
        if (examples.length < 20) examples.push(`${rowType} ${String(row.key)} missing ${field}`);
      }
    }
    const mismatches = legacyMismatchFields(sample.x, sample.z, sample);
    if (mismatches.length) {
      row.legacyMismatchFields = mismatches;
      legacyMismatchRowCount += 1;
      legacyMismatchFieldCount += mismatches.length;
      if (examples.length < 20) examples.push(`${rowType} ${String(row.key)} legacy ${mismatches.join(',')}`);
    }
    const nonFinite = nonFinitePaths(row);
    if (nonFinite.length) {
      nonFiniteRows += 1;
      nonFiniteCount += nonFinite.length;
      if (examples.length < 20) examples.push(`${rowType} ${String(row.key)} non-finite ${nonFinite.slice(0, 5).join(',')}`);
    }
    if (row.accepted1914RelativeToCorner === null) accepted1914NullRows += 1;
    if (rowType === 'target' && row.margin === null) nullMarginRows += 1;
    counts[rowType].rows += 1;
    increment(counts[rowType].coverage, sample.coverage);
    increment(counts[rowType].surface, sample.surface);
    increment(counts[rowType].rule, sample.rule);
    const line = `${JSON.stringify(row)}\n`;
    hash.update(line);
    if (!stream.write(line)) await once(stream, 'drain');
  }

  async function close(stream: ReturnType<typeof createWriteStream>, hash: ReturnType<typeof createHash>): Promise<string> {
    stream.end();
    await once(stream, 'finish');
    return hash.digest('hex');
  }

  const targetPath = join(outputRoot, `ground-targets-${layout}.jsonl`);
  const targetStream = createWriteStream(targetPath);
  const targetHash = createHash('sha256');
  for (const target of expectedTargets) {
    const world = target.worldByLayout[layout]!;
    const sample = sampleGroundModel(world[0], world[1], options);
    const joined = evidenceByKey.get(target.key);
    if (!joined) throw new Error(`${layout} ${target.key}: missing read-only DEM evidence`);
    if (target.key === 'datum-corner') corner = { sample, evidence: joined };
    const row: Record<string, unknown> = {
      rowType: 'target',
      layout,
      key: target.key,
      kind: target.kind,
      id: target.id,
      point: target.point,
      focus: target.focus,
      owner: target.owner,
      plan: target.planByLayout[layout],
      world,
      ...sample,
      ...evidenceFields(joined.demHeight),
      demEvidenceStatus: 'existing-target-row-join',
      demRelativeToCorner: joined.demRelativeToCorner,
      margin: joined.margin,
      withinMargin: joined.withinMargin,
      baselineClassification: joined.classification,
      baselineFlags: joined.flags,
    };
    await emit(targetStream, targetHash, 'target', row);
  }
  const targetSha256 = await close(targetStream, targetHash);

  const width = (GROUND_MESH.maxX - GROUND_MESH.minX) / GROUND_MESH_STEP_M + 1;
  const height = (GROUND_MESH.maxZ - GROUND_MESH.minZ) / GROUND_MESH_STEP_M + 1;
  if (!Number.isInteger(width) || !Number.isInteger(height)) throw new Error('GROUND_MESH step does not land on its bounds');
  const expectedGridRows = width * height;
  const gridKeys = new Set<string>();
  const gridPath = join(outputRoot, `ground-grid-${layout}.jsonl`);
  const gridStream = createWriteStream(gridPath);
  const gridHash = createHash('sha256');
  for (let iz = 0; iz < height; iz += 1) {
    for (let ix = 0; ix < width; ix += 1) {
      const x = GROUND_MESH.minX + ix * GROUND_MESH_STEP_M;
      const z = GROUND_MESH.minZ + iz * GROUND_MESH_STEP_M;
      const key = `grid:${ix}:${iz}`;
      gridKeys.add(key);
      const sample = sampleGroundModel(x, z, options);
      const row: Record<string, unknown> = {
        rowType: 'grid',
        layout,
        key,
        kind: 'grid',
        id: `${ix},${iz}`,
        point: 'vertex',
        focus: [],
        owner: 'GROUND_MESH',
        plan: null,
        world: [x, z],
        gridIndex: { ix, iz },
        ...sample,
        ...evidenceFields(null),
        demEvidenceStatus: 'not-sampled-grid',
      };
      await emit(gridStream, gridHash, 'grid', row);
    }
  }
  const gridSha256 = await close(gridStream, gridHash);
  assertSameKeys(Array.from({ length: expectedGridRows }, (_, index) => `grid:${index % width}:${Math.floor(index / width)}`), gridKeys, `${layout} grid keys`);

  if (!corner) throw new Error(`${layout}: datum-corner target missing`);
  const totalRows = counts.target.rows + counts.grid.rows;
  const summary = {
    status: 'PASS',
    layout,
    inputRoot,
    outputRoot,
    targets: {
      rows: counts.target.rows,
      expectedRows: expectedTargets.length,
      coverage: sorted(counts.target.coverage),
      surface: sorted(counts.target.surface),
      rule: sorted(counts.target.rule),
      nullMarginRows,
      output: targetPath,
      sha256: targetSha256,
    },
    grid: {
      rows: counts.grid.rows,
      expectedRows: expectedGridRows,
      width,
      height,
      stepM: GROUND_MESH_STEP_M,
      coverage: sorted(counts.grid.coverage),
      surface: sorted(counts.grid.surface),
      rule: sorted(counts.grid.rule),
      output: gridPath,
      sha256: gridSha256,
    },
    corner: {
      world: [TOWN_PLACE.corner.x, TOWN_PLACE.corner.z],
      baseHeight: corner.sample.baseHeight,
      baseSampleHeight: corner.sample.baseSampleHeight,
      renderedHeight: corner.sample.renderedHeight,
      meshHeight: corner.sample.meshHeight,
      dem2021Nzvd2016: corner.evidence.demHeight,
      margin: corner.evidence.margin,
    },
    nonFiniteCount,
    nonFiniteRows,
    missingFieldCount,
    legacyMismatchFieldCount,
    legacyMismatchRowCount,
    accepted1914NullRows,
    totalRows,
    examples,
  };
  if (counts.target.rows !== expectedTargets.length) summary.status = 'FAIL';
  if (counts.grid.rows !== expectedGridRows) summary.status = 'FAIL';
  if (nonFiniteCount || missingFieldCount || legacyMismatchFieldCount) summary.status = 'FAIL';
  if (accepted1914NullRows !== totalRows) summary.status = 'FAIL';
  const summaryPath = join(outputRoot, `ground-export-${layout}-summary.json`);
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify({ ...summary, summaryPath }, null, 2));
  console.log(`GROUND EXPORT ${summary.status} — layout ${layout}; targets ${counts.target.rows}; grid ${counts.grid.rows}; non-finite ${nonFiniteCount}; legacy mismatches ${legacyMismatchFieldCount}; null margins ${nullMarginRows}`);
  if (summary.status !== 'PASS') process.exitCode = 1;
}

await main();
