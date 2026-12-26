// C-174: the grass from cameras of its own: the green, the garden lawns beside it, verges, hills, far paddocks, the harbour edge,
// by hour and weather. BASE_URL, GRASS_OUT; GRASS_ONLY=a,b takes some of the views; CHROMIUM_PATH.
// Works on any build and holds the street's clock, so the same cameras give the "before" and the "after" pictures.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.GRASS_OUT ?? 'grass-output';
mkdirSync(OUT, { recursive: true });
const only = process.env.GRASS_ONLY?.split(',');
/** From (x, z), `height` over the ground, looking at (tx, tz) with a pitch; the car waits at `car`. */
const at = (name, x, z, height, tx, tz, pitch, car, more = {}) => ({ name, x, z, height, yaw: Math.atan2(tx - x, tz - z), pitch, car, fov: 55, hour: 13, day: 45, weather: 'sunny', ...more });
const GREEN = [-52, 206];
const PADDOCK = [-62, 146];
const NORTH = [-128, -146];
const HILL = [-60, 194];
const VIEWS = [
  at('green-midday', -66, 197, 2.6, -46, 216, -0.12, GREEN),
  at('green-0900', -66, 197, 2.6, -46, 216, -0.12, GREEN, { hour: 9 }),
  at('green-1700', -66, 197, 2.6, -46, 216, -0.12, GREEN, { hour: 17 }),
  at('green-1930', -66, 197, 2.6, -46, 216, -0.12, GREEN, { hour: 19.5 }),
  at('green-night', -66, 197, 2.6, -46, 216, -0.12, GREEN, { hour: 22 }),
  at('green-rain', -66, 197, 2.6, -46, 216, -0.12, GREEN, { day: 190, weather: 'rainy' }),
  at('green-snow', -66, 197, 2.6, -46, 216, -0.12, GREEN, { day: 200, weather: 'snowy' }),
  at('gardens-and-green', -93.75, 140, 22, -58.75, 175, -0.35, PADDOCK),
  at('garden-lawn', -52.25, 154.5, 1.7, -49.5, 170, -0.02, PADDOCK),
  at('grass-close', -49.5, 219, 1.3, -48, 222.6, -0.3, GREEN),
  at('hill-road-verge', -90, 200, 2.4, -50, 194, -0.08, HILL),
  at('hill-south', -60, 188, 3, -50, 230, -0.04, HILL),
  at('north-verge', -118, -140, 2.4, -140, -165, -0.1, NORTH),
  at('north-paddocks', -110, -160, 5, -100, -240, -0.06, NORTH),
  at('west-paddocks', -183, 121, 4, -260, 118, -0.05, [-178, 118]),
  at('harbour-edge', 84, 20, 3, 112, 60, -0.1, [90, 28]),
].filter((v) => !only || only.includes(v.name));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
for (const v of VIEWS) {
  const r = await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    // The car waits in the picture or near it: the sun's shadows are drawn round it.
    Object.assign(st.car, { x: view.car[0], z: view.car[1], speedMps: 0, gear: 'N', handbrakePos: 1 });
    Object.assign(st.date, { dayOfYear: view.day });
    Object.assign(st.light, { timePreset: 'day', timeHour: view.hour });
    Object.assign(st.weather, { weather: view.weather, autoWeather: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
    for (let quiet = 0; quiet < 6; quiet++) {
      if (q.stillLoading()) quiet = -1;
      await new Promise((done) => setTimeout(done, 250));
    }
    q.stepSim(120, 1 / 60);
    await new Promise((done) => setTimeout(done, 1500));
    return q.pictureFrom(view);
  }, v);
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${v.name}: ${r.calls} calls, ${r.triangles} tris`);
}
await browser.close();
if (errors.length) {
  console.log(`FAILED: ${errors.join(' | ')}`);
  process.exit(1);
}
