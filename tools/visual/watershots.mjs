// C-121 part 1: same-scene harbour-water A/B, without actor animation between frames.
//
//   npm run build && npx vite preview --port 4173 --strictPort   (leave it running)
//   npx tsx tools/visual/watershots.mjs
//   .vibe/env python3 tools/visual/waterdiff.py --self-test
//   .vibe/env python3 tools/visual/waterdiff.py sheets/water-ab/old.png sheets/water-ab/new.png sheets/water-ab/mask.png sheets/water-ab/no-water.png --sheet sheets/water-ab/comparison.png --json sheets/water-ab/diff.json
//   .vibe/env python3 tools/visual/waterdiff.py sheets/water-ab/rainy-old.png sheets/water-ab/rainy-new.png sheets/water-ab/rainy-mask.png sheets/water-ab/rainy-no-water.png --sheet sheets/water-ab/rainy-comparison.png --json sheets/water-ab/rainy-diff.json
//   .vibe/env python3 tools/visual/waterdiff.py sheets/water-ab/snowy-old.png sheets/water-ab/snowy-new.png sheets/water-ab/snowy-mask.png sheets/water-ab/snowy-no-water.png --sheet sheets/water-ab/snowy-comparison.png --json sheets/water-ab/snowy-diff.json
//
// WATERSHOTS_OUT changes the output directory (default sheets/water-ab/); BASE_URL changes the server.
// "old" means the previous VALUES on the current shader structure (sky mix 1 and fog scale 1.75 at water level),
// not a claim of byte-equivalence to HEAD; the true old-build BEFORE is a separate refshot/archive run.
// The new uniforms are read from WATER_LOOK, never repeated here. Each weather clears the captured fog-density
// override, asserts the read-back target (0.0042/0.011/0.015) and records it with its computed lift in budget.json.
// One browser evaluation renders all four pictures synchronously: no simulation step or animation frame separates them.
// Coverage is the difference between two
// independent full-scene renders, flat magenta water and no water. It keeps occluders and antialiased edges, and is
// never inferred from the old/new colours (whose union test is tautological).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const { HEIGHT_FOG_WEATHER, WATER_LOOK } = await import('../../src/sim/render/lightingTable.ts');
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.WATERSHOTS_OUT ?? 'sheets/water-ab';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });

// A fixed eye above the wharf road, looking east across the harbour. full keeps every near shape.
const spec = { x: 96, z: 4.5, height: 3.0, yaw: 1.48, pitch: -0.03, fov: 60, full: true };
const budget = {
  baseUrl: BASE_URL,
  spec,
  oldValuesOnNewStructure: { skyMixMax: 1, fogScale: 1.75 },
  currentValues: { skyMixMax: WATER_LOOK.skyMixMax.value, fogScale: WATER_LOOK.fogScale.value },
  heightFogWeather: HEIGHT_FOG_WEATHER,
  weatherDensities: {},
  views: {},
  pageErrors: errors,
};

const EXPECTED_FOG_DENSITY = { sunny: 0.0042, rainy: 0.011, snowy: 0.015 };
const liftForDensity = (density) => {
  const t = Math.max(0, Math.min(1, (density - HEIGHT_FOG_WEATHER.clearMaxDensity) / (HEIGHT_FOG_WEATHER.thickMaxDensity - HEIGHT_FOG_WEATHER.clearMaxDensity)));
  const thick = t * t * (3 - 2 * t);
  return 1 + (HEIGHT_FOG_WEATHER.liftMax - 1) * thick;
};

