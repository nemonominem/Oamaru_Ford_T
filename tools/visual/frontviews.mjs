// A front of the town from the very stand of each photograph it was measured on, to be laid over that photograph as it was taken (C-211).
// For a front with a portico this shows what a straightened picture cannot: whether each part has its right depth.
//
//   npm run build && npx vite preview --port 4173 &
//   PICTURES=<folder with the photographs> npx tsx tools/visual/frontviews.mjs bank-nsw [...]
//
// VIEWS=burton,front: only these views of the record, for a front of which not every photograph is at hand.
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
for (const asked of process.argv.slice(2)) {
  // `elevator:right` is a wall round the corner with a record of its own (elevator-right.json).
  const [id, side] = asked.split(':');
  const b = TOWN_BUILDINGS.find((q) => q.row?.id === id);
  const { unit, zero, before: out, fore } = frontLayout(b);
  // The measured plane is the portico's own, or that of the outermost piers of the wall behind the steps.
  const before = out ? out - fore : 0;
  const facing = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 }[b.facing];
  // The foot of the wall in the building's own frame, where its u 0 lies, and which way it looks.
  const wall = side ? frontLayout(b).plan.find((p) => p.name === side) : { from: [zero, b.d / 2 + before], yaw: 0 };
  const town = ([lx, lz]) => [b.x + Math.cos(facing) * lx + Math.sin(facing) * lz, b.z - Math.sin(facing) * lx + Math.cos(facing) * lz];
  const looks = facing + wall.yaw;
  /** A lens slid out of the picture's middle (`shift`): a larger picture is taken round its axis, and the part that was on the plate cut out. */
  const plateOf = (v) => {
    const [right, down] = v.shift ?? [0, 0];
    const size = [v.size[0] + 2 * Math.abs(Math.round(right)), v.size[1] + 2 * Math.abs(Math.round(down))];
    return { size, at: [Math.max(0, Math.round(-right)) * 2, Math.max(0, Math.round(-down)) * 2] };
  };
  for (const v of viewsOf(side ? `${id}-${side}` : b.row.front.record ?? id)) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(v.name)) continue;
    const plate = plateOf(v);
    const page = await browser.newPage({ viewport: { width: plate.size[0], height: plate.size[1] } });
    page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
    await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 150000 });
    const [u, up, away] = v.stand;
    const [x, z] = town([wall.from[0] + Math.cos(wall.yaw) * u * unit + Math.sin(wall.yaw) * away * unit, wall.from[1] - Math.sin(wall.yaw) * u * unit + Math.cos(wall.yaw) * away * unit]);
    const spec = { x, z, height: 0, full: true, without: WITHOUT, yaw: looks + Math.PI + (v.turn * Math.PI) / 180, pitch: (v.pitch * Math.PI) / 180, fov: (2 * Math.atan(plate.size[1] / 2 / v.focal) * 180) / Math.PI };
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
    }, { spec, id, up: up * unit, car: { x: -104, z: b.z + 60 }, hour: Number(process.env.HOUR ?? ({ east: 9, west: 15, north: 13, south: 13 }[b.facing])), day: Number(process.env.DAY ?? 45) });
    const file = `${OUT}/${id}${side ? `-${side}` : ''}-${v.name.replaceAll(' ', '-')}`;
    writeFileSync(`${file}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
    if (v.shift) execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open('${file}.jpg').convert('RGB').resize((${plate.size.join(", ")})); im.crop((${plate.at.join(", ")}, ${plate.at[0] + v.size[0]}, ${plate.at[1] + v.size[1]})).save('${file}.jpg', quality=92)`]);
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
