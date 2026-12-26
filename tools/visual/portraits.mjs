// The pictures on the start card, taken from the game's own figures and vehicles, so a changed one needs only this script again:
//   npm install --no-save playwright && node tools/visual/portraits.mjs
// Writes public/portraits/<id>.jpg for every row of the roster that can drive and public/vehicles/<id>.jpg for every vehicle. ONLY=vehicles makes a part of them. CHROMIUM_PATH as in cockpitshots.mjs.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 4179;
const IDS = ['gilles', 'amanda', 'archie', 'upperlip']; // tests/roster.test.mjs checks that every driver has a picture
const VEHICLES = ['model-t', 'searle-bus']; // and tests/searleBus.test.mjs every vehicle
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 384, height: 384 } });
  for (const dir of ['public/portraits', 'public/vehicles']) mkdirSync(dir, { recursive: true });
  for (let i = 0; ; i++) {
    const up = await fetch(`http://localhost:${PORT}/`).catch(() => null);
    if (up?.ok) break;
    if (i > 60) throw new Error('no dev server');
    await new Promise((r) => setTimeout(r, 500));
  }
  const pictures = [
    ...IDS.map((id) => ({ page: `portraitbench/?who=${id}`, ready: '__portraitReady', file: `public/portraits/${id}.jpg` })),
    ...VEHICLES.map((id) => ({ page: `vehiclebench/?vehicle=${id}&cam=card`, ready: '__vehicleReady', file: `public/vehicles/${id}.jpg` })),
  ].filter(({ file }) => !process.env.ONLY || file.includes(process.env.ONLY));
  for (const { page: bench, ready, file } of pictures) {
    await page.goto(`http://localhost:${PORT}/tools/visual/${bench}`);
    await page.waitForFunction((flag) => window[flag], ready, { timeout: 60_000 });
    const jpg = await page.evaluate(() => {
      const small = document.createElement('canvas');
      small.width = small.height = 192;
      const g = small.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(document.querySelector('canvas'), 0, 0, 192, 192);
      return small.toDataURL('image/jpeg', 0.86);
    });
    writeFileSync(file, Buffer.from(jpg.split(',')[1], 'base64'));
    console.log(file);
  }
} finally {
  await browser.close();
  process.kill(-server.pid);
}