async function loadWeather(weather) {
  const expected = EXPECTED_FOG_DENSITY[weather];
  const actual = await page.evaluate(async ({ weather, expected }) => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const st = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(st.car, { x: 96, z: 4.5, yaw: 1.48, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
    Object.assign(st.date, { dayOfYear: 45 });
    // captureState carries the live density back as an override. Null lets applyState's frame-0
    // pass and every later step take the weather branch instead of pinning the previous weather.
    Object.assign(st.light, { timePreset: 'day', timeHour: 17, fogDensity: null });
    Object.assign(st.weather, { weather, autoWeather: false });
    Object.assign(st.view, { cameraMode: 'chase', showHUD: false });
    st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(st);
    for (let quiet = 0; quiet < 8; quiet++) {
      if (q.stillLoading()) quiet = -1;
      await new Promise((r) => setTimeout(r, 250));
    }
    await q.contactEngine();
    q.stepSim(120, 1 / 60);
    const actual = q.captureState().light.fogDensity;
    if (actual === null || Math.abs(actual - expected) > 0.00001) {
      throw new Error(`${weather}: read-back fog density ${actual}, expected ${expected}`);
    }
    return actual;
  }, { weather, expected });
  const record = { expected, actual, lift: liftForDensity(actual) };
  budget.weatherDensities[weather] = record;
  console.log(`WEATHER ${weather}`, JSON.stringify(record));
}

async function captureWeather(prefix) {
  const result = await page.evaluate(({ spec, skyMixMax, fogScale }) => {
    const q = window.__oamaruQa;
    const { scene, renderer } = q.stage();
    const water = scene.getObjectByName('oamaru-harbour');
    if (!water) throw new Error('oamaru-harbour not found');
    const meshes = [];
    water.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) throw new Error('oamaru-harbour has no meshes');
    const originals = meshes.map((mesh) => [mesh, mesh.material]);
    const materials = [...new Set(originals.map(([, material]) => material))];
    if (materials.length !== 1) throw new Error(`expected one water material, found ${materials.length}`);
    const material = materials[0];
    const pictures = {};
    const views = {};
    const render = (name) => {
      const shot = q.pictureFrom(spec);
      pictures[name] = renderer.domElement.toDataURL('image/png');
      views[name] = { triangles: shot.triangles, calls: shot.calls };
    };

    material.uniforms.uSkyMixMax.value = 1;
    material.uniforms.uFogScale.value = 1.75;
    render('old');
    material.uniforms.uSkyMixMax.value = skyMixMax;
    material.uniforms.uFogScale.value = fogScale;
    render('new');

    // The clone keeps the swell vertex shader and uTime. Everything else stays in the scene,
    // so wharves, land and actors occlude the water exactly as they do in the A/B pictures.
    let maskMaterial;
    try {
      maskMaterial = material.clone();
      maskMaterial.fragmentShader = 'void main() { gl_FragColor = vec4(1.0, 0.0, 1.0, 1.0); }';
      maskMaterial.fog = false;
      maskMaterial.toneMapped = false;
      maskMaterial.needsUpdate = true;
      for (const mesh of meshes) mesh.material = maskMaterial;
      render('mask');
    } finally {
      for (const [mesh, original] of originals) mesh.material = original;
      maskMaterial?.dispose();
    }
    try {
      water.visible = false;
      render('no-water');
    } finally {
      water.visible = true;
    }
    return { pictures, views, meshes: meshes.length, materials: materials.length };
  }, { spec, skyMixMax: WATER_LOOK.skyMixMax.value, fogScale: WATER_LOOK.fogScale.value });

  for (const name of ['old', 'new', 'mask', 'no-water']) {
    writeFileSync(`${OUT}/${prefix}${name}.png`, Buffer.from(result.pictures[name].split(',')[1], 'base64'));
    const label = `${prefix}${name}`;
    budget.views[label] = { ...result.views[name] };
    if (name === 'old' || name === 'new') {
      Object.assign(budget.views[label], {
        meshes: result.meshes,
        materials: result.materials,
        skyMixMax: name === 'old' ? 1 : WATER_LOOK.skyMixMax.value,
        fogScale: name === 'old' ? 1.75 : WATER_LOOK.fogScale.value,
      });
    }
    console.log(label, JSON.stringify(budget.views[label]));
  }
}

for (const [weather, prefix] of [['sunny', ''], ['rainy', 'rainy-'], ['snowy', 'snowy-']]) {
  await loadWeather(weather);
  await captureWeather(prefix);
}

console.log('PAGE ERRORS', JSON.stringify(errors));
writeFileSync(`${OUT}/budget.json`, JSON.stringify(budget, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
