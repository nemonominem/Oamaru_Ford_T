// The men who drive the carts (U-068, src/sim/people/carters.ts) in the game itself, from close by: the same places and moments every
// run, so two versions of the game can be laid side by side. The carts stand where cartshots.mjs puts them.
//
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173 node tools/visual/cartershots.mjs
//
// CARTERSHOTS_OUT (default cartershots-output/). CARTERSHOTS_LOG=1 prints each picture as base64 JPEG in the log.
// CARTERSHOTS_ONLY=milk,grain picks carts; CARTERSHOTS_VIEWS=side,front picks views; CARTERSHOTS_RIDE=0 leaves the ride out.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.CARTERSHOTS_OUT ?? 'cartershots-output';
mkdirSync(OUT, { recursive: true });

const X = -101;
const Z = -84;
const others = (id) => ['dray-0', 'dray-1', 'dray-2'].filter((o) => o !== id).map((o) => ({ id: o, progress: 480 + Number(o.at(-1)) * 40, laneOffset: 3, speed: 2.4 }));
const loop = (id) => ({
  place: (st, z, speed) => {
    st.world.traffic.drays = [{ id, progress: z + 1164.8, laneOffset: -3, speed }, ...others(id)];
    delete st.world.traffic.breweryDray;
  },
  find: (t) => t.drays.find((d) => d.id === id),
});
/** `seat`: height and place along the cart of the driver's chest. */
const CARTS = {
  milk: { ...loop('dray-1'), chest: [1.75, -0.1] },
  bread: { ...loop('dray-2'), chest: [2.1, -0.05] },
  grain: { ...loop('dray-0'), chest: [1.65, 0.1] },
  brewery: {
    place: (st, z, speed) => {
      st.world.traffic.breweryDray = { shuttleDist: z + 138, x: X, z, yaw: 0, curSpeedMps: speed, dropCooldown: 9 };
      st.world.traffic.drays = others('');
    },
    find: (t) => t.breweryDray,
    chest: [1.7, 0.1],
  },
};
/** From the driver's chest: metres to the cart's left (+x), ahead, and up; then the angle of view. */
const VIEWS = {
  side: { off: [-2.9, 0.35, 0.1], at: [0, 0.35, -0.12], fov: 38 },
  front: { off: [-1.75, 2.5, 0.45], at: [0, 0.2, -0.1], fov: 38 },
  behind: { off: [1.5, -2.1, 0.75], at: [0, 0.6, -0.05], fov: 42 },
  team: { off: [-5.6, 3.4, -0.1], at: [0, 1.1, -0.4], fov: 45 },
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
await page.waitForFunction(() => window.__oamaruModels?.['horse-draught-1914'] === 'loaded', null, { timeout: 60_000 });
await page.waitForTimeout(3000);
const blank = await page.evaluate(() => JSON.parse(JSON.stringify(window.__oamaruQa.captureState())));

/** The game with one cart rolling down Thames Street, the player's car standing 11 m behind it. */
async function stage(cart, speed = 2.4, ticks = 20) {
  const st = JSON.parse(JSON.stringify(blank));
  Object.assign(st.car, {
    x: X, z: Z - 12, yaw: 0, vx: 0, vz: 0, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520,
    controls: { throttleInput: 0, handbrakePos: 1, handThrottle: 0, sparkAdvance: 0.6 },
  });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 15 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  Object.assign(st.view, { cameraMode: 'chase', showHUD: false, headLook: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 } });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  st.world.traffic ??= {};
  cart.place(st, Z - 0.8, speed);
  await page.evaluate(async ([s, n]) => {
    await window.__oamaruQa.loadScenario(s);
    window.__oamaruQa.stepSim(n, 1 / 60);
  }, [st, ticks]);
}
async function shoot(name, cart, view) {
  const v = VIEWS[view];
  const r = await page.evaluate(([v, chest, brewery]) => {
    const q = window.__oamaruQa;
    const t = q.captureState().world.traffic;
    const c = brewery ? t.breweryDray : t.drays.find((d) => Math.hypot(d.x + 101, d.z + 84) < 30);
    const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const world = ([side, ahead, up]) => [c.x + side * k + (ahead + chest[1]) * s, c.z - side * s + (ahead + chest[1]) * k, chest[0] + up];
    const [eye, at] = [world(v.off), world(v.at)];
    const flat = Math.hypot(at[0] - eye[0], at[1] - eye[1]);
    return q.pictureFrom({ x: eye[0], z: eye[1], height: eye[2], yaw: Math.atan2(at[0] - eye[0], at[1] - eye[1]), pitch: Math.atan2(at[2] - eye[2], flat), fov: v.fov });
  }, [v, cart.chest, cart === CARTS.brewery]);
  console.log(`${name}: ${r.triangles} triangles, ${r.calls} calls`);
  const b64 = r.picture.split(',')[1];
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(b64, 'base64'));
  if (!process.env.CARTERSHOTS_LOG) return;
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
}

for (const [name, cart] of pick(CARTS, process.env.CARTERSHOTS_ONLY)) {
  await stage(cart);
  for (const [view] of pick(VIEWS, process.env.CARTERSHOTS_VIEWS)) await shoot(`${name}-${view}`, cart, view);
  if (process.env.CARTERSHOTS_RIDE === '0') continue;
  // The ride: the same man every half second, to see what moves and that no two carters move alike.
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => window.__oamaruQa.stepSim(30, 1 / 60));
    await shoot(`${name}-ride-${i}`, cart, 'side');
  }
  // The horn, by its key, from the car behind: he holds in a horse that shies.
  await stage(cart);
  await page.keyboard.down('KeyH');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyH');
  await page.evaluate(() => window.__oamaruQa.stepSim(30, 1 / 60));
  await shoot(`${name}-horn`, cart, 'side');
}
await browser.close();
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no errors');
process.exit(errors.length ? 1 : 0);
