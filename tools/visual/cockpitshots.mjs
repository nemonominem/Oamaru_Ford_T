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
//
// C-131 part 2b adds two sets with the same cameras every run: night views with the street lamps out (idling and
// revving in neutral, so a change of beam shows on the road; the mean brightness of the road ahead is printed as
// ROAD), and close views of the car alone from tools/visual/rigbench, served by a Vite dev server started here.
import { spawn } from 'node:child_process';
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
  { name: 'night-cockpit-idle', label: 'Driver view at night, idling', camera: 'cockpit', steer: 0, pitch: 0, night: true },
  { name: 'night-cockpit-revs', label: 'Driver view at night, revving in neutral', camera: 'cockpit', steer: 0, pitch: 0, night: true, throttle: 0.55 },
  { name: 'night-chase', label: 'Chase view at night, revving in neutral', camera: 'chase', steer: 0, pitch: 0, night: true, throttle: 0.55 },
];

// The car alone (tools/visual/rigbench): camera name, day or night.
const BENCH = [
  ['car-front', 0], ['car-radiator', 0], ['car-side', 0], ['car-board', 0], ['car-rear', 0], ['car-driver-side', 0],
  ['car-front', 1], ['car-rear', 1],
  ['car-bonnet', 0], ['car-mudguard', 0], ['car-mudguard-rear', 0], ['car-chase', 0],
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

// Mean brightness (0-255, Rec. 709 on the encoded picture) of bare road as the player sees it: a patch beside the
// bonnet for the near road and a strip below the horizon for the far road.
const ROAD_BANDS = {
  cockpit: { near: [535, 310, 60, 50], far: [330, 272, 240, 16] },
  chase: { near: [560, 262, 90, 60], far: [420, 246, 180, 20] },
};
async function roadBrightness(camera) {
  const out = {};
  for (const [band, [x, y, width, height]] of Object.entries(ROAD_BANDS[camera])) {
    const png = (await page.screenshot({ clip: { x, y, width, height } })).toString('base64');
    out[band] = await page.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      return Number((sum / (d.length / 4)).toFixed(1));
    }, png);
  }
  return out;
}

const shots = [];
for (const s of SHOTS) {
  await page.evaluate(async (shot) => {
    const q = window.__oamaruQa;
    await q.loadScenario('cockpit-hands');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { speedMps: 0, gear: 'N', handbrakePos: 1, steerAngle: shot.steer });
    st.car.controls = { ...(st.car.controls ?? {}), steer: shot.steer / 0.56 };
    if (shot.night) {
      // Standing on the same level street with the gas street lamps and windows out: the car's own lamps alone.
      Object.assign(st.car, { vx: 0, vz: 0, engineRunning: true, ignitionOn: true });
      if (shot.throttle) {
        // The hand throttle opens the engine in neutral only on the 1914 controls: 0.55 is about 1200 rpm, 30 mph in High.
        st.view.controlMode = 'authentic';
        Object.assign(st.car, { handThrottle: shot.throttle });
        Object.assign(st.car.controls, { handThrottle: shot.throttle, handbrakePos: 1 });
      }
      Object.assign(st.light, { timePreset: 'night', timeHour: 23, gasStreetLampsLit: false, windowLightsLit: false, carLampsLit: true });
    }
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
  if (s.night) console.log(`ROAD ${s.name} ${JSON.stringify(await roadBrightness(s.camera))}`);
  const jpeg = process.env.COCKPIT_LOG ? await page.screenshot({ type: 'jpeg', quality: 72 }) : null;
  if (looking) await page.mouse.up({ button: 'right' });
  shots.push({ ...s, file, report, jpeg });
}

await page.close();

const BENCH_PORT = 4179;
const bench = spawn('npx', ['vite', '--port', String(BENCH_PORT), '--strictPort'], { stdio: 'ignore', detached: true });
try {
  const base = `http://localhost:${BENCH_PORT}/tools/visual/rigbench/`;
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const bp = await browser.newPage({ viewport: { width: 960, height: 600 } });
  bp.on('pageerror', (e) => errors.push(`bench: ${String(e).slice(0, 300)}`));
  for (const [cam, night] of BENCH) {
    await bp.goto(`${base}?env=1&cam=${cam}${night ? '&night=1' : ''}`, { waitUntil: 'load' });
    await bp.waitForFunction(() => window.__rigReady === true, null, { timeout: 90_000 });
    const name = `${cam}${night ? '-night' : ''}`;
    const file = `${OUT}/${name}.png`;
    await bp.screenshot({ path: file });
    const jpeg = process.env.COCKPIT_LOG ? await bp.screenshot({ type: 'jpeg', quality: 80 }) : null;
    shots.push({ name, label: `Car alone: ${name}`, file, jpeg });
  }
  await bp.close();
} catch (e) {
  errors.push(`bench: ${String(e).split('\n')[0]}`);
} finally {
  try { process.kill(-bench.pid); } catch { /* already gone */ }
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
process.exit(errors.length ? 1 : 0);
