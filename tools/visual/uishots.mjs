// Interface shots: every screen and overlay the player meets, at a desktop size and a phone size, taken through
// the game's own buttons and keys. One PNG per screen plus uishots.json (which screens were reached, and the
// measurements in MEASURES below). The pictures are for people; the measurements are what a test can hold.
//
//   npm run build && npx vite preview --port 4173 &
//   npm install --no-save playwright
//   BASE_URL=http://localhost:4173 node tools/visual/uishots.mjs
//
// UISHOTS_OUT (default uishots-output/). UISHOTS_LOG=1 also prints each shot as a base64 JPEG in the log between
// UISHOT-BEGIN/UISHOT-END lines. UISHOTS_STRICT=1 exits 1 when a measurement fails or a screen is not reached (CI);
// without it they are reported.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.UISHOTS_OUT ?? 'uishots-output';
mkdirSync(OUT, { recursive: true });

const SIZES = [
  // 1024x640, the smoke test's size: software drawing of a larger picture is too slow for the buttons to answer.
  { id: 'desktop', viewport: { width: 1024, height: 640 }, touch: false },
  { id: 'phone', viewport: { width: 390, height: 844 }, touch: true },
];
const TABS = ['journal', 'driving', 'camera', 'world', 'settings'];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const report = { shots: [], measures: [], errors: [] };

// What a tab strip must show (Gilles's standing rule: folder tabs, each a bordered box on a baseline, the open one
// with the stronger outline) and what any control must offer a finger on a phone.
async function measureTabs(page, size, where, listSelector) {
  const m = await page.evaluate((sel) => {
    const list = document.querySelector(sel);
    if (!list) return null;
    const px = (v) => parseFloat(v) || 0;
    const tabs = [...list.querySelectorAll('[role="tab"]')].map((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        selected: el.getAttribute('aria-selected') === 'true',
        borderTop: px(cs.borderTopWidth),
        borderSide: Math.min(px(cs.borderLeftWidth), px(cs.borderRightWidth)),
        borderColor: cs.borderTopColor,
        w: Math.round(r.width),
        h: Math.round(r.height),
        text: (el.innerText || '').trim(),
        // A name that does not fit is cut with an ellipsis: the box is then narrower than its text.
        cut: [...el.querySelectorAll('[data-tab-name]')].some((n) => n.scrollWidth > n.clientWidth + 0.5),
      };
    });
    const ls = getComputedStyle(list);
    return { tabs, baseline: px(ls.borderBottomWidth), scrolls: list.scrollWidth > list.clientWidth + 1 };
  }, listSelector);
  if (!m) {
    report.measures.push({ size: size.id, where, checks: { tabStripFound: false }, tabs: 0 });
    return;
  }
  const open = m.tabs.find((t) => t.selected);
  const closed = m.tabs.filter((t) => !t.selected);
  const alpha = (c) => {
    const p = /rgba?\(([^)]+)\)/.exec(c)?.[1].split(/[,/ ]+/).filter(Boolean) ?? [];
    return p.length > 3 ? Number(p[3]) : 1;
  };
  const checks = {
    everyTabOutlined: m.tabs.length > 0 && m.tabs.every((t) => t.borderTop >= 1 && t.borderSide >= 1 && alpha(t.borderColor) >= 0.3),
    openTabStronger: Boolean(open) && closed.every((t) => open.borderTop > t.borderTop),
    baseline: m.baseline >= 1,
    fingerSized: !size.touch || m.tabs.every((t) => t.h >= 44 && t.w >= 44),
    namedOnPhone: !size.touch || m.tabs.every((t) => t.text.length > 0),
    noSidewaysScroll: !m.scrolls,
    noCutNames: m.tabs.every((t) => !t.cut),
  };
  report.measures.push({ size: size.id, where, checks, tabs: m.tabs.length });
}

// Text the player has to read must not be smaller than 11 px, and nothing may hang off the side of the window.
async function measureScreen(page, size, where, rootSelector) {
  const m = await page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return null;
    let smallest = 99;
    let smallestText = '';
    let drawn = 99;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.trim();
      const el = n.parentElement;
      if (t.length < 2 || !el) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('.sr-only')) continue;
      // Text inside a drawing is sized in the drawing's own units: convert to pixels on the screen.
      const svg = el.closest('svg');
      const unit = svg && svg.viewBox.baseVal.width ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1;
      const f = Math.round(parseFloat(cs.fontSize) * unit * 10) / 10;
      // Names on the map drawing are reported, not judged: their size is the map's own open item (ISSUES.md C-149).
      if (svg) {
        drawn = Math.min(drawn, f);
        continue;
      }
      if (f < smallest) {
        smallest = f;
        smallestText = t.slice(0, 40);
      }
    }
    const r = root.getBoundingClientRect();
    return { smallest, smallestText, drawn: drawn === 99 ? null : drawn, left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth };
  }, rootSelector);
  if (!m) return;
  report.measures.push({
    size: size.id,
    where,
    checks: { textAtLeast11px: m.smallest >= 11, insideWindow: m.left >= 0 && m.right <= m.vw + 1 },
    smallest: m.smallest,
    smallestText: m.smallestText,
    smallestDrawnText: m.drawn,
  });
}

