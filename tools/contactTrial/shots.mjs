/**
 * C-098: the same crashes in the built game on both contact engines, driven with a held W key from a loaded state.
 *   BASE_URL=http://localhost:4173 node tools/contactTrial/shots.mjs crate
 * One scene per call. Writes a JPEG per frame and prints them in the log between SHOT-BEGIN / SHOT-END lines, with what
 * the car did, for a session that can read logs but not download artifacts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.TRIAL_OUT ?? 'contact-trial-shots';
mkdirSync(OUT, { recursive: true });

const E = Math.PI / 2;
/** `frames` at `every` ticks of 1/60 s; `behind`: start that far behind a named traffic car, in its lane. */
const SCENES = {
  crate: { x: -41, z: 5.1, yaw: E, mph: 20, frames: 24, every: 6 },
  churns: { x: 99.35, z: 37, yaw: 0, mph: 18, frames: 24, every: 6 },
  parked: { x: 42, z: 4.0, yaw: E, mph: 20, frames: 24, every: 6 },
  wall: { x: -150.5, z: 27, yaw: -E - 0.65, mph: 18, frames: 24, every: 6 },
  rival: { behind: 'car-roadster', gap: 9, mph: 25, frames: 24, every: 6 },
};
const name = process.argv[2];
const scene = SCENES[name];
if (!scene) throw new Error(`scenes: ${Object.keys(SCENES).join(', ')}`);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const summary = {};
for (const engine of ['builtin', 'rapier']) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${BASE_URL}/?qa=1&contacts=${engine}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
  const running = await page.evaluate(() => window.__oamaruQa.contactEngine());
  if (running !== engine) throw new Error(`asked for ${engine}, got ${running}`);
  await page.evaluate(async (s) => {
    const q = window.__oamaruQa;
    await q.loadScenario('thames-north-blockade');
    let at = s;
    if (s.behind) {
      const c = q.captureState().world.traffic.cars.find((k) => k.id === s.behind);
      at = { x: c.x - Math.sin(c.yaw) * s.gap + Math.cos(c.yaw) * 0.45, z: c.z - Math.cos(c.yaw) * s.gap - Math.sin(c.yaw) * 0.45, yaw: c.yaw };
    }
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { x: at.x, z: at.z, yaw: at.yaw, speedMph: s.mph, speedMps: s.mph / 2.23694, vx: undefined, vz: undefined, gear: 'HIGH', yawRate: 0, steerAngle: 0 });
    st.view.showHUD = false;
    st.view.cameraMode = 'orbit';
    const res = await q.loadScenario(st);
    if (res && res.ok === false) throw new Error(res.error);
    q.contactLog(true);
    q.staticContactLog(true);
  }, scene);
  await page.waitForTimeout(4000);
  await page.keyboard.down('KeyW');
  const track = [];
  for (let f = 0; f < scene.frames; f++) {
    const car = await page.evaluate((n) => {
      window.__oamaruQa.stepSim(n, 1 / 60);
      const c = window.__oamaruQa.captureState().car;
      return { x: c.x, z: c.z, yaw: c.yaw, mph: c.speedMph };
    }, scene.every);
    track.push(car);
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 55, timeout: 90_000 });
    writeFileSync(`${OUT}/${name}-${engine}-${String(f).padStart(2, '0')}.jpg`, jpeg);
    const b64 = jpeg.toString('base64');
    console.log(`SHOT-BEGIN ${name}-${engine}-${String(f).padStart(2, '0')}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END ${name}-${engine}-${String(f).padStart(2, '0')}`);
  }
  await page.keyboard.up('KeyW');
  const logs = await page.evaluate(() => ({
    contacts: window.__oamaruQa.contactLog().slice(0, 3), statics: window.__oamaruQa.staticContactLog().slice(0, 4), props: window.__oamaruQa.looseProps(),
    frame: window.__oamaruQa.frameStats?.() ?? null,
  }));
  summary[engine] = { track: track.map((c) => [c.x, c.z, c.yaw, c.mph].map((v) => Number(v.toFixed(2)))), ...logs, errors };
  await page.close();
}
await browser.close();
console.log(`SUMMARY ${name} ${JSON.stringify(summary)}`);
if (Object.values(summary).some((s) => s.errors.length)) process.exitCode = 1;
