// Angus MacLeod in the street (piperFigure.ts, C-182): playing where he stands, on the march, running away, on his back; close, from all sides, and
// at the distances at which his lighter shapes come in.      node tools/visual/pipershots.mjs
// BASE_URL, CHROMIUM_PATH as in villashots.mjs; PIPER_OUT for the pictures, ONLY=name,name for some of them,
// DAY=196 for a winter's day, on which he has his plaid on (default: 14 February)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.PIPER_OUT ?? 'piper-output';
const ONLY = process.env.ONLY?.split(',');
const DAY = Number(process.env.DAY ?? 45);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 960 } });
page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });

/** The car `away` metres from him; he does as `state` says. */
const put = (state, car, still = false, x = -10) =>
  page.evaluate(
    async ({ state, car, still, x, day }) => {
      const q = window.__oamaruQa;
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { speedMps: 0, vx: 0, vz: 0, gear: 'N', handbrakePos: 1, ...car });
      Object.assign(st.date, { dayOfYear: day });
      Object.assign(st.light, { timePreset: 'day', timeHour: 13 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      st.people.arthur.guidedTour.phase = 'idle';
      Object.assign(st.world.traffic.piper, { x, z: 4.2, yaw: Math.PI / 2, state, panicTimer: state === 'fleeing' ? 9 : 0, downTimer: state === 'down' ? 6.5 : 0, noFlee: still });
      await q.loadScenario(st);
      q.stepSim(2, 1 / 60);
    },
    { state, car, still, x, day: DAY }
  );
const step = (n) => page.evaluate((k) => { for (let i = 0; i < k; i++) window.__oamaruQa.stepSim(1, 1 / 60); }, n);
/** From (left, height, ahead) metres in his own frame, looking at a height above his feet. */
const shoot = async (name, from, to = [0, 1.1, 0], fov = 40) => {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) return;
  const r = await page.evaluate(({ from, to, fov }) => {
    const q = window.__oamaruQa;
    const p = q.piper();
    const place = ([dx, , dz]) => [p.x + Math.cos(p.yaw) * dx + Math.sin(p.yaw) * dz, p.z - Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz];
    const [x, z] = place(from), [tx, tz] = place(to);
    return { ...q.pictureFrom({ x, z, height: from[1], yaw: Math.atan2(tx - x, tz - z), pitch: Math.atan2(to[1] - from[1], Math.hypot(tx - x, tz - z)), fov }), clip: p.clip, plaid: p.plaid };
  }, { from, to, fov });
  writeFileSync(`${OUT}/piper-${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${name}: ${r.clip}${r.plaid ? ' with his plaid' : ''}, ${r.calls} calls, ${r.triangles} tris`);
};
const FAR = { x: 40, z: 4, yaw: Math.PI / 2 };
const wanted = (...names) => !ONLY || names.some((n) => ONLY.some((o) => n.startsWith(o)));
await put('playing', FAR, true, 5); // clear of the milk cart
await page.waitForFunction(() => window.__oamaruQa.piper().skinned, null, { timeout: 60_000 });
await step(40);
await shoot('front', [0.6, 1.5, 3.0]);
await shoot('left', [3.0, 1.5, 0.3]);
await shoot('back', [0.5, 1.6, -3.0]);
await shoot('right', [-2.7, 1.5, 1.4]);
await shoot('face', [0.55, 1.6, 1.15], [0.06, 1.42, 0], 40);
await shoot('hands', [-0.5, 1.45, 1.1], [0, 1.05, 0.2], 40);
await shoot('shoulder', [1.3, 1.9, -0.7], [0.15, 1.3, 0], 42);
await shoot('at-13m', [6, 1.7, 11.5], [0, 1.1, 0], 12);
await shoot('at-30m', [6, 1.7, 29.4], [0, 1.1, 0], 6);
if (wanted('march')) await put('playing', FAR);
if (wanted('march')) for (const k of ['a', 'b']) {
  await step(k === 'a' ? 60 : 11);
  await shoot(`march-${k}`, [2.4, 1.4, 2.4]);
}
if (wanted('run')) await put('fleeing', { x: -22, z: 4, yaw: Math.PI / 2 });
if (wanted('run')) for (const k of ['a', 'b', 'c']) {
  await step(k === 'a' ? 45 : 5);
  await shoot(`run-${k}`, [2.6, 1.3, 2.4]);
  await shoot(`run-${k}-behind`, [1.9, 1.4, -2.9]);
}
if (wanted('down')) await put('down', { x: -22, z: 4, yaw: Math.PI / 2 }, false, 5);
if (wanted('down')) await step(50);
await shoot('down', [-2.2, 1.5, 0.6], [0, 0.2, -0.7], 48);
await shoot('down-low', [-3.0, 0.35, -0.7], [0, 0.3, -0.7], 48);
await browser.close();
