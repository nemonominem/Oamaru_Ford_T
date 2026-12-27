// C-190: the harbour from fixed places, and what each picture costs. Works on any build, so the same places give the
// "before" and the "after". BASE_URL, HARBOUR_OUT, HARBOUR_ONLY=name,name. Views named after the Burton Brothers photographs they answer.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.HARBOUR_OUT ?? 'harbour-output';
const ONLY = process.env.HARBOUR_ONLY?.split(',');
mkdirSync(OUT, { recursive: true });
/** `from` and `to` are x, height above the ground (over the sea: above its bed), z. */
const VIEWS = {
  'foreshore-102695': { from: [101, 9, 62], to: [205, 0, -40], fov: 48 },
  'beach-102941': { from: [101, 7, -166], to: [215, -2, -30], fov: 48 },
  'quay-edge-south': { from: [98.5, 1.9, -30], to: [106, 0.4, -75], fov: 55 },
  'quay-edge-street': { from: [97, 1.9, 14], to: [108, 0, 50], fov: 55 },
  'mole-junction': { from: [92, 4.5, -140], to: [110, 0.5, -118], fov: 55 },
  'shore-from-sea': { from: [135, 5, -60], to: [102, 0, -30], fov: 55 },
  'beach-north': { from: [99, 1.9, -150], to: [115, -1, -200], fov: 55 },
  'main-line': { from: [66, 2.2, -99], to: [40, 0, -106], fov: 55 },
  'main-line-west': { from: [-20, 2.2, -109], to: [-50, 0.3, -103], fov: 55 },
  'harbour-siding': { from: [30, 2.6, -44], to: [60, 0, -54], fov: 55 },
  'beach-close': { from: [100.6, 2.6, -150], to: [106.5, -0.4, -157], fov: 55 },
  'mole-root': { from: [101, 1.9, -112], to: [150, 1.5, -108], fov: 55 },
  'mole-town-102382': { from: [128, 4.4, -114.6], to: [90, 1, -124.5], fov: 45 },
  'holmes-from-wharf': { from: [120, 2, -30], to: [155, 0.5, -105], fov: 45 },
  'harbour-street': { from: [10, 1.9, 1], to: [110, 2, 0], fov: 50 },
  'street-foot': { from: [92, 1.9, 1], to: [200, 1.5, 40], fov: 50 },
  'quay-south': { from: [97, 1.9, -60], to: [180, 2, 40], fov: 50 },
  'wharf-end': { from: [165, 2, 5], to: [240, 1.5, -20], fov: 50 },
  'wharf-to-cape': { from: [150, 2, 6], to: [190, 2, 90], fov: 55 },
  'cape-road': { from: [97, 1.9, 118], to: [240, -1, 20], fov: 50 },
  'summit': { from: [97, 1.9, 192], to: [190, -8, -20], fov: 50 },
  'above': { from: [60, 60, 190], to: [170, 0, -10], fov: 55 },
  'harbour-night': { from: [98, 1.9, -90], to: [240, 4, -110], fov: 40, hour: 21 },
  // C-221: how the steamer is made fast. The first three from her own height, then from the quay and from a car on the wharf.
  'rope-spring-deck': { from: [155.4, 4.9, -6.2], to: [154.6, 2.55, -8.3], fov: 45 },
  'rope-head-deck': { from: [165.2, 6.2, -7.6], to: [166.3, 4.1, -10.4], fov: 45 },
  'rope-stern-deck': { from: [128, 5.2, -7], to: [128.9, 3.2, -9], fov: 45 },
  'rope-bollard': { from: [140.8, 1.5, -5], to: [139, 0.4, -6.75], fov: 45 },
  'rope-from-car': { from: [148, 1.7, -2.5], to: [154.6, 2.2, -8.3], fov: 50 },
  'rope-from-wharf': { from: [130, 1.8, 4], to: [150, 1.8, -8], fov: 60 },
  'rope-from-quay': { from: [98, 1.9, 6], to: [150, 2, -10], fov: 25 },
  'light-tower': { from: [225, 4.5, -98], to: [240, 5, -114], fov: 50 },
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
await page.goto(`${BASE_URL}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
const setHour = (hour) =>
  page.evaluate(async (h) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { x: 88, z: -2.5, yaw: Math.PI / 2, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
    Object.assign(st.date, { dayOfYear: 45 });
    Object.assign(st.light, { timePreset: 'day', timeHour: h });
    Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
    for (let quiet = 0; quiet < 8; quiet++) {
      if (q.stillLoading()) quiet = -1;
      await new Promise((r) => setTimeout(r, 250));
    }
    await q.contactEngine();
    q.stepSim(120, 1 / 60);
  }, hour);
let hourNow;
for (const [name, view] of Object.entries(VIEWS)) {
  if (ONLY && !ONLY.includes(name)) continue;
  if (hourNow !== (view.hour ?? 14)) await setHour((hourNow = view.hour ?? 14));
  const r = await page.evaluate(({ from, to, fov }) => {
    const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
    const pitch = Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2]));
    return window.__oamaruQa.pictureFrom({ x: from[0], z: from[2], height: from[1], yaw, pitch, fov });
  }, view);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${name}: ${r.calls} calls, ${r.triangles} triangles`);
}
await browser.close();
