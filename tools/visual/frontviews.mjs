// A front of the town from the very stand of each photograph it was measured on, to be laid over that photograph as it was taken (C-211).
// For a front with a portico this shows what a straightened picture cannot: whether each part has its right depth.
//
//   npm run build && npx vite preview --port 4173 &
//   PICTURES=<folder with the photographs> npx tsx tools/visual/frontviews.mjs bank-nsw [...]
//
// The sun stands where it lights the front (HOUR: another hour), on a summer's day before the street trees were planted (DAY). What stands in front of it is
// left out: WITHOUT, kinds joined by commas; empty for the street as it is.
//
// Writes <id>-<view>.jpg (the game) and <id>-<view>-over.jpg (photograph, game, both) to FRONTVIEWS_OUT (default frontviews-output/). BASE_URL. Sheets with
// a street view picture in them stay out of the repository.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const { TOWN_BUILDINGS } = await import('../../src/sim/townBuildings.ts');
const { frontLayout } = await import('../../src/sim/frontLayout.ts');
const OUT = process.env.FRONTVIEWS_OUT ?? 'frontviews-output';
mkdirSync(OUT, { recursive: true });
/** Where the camera of each view stood, in main widths, from the front's record (tools/measure/flat.py). */
const viewsOf = (record) => JSON.parse(execFileSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'tools/measure')
import flat
print(json.dumps([dict(name=v['name'], file=v['file'], size=v['size'], stand=[float(c) for c in flat.stand(v)], **v['camera']) for v in flat.load('${record}')['views'] if 'beside' not in v and 'camera' in v]))`]).toString());
const WITHOUT = (process.env.WITHOUT ?? 'people,animals,horse drays,motor cars,cyclists,trees,waiting passengers,street furniture,poles, wires and fences').split(/,(?! )/).filter(Boolean);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const id of process.argv.slice(2)) {
  const b = TOWN_BUILDINGS.find((q) => q.row?.id === id);
  const { unit, zero, before: out, fore } = frontLayout(b);
  // The measured plane is the portico's own, or that of the outermost piers of the wall behind the steps.
  const before = out ? out - fore : 0;
  const look = b.facing === 'east' ? 1 : -1;
  for (const v of viewsOf(b.row.front.record ?? id)) {
    const page = await browser.newPage({ viewport: { width: v.size[0], height: v.size[1] } });
    page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
    await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 150000 });
    const [u, up, away] = v.stand;
    const along = u * unit + zero;
    const spec = { x: b.x + look * (b.d / 2 + before + away * unit), z: b.z - look * along, height: 0, full: true, without: WITHOUT, yaw: (look > 0 ? -Math.PI / 2 : Math.PI / 2) + (v.turn * Math.PI) / 180, pitch: (v.pitch * Math.PI) / 180, fov: (2 * Math.atan(v.size[1] / 2 / v.focal) * 180) / Math.PI };
    const picture = await page.evaluate(async ({ spec, id, up, car, hour, day }) => {
      const q = window.__oamaruQa;
      await q.loadScenario('criterion-wall');
      const st = JSON.parse(JSON.stringify(q.captureState()));
      Object.assign(st.car, { ...car, yaw: 0, speedMps: 0, gear: 'N', handbrakePos: 1 });
      Object.assign(st.date, { dayOfYear: day });
      Object.assign(st.light, { timePreset: 'day', timeHour: hour });
      Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
      st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
      await q.loadScenario(st);
      for (let n = 0; n < 40 && q.stillLoading?.(); n++) await new Promise((r) => setTimeout(r, 250));
      q.stepSim(60, 1 / 60);
      return q.pictureFrom({ ...spec, height: q.floorOf(id) + up - q.groundHeight(spec.x, spec.z) }).picture;
    }, { spec, id, up: up * unit, car: { x: -104, z: b.z + 60 }, hour: Number(process.env.HOUR ?? (look > 0 ? 9 : 15)), day: Number(process.env.DAY ?? 45) });
    const file = `${OUT}/${id}-${v.name.replaceAll(' ', '-')}`;
    writeFileSync(`${file}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
    if (process.env.PICTURES) execFileSync('python3', ['-c', `
from PIL import Image
a = Image.open('${process.env.PICTURES}/${v.file}').convert('RGB'); b = Image.open('${file}.jpg').convert('RGB').resize(a.size)
o = Image.new('RGB', (a.width, a.height * 3 + 20), 'white')
for i, p in enumerate((a, b, Image.blend(a, b, 0.5))): o.paste(p, (0, i * (a.height + 10)))
o.save('${file}-over.jpg', quality=88)`]);
    console.log(file);
    await page.close();
  }
}
await browser.close();
