// Playtest cases (test list: qa branch, runs/2026-12-24-m-playtest.md). CASE=name npx tsx tools/playtest/run.mjs
import { boot, makePilot, log, miss, misses, MPH, wrap, sampleCircuitLoop, projectToCircuitLoop, TOTAL_CIRCUIT_LEN, getTerrainHeightAndSurface } from './lib.mjs';

const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** E2, E3, E4 on one sample. E3 needs two samples in a row. */
function watch(test) {
  let run = 0, worst = { d: 0 }, notes = 0;
  const seen = new Set();
  return {
    see(g, s, where = {}) {
      for (const j of g.jumps) { const k = `${j.id}${j.tooFast ?? ''}`; if (!seen.has(k)) { seen.add(k); miss(test, 'E4', { ...j, ...where }); } }
      if (![s.x, s.y, s.z, s.v].every(Number.isFinite)) miss(test, 'E2', { s: [s.x, s.y, s.z, s.v] });
      const h = getTerrainHeightAndSurface(s.x, s.z).height;
      if (Math.abs(s.y - h) > 0.5 && !seen.has('E2')) { seen.add('E2'); miss(test, 'E2', { y: s.y, ground: h, x: s.x, z: s.z, ...where }); }
      if (!s.wall) return;
      const d = Math.max(s.wall.depth, s.inMax);
      const what = s.wall.depth >= s.inMax ? s.wall.what : s.in[0]?.what;
      run = d > 0.15 ? run + 1 : 0;
      if (d > 0.05) notes++;
      if (d > worst.d) worst = { d, what, info: s.wall.depth >= s.inMax ? s.wall.info : s.in[0], x: s.x, z: s.z, yaw: s.yaw, v: s.v, ...where };
      const key = `E3${what}`;
      if (d > 0.15 && !seen.has(`p${key}`)) { seen.add(`p${key}`); g.want = `${test}-${seen.size}-x${Math.round(s.x)}z${Math.round(s.z)}`; }
      if (run === 2 && !seen.has(key)) { seen.add(key); miss(test, 'E3', { depth: d, what, x: s.x, z: s.z, yaw: s.yaw, v: s.v, lx: s.wall.lx, lz: s.wall.lz, info: s.wall.info, near: s.in, ...where }); }
    },
    sum: () => ({ worst, notes }),
  };
}

/** E5: can the car leave where it stands? */
async function canLeave(g, test, where) {
  for (const key of ['KeyX', 'KeyW']) for (const steer of [null, 'KeyA', 'KeyD']) {
    const a = g.last;
    await g.keys([key, ...(steer ? [steer] : [])]);
    let gone = false, t = 0;
    for (; t < 10 && !gone; t += 0.25) { const s = await g.step(15); gone = Math.hypot(s.x - a.x, s.z - a.z) > 5; }
    await g.keys([]);
    if (gone) return { ok: true, key, steer, t };
  }
  g.want = `${test}-E5-x${Math.round(g.last.x)}z${Math.round(g.last.z)}`; g.evidenceLeft = Math.max(1, g.evidenceLeft); await g.step(1);
  miss(test, 'E5', { why: await why(g), near: await near(g, 6), x: g.last.x, z: g.last.z, yaw: g.last.yaw, ...where });
  return { ok: false };
}

async function lap(g, test, opts, laps = 1, maxS = 420) {
  const { mode = 'pre-race', picsAt = [], ...env } = opts;
  if (!opts.noPlace) {
    const c = sampleCircuitLoop(40, -2.2);
    await g.place({ x: c.x, z: c.z, yaw: c.yaw, mode, ...env });
  }
  const w = watch(test);
  const pilot = makePilot(g, { mph: opts.mph ?? 18 });
  let d0 = projectToCircuitLoop(g.last.x, g.last.z).dist, gone = 0, longest = { s: 0 }, still = 0, t = 0, shot = 0;
  const from = g.last.lap;
  for (; t < maxS && gone < TOTAL_CIRCUIT_LEN * laps; t += 0.1) {
    const info = await pilot(g.last, 0.1);
    const s = await g.step(6, Math.round(t * 10) % 5 === 0);
    w.see(g, s, { t });
    if (s.z < -126 && s.x > -114 && Math.round(t * 10) % 4 === 0) log('NEAR', { t, x: s.x, z: s.z, yaw: s.yaw, v: s.v, lane: info.lane, err: info.err, keys: [...g.held].join('+') });
    const d = projectToCircuitLoop(s.x, s.z).dist;
    let dd = d - d0; if (dd > 600) dd -= TOTAL_CIRCUIT_LEN; if (dd < -600) dd += TOTAL_CIRCUIT_LEN;
    gone += dd; d0 = d;
    still = s.v < 0.3 ? still + 0.1 : 0;
    if (still > longest.s) longest = { s: still, x: s.x, z: s.z, t, room: info.room };
    if (shot < picsAt.length && gone > picsAt[shot]) { await g.pic(`${test}-${picsAt[shot]}`); shot++; }
    if (still > 40) { // a person would back off and go round
      log('BACKOFF', { test, x: s.x, z: s.z, t, near: await near(g, 8) });
      await canLeave(g, test, { t }); still = 0;
    }
  }
  await g.keys([]);
  log('LAP', { test, gone, t, laps: g.last.lap - from, longest, ...w.sum(), at: [g.last.x, g.last.z] });
  if (gone < TOTAL_CIRCUIT_LEN * laps) miss(test, 'T5a lap not completed', { gone, t, x: g.last.x, z: g.last.z });
  if (longest.s > 15) miss(test, 'T5a long stop', longest);
  return w;
}
const why = (g) => g.ev(() => { const s = window.__pt.state(), q = window.__oamaruQa; return { x: s.x, z: s.z, y: s.y, yaw: s.yaw, v: s.speedMps, engine: s.engineRunning, ign: s.ignitionOn, stall: s.stallWarning, gear: s.gear, rpm: s.rpm, temp: s.engineTempC, boil: s.isOverheating, hb: s.handbrakePos, impact: s.impactStrength, seq: s.staticContactSeq, props: q.looseProps().filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < 5), stat: q.staticContactLog().slice(-4), touch: q.contactLog().slice(-3), snap: q.snapshot().controls, wall: window.__wall() }; });
const near = (g, r) => g.ev((q) => { const s = window.__pt.state(); return window.__pt.traffic.getObstacles().filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < q).map((o) => `${o.kind}/${o.actorType ?? ''}${o.actorIdx ?? ''} ${(o.x - s.x).toFixed(1)},${(o.z - s.z).toFixed(1)}`); }, r);

