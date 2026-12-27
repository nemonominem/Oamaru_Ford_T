// Who sits where (claims() in src/sim/roster.ts): every arrangement of the pair, the dogs and a fare, in a vehicle, in the lesson, in
// the Race and on foot. BASE_URL, CHROMIUM_PATH as in villashots.mjs; COMPANY_OUT for the pictures; DRIVER for who drives (default gilles), VEHICLE
// (default model-t).
// Prints who sits where after every step and what each picture costs to draw. Fails when somebody is in two places or none.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.COMPANY_OUT ?? 'company-output';
const DRIVER = process.env.DRIVER ?? 'gilles';
const VEHICLE = process.env.VEHICLE ?? 'model-t';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.addInitScript(([d, v]) => {
  localStorage.setItem('oamaru_1914_driver_v1', d);
  localStorage.setItem('oamaru_1914_vehicle_v1', v);
}, [DRIVER, VEHICLE]);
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
      st.people.passengers.onboardId = more.fare;
      st.people.company = more.boarded;
      st.people.arthur.guidedTour.phase = more.tour ? 'intro' : 'idle';
      await q.loadScenario(st);
      q.stepSim(5, 1 / 60);
    },
    { car, more }
  );
const EVERYBODY = ['gilles', 'amanda', 'archie', 'upperlip', 'bibi', 'teddy', 'lili', 'satchi', 'chloe'];
const report = async (step) => {
  const t = await page.evaluate(() => window.__oamaruQa.snapshot());
  const street = t.companyInStreet.map((c) => c.id);
  console.log(`${step}: ${t.driver} drives; aboard ${JSON.stringify(t.companySeats)}; fare ${t.onboardPassengerId} on ${t.fareSeat}; street ${street.join(', ')}`);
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
  writeFileSync(`${OUT}/${DRIVER}-${VEHICLE}-${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`  ${name}: ${r.calls} calls, ${r.triangles} tris, ${r.info.textures} textures, ${r.info.programs} programs`);
};
const CAR = { from: [2.4, 2.6], height: 1.75, look: 1.05, back: 0.4, fov: 40 };
const SIDE = { from: [3.4, -0.4], height: 1.5, look: 1.0, back: 0.4, fov: 42 };

const PAIR = ['gilles', 'amanda'];
/** `boarded` ride along with whoever is chosen; `teddy` in front only where the rule allows it. */
const arrange = async (step, place, { boarded = [], fare = null, dogInFront = false, mode, tour } = {}) => {
  await put(place, { fare, boarded, mode, tour });
  if (dogInFront) {
    await page.keyboard.press('Escape');
    await page.getByTestId('journal-sub-passengers').click();
    await page.getByTestId('dog-in-front').click();
    await page.keyboard.press('Escape');
  }
  await settle();
  const t = await report(step);
  return t;
};
/** The figures' models load the first time they are wanted. */
const settle = async () => {
  await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__oamaruQa.stillLoading() === 0, null, { timeout: 60_000 });
  await page.evaluate(() => window.__oamaruQa.stepSim(4, 1 / 60));
};
const { row } = await page.evaluate(() => ({ row: window.__oamaruQa.snapshot().driver }));
const paired = PAIR.includes(row);
const QUIET = { x: -56, z: 191.6, yaw: Math.PI / 2 };

if (VEHICLE === 'model-t' && paired) {
  await arrange('the lesson', { x: -56, z: 0, yaw: Math.PI / 2 }, { tour: true });
  await shoot('lesson', CAR);
  await shoot('lesson-side', SIDE);
}
if (!paired) {
  await arrange('on foot with the dogs', { x: -90, z: 193, yaw: Math.PI / 2 });
  await page.evaluate(() => window.__oamaruQa.stepSim(300, 1 / 60));
  const { companyInStreet } = await report('five seconds on');
  const her = companyInStreet.find((c) => c.id === 'amanda');
  if (her) for (const [name, from] of [['walk-ahead', [5, 1.8]], ['walk-road', [1.5, 6.5]]]) await shoot(name, { at: [her.x, her.z], from, height: 1.6, look: 0.8, fov: 46 });
}
const pair = paired ? [] : PAIR;
await arrange('the two of them', QUIET, { boarded: pair });
await shoot('pair', CAR);
await arrange('and the big dogs', QUIET, { boarded: [...pair, 'bibi', 'teddy'] });
await shoot('pair-dogs', CAR);
await shoot('pair-dogs-side', SIDE);
await arrange('and the small dogs', QUIET, { boarded: [...pair, 'lili', 'satchi'] });
await shoot('pair-small-dogs', CAR);
await shoot('pair-small-dogs-side', SIDE);
await arrange('a fare and a dog', QUIET, { boarded: [...pair, 'bibi'], fare: 'lady' });
await shoot('fare', CAR);
await shoot('fare-side', SIDE);
for (const fare of ['mechanic', 'sheep', 'schoolboy']) {
  await arrange(`${fare} as the fare`, QUIET, { boarded: pair, fare });
  await shoot(`fare-${fare}`, SIDE);
}
if (row === 'amanda') {
  await arrange('Teddy in front', QUIET, { boarded: ['bibi', 'teddy'], dogInFront: true });
  await shoot('teddy-front', CAR);
  await shoot('teddy-front-side', SIDE);
}
await arrange('the Race with Baa-bara', { x: -56, z: 0, yaw: Math.PI / 2 }, { fare: 'sheep', mode: { trialMode: 'race' } });
await shoot('race', CAR);
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
