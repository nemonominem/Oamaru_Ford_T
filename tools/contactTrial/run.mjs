/**
 * C-098: run every crash scene on one contact engine and write what happened as JSON.
 *   npx tsx tools/contactTrial/run.mjs builtin out/builtin.json
 *   npx tsx tools/contactTrial/run.mjs rapier  out/rapier.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

const { CASES, LIMITS, drive, wallSweep, tyreProbes, propRest, vehicle } = await import('./scenes.mjs');
const engine = process.argv[2] ?? 'builtin';
const out = process.argv[3] ?? `contact-trial-${engine}.json`;

let makeWorld = () => null;
if (engine === 'rapier') {
  const { loadRapier, createRapierWorld } = await import('../../src/sim/contacts/rapierWorld.ts');
  await loadRapier();
  makeWorld = () => createRapierWorld();
} else if (engine !== 'builtin') throw new Error(`no contact engine '${engine}'`);

const hash = (trace) => createHash('sha256').update(Buffer.from(new Float64Array(trace).buffer)).digest('hex').slice(0, 16);
const result = { engine, limits: LIMITS, cases: [], replay: null, sweep: null, tyres: null };

for (const c of CASES) {
  const world = makeWorld();
  const r = drive(world, c.scene);
  const row = { id: c.id, row: c.row, pass: c.pass(r), ...r };
  if (c.scene.prop && world) row.rest = propRest(world, r.car, c.scene.prop);
  delete row.trace;
  delete row.car;
  delete row.obs;
  if (c.scene.prop) row.prop = propResult(world, c.scene.prop);
  result.cases.push(row);
  world?.dispose();
}

/** Where a struck prop ended: how far its parts went, whether they came to rest, and where they lie. */
function propResult(world, id) {
  if (!world) return { movedM: 0, note: 'fixed post in this engine' };
  const start = world.loosePropStart(id);
  const now = world.loosePropPoses().filter((p) => p.id === id);
  return {
    parts: now.map((p, i) => ({
      movedM: Number(Math.hypot(p.x - start[i].x, p.z - start[i].z).toFixed(2)),
      tippedDeg: Number(((Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (p.qx * p.qx + p.qz * p.qz)))) * 180) / Math.PI).toFixed(0)),
      x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), atRest: world.looseAtRest(id, i),
    })),
  };
}

// The same scene twice, and once more picked up half way from a capture.
const busy = {
  at: { x: -72, z: 2.3, yaw: Math.PI / 2, mph: 25 },
  obstacles: () => [
    vehicle(-62, 1.7, Math.PI / 2, 12, undefined, { actorType: 'car', actorIdx: 0, kind: 'vehicle' }),
    vehicle(-40, 4.2, Math.PI / 2 + 0.3),
    vehicle(-34, -3.5, -Math.PI / 2, 3, { halfWidth: 0.95, front: 3.05, rear: 2.15 }),
  ],
  secs: 8,
};
const runs = [0, 1].map(() => { const w = makeWorld(); const r = drive(w, busy); w?.dispose(); return r; });
result.replay = { first: hash(runs[0].trace), second: hash(runs[1].trace), identical: hash(runs[0].trace) === hash(runs[1].trace), touches: runs[0].touches, tickMs: runs[0].tickMs };

{
  // Saved half way as JSON, picked up in a fresh world: does it end where the unbroken run does?
  const half = busy.secs * 60;
  let saved = '';
  const w1 = makeWorld();
  const whole = drive(w1, { ...busy, each: (car, obs, i, lines) => { if (i === half - 1) saved = JSON.stringify({ car, obs, lines, contacts: w1?.capture() ?? null }); } });
  w1?.dispose();
  const w2 = makeWorld();
  const rest = drive(w2, { ...busy, secs: busy.secs / 2, resume: JSON.parse(saved) });
  w2?.dispose();
  let apart = 0;
  for (let i = 0; i < rest.trace.length; i += 6) apart = Math.max(apart, Math.hypot(rest.trace[i] - whole.trace[half * 6 + i], rest.trace[i + 1] - whole.trace[half * 6 + i + 1]));
  result.replay.resumedIdentical = hash(rest.trace) === hash(whole.trace.slice(half * 6));
  result.replay.resumedApartM = apart;
  result.replay.captureBytes = saved.length;
}
if (engine === 'rapier') {
  const t0 = performance.now();
  const w = makeWorld();
  drive(w, { ...busy, secs: 0.1 });
  result.cost = { buildMs: Number((performance.now() - t0).toFixed(1)), snapshotBytes: w.snapshotBytes() };
  w.dispose();
}
{
  // Tick cost with everything near: the busy scene, timed over the slowest and the middle tick.
  const w = makeWorld();
  const ms = [];
  let last = 0;
  drive(w, { ...busy, each: (car, obs, i) => { const now = performance.now(); if (i > 120) ms.push(now - last); last = performance.now(); } });
  w?.dispose();
  ms.sort((a, b) => a - b);
  result.cost = { ...result.cost, tickMedianMs: ms[ms.length >> 1], tickP99Ms: ms[Math.floor(ms.length * 0.99)] };
}
result.sweep = wallSweep(makeWorld);
result.tyres = tyreProbes(makeWorld);

mkdirSync(dirname(out) || '.', { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 1));
const passed = result.cases.filter((c) => c.pass).length;
console.log(`${engine}: ${passed} of ${result.cases.length} scenes pass; replay identical: ${result.replay.identical}; wall sweep ${result.sweep.over} of ${result.sweep.runs} over ${LIMITS.maxInsideM} m, worst ${result.sweep.worst} m`);
for (const c of result.cases)
  console.log(`${c.pass ? 'ok  ' : 'FAIL'} ${c.id.padEnd(30)} in ${String(c.inside).padEnd(7)} veh ${String(c.insideVehicle).padEnd(7)} touch@${c.speedAtTouchMph} -> ${c.speedAfterMph} mph  yaw ${c.end.yawDeg}  yawRate ${c.maxYawRate}  side ${c.maxSideways} ${c.obstacles.map((o) => `[moved ${o.movedM} m, ${o.turnedDeg} deg]`).join('')}${c.prop?.parts ? ' ' + c.prop.parts.map((p) => `(${p.movedM} m tip ${p.tippedDeg}${p.atRest ? '' : ' MOVING'})`).join('') : ''}${c.rest ? ` rest ${c.rest.atRest} gap ${c.rest.nearestToCarM} aside ${c.rest.asideM} road ${c.rest.partsOnRoad}/${c.rest.parts}` : ''}`);
console.log(JSON.stringify({ sweep: result.sweep, tyres: result.tyres, replay: result.replay, cost: result.cost }));
