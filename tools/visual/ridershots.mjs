// The men in the other motor cars and on the bicycles (C-167, src/sim/people/riding.ts) in the game itself, from close by: the same
// places and moments every run, so two versions of the game can be laid side by side.
//
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173 node tools/visual/ridershots.mjs
//
// RIDERSHOTS_OUT (default ridershots-output/). RIDERSHOTS_ONLY=burgundy,alfie picks riders (triumph is the motor cycle, barnaby the race horse; ewe, collie, goose and cat race with him); RIDERSHOTS_VIEWS=side,front picks views.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = process.env.RIDERSHOTS_OUT ?? 'ridershots-output';
mkdirSync(OUT, { recursive: true });

const X = -101;
const Z = -84;
/** `chest`: height and place along the vehicle of the rider's chest, and to its left. */
const RIDERS = {
  burgundy: { list: 'cars', id: 'car-roadster', chest: [-0.24, 1.35, -0.1], speed: 7.4 },
  navy: { list: 'cars', id: 'car-navy-tourer', chest: [-0.24, 1.35, -0.1], speed: 7.4 },
  green: { list: 'cars', id: 'car-tourer', chest: [-0.24, 1.35, -0.1], speed: 7.4 },
  finlayson: { list: 'cyclists', id: 'bike-finlayson', chest: [0, 1.0, 0], speed: 4.5 },
  alfie: { list: 'cyclists', id: 'bike-alfie', chest: [0, 1.0, 0], speed: 4.2 },
};
const IDS = { cars: ['car-roadster', 'car-navy-tourer', 'car-tourer'], cyclists: ['bike-finlayson', 'bike-alfie'] };
/** From the rider's chest: metres to the left, ahead, and up; then the angle of view. */
const VIEWS = {
  side: { off: [-2.9, 0.3, 0.15], at: [0, 0.15, -0.1], fov: 40 },
  front: { off: [-1.5, 2.4, 0.45], at: [0, 0.1, -0.08], fov: 40 },
  behind: { off: [1.5, -1.9, 0.9], at: [0, 0.3, -0.05], fov: 42 },
  above: { off: [-0.9, -0.75, 1.15], at: [0, 0.35, -0.1], fov: 48 },
};
/** Close to a driver's arms: shoulders, elbows and fists on the wheel, from both sides, from ahead and from straight above. */
const ARM_VIEWS = {
  'arms-right': { off: [-1.25, 0.35, 0.05], at: [0, 0.14, -0.02], fov: 40 },
  'arms-left': { off: [1.35, 0.5, 0.2], at: [0, 0.14, -0.02], fov: 40 },
  'arms-front': { off: [-0.35, 1.45, 0.35], at: [0, 0, 0.02], fov: 36 },
  'arms-above': { off: [0, 0.02, 1.3], at: [0, 0.14, 0], fov: 40 },
};
/** The whole motor car (C-198), from the places the photographs of a Buick 25 were taken from: from the middle of the car, height above the road. */
const CAR_VIEWS = {
  'car-side': { off: [-6.6, 0, 1.25], at: [0, 0, 0.95], fov: 34 },
  'car-quarter': { off: [3.4, 4.8, 1.75], at: [0, 0.05, 0.85], fov: 34 },
  'car-front': { off: [-0.9, 6.4, 1.5], at: [0, 0, 0.95], fov: 24 },
  'car-rear': { off: [2.6, -5.4, 1.9], at: [0, 0, 0.9], fov: 32 },
  'car-above': { off: [-2.0, -2.6, 3.0], at: [0, 0, 1.0], fov: 44 },
};
const pick = (all, list) => Object.entries(all).filter(([k]) => !list || list.split(',').includes(k));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${BASE_URL}/?qa=1&render=full`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__oamaruQa && window.__oamaruQa.loadScenario, null, { timeout: 180_000 });
await page.evaluate(() => window.__oamaruQa.loadScenario('criterion-wall'));
await page.waitForTimeout(3000);
await page.waitForFunction(() => window.__oamaruQa.stillLoading() === 0, null, { timeout: 90_000 }); // or an animal is not there yet
const blank = await page.evaluate(() => JSON.parse(JSON.stringify(window.__oamaruQa.captureState())));

/** `race`: 'countdown' holds the field at the start, so the cyclists stand with a foot on the road; 'racing' lets it run. */
async function stage(who, ticks, race) {
  const st = JSON.parse(JSON.stringify(blank));
  Object.assign(st.car, {
    x: X - 6, z: Z - 22, yaw: 0, vx: 0, vz: 0, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520,
    controls: { throttleInput: 0, handbrakePos: 1, handThrottle: 0, sparkAdvance: 0.6 },
  });
  Object.assign(st.date, { dayOfYear: 45 });
  Object.assign(st.light, { timePreset: 'day', timeHour: 15 });
  Object.assign(st.weather, { weather: 'sunny', autoWeather: false });
  Object.assign(st.view, { cameraMode: 'chase', showHUD: false, headLook: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 } });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  st.world.traffic ??= {};
  for (const [list, known] of Object.entries(IDS)) {
    const ids = list === who.list && !known.includes(who.id) ? [...known, who.id] : known;
    st.world.traffic[list] = ids.map((id, i) => (id === who.id ? { id, progress: Z + 1164.8, laneOffset: -3, speed: who.speed } : { id, progress: 420 + 60 * i, laneOffset: 3, speed: 4 }));
  }
  if (who.list === 'raceAnimals') st.world.traffic.raceAnimals = [{ id: who.id, progress: Z + 1164.8, laneOffset: -3, speed: race === 'racing' ? who.speed : 0 }];
  if (race) {
    Object.assign(st.mode, { trialMode: 'race', racePhase: race, countdownSec: race === 'countdown' ? 60 : 0 });
    if (race === 'countdown') st.world.traffic[who.list].find((o) => o.id === who.id).speed = 0;
    st.world.traffic.raceHeldOnGrid = race === 'countdown';
  }
  await page.evaluate(async ([s, n]) => {
    await window.__oamaruQa.loadScenario(s);
    window.__oamaruQa.stepSim(n, 1 / 60);
  }, [st, ticks]);
}
async function shoot(name, who, view) {
  const r = await page.evaluate(([v, who]) => {
    const q = window.__oamaruQa;
    const c = who.at ?? q.captureState().world.traffic[who.list].find((o) => o.id === who.id);
    const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const world = ([side, ahead, up]) => {
      const [l, a] = [side + who.chest[0], ahead + who.chest[2]];
      return [c.x + l * k + a * s, c.z - l * s + a * k, who.chest[1] + up];
    };
    const [eye, at] = [world(v.off), world(v.at)];
    const flat = Math.hypot(at[0] - eye[0], at[1] - eye[1]);
    return q.pictureFrom({ x: eye[0], z: eye[1], height: eye[2], yaw: Math.atan2(at[0] - eye[0], at[1] - eye[1]), pitch: Math.atan2(at[2] - eye[2], flat), fov: v.fov });
  }, [VIEWS[view], who]);
  console.log(`${name}: ${r.triangles} triangles, ${r.calls} calls`);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
}
for (const [name, who] of pick(RIDERS, process.env.RIDERSHOTS_ONLY)) {
  await stage(who, 20);
  for (const [view] of pick(VIEWS, process.env.RIDERSHOTS_VIEWS)) await shoot(`${name}-${view}`, who, view);
  if (who.list !== 'cars') continue;
  for (const [view, v] of pick(ARM_VIEWS, process.env.RIDERSHOTS_VIEWS)) {
    VIEWS[view] = v;
    await shoot(`${name}-${view}`, who, view);
  }
  for (const [view, v] of pick(CAR_VIEWS, process.env.RIDERSHOTS_VIEWS)) {
    VIEWS[view] = v;
    await shoot(`${name}-${view}`, { ...who, chest: [0, 0, 0] }, view);
  }
}
// The whole field a moment before GO, from the player's seat behind the car and from beside the grid.
if (!process.env.RIDERSHOTS_ONLY || process.env.RIDERSHOTS_ONLY.split(',').includes('field')) {
  await page.evaluate(async () => {
    await window.__oamaruQa.loadScenario('race-grid-go');
    window.__oamaruQa.stepSim(4, 1 / 60);
  });
  const cars = { ...RIDERS.navy, chest: [0, 0, 0] };
  Object.assign(VIEWS, {
    'field-behind': { off: [0.5, -13, 3.4], at: [0, 6, 0.8], fov: 50 }, 'field-front': { off: [-1.5, 12, 2.2], at: [-0.8, 0, 0.9], fov: 46 },
  });
  for (const view of ['field-behind', 'field-front']) await shoot(view, cars, view);
}
for (const [name, who] of pick(RIDERS, process.env.RIDERSHOTS_ONLY).filter(([, r]) => r.list === 'cyclists')) {
  await stage(who, 60, 'countdown');
  for (const view of ['side', 'front']) await shoot(`${name}-grid-${view}`, who, view);
}
// The Triumph (C-206), out in the Race only: under way, then with a foot down before the flag; the machine and close to the man.
if (!process.env.RIDERSHOTS_ONLY || process.env.RIDERSHOTS_ONLY.split(',').includes('triumph')) {
  const who = { list: 'cars', id: 'triumph', chest: [0, 0, 0], speed: 8.2 };
  Object.assign(VIEWS, {
    'cycle-side': { off: [-3.6, 0.2, 1.15], at: [0, 0, 0.78], fov: 36 }, 'cycle-front': { off: [-1.9, 3.0, 1.35], at: [0, 0, 0.8], fov: 36 },
    'cycle-left': { off: [3.6, 0.2, 1.15], at: [0, 0, 0.78], fov: 36 }, 'cycle-behind': { off: [1.7, -3.1, 1.5], at: [0, 0, 0.78], fov: 36 },
    'cycle-head': { off: [-1.1, 1.2, 1.6], at: [0, 0.2, 1.35], fov: 36 }, 'cycle-above': { off: [-0.9, -0.7, 2.5], at: [0, 0.2, 1.1], fov: 46 },
  });
  for (const [race, tag] of [['racing', ''], ['countdown', '-grid']]) {
    await stage(who, 60, race);
    for (const v of ['side', 'left', 'front', 'behind', 'head', 'above']) await shoot(`triumph${tag}-${v}`, who, `cycle-${v}`);
  }
}
// The same man waiting on his stand by the Post Office, outside the Race (run this one with `npx tsx`, it reads the game's table):
// from where the photograph beside Searle's bus was taken, from both sides, from above, close to his folded arms, and down the street.
if (process.env.RIDERSHOTS_ONLY?.split(',').includes('standing')) {
  const { standingMotorcyclePlace } = await import('../../src/sim/standingCarts.ts');
  const who = { at: standingMotorcyclePlace(), list: 'cars', id: 'triumph', chest: [0, 0, 0], speed: 0 };
  Object.assign(VIEWS, {
    'wait-photo': { off: [-3.1, 2.1, 1.5], at: [0, 0, 0.8], fov: 36 }, 'wait-right': { off: [-3.6, 0.2, 1.15], at: [0, 0, 0.78], fov: 36 },
    'wait-left': { off: [3.6, 0.2, 1.15], at: [0, 0, 0.78], fov: 36 }, 'wait-above': { off: [-0.5, 1.0, 2.7], at: [0, 0, 1.1], fov: 40 },
    'wait-arms': { off: [-0.9, 1.5, 1.5], at: [0, -0.1, 1.2], fov: 34 }, 'wait-street': { off: [-9, 13, 2.2], at: [0, 0, 1.6], fov: 46 },
  });
  await stage(RIDERS.burgundy, 120);
  for (const v of ['photo', 'right', 'left', 'above', 'arms', 'street']) await shoot(`standing-${v}`, who, `wait-${v}`);
}
// Barnaby the race horse (C-168): eight moments of his gallop, 1/20 s apart, then from in front and standing at the start.
if (!process.env.RIDERSHOTS_ONLY || process.env.RIDERSHOTS_ONLY.split(',').includes('barnaby')) {
  const who = { list: 'raceAnimals', id: 'race-horse', chest: [0, 1.2, 0.1], speed: 8.5 };
  const views = { side: { off: [-4.6, 0, 0.3], at: [0, 0, 0.05], fov: 44 }, front: { off: [-2.8, 3.2, 0.7], at: [0, 0, 0.1], fov: 44 }, behind: { off: [2.6, -3.2, 1.0], at: [0, 0, 0.05], fov: 44 } };
  Object.assign(VIEWS, Object.fromEntries(Object.entries(views).map(([k, v]) => [`horse-${k}`, v])));
  await stage(who, 60, 'racing');
  for (let i = 0; i < 8; i++) {
    await shoot(`barnaby-${i}`, who, 'horse-side');
    await page.evaluate(() => window.__oamaruQa.stepSim(3, 1 / 60));
  }
  // Close up: the man, his hands on the reins, his foot in the iron, and the number.
  Object.assign(VIEWS, {
    'horse-rider': { off: [2.3, 1.3, 0.9], at: [0, 0.1, 0.55], fov: 38 }, 'horse-hands': { off: [1.0, 0.75, 0.95], at: [0, 0.3, 0.6], fov: 38 },
    'horse-foot': { off: [1.5, 0.35, 0.05], at: [0.3, 0, -0.1], fov: 40 }, 'horse-number': { off: [-1.9, -0.7, 0.4], at: [-0.2, -0.1, 0.15], fov: 40 },
  });
  for (const v of ['front', 'behind', 'rider', 'hands', 'foot', 'number']) await shoot(`barnaby-${v}`, who, `horse-${v}`);
  // His feet, fore and hind from both sides, and the girth from below, at two moments of the gallop and standing.
  Object.assign(VIEWS, {
    'feet-fore': { off: [1.7, 1.5, -0.55], at: [0, 0.75, -0.85], fov: 36 }, 'feet-hind': { off: [1.7, -1.3, -0.55], at: [0, -0.75, -0.85], fov: 36 },
    'feet-side': { off: [-2.6, 0.1, -0.7], at: [0, 0, -0.75], fov: 46 }, girth: { off: [1.5, 0.5, -0.75], at: [0, 0, -0.35], fov: 40 },
    iron: { off: [0.95, 0.75, 0.05], at: [0.4, 0.13, -0.1], fov: 34 }, 'iron-side': { off: [1.3, 0.1, -0.05], at: [0.4, 0.1, -0.1], fov: 30 },
  });
  const close = ['feet-fore', 'feet-hind', 'feet-side', 'girth', 'iron', 'iron-side'];
  await stage(who, 60, 'racing');
  for (const moment of ['a', 'b']) {
    for (const v of close) await shoot(`barnaby-${v}-${moment}`, who, v);
    await page.evaluate(() => window.__oamaruQa.stepSim(12, 1 / 60));
  }
  await stage(who, 60, 'countdown');
  await shoot('barnaby-grid', who, 'horse-front');
  for (const v of close) await shoot(`barnaby-${v}-grid`, who, v);
}
// The other animals of the Race, at the run and waiting at the start.
const RACERS = {
  ewe: { list: 'raceAnimals', id: 'race-sheep', chest: [0, 0.45, 0], speed: 6.6 },
  collie: { list: 'raceAnimals', id: 'race-dog', chest: [0, 0.4, 0], speed: 7.2 },
  goose: { list: 'raceAnimals', id: 'race-goose', chest: [0, 0.38, 0], speed: 6.3 },
  cat: { list: 'raceAnimals', id: 'race-cat', chest: [0, 0.25, 0], speed: 6.5 },
};
Object.assign(VIEWS, { 'small-side': { off: [-2, 0, 0.25], at: [0, 0, 0], fov: 40 }, 'small-front': { off: [-1.1, 1.6, 0.4], at: [0, 0, 0], fov: 40 } });
for (const [name, who] of pick(RACERS, process.env.RIDERSHOTS_ONLY)) {
  await stage(who, 60, 'racing');
  for (let i = 0; i < 4; i++) {
    await shoot(`${name}-${i}`, who, 'small-side');
    await page.evaluate(() => window.__oamaruQa.stepSim(4, 1 / 60));
  }
  await shoot(`${name}-front`, who, 'small-front');
  await stage(who, 60, 'countdown');
  await shoot(`${name}-grid`, who, 'small-front');
  if (name === 'goose') {
    for (const k of [1, 2, 3, 4]) {
      await page.evaluate(() => window.__oamaruQa.stepSim(8, 1 / 60));
      await shoot(`goose-grid-${k}`, who, 'small-front');
    }
  }
}
await browser.close();
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no errors');
process.exit(errors.length ? 1 : 0);
