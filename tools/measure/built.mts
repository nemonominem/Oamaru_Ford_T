// What the game builds, as numbers for the check sheet (check_sheet.py, handover/mistral-new-town/SHEETS.md).
//
//   npx tsx tools/measure/built.mts front <id>   the parts of a measured front beside its record, in shares of the main width
//   npx tsx tools/measure/built.mts plan         streets and buildings of the plan of 1911 beside the ones the game has now, world metres
import '../../tests/setup-node.mjs';
import { existsSync, readFileSync } from 'node:fs';

const [what, id] = process.argv.slice(2);
const print = (o: unknown) => console.log(JSON.stringify(o));

if (what === 'front') {
  const { TOWN_BUILDINGS } = await import('../../src/sim/townBuildings.ts');
  const { frontLayout } = await import('../../src/sim/frontLayout.ts');
  const { MEASURED } = await import('../../src/sim/frontMeasures.ts');
  const b = TOWN_BUILDINGS.find((q) => q.row?.id === id);
  if (!b || !MEASURED[id]) throw new Error(`${id}: no measured front in the game`);
  const file = new URL(`./${MEASURED[id].record}.json`, import.meta.url);
  if (!existsSync(file)) throw new Error(`no record ${file.pathname}`);
  const { marks } = JSON.parse(readFileSync(file, 'utf8'));
  const { parts, unit, zero, fore } = frontLayout(b);
  const rows = Object.entries(marks as Record<string, number[]>).map(([name, measured]) => {
    const p = parts.find((q) => q.name === name && q.bay === 0);
    return { name, measured, built: p ? p.box.map((v, k) => (k % 2 ? v : v - zero) / unit) : null, behind: p ? Math.max(0, fore - p.fore) / unit : 0 };
  });
  print({ kind: 'front', id, title: b.title, unitM: unit, rows });
} else if (what === 'plan') {
  const { TOWN_BUILDINGS } = await import('../../src/sim/townBuildings.ts');
  const { ROAD_RIBBON_SPECS } = await import('../../src/sim/terrain.ts');
  const { MEASURED } = await import('../../src/sim/frontMeasures.ts');
  const { cornersOf } = await import('../../src/sim/streetFrame.ts');
  const P = await import('../../src/sim/townPlan.ts');
  /** The corners of a building w wide and d deep, turned by yaw. */
  const corners = (x: number, z: number, w: number, d: number, yaw: number) =>
    [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [x + (Math.cos(yaw) * u + Math.sin(yaw) * v) / 2, z + (-Math.sin(yaw) * u + Math.cos(yaw) * v) / 2]);
  print({
    kind: 'plan',
    streets: P.PLAN_STREETS.map((s) => ({ id: s.id, name: s.name, wide: s.wide, allowedM: P.TOWN_DEPARTURES.find((d) => d.street === s.id)?.metres ?? 1, line: s.line.map(([x, y]) => { const q = P.toGame(s.part, x, y); return [q.x, q.z]; }) })),
    creek: [P.PLAN_CREEK.west, P.PLAN_CREEK.east].map((l) => l.map(([x, y]) => { const q = P.toGame('thames', x, y); return [q.x, q.z]; })),
    railway: P.PLAN_RAILWAY.map(([x, y]) => { const q = P.toGame('thames', x, y); return [q.x, q.z]; }),
    plots: P.PLAN_PLOTS.map((p) => { const q = P.plotPlace(p); return { id: p.id, name: p.name || p.trade, at: [q.front.x, q.front.z], widthM: q.widthM, deepM: q.deepM, box: corners(q.middle.x, q.middle.z, q.deepM, q.widthM, q.yaw) }; }),
    built: TOWN_BUILDINGS.map((b, i) => {
      const [w, d] = b.facing === 'east' || b.facing === 'west' ? [b.d, b.w] : [b.w, b.d];
      const yaw = (b as { yaw?: number }).yaw ?? 0;
      const [ox, oz] = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] }[b.facing].map((v) => (v * b.d) / 2);
      // The middle of the front; a front measured on photographs keeps its size, only its place is held to the plan.
      const at = [b.x + Math.cos(yaw) * ox + Math.sin(yaw) * oz, b.z - Math.sin(yaw) * ox + Math.cos(yaw) * oz];
      return { id: b.row?.id ?? `building-${i}`, name: b.title, measured: !!b.row && !!MEASURED[b.row.id], at, widthM: b.w, deepM: b.d, box: corners(b.x, b.z, w, d, yaw) };
    }),
    roads: ROAD_RIBBON_SPECS.map((r) => ({ id: r.id, box: cornersOf(r) })),
  });
} else throw new Error('front <id> or plan');
