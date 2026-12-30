// C-116 (plans/visuals/OVERHAUL.md §3): reference shots for the visual overhaul.
// Renders the reference views with `?qa=1&render=full` (full render path forced in SwiftShader:
// shadows and antialias, slow but deterministic), writes one PNG per view, a contact sheet and
// budget.json (draw calls, triangles, programs, textures, geometries per view).
//
//   npm run build && npx vite preview --port 4173 &
//   npm install --no-save playwright && npx playwright install --with-deps chromium
//   BASE_URL=http://localhost:4173 node tools/visual/refshots.mjs
//
// REFSHOTS_OUT (default refshots-output/). REFSHOTS_LOG=1 also prints the contact sheet as base64 JPEG
// between SHOT-BEGIN/SHOT-END lines (as tests/smoke.mjs does), for reviewers without the artifact.
// REFSHOTS_SIZE=1920x1080 and REFSHOTS_ONLY=thames-n-0900,harbour-1700 change the picture size and the views.
// REFSHOTS_BASELINE=path compares budget.json with a committed baseline and fails above its `limits`, its `shares` for each kind of thing (budgetCheck.mjs), or +5% where neither is given.
// REFSHOTS_VEHICLE=searle-bus and REFSHOTS_RIDERS=amanda,bibi,teddy put another vehicle and company in it, to compare what they cost.
// The street's clock is held (`clock=held`, C-162): it moves only by the SETTLE_TICKS of each view, so two runs give the same numbers.
// Scenario reload clears captureState's fog-density override; budget.json records the read-back density of each view.
// Frame times from SwiftShader are CPU times and are not recorded.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { overBudget } from './budgetCheck.mjs';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.REFSHOTS_OUT ?? 'refshots-output';
mkdirSync(OUT, { recursive: true });

// World axes: north is -z, east is +x (harbour). 14 Feb = day 45.
const VIEWS = [
  // Thames Street has its trees from day 178 on (H-068): 9:00 and 19:00 are taken before that, 13:00 (in leaf) and the rain (bare) after.
  { name: 'thames-n-0900', label: 'Thames St north 09:00', x: -105, z: -26, yaw: Math.PI, hour: 9, day: 45, weather: 'sunny' },
  { name: 'thames-n-1300', label: 'Thames St north 13:00', x: -105, z: -26, yaw: Math.PI, hour: 13, day: 330, weather: 'sunny', compare: true, runInM: 102 },
  { name: 'thames-n-1900', label: 'Thames St north 19:00', x: -105, z: -26, yaw: Math.PI, hour: 19, day: 45, weather: 'sunny', compare: true },
  { name: 'thames-rain-1500', label: 'Thames St winter rain 15:00', x: -105, z: -26, yaw: Math.PI, hour: 15, day: 190, weather: 'rainy' },
  { name: 'harbour-1700', label: 'Harbour St and sea 17:00', x: 96, z: 4.5, yaw: 1.48, hour: 17, day: 45, weather: 'sunny', compare: true },
  // C-146: the heaviest street view found, the whole length of Harbour Street and the town behind it.
  { name: 'harbour-w-1400', label: 'Harbour St west 14:00', x: 80, z: 0, yaw: -Math.PI / 2, hour: 14, day: 45, weather: 'sunny' },
  // Thames Street once more with friends and dogs aboard, close to the chase camera: what a player who has picked them up sees (U-087). Last, because they stay aboard.
  { name: 'thames-n-1300-riders', label: 'Thames St north 13:00, Amanda, Bibi and Teddy aboard', x: -105, z: -26, yaw: Math.PI, hour: 13, day: 330, weather: 'sunny', compare: true, riders: ['amanda', 'bibi', 'teddy'] },
];

