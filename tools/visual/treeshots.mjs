// Trees and shade: Thames Street through the day and the year, the planted plots, and a street that must stay bare.
// Same set-up as edgeshots.mjs. BASE_URL, TREE_OUT; TREE_LOG=1 prints each picture as base64 JPEG.
// Works on any build, so the same cameras give the "before" and the "after" pictures.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.TREE_OUT ?? 'tree-output';
mkdirSync(OUT, { recursive: true });
const NORTH = Math.PI;
const SOUTH = 0;
const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;
/** A day on which the planes of Thames Street stand (from 27 June 1914) and are in leaf (from October). */
const LEAF = 330;
const VIEWS = [
  { name: 'thames-south-noon-driver', x: -106, z: 0, yaw: SOUTH, cam: 'cockpit', hour: 13, day: LEAF },
  { name: 'thames-south-noon-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 13, day: LEAF },
  { name: 'thames-south-morning-chase', x: -106, z: 10, yaw: SOUTH, cam: 'chase', hour: 9, day: LEAF },
  { name: 'thames-north-noon-chase', x: -102, z: -60, yaw: NORTH, cam: 'chase', hour: 13, day: LEAF },
  { name: 'thames-footpath-winter-noon', x: -98, z: 30, yaw: SOUTH + 0.25, cam: 'cockpit', hour: 12, day: 190 },
  { name: 'thames-before-planting-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 12, day: 177 },
  { name: 'thames-planted-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 12, day: 178 },
  { name: 'cape-plot-autumn-chase', x: -112, z: 126, yaw: SOUTH, cam: 'chase', hour: 13, day: 118 },
  { name: 'thames-winter-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 12, day: 190 },
  { name: 'thames-evening-chase', x: -102, z: 20, yaw: NORTH, cam: 'chase', hour: 18, day: LEAF },
  { name: 'thames-cloudy-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 13, weather: 'cloudy', day: LEAF },
  { name: 'thames-snow-chase', x: -106, z: 0, yaw: SOUTH, cam: 'chase', hour: 13, day: 190, weather: 'snowy' },
  { name: 'harbour-street-chase', x: -60, z: 1.5, yaw: EAST, cam: 'chase', hour: 13 },
  { name: 'itchen-bank-chase', x: -108, z: -92, yaw: WEST, cam: 'chase', hour: 13 },
  { name: 'itchen-bank-driver', x: -111, z: -100, yaw: WEST + 0.6, cam: 'cockpit', hour: 13 },
  { name: 'cape-plot-climb-chase', x: -112, z: 126, yaw: SOUTH, cam: 'chase', hour: 13 },
  { name: 'cape-plot-summit-driver', x: -96, z: 192, yaw: NORTH, cam: 'cockpit', hour: 13 },
  { name: 'cape-plot-orbit', x: -88, z: 160, yaw: NORTH, cam: 'orbit', hour: 13 },
  { name: 'thames-verandahs-morning-orbit', x: -98, z: 40, yaw: NORTH, cam: 'orbit', hour: 9, day: LEAF },
  { name: 'thames-long-morning-driver', x: -106, z: -30, yaw: SOUTH, cam: 'cockpit', hour: 9, day: LEAF },
  { name: 'thames-long-afternoon-driver', x: -106, z: -30, yaw: SOUTH, cam: 'cockpit', hour: 16, day: LEAF },
  { name: 'severn-country-chase', x: -150, z: 100, yaw: SOUTH, cam: 'chase', hour: 13 },
  { name: 'severn-winter-chase', x: -150, z: 100, yaw: SOUTH, cam: 'chase', hour: 13, day: 190 },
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
  if (!process.env.TREE_LOG) return;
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
// TREE_PART=2/3 draws the second third of the views; TREE_ONLY=name,name only those.
const [part, parts] = (process.env.TREE_PART ?? '1/1').split('/').map(Number);
const only = process.env.TREE_ONLY?.split(',');
for (const v of VIEWS.filter((q, i) => (only ? only.includes(q.name) : i % parts === part - 1))) {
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
