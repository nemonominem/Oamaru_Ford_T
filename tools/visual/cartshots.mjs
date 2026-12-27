// The horse-drawn carts (C-140, src/sim/cartKinds.ts) in the game itself: the same places and moments every run, for
// before/after pictures, then the car driven into the back of each cart with W held.
//
//   npm run build && npx vite preview --port 4173 &
//   npm install --no-save playwright && npx playwright install --with-deps chromium
//   BASE_URL=http://localhost:4173 node tools/visual/cartshots.mjs
//
// CARTSHOTS_OUT (default cartshots-output/). CARTSHOTS_LOG=1 prints each picture as base64 JPEG in the log.
// CARTSHOTS_ONLY=milk,grain picks carts; CARTSHOTS_VIEWS=side,rear picks views; CARTSHOTS_CRASH=0 leaves the crashes out.
// Every cart stands at the same spot of Thames Street, heading south, with the afternoon sun on the side we see.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.CARTSHOTS_OUT ?? 'cartshots-output';
mkdirSync(OUT, { recursive: true });

// World axes: north -z, east +x; yaw 0 faces south (+z). `place` puts the cart's origin at z, on its own line (x).
const loop = (id) => ({
  id,
  x: -101,
  place: (st, z) => {
    st.world.traffic.drays = [{ id, progress: z + 1164.8, laneOffset: -3, speed: 2.4 }];
    for (const other of ['dray-0', 'dray-1', 'dray-2'].filter((o) => o !== id)) st.world.traffic.drays.push({ id: other, progress: 480 + Number(other.at(-1)) * 40, laneOffset: 3, speed: 2.4 });
    delete st.world.traffic.breweryDray;
  },
});
const CARTS = {
  milk: loop('dray-1'),
  bread: loop('dray-2'),
  grain: loop('dray-0'),
  brewery: {
    x: -101,
    place: (st, z) => {
      st.world.traffic.breweryDray = { shuttleDist: z + 138, x: -101, z, yaw: 0, curSpeedMps: 2.4, dropCooldown: 9 };
      st.world.traffic.drays = [0, 1, 2].map((i) => ({ id: `dray-${i}`, progress: 480 + i * 40, laneOffset: 3, speed: 2.4 }));
    },
  },
};
const Z = -84;
const VIEWS = {
  side: { dx: -6.3, dz: 0.4, yaw: Math.PI / 2, camera: 'bonnet' },
  rear: { dx: -2.9, dz: -5.6, yaw: 0.5, camera: 'bonnet' },
  front: { dx: -3.6, dz: 7.2, yaw: Math.PI - 0.52, camera: 'bonnet' },
  driving: { dx: -2.2, dz: -13, yaw: 0, camera: 'chase' },
  far: { dx: -2.2, dz: -44, yaw: 0, camera: 'chase' },
};
const pick = (all, list) => Object.entries(all).filter(([k]) => !list || list.split(',').includes(k));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
await page.evaluate(() => window.__oamaruQa.loadScenario('criterion-wall'));
await page.waitForTimeout(9000);
const blank = await page.evaluate(() => JSON.parse(JSON.stringify(window.__oamaruQa.captureState())));

/** The game's state with the cart and the car where a picture or a crash wants them. */
function scene(cart, cartZ, car, camera) {
  const st = JSON.parse(JSON.stringify(blank));
  const moving = Boolean(car.speed);
  Object.assign(st.car, {
    x: car.x, z: car.z, yaw: car.yaw, vx: Math.sin(car.yaw) * (car.speed ?? 0), vz: Math.cos(car.yaw) * (car.speed ?? 0),
    speedMps: car.speed ?? 0, gear: moving ? 'HIGH' : 'N', handbrakePos: moving ? 0 : 1, ignitionOn: true, engineRunning: true, rpm: moving ? 1100 : 520,
    controls: { throttleInput: 0, handbrakePos: moving ? 0 : 1, handThrottle: 0, sparkAdvance: 0.6 },
  });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 15 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  Object.assign(st.view, { cameraMode: camera, showHUD: false, headLook: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 } });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  st.world.traffic ??= {};
  cart.place(st, cartZ);
  return st;
}
async function keep(name, jpegUrl) {
  const b64 = jpegUrl.split(',')[1];
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(b64, 'base64'));
  if (!process.env.CARTSHOTS_LOG) return;
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
}

