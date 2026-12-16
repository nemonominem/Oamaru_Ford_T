import { chromium } from '/home/user/oamaru_ford_t/node_modules/playwright/index.mjs';
const [,, tag, base='http://localhost:4173'] = process.argv;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errs=[]; page.on('pageerror', e=>errs.push(String(e).slice(0,200)));
await page.goto(base + '/?qa=1' + (process.argv[4]||''), { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 120000 });
const views = [
  { name: 'thames-n-0900', x: -105, z: -26, yaw: Math.PI, h: 9.0, cam: 'chase' },
  { name: 'thames-n-1300', x: -105, z: -26, yaw: Math.PI, h: 13.0, cam: 'chase' },
  { name: 'thames-n-1900', x: -105, z: -26, yaw: Math.PI, h: 19.0, cam: 'chase' },
  { name: 'harbour-1700', x: 96, z: 4.5, yaw: 1.48, h: 17.0, cam: 'chase' },
];
const res = {};
for (const v of views) {
  const st = { schemaVersion: 0, mode: { trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' },
    car: { x: v.x, z: v.z, yaw: v.yaw, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 },
    date: { dayOfYear: 45 }, light: { timePreset: 'day', timeHour: v.h }, weather: { weather: 'sunny', autoWeather: false },
    view: { cameraMode: v.cam, showHUD: false } };
  const r = await page.evaluate(async (s) => {
    const q = window.__oamaruQa; const base = await q.loadScenario('criterion-wall');
    const full = q.captureState ? q.captureState() : null;
    return { base: base && base.ok, hasCapture: !!full };
  }, st);
  // merge into a captured state so schema/appVersion are valid
  const out = await page.evaluate(async (s) => {
    const q = window.__oamaruQa; const cur = q.captureState();
    const m = JSON.parse(JSON.stringify(cur));
    Object.assign(m.car, s.car); Object.assign(m.date, s.date); Object.assign(m.light, s.light);
    Object.assign(m.weather, s.weather); Object.assign(m.view, s.view); m.mode = { ...m.mode, ...s.mode };
    return await q.loadScenario(m);
  }, st);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `/home/user/spike/out/${tag}-${v.name}.png` });
  res[v.name] = await page.evaluate(() => ({ info: window.__oamaruQa.renderInfo?.(), fs: window.__oamaruQa.frameStats() }));
  res[v.name].load = out && (out.ok ?? out);
}
console.log(JSON.stringify({ res, errs }, null, 1));
await browser.close();