const cases = {
  /** T1 */
  async lamps() {
    const g = await boot('&render=full');
    const spot = { x: -20, z: -1.6, yaw: Math.PI / 2 };
    await g.place({ ...spot, hour: 12, cam: 'orbit' });
    const cam = async (name, ex, ey, ez, tx, ty, tz) => {
      const b = await g.ev(([ex, ey, ez, tx, ty, tz]) => {
        const { THREE, camera, renderer, scene, state } = window.__pt; const s = state();
        const c = camera.clone(); c.fov = 40; c.updateProjectionMatrix();
        const at = (x, y, z) => new THREE.Vector3(s.x + Math.cos(s.yaw) * x + Math.sin(s.yaw) * z, s.y + y, s.z - Math.sin(s.yaw) * x + Math.cos(s.yaw) * z);
        c.position.copy(at(ex, ey, ez)); c.lookAt(at(tx, ty, tz)); c.updateMatrixWorld(true);
        window.__draw = true; renderer.render(scene, c); window.__draw = false;
        const o = document.createElement('canvas'), gl = renderer.domElement; o.width = 800; o.height = 500; o.getContext('2d').drawImage(gl, 0, 0, 800, 500);
        return o.toDataURL('image/jpeg', 0.7).split(',')[1];
      }, [ex, ey, ez, tx, ty, tz]);
      console.log(`SHOT-BEGIN ${name}`); for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000)); console.log(`SHOT-END ${name}`);
    };
    await cam('t1-front', 1.2, 1.3, 5.2, 0, 0.9, 0.8); await cam('t1-left', 4.6, 1.3, 1.0, 0, 0.8, 0.2);
    await cam('t1-right', -4.6, 1.3, 1.0, 0, 0.8, 0.2); await cam('t1-rear', 1.4, 1.4, -5, 0, 0.9, 0);
    await cam('t1-lamp-close', 1.3, 1.25, 3.2, 0.4, 0.95, 1.5);
    const bright = () => g.ev(() => {
      const { renderer, scene, camera } = window.__pt; window.__draw = true; window.__oamaruQa.stepSim(1, 1 / 60); window.__draw = false;
      const c = document.createElement('canvas'); c.width = 96; c.height = 60; const x = c.getContext('2d'); x.drawImage(renderer.domElement, 0, 0, 96, 60);
      const d = x.getImageData(24, 24, 48, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / (d.length / 4);
    });
    const out = {};
    for (const lamps of [false, true]) {
      await g.place({ ...spot, hour: 21.5, cam: 'cockpit', lamps });
      await g.step(30); out[`lamps ${lamps}`] = await bright(); await g.pic(`t1-night-driver-${lamps ? 'on' : 'off'}`, 800);
    }
    const idle = []; for (let i = 0; i < 6; i++) { await g.step(7); idle.push(await bright()); }
    await g.keys(['Space']); const st0 = g.last; await g.ev(() => { window.__pt.state().handbrakePos = 1; });
    await g.keys(['KeyW', 'Space']); const full = []; for (let i = 0; i < 6; i++) { await g.step(7); full.push(await bright()); }
    out.idle = idle; out.full = full; out.moved = Math.hypot(g.last.x - st0.x, g.last.z - st0.z); await g.keys([]);
    log('T1', out);
    const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    if (out['lamps true'] <= out['lamps false'] * 1.1) miss('T1', 'lamps do not light the road', out);
    if (Math.abs(m(full) / m(idle) - 1) > 0.05) miss('T1', 'beam changes with the engine', { idle: m(idle), full: m(full), moved: out.moved });
    await cam('t1-night-front', 1.2, 1.3, 6.5, 0, 0.9, 0.8); await cam('t1-night-rear', 1.4, 1.4, -5, 0, 0.9, 0);
    await g.place({ ...spot, hour: 12, cam: 'cockpit' }); await g.step(30); await g.pic('t1-day-driver', 800);
    // L by hand
    await g.place({ ...spot, hour: 21.5, cam: 'chase' }); const a = await bright(); await g.page.keyboard.press('KeyL'); await g.step(20); const b = await bright(); await g.page.keyboard.press('KeyL'); await g.step(20); const c = await bright();
    log('T1 L key', { before: a, once: b, twice: c }); if (Math.abs(a - b) < 0.5 && Math.abs(b - c) < 0.5) miss('T1', 'L changes nothing', { a, b, c });
    await g.end('T1');
  },
  /** T2 */
  async crossing() {
    const g = await boot();
    for (const mph of process.env.PART === 'watch' ? [] : [12, 25]) for (const south of [true, false]) {
      await g.place({ x: south ? -104.1 : -108.2, z: south ? -124 : -88, yaw: south ? 0 : Math.PI, mph });
      await g.ev(() => window.__oamaruQa.staticContactLog(true));
      let y = g.last.y, jump = 0; await g.keys(mph > 15 ? ['KeyW'] : []);
      for (let i = 0; i < 14; i++) { const s = await g.step(15, true); jump = Math.max(jump, Math.abs(s.y - y)); y = s.y; }
      const st = await g.ev(() => window.__oamaruQa.staticContactLog()); log('T2a', { mph, south, jump, st, end: [g.last.x, g.last.z, g.last.v] });
      if (st.length || jump > 0.1) miss('T2a', 'bump or stop at the open rails', { mph, south, jump, st });
    }
    for (const [hour, id] of (process.env.PART === 'drive' ? [] : process.env.HOUR === '19.5' ? [[19.5, 'ngapara-pm'], [19.5, 'palmerston-pm']] : [[14, 'yard-in-pm'], [14, 'express-south']])) {
      await g.place({ x: -97.2, z: -128, yaw: 0, hour, mode: 'pre-race' });
      await g.step(1200); await g.step(1200); const ok = await g.ev((i) => window.__oamaruQa.runTrain(i, 95), id); if (!ok) { miss('T2b', 'train did not start', { id }); continue; }
      const w = watch(`T2b ${id}`); let rounds = 0, round0 = 0, trainSeen = 0, everWaited = new Set(), inTrain = new Map(), waited = new Map(), clearedAt = null, shot = 0, maxQueue = 0; const late = [];
      for (let t = 0; t < 500; t += 0.25) {
        const s = await g.step(15); w.see(g, s, { t });
        const r = await g.ev(() => ({ rail: window.__oamaruQa.railway(), ob: window.__pt.traffic.getObstacles().filter((o) => o.kind !== 'prop').map((o, i) => [`${o.kind}/${o.actorType ?? ''}${o.actorIdx ?? ''}`, o.x, o.z, o.radius]), people: window.__oamaruQa.peoplePoints().map((p) => [p.id, p.x, p.z, 0.25]) }));
        const closed = r.rail.crossings.find((c) => c.id === 'thames').closed;
        if (r.rail.vehicles.some((v) => Math.abs(v.x + 104) < 8)) trainSeen += 0.25;
        for (const v of r.rail.vehicles) for (const o of r.ob.concat(r.people)) {
          const dx = o[1] - v.x, dz = o[2] - v.z, f = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), l = Math.abs(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw));
          if (f < v.box.front && f > -v.box.rear && l < v.box.halfWidth + 0.1) inTrain.set(o[0], [t, o[1], o[2], l]);
        }
        const q = s.actors.filter((a) => Math.abs(a[1] + 104) < 9 && Math.abs(a[2] + 105) < 30 && a[4] < 0.2);
        if (closed) { for (const a of q) { waited.set(a[0], [a[1], a[2]]); everWaited.add(a[0]); } maxQueue = Math.max(maxQueue, q.length); clearedAt = null; }
        else if (waited.size && clearedAt === null) clearedAt = t;
        if (clearedAt !== null && t - clearedAt > 30 && !late.done) { late.done = true; for (const [n, p] of waited) { const a = s.actors.find((b) => b[0] === n); if (a && Math.hypot(a[1] - p[0], a[2] - p[1]) < 3) late.push([n, a[1], a[2], a[4]]); } }
        if (closed && shot === 0 && r.rail.vehicles.some((v) => Math.abs(v.x + 104) < 14)) { shot = 1; await g.pic(`t2b-${id}-${hour}`); }
        if (t - round0 > 75) { rounds++; if (rounds >= 5) break; round0 = t; late.done = false; waited.clear(); clearedAt = null; await g.step(600); await g.ev((i) => window.__oamaruQa.runTrain(i, 95), id); }
      }
      log('T2b', { id, hour, inTrain: [...inTrain], everWaited: [...everWaited], trainSeen, rounds, maxQueue, clearedAt, late });
      if (inTrain.size) miss('T2b', 'inside the train', { id, hour, who: [...inTrain] });
      if (late.length) miss('T2b', 'still waiting 30 s after', { id, late }); if (clearedAt === null) log('NOTE', { id, note: 'nobody had to wait or crossing never cleared' });
    }
    for (const mph of process.env.PART === 'watch' ? [] : [12, 25, 0]) {
      await g.place({ x: -104.1, z: mph ? -128 : -105.2, yaw: 0, mph }); const arrive = (23 - 1.75) / (mph * MPH);
      const zr = (await g.ev(() => window.__oamaruQa.railway())).crossings[0].z; if (!mph) await g.place({ x: -104.1, z: zr, yaw: 0 });
      await g.ev(([i, m]) => window.__oamaruQa.runTrain(i, m), ['express-south', mph ? 6 * arrive - 2.5 : 70]);
      const w = watch(`T2c ${mph}`); const c0 = await g.ev(() => window.__trains().map((v) => v.y ?? 0));
      let deepest = { d: 0 }, snapped = false;
      for (let t = 0; t < 45; t += 0.25) {
        await g.keys(mph && t < 8 && (g.last.v < mph * MPH || t > arrive) ? ['KeyW'] : []); const s = await g.step(6, true); t -= 0.15; w.see(g, s, { t });
        const tr = await g.ev(() => window.__trains()); const f = { hw: 0.85, a: 1.75, b: 1.75 };
        for (const v of tr) for (const [lx, lz] of [[f.hw, f.a], [-f.hw, f.a], [f.hw, -f.b], [-f.hw, -f.b], [0, 0]]) {
          const px = s.x + Math.cos(s.yaw) * lx + Math.sin(s.yaw) * lz - v.x, pz = s.z - Math.sin(s.yaw) * lx + Math.cos(s.yaw) * lz - v.z;
          const fw = px * Math.sin(v.yaw) + pz * Math.cos(v.yaw), l = Math.abs(px * Math.cos(v.yaw) - pz * Math.sin(v.yaw));
          const d = Math.min(v.box.front - fw, fw + v.box.rear, v.box.halfWidth - l); if (d > deepest.d) deepest = { d, t, x: s.x, z: s.z, v: s.v };
        }
        if (!snapped && t >= (mph ? arrive + 1 : 13)) { snapped = true; await g.pic(`t2c-${mph}`); }
      }
      const out = await canLeave(g, `T2c ${mph}`, {}); log('T2c', { mph, deepest, ...w.sum(), end: [g.last.x, g.last.z], out });
      if (deepest.d > 0.15) miss('T2c', 'car inside the train', { mph, ...deepest });
    }
    await g.end('T2');
  },
  async crossingrace() {
    const g = await boot();
    for (const id of (process.env.TRAIN ? [process.env.TRAIN] : ['express-south', 'yard-in-pm'])) {
      await g.place({ x: -97.0, z: -128, yaw: 0, mode: 'race', base: 'level-crossing-race' });
      const start = await g.ev(() => window.__oamaruQa.raceHealth()); let seen = new Set(), openAt = null, lastRun = 0;
      const stand = new Map(); let worst = [];
      for (let t = 0; t < 300; t += 0.25) {
        if (t - lastRun > 75 || t === 0) { await g.ev((i) => window.__oamaruQa.runTrain(i, 120), id); lastRun = t; }
        const s = await g.step(15);
        const cl = await g.ev(() => window.__oamaruQa.railway().crossings.map((c) => c.closed));
        for (const a of s.actors) { const st = a[4] < 0.2 && !cl.some(Boolean) ? (stand.get(a[0]) ?? 0) + 0.25 : 0; stand.set(a[0], st); if (st > 45) worst.push([a[0], a[1], a[2], t, st]); }
      }
      const end = await g.ev(() => window.__oamaruQa.raceHealth()); const rows = end.map((e) => [e.id, e.progress - (start.find((b) => b.id === e.id)?.progress ?? 0), e.speed, e.maxStalledFrames]);
      log('T2d', { id, rows, stuck: [...new Map(worst.map((w) => [w[0], w])).values()] });
      if (worst.length) miss('T2d', 'a rival stands over 45 s with the crossing open', { id, who: [...new Map(worst.map((w) => [w[0], w])).values()] });
      await g.pic(`t2d-${id}`);
    }
    await g.end('T2d');
  },
  /** T3a */
  async walls() {
    const g = await boot(); const half = Number(process.env.PART ?? 0), parts = Number(process.env.PARTS ?? 1);
    await g.place({ x: -20, z: 0 });
    const spots = [];
    for (let d = 20; d < TOTAL_CIRCUIT_LEN; d += 9) for (const side of [-1, 1]) spots.push([d, side]);
    const found = [];
    for (const [d, side] of spots) {
      const c = sampleCircuitLoop(d, 0); const h = getTerrainHeightAndSurface(c.x, c.z).height;
      const hit = await g.ev(([x, y, z, dx, dz]) => window.__cast(x, y, z, dx, dz, 14), [c.x, h + 1.0, c.z, c.nx * side, c.nz * side]);
      if (hit && hit.dist > 5 && Math.abs(hit.ny) < 0.3) found.push({ d, side, ...hit, dx: c.nx * side, dz: c.nz * side, cx: c.x, cz: c.z });
    }
    const pick = []; const names = new Set(); for (const f of found) { const k = `${f.what}|${Math.round(f.x / 12)}|${Math.round(f.z / 12)}`; if (!names.has(k)) { names.add(k); pick.push(f); } }
    log('T3a frontages', { rays: spots.length, hits: found.length, different: pick.length });
    const mine = pick.filter((_, i) => i % parts === half).slice(0, Number(process.env.N ?? 14));
    for (const f of mine) for (const [mph, turn] of [[10, 0], [20, 0], [30, 0], [20, 0.52], [30, -0.52], [30, 1.05]]) {
      const yaw = wrap(Math.atan2(f.dx, f.dz) + turn); const back = Math.min(f.dist - 0.5, 9);
      const x = f.x - Math.sin(yaw) * back, z = f.z - Math.cos(yaw) * back; const test = `T3a ${f.what.slice(-40)} d${f.d}${f.side > 0 ? 'R' : 'L'} ${mph}mph ${Math.round((turn * 180) / Math.PI)}deg`;
      await g.place({ x, z, yaw, mph }); if (Math.max(g.last.wall.depth, g.last.inMax) > 0.05) continue;
      const w = watch(test); await g.keys(['KeyW']); let vmax = g.last.v, hitV = null, gained = 0;
      for (let t = 0; t < 7; t += 0.1) { const s = await g.step(6, Math.round(t * 10) % 2 === 0); w.see(g, s, { t }); if (s.v < vmax - 1.0) hitV ??= [vmax, s.v]; if (!hitV) vmax = Math.max(vmax, s.v); if (hitV && s.v > hitV[0] + 0.5 && t < 2) gained = s.v; }
      const deepEnd = await g.ev(() => window.__wall()); const out = await canLeave(g, test, {}); const m = w.sum().worst;
      log('T3a', { test, hitV, end: [g.last.x, g.last.z], worst: m.d, what: m.what, endDepth: deepEnd.depth, leave: `${out.key ?? 'NO'} ${out.steer ?? ''} ${out.t ?? ''}` });
      if (gained) miss(test, 'gains speed at the wall', { hitV, gained });
      if (m.d > 0.15 && misses() < 8) await g.pic(test.replace(/[^a-z0-9]+/gi, '-').slice(0, 60));
    }
    await g.end('T3a');
  },
  /** T3b */
  async things() {
    const g = await boot(); await g.place({ x: -30, z: 0 });
    const list = await g.ev(() => { const o = window.__pt.traffic.getObstacles().map((q) => ({ kind: q.kind, type: q.actorType ?? null, x: q.x, z: q.z, r: q.radius, yaw: q.yaw ?? 0, box: q.box ?? null, v: Math.hypot(q.vx ?? 0, q.vz ?? 0) })); const n = {}; for (const q of o) n[`${q.kind}/${q.type}`] = (n[`${q.kind}/${q.type}`] ?? 0) + 1; return { o, n }; });
    log('T3b solids', list.n);
    const still = list.o.filter((q) => ['prop', 'parked-car', 'vehicle'].includes(q.kind) && q.v < 0.1).slice(0, 26).filter((_, i) => i % Number(process.env.PARTS ?? 1) === Number(process.env.PART ?? 0));
    for (const o of still) for (const mph of [10, 20]) {
      let best = null; for (let a = 0; a < 8; a++) { const yaw = (a * Math.PI) / 4; const x = o.x - Math.sin(yaw) * (7 + o.r), z = o.z - Math.cos(yaw) * (7 + o.r); const h = getTerrainHeightAndSurface(o.x, o.z).height; const c = await g.ev(([x, y, z, dx, dz, f]) => window.__cast(x, y, z, dx, dz, f), [x, h + 0.7, z, Math.sin(yaw), Math.cos(yaw), 6 + o.r]); if (!c && Math.abs(getTerrainHeightAndSurface(x, z).height - h) < 0.3) { best = { x, z, yaw }; break; } }
      if (!best) continue; const test = `T3b ${o.kind}/${o.type} at ${o.x.toFixed(0)},${o.z.toFixed(0)} ${mph}mph`;
      await g.place({ ...best, mph }); if (Math.max(g.last.inMax, g.last.wall.depth) > 0.05) continue; const w = watch(test); await g.keys(['KeyW']); const find = () => g.ev(([x, z, k]) => { let b = null, m = 1e9; for (const q of window.__pt.traffic.getObstacles()) { if (q.kind !== k) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < m) { m = d; b = { x: q.x, z: q.z, v: Math.hypot(q.vx ?? 0, q.vz ?? 0) }; } } return { b, loose: window.__oamaruQa.looseProps().length }; }, [p.x, p.z, o.kind]);
      let p = { x: o.x, z: o.z }, vTop = 0, hit = null, moved = 0, restAt = null;
      for (let t = 0; t < 9; t += 0.1) { if (t > 2.5) await g.keys(['Space']); const v0 = g.last.v; const s = await g.step(6, Math.round(t * 10) % 3 === 0); w.see(g, s, { t }); if (!hit && s.v < v0 - 0.6) hit = [v0, s.v, t]; const f = await find(); if (f.b) { const dv = Math.hypot(f.b.x - p.x, f.b.z - p.z) / 0.1; vTop = Math.max(vTop, dv); if (dv > 0.1) restAt = t; p = f.b; } moved = Math.hypot(p.x - o.x, p.z - o.z); }
      await g.keys([]); const m = w.sum().worst; log('T3b', { test, hit, vTop, moved, restAt, worst: m.d, what: m.what, car: [g.last.x, g.last.z, g.last.v] });
      if (vTop > mph * MPH * 1.15 + 0.5 && vTop > (hit?.[0] ?? 0) * 1.15 + 0.5) miss(test, 'struck thing faster than the car', { vTop, hit }); if (restAt !== null && restAt > 8.5) miss(test, 'does not come to rest', { restAt });
    }
    await g.end('T3b');
  },
  /** T3b, the loose street props */
  async props() {
    const g = await boot(); const { ROAD_OBSTRUCTIONS } = await import('../../src/sim/terrain.ts'); const w0 = watch('T3b props');
    for (const [i, o] of ROAD_OBSTRUCTIONS.entries()) for (const mph of [10, 25]) {
      let best = null; for (let a = 0; a < 8 && !best; a++) { const yaw = o.yaw + (a * Math.PI) / 4; const x = o.x - Math.sin(yaw) * 9, z = o.z - Math.cos(yaw) * 9; const p = await g.place({ x, z, yaw, mph }); const h = getTerrainHeightAndSurface(x, z).height; const c = await g.ev(([x, y, z, dx, dz]) => window.__cast(x, y, z, dx, dz, 7), [x, h + 0.8, z, Math.sin(yaw), Math.cos(yaw)]); if (!c && Math.max(p.wall.depth, p.inMax) < 0.05) best = { x, z, yaw }; }
      const test = `T3b ${o.kind} ${o.x.toFixed(0)},${o.z.toFixed(0)} ${mph}mph`; if (!best) { log('NOTE', { test, note: 'no clear run at it' }); continue; }
      await g.keys(['KeyW']); const w = watch(test); let vTop = 0, rest = 0, hit = null, prev = null, far = 0, up = 0;
      for (let t = 0; t < 8; t += 0.1) { if (t > 2.2) await g.keys(['Space']); const v0 = g.last.v; const s = await g.step(6, Math.round(t * 10) % 3 === 0); w.see(g, s, { t }); if (!hit && s.v < v0 - 0.15 && t < 2.2) hit = [v0, s.v, t]; const l = await g.ev(() => window.__oamaruQa.looseProps()); if (l.length && !prev && t < 2.2) await g.pic(`${test}-hit`.replace(/[^a-z0-9]+/gi, '-'), 480); for (const q of l) { const b = prev?.find((r) => r.id === q.id && r.part === q.part); if (b) { const dv = Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) / 0.1; vTop = Math.max(vTop, dv); if (dv > 0.1) rest = t; } up = Math.max(up, q.y - getTerrainHeightAndSurface(q.x, q.z).height); far = Math.max(far, Math.hypot(q.x - o.x, q.z - o.z)); } prev = l; }
      await g.keys([]); const m = w.sum().worst; log('T3b', { test, hit, vTop, far, up, rest, worst: m.d, what: m.what, props: prev?.length, sample: prev?.[0], car: [g.last.x, g.last.z, g.last.v] });
      if (hit && vTop > hit[0] * 1.15 + 0.5) miss(test, 'struck thing faster than the car', { vTop, hit }); if (rest > 7.6) miss(test, 'does not come to rest', { rest });
    }
    await g.end('T3b props');
  },
  /** E5 at every loose prop: creep up to it at several offsets, hold W, then try to leave */
  async wedge() {
    const g = await boot(); const { ROAD_OBSTRUCTIONS } = await import('../../src/sim/terrain.ts'); const part = Number(process.env.PART ?? 0), parts = Number(process.env.PARTS ?? 1); let n = 0, bad = 0, rode = 0;
    for (const [i, o] of ROAD_OBSTRUCTIONS.entries()) { if (i % parts !== part || (process.env.ONLY && !process.env.ONLY.split(',').includes(o.id))) continue; for (const rev of [false, true]) for (const off of [-0.7, -0.35, 0, 0.35, 0.7]) for (const mph of [6, 16]) {
      const road = projectToCircuitLoop(o.x, o.z).yaw + (rev ? Math.PI : 0); const x = o.x - Math.sin(road) * 7 + Math.cos(road) * off, z = o.z - Math.cos(road) * 7 - Math.sin(road) * off; const test = `E5 ${o.id} off ${off} ${rev ? 'back' : 'along'} ${mph}`;
      const p = await g.place({ x, z, yaw: road, mph }); if (Math.max(p.wall.depth, p.inMax) > 0.05) continue; n++;
      const tr = []; for (let t = 0; t < 6; t += 0.1) { await g.keys(g.last.v < mph * MPH ? ['KeyW'] : []); const s = await g.step(6); const l = await g.ev((id) => window.__oamaruQa.looseProps().filter((q) => q.id === id), o.id); for (const q of l) { const dx = q.x - s.x, dz = q.z - s.z; tr.push([t, s.x, s.z, s.v, dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw), dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw), q.y - getTerrainHeightAndSurface(q.x, q.z).height, q.x, q.z]); } }
      const under = tr.filter((r) => r[4] < 1.3 && r[4] > -1.6 && Math.abs(r[5]) < 0.6); if (under.length) { rode++; log('RODE OVER', { test, n: under.length, trace: tr.filter((_, k) => k % 3 === 0).slice(0, 14).map((r) => r.map((v) => Math.round(v * 100) / 100)) }); }
      const v = g.last.v; await g.keys(['Space']); await g.step(60); await g.keys([]); const before = misses(); const out = await canLeave(g, test, {}); if (!out.ok || out.steer) log('E5', { test, v, out }); if (misses() > before) { bad++; log('WHY', { test, why: await why(g) }); g.want = test; g.evidenceLeft = 1; await g.step(6); }
    } }
    log('E5 sum', { n, bad, rode }); await g.end('E5 props');
  },
  /** T3b: every loose prop from 8 sides, 3 offsets, 25 mph: how fast does it leave against how fast the car came? */
  async launch() {
    const g = await boot(); const { ROAD_OBSTRUCTIONS } = await import('../../src/sim/terrain.ts'); const part = Number(process.env.PART ?? 0), parts = Number(process.env.PARTS ?? 1); const all = [];
    for (const [i, o] of ROAD_OBSTRUCTIONS.entries()) { if (i % parts !== part || (process.env.ONLY && !process.env.ONLY.split(',').includes(o.id))) continue; for (let a = 0; a < 8; a++) for (const off of [-0.55, 0, 0.55]) {
      const yaw = o.yaw + (a * Math.PI) / 4; const x = o.x - Math.sin(yaw) * 6 + Math.cos(yaw) * off, z = o.z - Math.cos(yaw) * 6 - Math.sin(yaw) * off; const p = await g.place({ x, z, yaw, mph: 25 }); if (Math.max(p.wall.depth, p.inMax) > 0.05) continue; await g.keys(['KeyW']);
      const tr = await g.ev((id) => { const q = window.__oamaruQa, out = []; let last = null; for (let k = 0; k < 150; k++) { q.stepSim(1, 1 / 60); const s = window.__pt.state(); const l = q.looseProps().filter((p) => p.id === id); const row = [s.x, s.z, s.speedMps, l.map((p) => { const b = last?.find((r) => r.part === p.part); return b ? Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) * 60 : 0; }), l.map((p) => [p.x, p.y, p.z])]; last = l.map((p) => ({ ...p })); out.push(row); } return { out, stat: q.staticContactLog(true) }; }, o.id);
      if (process.env.TRACE) log('TRACE', { id: o.id, a, off, pose: [x, z, yaw], got: [p.x, p.z, p.yaw, p.v], rows: tr.out.filter((_, k) => k % 12 === 0).slice(0, 8).map((r) => [r[0], r[1], r[2], r[4][0] ?? null]), stat: tr.stat.slice(0, 2) }); let v = 0, at = 0, car = 0, up = -9; tr.out.forEach((r, k) => { const m = Math.max(0, ...r[3]); if (m > v) { v = m; at = k; } if (!at) car = Math.max(car, r[2]); for (const q of r[4]) up = Math.max(up, q[1] - getTerrainHeightAndSurface(q[0], q[2]).height); });
      const vc = Math.max(...tr.out.slice(0, at + 1).map((r) => r[2])); all.push([v / vc, up, o.id, a, off]);
      if (v > vc * 1.4) { miss(`T3b launch ${o.id} side ${a} off ${off}`, 'struck thing much faster than the car', { v, car: vc, up, at, pose: [x, z, yaw], stat: tr.stat.slice(0, 3), trace: tr.out.slice(Math.max(0, at - 5), at + 3).map((r) => [r[0], r[1], r[2], r[3], r[4][0]]) }); }
    } }
    all.sort((a, b) => b[0] - a[0]); log('LAUNCH', { n: all.length, over115: all.filter((q) => q[0] > 1.15).length, over140: all.filter((q) => q[0] > 1.4).length, top: all.slice(0, 8), highest: all.slice().sort((a, b) => b[1] - a[1]).slice(0, 4) }); await g.end('T3b launch');
  },
  /** U-051: every drawn solid a car could meet, against the solids the car is stopped by */
  async solids() {
    const g = await boot(); await g.ev(() => { window.__ground = window.__pt.ground; }); const { getActiveWorldColliders } = await import('../../src/sim/terrain.ts');
    for (const mode of ['pre-race', 'race']) {
      await g.place({ x: -20, z: 0, mode, base: mode === 'race' ? 'level-crossing-race' : 'criterion-wall' });
      const boxes = getActiveWorldColliders(mode).map((c) => [c.minX, c.maxX, c.minZ, c.maxZ]);
      const found = await g.ev((boxes) => {
        const { THREE, world, traffic } = window.__pt; const posts = window.__oamaruQa.propColliders({ x: 0, z: 0, r: 999 }).list; const loose = window.__pt.world; const out = []; const v = new THREE.Vector3(), m = new THREE.Matrix4();
        const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
        const covered = (x, z) => boxes.some((b) => x >= b[0] - 0.12 && x <= b[1] + 0.12 && z >= b[2] - 0.12 && z <= b[3] + 0.12) || posts.some((c) => Math.hypot(c.x - x, c.z - z) <= c.radius + 0.15);
        const test = (o, mat, name) => {
          const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (mt?.transparent && mt.opacity < 0.95) return; const bb = o.geometry.boundingBox; const c = []; let y0 = 1e9, y1 = -1e9;
          for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(mat); c.push([v.x, v.z]); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
          const a = c[0], b = c[1], d = c[4]; const w = Math.hypot(b[0] - a[0], b[1] - a[1]), l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (w > 60 || l > 60 || (w < 0.25 && l < 0.25)) return;
          let open = 0, n = 0, ex = null, far = 0; const nx = Math.max(2, Math.ceil(w / 0.5)), nz = Math.max(2, Math.ceil(l / 0.5));
          for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { if (i % nx && j % nz) continue; const p = 0.04 + (i / nx) * 0.92, q = 0.04 + (j / nz) * 0.92; const x = a[0] + (b[0] - a[0]) * p + (d[0] - a[0]) * q, z = a[1] + (b[1] - a[1]) * p + (d[1] - a[1]) * q; const gy = window.__ground(x, z); if (y0 > gy + 0.9 || y1 < gy + 0.4) continue; n++; if (!covered(x, z)) { open++; if (!ex) ex = [x, z]; const near = Math.min(...boxes.map((b) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - z, 0, z - b[3])))); far = Math.max(far, near); } }
          if (open) out.push({ name, w, l, h: y1 - y0, y0, open: open / n, ex, far, geo: o.geometry.type, mid: [(c[0][0] + c[7][0]) / 2, (c[0][1] + c[7][1]) / 2] });
        };
        world.group.updateMatrixWorld(true);
        world.group.traverse((o) => { if (!o.isMesh || !o.geometry || !shown(o)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); let nm = [], q = o; for (; q && q !== world.group; q = q.parent) if (q.name) nm.push(q.name); const name = nm.reverse().join('/') || o.type; if (/terrain|cards|boundary-fence/.test(name)) return; if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { const im = new THREE.Matrix4(); o.getMatrixAt(i, im); test(o, m.multiplyMatrices(o.matrixWorld, im), `inst ${name}`); } } else test(o, o.matrixWorld, name); });
        return out;
      }, boxes);
      const big = found.filter((f) => f.w * f.l > 12 && f.h > 1.5).sort((a, b) => b.far - a.far); log('SOLIDS', { mode, all: found.length, buildings: big.length }); for (const f of big.filter((f) => f.far > 0.1).slice(0, 40)) log('BUILDING', f);
      const cls = {}; for (const f of found) { if (big.includes(f)) continue; const k = `${f.name.slice(0, 40)}|${f.geo}|${f.w.toFixed(1)}x${f.l.toFixed(1)}x${f.h.toFixed(1)}`; (cls[k] ??= { n: 0, far: 0, ex: f.mid, y0: f.y0 }).n++; if (f.far > cls[k].far) { cls[k].far = f.far; cls[k].ex = f.mid; } } if (mode === 'pre-race') for (const [k, c] of Object.entries(cls).sort((a, b) => b[1].far * b[1].n - a[1].far * a[1].n).slice(0, 90)) log('THING', { k, ...c });
    }
    await g.end('solids');
  },
  /** T4: what each view costs to draw, by kind of thing */
  async calls() {
    const g = await boot('&render=full');
    for (const [name, x, z, yaw, hour] of [['ref Thames N from Harbour St', -105, -26, Math.PI, 9], ['crossing, looking S', -97.2, -128, 0, 14], ['Thames S from z -145', -101, -145, 0, 12], ['Thames S from z -90', -104, -90, 0, 14], ['Harbour St E from -90', -90, 1, Math.PI / 2, 14], ['Harbour St W from 80', 80, 1, -Math.PI / 2, 14], ['Severn N', -152, -20, Math.PI, 14], ['Severn S', -152, -140, 0, 14], ['Wanbrow N over town', 95, 190, Math.PI, 14], ['Wanbrow summit', 20, 196, Math.PI, 14]]) {
      await g.place({ x, z, yaw, hour }); await g.step(20); const r = await g.ev(() => { window.__draw = true; const b = window.__oamaruQa.renderBreakdown(); window.__draw = false; return b; }); const i = await g.ev(() => { window.__draw = true; window.__oamaruQa.stepSim(1, 1 / 60); window.__draw = false; const q = window.__oamaruQa.renderInfo(); return { calls: q.drawCalls, tri: q.triangles }; });
      log('VIEW', { name, ...i, breakdown: JSON.stringify(r).slice(0, 1500) });
    }
    await g.end('calls');
  },
  /** A knocked prop is put back once the car is far off: is it solid again when the car comes round next lap? */
  async tidy() {
    const g = await boot(); const { ROAD_OBSTRUCTIONS } = await import('../../src/sim/terrain.ts'); const part = Number(process.env.PART ?? 0), parts = Number(process.env.PARTS ?? 1); let ghosts = 0, n = 0;
    const move = (x, z, yaw, v) => g.ev(([x, y, z, yaw, v]) => { const s = window.__pt.state(); Object.assign(s, { x, y, z, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v, speedMps: v, forwardSpeedMps: v, yawRate: 0, steerAngle: 0, gear: v ? 'HIGH' : 'N' }); }, [x, getTerrainHeightAndSurface(x, z).height, z, yaw, v]);
    for (const [i, o] of ROAD_OBSTRUCTIONS.entries()) { if (i % parts !== part) continue;
      const road = projectToCircuitLoop(o.x, o.z).yaw; const start = [o.x - Math.sin(road) * 8, o.z - Math.cos(road) * 8]; await g.place({ x: start[0], z: start[1], yaw: road }); const rows = [];
      for (let lap = 0; lap < 3; lap++) {
        await move(start[0], start[1], road, 6.5); g.last = await g.ev(() => window.__look(false)); await g.keys(['KeyW']); let hitAt = null, deep = 9, from = null;
        const pos = () => g.ev((id) => { const l = window.__oamaruQa.looseProps().filter((q) => q.id === id); return l.map((q) => [q.x, q.z]); }, o.id);
        from = await pos();
        for (let t = 0; t < 2.2; t += 1 / 30) { const s = await g.step(2); const l = await pos(); const m = l.some((q, k) => !from[k] || Math.hypot(q[0] - from[k][0], q[1] - from[k][1]) > 0.02); const ahead = (o.x - s.x) * Math.sin(s.yaw) + (o.z - s.z) * Math.cos(s.yaw); if (m && hitAt === null) hitAt = ahead; deep = Math.min(deep, ahead); }
        await g.keys([]); rows.push({ lap, hitAt, left: from.length }); await g.keys(['Space']); await g.step(200); await g.keys([]);
        await move(o.x > 0 ? -60 : 60, 0, Math.PI / 2, 0); await g.step(240);
      }
      n++; const bad = rows.some((r) => r.hitAt === null || r.hitAt < 1.2); if (bad) ghosts++; log('TIDY', { id: o.id, bad, rows });
    }
    if (ghosts) miss('T3b tidy', 'a prop put back is not solid', { ghosts, n }); await g.end('T3b tidy');
  },
  /** Race: knock a prop, restart the grid with a held R, drive at the same prop again */
  async restart() {
    const g = await boot(); let ghosts = 0; const { ROAD_OBSTRUCTIONS } = await import('../../src/sim/terrain.ts');
    const move = (x, z, yaw, v) => g.ev(([x, y, z, yaw, v]) => { const s = window.__pt.state(); Object.assign(s, { x, y, z, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v, speedMps: v, forwardSpeedMps: v, yawRate: 0, steerAngle: 0, gear: v ? 'HIGH' : 'N' }); }, [x, getTerrainHeightAndSurface(x, z).height, z, yaw, v]);
    for (const o of ROAD_OBSTRUCTIONS.filter((q) => ['crate', 'wool-bales', 'milk-churns', 'sawhorse'].includes(q.kind))) {
      const road = projectToCircuitLoop(o.x, o.z).yaw; const a = [o.x - Math.sin(road) * 8, o.z - Math.cos(road) * 8]; await g.scenario('race-grid-go'); await g.step(90); const rows = [];
      for (const go of ['fresh', 'after restart']) {
        await move(a[0], a[1], road, 6.5); await g.keys(['KeyW']); let hitAt = null;
        for (let t = 0; t < 2; t += 1 / 30) { const s = await g.step(2); const l = await g.ev((id) => window.__oamaruQa.looseProps().filter((q) => q.id === id).length, o.id); const ahead = (o.x - s.x) * Math.sin(s.yaw) + (o.z - s.z) * Math.cos(s.yaw); if (l && hitAt === null) hitAt = ahead; }
        rows.push({ go, hitAt, end: [g.last.x, g.last.z], v: g.last.v }); await g.keys([]);
        if (go === 'fresh') { const w = Number(process.env.WAIT ?? 0); if (w) await g.step(w); await g.keys(['KeyR']); for (let t = 0; t < 3; t += 0.25) await g.step(15); await g.keys([]); rows.push({ grid: [g.last.x, g.last.z], home: await g.ev((id) => window.__oamaruQa.looseProps().filter((q) => q.id === id).length === 0, o.id) }); await g.step(200); }
      }
      const bad = rows.at(-1).hitAt === null || rows.at(-1).hitAt < 1.2; if (bad) ghosts++; log('RESTART', { id: o.id, bad, rows }); if (bad) { g.want = `restart-${o.id}`; g.evidenceLeft = 1; await g.step(1); }
    }
    if (ghosts) miss('T3b restart', 'after a restarted race a prop is not solid', { ghosts }); await g.end('T3b restart');
  },
  /** Look at given poses */
  async spots() {
    const g = await boot(); for (const [x, z, yaw, extra] of JSON.parse(process.env.SPOTS)) { await g.place({ x, z, yaw, ...(extra ?? {}) }); log('SPOT', { asked: [x, z, yaw], got: [g.last.x, g.last.z, g.last.yaw], y: g.last.y, ground: getTerrainHeightAndSurface(x, z), wall: g.last.wall, in: g.last.in }); g.want = `spot-${Math.round(x)}-${Math.round(z)}`; g.evidenceLeft = 9; await g.step(1); if (extra?.leave) { if (extra.drive) { await g.keys(extra.drive); for (let t = 0; t < 4; t += 0.25) await g.step(15); await g.keys([]); } log('BEFORE', await why(g)); log('LEAVE', { x, z, out: await canLeave(g, `spot ${x},${z}`, {}) }); } }
    await g.end('spots');
  },
  /** T3c */
  async wild() {
    const seed = Number(process.env.SEED ?? 1); const g = await boot(process.env.QUERY ?? ''); const rnd = seeded(seed * 7919); const test = `T3c seed ${seed}`; const w = watch(test);
    const c = sampleCircuitLoop(rnd() * TOTAL_CIRCUIT_LEN, -2); const env = { hour: seed % 3 === 0 ? 21 : 13, weather: ['sunny', 'rainy', 'snowy', 'sunny', 'windy', 'sunny'][seed % 6], mode: seed % 4 === 1 ? 'race' : 'pre-race' };
    await g.place({ x: c.x, z: c.z, yaw: c.yaw, ...env }); let until = 0, keys = [], stuck = 0, stuckAt = null, dist = 0, worstStuck = 0, resets = 0;
    for (let t = 0; t < 180; t += 0.1) {
      if (t >= until) { const r = rnd(); const go = r < 0.72 ? 'KeyW' : r < 0.86 ? 'KeyX' : r < 0.94 ? 'KeyS' : null; const st = rnd(); keys = [go, st < 0.33 ? 'KeyA' : st < 0.66 ? 'KeyD' : null, rnd() < 0.05 ? 'Space' : null].filter(Boolean); until = t + 0.4 + rnd() * 2.2; if (stuck > 3) keys = [rnd() < 0.6 ? 'KeyX' : 'KeyW', rnd() < 0.5 ? 'KeyA' : 'KeyD']; }
      await g.keys(keys); const a = g.last; const s = await g.step(6, Math.round(t * 10) % 3 === 0); w.see(g, s, { t }); dist += Math.hypot(s.x - a.x, s.z - a.z);
      stuck = s.v < 0.3 && (keys.includes('KeyW') || keys.includes('KeyX')) && !keys.includes('Space') ? stuck + 0.1 : s.v < 0.3 ? stuck : 0; if (stuck > worstStuck) { worstStuck = stuck; stuckAt = [s.x, s.z, s.yaw, t]; }
      if (stuck > 25) { const sunk = await g.ev(() => ({ plunge: window.__oamaruQa.harbourPlunge()?.phase ?? null, log: window.__oamaruQa.staticContactLog().slice(-2) })); log('STUCK', { why: await why(g), test, x: s.x, z: s.z, yaw: s.yaw, t, sunk, near: await near(g, 5), wall: s.wall }); await g.pic(`t3c-stuck-${seed}-${Math.round(t)}`); const n = sampleCircuitLoop(rnd() * TOTAL_CIRCUIT_LEN, -2); await g.place({ x: n.x, z: n.z, yaw: n.yaw, ...env }); stuck = 0; resets++; }
    }
    log('T3c', { test, env, dist, worstStuck, stuckAt, resets, ...w.sum() }); if (worstStuck > 10) miss(test, 'stuck over 10 s', { worstStuck, stuckAt });
    await g.end(test);
  },
  /** T4 */
  async tiles() {
    const g = await boot('&render=full'); const which = process.env.ROUTE ?? 'thames';
    const routes = { thames: [-105, -10, Math.PI, 130], thamesS: [-101, -145, 0, 130], harbour: [-90, 1, Math.PI / 2, 170], severn: [-152, -20, Math.PI, 110], wanbrow: [95, 190, Math.PI, 170], ridge: [80, 196, -Math.PI / 2, 200] };
    const [x, z, yaw, len] = routes[which]; const bad = [];
    for (const [hour, day, weather] of [[12, 45, 'sunny'], [20.5, 45, 'sunny']]) for (const cam of ['chase', 'cockpit']) {
      await g.place({ x, z, yaw, hour, day, weather, cam }); await g.step(20); await g.pic(`t4-${which}-${hour}-${cam}`);
      const max = await g.ev(async ([len]) => { const o = []; for (let f = 0; f <= len; f += 5) { window.__draw = true; const r = window.__oamaruQa.compareDrawBudget({ forwardM: f, pictures: false }); window.__draw = false; o.push([f, r.worstBlock, r.changed, r.worstAt[0], r.worstAt[1], r.triangles[0], r.triangles[1]]); await new Promise((k) => setTimeout(k, 0)); } return o; }, [len]);
      const top = max.slice().sort((a, b) => b[1] - a[1]).slice(0, 4); log('T4', { which, hour, cam, frames: max.length, top }); for (const m of max) if (m[1] > 60) bad.push([which, hour, cam, ...m]);
      if (top[0][1] > 60) { const p = await g.ev((f) => { window.__draw = true; const r = window.__oamaruQa.compareDrawBudget({ forwardM: f, pictures: true }); window.__draw = false; return r.pictures.map((q) => q.split(',')[1].length > 900000 ? null : q.split(',')[1]); }, top[0][0]); p.forEach((b, i) => { if (!b) return; const n = `t4-${which}-${hour}-${cam}-f${top[0][0]}-${i ? 'whole' : 'game'}`; console.log(`SHOT-BEGIN ${n}`); for (let j = 0; j < b.length; j += 8000) console.log(b.slice(j, j + 8000)); console.log(`SHOT-END ${n}`); }); }
    }
    for (let i = 0; i < 4; i++) { await g.place({ x: x + Math.sin(yaw) * len / 2, z: z + Math.cos(yaw) * len / 2, yaw: yaw + (i * Math.PI) / 2, hour: 12 }); await g.step(10); await g.pic(`t4-${which}-turn-${i}`, 480); }
    if (bad.length) miss(`T4 ${which}`, 'visible change against the whole scene', { n: bad.length, worst: bad.sort((a, b) => b[4] - a[4]).slice(0, 5) });
    await g.end(`T4 ${which}`);
  },
  /** T5a */
  async lap() {
    const g = await boot(); const v = { day: { hour: 14 }, night: { hour: 21.5 }, rain: { hour: 10, weather: 'rainy', day: 173 }, snow: { hour: 12, weather: 'snowy', day: 190 } }[process.env.VAR ?? 'day'];
    await lap(g, `T5a ${process.env.VAR}`, { ...v, picsAt: [30, 230, 420, 640, 860, 1040, 1120] }); await g.end(`T5a ${process.env.VAR}`);
  },
  /** T5b */
  async race() {
    const g = await boot(); await g.scenario('race-grid-go'); const test = `T5b ${process.env.STYLE ?? 'fair'}`; const w = watch(test); const pilot = makePilot(g, { mph: Number(process.env.MPH ?? (process.env.STYLE === 'rough' ? 32 : 24)), lane: -2.2 });
    const st = new Map(), long = new Map(), pile = { s: 0, now: 0 }; let still = 0, backs = 0, longest = { s: 0 }; const h0 = await g.ev(() => window.__oamaruQa.raceHealth()); let card = null, t = 0;
    for (; t < 420; t += 0.1) {
      const info = process.env.STYLE === 'rough' ? await rough(g, pilot) : await pilot(g.last, 0.1); const s = await g.step(6, Math.round(t * 10) % 3 === 0); w.see(g, s, { t });
      const cl = Math.round(t * 10) % 5 === 0 ? await g.ev(() => ({ c: window.__oamaruQa.railway().crossings.some((c) => c.closed), card: /Classification/i.test(document.body.innerText) })) : null; if (cl) g.closed = cl.c;
      const slow = []; for (const a of s.actors) { const q = a[4] < 0.2 && !g.closed ? (st.get(a[0]) ?? 0) + 0.1 : 0; st.set(a[0], q); if (q > (long.get(a[0])?.s ?? 0)) long.set(a[0], { s: q, x: a[1], z: a[2], t }); if (q > 1) slow.push(a); }
      const piled = slow.some((a) => slow.filter((b) => Math.hypot(a[1] - b[1], a[2] - b[2]) < 8).length >= 3); pile.now = piled ? pile.now + 0.1 : 0; if (pile.now > pile.s) { pile.s = pile.now; pile.at = slow.map((a) => [a[0], a[1], a[2]]); pile.t = t; }
      still = s.v < 0.3 ? still + 0.1 : 0; if (still > longest.s) longest = { s: still, x: s.x, z: s.z, t }; if (still > 25) { log('BACKOFF', { test, x: s.x, z: s.z, t, near: await near(g, 6), why: await why(g) }); g.want = `${test}-stuck-${Math.round(t)}`; g.evidenceLeft = 2; await canLeave(g, test, { t }); still = 0; if (++backs > 2) { log('GAVE UP', { why: await why(g) }); break; } }
      if ([8, 40, 90, 150].includes(Math.round(t * 10) / 10)) await g.pic(`${test}-${Math.round(t)}s`.replace(/ /g, '-')); if (cl?.card) { card = t; await g.keys([]); await g.screen(`${test}-card`.replace(/ /g, '-')); break; }
    }
    await g.keys([]); const h1 = await g.ev(() => window.__oamaruQa.raceHealth()); const rows = h1.map((e) => [e.id, e.progress - (h0.find((b) => b.id === e.id)?.progress ?? 0), e.speed]);
    log('T5b', { test, card, t, rows, longStops: [...long].filter(([, v]) => v.s > 15), pile, longest, ...w.sum() }); for (const [id, v] of long) if (v.s > 45) miss(test, 'rival stands over 45 s', { id, ...v }); if (pile.s > 30) miss(test, 'pile-up over 30 s', pile); if (card === null) miss(test, 'no finish card', { t, x: g.last.x, z: g.last.z });
    await g.end(test);
  },
  async programs() {
    const g = await boot(); await g.place({ x: -105, z: -26, yaw: Math.PI, hour: 9 }); await g.pic('programs');
    const p = await g.ev(() => window.__pt.renderer.info.programs.map((q) => [q.name, q.usedTimes, q.cacheKey.split(',').filter((t) => t.length < 40).join(',')])); for (const q of p) console.log('PT PROG ' + JSON.stringify(q)); await g.end('programs');
  },
  /** T5c */
  async quiet() {
    const g = await boot(); const [x, z, yaw, hour] = { thames: [-97.2, -60, 0, 10], crossing: [-97.2, -128, 0, 14], harbour: [-20, 6.4, -Math.PI / 2, 15], severn: [-158.5, -60, Math.PI, 13] }[process.env.SPOT ?? 'thames'];
    await g.place({ x, z, yaw, hour }); const mem = () => g.ev(() => { window.__draw = true; window.__oamaruQa.stepSim(1, 1 / 60); window.__draw = false; const i = window.__oamaruQa.renderInfo(); return { g: i.geometries, t: i.textures, p: i.programs, calls: i.drawCalls, tri: i.triangles }; });
    await g.step(60); const m0 = await mem(); const st = new Map(), long = new Map(); const test = `T5c ${process.env.SPOT}`; const w = watch(test); let pairs = new Map();
    for (let t = 0; t < 600; t += 0.25) {
      const s = await g.step(15, Math.round(t * 4) % 40 === 0); w.see(g, s, { t }); if (Math.round(t * 4) % 8 === 0) g.closed = await g.ev(() => window.__oamaruQa.railway().crossings.some((c) => c.closed));
      for (const a of s.actors) { const q = a[4] < 0.15 && !g.closed ? (st.get(a[0]) ?? 0) + 0.25 : 0; st.set(a[0], q); if (q > (long.get(a[0])?.s ?? 0)) long.set(a[0], { s: q, x: a[1], z: a[2], t }); }
      if (Math.round(t * 4) % 4 === 0) for (let i = 0; i < s.actors.length; i++) for (let j = i + 1; j < s.actors.length; j++) { const a = s.actors[i], b = s.actors[j]; const d = Math.hypot(a[1] - b[1], a[2] - b[2]); if (d < 1.2) { const k = `${a[0]}+${b[0]}`; pairs.set(k, { n: (pairs.get(k)?.n ?? 0) + 1, d, x: a[1], z: a[2], t }); } }
      if (t % 120 === 0) log('MEM', { t, ...(await mem()) });
      if (t === 120 || t === 480) await g.pic(`${test}-${t}`.replace(/ /g, '-'));
    }
    const m1 = await mem(); log('T5c', { test, m0, m1, long: [...long].filter(([, v]) => v.s > 40), overlaps: [...pairs], ...w.sum() }); for (const [id, v] of long) if (v.s > 90) miss(test, 'stands over 90 s', { id, ...v }); for (const k of ['g', 't']) if (m1[k] > m0[k] * 1.05) miss(test, 'grows', { k, from: m0[k], to: m1[k] });
    await g.end(test);
  },
  /** T6a: full lock at speed, off the throttle and on it */
  async tyres() {
    const g = await boot(); const rows = {};
    for (const [road, x, z, yaw] of [['harbour', -60, -1, Math.PI / 2], ['quay', 95, 20, 0], ['ridge', 40, 196, -Math.PI / 2]]) for (const weather of ['sunny', 'rainy', 'snowy']) for (const gas of [false, true]) for (const mph of [12, 25]) {
      await g.place({ x, z, yaw, mph, weather, day: weather === 'snowy' ? 190 : 45 }); await g.ev(() => window.__oamaruQa.staticContactLog(true)); await g.step(60 / 6 | 0);
      const v0 = g.last.v; let v = v0, up = 0, turned = 0, path = 0, touched = false, tt = 0; await g.keys(gas ? ['KeyD', 'KeyW'] : ['KeyD']);
      for (let t = 0; t < 3.0; t += 1 / 30) { const a = g.last; const s = await g.step(2); const l = await g.ev(() => window.__oamaruQa.staticContactLog().length + window.__oamaruQa.contactLog(true).length); if (l) { touched = true; break; } if (t > 0.4) { up += Math.max(0, s.v - v); turned += Math.abs(wrap(s.yaw - a.yaw)); path += Math.hypot(s.x - a.x, s.z - a.z); } v = s.v; tt = t; }
      await g.keys([]); const radius = path / Math.max(1e-3, turned); rows[`${road} ${weather} ${gas ? 'gas' : 'coast'} ${mph}`] = { v0, v, up, radius, tt, touched, surf: g.last.surf };
      if (!gas && up > 0.05) miss('T6a', 'speed rises off the throttle', { road, weather, mph, up });
    }
    for (const [k, r] of Object.entries(rows)) log('T6a', { k, ...r });
    for (const road of ['harbour', 'quay', 'ridge']) { const r = (w) => rows[`${road} ${w} coast 25`].radius; if (!(r('rainy') > r('sunny') * 1.05 && r('snowy') > r('rainy') * 1.05)) miss('T6a', 'grip does not widen the turn', { road, dry: r('sunny'), wet: r('rainy'), snow: r('snowy') }); }
    await g.end('T6a');
  },
  /** T6b */
  async memorial() {
    const { TROOPERS_MEMORIAL: M } = await import('../../src/sim/troopersMemorial.ts'); const g = await boot(); const h = getTerrainHeightAndSurface(M.x, M.z).height;
    await g.place({ x: -100, z: -118, yaw: Math.PI, hour: 13 }); await g.look('mem-south', [M.x + 5, h + 2, M.z + 16], [M.x, h + 4, M.z], 45); await g.look('mem-near', [M.x - 5, h + 1.6, M.z + 6], [M.x, h + 1.6, M.z], 50); await g.look('mem-foot', [M.x + 4, h + 0.7, M.z + 4], [M.x + 1.5, h + 0.2, M.z + 1.5], 50);
    for (const [name, x, z, yaw] of [['going S, left', -99.8, -148, 0], ['going S, right', -108.2, -148, 0], ['going N, left', -108.2, -116, Math.PI], ['going N, right', -99.8, -116, Math.PI]]) for (const mph of [12, 24]) {
      const test = `T6b ${name} ${mph}`; await g.place({ x, z, yaw, mph }); await g.ev(() => window.__oamaruQa.staticContactLog(true)); const w = watch(test);
      for (let t = 0; t < 4 && Math.abs(g.last.z - z) < 28; t += 0.1) { await g.keys(g.last.v < mph * MPH ? ['KeyW'] : []); w.see(g, await g.step(6, true), { t }); }
      const st = await g.ev(() => window.__oamaruQa.staticContactLog()); log('T6b pass', { test, went: g.last.z - z, x: g.last.x, st, ...w.sum() }); if (st.length || Math.abs(g.last.z - z) < 20) miss(test, 'cannot pass beside it', { st, z: g.last.z });
    }
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7]]) for (const mph of [10, 25]) {
      const n = Math.hypot(dx, dz), back = Math.abs(dx) > 0.9 ? 6.5 : 10; const test = `T6b into ${dx},${dz} ${mph}`; const x = M.x - (dx / n) * back, z = M.z - (dz / n) * back; const p = await g.place({ x, z, yaw: Math.atan2(dx, dz), mph }); if (Math.max(p.wall.depth, p.inMax) > 0.05) { log('NOTE', { test, note: 'no run up', wall: p.wall }); continue; }
      const w = watch(test); await g.keys(['KeyW']); for (let t = 0; t < 4; t += 0.1) w.see(g, await g.step(6, true), { t }); const end = [g.last.x - M.x, g.last.z - M.z, g.last.v]; if (mph === 25) { g.want = test.replace(/[^a-z0-9]+/gi, '-'); await g.step(1); } const out = await canLeave(g, test, {}); log('T6b into', { test, end, ...w.sum(), out });
    }
    await g.end('T6b');
  },
  /** T6e: carts, horses, people and sheep: pictures near and far, feet against the ground, and a run into the back of each cart */
  async figures() {
    const g = await boot(); const only = process.env.WHAT ?? 'carts';
    const at = (x, z) => getTerrainHeightAndSurface(x, z).height;
    if (only === 'carts') {
      await g.place({ x: 80, z: -1.6, yaw: Math.PI / 2, hour: 11 }); await g.step(240);
      const ids = g.last.actors.filter((a) => /dray/.test(a[0])).map((a) => a[0]); log('T6e carts', { ids });
      for (const id of ids) {
        await g.place({ x: 80, z: -1.6, yaw: Math.PI / 2, hour: 11 }); await g.step(200); const a = () => g.last.actors.find((q) => q[0] === id);
        for (const [name, side, up, ahead, fov] of [['side', 5.5, 1.7, 0, 42], ['front', 3.2, 1.6, 6.5, 40], ['back', -2.6, 1.8, -6, 42], ['far20', 9, 2, -18, 25], ['legs', 3.2, 0.7, 2.2, 38]]) { await g.step(20); const [, x, z, yaw] = a(); const h = at(x, z); await g.look(`${id}-${name}`, [x + Math.cos(yaw) * side + Math.sin(yaw) * ahead, h + up, z - Math.sin(yaw) * side + Math.cos(yaw) * ahead], [x + Math.sin(yaw) * (name === 'legs' ? 1.8 : 0.4), h + (name === 'legs' ? 0.7 : 1.0), z + Math.cos(yaw) * (name === 'legs' ? 1.8 : 0.4)], fov); }
        for (const mph of [12, 22]) for (const from of ['behind', 'side']) {
          await g.place({ x: 80, z: -1.6, yaw: Math.PI / 2, hour: 11 }); await g.step(200); const [, x, z, yaw] = a(); const y2 = from === 'behind' ? yaw : yaw + Math.PI / 2; const d = from === 'behind' ? 8 : 6; const px = x - Math.sin(y2) * d, pz = z - Math.cos(y2) * d;
          const v = mph * MPH; await g.ev(([x, y, z, yaw, v]) => { const s = window.__pt.state(); Object.assign(s, { x, y, z, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v, speedMps: v, forwardSpeedMps: v, yawRate: 0, steerAngle: 0, gear: 'HIGH', handbrakePos: 0 }); }, [px, at(px, pz), pz, y2, v]); await g.ev(() => window.__scan()); g.last = await g.ev(() => window.__look(true)); g.prevActors = null;
          const test = `T6e ${id} ${from} ${mph}`; if (Math.max(g.last.wall.depth, g.last.inMax) > 0.05) { log('NOTE', { test, note: 'no clear run' }); continue; } const w = watch(test); await g.keys(['KeyW']); let slow = null, vm = v; for (let t = 0; t < 3; t += 0.1) { const s = await g.step(6, true); w.see(g, s, { t }); if (slow === null && s.v < vm - 0.8) { slow = { t, v: s.v, dx: a()[1] - s.x, dz: a()[2] - s.z, yaw: a()[3] }; await g.look(`${id}-${from}-${mph}-hit`, [s.x + 5, s.y + 4, s.z + 5], [s.x, s.y + 0.8, s.z], 45, 560); } vm = Math.max(vm, s.v); } await g.keys([]); const s2 = a(); const out = await canLeave(g, test, {}); await g.step(600); log('T6e hit', { test, slow, ...w.sum(), cart: s2, later: a(), out });
        }
      }
    }
    if (only === 'people') {
      const seen = new Set(); let n = 0; const low = [];
      for (const [x, z, yaw, hour] of [[-20, -1.6, Math.PI / 2, 11], [-105, -60, Math.PI, 15], [-97.2, -110, 0, 12], [40, -1.6, Math.PI / 2, 9]]) {
        await g.place({ x, z, yaw, hour }); await g.step(150);
        const list = await g.ev(([x, z]) => window.__oamaruQa.peoplePoints().filter((p) => Math.hypot(p.x - x, p.z - z) < 45).map((p) => ({ id: p.id, x: p.x, z: p.z, yaw: p.yaw ?? null })), [x, z]);
        for (const p of list) { if (seen.has(p.id) || n > 26) continue; seen.add(p.id); n++; const q = (await g.ev((id) => window.__oamaruQa.peoplePoints().filter((r) => r.id === id).map((r) => [r.x, r.z]), p.id))[0]; const h = at(q[0], q[1]); const s = n % 2 ? 1 : -1; await g.look(`person-${n}-${p.id}`.replace(/[^a-z0-9]+/gi, '-'), [q[0] + 2.4 * s, h + 1.5, q[1] + (Math.abs(q[1]) < 12 ? -Math.sign(q[1]) * 2.6 : 2.2)], [q[0], h + 0.9, q[1]], 42, 360); }
        await g.look(`street-${Math.round(x)}`, [x - Math.sin(yaw) * 6, at(x, z) + 2.2, z - Math.cos(yaw) * 6], [x + Math.sin(yaw) * 20, at(x, z) + 1, z + Math.cos(yaw) * 20], 55, 960);
      }
      log('T6e people', { n });
    }
    if (only === 'sheep') {
      await g.place({ x: 35, z: 128, yaw: -Math.PI / 2, hour: 13 }); await g.step(400); await g.page.waitForTimeout(1500); await g.step(60);
      const sh = await g.ev(() => window.__pt.traffic.getObstacles().filter((o) => /sheep|ewe/.test(`${o.actorType} ${o.id ?? ''}`)).map((o) => [o.x, o.z])); log('T6e sheep', { n: sh.length, sh }); let i = 0;
      for (const [x, z] of sh.slice(0, 8)) { const h = at(x, z); await g.look(`sheep-${i++}`, [x + 2.6, h + 1.1, z + 1.8], [x, h + 0.45, z], 40, 420); }
      const w = watch('T6e sheep'); await g.keys(['KeyW']); for (let t = 0; t < 8; t += 0.1) { w.see(g, await g.step(6, true), { t }); if ([2, 4, 6].includes(Math.round(t * 10) / 10)) await g.pic(`sheep-drive-${Math.round(t)}`); } await g.keys([]); log('T6e sheep drive', w.sum());
    }
    // Feet, wheels and hooves against the ground, everybody in view range, on level ground only
    const feet = await g.ev(() => { const { THREE, traffic, ground } = window.__pt; const s = window.__pt.state(); const out = []; const b = new THREE.Box3(); traffic.group.updateMatrixWorld(true); const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      for (const c of traffic.group.children) { if (!shown(c) || Math.hypot(c.position.x - s.x, c.position.z - s.z) > 60 || c.isInstancedMesh) continue; b.setFromObject(c, true); if (b.isEmpty()) continue; const w = b.max.x - b.min.x, l = b.max.z - b.min.z; if (w > 7 || l > 7) continue; const g = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z], [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]].map((q) => ground(q[0], q[1])); if (Math.max(...g) - Math.min(...g) > 0.02) continue; out.push([c.name || c.userData?.kind || c.type, b.min.y - g[4], c.position.x, c.position.z, b.max.y - b.min.y]); } return out; });
    const off = feet.filter((f) => Math.abs(f[1]) > 0.03).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); log('T6e feet', { what: only, measured: feet.length, off: off.length, worst: off.slice(0, 14) });
    await g.end(`T6e ${only}`);
  },
  /** T7 */
  async house() {
    const g = await boot(); await g.scenario('race-grid-go'); await g.keys(['KeyW']); for (let i = 0; i < 30; i++) await g.step(10); await g.keys([]);
    const rt = await g.ev(async () => { const q = window.__oamaruQa; const a = q.captureState(); q.stepSim(60, 1 / 60); await q.loadScenario(a); q.stepSim(0); const d = q.diffState(a); return { same: d.same, n: d.diffs.length, first: d.diffs.slice(0, 12) }; }); log('T7 save', rt); if (!rt.same) miss('T7', 'restored state differs', rt);
    for (const k of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) { await g.page.keyboard.press(k); await g.step(20); await g.pic(`t7-${k}`, 480); }
    await g.page.keyboard.press('Escape'); await g.page.waitForTimeout(400); const p1 = await g.ev(() => window.__oamaruQa.snapshot().paused); await g.page.keyboard.press('Escape'); await g.page.waitForTimeout(400); const p2 = await g.ev(() => window.__oamaruQa.snapshot().paused); log('T7 pause', { p1, p2 }); if (!p1 || p2) miss('T7', 'pause', { p1, p2 });
    await g.place({ x: -112, z: -60, yaw: 1 }); await g.keys(['KeyR']); for (let i = 0; i < 20; i++) await g.step(10); await g.keys([]); await g.step(10, true); log('T7 reset', { x: g.last.x, z: g.last.z, wall: g.last.wall, in: g.last.in }); if (Math.max(g.last.wall?.depth ?? 0, g.last.inMax) > 0.05) miss('T7', 'reset puts the car inside something', g.last);
    await g.end('T7'); const m = await boot('', { width: 390, height: 844 }); await m.place({ x: -20, z: -1.6, yaw: Math.PI / 2, hud: true }); await m.step(20); await m.screen('t7-phone'); await m.end('T7 phone');
    const b = await boot('&contacts=builtin'); if (b.engine !== 'builtin') miss('T3d', 'engine', { e: b.engine }); await b.place({ x: -60, z: -1.6, yaw: Math.PI / 2 }); await b.keys(['KeyW']); for (let i = 0; i < 60; i++) await b.step(10, true); log('T3d', { x: b.last.x, v: b.last.v }); await b.end('T3d');
  },
};
/** Rough style: aims at the nearest rival ahead when one is within 14 m. */
async function rough(g, pilot) {
  const s = g.last; const info = await pilot(s, 0.1); let best = null;
  for (const a of s.actors) { const dx = a[1] - s.x, dz = a[2] - s.z, d = Math.hypot(dx, dz), e = wrap(Math.atan2(dx, dz) - s.yaw); if (d < 14 && Math.abs(e) < 0.6 && (!best || d < best.d)) best = { d, e }; }
  if (best) { const k = ['KeyW']; if (Math.abs(best.e) > 0.05) k.push(best.e > 0 ? 'KeyA' : 'KeyD'); await g.keys(k); }
  return info;
}
const name = process.env.CASE; const t0 = Date.now();
try { await cases[name](); } catch (e) { log('CRASH', { name, e: String(e.stack ?? e).slice(0, 900) }); process.exitCode = 1; }
log('DONE', { name, seconds: (Date.now() - t0) / 1000, misses: misses() });
process.exit(process.exitCode ?? 0);