const report = {};
for (const [name, cart] of pick(CARTS, process.env.CARTSHOTS_ONLY)) {
  for (const [view, v] of pick(VIEWS, process.env.CARTSHOTS_VIEWS)) {
    // The cart rolls 0.8 m to its mark, so its wheels and the horse are caught in mid stride.
    const st = scene(cart, Z - 0.8, { x: cart.x + v.dx, z: Z + v.dz, yaw: v.yaw }, v.camera);
    await page.evaluate((s) => window.__oamaruQa.loadScenario(s), st);
    // The horse and what it pulls are not drawn until its model is in (U-086).
    for (let quiet = 0; quiet < 3; ) {
      await page.waitForTimeout(400);
      quiet = (await page.evaluate(() => window.__oamaruQa.stillLoading())) === 0 ? quiet + 1 : 0;
    }
    const shot = await page.evaluate(async (s) => {
      const q = window.__oamaruQa;
      await q.loadScenario(s);
      q.stepSim(20, 1 / 60);
      const info = q.renderInfo();
      const kinds = q.renderBreakdown().kinds;
      const png = q.compareDrawBudget({}).pictures[0];
      const img = new Image();
      img.src = png;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      c.getContext('2d').drawImage(img, 0, 0);
      const drays = kinds.find((k) => k.key === 'horse drays');
      return { jpeg: c.toDataURL('image/jpeg', 0.82), calls: info.drawCalls, triangles: info.triangles, drays: drays && { calls: drays.calls + drays.shadowCalls, triangles: drays.triangles + drays.shadowTriangles } };
    }, st);
    const { jpeg, ...cost } = shot;
    report[`${name}-${view}`] = cost;
    console.log(`${name}-${view}`, JSON.stringify(cost));
    await keep(`${name}-${view}`, jpeg);
  }
  if (process.env.CARTSHOTS_CRASH === '0') continue;
  // Into the tail at 20 mph with the key held: the car has to lose speed and stay out of the drawn cart. It may be thrown to one
  // side and drive on past, as the milk float does when its driver is changing lanes.
  const st = scene(cart, Z, { x: cart.x, z: Z - 11, yaw: 0, speed: 8.9 }, 'chase');
  await page.evaluate((s) => window.__oamaruQa.loadScenario(s), st);
  await page.evaluate(() => window.__oamaruQa.contactLog(true));
  await page.keyboard.down('KeyW');
  const crash = await page.evaluate(() => {
    const q = window.__oamaruQa;
    let deepest = 0;
    let what = '';
    let slowest = 99;
    for (let i = 0; i < 30; i++) {
      const s = q.stepSim(6, 1 / 60);
      slowest = Math.min(slowest, s.speedMph);
      for (const it of q.carIntrusionAudit(0.02).intrusions) {
        if (it.root === 'traffic' && it.depthM > deepest) [deepest, what] = [it.depthM, it.path];
      }
    }
    const log = q.contactLog();
    return { deepest, what, slowestMph: slowest, contacts: log.length, first: log[0], cart: q.captureState().world.traffic, car: q.captureState().car.z };
  });
  await page.keyboard.up('KeyW');
  const cartNow = name === 'brewery' ? crash.cart.breweryDray : crash.cart.drays.find((d) => d.id === cart.id);
  delete crash.cart;
  report[`${name}-crash`] = { ...crash, cartX: cartNow?.x, cartZ: cartNow?.z };
  console.log(`${name}-crash`, JSON.stringify(report[`${name}-crash`]));
  const after = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 120_000 });
  await keep(`${name}-crash`, `data:image/jpeg;base64,${after.toString('base64')}`);
  if (!crash.contacts) errors.push(`${name}: the car never touched the cart`);
  else if (crash.slowestMph > crash.first.speedMph - 8) errors.push(`${name}: hitting the cart cost the car almost no speed`);
  if (crash.deepest > 0.12) errors.push(`${name}: the car's body went ${crash.deepest} m into ${crash.what}`);
}
writeFileSync(`${OUT}/cartshots.json`, JSON.stringify({ report, errors }, null, 2));
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
