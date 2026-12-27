// The harbour train (src/sim/railStock.ts): before/after shots in the game. Puts the shunter at a fixed place
// on the line (placeShunter) and the Model T beside it, and photographs the view with the HUD off.
//
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173 CHROMIUM_PATH=... node tools/visual/trainshots.mjs
//
// TRAINSHOTS_OUT (default trainshots-output/). World axes: east +x (harbour), north -z; yaw 0 faces +z,
// yaw pi/2 faces +x.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.TRAINSHOTS_OUT ?? 'trainshots-output';
mkdirSync(OUT, { recursive: true });

const VIEWS = [
  // Street running on the quay: bonnet view from the quay road, looking north-east at the train's side.
  { name: 'quay', s: 90.6, x: 92.5, z: -4, yaw: Math.PI, look: -0.5, camera: 'bonnet', hour: 14 },
  // The engine's front three-quarter on the quay, coming towards the wharf mouth.
  { name: 'quay-front', s: 88.6, x: 95, z: -6.5, yaw: Math.PI - 0.5, look: 0, camera: 'bonnet', hour: 14 },
  // Close to the engine's side on the quay.
  { name: 'engine-close', s: 90.6, x: 92, z: -13.5, yaw: 2.2, look: 0, camera: 'bonnet', hour: 14 },
  // On Sumpter Wharf near the buffer stop, seen from the car lane behind the train.
  { name: 'wharf', s: 1e3, x: 138, z: 2.2, yaw: Math.PI / 2, look: 0.35, camera: 'bonnet', hour: 14 },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });

const ONLY = process.env.TRAINSHOTS_ONLY?.split(',');
for (const v of VIEWS.filter((w) => !ONLY || ONLY.includes(w.name))) {
  await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('harbour-rail-shunter');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, {
      x: view.x, z: view.z, yaw: view.yaw, speedMps: 0, speedMph: 0, gear: 'N', handbrakePos: 1, handThrottle: 0,
      ignitionOn: true, engineRunning: true, rpm: 520,
      controls: { throttleInput: 0, handbrakePos: 1, handThrottle: 0, sparkAdvance: 0.6 },
    });
    Object.assign(st.light, { timePreset: 'day', timeHour: view.hour });
    Object.assign(st.view, {
      cameraMode: view.camera,
      showHUD: false,
      headLook: { yaw: view.look, pitch: 0.04, targetYaw: view.look, targetPitch: 0.04 },
    });
    await q.loadScenario(st);
    q.placeShunter(view.s);
  }, v);
  await page.waitForTimeout(9000);
  // Freeze the train where it is for the shot: place it again just before the screenshot.
  await page.evaluate((view) => window.__oamaruQa.placeShunter(view.s), v);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const q = window.__oamaruQa;
    return { shunter: q.shunter(), models: window.__oamaruModels };
  });
  await page.screenshot({ path: `${OUT}/${v.name}.png` });
  console.log(v.name, JSON.stringify(info));
}
console.log('errors', JSON.stringify(errors));
await browser.close();
