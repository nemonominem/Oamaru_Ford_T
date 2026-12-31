// Export the actual built street/terrain meshes, not a second formula for them.
// Run against a running preview, separately for each layout:
//   SCENE_LABEL=line-09-pre-10-11 SCENE_EXPORT_OUT=sheets/terrain-t0/line-11/scene-before-now.json TOWN=now node tools/lidar/scene-export.mjs
//   SCENE_LABEL=line-11 SCENE_EXPORT_OUT=sheets/terrain-t0/line-11/scene-after-now.json TOWN=now node tools/lidar/scene-export.mjs
// BASE_URL defaults to http://localhost:4173. The browser URL selects ?town=1911; no src module is imported here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';

const layout = process.env.TOWN === '1911' ? '1911' : 'now';
const label = process.env.SCENE_LABEL ?? 'unlabelled';
const output = resolve(process.env.SCENE_EXPORT_OUT ?? `sheets/terrain-t0/scene-${label}-${layout}.json`);
const baseUrl = process.env.BASE_URL ?? 'http://localhost:4173';
const url = `${baseUrl}/?qa=1&render=full&clock=held${layout === 'now' ? '' : `&town=${layout}`}`;
mkdirSync(dirname(output), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error).slice(0, 500)));

try {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__oamaruQa?.loadScenario && window.__oamaruQa?.stage, null, { timeout: 180_000 });
  const setup = await page.evaluate(async () => {
    const q = window.__oamaruQa;
    await q.loadScenario('criterion-wall');
    const state = JSON.parse(JSON.stringify(q.captureState()));
    Object.assign(state.car, { x: -104, z: -60, yaw: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
    Object.assign(state.date, { dayOfYear: 45 });
    Object.assign(state.light, { timePreset: 'day', timeHour: 11, fogDensity: null });
    Object.assign(state.weather, { weather: 'sunny', autoWeather: false });
    state.mode = { ...state.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
    await q.loadScenario(state);
    for (let n = 0; n < 80 && q.stillLoading?.(); n++) await new Promise((resolve) => setTimeout(resolve, 250));
    q.stepSim(60, 1 / 60);
    const scene = q.stage().scene;
    return {
      stillLoading: q.stillLoading?.() ?? null,
      street: Boolean(scene.getObjectByName('street-surfaces')),
      terrain: Boolean(scene.getObjectByName('terrain')),
    };
  });
  if (!setup.street || !setup.terrain) throw new Error(`scene roots missing: ${JSON.stringify(setup)}`);

  const result = await page.evaluate(async ({ label, layout, url, sourceHead }) => {
    const q = window.__oamaruQa;
    const scene = q.stage().scene;
    const encoder = new TextEncoder();
    const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const digestBytes = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
    const digestText = async (text) => digestBytes(encoder.encode(text));
    const arrayBytes = (array) => array.buffer.slice(array.byteOffset, array.byteOffset + array.byteLength);
    const attribute = async (name, attribute) => ({
      name,
      itemSize: attribute.itemSize,
      normalized: attribute.normalized,
      count: attribute.count,
      arrayType: attribute.array.constructor.name,
      sha256: await digestBytes(arrayBytes(attribute.array)),
    });
    const material = (material) => ({
      type: material.type,
      name: material.name || null,
      color: material.color?.getHexString?.() ?? null,
      vertexColors: material.vertexColors ?? null,
      transparent: material.transparent ?? null,
      opacity: material.opacity ?? null,
      side: material.side ?? null,
      depthWrite: material.depthWrite ?? null,
      depthTest: material.depthTest ?? null,
      polygonOffset: material.polygonOffset ?? null,
      polygonOffsetFactor: material.polygonOffsetFactor ?? null,
      polygonOffsetUnits: material.polygonOffsetUnits ?? null,
      map: material.map?.name || null,
      normalMap: material.normalMap?.name || null,
    });
    const pathOf = (mesh, root) => {
      const parts = [];
      for (let object = mesh; object && object !== root.parent; object = object.parent) {
        const index = object.parent ? object.parent.children.indexOf(object) : -1;
        parts.unshift(`${object.name || object.type}@${index}`);
      }
      return parts.join('/');
    };
    const roots = [];
    for (const name of ['street-surfaces', 'terrain']) {
      const root = scene.getObjectByName(name);
      if (!root) throw new Error(`missing scene root ${name}`);
      root.updateWorldMatrix(true, true);
      const meshes = [];
      root.traverse((object) => { if (object.isMesh) meshes.push(object); });
      const rows = [];
      for (const mesh of meshes) {
        const geometry = mesh.geometry;
        const attributes = [];
        for (const [attributeName, value] of Object.entries(geometry.attributes).sort(([a], [b]) => a.localeCompare(b))) {
          attributes.push(await attribute(attributeName, value));
        }
        const index = geometry.index ? {
          count: geometry.index.count,
          arrayType: geometry.index.array.constructor.name,
          sha256: await digestBytes(arrayBytes(geometry.index.array)),
        } : null;
        const matrixArray = new Float64Array(mesh.matrixWorld.elements);
        const matrixWorldSha256 = await digestBytes(arrayBytes(matrixArray));
        const drawRange = { start: geometry.drawRange.start, count: geometry.drawRange.count };
        const groups = geometry.groups.map((group) => ({ start: group.start, count: group.count, materialIndex: group.materialIndex }));
        const geometryHash = await digestText(JSON.stringify({ attributes, index, matrixWorldSha256, drawRange, groups }));
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const bounds = geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
        const materials = Array.isArray(mesh.material) ? mesh.material.map(material) : [material(mesh.material)];
        const state = {
          visible: mesh.visible,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          renderOrder: mesh.renderOrder,
          layersMask: mesh.layers.mask,
          frustumCulled: mesh.frustumCulled,
          surfaceLabel: mesh.userData.surfaceLabel ?? null,
          materials,
        };
        rows.push({
          path: pathOf(mesh, root),
          ownerId: typeof mesh.userData.ownerId === 'string' ? mesh.userData.ownerId : null,
          ownerIds: Array.isArray(mesh.userData.ownerIds) ? mesh.userData.ownerIds.filter((id) => typeof id === 'string') : [],
          vertexCount: geometry.attributes.position?.count ?? 0,
          triangleCount: geometry.index ? geometry.index.count / 3 : (geometry.attributes.position?.count ?? 0) / 3,
          bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
          matrixWorldSha256,
          geometrySha256: geometryHash,
          stateSha256: await digestText(JSON.stringify(state)),
          state,
        });
      }
      roots.push({ name, meshCount: rows.length, meshes: rows });
    }
    return { label, layout, url, sourceHead, roots };
  }, { label, layout, url, sourceHead: process.env.SCENE_SOURCE_HEAD ?? null });

  const record = {
    ...result,
    setup,
    pageErrors: errors,
    note: 'geometrySha256 covers every attribute, index, draw range, groups and matrixWorld; stateSha256 is separate and excludes texture/material UUIDs. ownerIds on joined meshes are evidence metadata only.',
  };
  const text = `${JSON.stringify(record, null, 2)}\n`;
  writeFileSync(output, text);
  const sha256 = createHash('sha256').update(text).digest('hex');
  for (const root of record.roots) console.log(`SCENE_EXPORT label=${label} layout=${layout} root=${root.name} meshes=${root.meshCount}`);
  console.log(`SCENE_EXPORT file=${output} sha256=${sha256} pageErrors=${errors.length}`);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