for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: size.viewport, hasTouch: size.touch, isMobile: size.touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(`${size.id}: ${String(e).slice(0, 300)}`));

  async function shot(name, label) {
    const file = `${OUT}/${size.id}-${name}.png`;
    await page.screenshot({ path: file, timeout: 120_000 });
    report.shots.push({ size: size.id, name, label, file });
    if (process.env.UISHOTS_LOG) {
      const b64 = (await page.screenshot({ type: 'jpeg', quality: 55, timeout: 120_000 })).toString('base64');
      console.log(`UISHOT-BEGIN ${size.id}-${name}`);
      for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
      console.log(`UISHOT-END ${size.id}-${name}`);
    }
  }
  async function part(name, fn) {
    try {
      await fn();
    } catch (e) {
      report.errors.push(`${size.id} ${name}: ${String(e).split('\n')[0].slice(0, 240)}`);
    }
  }
  const tap = (locator) => (size.touch ? locator.tap({ timeout: 60_000 }) : locator.click({ timeout: 60_000 }));
  const openPause = async () => {
    const sheet = page.getByTestId('workshop-sheet');
    if (size.touch) {
      await tap(page.getByTestId('pause-button'));
    } else {
      // Keys, as a desktop player does: while mouse look holds the pointer the Pause button cannot be clicked,
      // the first Esc frees the mouse and the second opens Pause.
      for (let i = 0; i < 2 && !(await sheet.isVisible()); i += 1) {
        await page.keyboard.press('Escape');
        await sheet.waitFor({ timeout: 10_000 }).catch(() => {});
      }
    }
    await sheet.waitFor({ timeout: 60_000 });
  };

  await part('start', async () => {
    await page.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
    await page.getByTestId('start-shield-modal').waitFor({ timeout: 120_000 });
    await page.waitForTimeout(1500);
    await shot('01-start', 'Start screen');
    await measureScreen(page, size, 'start screen', '[data-testid="start-shield-modal"]');
  });

  await part('how to drive', async () => {
    await tap(page.getByTestId('start-how-to-drive'));
    await page.getByTestId('start-how-to-drive-panel').waitFor({ timeout: 15_000 });
    await shot('02-how-to-drive', 'How to drive');
    await measureTabs(page, size, 'how to drive: input device', '[data-testid="how-to-drive-device-tabs"]');
    await measureTabs(page, size, 'how to drive: driving mode', '[data-testid="how-to-drive-mode-tabs"]');
    await tap(page.getByTestId('start-how-to-drive-close'));
  });

  await part('free drive', async () => {
    await tap(page.getByTestId('start-free-drive'));
    await page.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 60_000 });
    await page.waitForFunction(() => Boolean(window.__oamaruQa), null, { timeout: 120_000 });
    await page.waitForTimeout(6000);
    await shot('03-driving', 'Driving: the on-screen display');
  });

  await part('pause sheet', async () => {
    await openPause();
    for (const tab of TABS) {
      await tap(page.getByTestId(`workshop-tab-${tab}`));
      await page.waitForTimeout(500);
      await shot(`04-pause-${tab}`, `Pause sheet, ${tab}`);
      await measureScreen(page, size, `pause sheet, ${tab}`, '[data-testid="workshop-sheet"]');
    }
    await measureTabs(page, size, 'pause sheet', '[data-testid="workshop-tabs"]');
    // The Journal opens on its map: at desktop width the map and its text sit side by side inside the window.
    if (!size.touch) {
      await tap(page.getByTestId('workshop-tab-journal'));
      await tap(page.getByTestId('journal-sub-map'));
      const map = await page.locator('[data-testid="workshop-sheet"] svg[viewBox="0 0 196 196"]').first().boundingBox();
      report.measures.push({
        size: size.id,
        where: 'pause sheet: journal map',
        checks: { mapFitsBesideItsText: Boolean(map) && map.width <= 360 && map.width >= 300 },
      });
    }
    await tap(page.getByTestId('workshop-tab-journal'));
    // Each page open in turn: the open tab is the one most likely to cut its own name.
    for (const sub of ['passengers', 'errands', 'buildings', 'milestones', 'map']) {
      await tap(page.getByTestId(`journal-sub-${sub}`));
      await measureTabs(page, size, `pause sheet: journal pages, ${sub} open`, '[data-testid="journal-tabs"]');
    }
    await shot('04b-pause-journal-map', 'Pause sheet, Journal with its pages');
  });

  await part('help', async () => {
    await tap(page.getByTestId('workshop-help-button'));
    await page.getByTestId('help-overlay').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(600);
    await shot('05-help', 'Help');
    await part('help: controls tables', async () => {
      // The bindings tables are on the controls page of the manual; on a phone the list of pages is behind a toggle.
      const topic = page.getByTestId('help-topic-controls-reference');
      if (!(await topic.isVisible().catch(() => false))) await tap(page.getByTestId('help-mobile-topics-toggle'));
      await tap(topic);
      await page.getByTestId('help-live-controls-tables').scrollIntoViewIfNeeded({ timeout: 8000 });
      await page.waitForTimeout(400);
      await shot('05b-help-controls', 'Help: bindings tables');
      await measureTabs(page, size, 'help: input device', '[data-testid="help-device-tabs"]');
      await measureTabs(page, size, 'help: driving scheme', '[data-testid="help-mode-tabs"]');
    });
    await part('help: who is who', async () => {
      const topic = page.getByTestId('help-topic-whos-who');
      if (!(await topic.isVisible().catch(() => false))) await tap(page.getByTestId('help-mobile-topics-toggle'));
      await tap(topic);
      await shot('05c-help-whos-who', 'Help: Who’s Who');
    });
    await tap(page.getByTestId('help-close-button'));
    await page.getByTestId('help-overlay').waitFor({ state: 'detached', timeout: 15_000 });
  });

  await part('race', async () => {
    if (!(await page.getByTestId('workshop-sheet').isVisible())) await openPause();
    await tap(page.getByTestId('workshop-main-menu-button'));
    const yes = page.getByTestId('confirm-main-menu-yes');
    if (await yes.isVisible({ timeout: 4000 }).catch(() => false)) await tap(yes);
    await page.getByTestId('start-shield-modal').waitFor({ timeout: 30_000 });
    await shot('06-start-again', 'Start screen after a first drive');
    await tap(page.getByTestId('start-race'));
    await page.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 60_000 });
    await page.waitForTimeout(7000);
    await shot('07-race', 'Race: the on-screen display on the grid');
    // The race readout is one line: a wrapped readout cannot be read at a glance.
    const race = await page.getByTestId('instrument-race').boundingBox();
    const pill = await page.getByTestId('instrument-pill').boundingBox();
    const caption = await page.getByTestId('caption-line').boundingBox({ timeout: 2000 }).catch(() => null);
    report.measures.push({
      size: size.id,
      where: 'race readout',
      checks: {
        oneLine: Boolean(race) && race.height <= 22,
        insidePill: Boolean(race && pill) && race.x + race.width <= pill.x + pill.width + 1,
        insideWindow: Boolean(pill) && pill.x >= 0 && pill.x + pill.width <= size.viewport.width,
        // The caption line and the pill share the bottom edge on a desktop: neither may cover the other.
        clearOfCaption: size.touch || !caption || !pill || pill.x + pill.width <= caption.x || pill.y + pill.height <= caption.y,
      },
    });
  });

  await ctx.close();
}

await browser.close();

const failed = report.measures.filter((m) => Object.values(m.checks).some((ok) => !ok));
for (const m of report.measures) {
  const bad = Object.entries(m.checks).filter(([, ok]) => !ok).map(([k]) => k);
  console.log(`MEASURE ${m.size} ${m.where}: ${bad.length ? `FAIL ${bad.join(', ')}` : 'ok'}${m.smallest ? ` (smallest text ${m.smallest}px "${m.smallestText}"${m.smallestDrawnText ? `, on a drawing ${m.smallestDrawnText}px` : ''})` : ''}`);
}
for (const e of report.errors) console.log(`NOT REACHED ${e}`);
writeFileSync(`${OUT}/uishots.json`, JSON.stringify(report, null, 2));
console.log(`${report.shots.length} shots, ${report.measures.length} measurements, ${failed.length} failing, ${report.errors.length} screens not reached`);
if (process.env.UISHOTS_STRICT && (failed.length || report.errors.length)) process.exit(1);
