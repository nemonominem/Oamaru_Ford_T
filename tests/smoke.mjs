// Browser smoke test of the built game: start screen, How to drive, Free drive, a few
// seconds of simulation, and no console or page errors.
//
// Needs a served build (npm run build && npx vite preview --port 4173) and Playwright:
//   npm install --no-save playwright && npx playwright install --with-deps chromium
//   BASE_URL=http://localhost:4173 node tests/smoke.mjs
// CHROMIUM_PATH can point at another Chromium binary. Screenshots go to SMOKE_OUT (default smoke-output/).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { MASTER_LEVEL, measureVoice } from './voiceAnalysis.mjs';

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

// SMOKE_LOG_SHOTS=1 also prints the scenario screenshots as small base64 JPEGs in the log, between
// SHOT-BEGIN/SHOT-END lines, so a reviewer who cannot download the artifact can still look at them.
async function logShot(name) {
  if (!process.env.SMOKE_LOG_SHOTS) return;
  const buf = await page.screenshot({ type: 'jpeg', quality: 50, timeout: 90_000 }).catch(() => null);
  if (!buf) return;
  const b64 = buf.toString('base64');
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
}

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
    await page.goto(`${BASE_URL}/?qa=1${process.env.SMOKE_QUERY ?? ''}`, { waitUntil: 'load' });
    await page.getByTestId('start-shield-modal').waitFor({ timeout: 60_000 });
    await page.locator('canvas').first().waitFor({ state: 'attached', timeout: 30_000 });
    await page.screenshot({ path: `${OUT}/1-start.png` });
  });

  await step('C-170 the browser tab shows the game\'s icon', async () => {
    // The preview server answers a missing file with the page itself, so the picture must decode, not just arrive.
    const icon = await page.evaluate(async () => {
      const img = new Image();
      img.src = document.querySelector('link[rel="icon"]').href;
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight };
    });
    if (icon.width < 180 || icon.width !== icon.height) throw new Error(`icon is ${icon.width} x ${icon.height}`);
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

  await step('C-098 Rapier works out the crashes', async () => {
    const want = /contacts=builtin/.test(process.env.SMOKE_QUERY ?? '') ? 'builtin' : 'rapier';
    const got = await page.evaluate(() => window.__oamaruQa.contactEngine());
    if (got !== want) throw new Error(`contact engine ${got}, expected ${want}`);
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

  // C-097: the engine and horn graphs rendered off line in the browser and measured (targets: MOOD.md section 2.0).
  await step('C-097 engine and bulb horn: heard, clear of clipping, cruise note near 120 Hz', async () => {
    const report = [];
    for (const [name, what] of [
      ['idle', { rpm: 520, throttle: 0.1, gear: 'N' }],
      ['cruise', { rpm: 950, throttle: 0.35, gear: 'HIGH' }],
      ['low', { rpm: 1100, throttle: 0.5, gear: 'LOW' }],
      ['full', { rpm: 1800, throttle: 1, gear: 'HIGH' }],
      ['horn', { horn: 0 }],
    ]) {
      const samples = await page.evaluate((w) => window.__oamaruQa.renderVoice(w, 2), what);
      const m = measureVoice(samples.map((v) => v * MASTER_LEVEL * (name === 'horn' ? 0.5 : 1)), 24000);
      const bands = [[20, 80], [80, 200], [200, 500], [500, 2000], [2000, 6000]].map(([a, b]) => Math.round(100 * m.share(a, b)));
      report.push({ name, ...m, bands });
      steps.push(`      ${name}: ${m.rmsDb.toFixed(1)} dBFS, peak ${m.peak.toFixed(2)}, tone ${m.toneHz.toFixed(0)} Hz, bands ${bands.join('/')}%`);
    }
    const by = Object.fromEntries(report.map((r) => [r.name, r]));
    for (const r of report) {
      if (!(r.rmsDb > -42)) throw new Error(`${r.name} is silent (${r.rmsDb.toFixed(1)} dBFS)`);
      if (!(r.peak < 0.7)) throw new Error(`${r.name} peaks at ${r.peak.toFixed(2)}`);
    }
    if (by.cruise.toneHz < 105 || by.cruise.toneHz > 140) throw new Error(`cruise tone ${by.cruise.toneHz.toFixed(0)} Hz`);
    if (by.cruise.bands[3] < 25 || by.cruise.bands[3] > 55) throw new Error(`cruise 500-2000 Hz ${by.cruise.bands[3]}%`);
    if (!(by.full.rmsDb > by.idle.rmsDb + 4)) throw new Error('full throttle is not louder than idle');
  });

  // C-097 part 2, C-059: street scenes through the real graph, off line, measured at the master bus.
  await step('C-059 street: carts heard by surface and side, quiet at night, 16 voices at most, clear of clipping', async () => {
    const cart = (dx, dz = 0, speedMps = 2.8) => ({ kind: 'cart', dx, dz, speedMps });
    const thames = { listener: { x: -104, z: -40, yaw: 0 }, hour: 10, weekday: 'Monday', wetness: 0, snowCover: 0, surface: 'macadam' };
    const busy = [cart(-4), cart(5, 4), cart(-6, 9, 3.1), cart(8, -12, 2.4), cart(3, 16), { kind: 'horse', dx: 4, dz: -5, speedMps: 7 }, { kind: 'bicycle', dx: 3, dz: 6, speedMps: 4 }];
    const scenes = {
      'empty 10 a.m.': { ...thames, street: [] },
      'empty 3 a.m.': { ...thames, hour: 3, street: [] },
      'dray on shingle': { ...thames, street: [cart(-4)] },
      'dray on setts': { ...thames, surface: 'cobbles', street: [cart(-4)] },
      'dray on planks': { ...thames, surface: 'wharf', street: [cart(-4)] },
      'dray 30 m off': { ...thames, surface: 'cobbles', street: [cart(-30)] },
      'dray, speech on': { ...thames, surface: 'cobbles', street: [cart(-4)], duck: 0.5 },
      'busy, dog, snort': { ...thames, surface: 'cobbles', street: busy, dog: { strength: 1, pan: 0.4 }, snort: { strength: 1, pan: -0.4 } },
    };
    const by = {};
    for (const [name, scene] of Object.entries(scenes)) {
      const r = await page.evaluate((s) => window.__oamaruQa.renderStreet(s, 4), scene);
      const side = (samples) => measureVoice(samples.slice(24000).map((v) => v * MASTER_LEVEL), 24000);
      const [left, right] = [side(r.left), side(r.right)];
      by[name] = { ...r, l: left, r: right, db: 10 * Math.log10((10 ** (left.rmsDb / 10) + 10 ** (right.rmsDb / 10)) / 2) };
      const bands = [[20, 200], [200, 700], [700, 2000], [2000, 8000]].map(([a, b]) => Math.round(100 * right.share(a, b)));
      steps.push(`      ${name}: ${by[name].db.toFixed(1)} dBFS (left ${left.rmsDb.toFixed(1)}, right ${right.rmsDb.toFixed(1)}), peak ${Math.max(left.peak, right.peak).toFixed(2)}, bands ${bands.join('/')}%, ${r.most} voices: ${r.heard.join(', ')}`);
    }
    const must = (ok, what) => { if (!ok) throw new Error(what); };
    for (const [name, s] of Object.entries(by)) {
      must(s.db > -75, `${name} is silent (${s.db.toFixed(1)} dBFS)`);
      must(s.most <= 16, `${name}: ${s.most} voices`);
    }
    must(by['empty 10 a.m.'].db < -40, 'the background is not quiet');
    must(!by['empty 3 a.m.'].heard.includes('farCarts'), 'carts about before dawn');
    must(by['dray on setts'].db > by['empty 10 a.m.'].db + 6, 'a dray alongside does not stand out');
    must(by['dray on setts'].r.rmsDb > by['dray on setts'].l.rmsDb + 6, 'the dray on the right is not heard on the right');
    must(by['dray on setts'].db > by['dray 30 m off'].db + 10, 'distance does not quieten');
    must(by['dray on planks'].r.share(20, 700) > by['dray on shingle'].r.share(20, 700) + 0.2, 'planks sound like shingle');
    must(Math.abs(by['dray on setts'].db - by['dray, speech on'].db - 6) < 2, 'the street does not step back under speech');
    // That street with the engine flat out and the horn, added sample by sample (not the pipes, rain or crowd).
    const loudest = await page.evaluate(async ([engine]) => [await window.__oamaruQa.renderVoice(engine, 3), await window.__oamaruQa.renderVoice({ horn: 0 })], [{ rpm: 1800, throttle: 1, gear: 'HIGH' }]);
    let peak = 0;
    by['busy, dog, snort'].right.slice(24000).forEach((v, i) => {
      peak = Math.max(peak, MASTER_LEVEL * Math.abs(v + (loudest[0][i] ?? 0) + 0.5 * (loudest[1][i % 24000] ?? 0)));
    });
    steps.push(`      busy street, engine flat out and horn: peak ${peak.toFixed(2)}`);
    must(peak < 0.98, `clips at ${peak.toFixed(2)}`);
    const live = await page.evaluate(() => window.__oamaruQa.audio());
    must(live.street.limit === 16 && live.street.playing.length <= 16, `live street ${JSON.stringify(live.street)}`);
    steps.push(`      live: context ${live.contextState}, playing ${live.street.playing.map((v) => v.sound).join(', ') || 'nothing'}`);
  });

  // C-153: the sea, gulls and far dogs at places on the real map, through the real graph, off line.
  await step('C-153 open air: the sea loud on the quay and faint in Thames Street, on its own side, no gulls at night', async () => {
    const place = (x, z, more = {}) => ({ listener: { x, z, yaw: 0 }, hour: 12, weekday: 'Wednesday', windMps: 5, raining: false, ...more });
    const scenes = {
      'quay, noon': place(95, 30),
      'quay, turned round': place(95, 30, { listener: { x: 95, z: 30, yaw: Math.PI } }),
      'quay, a gale': place(95, 30, { windMps: 14 }),
      'quay, speech on': place(95, 30, { duck: 0.5 }),
      'wharf head, noon': place(150, 0),
      'Thames Street, noon': place(-104, -40),
      'Thames Street, a dog at the car': place(-104, -40, { dog: { strength: 0.8, pan: 0.6 } }),
      'hill road, 1 a.m.': place(95, 150, { hour: 1 }),
    };
    const by = {};
    for (const [name, scene] of Object.entries(scenes)) {
      const r = await page.evaluate((s) => window.__oamaruQa.renderOpenAir(s, 30), scene);
      const master = 20 * Math.log10(MASTER_LEVEL);
      by[name] = { ...r, l: r.leftDb + master, r: r.rightDb + master, db: 10 * Math.log10((10 ** (r.leftDb / 10) + 10 ** (r.rightDb / 10)) / 2) + master };
      steps.push(`      ${name}: ${by[name].db.toFixed(1)} dBFS (left ${by[name].l.toFixed(1)}, right ${by[name].r.toFixed(1)}), peak ${(r.peak * MASTER_LEVEL).toFixed(3)}, ${r.most} at once: ${r.heard.join(', ') || 'nothing'}`);
    }
    const must = (ok, what) => { if (!ok) throw new Error(what); };
    const quay = by['quay, noon'];
    must(quay.db > -70, `the sea is silent on the quay (${quay.db.toFixed(1)} dBFS)`);
    must(quay.heard.includes('the sea, far') && quay.heard.includes('a wave breaking') && quay.heard.includes('water on the piles'), `on the quay: ${quay.heard.join(', ')}`);
    must(by['wharf head, noon'].heard.includes('water on the piles'), 'no water on the piles at the wharf head');
    must(by['wharf head, noon'].heard.includes('hawsers creaking') && !quay.heard.includes('hawsers creaking'), 'the hawsers are not heard beside the ship, or are heard from the quay road');
    must(quay.db > by['Thames Street, noon'].db + 10, 'the sea is as loud in Thames Street as on the quay');
    must(!by['Thames Street, noon'].heard.includes('water on the piles'), 'water laps in Thames Street');
    // Facing yaw 0 there the sea is on one side; turned round, on the other.
    must(Math.abs(quay.l - quay.r) > 3, 'the sea is on no side');
    must(Math.sign(quay.l - quay.r) === -Math.sign(by['quay, turned round'].l - by['quay, turned round'].r), 'the sea does not change sides when the driver turns round');
    must(by['quay, a gale'].db > quay.db + 2, 'a gale does not raise the sea');
    must(Math.abs(quay.db - by['quay, speech on'].db - 6) < 2.5, 'the sea does not step back under speech');
    must(by['Thames Street, a dog at the car'].heard.includes('a dog answering'), 'no dog answers');
    must(!by['Thames Street, noon'].heard.includes('a dog answering'), 'a dog answers nothing');
    must(!by['hill road, 1 a.m.'].heard.includes('a gull'), 'gulls at 1 a.m.');
    for (const [name, s] of Object.entries(by)) {
      must(s.most <= 9, `${name}: ${s.most} at once`);
      must(s.peak * MASTER_LEVEL < 0.25, `${name} peaks at ${(s.peak * MASTER_LEVEL).toFixed(2)}`);
    }
    const live = await page.evaluate(() => window.__oamaruQa.audio());
    must(Array.isArray(live.openAir), `live open air ${JSON.stringify(live.openAir)}`);
    steps.push(`      live: ${live.openAir.map((v) => v.call).join(', ') || 'nothing'}`);
  });

  // C-102: jump to the Thames Street north barrier in Pre-Race and drive into it with a real held W key.
  await step('U-062 cart horses: the generated horse in harness on every cart, at a trot, no planted hoof slides', async () => {
    await page.waitForFunction(() => window.__oamaruQa.cartHorses().every((h) => h.skinned), null, { timeout: 60_000 });
    await page.evaluate(async () => {
      const q = window.__oamaruQa;
      await q.loadScenario('criterion-wall');
      const st = JSON.parse(JSON.stringify(q.captureState()));
      const d = st.world.traffic.drays.find((o) => o.id === 'dray-1');
      // Parked well behind the milk cart, in sight of its horse.
      Object.assign(st.car, { x: d.x - Math.sin(d.yaw) * 12, z: d.z - Math.cos(d.yaw) * 12, yaw: d.yaw, speedMps: 0, gear: 'N', handbrakePos: 1 });
      await q.loadScenario(st);
      q.stepSim(60, 1 / 60);
      q.cartHorses();
    });
    let trotting = 0;
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      const horses = await page.evaluate(() => (window.__oamaruQa.stepSim(5, 1 / 60), window.__oamaruQa.cartHorses()));
      for (const h of horses) {
        worst = Math.max(worst, h.slipM);
        if (h.speedMps > 2.2 && h.trot > 0.9) trotting++;
      }
    }
    console.log(`U-062: worst slide of a planted hoof ${(worst * 1000).toFixed(1)} mm, ${trotting} sightings of a trotting cart horse`);
    if (worst > 0.01) throw new Error(`a planted hoof moved ${(worst * 1000).toFixed(1)} mm`);
    if (!trotting) throw new Error('no cart horse trots at cart speed');
    await logShot('u062-cart-horse');
  });

  await step('C-102 Pre-Race Thames north barrier: car stops at the visible dray, not the hidden wing', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('thames-north-blockade'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.evaluate(() => window.__oamaruQa.staticContactLog(true));
    await page.evaluate(() => window.__oamaruQa.contactLog(true));
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(480, 1 / 60));
    await page.keyboard.up('KeyW');
    const car = await page.evaluate(() => window.__oamaruQa.captureState().car);
    const log = await page.evaluate(() => window.__oamaruQa.staticContactLog());
    const dyn = await page.evaluate(() => window.__oamaruQa.contactLog());
    await page.screenshot({ path: `${OUT}/5-c102-thames-north-dray.png`, timeout: 90_000 }).catch(() => {});
    await logShot('5-c102-thames-north-dray');
    const labels = log.map((e) => e.label);
    // The hidden Race wing (front face z -156) must not stop the car.
    if (labels.includes('Thames North End Barrier')) throw new Error(`stopped by the hidden wing: ${JSON.stringify(log)}`);
    // C-123: the stop is the visible dray, or its horse standing in the shafts (since C-123 the car meets
    // the horse with its whole body; before, the car's front corner went into the horse).
    const atDray = labels.includes('thames-north-end parked dray') || dyn.some((e) => e.actorType === 'horse');
    if (!atDray) throw new Error(`static stops: ${JSON.stringify(log)}; contacts: ${JSON.stringify(dyn.slice(-3))}`);
    const bumperZ = car.z - 1.74;
    if (!(bumperZ < -156.5)) throw new Error(`car bumper stopped at z ${bumperZ.toFixed(2)}, short of the dray`);
  });

  // U-056: drive into the north edge of the world; the stop is the farm fence drawn there.
  await step('U-056 north edge: car stops at the boundary fence', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('north-edge-fence'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.evaluate(() => window.__oamaruQa.staticContactLog(true));
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(480, 1 / 60));
    await page.keyboard.up('KeyW');
    const car = await page.evaluate(() => window.__oamaruQa.captureState().car);
    const log = await page.evaluate(() => window.__oamaruQa.staticContactLog());
    await page.screenshot({ path: `${OUT}/6-u056-north-edge-fence.png`, timeout: 90_000 }).catch(() => {});
    await logShot('6-u056-north-edge-fence');
    // C-123: fence posts are solid too (propColliders.ts), so the stop may be a post of the fence itself.
    if (!log.some((e) => e.label === 'World edge' || e.label === 'boundary-fence')) throw new Error(`static stops: ${JSON.stringify(log)}`);
    if (!(car.z < -171.5)) throw new Error(`car stopped at z ${car.z.toFixed(2)}, short of the edge`);
  });

  // U-063: run the piper over at 15 mph with real input; while he is down his lying body touches no
  // prop or wall (piperLanding.ts), checked every half second of the 6.5 s down time; the pipes are cut and
  // courtesy drops by 16 (C-075).
  await step('U-063 piper knockdown: he lies clear of props and walls while down', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('piper-knockdown'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.keyboard.down('KeyW');
    // One frame per step, as QA.md knockPiperForQa does: the hit is tested once per traffic update.
    const hit = await page.evaluate(() => {
      const q = window.__oamaruQa;
      for (let i = 0; i < 180; i++) {
        q.stepSim(1, 1 / 60);
        const p = q.snapshot().piper;
        if (p?.down || p?.state === 'down') return { frame: i, piper: p };
      }
      const s = q.snapshot();
      return { frame: -1, piper: s.piper, car: s.car ?? null };
    });
    await page.keyboard.up('KeyW');
    if (hit.frame < 0) throw new Error(`the piper was not knocked down within 3 s at 15 mph: ${JSON.stringify(hit).slice(0, 400)}`);
    console.log(`      knocked down at frame ${hit.frame}, lyingClear ${hit.piper.lyingClear}`);
    const after = await page.evaluate(() => {
      window.__oamaruQa.stepSim(3, 1 / 60);
      return { courtesy: window.__oamaruQa.captureState().car.courtesyScore, pipes: window.__oamaruQa.audio().gains.bagpipes };
    });
    if (after.courtesy > 84.5) throw new Error(`courtesy ${after.courtesy} after the knockdown, expected 84 or less`);
    if (after.pipes > 0.001) throw new Error(`bagpipes still at ${after.pipes}`);
    const seen = [];
    for (let i = 0; i < 12; i++) {
      const p = await page.evaluate(() => window.__oamaruQa.snapshot().piper);
      if (!p.down) break;
      seen.push(p.lyingClear);
      if (p.lyingClear === false) throw new Error(`piper lies inside a prop or wall at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
      await page.evaluate(() => window.__oamaruQa.stepSim(30, 1 / 60));
    }
    console.log(`      piper down samples: ${seen.length}, all clear`);
    await page.screenshot({ path: `${OUT}/7-u063-piper-down.png`, timeout: 90_000 }).catch(() => {});
    await logShot('7-u063-piper-down');
    if (seen.length < 3) throw new Error(`piper got up after ${seen.length} samples (expected about 6.5 s down)`);
  });

  // U-031: off the end of Sumpter Wharf: no invisible wall; fall, splash, sink, Game over card, Restart here.
  await step('U-031 wharf edge: car goes into the harbour, Game over, Restart here', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('wharf-edge'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(60, 1 / 60));
    await page.keyboard.up('KeyW');
    await page.evaluate(() => window.__oamaruQa.stepSim(420, 1 / 60));
    const p = await page.evaluate(() => window.__oamaruQa.harbourPlunge());
    const card = await page.evaluate(() => document.querySelector('[data-qa="harbour-game-over"]')?.textContent ?? '');
    await page.screenshot({ path: `${OUT}/7-u031-wharf-edge.png`, timeout: 90_000 }).catch(() => {});
    await logShot('7-u031-wharf-edge');
    if (!p) throw new Error('the car never left the wharf');
    if (!p.gameOver) throw new Error(`no game over after 8 s: phase ${p.phase}, ${JSON.stringify(p.car)}`);
    if (p.splashSeq !== 1) throw new Error(`splashSeq ${p.splashSeq}`);
    if (!card.includes('Game over') || !card.includes('Restart here')) throw new Error(`card: "${card}"`);
    const back = await page.evaluate(() => window.__oamaruQa.harbourRestart());
    await page.evaluate(() => window.__oamaruQa.stepSim(30, 1 / 60));
    const after = await page.evaluate(() => ({
      plunge: window.__oamaruQa.harbourPlunge(),
      car: window.__oamaruQa.captureState().car,
      card: !!document.querySelector('[data-qa="harbour-game-over"]'),
    }));
    if (after.plunge || after.card) throw new Error(`still in the harbour after Restart here: ${JSON.stringify(after.plunge)}`);
    if (!(after.car.x > 150 && after.car.x < 166 && Math.abs(after.car.z) < 6)) throw new Error(`restart at ${JSON.stringify(back)}`);
    if (after.car.engineRunning) throw new Error('engine running after Restart here');
  });

  // U-058: Harbour Street runs level onto Sumpter Wharf (no seawall across the wharf mouth), and back off it.
  // Real held W; the scenario poses are 13 m short of the deck facing the harbour, and on the deck facing inland.
  await step('U-058 wharf head: drive from Harbour St onto Sumpter Wharf and back, level, no wall', async () => {
    const legs = [
      { id: 'wharf-head', shot: '8-u058-wharf-in', done: (c) => c.x > 110 },
      { id: 'wharf-head-out', shot: '9-u058-wharf-out', done: (c) => c.x < 100 },
    ];
    for (const leg of legs) {
      const res = await page.evaluate((id) => window.__oamaruQa.loadScenario(id), leg.id);
      if (res && res.ok === false) throw new Error(`loadScenario ${leg.id}: ${res.error}`);
      // U-059: keep the shunter in the yard while the car drives the wharf mouth.
      await page.evaluate(() => window.__oamaruQa.placeShunter?.(10));
      await page.evaluate(() => window.__oamaruQa.staticContactLog(true));
      await page.evaluate(() => window.__oamaruQa.stepSim(6, 1 / 60));
      // Same pose, both cameras: driver view first, then chase.
      await page.keyboard.press('Digit1');
      await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
      await page.screenshot({ path: `${OUT}/${leg.shot}-cockpit.png`, timeout: 90_000 }).catch(() => {});
      await logShot(`${leg.shot}-cockpit`);
      await page.keyboard.press('Digit2');
      await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
      await page.screenshot({ path: `${OUT}/${leg.shot}-chase.png`, timeout: 90_000 }).catch(() => {});
      await logShot(`${leg.shot}-chase`);
      let prevY = (await page.evaluate(() => window.__oamaruQa.captureState().car)).y;
      let maxJump = 0;
      let car = null;
      await page.keyboard.down('KeyW');
      for (let chunk = 0; chunk < 32; chunk++) {
        await page.evaluate(() => window.__oamaruQa.stepSim(15, 1 / 60));
        car = await page.evaluate(() => window.__oamaruQa.captureState().car);
        maxJump = Math.max(maxJump, Math.abs(car.y - prevY));
        prevY = car.y;
        if (leg.done(car)) break;
      }
      await page.keyboard.up('KeyW');
      const log = await page.evaluate(() => window.__oamaruQa.staticContactLog());
      await page.screenshot({ path: `${OUT}/${leg.shot}-driven.png`, timeout: 90_000 }).catch(() => {});
      await logShot(`${leg.shot}-driven`);
      console.log(`U-058 ${leg.id}: end x ${car.x.toFixed(2)} z ${car.z.toFixed(2)} y ${car.y.toFixed(3)}, max y jump ${maxJump.toFixed(3)} m, static ${JSON.stringify(log)}`);
      if (log.length) throw new Error(`${leg.id}: static contact ${JSON.stringify(log)}`);
      if (!leg.done(car)) throw new Error(`${leg.id}: car ended at x ${car.x.toFixed(2)}`);
      if (maxJump > 0.15) throw new Error(`${leg.id}: car jumped ${maxJump.toFixed(3)} m in 0.25 s (a step at the wharf head)`);
    }
  });

  // U-059: the harbour line runs along the quay and onto Sumpter Wharf; the shunter on it is solid.
  await step('U-059 harbour line: rails along the quay onto the wharf, shunter on the curve, shunter is solid', async () => {
    const hasShunter = await page.evaluate(() => typeof window.__oamaruQa.placeShunter === 'function');
    // 1. The quay and the wharf mouth, shunter on the curve.
    let res = await page.evaluate(() => window.__oamaruQa.loadScenario('harbour-rail-quay'));
    if (res && res.ok === false) throw new Error(`loadScenario harbour-rail-quay: ${res.error}`);
    if (hasShunter) await page.evaluate(() => window.__oamaruQa.placeShunter(103.6));
    await page.evaluate(() => window.__oamaruQa.stepSim(4, 1 / 60));
    await page.keyboard.press('Digit2');
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await page.screenshot({ path: `${OUT}/10-u059-quay-chase.png`, timeout: 90_000 }).catch(() => {});
    await logShot('10-u059-quay-chase');
    await page.keyboard.press('Digit1');
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await logShot('10-u059-quay-cockpit');
    const onCurve = hasShunter ? await page.evaluate(() => window.__oamaruQa.shunter()) : null;
    // C-158: the same view with the train back in the yard: the rails must read in the dark setts, all the way round.
    if (hasShunter) await page.evaluate(() => window.__oamaruQa.placeShunter(30));
    await page.evaluate(() => window.__oamaruQa.stepSim(4, 1 / 60));
    await logShot('10-c158-quay-rails-cockpit');
    await page.keyboard.press('Digit2');
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await logShot('10-c158-quay-rails-chase');
    // 2. On the wharf, shunter alongside, looking back to town.
    res = await page.evaluate(() => window.__oamaruQa.loadScenario('wharf-head-out'));
    if (res && res.ok === false) throw new Error(`loadScenario wharf-head-out: ${res.error}`);
    if (hasShunter) await page.evaluate(() => window.__oamaruQa.placeShunter(128.6));
    await page.evaluate(() => window.__oamaruQa.stepSim(4, 1 / 60));
    await page.keyboard.press('Digit2');
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await logShot('11-u059-wharf-train-chase');
    if (!hasShunter) throw new Error('no __oamaruQa.placeShunter: the harbour line is not built (before U-059)');
    console.log(`U-059 shunter on the curve: ${JSON.stringify(onCurve)}`);
    if (!(onCurve.loco.x > 100 && onCurve.loco.x < 108.5 && onCurve.loco.z > -10.5 && onCurve.loco.z < -2.5)) {
      throw new Error(`shunter not on the wharf-mouth curve: ${JSON.stringify(onCurve.loco)}`);
    }
    // 3. Drive into the wagon on the wharf with a held W.
    res = await page.evaluate(() => window.__oamaruQa.loadScenario('harbour-rail-shunter'));
    if (res && res.ok === false) throw new Error(`loadScenario harbour-rail-shunter: ${res.error}`);
    await page.evaluate(() => window.__oamaruQa.placeShunter(164.2));
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await page.evaluate(() => window.__oamaruQa.contactLog(true));
    await page.evaluate(() => window.__oamaruQa.staticContactLog(true));
    await page.keyboard.down('KeyW');
    let car = null;
    let hit = false;
    for (let chunk = 0; chunk < 40 && !hit; chunk++) {
      await page.evaluate(() => window.__oamaruQa.stepSim(15, 1 / 60));
      const log = await page.evaluate(() => window.__oamaruQa.contactLog());
      hit = log.some((e) => e.kind === 'vehicle' && e.actorType === null && e.x > 130);
    }
    await page.evaluate(() => window.__oamaruQa.stepSim(30, 1 / 60));
    await page.keyboard.up('KeyW');
    car = await page.evaluate(() => window.__oamaruQa.captureState().car);
    const train = await page.evaluate(() => window.__oamaruQa.shunter());
    await page.keyboard.press('Digit2');
    await page.evaluate(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await logShot('12-u059-shunter-solid');
    // Last wagon: an L class, 2.665 m from its centre to its buffer face (src/sim/railStock.ts, U-060).
    const wagonRear = train.wagon.x - 2.665;
    console.log(`U-059 shunter hit: ${hit}, car x ${car.x.toFixed(2)} z ${car.z.toFixed(2)}, wagon rear x ${wagonRear.toFixed(2)}`);
    if (!hit) throw new Error(`no contact with the shunter; car ended at x ${car.x.toFixed(2)}, wagon rear ${wagonRear.toFixed(2)}`);
    if (!(car.x + 1.74 < wagonRear + 0.35)) throw new Error(`car front ${(car.x + 1.74).toFixed(2)} inside the wagon (rear ${wagonRear.toFixed(2)})`);
  });

  // C-145: the paddock sheep, from grazing to a bolt, with the car driven past them by the keys.
  await step('C-145 paddock sheep: the generated ewe, grazing; the car drives by and they gallop off inside their paddocks', async () => {
    const q = (fn, arg) => page.evaluate(fn, arg);
    const res = await q(() => window.__oamaruQa.loadScenario('wanbrow-paddock'));
    if (res && res.ok === false) throw new Error(`loadScenario wanbrow-paddock: ${res.error}`);
    await page.waitForFunction(() => window.__oamaruQa.sheep().every((s) => s.model), null, { timeout: 120_000 });
    await q(() => window.__oamaruQa.stepSim(30, 1 / 60));
    const calm = (await q(() => window.__oamaruQa.sheep())).slice(0, 11);
    if (calm.some((s) => s.panicSec > 0)) throw new Error(`frightened by a parked car: ${JSON.stringify(calm)}`);
    if (!calm.some((s) => s.seen)) throw new Error('no sheep in view');
    if (calm.some((s) => s.seen && !['graze', 'idle'].includes(s.pose))) throw new Error('a calm sheep is walking');
    await page.screenshot({ path: `${OUT}/16-c145-sheep-calm.png`, timeout: 90_000 }).catch(() => {});
    await logShot('16-c145-sheep-calm');
    await page.keyboard.down('KeyW');
    let gallop = null;
    for (let k = 0; k < 40 && !gallop; k++) {
      await q(() => window.__oamaruQa.stepSim(15, 1 / 60));
      const now = (await q(() => window.__oamaruQa.sheep())).slice(0, 11);
      if (now.filter((s) => s.seen && s.pose === 'gallop').length >= 2) gallop = now;
    }
    await page.screenshot({ path: `${OUT}/17-c145-sheep-bolt.png`, timeout: 90_000 }).catch(() => {});
    await logShot('17-c145-sheep-bolt');
    await page.keyboard.up('KeyW');
    if (!gallop) throw new Error(`nobody galloped: ${JSON.stringify(await q(() => window.__oamaruQa.sheep()))}`);
    // They have only just set off: give them a second and a half to get somewhere.
    await q(() => window.__oamaruQa.stepSim(90, 1 / 60));
    gallop = (await q(() => window.__oamaruQa.sheep())).slice(0, 11);
    const moved = gallop.filter((s, i) => Math.hypot(s.x - calm[i].x, s.z - calm[i].z) > 1).length;
    if (moved < 2) throw new Error(`only ${moved} sheep moved`);
    if (gallop.some((s, i) => (i < 4 ? s.z > 106.01 : i < 7 ? s.z < 126.79 || s.z > 150.01 : s.z < 161.99))) throw new Error('a sheep left its paddock');
  });

  // C-026: the Thames Street level crossing. The train is put on the line with runTrain; the car is driven by keys.
  await step('C-026 level crossing: open, held by the keeper, train passes, the road opens again', async () => {
    const q = (fn, arg) => page.evaluate(fn, arg);
    const res = await q(() => window.__oamaruQa.loadScenario('level-crossing'));
    if (res && res.ok === false) throw new Error(`loadScenario level-crossing: ${res.error}`);
    const both = async (name) => {
      for (const [key, view] of [['Digit1', 'cockpit'], ['Digit2', 'chase']]) {
        await page.keyboard.press(key);
        await q(() => window.__oamaruQa.stepSim(2, 1 / 60));
        await page.screenshot({ path: `${OUT}/${name}-${view}.png`, timeout: 90_000 }).catch(() => {});
        await logShot(`${name}-${view}`);
      }
    };
    await q(() => window.__oamaruQa.stepSim(6, 1 / 60));
    await both('13-c026-open');
    const parkedZ = await q(() => window.__oamaruQa.captureState().car.z);
    if (!(await q(() => window.__oamaruQa.runTrain('yard-in-pm', 92)))) throw new Error('runTrain refused yard-in-pm');
    await q(() => window.__oamaruQa.stepSim(330, 1 / 60));
    let r = await q(() => window.__oamaruQa.railway());
    if (!r.crossings[0].closed || !r.train.whistled) throw new Error(`not held: ${JSON.stringify(r.crossings[0])}`);
    await both('14-c026-held');
    for (let k = 0; k < 90; k++) {
      await q(() => window.__oamaruQa.stepSim(15, 1 / 60));
      r = await q(() => window.__oamaruQa.railway());
      if (!r.vehicles.length || Math.abs(r.vehicles[1].x + 104) < 3) break;
    }
    if (!r.vehicles.length) throw new Error('the train never reached the road');
    await both('15-c026-train');
    let opened = -1;
    for (let k = 0; k < 60 && opened < 0; k++) {
      await q(() => window.__oamaruQa.stepSim(30, 1 / 60));
      if (!(await q(() => window.__oamaruQa.railway())).crossings[0].closed) opened = k / 2;
    }
    if (opened < 0) throw new Error('the road never opened again');
    const moved = Math.abs((await q(() => window.__oamaruQa.captureState().car.z)) - parkedZ);
    if (moved > 0.5) throw new Error(`the parked car was shoved ${moved.toFixed(1)} m`);
  });

  await step('C-026 the train is solid to a car driven past the flag, and a car that stops for the flag gets across', async () => {
    const q = (fn, arg) => page.evaluate(fn, arg);
    const start = async () => {
      const res = await q(() => window.__oamaruQa.loadScenario('level-crossing-drive'));
      if (res && res.ok === false) throw new Error(`loadScenario level-crossing-drive: ${res.error}`);
      await q(() => window.__oamaruQa.contactLog(true));
      await q(() => window.__oamaruQa.runTrain('goods-up', 6));
    };
    const look = () =>
      q(() => ({
        car: window.__oamaruQa.captureState().car,
        rail: window.__oamaruQa.railway(),
        hits: window.__oamaruQa.contactLog().filter((e) => e.kind === 'vehicle' && e.actorType === null && Math.abs(e.z + 104) < 8),
      }));
    // 1. W held past the flag: the wagons are crossing when the car gets there, and it meets their side.
    await start();
    await page.keyboard.down('KeyW');
    let s = null;
    for (let k = 0; k < 60; k++) {
      await q(() => window.__oamaruQa.stepSim(6, 1 / 60));
      s = await look();
      if (s.hits.length) break;
    }
    await logShot('16-c026-train-solid');
    await page.keyboard.up('KeyW');
    if (!s.hits.length) throw new Error(`no contact with the train; car at z ${s.car.z.toFixed(1)}, train ${JSON.stringify(s.rail.vehicles[0])}`);
    // Its nose is about 1.7 m ahead of its centre and a wagon's side 1.1 m from the middle of the track.
    console.log(`C-026 car met the train at x ${s.car.x.toFixed(2)}, z ${s.car.z.toFixed(2)}`);
    if (s.car.z > -104 - 1.1 - 1.2) throw new Error(`car inside the train: z ${s.car.z.toFixed(2)}`);
    // 2. S held from the start: the car stops short; when the road opens W takes it over the rails untouched.
    await start();
    await page.keyboard.down('KeyS');
    for (let k = 0; k < 20; k++) {
      await q(() => window.__oamaruQa.stepSim(6, 1 / 60));
      s = await look();
      if (s.car.speedMps < 0.3) break;
    }
    await page.keyboard.up('KeyS');
    const stoppedAt = s.car.z;
    if (stoppedAt > -110) throw new Error(`stopped at z ${stoppedAt.toFixed(1)}, past the flag`);
    for (let k = 0; k < 80 && s.rail.crossings[0].closed; k++) {
      await q(() => window.__oamaruQa.stepSim(30, 1 / 60));
      s = await look();
    }
    await page.keyboard.down('KeyW');
    for (let k = 0; k < 60 && s.car.z < -98; k++) {
      await q(() => window.__oamaruQa.stepSim(15, 1 / 60));
      s = await look();
    }
    await page.keyboard.up('KeyW');
    console.log(`C-026 stopped at z ${stoppedAt.toFixed(1)}, then drove to z ${s.car.z.toFixed(1)}, contacts ${s.hits.length}`);
    if (s.car.z < -98) throw new Error(`did not get across: z ${s.car.z.toFixed(1)}`);
  });

  await step('C-026 the keeper holds the racers', async () => {
    const q = (fn, arg) => page.evaluate(fn, arg);
    const res = await q(() => window.__oamaruQa.loadScenario('level-crossing-race'));
    if (res && res.ok === false) throw new Error(`loadScenario level-crossing-race: ${res.error}`);
    await q(() => window.__oamaruQa.runTrain('goods-up', 80));
    await page.keyboard.down('KeyS');
    await q(() => window.__oamaruQa.stepSim(420, 1 / 60));
    await page.keyboard.up('KeyS');
    const r = await q(() => window.__oamaruQa.railway());
    if (!r.crossings[0].closed) throw new Error('the crossing is open in the Race');
    await page.keyboard.press('Digit2');
    await q(() => window.__oamaruQa.stepSim(2, 1 / 60));
    await logShot('17-c026-race-held');
  });

  // U-054: kiwi grudge with the car parked among the chasers. Real input: the handbrake is on from the
  // scenario and no key is pressed; the people are only watched, never moved by a hook.
  await step('U-054 kiwi grudge: chasers stop at the car side, nobody jumps, the parked car stays put', async () => {
    const res = await page.evaluate(() => window.__oamaruQa.loadScenario('kiwi-grudge-standstill'));
    if (res && res.ok === false) throw new Error(`loadScenario: ${res.error}`);
    await page.evaluate(() => window.__oamaruQa.contactLog(true));
    const car0 = await page.evaluate(() => window.__oamaruQa.captureState().car);
    let prev = await page.evaluate(() => window.__oamaruQa.peoplePoints());
    let maxJump = 0;
    let jumpId = '';
    let nearest = Infinity;
    for (let chunk = 0; chunk < 40; chunk++) {
      await page.evaluate(() => window.__oamaruQa.stepSim(15, 1 / 60));
      const pts = await page.evaluate(() => window.__oamaruQa.peoplePoints());
      const car = await page.evaluate(() => window.__oamaruQa.captureState().car);
      const byId = new Map(prev.map((p) => [p.id, p]));
      for (const p of pts) {
        if (p.category !== 'walker') continue;
        const q = byId.get(p.id);
        if (q) {
          const d = Math.hypot(p.x - q.x, p.z - q.z);
          if (d > maxJump) {
            maxJump = d;
            jumpId = p.id;
          }
        }
        nearest = Math.min(nearest, Math.hypot(p.x - car.x, p.z - car.z));
      }
      prev = pts;
    }
    const car1 = await page.evaluate(() => window.__oamaruQa.captureState().car);
    const log = await page.evaluate(() => window.__oamaruQa.contactLog());
    await page.screenshot({ path: `${OUT}/7-u054-grudge-standstill.png`, timeout: 90_000 }).catch(() => {});
    await logShot('7-u054-grudge-standstill');
    const carMoved = Math.hypot(car1.x - car0.x, car1.z - car0.z);
    console.log(
      `U-054: car moved ${carMoved.toFixed(3)} m; max walker step ${maxJump.toFixed(2)} m per 0.25 s (${jumpId}); nearest walker ${nearest.toFixed(2)} m; ${log.length} contacts`
    );
    if (carMoved > 0.05) throw new Error(`parked car moved ${carMoved.toFixed(3)} m (contacts ${JSON.stringify(log.slice(-5))})`);
    // Running is at most 4.6 m/s (1.15 m per 0.25 s); a knock adds up to about 2 m. The old snap back was up to 28 m.
    if (maxJump > 3.0) throw new Error(`${jumpId} moved ${maxJump.toFixed(2)} m in 0.25 s`);
  });

  // C-123 (Gilles, 17 Dec): park the car where people, posts and carts stand, run 2 s, and check the
  // rendered meshes: no person, animal, post or cart may reach into the car's rendered body.
  await step('C-123 nothing stands inside the car: wharf crowd, Mrs Kensington, tree guard, parked car', async () => {
    const spots = [
      { name: 'wharf-footpath-crowd', x: 67.8, z: 10.1, yaw: 1.57 },
      { name: 'mrs-kensington-pickup', x: -121.7, z: 13, yaw: Math.PI },
      { name: 'thames-tree-guard', x: -91.6, z: 31.4, yaw: 0, day: 205 }, // the guards stand from 27 June 1914
      { name: 'harbour-parked-car-rear', x: -18.82, z: -5.2, yaw: Math.PI / 2 },
    ];
    const bad = [];
    for (const spot of spots) {
      const res = await page.evaluate(async (v) => {
        const q = window.__oamaruQa;
        await q.loadScenario('criterion-wall');
        const st = JSON.parse(JSON.stringify(q.captureState()));
        Object.assign(st.car, { x: v.x, z: v.z, yaw: v.yaw, vx: 0, vz: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
        Object.assign(st.light, { timePreset: 'day', timeHour: 11 });
        if (v.day) Object.assign(st.date, { dayOfYear: v.day });
        Object.assign(st.view, { cameraMode: 'chase' });
        st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
        const r = await q.loadScenario(st);
        if (r && r.ok === false) return { error: r.error };
        q.stepSim(120, 1 / 60);
        return q.carIntrusionAudit(0.05);
      }, spot);
      if (res.error) throw new Error(`${spot.name}: loadScenario ${res.error}`);
      await page.screenshot({ path: `${OUT}/8-c123-${spot.name}.png`, timeout: 90_000 }).catch(() => {});
      console.log(`C-123 ${spot.name}: ${res.intrusions.length} intrusions over ${res.meshesChecked} meshes; body ${JSON.stringify(res.carFootprint)}`);
      for (const it of res.intrusions) bad.push(`${spot.name}: ${it.root}/${it.path} ${it.depthM} m at (${it.localX}, ${it.localZ})`);
    }
    await logShot('8-c123-harbour-parked-car-rear');
    if (bad.length) throw new Error(bad.join('; '));
  });

  // C-120, C-113: the same drive with a held W key on a dry summer road, in rain, and in winter with the fires lit.
  await step('C-120 dust on a dry summer road, none on a winter one; C-113 chimneys smoke on a winter evening', async () => {
    const seen = {};
    for (const [name, day, hour, weather] of [['summer', 45, 15, 'sunny'], ['rain', 45, 15, 'rainy'], ['winter', 172, 18, 'sunny']]) {
      await page.evaluate(async (v) => {
        const q = window.__oamaruQa;
        await q.loadScenario('criterion-wall');
        const st = JSON.parse(JSON.stringify(q.captureState()));
        Object.assign(st.car, { x: -106, z: 60, yaw: Math.PI, speedMps: 8, gear: 'HIGH', handbrakePos: 0, rpm: 1000, ignitionOn: true, engineRunning: true });
        Object.assign(st.car.controls ?? {}, { handbrakePos: 0 });
        Object.assign(st.date, { dayOfYear: v.day });
        Object.assign(st.light, { timePreset: 'day', timeHour: v.hour });
        Object.assign(st.weather, { weather: v.weather, autoWeather: false });
        Object.assign(st.view, { cameraMode: 'chase' });
        st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
        await q.loadScenario(st);
      }, { day, hour, weather });
      await page.keyboard.down('KeyW');
      seen[name] = await page.evaluate(() => {
        const q = window.__oamaruQa;
        const at = q.stepSim(150, 1 / 60);
        return { mph: at.speedMph, ...q.renderInfo().airborne };
      });
      await page.keyboard.up('KeyW');
      await page.screenshot({ path: `${OUT}/9-c120-${name}.png`, timeout: 90_000 }).catch(() => {});
    }
    console.log(`C-120 ${JSON.stringify(seen)}`);
    if (Object.values(seen).some((s) => s.mph < 8)) throw new Error('the car did not drive');
    if (seen.summer.dust < 15) throw new Error(`summer: ${seen.summer.dust} puffs`);
    if (seen.rain.dust < 3) throw new Error(`rain: no spray (${seen.rain.dust})`);
    if (seen.winter.dust !== 0) throw new Error(`winter: ${seen.winter.dust} puffs of dust`);
    if (seen.winter.smoke < 30 || seen.winter.flues.lit <= seen.summer.flues.lit) throw new Error(`chimneys: winter evening ${JSON.stringify(seen.winter)}, summer afternoon ${JSON.stringify(seen.summer)}`);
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
      await tp.goto(`${BASE_URL}/?qa=1${process.env.SMOKE_QUERY ?? ''}`, { waitUntil: 'load' });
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

  // C-098: Rapier is a download of its own. The race starts at once on the built-in rules; Rapier takes over in mid-race.
  await step('C-098 race started before Rapier has loaded: the car drives, Rapier takes over without a jump', async () => {
    const rp = await browser.newPage({ viewport: { width: 1024, height: 640 } });
    rp.on('pageerror', (e) => problems.push(`race page error: ${String(e).slice(0, 300)}`));
    rp.on('console', (m) => {
      if (m.type() === 'error') problems.push(`race console error: ${m.text().slice(0, 300)}`);
    });
    let release;
    const held = new Promise((r) => (release = r));
    await rp.route('**/assets/rapier*', async (route) => {
      await held;
      await route.continue();
    });
    try {
      await rp.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
      await rp.getByTestId('start-race').click({ timeout: 60_000 });
      await rp.getByTestId('start-shield-modal').waitFor({ state: 'detached', timeout: 30_000 });
      await rp.waitForFunction(() => Boolean(window.__oamaruQa), null, { timeout: 30_000 });
      const look = () => rp.evaluate(() => {
        const s = window.__oamaruQa.captureState();
        return { engine: window.__oamaruQa.contactEngineNow(), phase: s.mode.racePhase, x: s.car.x, z: s.car.z, mps: s.car.speedMps, rivals: s.world.traffic.cars.map((c) => [c.x, c.z]) };
      });
      const grid = await look();
      await rp.keyboard.down('KeyW');
      await rp.evaluate(() => window.__oamaruQa.stepSim(60 * 7, 1 / 60));
      const before = await look();
      if (before.engine !== 'builtin') throw new Error(`the held download is running: ${before.engine}`);
      if (before.phase !== 'racing') throw new Error(`race phase ${before.phase}`);
      if (Math.hypot(before.x - grid.x, before.z - grid.z) < 5) throw new Error('the car did not leave the grid before Rapier had loaded');
      release();
      const t0 = Date.now();
      await rp.evaluate(() => window.__oamaruQa.contactEngine());
      const after = await look();
      if (after.engine !== 'rapier') throw new Error(`after the download: ${after.engine}`);
      // Live frames ran while it loaded, so the car may have driven on: no faster than the wall clock allows at its own speed.
      const gone = Math.hypot(after.x - before.x, after.z - before.z);
      if (gone > ((Date.now() - t0) / 1000 + 0.5) * 14) throw new Error(`the car jumped ${gone.toFixed(1)} m at the change`);
      let last = after;
      let worst = 0;
      for (let k = 0; k < 40; k++) {
        // Measured inside one page call: live frames that run between two calls drive the car on as well (5.3 m on 24 Dec).
        worst = Math.max(worst, await rp.evaluate(() => {
          const at = () => window.__oamaruQa.captureState().car;
          const from = at();
          window.__oamaruQa.stepSim(15, 1 / 60);
          const to = at();
          return Math.hypot(to.x - from.x, to.z - from.z);
        }));
        const now = await look();
        if (![worst, now.x, now.z, ...now.rivals.flat()].every(Number.isFinite)) throw new Error('a position is not a number');
        last = now;
      }
      await rp.keyboard.up('KeyW');
      if (last.engine !== 'rapier') throw new Error('Rapier dropped out during the race');
      const rivalsWent = last.rivals.map((r, i) => Math.hypot(r[0] - grid.rivals[i][0], r[1] - grid.rivals[i][1]));
      console.log(`C-098 race: left the grid on built-in at ${before.mps.toFixed(1)} m/s, change moved it ${gone.toFixed(2)} m, then at most ${worst.toFixed(2)} m per 0.25 s; rivals now ${rivalsWent.map((d) => d.toFixed(0)).join(', ')} m from the grid`);
      if (worst > 4) throw new Error(`the car moved ${worst.toFixed(1)} m in 0.25 s`);
      if (rivalsWent.some((d) => d < 10)) throw new Error(`a rival is still at the grid: ${rivalsWent}`);
      await rp.screenshot({ path: `${OUT}/13-c098-race.png`, timeout: 90_000 }).catch(() => {});
    } finally {
      release();
      await rp.close();
    }
  });

  await step('C-098 Rapier cannot be fetched: the game runs on the built-in rules', async () => {
    const fp = await browser.newPage({ viewport: { width: 1024, height: 640 } });
    fp.on('pageerror', (e) => problems.push(`no-Rapier page error: ${String(e).slice(0, 300)}`));
    await fp.route('**/assets/rapier*', (route) => route.abort());
    try {
      await fp.goto(`${BASE_URL}/?qa=1`, { waitUntil: 'load' });
      await fp.getByRole('button', { name: /Free drive/ }).click({ timeout: 60_000 });
      await fp.waitForFunction(() => Boolean(window.__oamaruQa), null, { timeout: 30_000 });
      const got = await fp.evaluate(() => window.__oamaruQa.contactEngine());
      if (got !== 'builtin') throw new Error(`contact engine ${got}`);
      const before = await fp.evaluate(() => window.__oamaruQa.captureState().car);
      await fp.keyboard.down('KeyW');
      await fp.evaluate(() => window.__oamaruQa.stepSim(180, 1 / 60));
      await fp.keyboard.up('KeyW');
      const after = await fp.evaluate(() => window.__oamaruQa.captureState().car);
      if (Math.hypot(after.x - before.x, after.z - before.z) < 1) throw new Error('the car did not drive');
    } finally {
      await fp.close();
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
