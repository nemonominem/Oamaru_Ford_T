// The same views of the town in its layout of now or of 1911, for the check sheets of the new town (handover/mistral-new-town/).
//
//   npm run build && npx vite preview --port 4173 --strictPort        (leave it running)
//   TOWN=1911 npx tsx tools/visual/townviews.mjs [view ...]
//
// Writes <view>.jpg for each view to TOWNVIEWS_OUT (default townviews-output/<town>/) and one line of numbers for each: draw calls, triangles and read-back fog density.
// TOWN: now (default) or 1911. The clock is held: two runs of one build give the same picture. Scenario reload clears the captured fog override. BASE_URL, CHROMIUM_PATH.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const { toGame, TOWN_PLACE } = await import('../../src/sim/townPlan.ts');
const TOWN = process.env.TOWN ?? 'now';
const OUT = process.env.TOWNVIEWS_OUT ?? `townviews-output/${TOWN}`;
const lean = (TOWN_PLACE.thamesLeanDeg * Math.PI) / 180;
/** Along Thames Street: metres north of the Itchen Street corner and across to the sea; `south` looks back towards the corner. */
const inThames = (north, across, { south = false, height = 1.9, pitch = 0, fov = 60 } = {}) =>
  ({ ...toGame('thames', across, north), yaw: (south ? 0 : Math.PI) - lean, height, pitch, fov });
const VIEWS = {
  'corner-north': inThames(-6, -6),
  'crossing-north': inThames(25, -6),
  'bridge-north': inThames(70, -6),
  'post-office-south': inThames(150, 6, { south: true }),
  'steward-north': inThames(235, -6),
  'wear-south': inThames(400, 6, { south: true }),
  'memorial-south': inThames(500, 6, { south: true }),
  'above-corner': inThames(-150, 0, { height: 110, pitch: -0.45 }),
  'above-bridge': inThames(-20, 0, { height: 60, pitch: -0.5 }),
  'above-memorial': inThames(330, 0, { height: 90, pitch: -0.45 }),
};
const asked = process.argv.slice(2);
for (const name of asked) if (!VIEWS[name]) throw new Error(`no view ${name}; there are ${Object.keys(VIEWS).join(', ')}`);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held${TOWN === 'now' ? '' : `&town=${TOWN}`}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
const fogDensity = await page.evaluate(async () => {
  const q = window.__oamaruQa;
  await q.loadScenario('criterion-wall');
  const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { x: -104, z: -60, yaw: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 11, fogDensity: null });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  await q.loadScenario(st);
  for (let n = 0; n < 40 && q.stillLoading?.(); n++) await new Promise((r) => setTimeout(r, 250));
  q.stepSim(60, 1 / 60);
  return q.captureState().light.fogDensity;
});
for (const name of asked.length ? asked : Object.keys(VIEWS)) {
  const shot = await page.evaluate((spec) => window.__oamaruQa.pictureFrom(spec), VIEWS[name]);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(shot.picture.split(',')[1], 'base64'));
  console.log(name, JSON.stringify({ ...Object.fromEntries(Object.entries(shot).filter(([k]) => k !== 'picture')), fogDensity }));
}
await browser.close();
if (errors.length) {
  console.log(`PAGE ERRORS ${errors.join(' | ')}`);
  process.exitCode = 1;
}
