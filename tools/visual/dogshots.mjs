// The dogs drawn from models (src/sim/streetDogs.ts), each from its side and from ahead, then the verge they share.
// BASE_URL, DOG_OUT, CHROMIUM_PATH as in villashots.mjs. Prints what each picture costs to draw and what the dogs were doing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.DOG_OUT ?? 'dog-output';
mkdirSync(OUT, { recursive: true });
/** From (dx, dz) metres off dog `id`'s place, `height` over the ground, looking at it; the car waits down the road. */
const VIEWS = [
  ...['dog-bibi', 'dog-teddy', 'dog-lili', 'dog-satchi', 'dog-chloe'].flatMap((id) => [
    { name: `${id}-side`, id, dx: 0.3, dz: 2.1, height: 0.75, pitch: -0.15, fov: 42 },
    { name: `${id}-near`, id, dx: 2.4, dz: 2.4, height: 1.2, pitch: -0.2, fov: 32 },
  ]),
  { name: 'verge', at: [-48, 187.8], dx: 3, dz: 9, height: 1.7, pitch: -0.08, fov: 60 },
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
await page.evaluate(async () => {
  const q = window.__oamaruQa;
  await q.loadScenario('criterion-wall');
  const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { x: -30, z: 198, speedMps: 0, gear: 'N', handbrakePos: 1 });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  await q.loadScenario(st);
});
await page.waitForFunction(() => window.__oamaruQa.dogs().every((d) => d.skinned), null, { timeout: 60_000 });
await page.waitForTimeout(3000);
for (const v of VIEWS) {
  const r = await page.evaluate((view) => {
    const q = window.__oamaruQa;
    const dog = q.dogs().find((d) => d.id === view.id);
    const [tx, tz] = view.at ?? [dog.x, dog.z];
    return { dogs: q.dogs(), info: q.renderInfo(), ...q.pictureFrom({ ...view, x: tx + view.dx, z: tz + view.dz, yaw: Math.atan2(-view.dx, -view.dz) }) };
  }, v);
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${v.name}: ${r.calls} calls, ${r.triangles} tris, ${r.info.textures} textures, ${r.info.programs} programs; ${r.dogs.map((d) => `${d.id} ${d.clip} ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`).join('; ')}`);
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
