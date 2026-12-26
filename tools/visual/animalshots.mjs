// The dogs, cats and geese drawn from models (src/sim/streetDogs.ts, streetCats.ts, streetGeese.ts, nightKiwi.ts): each from its side and from ahead, the green the dogs
// share, then the ball game (dogPlay.ts): the car stands at the green and the street is stepped from picture to picture.
// ANIMAL_ONLY=cat picks pictures by name. BASE_URL, ANIMAL_OUT, CHROMIUM_PATH as in villashots.mjs.
// Prints what each picture costs to draw and what the animals were doing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = process.env.ANIMAL_OUT ?? 'animal-output';
mkdirSync(OUT, { recursive: true });
/** Where the car waits: down the road, too far off to throw a ball from; at the green; and near each street cat, not so near that it bolts. */
const DOWN_THE_ROAD = { x: -30, z: 196 };
const AT_THE_GREEN = { x: -48, z: 200.6, yaw: -Math.PI / 2 };
/** The same for the farm dogs (the first rows of DOG_SPOTS), out of reach of the ones that chase a car. `from: -1`: seen from its other side, clear of a wall. */
const BY_FARM_DOGS = { criterion: { x: -20, z: 3 }, 'connell-clowes': { x: 58, z: -3, from: -1 }, 'town-hall': { x: -90, z: -3 }, courthouse: { x: -147.5, z: 90 }, quay: { x: 92, z: 70 } };
const BY_CATS = { criterion: { x: -44, z: 3.5 }, 'harbour-street': { x: 34, z: -4 }, quay: { x: 92, z: 48 }, 'town-hall': { x: -104, z: -18 } };
/** The geese (rows of GOOSE_SPOTS), the car standing off, then driving past. */
const BY_GEESE = { 0: { x: 24, z: 3 }, 4: { x: 92, z: 56 } };
const PAST_THE_GEESE = { x: 44, z: 2, yaw: Math.PI / 2, moving: 5 };
/** On a Pre-Race night the kiwi comes some way ahead of the car, about as it gets dark. */
/** The Race's goose is the last of birds(): it beats its wings on the start line, then runs. */
const AT_THE_START = { x: -60, z: 3, yaw: Math.PI / 2, phase: 'countdown' };
const IN_THE_RACE = { x: -60, z: 3, yaw: Math.PI / 2, phase: 'racing' };
const AT_NIGHT = { x: -30, z: 1, yaw: Math.PI / 2, hour: 20.75 };
/**
 * One picture a row. The camera stands (dx, dz) metres from what it looks at, `height` over the ground: dog `id`, or the place `at`, or the
 * `cat`th row of CAT_SPOTS or `farm`th farm dog or `goose`th row of GOOSE_SPOTS, for which it stands `off` metres away, `turned` from the way the animal faces. `afterSec`: the street moves on so long first.
 */
