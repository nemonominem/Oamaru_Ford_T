// TRIAL, not for main: where do the changed pixels of the 13:00 run-in come from?
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
await page.goto('http://localhost:4173/?qa=1&render=full', { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180000 });
await page.evaluate(async () => {
  const q = window.__oamaruQa;
  await q.loadScenario('criterion-wall');
  const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { x: -105, z: -26, yaw: Math.PI, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
  st.date.dayOfYear = 45; Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  Object.assign(st.view, { cameraMode: 'chase', showHUD: false });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  await q.loadScenario(st);
});
await page.waitForTimeout(6000);
const cmp = (o) => page.evaluate((x) => { const r = window.__oamaruQa.compareDrawBudget({ pictures: false, tiles: false, ...x }); return [r.changed, r.worstBlock, r.worstAt.join(','), r.triangles[0]]; }, o);
const ALL = ['horse', 'harness', 'cart', 'carter', 'people', 'other'];
const steps = process.env.STEPS.split(',').map(Number);
const sets = { drawn: [] };
if (process.env.KINDS === '1') {
  sets.all = ALL;
  for (const k of ALL) { sets[`only ${k} light`] = ALL.filter((a) => a !== k); sets[`${k} whole`] = [k]; }
  sets['team whole'] = ['horse', 'harness', 'cart', 'carter'];
}
for (const [name, whole] of Object.entries(sets)) {
  const out = [];
  for (const d of steps) { const [c, w, at, t] = await cmp({ forwardM: d, whole }); out.push(`${d}:${c}/${w}@${at}/${Math.round(t / 1000)}k`); }
  console.log(`TRIAL ${name}: ${out.join(' ')}`);
}
await browser.close();
