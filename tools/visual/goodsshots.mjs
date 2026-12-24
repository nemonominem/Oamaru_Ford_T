// C-159: the goods in the streets, from cameras of their own. BASE_URL, GOODS_OUT, GOODS_LOG=1 prints the pictures in the log.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.GOODS_OUT ?? 'goods-output';
mkdirSync(OUT, { recursive: true });
// `eye`: x, z, height above the ground, yaw (0 = south, PI = north), pitch.
const VIEWS = [
  { name: 'north-loop-sacks', x: -130, z: -139.8, height: 1.5, yaw: Math.PI, pitch: -0.28 },
  { name: 'harbour-sack-truck', x: -32.4, z: 4.9, height: 1.5, yaw: Math.PI / 2, pitch: -0.3 },
  { name: 'itchen-cases', x: -134, z: -60.4, height: 1.5, yaw: Math.PI, pitch: -0.3 },
  { name: 'harbour-bales', x: 72.4, z: 0, height: 1.6, yaw: Math.PI / 2, pitch: -0.28 },
  { name: 'wanbrow-bale', x: 56, z: 118.8, height: 1.5, yaw: 0, pitch: -0.28 },
  { name: 'harbour-shops', x: 20, z: 1.5, height: 1.7, yaw: 0.6, pitch: -0.1 },
  { name: 'harbour-shops-north', x: 5, z: -1.5, height: 1.7, yaw: Math.PI - 0.6, pitch: -0.1 },
  { name: 'thames-shops', x: -103, z: -30, height: 1.7, yaw: Math.PI - 0.7, pitch: -0.1 },
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
for (const v of VIEWS) {
  const url = await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    // The car waits out of the picture, near enough for the street to be awake.
    Object.assign(st.car, { x: view.x + 14 * Math.sin(view.yaw + Math.PI), z: view.z + 14 * Math.cos(view.yaw + Math.PI), speedMps: 0, gear: 'N', handbrakePos: 1 });
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
    await new Promise((r) => setTimeout(r, 2500));
    return q.pictureFrom(view).picture;
  }, v);
  const b64 = url.split(',')[1];
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(b64, 'base64'));
  if (process.env.GOODS_LOG) {
    console.log(`SHOT-BEGIN ${v.name}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END ${v.name}`);
  }
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
