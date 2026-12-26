// Arthur in his four places in the game: waiting at the garage, beside the driver as a fare, at the wheel in the lesson, and stepping out
// after it. BASE_URL, CHROMIUM_PATH as in villashots.mjs; ARTHUR_OUT for the pictures. Prints what each picture costs to draw.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.ARTHUR_OUT ?? 'arthur-output';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });

const GARAGE = { x: -36, z: -7.5 };
const STREET = { x: -56, z: 0, yaw: Math.PI / 2 };
const put = (car, { fare = null, phase = 'idle', handoverClock = 0, steps = 5 } = {}) =>
  page.evaluate(
    async ({ car, fare, phase, handoverClock, steps }) => {
      const q = window.__oamaruQa;
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ...car });
      Object.assign(st.date, { dayOfYear: 45 });
      Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      st.people.passengers.onboardId = fare;
      Object.assign(st.people.arthur.guidedTour, { phase, handoverClock });
      await q.loadScenario(st);
      q.stepSim(steps, 1 / 60);
    },
    { car, fare, phase, handoverClock, steps }
  );
/** Until no model is on its way any more (a picture taken sooner shows the stand-ins, or nobody), then a moment of game for the figures to take their places. */
const settled = async () => {
  for (let quiet = 0; quiet < 3; ) {
    await page.waitForTimeout(700);
    quiet = (await page.evaluate(() => window.__oamaruQa.stillLoading())) === 0 ? quiet + 1 : 0;
  }
  await page.evaluate(() => window.__oamaruQa.stepSim(40, 1 / 60));
};
/** From (side, ahead) metres in the car's frame, or off `at`, looking `look` m over the ground at `aim` in the same frame. */
const shoot = async (name, view) => {
  const r = await page.evaluate((v) => {
    const q = window.__oamaruQa;
    const c = q.captureState().car;
    const [ax, az, yaw] = v.at ? [v.at.x, v.at.z, 0] : [c.x, c.z, c.yaw];
    const place = ([side, ahead]) => [ax + Math.cos(yaw) * side + Math.sin(yaw) * ahead, az - Math.sin(yaw) * side + Math.cos(yaw) * ahead];
    const [x, z] = place(v.from);
    const [tx, tz] = place(v.aim ?? [0, 0]);
    return q.pictureFrom({ x, z, height: v.height, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(v.look - v.height, Math.hypot(tx - x, tz - z)), fov: v.fov ?? 40 });
  }, view);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${name}: ${r.calls} calls, ${r.triangles} tris`);
};

await put({ ...GARAGE, x: GARAGE.x + 6, z: GARAGE.z + 7, yaw: Math.PI / 2 });
await settled();
await shoot('kerb', { at: GARAGE, from: [2.4, 2.9], height: 1.5, look: 1.05, fov: 38 });
await put(STREET, { fare: 'mechanic', steps: 40 });
await settled();
await shoot('fare', { from: [1.9, 1.6], aim: [0.15, -0.3], height: 1.8, look: 1.3, fov: 40 });
await put(STREET, { phase: 'intro', steps: 40 });
await settled();
await shoot('wheel', { from: [-1.9, 1.7], aim: [-0.23, -0.2], height: 1.8, look: 1.3, fov: 38 });
await shoot('lesson-seat', { from: [0.28, -1.25], aim: [-0.15, 0.4], height: 1.85, look: 1.35, fov: 58 });
for (const [name, handoverClock] of [['steps-out', 0.7], ['waves', 3.2]]) {
  await put(STREET, { phase: 'handover', handoverClock, steps: 30 });
  await shoot(name, { from: [-4.6, 3.2], aim: [-1.5, 0.1], height: 1.6, look: 1.0, fov: 40 });
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
