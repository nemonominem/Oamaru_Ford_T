// Searle's town bus in the game (U-077): everybody of the roster and a fare aboard, from outside, from the driver's seat and over
// the bonnet, and what each view costs beside the Ford's with the same riders. BASE_URL, CHROMIUM_PATH as in villashots.mjs;
// BUS_OUT for the pictures. Fails on a page error or when somebody has no seat.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.BUS_OUT ?? 'bus-output';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const HARBOUR_STREET = { x: -52, z: 191.6, yaw: Math.PI / 2 };
const THAMES_STREET = { x: -44, z: 4.6, yaw: Math.PI / 2 };

for (const vehicle of (process.env.VEHICLES ?? 'model-t,searle-bus').split(',')) {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.addInitScript((v) => localStorage.setItem('oamaru_1914_vehicle_v1', v), vehicle);
  await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
  const put = (car, view = {}) =>
    page.evaluate(
      async ({ car, view }) => {
        const q = window.__oamaruQa;
        const st = JSON.parse(JSON.stringify(q.captureState()));
        Object.assign(st.car, { speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ...car });
        Object.assign(st.date, { dayOfYear: 45 });
        Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
        Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
        st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
        Object.assign(st.view, view);
        await q.loadScenario(st);
        q.stepSim(90, 1 / 60); // the car is let down onto its springs before the picture
      },
      { car, view }
    );
  /** From (side, ahead) metres in the car's frame, looking at `look` m over a point `back` m behind its middle. */
  const shoot = async (name, view) => {
    const r = await page.evaluate((v) => {
      const q = window.__oamaruQa;
      const c = q.captureState().car;
      const tx = c.x - Math.sin(c.yaw) * v.back, tz = c.z - Math.cos(c.yaw) * v.back;
      const [dx, dz] = v.from;
      const x = c.x + Math.cos(c.yaw) * dx + Math.sin(c.yaw) * dz, z = c.z - Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz;
      return { info: q.renderInfo(), ...q.pictureFrom({ x, z, height: v.height, yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(v.look - v.height, Math.hypot(tx - x, tz - z)), fov: v.fov }) };
    }, view);
    writeFileSync(`${OUT}/${vehicle}-${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
    console.log(`${vehicle} ${name}: ${r.calls} calls, ${r.triangles} tris, ${r.info.textures} textures, ${r.info.programs} programs`);
  };
  /** The game's own camera. */
  const screen = async (name) => {
    await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${vehicle}-${name}.png` });
    console.log(`${vehicle} ${name}:`, JSON.stringify(await page.evaluate(() => window.__oamaruQa.renderInfo())));
  };

  await put(HARBOUR_STREET, { cameraMode: 'chase' });
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__oamaruQa.boardPassengerForQa('lady'));
  for (const id of ['amanda', 'bibi', 'teddy', 'lili', 'satchi', 'chloe'])
    await page.evaluate((d) => { try { window.__oamaruQa.boardCompanyForQa(d); } catch { /* not in the roster yet */ } }, id);
  await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
  await page.waitForTimeout(1500);
  const t = await page.evaluate(() => window.__oamaruQa.snapshot());
  console.log(`${vehicle}: seats ${JSON.stringify(t.companySeats)}, fare ${t.onboardPassengerId}`);
  if (vehicle === 'searle-bus' && Object.values(t.companySeats).length < 3) errors.push('not everybody has a seat in the bus');
  await shoot('front', { from: [-3.6, 5], height: 1.8, look: 1.1, back: 0.4, fov: 40 });
  await shoot('left', { from: [5.4, 1.4], height: 1.9, look: 1.15, back: 0.5, fov: 40 });
  await shoot('rear', { from: [-2.6, -6], height: 2.1, look: 1.15, back: 0.5, fov: 40 });
  await shoot('inside', { from: [2.3, -0.4], height: 1.75, look: 1.2, back: 1.5, fov: 60 });
  await screen('chase');
  for (const cameraMode of ['cockpit', 'bonnet']) {
    await put(HARBOUR_STREET, { cameraMode });
    await screen(cameraMode);
  }
  await put(THAMES_STREET, { cameraMode: 'chase' });
  await screen('thames');
  await page.close();
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
process.exit(errors.length ? 1 : 0);