const VIEWS = [
  ...['dog-bibi', 'dog-teddy', 'dog-lili', 'dog-satchi', 'dog-chloe'].flatMap((id) => [
    { name: `${id}-side`, car: DOWN_THE_ROAD, id, dx: 0.3, dz: 2.1, height: 0.75, pitch: -0.15, fov: 42 },
    { name: `${id}-near`, car: DOWN_THE_ROAD, id, dx: 2.4, dz: 2.4, height: 1.2, pitch: -0.2, fov: 32 },
  ]),
  { name: 'green', car: DOWN_THE_ROAD, at: [-48, 207], dx: 3, dz: -9, height: 1.7, pitch: -0.08, fov: 60 },
  { name: 'ball-run', car: AT_THE_GREEN, afterSec: 3.6, id: 'dog-teddy', dx: 1.6, dz: -1.9, height: 0.6, pitch: -0.08, fov: 40 },
  { name: 'ball-all', car: AT_THE_GREEN, afterSec: 1.4, at: [-46, 209], dx: 0, dz: 13, height: 3, pitch: -0.16, fov: 62 },
  { name: 'ball-back', car: AT_THE_GREEN, afterSec: 1.6, id: 'dog-teddy', dx: 1.6, dz: -1.9, height: 0.6, pitch: -0.08, fov: 40 },
  ...Object.entries(BY_CATS).flatMap(([id, car], cat) => [
    { name: `cat-${id}-side`, car, cat, turned: 1.35, off: 1.15, height: 0.45, pitch: -0.22, fov: 42 },
    { name: `cat-${id}-near`, car, cat, turned: 0.6, off: 1.0, height: 0.5, pitch: -0.32, fov: 34 },
  ]),
  ...Object.entries(BY_FARM_DOGS).flatMap(([id, { from = 1, ...car }], farm) => [
    { name: `farm-${id}-side`, car, farm, turned: 1.35 * from, off: 1.7, height: 0.6, pitch: -0.18, fov: 44 },
    { name: `farm-${id}-near`, car, farm, turned: 0.6 * from, off: 1.5, height: 0.75, pitch: -0.28, fov: 36 },
  ]),
  ...Object.entries(BY_GEESE).flatMap(([goose, car]) => [
    { name: `goose-${goose}-side`, car, goose, turned: 1.35, off: 1.6, height: 0.55, pitch: -0.14, fov: 44 },
    { name: `goose-${goose}-near`, car, goose, turned: 0.6, off: 1.5, height: 0.65, pitch: -0.2, fov: 40 },
  ]),
  { name: 'geese-harbour', car: BY_GEESE[0], at: [47, 9.8], dx: -7, dz: -6, height: 1.6, pitch: -0.12, fov: 50 },
  ...[0.5, 0.62, 0.74].map((afterSec, i) => ({ name: `goose-run-${i}`, car: PAST_THE_GEESE, afterSec, goose: 2, turned: i === 1 ? 2.4 : 0.9, off: 2.2, height: 0.7, pitch: -0.12, fov: 46 })),
  ...[0.6, 0.35, 0.35].map((afterSec, i) => ({ name: `goose-beats-${i}`, car: AT_THE_START, afterSec, goose: 7, turned: [0.6, 1.35, 2.6][i], off: 2.6, height: 1.0, pitch: -0.16, fov: 46 })),
  ...[2, 0.08, 0.08, 0.08].map((afterSec, i) => ({ name: `goose-races-${i}`, car: IN_THE_RACE, afterSec, goose: 7, turned: [0.6, 1.35, 2.6, 0.9][i], off: 2.6, height: 0.9, pitch: -0.14, fov: 46 })),
  // As the driver sees it, by the car's lamps, then through a glass.
  { name: 'kiwi-by-lamp', car: AT_NIGHT, afterSec: 2.2, kiwi: true, fromTheSeat: true, fov: 55 },
  { name: 'kiwi-by-lamp-near', car: AT_NIGHT, afterSec: 1.2, kiwi: true, fromTheSeat: true, fov: 9 },
  ...[['side', 1.35, 1.1, 3.6], ['probing', 1.0, 1.1, 2.2], ['walking', 1.35, 1.1, 5.4], ['ahead', 0.5, 1.1, 0.4]].map(([name, turned, off, afterSec]) => ({ name: `kiwi-${name}`, car: AT_NIGHT, afterSec, kiwi: true, turned, off, height: 0.42, pitch: -0.2, fov: 42 })),
].filter((v) => v.name.includes(process.env.ANIMAL_ONLY ?? ''));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${process.env.BASE_URL ?? 'http://localhost:4173'}/?qa=1&render=full&clock=held`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa?.loadScenario, null, { timeout: 180_000 });
const place = ({ moving = 0, hour = 13, phase = null, ...car }) => page.evaluate(async ({ moving, hour, phase, ...car }) => {
  const q = window.__oamaruQa;
  await q.loadScenario('criterion-wall');
  const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { ...car, vx: moving, vz: 0, speedMps: moving, gear: moving ? 'H' : 'N', handbrakePos: moving ? 0 : 1 });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: hour > 20 ? 'night' : 'day', timeHour: hour });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  st.mode = { ...st.mode, trialMode: phase ? 'race' : 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: phase ?? 'idle', countdownSec: phase === 'countdown' ? 3 : 0 };
  await q.loadScenario(st);
}, { moving, hour, phase, ...car });
const step = (sec) => page.evaluate((n) => window.__oamaruQa.stepSim(n, 1 / 60), Math.round(sec * 60));
let car = null;
for (const v of VIEWS) {
  if (v.car !== car) {
    await place((car = v.car));
    if (car.hour > 20) await step(0.1); // the kiwi is fetched when it is dark
    await page.waitForFunction((night) => [...window.__oamaruQa.dogs(), ...window.__oamaruQa.cats(), ...window.__oamaruQa.birds()].every((d) => d.skinned || (!night && d.id === 'kiwi-brown')) && window.__oamaruQa.stillLoading() === 0, car.hour > 20, { timeout: 90_000 });
    // They settle: poses are made only when a picture is drawn, so one is taken on the way, for a cat to begin to sit down.
    if (!v.afterSec) {
      await step(2);
      await page.evaluate((c) => void window.__oamaruQa.pictureFrom({ ...c, height: 2, yaw: 0, pitch: 0, fov: 40 }), car);
      await step(0.5);
    }
  }
  if (v.afterSec) await step(v.afterSec);
  const r = await page.evaluate((view) => {
    const q = window.__oamaruQa;
    const isCat = view.cat !== undefined;
    const isGoose = view.goose !== undefined || view.kiwi;
    const round = isCat || isGoose || view.farm !== undefined;
    const one = isCat ? q.cats()[view.cat] : view.kiwi ? q.birds().find((b) => b.id === 'kiwi-brown') : isGoose ? q.birds()[view.goose] : round ? q.dogs().filter((d) => d.id === 'dog-farm')[view.farm] : q.dogs().find((d) => d.id === view.id);
    const [tx, tz] = view.at ?? [one.x, one.z];
    if (view.fromTheSeat) {
      const { x, z } = view.car;
      const away = Math.hypot(one.x - x, one.z - z);
      return { seen: q.birds(), ball: q.ball(), info: q.renderInfo(), ...q.pictureFrom({ ...view, x: x + 0.4, z: z + 0.4, height: 1.55, yaw: Math.atan2(one.x - x, one.z - z), pitch: -Math.atan2(1.3, away) }) };
    }
    const [dx, dz] = round ? [view.off * Math.sin(one.yaw + view.turned), view.off * Math.cos(one.yaw + view.turned)] : [view.dx, view.dz];
    return { seen: isCat ? q.cats() : isGoose || view.name.startsWith('geese') ? q.birds() : q.dogs(), ball: q.ball(), info: q.renderInfo(), ...q.pictureFrom({ ...view, x: tx + dx, z: tz + dz, yaw: Math.atan2(-dx, -dz) }) };
  }, v);
  writeFileSync(`${OUT}/${v.name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(`${v.name}: ${r.calls} calls, ${r.triangles} tris, ${r.info.textures} textures, ${r.info.programs} programs; ${r.seen.map((d) => `${d.id} ${d.clip} ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`).join('; ')}; ball ${r.ball.phase} ${r.ball.carrier ?? ''}`);
}
await browser.close();
if (errors.length) console.log(`errors: ${errors.join(' | ')}`);
