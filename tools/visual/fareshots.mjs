// One fare (passengers.ts) in the car and at the kerb, close enough to judge a figure: from the front, the side and behind, the
// hands, the chase view, and waiting. In the car every picture is taken more than once, some seconds
// apart, so that all of a fare's gestures come up (MOMENTS=c for one of them).
//   FARE=captain node tools/visual/fareshots.mjs        BASE_URL, CHROMIUM_PATH as in villashots.mjs; FARE_OUT for the pictures
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.FARE_OUT ?? 'fare-output';
const FARE = process.env.FARE ?? 'captain';
const WAITS = { captain: [84, 8], lady: null, schoolboy: null, sheep: null, mechanic: null }[FARE];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });

const put = (car, fare) =>
  page.evaluate(
    async ({ car, fare }) => {
      const q = window.__oamaruQa;
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ...car });
      Object.assign(st.date, { dayOfYear: 45 });
      Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      st.people.passengers.onboardId = fare;
      st.people.arthur.guidedTour.phase = 'idle';
      await q.loadScenario(st);
      q.stepSim(5, 1 / 60);
    },
    { car, fare }
  );
/** A gesture moves on only in the last step of a call, so these are single steps. */
const settleGesture = () => page.evaluate(() => { for (let i = 0; i < 10; i++) window.__oamaruQa.stepSim(1, 0.1); });
const step = (n) => page.evaluate((k) => window.__oamaruQa.stepSim(k, 1 / 60), n);
/** From (side, height, ahead) metres in the car's frame, or round the point `at`, looking at `to` in the same frame. */
const shoot = async (name, v) => {
  const r = await page.evaluate((view) => {
    const q = window.__oamaruQa;
    const c = q.captureState().car;
    const [ax, az] = view.at ?? [c.x, c.z];
    const yaw = view.at ? 0 : c.yaw;
    const place = ([dx, , dz]) => [ax + Math.cos(yaw) * dx + Math.sin(yaw) * dz, az - Math.sin(yaw) * dx + Math.cos(yaw) * dz];
    const [x, z] = place(view.from), [tx, tz] = place(view.to);
    return q.pictureFrom({ x, z, height: view.from[1], yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(view.to[1] - view.from[1], Math.hypot(tx - x, tz - z)), fov: view.fov ?? 40 });
  }, v);
  writeFileSync(`${OUT}/${FARE}-${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${name}: ${r.calls} calls, ${r.triangles} tris`);
};
/** Round the fare's head, wherever the seating rule put them: `x`, `z` of the seat in the car. */
const inCar = (x, z) => ({
  front: { from: [x + 0.55, 1.85, z + 1.5], to: [x, 1.4, z], fov: 40 },
  side: { from: [x + 1.7, 1.75, z + 0.35], to: [x, 1.4, z], fov: 40 },
  face: { from: [x - 0.75, 1.75, z + 0.75], to: [x, 1.45, z + 0.1], fov: 36 },
  hands: { from: [x + 0.35, 2.0, z + 0.75], to: [x - 0.02, 1.25, z + 0.15], fov: 45 },
  behind: { from: [x + 0.9, 2.0, z - 1.3], to: [x, 1.4, z], fov: 40 },
  chase: { from: [0, 2.6, -5.2], to: [0, 1.3, 0], fov: 30 },
});
await put({ x: -56, z: 191.6, yaw: Math.PI / 2 }, FARE);
await page.waitForTimeout(12_000);
const { seat, id } = await page.evaluate(() => { const t = window.__oamaruQa.snapshot(); return { seat: t.fareSeat, id: t.onboardPassengerId }; });
console.log(`${id} on ${seat}`);
const SEATS = { front: [0.33, -0.1], rear: [0.33, -0.95], rearRight: [-0.33, -0.95] };
/** Moments of a fare's round of gestures and when each is, in seconds. The captain also smokes, a little later (WATCH in passengers.ts). */
const MOMENTS = [['a', 0], ['b', 11], ...(FARE === 'captain' ? [['c', 14]] : [])].filter(([m]) => !process.env.MOMENTS || process.env.MOMENTS.includes(m));
let at = 0;
for (const [moment, sec] of MOMENTS) {
  await step((sec - at) * 60);
  at = sec + 1; // the second that settleGesture() takes
  await settleGesture();
  for (const [name, view] of Object.entries(inCar(...SEATS[seat]))) await shoot(`${name}-${moment}`, view);
}
if (WAITS) {
  await put({ x: 74, z: 3, yaw: Math.PI / 2 }, null);
  await page.waitForTimeout(3000);
  await step(4);
  await shoot('waits', { at: WAITS, from: [-3.2, 1.5, 0.6], to: [0, 1.0, 0], fov: 40 });
  await shoot('waits-close', { at: WAITS, from: [-1.6, 1.7, 0.5], to: [0, 1.4, 0], fov: 40 });
}
await browser.close();
