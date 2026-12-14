// Browser smoke test of the built game: start screen, How to drive, Free drive, a few
// seconds of simulation, and no console or page errors.
//
// Needs a served build (npm run build && npx vite preview --port 4173) and Playwright:
//   npm install --no-save playwright && npx playwright install --with-deps chromium
//   BASE_URL=http://localhost:4173 node tests/smoke.mjs
// CHROMIUM_PATH can point at another Chromium binary. Screenshots go to SMOKE_OUT (default smoke-output/).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.SMOKE_OUT ?? 'smoke-output';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${String(e).slice(0, 300)}`));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`console error: ${m.text().slice(0, 300)}`);
});

const steps = [];
async function step(name, fn) {
  try {
    await fn();
    steps.push(`ok   ${name}`);
  } catch (e) {
    steps.push(`FAIL ${name}: ${String(e).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/fail-${steps.length}.png` }).catch(() => {});
    throw e;
  }
}

let failed = false;
try {
  await step('start screen renders with the 3D canvas', async () => {
    await page.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
    await page.getByTestId('start-shield-modal').waitFor({ timeout: 60_000 });
    await page.locator('canvas').first().waitFor({ state: 'attached', timeout: 30_000 });
    await page.screenshot({ path: `${OUT}/1-start.png` });
  });

  await step('How to drive opens and closes', async () => {
    await page.getByTestId('start-how-to-drive').click();
    const panel = page.getByTestId('start-how-to-drive-panel');
    await panel.waitFor({ timeout: 15_000 });
    await page.screenshot({ path: `${OUT}/2-how-to-drive.png` });
    await page.getByRole('button', { name: 'Close driving instructions' }).click();
    await panel.waitFor({ state: 'detached', timeout: 15_000 });
  });

  await step('Free drive starts and the car drives for 3 s of game time', async () => {
    await page.getByRole('button', { name: /Free drive/ }).click();
    await page.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 30_000 });
    await page.waitForFunction(() => Boolean(window.__oamaruQa), null, { timeout: 30_000 });
    const before = await page.evaluate(() => window.__oamaruQa.captureState().car);
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(180, 1 / 60));
    await page.keyboard.up('KeyW');
    const after = await page.evaluate(() => window.__oamaruQa.captureState().car);
    // Software WebGL can take a long time per frame: the picture is for people, not a check.
    await page.screenshot({ path: `${OUT}/3-free-drive.png`, timeout: 90_000 }).catch(() => {});
    for (const k of ['x', 'z', 'speedMps']) {
      if (!Number.isFinite(after[k])) throw new Error(`car.${k} is not finite: ${after[k]}`);
    }
    const moved = Math.hypot(after.x - before.x, after.z - before.z);
    if (moved < 1) throw new Error(`car moved only ${moved.toFixed(2)} m with W held`);
  });

  // C-096: the frame-time readout fills from live frames (the number itself means nothing under SwiftShader).
  await step('frame-time readout reports live frames', async () => {
    await page.waitForFunction(() => (window.__oamaruQa.frameStats()?.frames ?? 0) >= 3, null, { timeout: 60_000 });
    const fs = await page.evaluate(() => window.__oamaruQa.frameStats());
    if (!['target', 'floor', 'below-floor'].includes(fs.verdict)) throw new Error(`verdict ${fs.verdict}`);
    for (const k of ['fps', 'intervalP95Ms', 'workP95Ms']) {
      if (!Number.isFinite(fs[k]) || fs[k] <= 0) throw new Error(`frameStats.${k} = ${fs[k]}`);
    }
  });

  // C-102: jump to the Thames Street north barrier in Pre-Race and drive into it with a real held W key.
  await step('C-102 Pre-Race Thames north barrier: car stops at the visible dray, not the hidden wing', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('thames-north-blockade'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.evaluate(() => window.__oamaruQa.staticContactLog(true));
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(480, 1 / 60));
    await page.keyboard.up('KeyW');
    const car = await page.evaluate(() => window.__oamaruQa.captureState().car);
    const log = await page.evaluate(() => window.__oamaruQa.staticContactLog());
    await page.screenshot({ path: `${OUT}/5-c102-thames-north-dray.png`, timeout: 90_000 }).catch(() => {});
    const labels = log.map((e) => e.label);
    if (!labels.includes('thames-north-end parked dray')) throw new Error(`static stops: ${JSON.stringify(log)}`);
    if (!(car.z < -157)) throw new Error(`car stopped at z ${car.z.toFixed(2)}, short of the dray`);
  });

  // C-068: on a touch tablet the minimap header buttons need a 44x44 px hit area and must not overlap.
  await step('tablet 820x1180 touch: minimap header buttons are at least 44x44 and do not overlap', async () => {
    const tablet = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
    const tp = await tablet.newPage();
    tp.on('pageerror', (e) => problems.push(`tablet page error: ${String(e).slice(0, 300)}`));
    tp.on('console', (m) => {
      if (m.type() === 'error') problems.push(`tablet console error: ${m.text().slice(0, 300)}`);
    });
    try {
      await tp.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
      await tp.getByTestId('start-shield-modal').waitFor({ timeout: 60_000 });
      await tp.getByRole('button', { name: /Free drive/ }).tap();
      await tp.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 30_000 });
      const panel = tp.getByTestId('minimap-panel');
      await panel.waitFor({ timeout: 30_000 });
      const names = ['Open full Map & Journal', 'Collapse circuit map', 'Close circuit map'];
      const boxes = [];
      for (const name of names) {
        const box = await panel.getByRole('button', { name }).boundingBox();
        if (!box) throw new Error(`${name}: not visible`);
        if (box.width < 44 || box.height < 44) {
          throw new Error(`${name}: ${box.width.toFixed(0)}x${box.height.toFixed(0)} px, below 44x44`);
        }
        boxes.push({ name, ...box });
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          if (ox > 0.5 && oy > 0.5) throw new Error(`${a.name} overlaps ${b.name}`);
        }
      }
      const pb = await panel.boundingBox();
      const last = boxes[boxes.length - 1];
      if (pb && last.x + last.width > pb.x + pb.width + 0.5) throw new Error('Close button sticks out of the minimap panel');
      await panel.screenshot({ path: `${OUT}/4-tablet-minimap.png`, timeout: 90_000 }).catch(() => {});
    } finally {
      await tablet.close();
    }
  });

  await step('no console or page errors', async () => {
    if (problems.length) throw new Error(problems.join(' | '));
  });
} catch {
  failed = true;
} finally {
  await browser.close();
}

console.log(steps.join('\n'));
if (problems.length) console.log(`\nErrors seen:\n${problems.join('\n')}`);
process.exit(failed ? 1 : 0);
