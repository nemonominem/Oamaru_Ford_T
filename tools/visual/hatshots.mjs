// Hats (src/sim/headgear.ts): every driver at the wheel with friends beside and behind, the lesson, and what the driver sees, close enough
// to judge the fit. Never put pictures of the players' own figures in the repository. BASE_URL, CHROMIUM_PATH as in companyshots.mjs;
// HAT_OUT for the pictures; VEHICLE (default model-t).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.HAT_OUT ?? 'hat-output';
const VEHICLE = process.env.VEHICLE ?? 'model-t';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
/** Who drives, who comes along, a fare, the lesson. */
const RIDES = [
  { name: 'gilles', driver: 'gilles', boarded: ['amanda'], fare: null },
  { name: 'amanda', driver: 'amanda', boarded: ['gilles'], fare: null },
  { name: 'archie', driver: 'archie', boarded: [], fare: 'lady' },
  { name: 'upperlip', driver: 'upperlip', boarded: [], fare: 'captain' },
  { name: 'schoolboy', driver: 'gilles', boarded: [], fare: 'schoolboy' },
  { name: 'lesson', driver: 'gilles', boarded: [], fare: null, lesson: true },
].filter(({ name }) => !process.env.ONLY || process.env.ONLY.split(',').includes(name));
/** From (side, height, ahead) metres in the car's frame, looking at `to` in the same frame. */
const VIEWS = {
  front: { from: [0.9, 1.75, 2.1], to: [0, 1.45, -0.35], fov: 34 },
  side: { from: [-2.3, 1.7, 0.3], to: [-0.1, 1.45, -0.35], fov: 34 },
  back: { from: [0.7, 2.15, -2.6], to: [0, 1.45, -0.1], fov: 34 },
  over: { from: [-0.9, 3, 0.7], to: [0, 1.5, -0.3], fov: 36 },
  chase: { from: [0, 2.6, -6.4], to: [0, 1.3, 0], fov: 16 },
};
for (const ride of RIDES) {
  const page = await browser.newPage({ viewport: { width: 760, height: 560 } });
  page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
  await page.addInitScript(([d, v]) => {
    localStorage.setItem('oamaru_1914_driver_v1', d);
    localStorage.setItem('oamaru_1914_vehicle_v1', v);
  }, [ride.driver, VEHICLE]);
  await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
  await page.waitForFunction(() => Object.values(window.__oamaruModels ?? {}).every((s) => s !== 'pending'), null, { timeout: 180_000 });
  await page.evaluate(async (r) => {
    const q = window.__oamaruQa;
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { x: -101, z: -84, yaw: 0, speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1 });
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    st.people.passengers.onboardId = r.fare;
    st.people.company = r.boarded;
    st.people.arthur.guidedTour.phase = r.lesson ? 'intro' : 'idle';
    await q.loadScenario(st);
    q.stepSim(90, 1 / 60);
  }, ride);
  for (const [name, view] of Object.entries(VIEWS)) {
    const r = await page.evaluate((v) => {
      const q = window.__oamaruQa;
      const c = q.captureState().car;
      const place = ([dx, , dz]) => [c.x + Math.cos(c.yaw) * dx + Math.sin(c.yaw) * dz, c.z - Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz];
      const [x, z] = place(v.from), [tx, tz] = place(v.to);
      return { programs: q.renderInfo().programs, ...q.pictureFrom({ x, z, height: v.from[1], yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(v.to[1] - v.from[1], Math.hypot(tx - x, tz - z)), fov: v.fov }) };
    }, view);
    writeFileSync(`${OUT}/${ride.name}-${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
    console.log(`${ride.name}-${name}: ${r.calls} calls, ${r.triangles} tris, ${r.programs} programs`);
  }
  await page.close();
}
await browser.close();
