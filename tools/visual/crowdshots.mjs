/**
 * The people in the street at what they do (C-186, C-187): the kiwi grudge round a stopped car, on the way and at its side, and a footpath before the
 * race at three moments. BASE_URL (a build served), CROWD_OUT (default /tmp/crowdshots), CHROMIUM_PATH.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.env.CROWD_OUT ?? '/tmp/crowdshots';
mkdirSync(OUT, { recursive: true });
const CAR = { x: -100, z: 18 };
const VIEWS = [
  { name: 'chase', grudge: true, car: CAR, secs: [8, 14, 18, 21], eye: { x: -104.5, z: 21.5, height: 2.1, yaw: Math.atan2(4.5, -3.5), pitch: -0.14, fov: 62 } },
  { name: 'daily', grudge: false, car: { x: -104, z: 78 }, secs: [4, 24, 44, 64], eye: { x: -99.5, z: 66, height: 2, yaw: Math.atan2(4.4, -8.5), pitch: -0.08, fov: 55 } },
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
page.on('pageerror', (e) => console.log(`error: ${e}`));
await page.goto(`${process.env.BASE_URL}/?qa=1&render=full&clock=held`);
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 90_000 });
for (const v of VIEWS) {
  await page.evaluate(async ({ car, grudge }) => {
    const q = window.__oamaruQa;
    await q.loadScenario(grudge ? 'kiwi-grudge-night' : 'criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { ...car, yaw: Math.PI, vx: 0, vz: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
  }, v);
  await page.waitForFunction(() => window.__oamaruQa.stillLoading() === 0, null, { timeout: 90_000 });
  let at = 0;
  for (const sec of v.secs) {
    const r = await page.evaluate(({ eye, by }) => {
      const q = window.__oamaruQa;
      for (let left = by; left > 0; left -= 1) q.stepSim(Math.round(Math.min(1, left) * 60), 1 / 60);
      const shot = q.pictureFrom(eye);
      return { ...shot, info: q.renderInfo() };
    }, { eye: v.eye, by: sec - at });
    at = sec;
    writeFileSync(`${OUT}/${v.name}-${sec}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
    console.log(`${v.name} ${sec} s: ${r.calls} calls, ${r.triangles} triangles, ${r.info.programs} programs`);
  }
}
await browser.close();
