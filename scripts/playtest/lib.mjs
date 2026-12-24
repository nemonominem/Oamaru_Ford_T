// Playtest harness: boots the built game, holds its live loop, drives it with real key presses and judges the drawn scene.
import { chromium } from 'playwright';
import { sampleCircuitLoop, projectToCircuitLoop, TOTAL_CIRCUIT_LEN } from '../../src/sim/circuitPath.ts';
import { getTerrainHeightAndSurface } from "../../src/sim/terrain.ts";
import { ROAD_ISLANDS } from '../../src/sim/roadIslands.ts';
export { getTerrainHeightAndSurface };
export { sampleCircuitLoop, projectToCircuitLoop, TOTAL_CIRCUIT_LEN };

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
export const MPH = 0.44704;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
export const log = (kind, o) => console.log(`PT ${kind} ${JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))}`);
let missCount = 0;
export const miss = (test, limit, o) => { missCount++; log('MISS', { test, limit, ...o }); };
export const misses = () => missCount;

export async function boot(query = '', viewport = { width: 960, height: 600 }) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`page: ${String(e).slice(0, 400)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 400)}`); });
  await page.goto(`${BASE_URL}/?qa=1${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario && window.__pt, null, { timeout: 120_000 });
  const engine = await page.evaluate(() => window.__oamaruQa.contactEngine());
  await page.evaluate(() => {
    window.__ptHold = true;
    const { THREE, renderer, modelT, world, traffic, state, railway } = window.__pt;
    const draw = renderer.render.bind(renderer);
    window.__draw = false;
    renderer.render = (s, c) => { if (window.__draw) draw(s, c); };
    const q = window.__oamaruQa;
    const solid = (m) => {
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!x) continue;
        if ((x.transparent && x.opacity < 0.95) || x.depthWrite === false || x.blending === THREE.AdditiveBlending) return false;
      }
      return true;
    };
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const path = (o) => { const p = []; for (; o && o !== world.group; o = o.parent) p.push(o.name || o.type); return p.reverse().slice(0, 4).join('/'); };
    let cand = [];
    window.__scan = () => {
      cand = [];
      world.group.updateMatrixWorld(true);
      world.group.traverse((o) => {
        if (!o.isMesh || !o.geometry?.attributes?.position || !solid(o)) return;
        const b = new THREE.Box3();
        if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); b.copy(o.boundingBox); }
        else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); }
        b.applyMatrix4(o.matrixWorld);
        if (b.max.y - b.min.y < 0.2) return;
        cand.push({ o, b });
      });
      window.__fp = q.carIntrusionAudit(0.05).carFootprint;
      return { candidates: cand.length, fp: window.__fp };
    };
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
    const near = (x, z, r) => cand.filter(({ o, b }) => b.min.x < x + r && b.max.x > x - r && b.min.z < z + r && b.max.z > z - r && shown(o)).map((c) => c.o);
    window.__cast = (x, y, z, dx, dz, far, r = far) => {
      ray.set(v.set(x, y, z), d.set(dx, 0, dz).normalize());
      ray.far = far;
      const h = ray.intersectObjects(near(x, z, r), false)[0];
      if (!h) return null;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      return { dist: h.distance, x: h.point.x, z: h.point.z, nx: n.x, ny: n.y, nz: n.z, what: path(h.object) };
    };
    /** Deepest solid world mesh inside the car's drawn outline, seen from the middle of the car. */
    window.__wall = () => {
      const s = state();
      const list = near(s.x, s.z, 3);
      if (!list.length) return { depth: 0 };
      modelT.root.updateMatrixWorld(true);
      const m = modelT.root.matrixWorld;
      const f = window.__fp;
      let best = { depth: 0 };
      for (const h of [0.6, 1.0]) for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
        const lim = Math.min(dx > 0 ? f.maxX / dx : dx < 0 ? f.minX / dx : 1e9, dz > 0 ? f.maxZ / dz : dz < 0 ? f.minZ / dz : 1e9);
        v.set(0, h, 0).applyMatrix4(m);
        e.set(dx, h, dz).applyMatrix4(m).sub(v).normalize();
        ray.set(v, e); ray.far = lim;
        const hit = ray.intersectObjects(list, false)[0];
        if (hit && lim - hit.distance > best.depth) { const c = cand.find((q) => q.o === hit.object).b; best = { depth: lim - hit.distance, what: path(hit.object), lx: dx, lz: dz, h, info: { px: hit.point.x, py: hit.point.y, pz: hit.point.z, size: [c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z], geo: hit.object.geometry.type, inst: hit.object.isInstancedMesh ? hit.instanceId : null, y0: c.min.y } }; }
      }
      return best;
    };
    window.__look = (deep) => {
      const s = state();
      const out = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, v: s.speedMps, fwd: s.forwardSpeedMps, lap: s.lapCount, sector: s.nextSector, surf: s.currentSurface, roll: s.roll, pitch: s.pitch,
        actors: traffic.getDynamicDebugStates().map((a) => [a.id, a.x, a.z, a.yaw, a.speed]) };
      if (deep) {
        const a = q.carIntrusionAudit(0.05);
        out.wall = window.__wall();
        a.intrusions = a.intrusions.filter((i) => i.root !== 'passengers'); out.in = a.intrusions.slice(0, 3).map((i) => ({ what: `${i.root}:${i.path}`.slice(-90), d: i.depthM, lx: i.localX, lz: i.localZ, h: i.heightM }));
        out.inMax = a.intrusions.reduce((m, i) => Math.max(m, i.depthM), 0);
      }
      return out;
    };
    window.__go = (n, deep) => {
      const t = performance.now();
      q.stepSim(n, 1 / 60);
      const ms = (performance.now() - t) / n;
      return { ...window.__look(deep), ms };
    };
    window.__pic = (w = 720) => {
      window.__draw = true;
      q.stepSim(1, 1 / 60);
      window.__draw = false;
      const c = document.createElement('canvas');
      const g = renderer.domElement;
      c.width = w; c.height = Math.round((w * g.height) / g.width);
      c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.62).split(',')[1];
    };
    /** Two looks at the car as it stands, without moving time: high from the left front, and low from the right rear. */
    window.__evidence = () => {
      const { camera, scene } = window.__pt; const s = state(); const c = camera.clone(); c.fov = 50; c.aspect = 1; c.updateProjectionMatrix(); c.clearViewOffset?.();
      const g = renderer.domElement, out = document.createElement('canvas'); out.width = 1000; out.height = 500; const x = out.getContext('2d');
      const views = [[4, 5.5, 5], [-3.5, 2.2, -5]];
      modelT.root.updateMatrixWorld(true);
      views.forEach(([ex, ey, ez], i) => {
        c.position.set(ex, ey, ez).applyMatrix4(modelT.root.matrixWorld); c.lookAt(s.x, s.y + 0.8, s.z); c.updateMatrixWorld(true);
        c.aspect = g.width / g.height; c.updateProjectionMatrix(); draw(scene, c);
        const side = Math.min(g.width, g.height); x.drawImage(g, (g.width - side) / 2, (g.height - side) / 2, side, side, i * 500, 0, 500, 500);
      });
      return out.toDataURL('image/jpeg', 0.62).split(',')[1];
    };
    window.__trains = () => railway.vehicles();
  });
  await page.evaluate(() => { window.__homeProps = window.__oamaruQa.contactCapture(); });
  const g = new Game(browser, page, errors, engine);
  return g;
}

export class Game {
  constructor(browser, page, errors, engine) {
    Object.assign(this, { browser, page, errors, engine, held: new Set(), ms: [], last: null, want: null, evidenceLeft: 8 });
  }
  ev(fn, a) { return this.page.evaluate(fn, a); }
  async scenario(id) {
    await this.keys([]);
    const r = await this.ev((i) => window.__oamaruQa.loadScenario(i), id);
    if (r?.ok === false) throw new Error(`${id}: ${r.error}`);
    await this.settle();
  }
  async settle() {
    await this.ev(() => { window.__oamaruQa.stepSim(2, 1 / 60); return window.__scan(); });
    this.last = await this.ev(() => window.__look(true));
    this.prevActors = null;
  }
  /** Put the car anywhere, any hour, day, weather and mode. */
  async place({ x, z, yaw = 0, mph = 0, hour = 14, day = 45, weather = 'sunny', mode = 'pre-race', cam = 'chase', base = 'criterion-wall', hud = false, lamps = null }) {
    await this.keys([]);
    const r = await this.ev(async (p) => {
      const q = window.__oamaruQa;
      await q.loadScenario(p.base);
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { x: p.x, z: p.z, yaw: p.yaw, speedMps: p.mph * 0.44704, forwardSpeedMps: p.mph * 0.44704, vx: Math.sin(p.yaw) * p.mph * 0.44704, vz: Math.cos(p.yaw) * p.mph * 0.44704,
        gear: p.mph ? 'HIGH' : 'N', handbrakePos: p.mph ? 0 : 0.5, ignitionOn: true, engineRunning: true, rpm: 700, yawRate: 0, steerAngle: 0, lapCount: 1, nextSector: 1 });
      st.car.y = p.y;
      delete st.world.contacts; // props go home as the game sends them home
      Object.assign(st.date, { dayOfYear: p.day });
      Object.assign(st.light, { timePreset: 'day', timeHour: p.hour, carLampsLit: p.lamps });
      Object.assign(st.weather, { weather: p.weather, autoWeather: false });
      Object.assign(st.view, { cameraMode: p.cam, showHUD: p.hud });
      st.mode = { ...st.mode, trialMode: p.mode, startShieldOpen: false, hasStartedOnce: true, racePhase: p.mode === 'race' ? 'racing' : 'idle' };
      const done = await q.loadScenario(st); return done;
    }, { x, z, y: getTerrainHeightAndSurface(x, z).height, yaw, mph, hour, day, weather, mode, cam, base, hud, lamps });
    if (r?.ok === false) throw new Error(`place: ${r.error}`);
    await this.page.waitForTimeout(30);
    await this.settle();
    return this.last;
  }
  async keys(list) {
    const want = new Set(list);
    for (const k of this.held) if (!want.has(k)) { await this.page.keyboard.up(k); this.held.delete(k); }
    for (const k of want) if (!this.held.has(k)) { await this.page.keyboard.down(k); this.held.add(k); }
  }
  async step(n = 6, deep = false) {
    const prev = this.last;
    const s = await this.ev(([a, b]) => window.__go(a, b), [n, deep]);
    this.ms.push(s.ms);
    if (this.want && this.evidenceLeft-- > 0) { const n = this.want; this.want = null; const b = await this.ev(() => window.__evidence()); console.log(`SHOT-BEGIN ${n}`); for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000)); console.log(`SHOT-END ${n}`); }
    s.dt = n / 60;
    this.jumps = [];
    if (this.prevActors) for (const a of s.actors) {
      const b = this.prevActors.get(a[0]);
      if (!b) continue;
      const moved = Math.hypot(a[1] - b[1], a[2] - b[2]);
      if (moved > Math.max(a[4], b[4], 0) * s.dt * 1.3 + 1.0) this.jumps.push({ id: a[0], moved, speed: a[4], x: a[1], z: a[2], yaw: a[3], from: b.slice(1) });
      if (![a[1], a[2], a[3], a[4]].every(Number.isFinite)) this.jumps.push({ id: a[0], nan: true });
      if (a[4] > 20) this.jumps.push({ id: a[0], speed: a[4], tooFast: true });
    }
    this.prevActors = new Map(s.actors.map((a) => [a[0], a]));
    if (prev && Math.hypot(s.x - prev.x, s.z - prev.z) > Math.max(s.v, prev.v) * s.dt * 1.3 + 0.6) this.jumps.push({ id: 'PLAYER', moved: Math.hypot(s.x - prev.x, s.z - prev.z), speed: s.v, x: s.x, z: s.z });
    this.last = s;
    return s;
  }
  async pic(name, w) {
    const b = await this.ev((x) => window.__pic(x), w);
    console.log(`SHOT-BEGIN ${name}`);
    for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000));
    console.log(`SHOT-END ${name}`);
  }
  /** A picture from any place in the world, without moving time. */
  async look(name, eye, at, fov = 40, w = 640) {
    const b = await this.ev(([e, a, f, w]) => {
      const { camera, scene, renderer } = window.__pt; const c = camera.clone(); c.fov = f; c.clearViewOffset?.(); c.updateProjectionMatrix(); c.position.set(...e); c.lookAt(...a); c.updateMatrixWorld(true);
      window.__draw = true; renderer.render(scene, c); window.__draw = false; const gl = renderer.domElement, o = document.createElement('canvas'); o.width = w; o.height = Math.round((w * gl.height) / gl.width); o.getContext('2d').drawImage(gl, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.68).split(',')[1];
    }, [eye, at, fov, w]);
    console.log(`SHOT-BEGIN ${name}`); for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000)); console.log(`SHOT-END ${name}`);
  }
  async screen(name) {
    await this.ev(() => { window.__draw = true; window.__oamaruQa.stepSim(1, 1 / 60); });
    const b = (await this.page.screenshot({ type: 'jpeg', quality: 60, timeout: 90_000 })).toString('base64');
    await this.ev(() => { window.__draw = false; });
    console.log(`SHOT-BEGIN ${name}`);
    for (let i = 0; i < b.length; i += 8000) console.log(b.slice(i, i + 8000));
    console.log(`SHOT-END ${name}`);
  }
  cost() {
    const a = this.ms.slice(10).sort((p, q) => p - q);
    const at = (f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
    return { samples: a.length, median: at(0.5), p99: at(0.99), max: a.at(-1) };
  }
  async end(test) {
    const c = this.cost();
    log('END', { test, engine: this.engine, errors: this.errors.length, cost: c, misses: missCount });
    if (this.errors.length) miss(test, 'E1', { errors: [...new Set(this.errors)].slice(0, 6) });
    if (c.samples > 50 && (c.median > 6 || c.p99 > 16 || c.max > 50)) miss(test, 'E6', c);
    await this.browser.close();
  }
}

/** Drives like a careful person: keeps left, follows the circuit, passes what stands in the way, brakes for the rest. */
export function makePilot(g, { mph = 18, lane = -2.2, sign = 1 } = {}) {
  let curLane = lane;
  let blockedFor = 0;
  return async (s, dt) => {
    const p = projectToCircuitLoop(s.x, s.z);
    const obs = await g.ev(() => window.__pt.traffic.getObstacles().map((o) => [o.x, o.z, o.radius, o.kind, o.vx ?? 0, o.vz ?? 0]).concat(window.__trains().map((t) => [t.x, t.z, 3, 'train', t.vx, t.vz])));
    for (const i of ROAD_ISLANDS) obs.push([i.x, i.z, i.half, 'island', 0, 0]);
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const clear = (l) => {
      let free = 60;
      for (const o of obs) {
        const q = projectToCircuitLoop(o[0], o[1]);
        const c = sampleCircuitLoop(q.dist, 0);
        if (Math.hypot(c.x - o[0], c.z - o[1]) > 9) continue;
        let ahead = ((q.dist - p.dist) % TOTAL_CIRCUIT_LEN + TOTAL_CIRCUIT_LEN) % TOTAL_CIRCUIT_LEN;
        if (ahead > 60) continue;
        if (Math.abs(q.laneOffset - l) < 1.0 + Math.min(1.6, o[2]) && ahead > 1) free = Math.min(free, ahead - 2 - o[2]);
      }
      return free;
    };
    const isl = ROAD_ISLANDS.some((i) => { const q = projectToCircuitLoop(i.x, i.z); const a = ((q.dist - p.dist) % TOTAL_CIRCUIT_LEN + TOTAL_CIRCUIT_LEN) % TOTAL_CIRCUIT_LEN; return a < 40 || a > TOTAL_CIRCUIT_LEN - 5; });
    const need = 6 + s.v * 1.6;
    const own = clear(lane);
    if (isl) curLane = clear(-4.6) >= clear(4.6) - 6 ? -4.6 : 4.6;
    else if (own > need + 6) curLane = lane;
    else {
      const best = [lane, 0, -lane, -4.6].map((l) => [l, clear(l)]).sort((a, b) => b[1] - a[1])[0];
      if (best[1] > clear(curLane) + 4) curLane = best[0];
    }
    const room = clear(curLane);
    const ahead = 5 + s.v * 0.8;
    const t = sampleCircuitLoop(p.dist + ahead, curLane);
    const bend = Math.abs(wrap(sampleCircuitLoop(p.dist + 10 + s.v * 1.2, 0).yaw - p.yaw));
    const err = wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.yaw);
    let want = mph * MPH;
    if (bend > 0.3) want = Math.min(want, 9 * MPH);
    want = Math.min(want, Math.max(0, (room - 2.5) * 0.55));
    const keys = [];
    if (Math.abs(err) > 0.05) keys.push(err * sign > 0 ? 'KeyA' : 'KeyD');
    if (s.v < want - 0.3) keys.push('KeyW');
    else if (s.v > want + 1.0) keys.push('KeyS');
    blockedFor = s.v < 0.3 ? blockedFor + dt : 0;
    await g.keys(keys);
    return { room, lane: curLane, blockedFor, err };
  };
}
