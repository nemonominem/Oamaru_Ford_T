// The measured fronts of the town in the game, taken square on so that tools/measure/overlay.py can lay them over
// the straightened photographs (C-196). One picture a store; what each shows of the front is written beside it (<id>.box, for overlay.py).
//
//   npm run build && npx vite preview --port 4173 &
//   npx tsx tools/visual/frontshots.mjs
//   python3 tools/measure/overlay.py meek-1 frontshots-output/meek-1.jpg --game-box "$(cat frontshots-output/meek-1.box)" --pictures <folder> --out sheet.jpg
//
// FRONTSHOTS_OUT (default frontshots-output/), FRONTSHOTS_ONLY=meek-1,craig, FRONTSHOTS_PX (1800), BASE_URL.
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const { TOWN_BUILDINGS } = await import('../../src/sim/townBuildings.ts');
const { frontLayout } = await import('../../src/sim/frontLayout.ts');
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.FRONTSHOTS_OUT ?? 'frontshots-output';
const ONLY = process.env.FRONTSHOTS_ONLY?.split(',');
const PX = Number(process.env.FRONTSHOTS_PX ?? 1800);
/** Where the camera of Street View stands: what stands out from the wall is seen from below as it is there. */
/** How far away most street pictures stood; a record with `stood` (in main widths, from flat.stand()) says otherwise. */
const AWAY_M = 6.5;
const EYE_M = 2.5;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: PX, height: PX } });
page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
await page.goto(`${BASE_URL}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 150000 });
await page.evaluate(async () => {
  const q = window.__oamaruQa;
  await q.loadScenario('criterion-wall');
  const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { x: -104, z: -60, yaw: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
  Object.assign(st.date, { dayOfYear: 300 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 14 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  await q.loadScenario(st);
  for (let n = 0; n < 40 && q.stillLoading?.(); n++) await new Promise((r) => setTimeout(r, 250));
  q.stepSim(60, 1 / 60);
});
for (const b of TOWN_BUILDINGS.filter((q) => q.row)) {
  if (ONLY && !ONLY.includes(b.row.id)) continue;
  const layout = frontLayout(b);
  const { unit } = layout.parts[0];
  const record = `tools/measure/${b.row.front.record ?? b.row.id}.json`;
  // `behind`: how far the wall lies behind the plane on which the shares were read, m. The box is that of the plane.
  const { stood, behind = 0 } = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : {};
  const away = stood ? stood * unit : AWAY_M;
  const high = Math.max(...layout.parts.map((p) => p.box[3])) + (b.row.front.gable ? b.w * 0.36 : 0);
  const side = Math.max(b.w * 1.14, 2 * (high - EYE_M) * 1.08, 2 * (EYE_M + 1));
  const look = b.facing === 'east' ? 1 : -1;
  const x = b.x + look * (b.d / 2 + away);
  const { picture, floorY, eyeY } = await page.evaluate(({ spec, title, id }) => {
    const q = window.__oamaruQa;
    return { ...q.pictureFrom(spec), floorY: q.floorOf(id), eyeY: q.groundHeight(spec.x, spec.z) + spec.height };
  }, { id: b.row.id, title: b.title, spec: { x, z: b.z, height: EYE_M, full: true, yaw: look > 0 ? -Math.PI / 2 : Math.PI / 2, pitch: 0, fov: (2 * Math.atan(side / 2 / away) * 180) / Math.PI } });
  const half = ((side / 2) * (away - behind)) / away / unit;
  const [middle, eye] = [b.w / 2 / unit, (eyeY - floorY) / unit];
  const box = [middle - half, eye - half, middle + half, eye + half].map((v) => v.toFixed(4)).join(',');
  writeFileSync(`${OUT}/${b.row.id}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
  writeFileSync(`${OUT}/${b.row.id}.box`, box);
  console.log(b.row.id, box);
}
await browser.close();
