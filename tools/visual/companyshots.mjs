// Friends and dogs of the roster (src/sim/roster.ts): waiting in the street, picked up with the passenger key, in the car and set
// down again. BASE_URL, CHROMIUM_PATH as in villashots.mjs; COMPANY_OUT for the pictures; DRIVER for who drives (default gilles).
// Prints who sits where after every step and what each picture costs to draw. Fails when somebody is in two places or none.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.COMPANY_OUT ?? 'company-output';
const DRIVER = process.env.DRIVER ?? 'gilles';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.addInitScript((d) => localStorage.setItem('oamaru_1914_driver_v1', d), DRIVER);
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });

const put = (car, more = {}) =>
  page.evaluate(
    async ({ car, more }) => {
      const q = window.__oamaruQa;
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ...car });
      Object.assign(st.date, { dayOfYear: 45 });
      Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle', ...more.mode };
      if (more.fare !== undefined) st.people.passengers.onboardId = more.fare;
      await q.loadScenario(st);
      q.stepSim(5, 1 / 60);
    },
    { car, more }
  );
const EVERYBODY = ['gilles', 'amanda', 'bibi', 'teddy'];
const report = async (step) => {
  const t = await page.evaluate(() => window.__oamaruQa.snapshot());
  const street = t.companyInStreet.map((c) => c.id);
  console.log(`${step}: ${t.driver} drives; aboard ${JSON.stringify(t.companySeats)}; fare ${t.onboardPassengerId}; street ${street.join(', ')}`);
  for (const id of EVERYBODY) {
    const places = Number(t.driver === id) + Number(id in t.companySeats) + Number(street.includes(id));
    if (places !== 1) errors.push(`${step}: ${id} is in ${places} places`);
  }
  return t;
};
/** From (side, height, ahead) metres in the car's frame, or from a point (dx, dz) off `at`, looking at `look` m over it. */
const shoot = async (name, v) => {
  const r = await page.evaluate((view) => {
    const q = window.__oamaruQa;
    const c = q.captureState().car;
    const [ax, az] = view.at ?? [c.x, c.z];
    const yaw = view.at ? 0 : c.yaw;
    const back = view.back ?? 0;
    const tx = ax - Math.sin(yaw) * back, tz = az - Math.cos(yaw) * back;
    const [dx, dz] = view.from;
    const x = ax + Math.cos(yaw) * dx + Math.sin(yaw) * dz, z = az - Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const far = Math.hypot(tx - x, tz - z);
    return { info: q.renderInfo(), ...q.pictureFrom({ x, z, height: view.height, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(view.look - view.height, far), fov: view.fov ?? 40 }) };
  }, v);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`  ${name}: ${r.calls} calls, ${r.triangles} tris, ${r.info.textures} textures, ${r.info.programs} programs`);
};
const key = async () => {
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
};
const CAR = { from: [2.4, 2.6], height: 1.75, look: 1.05, back: 0.4, fov: 40 };
const SIDE = { from: [3.4, -0.4], height: 1.5, look: 1.0, back: 0.4, fov: 42 };

await put({ x: -44, z: 4.6, yaw: Math.PI / 2 });
await page.waitForFunction(
  (friends) => {
    window.__oamaruQa.stepSim(1, 1 / 60);
    return friends.every((id) => window.__oamaruQa.snapshot().companyInStreet.some((c) => c.id === id)); // their models are in
  },
  EVERYBODY.filter((id) => id !== DRIVER),
  { timeout: 60_000, polling: 500 }
);
let t = await report('in the street');
const friend = t.companyInStreet.find((c) => c.id === 'amanda' || c.id === 'gilles');
if (friend) {
  await shoot('friend-waits', { at: [friend.x, friend.z], from: [-1.2, -4.2], height: 1.6, look: 1.1 });
  await shoot('friend-near', { at: [friend.x, friend.z], from: [-0.8, -2.2], height: 1.6, look: 0.95, fov: 50 });
  await key();
  await report('passenger key by the friend');
  await shoot('friend-aboard', CAR);
}
await put({ x: -52, z: 191.6, yaw: Math.PI / 2 });
await page.waitForTimeout(1500);
for (const id of ['bibi', 'teddy']) await page.evaluate((d) => window.__oamaruQa.boardCompanyForQa(d), id);
await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
await report('both dogs called');
await page.waitForTimeout(1500);
await shoot('company-front', CAR);
await shoot('company-side', SIDE);
await key();
await report('passenger key again');
await page.evaluate(() => window.__oamaruQa.boardPassengerForQa('lady'));
await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
await report('a fare as well');
await page.waitForTimeout(1000);
await shoot('with-a-fare', CAR);
await put({ x: -56, z: 0, yaw: Math.PI / 2 }, { mode: { trialMode: 'race' }, fare: null });
await page.waitForTimeout(500);
await report('in the Race');
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
