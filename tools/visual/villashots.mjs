// U-071: the villas on the Cape Wanbrow road, from cameras of their own and from the road. BASE_URL, VILLA_OUT; VILLA_ONLY=a,b
// takes some of the views; CHROMIUM_PATH. Prints what each picture costs to draw.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.VILLA_OUT ?? 'villa-output';
mkdirSync(OUT, { recursive: true });
const only = process.env.VILLA_ONLY?.split(',');
/** From (x, z), `height` over the ground, looking at (tx, tz) with a pitch; the car waits at `car`. */
const at = (name, x, z, height, tx, tz, pitch, car, more = {}) => ({ name, x, z, height, yaw: Math.atan2(tx - x, tz - z), pitch, car, hour: 13, day: 45, weather: 'sunny', ...more });
const ROAD = [-30, 198];
const PADDOCK = [-62, 146];
const VIEWS = [
  at('front-left', -57.75, 190.2, 1.7, -48.25, 182, 0.1, ROAD, { fov: 62 }),
  at('front', -49.45, 193, 1.7, -49.45, 182, 0.08, ROAD, { fov: 60 }),
  at('bay', -47.15, 188.4, 1.7, -46.15, 183, 0.16, ROAD, { fov: 65 }),
  at('fence', -41.75, 188, 1.6, -48.75, 183.5, 0.08, ROAD, { fov: 62 }),
  at('garden', -52.25, 154.5, 1.7, -49.5, 170, 0.12, PADDOCK, { fov: 50 }),
  at('garden-low', -51.75, 163, 1.6, -49.5, 170.4, 0.22, PADDOCK, { fov: 65 }),
  at('row-from-road', -93.75, 194, 1.8, -59.75, 183, 0.04, ROAD, { fov: 50 }),
  at('above', -93.75, 140, 22, -58.75, 175, -0.35, PADDOCK, { fov: 50 }),
  at('wansbeck-street', -104, 114, 1.8, -62, 175, 0.05, [-104, 110], { fov: 50 }),
  at('thames-street', -104, 50, 1.8, -105, 175, 0.05, [-104, 46], { fov: 40 }),
  at('tyne-street', -24, 50, 1.8, -24, 175, 0.05, [-24, 46], { fov: 40 }),
  at('front-dusk', -57.75, 190.2, 1.7, -48.25, 182, 0.1, ROAD, { fov: 62, hour: 19.5 }),
  at('garden-snow', -52.25, 154.5, 1.7, -49.5, 170, 0.12, PADDOCK, { day: 200, weather: 'snowy' }),
].filter((v) => !only || only.includes(v.name));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
let last = '';
for (const v of VIEWS) {
  const set = JSON.stringify([v.car, v.hour, v.day, v.weather]);
  const r = await page.evaluate(
    async ([view, fresh]) => {
      const q = window.__oamaruQa;
      if (fresh) {
        await q.loadScenario('criterion-wall');
        const st = JSON.parse(JSON.stringify(q.captureState()));
        // The car waits near by, out of the picture: the sun's shadows are drawn round it.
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
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${v.name}: ${r.calls} calls, ${r.triangles} tris`);
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
