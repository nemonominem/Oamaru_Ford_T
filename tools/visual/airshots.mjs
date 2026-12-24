// Road dust (C-120) and chimney smoke (C-113): the same places and moments every run, for before/after pictures.
// The driving views hold W in the real game for a few seconds first, so the plume is the one the player makes.
//
//   npm run build && npx vite preview --port 4173 &
//   npm install --no-save playwright && npx playwright install --with-deps chromium
//   BASE_URL=http://localhost:4173 node tools/visual/airshots.mjs
//
// AIRSHOTS_OUT (default airshots-output/). AIRSHOTS_LOG=1 prints each shot as base64 JPEG in the log, for reviewers
// without the artifact. AIRSHOTS_ONLY=name,name picks views. Prints puffs, draw calls and triangles per view.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.AIRSHOTS_OUT ?? 'airshots-output';
mkdirSync(OUT, { recursive: true });

// World axes: north is -z, east is +x (harbour); yaw 0 faces south (+z). 14 Feb = day 45, 21 June = day 172.
const WANBROW = { x: 95, z: 84, yaw: 0, speed: 9, drive: 300 };
const THAMES = { x: -106, z: 60, yaw: Math.PI, speed: 8, drive: 300 };
const VIEWS = [
  { name: 'dust-wanbrow-chase', ...WANBROW, day: 45, hour: 15, camera: 'chase' },
  { name: 'dust-wanbrow-orbit', ...WANBROW, day: 45, hour: 15, camera: 'orbit' },
  { name: 'dust-wanbrow-driver', ...WANBROW, day: 45, hour: 15, camera: 'cockpit' },
  { name: 'dust-behind-rival', ...WANBROW, z: 128, day: 45, hour: 15, camera: 'cockpit' },
  { name: 'dust-thames-chase', ...THAMES, day: 45, hour: 13, camera: 'chase' },
  { name: 'dust-thames-orbit', ...THAMES, day: 45, hour: 13, camera: 'orbit' },
  { name: 'dust-thames-windy', ...THAMES, day: 45, hour: 13, camera: 'chase', weather: 'windy' },
  { name: 'rain-thames-chase', ...THAMES, day: 45, hour: 13, camera: 'chase', weather: 'rainy' },
  { name: 'winter-wanbrow-chase', ...WANBROW, day: 172, hour: 13, camera: 'chase' },
  { name: 'smoke-winter-evening', x: 125, z: 2, yaw: -Math.PI / 2, day: 172, hour: 16.2, camera: 'chase' },
  { name: 'smoke-winter-thames', x: -105, z: 95, yaw: Math.PI, day: 172, hour: 8.5, camera: 'chase', weather: 'cloudy' },
  { name: 'smoke-winter-windy', x: 125, z: 2, yaw: -Math.PI / 2, day: 172, hour: 12, camera: 'chase', weather: 'windy' },
  { name: 'smoke-summer-noon', x: 125, z: 2, yaw: -Math.PI / 2, day: 45, hour: 15, camera: 'chase' },
];
const only = process.env.AIRSHOTS_ONLY?.split(',');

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

const report = {};
for (const v of VIEWS.filter((w) => !only || only.includes(w.name))) {
  await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    const moving = Boolean(view.drive);
    Object.assign(st.car, {
      x: view.x, z: view.z, yaw: view.yaw, speedMps: view.speed ?? 0, gear: moving ? 'HIGH' : 'N', handbrakePos: moving ? 0 : 1,
      ignitionOn: true, engineRunning: true, rpm: moving ? 1100 : 520,
      controls: { throttleInput: 0, handbrakePos: moving ? 0 : 1, handThrottle: 0, sparkAdvance: 0.6 },
    });
    Object.assign(st.date, { dayOfYear: view.day });
    Object.assign(st.light, { timePreset: 'day', timeHour: view.hour });
    Object.assign(st.weather, { weather: view.weather ?? 'sunny', autoWeather: false });
    Object.assign(st.view, { cameraMode: view.camera, showHUD: false, headLook: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 } });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
  }, v);
  await page.waitForTimeout(1500);
  if (v.drive) await page.keyboard.down('KeyW');
  const drove = await page.evaluate((n) => window.__oamaruQa.stepSim(n, 1 / 60), v.drive ?? 60);
  const jpeg = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 120_000 });
  const info = await page.evaluate(() => window.__oamaruQa.renderInfo());
  if (v.drive) await page.keyboard.up('KeyW');
  writeFileSync(`${OUT}/${v.name}.jpg`, jpeg);
  report[v.name] = { ...info.airborne, drawCalls: info.drawCalls, triangles: info.triangles, programs: info.programs, textures: info.textures, mph: Number(drove?.speedMph?.toFixed(1)), z: Number(drove?.z?.toFixed(0)) };
  console.log(v.name, JSON.stringify(report[v.name]));
  if (process.env.AIRSHOTS_LOG) {
    const b64 = jpeg.toString('base64');
    console.log(`SHOT-BEGIN ${v.name}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END ${v.name}`);
  }
}
writeFileSync(`${OUT}/airshots.json`, JSON.stringify({ report, errors }, null, 2));
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
