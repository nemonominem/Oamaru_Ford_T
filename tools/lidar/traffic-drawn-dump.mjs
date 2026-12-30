/**
 * Line-14 diagnostic (new file): per-object drawn dump accompanying tools/trafficTrace/run.mjs.
 * Replicates that script's simulation exactly (same harness, seed, ticks, runs and sampling) and,
 * at each sampled moment, additionally writes per-object drawn data so a BEFORE/AFTER difference
 * in trace column 2 (drawn(traffic.group)) can be attributed object by object.
 *
 *   OAMARU_TOWN=1911 npx tsx tools/lidar/traffic-drawn-dump.mjs <out.jsonl> [mode]
 *
 * Modes:
 *   probe   — build the traffic once, print the traverse count and first objects; no run.
 *   hashes  — per sampled moment: {l, i, d, n, h:[per-object 12-hex hashes]} (all objects,
 *             or only indices in env DRAWN_DUMP_INDICES, comma list; filtered entries are
 *             [idx, hash] pairs). Env DRAWN_DUMP_ONLY_FIRST=1 dumps only the first sampled
 *             moment; DRAWN_DUMP_LABEL_FIRST=1 dumps only the first moment of each run label.
 *   rest    — like hashes but h is replaced by r: one 12-hex hash over every object NOT in
 *             env DRAWN_DUMP_INDICES (the exclusion set), for completeness checking.
 *   full    — per sampled moment: full per-object numbers (local position/quaternion/visible,
 *             world x/y/z, rendered ground height at world x/z) for indices in env
 *             DRAWN_DUMP_INDICES (comma list or 'all').
 *   registry— first sampled moment only: {l, i, n, reg:[[idx, name, type, parentIdx], ...]}.
 *
 * Control: the script recomputes the exact run.mjs trace line and rolling fingerprint and prints
 * them, so a run can be verified byte-for-byte against the original trace (no perturbation).
 */
import { createHash } from 'node:crypto';
import { closeSync, openSync, writeSync } from 'node:fs';

const outPath = process.argv[2];
const mode = process.argv[3] ?? 'hashes';
const indexFilter = process.env.DRAWN_DUMP_INDICES
  ? process.env.DRAWN_DUMP_INDICES === 'all'
    ? null
    : new Set(process.env.DRAWN_DUMP_INDICES.split(',').map((s) => Number(s.trim())))
  : null;

const { withTraffic } = await import('../../tests/trafficHarness.mjs');
const { sampleCircuitLoop } = await import('../../src/sim/circuitPath.ts');
const { getRenderedGroundHeight } = await import('../../src/sim/terrain.ts');
const THREE = await import('three');

const TICK = 1 / 120;
const out = outPath ? openSync(outPath, 'w') : null;
const hash = createHash('sha256');
const onlyFirst = process.env.DRAWN_DUMP_ONLY_FIRST === '1';
const labelFirst = process.env.DRAWN_DUMP_LABEL_FIRST === '1';
let moments = 0;
let dumped = 0;
let lastDumpedLabel = null;
/** Every object of the drawn traffic: where it stands in its parent, which way it is turned, whether it is shown. */
const drawn = (group) => {
  const numbers = [];
  group.traverse((o) => numbers.push(...o.position, ...o.quaternion, o.visible ? 1 : 0));
  return createHash('sha256').update(new Float64Array(numbers)).digest('hex').slice(0, 12);
};
/** The same eight numbers, hashed per object, in traverse order. */
const drawnOne = (o) =>
  createHash('sha256')
    .update(new Float64Array([...o.position, ...o.quaternion, o.visible ? 1 : 0]))
    .digest('hex')
    .slice(0, 12);
/** Who makes a sound where; `key` is the 3D object itself, whose ids three.js draws at random. */
const heard = ({ street, ...hints }) => ({ ...hints, street: street.map(({ key, ...e }) => e) });
/** Going north on Thames Street in the Race, 13 m before the waiting place. */
const BREWERY_BEFORE_STRIP = { shuttleDist: 145.9, x: -107, z: -100, yaw: Math.PI };
const seen = { casks: 0, struck: 0, waited: 0 };

const write = (obj) => {
  if (out) writeSync(out, `${JSON.stringify(obj)}\n`);
};