// C-139: what tiles and distance tiers may change in a picture. Measured: 50 pixels of 576,000 and 12 in a block at most.
// A person 80 m away covers about 50 pixels in one or two 16 x 16 blocks, so a missing figure breaks the second limit
// even where the first still holds.
const MAX_CHANGED_SHARE = 0.0002;
const MAX_CHANGED_IN_BLOCK = 20;
/** From this share of a limit on, the log says which layer of figures the change comes from. */
const EXPLAIN_FROM = 0.75;
/** Two seconds of street at 60 ticks a second: the car has settled on its springs, the camera behind it, the road is wet in rain. */
const SETTLE_TICKS = 120;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const [width, height] = (process.env.REFSHOTS_SIZE ?? '960x600').split('x').map(Number);
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));

const riders = (process.env.REFSHOTS_RIDERS ?? '').split(',').filter(Boolean);
if (process.env.REFSHOTS_VEHICLE) await page.addInitScript((v) => localStorage.setItem('oamaru_1914_vehicle_v1', v), process.env.REFSHOTS_VEHICLE);
await page.goto(`${BASE_URL}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });

const budget = { generatedAt: new Date().toISOString(), baseUrl: BASE_URL, views: {} };
const shots = [];
const breakdown = {};
const only = process.env.REFSHOTS_ONLY?.split(',');
for (const name of only ?? []) if (!VIEWS.some((v) => v.name === name)) errors.push(`REFSHOTS_ONLY: no view ${name}`);
const views = VIEWS.filter((view) => !only || only.includes(view.name));

async function loadView(v) {
  const loaded = await page.evaluate(async (view) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, {
      x: view.x, z: view.z, yaw: view.yaw, speedMps: 0, gear: 'N', handbrakePos: 1,
      ignitionOn: true, engineRunning: true, rpm: 520,
    });
    Object.assign(st.date, { dayOfYear: view.day });
    // Do not carry captureState's live fog density back as an override: the requested weather must drive it.
    Object.assign(st.light, { timePreset: 'day', timeHour: view.hour, fogDensity: null });
    Object.assign(st.weather, { weather: view.weather, autoWeather: false });
    Object.assign(st.view, { cameraMode: 'chase', showHUD: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    if (view.riders.length) st.people.company = view.riders;
    const r = await q.loadScenario(st);
    return r && (r.ok ?? true);
  }, { ...v, riders: riders.length ? riders : (v.riders ?? []) });
  if (!loaded) errors.push(`${v.name}: loadScenario refused the view state`);
  // What is still on its way arrives in real time: nothing pending for two seconds. Then the street runs its own two.
  await page.evaluate(async () => {
    for (let quiet = 0; quiet < 8; quiet++) {
      if (window.__oamaruQa.stillLoading()) quiet = -1;
      await new Promise((r) => setTimeout(r, 250));
    }
  });
  await page.evaluate(async (ticks) => {
    await window.__oamaruQa.contactEngine();
    window.__oamaruQa.stepSim(ticks, 1 / 60);
  }, SETTLE_TICKS);
  const fogDensity = await page.evaluate(() => window.__oamaruQa.captureState().light.fogDensity);
  return { loaded, fogDensity };
}

for (const v of views) {
  const { loaded, fogDensity } = await loadView(v);
  const path = `${OUT}/${v.name}.png`;
  await page.screenshot({ path, timeout: 120_000 });
  const jpeg = await page.screenshot({ type: 'jpeg', quality: 70, timeout: 120_000 });
  const info = await page.evaluate(() => window.__oamaruQa.renderInfo?.() ?? null);
  breakdown[v.name] = await page.evaluate(() => window.__oamaruQa.renderBreakdown?.() ?? null);
  if (breakdown[v.name]) {
    const { kinds, actorsPerTier } = breakdown[v.name];
    console.log(`${v.name}: triangles/calls by kind, shadows in: ${kinds.map((k) => `${k.key} ${k.triangles + k.shadowTriangles}/${k.calls + k.shadowCalls}`).join(', ')}; actors per tier ${actorsPerTier.join('/')}`);
  } else errors.push(`${v.name}: renderBreakdown missing`);
  budget.views[v.name] = { label: v.label, loaded, fogDensity, ...(info ?? { error: 'renderInfo missing' }) };
  shots.push({ ...v, path, jpeg });
  console.log(`${v.name}: ${info ? `${info.drawCalls} calls, ${info.triangles} tris, ${info.programs} programs, ${info.textures} textures` : 'no renderInfo'}`);
}

// C-139: the same frame as the game draws it and with nothing left out, compared pixel by pixel. After all the budgets are
// read, because drawing the whole town loads textures that the views themselves never use.
const save = (name, pictures) =>
  pictures.forEach((url, i) => writeFileSync(`${OUT}/${name}-${i ? 'full' : 'drawn'}.png`, Buffer.from(url.split(',')[1], 'base64')));
const crops = [];
for (const v of views.filter((view) => view.compare)) {
  await loadView(v);
  const compare = (opts) => page.evaluate((o) => window.__oamaruQa.compareDrawBudget?.(o) ?? null, opts);
  const { pictures, ...still } = (await compare({})) ?? {};
  if (!pictures) {
    errors.push(`${v.name}: compareDrawBudget missing`);
    continue;
  }
  save(v.name, pictures);
  console.log(`${v.name}: drawn against full ${JSON.stringify(still)}`);
  const steps = [{ d: 0, ...still }];
  // Driving in: the camera runs forward from this view, 3 m a step, so a figure that changes tier between two steps is
  // judged where it changes. Figures only: the stills judge the tiles, and drawing the whole town 35 times took minutes.
  for (let d = 3; d <= (v.runInM ?? 0); d += 3) steps.push({ d, ...(await compare({ forwardM: d, pictures: false, tiles: false })) });
  const worst = steps.reduce((a, b) => (b.worstBlock > a.worstBlock ? b : a));
  const most = steps.reduce((a, b) => (b.changed > a.changed ? b : a));
  // Persist the numbers as well as printing them: a scoped proof must be auditable after the run.
  const drawBudget = { initial: still, steps, most, worst };
  budget.views[v.name].drawBudget = drawBudget;
  for (const s of new Set([most, worst])) {
    if (s.share < MAX_CHANGED_SHARE * EXPLAIN_FROM && s.worstBlock < MAX_CHANGED_IN_BLOCK * EXPLAIN_FROM) continue;
    const left = [];
    for (const layer of ['none', ...(await page.evaluate(() => window.__oamaruQa.figureLayers()))]) {
      // A figure keeps its shape until 5% past a tier line, so come from where the run-in came from.
      if (s.d) await compare({ forwardM: s.d - 3, pictures: false, tiles: false });
      const without = await compare({ forwardM: s.d, pictures: false, tiles: false, whole: [layer] });
      left.push(`${layer} ${without.changed}/${without.worstBlock}`);
    }
    console.log(`${v.name}: at ${s.d} m ${s.changed}/${s.worstBlock} at ${s.worstAt}; left with one layer whole: ${left.join(', ')}`);
  }
  if (v.runInM) {
    let switches = 0;
    steps.forEach((s, i) => (switches += i ? s.actorsPerTier.reduce((n, c, t) => n + Math.abs(c - steps[i - 1].actorsPerTier[t]), 0) / 2 : 0));
    drawBudget.switches = switches;
    console.log(`${v.name}: driving in ${v.runInM} m, ${steps.length} steps, about ${switches} tier changes; most pixels changed ${most.changed} (at ${most.d} m), most in one block ${worst.worstBlock} (at ${worst.d} m)`);
    console.log(`${v.name}: metres:changed/worst block ${steps.map((s) => `${s.d}:${s.changed}/${s.worstBlock}`).join(' ')}`);
    if (!switches) errors.push(`${v.name}: driving in crossed no tier line`);
    if (worst.d) await compare({ forwardM: worst.d - 3, pictures: false, tiles: false });
    const shown = await compare({ forwardM: worst.d });
    save(`${v.name}-run-in-worst`, shown.pictures);
    crops.push({ name: `${v.name} run-in at ${worst.d} m`, at: shown.worstAt, pictures: shown.pictures });
  }
  if (most.share > MAX_CHANGED_SHARE || worst.worstBlock > MAX_CHANGED_IN_BLOCK) errors.push(`${v.name}: the draw budget changes the picture (${most.changed} pixels, ${worst.worstBlock} in one block)`);
}
budget.pageErrors = errors;
writeFileSync(`${OUT}/budget.json`, JSON.stringify(budget, null, 2));
writeFileSync(`${OUT}/breakdown.json`, JSON.stringify(breakdown));

// Contact sheet: a plain HTML grid of the shots (JPEG, 2 columns of 720 x 450) at a fixed viewport,
// screenshotted after the game page is closed. A sheet failure is reported but does not fail the run:
// the per-view PNGs and budget.json are the evidence.
await page.close();
if (crops.length) {
  // The worst place of the run-in, 160 x 100 pixels enlarged four times: as drawn, then with nothing left out.
  const sheet = await browser.newPage({ viewport: { width: 1284, height: 400 * crops.length } });
  const cell = (url, [x, y]) => `<div style="width:640px;height:400px;overflow:hidden;position:relative"><img src="${url}" style="position:absolute;image-rendering:pixelated;width:${width * 4}px;left:${320 - x * 4}px;top:${200 - y * 4}px"></div>`;
  await sheet.setContent(`<body style="margin:0;background:#f0f;display:grid;grid-template-columns:640px 640px;column-gap:4px">${crops.map((c) => c.pictures.map((u) => cell(u, c.at)).join('')).join('')}</body>`);
  await sheet.waitForTimeout(500);
  const jpeg = await sheet.screenshot({ path: `${OUT}/run-in-worst.jpg`, type: 'jpeg', quality: 80 });
  if (process.env.REFSHOTS_LOG) {
    console.log('SHOT-BEGIN run-in-worst');
    const b64 = jpeg.toString('base64');
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log('SHOT-END run-in-worst');
  }
  await sheet.close();
}
try {
  const cells = shots
    .map(
      (s) =>
        `<figure style="margin:0;position:relative"><img style="width:720px;height:450px;display:block" src="data:image/jpeg;base64,${s.jpeg.toString('base64')}">` +
        `<figcaption style="position:absolute;left:8px;bottom:6px;background:#000a;padding:2px 6px">${s.label} · ${budget.views[s.name].drawCalls ?? '?'} calls</figcaption></figure>`
    )
    .join('');
  const rows = Math.ceil(shots.length / 2);
  const sheet = await browser.newPage({ viewport: { width: 1444, height: rows * 454 } });
  await sheet.setContent(
    `<html><body style="margin:0;background:#222;font:14px sans-serif;color:#eee;display:grid;grid-template-columns:720px 720px;gap:4px">${cells}</body></html>`
  );
  await sheet.screenshot({ path: `${OUT}/contact-sheet.png`, timeout: 60_000 });
  if (process.env.REFSHOTS_LOG) {
    const buf = await sheet.screenshot({ type: 'jpeg', quality: 55, timeout: 60_000 });
    const b64 = buf.toString('base64');
    console.log('SHOT-BEGIN refshots-contact-sheet');
    for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
    console.log('SHOT-END refshots-contact-sheet');
  }
} catch (e) {
  console.log(`contact sheet not made (shots and budget.json are kept): ${String(e).split('\n')[0]}`);
}
await browser.close();

let failed = errors.length > 0;
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
const baselinePath = process.env.REFSHOTS_BASELINE;
if (baselinePath && existsSync(baselinePath)) {
  const base = JSON.parse(readFileSync(baselinePath, 'utf8'));
  for (const line of overBudget(base, budget.views, breakdown)) {
    console.log(`BUDGET ${line}`);
    failed = true;
  }
} else if (baselinePath) {
  console.log(`no baseline at ${baselinePath}: budgets reported only`);
}
process.exit(failed ? 1 : 0);
