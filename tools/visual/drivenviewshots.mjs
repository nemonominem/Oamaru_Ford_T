// The driver's view in the running game while the car stands, drives, climbs and turns (U-092): the camera belongs to the driver's place, so
// its place in the cab may not change with speed. Prints it and writes the pictures, level gaze and looking down.
// DRIVERS, VEHICLES (model-t,searle-bus), SIZE as in ownviewshots.mjs; DRIVEN_OUT for the pictures (never into the repository);
// BASE_URL, CHROMIUM_PATH as in villashots.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.DRIVEN_OUT ?? 'driven-output';
const [W, H] = (process.env.SIZE ?? '760x560').split('x').map(Number);
mkdirSync(OUT, { recursive: true });
const HARBOUR = { x: -52, z: 191.6, yaw: Math.PI / 2 };
/** Seconds with the throttle down, wheel, whether he looks down. */
const DRIVES = {
  standing: [0, 0, false],
  'standing-down': [0, 0, true],
  driving: [8, 0, false],
  'driving-down': [8, 0, true],
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const jobs = (process.env.VEHICLES ?? 'model-t,searle-bus').split(',').flatMap((vehicle) => (process.env.DRIVERS ?? 'gilles,archie').split(',').map((driver) => ({ vehicle, driver })));
await Promise.all(jobs.map(async ({ vehicle, driver }) => {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
  await page.addInitScript(([d, v]) => {
    localStorage.setItem('oamaru_1914_driver_v1', d);
    localStorage.setItem('oamaru_1914_vehicle_v1', v);
  }, [driver, vehicle]);
  await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
  await page.waitForFunction(() => Object.values(window.__oamaruModels ?? {}).every((s) => s !== 'pending'), null, { timeout: 180_000 });
  for (const [name, [seconds, steer, down]] of Object.entries(DRIVES)) {
    await page.evaluate(async ({ at, seconds, steer }) => {
      const q = window.__oamaruQa;
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { ...at, speedMph: 0, gear: 'N', handbrakePos: seconds ? 0 : 1, sparkAdvance: 0.65, ignitionOn: true, engineRunning: true, steerAngle: steer });
      Object.assign(st.date, { dayOfYear: 45 });
      Object.assign(st.light, { timePreset: 'day', timeHour: 14 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      Object.assign(st.view, { cameraMode: 'cockpit', showHUD: false });
      await q.loadScenario(st);
    }, { at: HARBOUR, seconds, steer });
    if (down) {
      await page.mouse.move(W / 2, H / 3);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(W / 2, H / 3 + 0.61 / 0.004, { steps: 8 }); // applyMouseLookDelta: 0.0040 rad a pixel
    }
    if (seconds) await page.keyboard.down('KeyW');
    const r = await page.evaluate((s) => {
      const q = window.__oamaruQa;
      const { speedMph } = q.stepSim(40 + s * 60, 1 / 60);
      const h = q.driverHandsReport();
      return { mph: Math.round(speedMph), eye: h.eye };
    }, seconds);
    writeFileSync(`${OUT}/${driver}-${vehicle}-${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 }));
    console.log(`${driver} ${vehicle} ${name}: ${JSON.stringify(r)}`);
    if (seconds) await page.keyboard.up('KeyW');
    if (down) await page.mouse.up({ button: 'right' });
  }
  await page.close();
}));
await browser.close();
