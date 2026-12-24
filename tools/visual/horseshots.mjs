// The cart horses in the game (U-062): the player's car is parked beside a dray and looks at its horse from fixed places, near and at
// driving distance. The same views work on any build, so a before and an after are two runs.
//
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173 CHROMIUM_PATH=... node tools/visual/horseshots.mjs
//
// HORSESHOTS_OUT (default horseshots-output/). HORSESHOTS_LOG=1 prints the sheets as base64 JPEG between SHOT-BEGIN/SHOT-END lines.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.HORSESHOTS_OUT ?? 'horseshots-output';
mkdirSync(OUT, { recursive: true });

// Seen from the horse: degrees off its nose (positive to its left) and metres. `run` steps on by so many 1/60 s ticks between pictures.
const VIEWS = [
  { name: 'milk-front', dray: 1, off: 38, away: 5.2 },
  { name: 'milk-front-off', dray: 1, off: -38, away: 5.2 },
  { name: 'milk-rear', dray: 1, off: 145, away: 6.6 },
  { name: 'bread-rear-off', dray: 2, off: -140, away: 6.6 },
  { name: 'grain-front', dray: 0, off: 30, away: 7 },
  { name: 'driving-distance', dray: 1, off: 12, away: 24 },
  { name: 'far', dray: 1, off: 8, away: 55 },
  { name: 'trot', dray: 2, off: 88, away: 5.6, run: 7, pictures: 6 },
  { name: 'stopping', dray: 2, off: 40, away: 5.6, run: 40, pictures: 4, stop: true },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const W = 800;
const H = 500;
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
await page.evaluate(() => window.__oamaruQa.loadScenario('criterion-wall'));
await page.waitForFunction(() => window.__oamaruModels?.['horse-draught-1914'] === 'loaded', null, { timeout: 60_000 });

const only = process.env.HORSESHOTS_ONLY?.split(',');
const pictures = [];
for (const v of VIEWS.filter((w) => !only || only.includes(w.name))) {
  await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    const d = st.world.traffic.drays.find((o) => o.id === `dray-${view.dray}`);
    const hx = d.x + Math.sin(d.yaw) * 1.72;
    const hz = d.z + Math.cos(d.yaw) * 1.72;
    const a = d.yaw + (view.off * Math.PI) / 180;
    // The bonnet camera sits about a metre ahead of the car's middle.
    const x = hx + Math.sin(a) * (view.away + 1);
    const z = hz + Math.cos(a) * (view.away + 1);
    Object.assign(st.car, {
      x, z, yaw: Math.atan2(hx - x, hz - z), speedMps: 0, speedMph: 0, gear: 'N', handbrakePos: 1, handThrottle: 0, ignitionOn: true,
      engineRunning: true, rpm: 520, controls: { throttleInput: 0, handbrakePos: 1, handThrottle: 0, sparkAdvance: 0.6 },
    });
    Object.assign(st.light, { timePreset: 'day', timeHour: 10 });
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    Object.assign(st.view, { cameraMode: 'bonnet', showHUD: false, headLook: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 } });
    if (view.stop) d.speed = 2.4;
    await q.loadScenario(st);
  }, v);
  for (let i = 0; i < (v.pictures ?? 1); i++) {
    await page.evaluate((n) => window.__oamaruQa.stepSim(n, 1 / 60), v.run ?? 4);
    const png = await page.screenshot({ path: `${OUT}/${v.name}${v.pictures ? `-${i + 1}` : ''}.png`, timeout: 120_000 });
    pictures.push({ sheet: v.pictures ? v.name : 'views', name: v.name, png });
  }
  const r = await page.evaluate(() => window.__oamaruQa.cartHorses?.() ?? null);
  console.log(v.name, JSON.stringify(r?.slice(0, 40).filter((h) => h.speedMps > 0 || h.posed) ?? 'code-built horses').slice(0, 900));
}
await page.close();

for (const sheet of new Set(pictures.map((p) => p.sheet))) {
  const cells = pictures.filter((p) => p.sheet === sheet);
  const rows = Math.ceil(cells.length / 2);
  const s = await browser.newPage({ viewport: { width: W * 2 + 4, height: rows * (H + 4) } });
  await s.setContent(
    `<body style="margin:0;background:#222;display:grid;grid-template-columns:${W}px ${W}px;gap:4px">${cells
      .map((c) => `<img width="${W}" height="${H}" src="data:image/png;base64,${c.png.toString('base64')}">`)
      .join('')}</body>`
  );
  await s.waitForTimeout(400);
  const jpeg = await s.screenshot({ type: 'jpeg', quality: 72 });
  writeFileSync(`${OUT}/sheet-${sheet}.jpg`, jpeg);
  if (process.env.HORSESHOTS_LOG) {
    const b64 = jpeg.toString('base64');
    console.log(`SHOT-BEGIN horses-${sheet}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END horses-${sheet}`);
  }
  await s.close();
}
await browser.close();
console.log('errors', JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
