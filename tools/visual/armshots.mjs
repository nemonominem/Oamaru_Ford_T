// Both arms of a driver at the wheel, from the driver's side, the passenger's side, above and in front, straight ahead and at full lock both
// ways (U-078): elbows bent like a broken joint pass every number that nobody thought of. DRIVERS=gilles,archie; ARMS_OUT for the pictures;
// BASE_URL is the Vite dev server (npm run dev), CHROMIUM_PATH as in villashots.mjs. Look at a new driver beside one whose arms are accepted.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.ARMS_OUT ?? 'arms-output';
mkdirSync(OUT, { recursive: true });
const FULL_LOCK = 0.56;
const STEERS = { straight: 0, left: FULL_LOCK, right: -FULL_LOCK };
/** From, to (metres from the driver's place, `cab` of the vehicle: +x the car's left, +z ahead), angle of view. */
const VIEWS = {
  'driver-side': [[-1.35, 1.42, 0.0], [-0.23, 1.12, -0.24], 42],
  'passenger-side': [[0.95, 1.42, 0.0], [-0.23, 1.12, -0.24], 42],
  above: [[-0.23, 2.15, -0.12], [-0.23, 1.0, -0.2], 42],
  front: [[-0.23, 1.62, 0.85], [-0.23, 1.12, -0.25], 42],
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all((process.env.DRIVERS ?? 'gilles,amanda,archie,upperlip').split(',').map(async (driver) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  page.on('pageerror', (e) => console.log(driver, String(e).slice(0, 300)));
  await page.goto(`${process.env.BASE_URL ?? 'http://localhost:3000'}/tools/visual/rigbench/?driver=${driver}&w=600&h=600&still=1`);
  await page.waitForFunction(() => window.__rigReady, null, { timeout: 100_000 });
  let clock = 1000;
  for (const [steer, rad] of Object.entries(STEERS)) {
    for (const [view, [from, to, angle]] of Object.entries(VIEWS)) {
      const picture = await page.evaluate((a) => window.__shoot(...a), [rad, from, to, angle, (clock += 10)]);
      writeFileSync(`${OUT}/${driver}-${steer}-${view}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
    }
  }
  await page.close();
}));
await browser.close();
