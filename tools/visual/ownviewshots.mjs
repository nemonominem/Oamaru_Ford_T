// What each driver sees of himself from the cockpit camera: straight ahead, turned fully left and right, and as far down as the game allows
// (U-092). There is to be no head, neck, collar or inside of a coat, and no hole where they were: the hands, sleeves, chest and lap only.
// DRIVERS=gilles,archie; OWNVIEW_OUT for the pictures (never into the repository); SIZE=960x600 or 390x700; VEHICLE=model-t or searle-bus; BASE_URL is the Vite dev
// server, CHROMIUM_PATH as in villashots.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.OWNVIEW_OUT ?? 'ownview-output';
const [W, H] = (process.env.SIZE ?? '960x600').split('x').map(Number);
mkdirSync(OUT, { recursive: true });
const FULL_LOCK = 0.56;
/** Wheel, turn of the head, nod (radians); the game's own limits, HEAD_LOOK_MAX_PITCH and the head's 1.83 in OamaruViewport.tsx. */
const LOOKS = {
  ahead: [0, 0, 0],
  'half-down': [0, 0, -0.3],
  down: [0, 0, -0.61],
  'down-lock-left': [FULL_LOCK, 0, -0.61],
  'down-lock-right': [-FULL_LOCK, 0, -0.61],
  'just-down': [0, 0, -0.15],
  left: [0, 1.83, 0],
  right: [0, -1.83, 0],
  'left-half-down': [0, 1.83, -0.3],
  'left-down': [0, 1.83, -0.61],
  'right-down': [0, -1.83, -0.61],
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all((process.env.DRIVERS ?? 'gilles,amanda,archie,upperlip').split(',').map(async (driver) => {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log(driver, String(e).slice(0, 300)));
  await page.goto(`${process.env.BASE_URL ?? 'http://localhost:3000'}/tools/visual/rigbench/?driver=${driver}&w=${W}&h=${H}&still=1&env=1&vehicle=${process.env.VEHICLE ?? 'model-t'}`);
  await page.waitForFunction(() => window.__rigReady, null, { timeout: 100_000 });
  let clock = 1000;
  for (const [look, [steer, yaw, pitch]] of Object.entries(LOOKS)) {
    const picture = await page.evaluate((a) => window.__see(...a), [steer, yaw, pitch, (clock += 10)]);
    writeFileSync(`${OUT}/${driver}-${look}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
  }
  await page.close();
}));
await browser.close();
