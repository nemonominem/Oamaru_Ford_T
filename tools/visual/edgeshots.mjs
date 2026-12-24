// C-157: the town's edges and the country beyond them, from the driver's seat, from behind the car and from the
// orbit camera. Same set-up as memorialshots.mjs. BASE_URL, EDGE_OUT; EDGE_LOG=1 prints each picture as base64 JPEG.
// Works on any build, so the same cameras give the "before" and the "after" pictures.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.EDGE_OUT ?? 'edge-output';
mkdirSync(OUT, { recursive: true });
const NORTH = Math.PI;
const SOUTH = 0;
const WEST = -Math.PI / 2;
const VIEWS = [
  { name: 'north-loop-driver', x: -128, z: -149.5, yaw: NORTH, cam: 'cockpit' },
  { name: 'north-loop-chase', x: -128, z: -146, yaw: NORTH - 0.5, cam: 'chase' },
  { name: 'thames-north-end-driver', x: -105.5, z: -138, yaw: NORTH, cam: 'cockpit' },
  { name: 'severn-north-end-chase', x: -150.5, z: -136, yaw: NORTH, cam: 'chase' },
  { name: 'severn-west-driver', x: -152, z: 150, yaw: WEST, cam: 'cockpit' },
  { name: 'severn-west-chase', x: -150, z: 160, yaw: WEST + 0.5, cam: 'chase' },
  { name: 'wansbeck-west-driver', x: -150, z: 116.5, yaw: WEST, cam: 'cockpit' },
  { name: 'summit-south-driver', x: -60, z: 197.5, yaw: SOUTH, cam: 'cockpit' },
  { name: 'summit-south-chase', x: -60, z: 194, yaw: SOUTH + 0.5, cam: 'chase' },
  { name: 'north-west-corner-orbit', x: -150, z: -146, yaw: NORTH - 0.8, cam: 'orbit' },
  { name: 'south-west-corner-orbit', x: -150, z: 194, yaw: SOUTH + 0.8, cam: 'orbit' },
  { name: 'north-loop-dusk-driver', x: -128, z: -149.5, yaw: NORTH + 0.4, cam: 'cockpit', hour: 19 },
  // The road mouths and the houses along them, from as near as the car can get.
  { name: 'north-road-mouth-driver', x: -104, z: -167.5, yaw: NORTH, cam: 'cockpit' },
  { name: 'north-road-mouth-chase', x: -104, z: -164, yaw: NORTH, cam: 'chase' },
  { name: 'north-villa-driver', x: -111, z: -169, yaw: NORTH + 0.45, cam: 'cockpit' },
  { name: 'north-villa-east-driver', x: -97, z: -169, yaw: NORTH - 0.45, cam: 'cockpit' },
  { name: 'inland-road-mouth-driver', x: -186, z: 118, yaw: WEST, cam: 'cockpit' },
  { name: 'inland-houses-chase', x: -183, z: 121, yaw: WEST + 0.2, cam: 'chase' },
  { name: 'homestead-track-driver', x: -152, z: -168, yaw: NORTH, cam: 'cockpit' },
  { name: 'north-road-mouth-snow-chase', x: -104, z: -150, yaw: NORTH + 0.2, cam: 'chase', weather: 'snowy', day: 200 },
  { name: 'north-road-mouth-dusk-driver', x: -104, z: -167.5, yaw: NORTH + 0.25, cam: 'cockpit', hour: 19 },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, timeout: 120_000 });
  if (!process.env.EDGE_LOG) return;
  const b64 = (await page.screenshot({ type: 'jpeg', quality: 72, timeout: 120_000 })).toString('base64');
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
};
const put = (view) =>
  page.evaluate(async (v) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { x: v.x, z: v.z, yaw: v.yaw, speedMph: 0, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
    Object.assign(st.date, { dayOfYear: v.day ?? 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: v.hour ?? 14 });
    Object.assign(st.weather, { weather: v.weather ?? 'sunny', autoWeather: false });
    Object.assign(st.view, { cameraMode: v.cam ?? 'chase', showHUD: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    const r = await q.loadScenario(st);
    return r && (r.ok ?? true);
  }, view);

await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
const budget = {};
for (const v of VIEWS) {
  if (!(await put(v))) errors.push(`${v.name}: loadScenario refused the view state`);
  await page.waitForTimeout(4000);
  await shot(v.name);
  const info = await page.evaluate(() => window.__oamaruQa.renderInfo?.() ?? null);
  budget[v.name] = info;
  console.log(`${v.name}: ${info ? `${info.drawCalls} calls, ${info.triangles} tris, ${info.programs} programs, ${info.textures} textures` : 'no renderInfo'}`);
}
await browser.close();
console.log(`BUDGET-JSON ${JSON.stringify(budget)}`);
if (errors.length) {
  console.log(`FAILED: ${errors.join(' | ')}`);
  process.exit(1);
}
