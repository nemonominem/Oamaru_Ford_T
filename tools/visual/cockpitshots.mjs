// U-057: driver's hands, arms and the Model T steering wheel, shot from the driver's seat and from outside.
// Renders the cockpit-hands scenario parked at three steering angles (centre, full left, full right) in the
// cockpit view, plus the chase view at centre, and writes one PNG per shot and a contact sheet.
//
//   npm run build && npx vite preview --port 4173 &
//   npm install --no-save playwright
//   CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome BASE_URL=http://localhost:4173 \
//     node tools/visual/cockpitshots.mjs
//
// COCKPIT_OUT (default cockpit-output/).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.COCKPIT_OUT ?? 'cockpit-output';
mkdirSync(OUT, { recursive: true });

// pitch 0 is the game's default head-look (the cockpit-hands scenario starts at 0.12, looking up).
// steerAngle is the front-wheel angle (physics maxSteer 0.56); the viewport turns the rim by 2.2x.
const SHOTS = [
  { name: 'cockpit-centre', label: 'Driver view, wheel centred', camera: 'cockpit', steer: 0, pitch: 0 },
  { name: 'cockpit-left', label: 'Driver view, full left lock', camera: 'cockpit', steer: 0.56, pitch: 0 },
  { name: 'cockpit-right', label: 'Driver view, full right lock', camera: 'cockpit', steer: -0.56, pitch: 0 },
  { name: 'cockpit-down', label: 'Driver view, looking down at the wheel', camera: 'cockpit', steer: 0, pitch: -0.45 },
  { name: 'cockpit-down-left', label: 'Looking down, full left lock', camera: 'cockpit', steer: 0.56, pitch: -0.45 },
  { name: 'cockpit-lap', label: 'Full downward look: chest, lap, legs, pedals (U-064)', camera: 'cockpit', steer: 0, pitch: -0.61 },
  { name: 'cockpit-lap-side', label: 'Full downward look to the left, full right lock', camera: 'cockpit', steer: -0.56, pitch: -0.61, yaw: 0.8 },
  { name: 'chase-centre', label: 'Chase view', camera: 'chase', steer: 0, pitch: 0 },
  { name: 'orbit-side', label: 'Orbit view (side)', camera: 'orbit', steer: 0.3, pitch: 0 },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });

const shots = [];
for (const s of SHOTS) {
  await page.evaluate(async (shot) => {
    const q = window.__oamaruQa;
    await q.loadScenario('cockpit-hands');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { speedMps: 0, gear: 'N', handbrakePos: 1, steerAngle: shot.steer });
    st.car.controls = { ...(st.car.controls ?? {}), steer: shot.steer / 0.56 };
    Object.assign(st.view, {
      cameraMode: shot.camera,
      showHUD: false,
      headLook: { yaw: shot.yaw ?? 0, pitch: shot.pitch, targetYaw: shot.yaw ?? 0, targetPitch: shot.pitch },
    });
    await q.loadScenario(st);
  }, s);
  await page.waitForTimeout(9000);
  // Look with a held right-button drag, as a player does: a head-look written into the state recentres at once.
  const looking = s.pitch !== 0 || (s.yaw ?? 0) !== 0;
  if (looking) {
    await page.mouse.move(480, 300);
    await page.mouse.down({ button: 'right' });
    // applyMouseLookDelta in OamaruViewport.tsx: 0.0046 rad of yaw and 0.0040 rad of pitch per pixel.
    await page.mouse.move(480 - (s.yaw ?? 0) / 0.0046, 300 - s.pitch / 0.004, { steps: 12 });
    await page.waitForTimeout(3000);
  }
  const file = `${OUT}/${s.name}.png`;
  await page.screenshot({ path: file });
  const report = await page.evaluate(() => window.__oamaruQa.driverHandsReport?.() ?? null);
  console.log(`HANDS ${s.name} ${JSON.stringify(report)}`);
  const jpeg = process.env.COCKPIT_LOG ? await page.screenshot({ type: 'jpeg', quality: 72 }) : null;
  if (looking) await page.mouse.up({ button: 'right' });
  shots.push({ ...s, file, report, jpeg });
}

const imgs = shots
  .map(
    (s) =>
      `<figure><img src="${s.name}.png"><figcaption>${s.label}</figcaption></figure>`
  )
  .join('');
writeFileSync(
  `${OUT}/sheet.html`,
  `<html><body style="margin:0;background:#222;color:#eee;font:14px sans-serif;display:grid;grid-template-columns:repeat(3,480px);gap:4px">${imgs.replace(/<img /g, '<img style="width:480px" ')}</body></html>`
);
const sheet = await browser.newPage({ viewport: { width: 1448, height: 760 } });
await sheet.goto(`file://${resolve(OUT, 'sheet.html')}`);
await sheet.screenshot({ path: `${OUT}/sheet.png`, fullPage: true });
// COCKPIT_LOG=1: print the sheet as base64 JPEG between SHOT-BEGIN / SHOT-END lines, so a session that can only
// read CI logs (no artifact download) can still see it.
if (process.env.COCKPIT_LOG) {
  for (const s of shots) {
    const b64 = s.jpeg.toString('base64');
    console.log(`SHOT-BEGIN ${s.name}`);
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log(`SHOT-END ${s.name}`);
  }
}
await browser.close();
console.log(JSON.stringify({ shots: shots.map((s) => s.file), errors }, null, 1));
