// C-141: before/after pictures of the street people. Bench line-ups (Vite dev server) and the same two street views in the game.
//   BENCH_URL=http://localhost:3000 GAME_URL=http://localhost:4173 GAME_OLD_URL=http://localhost:4174 node tools/visual/peopleshots.mjs
// Each picture is also printed as base64 JPEG between SHOT-BEGIN/SHOT-END lines when PEOPLE_LOG=1.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.PEOPLE_OUT ?? 'people-output';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const failed = [];
const log = async (name, buf) => {
  if (!process.env.PEOPLE_LOG) return;
  console.log(`SHOT-BEGIN ${name}`);
  const b64 = buf.toString('base64');
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
};

if (process.env.BENCH_URL) {
  const BENCH = [
    // Twice the size: hats, collars and necks are looked at here, from in front, three quarters, true profile and behind.
    ...[['', ''], ['-front', '&yaw=0'], ['-profile', '&yaw=1.5708'], ['-back', '&yaw=2.9'], ['-built', '&built=1']].map(([name, more]) => [`generated${name}`, `set=generated&w=2560&h=960${more}`, 2]),
    ['styles', 'set=styles'], ['styles-old', 'set=styles&old=1'],
    ['walk', 'set=walk&who=gentleman'], ['walk-old', 'set=walk&who=gentleman&old=1'],
    ['walk-lady', 'set=walk&who=lady&v=1'], ['react', 'set=react'],
    ['ladies', 'set=neighbours&who=lady'], ['workers', 'set=neighbours&who=worker'], ['gentlemen', 'set=neighbours&who=gentleman&yaw=-0.5'],
  ];
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  page.on('pageerror', (e) => failed.push(String(e)));
  for (const [name, query, size = 1] of BENCH) {
    await page.setViewportSize({ width: 1280 * size, height: 480 * size });
    await page.goto(`${process.env.BENCH_URL}/tools/visual/peoplebench/?${query}`);
    await page.waitForFunction(() => window.__benchReady, null, { timeout: 90_000 }).catch(() => failed.push(`${name}: bench not ready`));
    console.log(name, JSON.stringify(await page.evaluate(() => window.__benchInfo ?? null)));
    await log(name, await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 }));
  }
  await page.close();
}

// Loan & Mercantile group, two of them in generated bodies; then the Post Office arcade corner: the group on the footpath from the car beside it, then from 45 m down the street.
const STREET = [
  { name: 'group', x: -0.4, z: -3.6, yaw: Math.PI, mode: 'bonnet' },
  { name: 'near', x: -108.2, z: -27.5, yaw: Math.PI + 0.22, mode: 'bonnet' },
  { name: 'driving', x: -105, z: 12, yaw: Math.PI, mode: 'chase' },
];
for (const [label, url] of [['new', process.env.GAME_URL], ['old', process.env.GAME_OLD_URL]]) {
  if (!url) continue;
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  page.on('pageerror', (e) => failed.push(String(e)));
  await page.goto(`${url}/?qa=1&render=full`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
  for (const v of STREET) {
    await page.evaluate(async (view) => {
      const qa = window.__oamaruQa;
      await qa.loadScenario('criterion-wall');
      const st = JSON.parse(JSON.stringify(qa.captureState()));
      Object.assign(st.car, { x: view.x, z: view.z, yaw: view.yaw, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
      Object.assign(st.date, { dayOfYear: 45 });
      Object.assign(st.light, { timePreset: 'day', timeHour: 11 });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      Object.assign(st.view, { cameraMode: view.mode, showHUD: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      await qa.loadScenario(st);
    }, v);
    await page.waitForTimeout(5000);
    const b = await page.evaluate(() => window.__oamaruQa.renderBreakdown?.() ?? null);
    const people = b?.kinds.find((k) => k.key === 'people');
    console.log(`game-${v.name}-${label}: people ${people ? `${people.triangles + people.shadowTriangles} triangles, ${people.calls + people.shadowCalls} calls` : 'none'}`);
    await log(`game-${v.name}-${label}`, await page.screenshot({ path: `${OUT}/game-${v.name}-${label}.jpg`, type: 'jpeg', quality: 80, timeout: 120_000 }));
  }
  await page.close();
}
await browser.close();
if (failed.length) {
  console.error(failed.join('\n'));
  process.exit(1);
}
