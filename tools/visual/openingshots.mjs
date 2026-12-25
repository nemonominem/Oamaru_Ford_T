// U-041: doors, windows and the rooms behind them, close to and from the road, by day and by lamplight. Works on any build, so the
// same cameras give the "before" and the "after" pictures. BASE_URL, OPENING_OUT; OPENING_ONLY=a,b takes some of the views;
// OPENING_LOG=1 prints each picture as base64 JPEG; CHROMIUM_PATH. Prints what each picture costs to draw.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.OPENING_OUT ?? 'opening-output';
mkdirSync(OUT, { recursive: true });
const only = process.env.OPENING_ONLY?.split(',');
/** From (x, z), `height` over the ground, looking at (tx, tz) with a pitch; the car waits at `car`, out of the way. */
const at = (name, x, z, height, tx, tz, pitch, car, more = {}) => ({ name, x, z, height, yaw: Math.atan2(tx - x, tz - z), pitch, car, hour: 13, day: 45, weather: 'sunny', ...more });
const HARBOUR = [30, 2];
const TYNE = [-24, 30];
const ITCHEN = [-20, -70];
const THAMES = [-105, 8];
const DUSK = { hour: 20.4 };
const DAY = [
  // Close to a door: the building of Gilles's picture, a hotel, a store, a works, two shops, a bank.
  at('maude-door', 46.4, -7.4, 1.7, 48.4, -12, 0.02, HARBOUR, { fov: 60 }),
  at('maude-door-aside', 50.4, -8.2, 1.7, 47.6, -12, 0, HARBOUR, { fov: 60 }),
  at('criterion-door', -48.6, 7.6, 1.7, -49.9, 12, 0, TYNE, { fov: 60 }),
  at('store-door', 21.8, -7.4, 1.7, 23.9, -12, 0.02, HARBOUR, { fov: 60 }),
  at('foundry-door', -3.8, -61.6, 1.7, -1.9, -57, 0.02, ITCHEN, { fov: 60 }),
  at('flett-shop', -81.5, -75.4, 1.7, -78.4, -79, 0, ITCHEN, { fov: 60 }),
  at('thames-shop', -95.4, -22.5, 1.7, -92, -19.3, 0, THAMES, { fov: 60 }),
  at('maude-window-up', 51, -6.5, 1.7, 52.4, -12, 0.42, HARBOUR, { fov: 50 }),
  // Fronts and streets from the driver's height.
  at('maude-front', 41, 1, 1.9, 48.5, -12, 0.17, HARBOUR, { fov: 60 }),
  at('criterion-front', -58, -2, 1.9, -47, 12, 0.2, [-20, 2], { fov: 60 }),
  at('harbour-east', -34, 1.5, 1.9, 60, -1, 0.06, [-60, 2]),
  at('harbour-west', 92, 1, 1.9, 0, 0, 0.06, [100, 2]),
  at('tyne-north', -24, 74, 1.9, -24, -40, 0.06, [-24, 90]),
  at('tyne-south', -24, -12, 1.9, -20, 70, 0.06, [-24, -40]),
  at('itchen-east', -66, -68, 1.9, 40, -70, 0.06, [-90, -68]),
  at('thames-north', -105, 60, 1.9, -104, -60, 0.06, [-105, 80]),
  at('thames-south', -104, -40, 1.9, -104, 90, 0.06, [-104, -60]),
  at('quay', 94, 34, 1.9, 74, 58, 0.08, [96, 4]),
  at('severn-west', -148, -8, 1.9, -166, 20, 0.12, [-148, -40]),
];
const take = (name) => DAY.find((v) => v.name === name);
const VIEWS = [
  ...DAY,
  ...['maude-door', 'criterion-door', 'foundry-door', 'thames-shop', 'maude-front', 'harbour-east', 'thames-north'].map((n) => ({ ...take(n), ...DUSK, name: `${n}-dusk` })),
].filter((v) => !only || only.includes(v.name));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && /shader|webgl|THREE/i.test(m.text()) && errors.push(m.text().slice(0, 1200)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
// The rooms are painted between frames after the start (roomPictures.ts); an older version of the game has none to wait for.
await page.waitForFunction(() => window.__oamaruQa.renderInfo().openings?.painted !== false, null, { timeout: 180_000 });
let last = '';
for (const v of VIEWS) {
  const set = JSON.stringify([v.car, v.hour, v.day, v.weather]);
  const r = await page.evaluate(
    async ([view, fresh]) => {
      const q = window.__oamaruQa;
      if (fresh) {
        await q.loadScenario('criterion-wall');
        const st = JSON.parse(JSON.stringify(q.captureState()));
        Object.assign(st.car, { x: view.car[0], z: view.car[1], speedMps: 0, gear: 'N', handbrakePos: 1 });
        Object.assign(st.date, { dayOfYear: view.day });
        Object.assign(st.light, { timePreset: 'day', timeHour: view.hour });
        Object.assign(st.weather, { weather: view.weather, autoWeather: false });
        st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
        await q.loadScenario(st);
        await new Promise((done) => setTimeout(done, 2500));
      }
      return q.pictureFrom(view);
    },
    [v, set !== last]
  );
  last = set;
  const b64 = r.picture.split(',')[1];
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(b64, 'base64'));
  console.log(`${v.name}: ${r.calls} calls, ${r.triangles} tris`);
  if (process.env.OPENING_LOG) {
    console.log(`SHOT-BEGIN ${process.env.OPENING_PREFIX ?? ''}${v.name}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END ${process.env.OPENING_PREFIX ?? ''}${v.name}`);
  }
}
console.log(`programs: ${await page.evaluate(() => window.__oamaruQa.renderInfo?.().programs)}`);
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
