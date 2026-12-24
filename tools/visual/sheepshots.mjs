// C-145: reference pictures of the paddock sheep, near and at driving distance, calm and bolting, and the Race's ewe,
// each from a fixed place so that two versions of the game can be laid side by side. Also prints what the animals cost
// in the driving view (triangles / draw calls, shadows included).
//
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173 node tools/visual/sheepshots.mjs
//
// SHEEPSHOTS_OUT (default sheepshots-output/). SHEEPSHOTS_LOG=1 prints each picture as base64 JPEG between
// SHOT-BEGIN/SHOT-END lines, as tests/smoke.mjs does.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.SHEEPSHOTS_OUT ?? 'sheepshots-output';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });

// The model arrives and is prepared between frames, which are slow here.
const t0 = Date.now();
await page.waitForFunction(() => window.__oamaruQa.sheep().length === 12 && window.__oamaruQa.sheep().every((s) => s.model), null, { timeout: 180_000 });
console.log(`models in place ${((Date.now() - t0) / 1000).toFixed(1)} s after the game was ready`);

const save = (name, url) => {
  const b64 = url.split(',')[1];
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(b64, 'base64'));
  if (!process.env.SHEEPSHOTS_LOG) return;
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
};
/** From `eye` [x, z, height] towards `at` [x, z, height]. */
const shoot = async (name, eye, at, fov = 50) => {
  const dx = at[0] - eye[0];
  const dz = at[1] - eye[1];
  const spec = { x: eye[0], z: eye[1], height: eye[2], yaw: Math.atan2(dx, dz), pitch: Math.atan2(at[2] - eye[2], Math.hypot(dx, dz)), fov };
  const r = await page.evaluate((s) => window.__oamaruQa.pictureFrom(s), spec);
  console.log(`${name}: ${r.triangles} triangles, ${r.calls} calls`);
  save(name, r.picture);
};
const step = (n) => page.evaluate((k) => window.__oamaruQa.stepSim(k, 1 / 60), n);
const load = async (state) => {
  const ok = await page.evaluate(async (s) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    for (const key of Object.keys(s)) Object.assign(st[key], s[key]);
    const r = await q.loadScenario(st);
    return r && (r.ok ?? true);
  }, state);
  if (!ok) errors.push('loadScenario refused the state');
  await page.waitForTimeout(4000);
};
const PADDOCK = {
  car: { x: 35, z: 118, yaw: -Math.PI / 2, speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 },
  date: { dayOfYear: 45 },
  light: { timePreset: 'day', timeHour: 10.5 },
  weather: { weather: 'sunny', autoWeather: false },
  mode: { trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' },
  view: { cameraMode: 'cockpit', showHUD: false },
};

await load(PADDOCK);
await step(120);
await shoot('1-paddock-near', [21.5, 104, 1.5], [18, 98.5, 0.4]);
await shoot('2-ram-close', [15.4, 104.0, 1.0], [13, 102, 0.55], 40);
await shoot('3-ewe-close', [17.6, 101.2, 1.0], [20, 100, 0.5], 40);
await shoot('4-headland', [14, 121, 1.6], [7, 129.5, 0.4]);
await shoot('5-paddock-20m', [30, 116, 1.6], [18, 99, 0.6]);
save('6-driving-view', `x,${(await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')}`);
await shoot('7-summit-from-road', [-6, 192, 1.6], [-7, 174, 0.6]);
const cost = await page.evaluate(() => window.__oamaruQa.renderBreakdown().kinds.map((k) => `${k.key} ${k.triangles + k.shadowTriangles}/${k.calls + k.shadowCalls}`));
console.log(`driving view, triangles/calls by kind: ${cost.join(', ')}`);
console.log(`sheep: ${JSON.stringify(await page.evaluate(() => window.__oamaruQa.sheep?.() ?? null))}`);

await page.keyboard.down('KeyW');
await step(200);
for (const k of [0, 1, 2]) {
  await step(6);
  await shoot(`8-bolting-${k}`, [12, 80, 1.6], [9, 90, 0.5]);
}
const running = await page.evaluate(() => window.__oamaruQa.sheep?.() ?? null);
if (running) {
  const s = running.find((x) => x.pose === 'gallop');
  if (s) await shoot('9-gallop-close', [s.x + Math.cos(s.yaw) * 3.2, s.z - Math.sin(s.yaw) * 3.2, 0.9], [s.x, s.z, 0.45], 40);
}
await page.keyboard.up('KeyW');

await page.evaluate(() => window.__oamaruQa.loadScenario('race-grid-go'));
await page.waitForTimeout(3000);
const ewe = await page.evaluate(() => window.__oamaruQa.sheep?.()[11] ?? null);
console.log(`race ewe: ${JSON.stringify(ewe)}`);
const at = ewe ?? { x: -59.4, z: 1.55 };
await shoot('10-race-ewe', [at.x + 1.6, at.z + 2.6, 1.1], [at.x, at.z, 0.5], 40);

await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