await withTraffic((traffic) => {
  if (mode === 'probe') {
    let count = 0;
    const first = [];
    const reg = [];
    const parents = new Map();
    traffic.group.traverse((o) => {
      if (count < 25) first.push({ idx: count, name: o.name, type: o.type, parent: o.parent ? o.parent.type : null });
      reg.push([count, o.name, o.type, o.parent ? parents.get(o.parent) ?? -1 : -1, o.position.x, o.position.y, o.position.z]);
      parents.set(o, count);
      count++;
    });
    if (out) for (const r of reg) writeSync(out, `${JSON.stringify(r)}\n`);
    console.log(`probe: traverse count ${count}`);
    console.log(`probe: group position ${JSON.stringify(traffic.group.position)} visible ${traffic.group.visible}`);
    for (const f of first) console.log(`probe: ${JSON.stringify(f)}`);
    return;
  }

  let t = 0;
  let car = { x: 0, z: 0, yaw: 0 };
  const world = new THREE.Vector3();
  const dump = (label, i, lineDrawn) => {
    const sparse = mode === 'hashes' || mode === 'registry';
    if (sparse && onlyFirst && dumped > 0) return;
    if (sparse && labelFirst && label === lastDumpedLabel) return;
    dumped++;
    lastDumpedLabel = label;
    const objects = [];
    let count = 0;
    const drawnNumbers = [];
    const restNumbers = [];
    const reg = [];
    const parents = new Map();
    traffic.group.traverse((o) => {
      const idx = count++;
      const numbers = [...o.position, ...o.quaternion, o.visible ? 1 : 0];
      drawnNumbers.push(...numbers);
      if (mode === 'rest') {
        if (!indexFilter || !indexFilter.has(idx)) restNumbers.push(...numbers);
        return;
      }
      if (mode === 'registry') {
        reg.push([idx, o.name, o.type, o.parent ? parents.get(o.parent) ?? -1 : -1]);
        parents.set(o, idx);
        return;
      }
      if (indexFilter && !indexFilter.has(idx)) return;
      if (mode === 'hashes') {
        objects.push(indexFilter ? [idx, drawnOne(o)] : drawnOne(o));
      } else {
        o.getWorldPosition(world);
        objects.push({
          idx,
          name: o.name,
          type: o.type,
          p: [o.position.x, o.position.y, o.position.z],
          q: [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w],
          v: o.visible ? 1 : 0,
          w: [world.x, world.y, world.z],
          rh: getRenderedGroundHeight(world.x, world.z),
        });
      }
    });
    const d = createHash('sha256').update(new Float64Array(drawnNumbers)).digest('hex').slice(0, 12);
    if (d !== lineDrawn) throw new Error(`dump drawn hash ${d} != line drawn hash ${lineDrawn} at ${label} ${i}`);
    if (mode === 'hashes') write({ l: label, i, d, n: count, h: objects });
    else if (mode === 'rest') {
      const r = createHash('sha256').update(new Float64Array(restNumbers)).digest('hex').slice(0, 12);
      write({ l: label, i, d, n: count, r });
    } else if (mode === 'registry') write({ l: label, i, d, n: count, reg });
    else write({ l: label, i, d, n: count, o: objects });
  };
  const run = (label, modeName, secs, place, { night = 0, lap = 0 } = {}) => {
    const part = createHash('sha256');
    for (let i = 0; i < Math.round(secs / TICK); i++) {
      t += TICK;
      const at = place(i * TICK);
      const speedMps = Math.min(12, Math.hypot(at.x - car.x, at.z - car.z) / TICK);
      car = at;
      if (i % 2 === 0) traffic.beginFrame();
      traffic.update(TICK, t, 2, night > 0.4, {
        ...car, speedMps, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: i % 900 === 0, surface: 'macadam', trialMode: modeName, nightFactor: night, lapCount: lap,
      });
      if (i % 12) continue;
      const obstacles = traffic.getObstacles();
      const casks = obstacles.filter((o) => o.actorType === 'barrel' && o.radius > 0);
      seen.casks = Math.max(seen.casks, casks.length);
      // Every 5 s the first cask on the road is struck, as the car would.
      if (casks.length && i % 600 === 0) {
        traffic.notifyActorCollision(casks[0], 0.6, 0.8, 5);
        seen.struck++;
      }
      const dray = traffic.captureState().breweryDray;
      if (modeName === 'race' && dray.curSpeedMps < 0.5) seen.waited++;
      const lineDrawn = drawn(traffic.group);
      const line = `${JSON.stringify([label, i, lineDrawn, obstacles.map((o) => [o.x, o.z, o.vx, o.vz, o.radius]), traffic.getDynamicDebugStates(), traffic.getPeopleAuditPoints(), dray, heard(traffic.getSpatialAudioHints(car.x, car.z, car.yaw))])}\n`;
      hash.update(line);
      part.update(line);
      dump(label, i, lineDrawn);
      moments++;
    }
    console.log(`  ${label}: ${part.digest('hex').slice(0, 12)}`);
  };
  const round = (mps, from) => (s) => {
    const p = sampleCircuitLoop(from + mps * s, -2);
    return { x: p.x, z: p.z, yaw: p.yaw };
  };
  const nearDray = (gap) => () => {
    const d = traffic.captureState().breweryDray;
    return { x: d.x + Math.sin(d.yaw) * gap, z: d.z + Math.cos(d.yaw) * gap, yaw: d.yaw };
  };
  run('street', 'pre-race', 40, round(6, 20));
  run('ahead of the dray', 'pre-race', 15, nearDray(6));
  const saved = structuredClone(traffic.captureState());
  run('night', 'pre-race', 20, round(4, 60), { night: 1 });
  traffic.setTrialMode('race');
  traffic.stageRaceGrid();
  traffic.setRaceCountdownHold(false, 1);
  run('race', 'race', 60, round(9, 48));
  run('behind the dray', 'race', 60, nearDray(-16), { lap: 2 });
  // C-065: put down again and again before the strip beside the memorial, so that it meets somebody there and has to wait.
  for (let k = 0; k < 6; k++) {
    const now = traffic.captureState();
    const spot = BREWERY_BEFORE_STRIP;
    traffic.applyState({ ...now, breweryDray: { ...now.breweryDray, ...spot } });
    run(`before the strip ${k + 1}`, 'race', 6, round(9, 48 + 60 * k), { lap: 2 });
  }
  traffic.applyState(saved);
  run('put back', 'pre-race', 15, round(6, 200));
  traffic.applyState(saved, { resetActors: true });
  run('started again', 'pre-race', 15, round(6, 200));
});

if (out) closeSync(out);
console.log(`${moments} moments, ${seen.casks} casks at once, ${seen.struck} struck, dray standing in ${seen.waited}; fingerprint ${hash.digest('hex').slice(0, 16)}`);
