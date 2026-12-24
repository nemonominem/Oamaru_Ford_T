// C-065: the Troopers' Memorial from the street, near and far, and a car driven into it at about 20 mph.
// Same set-up as refshots.mjs. BASE_URL, MEMORIAL_OUT; MEMORIAL_LOG=1 prints each picture as base64 JPEG in the log.
// Works on a build without the memorial too (for the "before" pictures); then the crash part is skipped with NO_CRASH=1.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.MEMORIAL_OUT ?? 'memorial-output';
mkdirSync(OUT, { recursive: true });
const NORTH = Math.PI;
const ALL_VIEWS = [
  { name: 'far-cockpit', x: -105.6, z: -70, yaw: NORTH, cam: 'cockpit', hour: 14 },
  { name: 'far-chase', x: -105.6, z: -70, yaw: NORTH, cam: 'chase', hour: 14 },
  { name: 'near-cockpit', x: -106.8, z: -114, yaw: NORTH + 0.06, cam: 'cockpit', hour: 14 },
  { name: 'near-chase', x: -104.4, z: -119, yaw: NORTH, cam: 'chase', hour: 14 },
  { name: 'close-bonnet', x: -103.6, z: -125, yaw: NORTH, cam: 'bonnet', hour: 14 },
  { name: 'beside-chase', x: -108.1, z: -129, yaw: NORTH, cam: 'chase', hour: 14 },
  { name: 'from-corner', x: -106.5, z: -146.5, yaw: 0.35, cam: 'cockpit', hour: 10 },
  { name: 'lamps-close', x: -104, z: -124.5, yaw: NORTH, cam: 'bonnet', hour: 11 },
  { name: 'night-cockpit', x: -106.2, z: -112, yaw: NORTH + 0.04, cam: 'cockpit', hour: 22 },
  { name: 'night-chase', x: -104.6, z: -117, yaw: NORTH, cam: 'chase', hour: 22 },
  { name: 'dusk-chase', x: -105, z: -116, yaw: NORTH, cam: 'chase', hour: 19 },
];

/** VIEWS=lamps-close,night-chase draws only those; VIEWS=none goes straight to the crash. */
const VIEWS = ALL_VIEWS.filter((v) => !process.env.VIEWS || process.env.VIEWS.split(',').includes(v.name));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
const open = async (query) => {
  await page.goto(`${BASE_URL}/?qa=1${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
};
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, timeout: 120_000 });
  if (!process.env.MEMORIAL_LOG) return;
  const b64 = (await page.screenshot({ type: 'jpeg', quality: 72, timeout: 120_000 })).toString('base64');
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
};
const put = (view) =>
  page.evaluate(async (v) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, {
      x: v.x, z: v.z, yaw: v.yaw, speedMph: v.mph ?? 0, speedMps: (v.mph ?? 0) * 0.44704, gear: v.mph ? 'HIGH' : 'N', handbrakePos: v.mph ? 0 : 1,
      ignitionOn: true, engineRunning: true, rpm: 520,
    });
    if (v.mph) Object.assign(st.car, { vx: Math.sin(v.yaw) * v.mph * 0.44704, vz: Math.cos(v.yaw) * v.mph * 0.44704 }); // the velocity is what counts
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: v.hour ?? 14 });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    Object.assign(st.view, { cameraMode: v.cam ?? 'chase', showHUD: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    const r = await q.loadScenario(st);
    return r && (r.ok ?? true);
  }, view);

await open('&render=full');
for (const v of VIEWS) {
  if (!(await put(v))) errors.push(`${v.name}: loadScenario refused the view state`);
  await page.waitForTimeout(4000);
  await shot(v.name);
  const info = await page.evaluate(() => window.__oamaruQa.renderInfo?.() ?? null);
  console.log(`${v.name}: ${info ? `${info.drawCalls} calls, ${info.triangles} tris` : 'no renderInfo'}`);
}

if (!process.env.NO_CRASH) {
  for (const engine of ['rapier', 'builtin']) {
    await open(engine === 'builtin' ? '&contacts=builtin' : '');
    await put({ x: -104, z: -113, yaw: NORTH, mph: 20, cam: 'chase' });
    // Keys reach the car only once the opening screen has left the page.
    await page.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 30_000 });
    await page.keyboard.down('KeyW');
    let top = 0;
    let deepest = Infinity;
    for (let i = 0; i < 60; i++) {
      await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
      const c = await page.evaluate(() => window.__oamaruQa.captureState().car);
      top = Math.max(top, c.speedMps ?? c.speedMph * 0.44704);
      deepest = Math.min(deepest, c.z);
    }
    await page.keyboard.up('KeyW');
    // Lowest step ends at z -131.6; the car's nose is 1.74 m ahead of its middle.
    const nose = deepest - 1.74;
    console.log(`crash ${engine}: ${(top * 2.23694).toFixed(1)} mph, furthest nose at z ${nose.toFixed(2)} (step at -131.60)`);
    if (top * 2.23694 < 17) errors.push(`${engine}: only ${(top * 2.23694).toFixed(1)} mph`);
    if (nose < -131.65) errors.push(`${engine}: the car went into the memorial, nose at z ${nose.toFixed(2)}`);
    if (nose > -130.6) errors.push(`${engine}: the car never reached the memorial, nose at z ${nose.toFixed(2)}`);
    await shot(`crash-${engine}`);
  }
}
await browser.close();
if (errors.length) {
  console.log(`FAILED: ${errors.join(' | ')}`);
  process.exit(1);
}
