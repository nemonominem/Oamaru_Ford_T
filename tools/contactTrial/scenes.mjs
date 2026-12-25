/**
 * C-098: the crash scenes both contact engines are measured on, and what each must do to pass.
 *
 * Written before the Rapier side existed, from PENDING.md P-5 on the qa branch and the C-098 row of ISSUES.md. A limit is
 * not moved after a result is seen; a scene that turns out to measure the wrong thing is fixed for both engines at once and
 * said so in the report.
 *
 * Changed since, for both engines alike (24 Dec, after a fresh review): a struck rival's driver loses the speed the blow took
 * and builds it up again; prop scenes brake after the hit; the slow rows coast so that they touch near their named speed; a
 * shoved vehicle is measured against walls, posts and other vehicles too; scenes added for a turning dray, a cask, the
 * harbour train, a tethered horse, the race barrier and the grass. No limit was changed.
 *
 * Plain Node, no browser. The traffic is stood in for by a few lines (`drivenBy`): a vehicle holds its line and speed.
 */
import '../../tests/setup-node.mjs';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../../src/sim/physics.ts');
const { carPenetration, aabbFootprint } = await import('../../src/sim/carFootprint.ts');
const { VEHICLE_SPECS } = await import('../../src/sim/vehicles/vehicleSpecs.ts');
const { getActiveWorldColliders, ROAD_OBSTRUCTIONS, ROAD_RIBBON_SPECS, WHARF_MOORING_BOLLARDS, WORLD_COLLIDERS, WORLD_EDGE } =
  await import('../../src/sim/terrain.ts');
const { getStandingPropColliders } = await import('../../src/sim/propColliders.ts');
const { tickCarAndContacts, noShove, takeLostSpeed, SHAKEN_ACCEL_MPS2 } = await import('../../src/sim/contacts/contactWorld.ts');

const MPH = 2.23694;
const DT = 1 / 120;
export const LIMITS = {
  /** Furthest the car body may stand inside a wall, post or vehicle at the end of any tick. */
  maxInsideM: 0.02,
  /** Most sideways speed a person or animal may give the car (U-054, U-055). */
  maxSidewaysMps: 0.3,
  /** Speed lost inside half a second with nothing in either contact log (C-102): 5 mph a second. */
  maxUnexplainedDropMph: 2.5,
  /** One tick of the contact engine. The Mac mini is the target; CI is slower, so a pass here is a pass there. */
  maxTickMs: 0.5,
};

const CONTROLS = {
  steer: 0, horn: false, throttleInput: 0.6, brakeInput: 0, reverseInput: false, handThrottle: 0.4, sparkAdvance: 0.6,
  lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};
export const COAST = { ...CONTROLS, throttleInput: 0, handThrottle: 0 };
export const ENV = {
  weather: 'sunny', autoWeather: false, dayOfYear: 45, seasonName: 'Summer', dateLabel: '14 Feb', temperatureC: 18,
  sunriseHour: 6, sunsetHour: 20, timePreset: 'noon', timeHour: 12, windMps: 0, wetness: 0, snowCover: 0,
  visibilityMeters: 1000,
};
const TOURER = { halfWidth: 0.88, front: 1.68, rear: 1.62 };
const DRAY = { halfWidth: 0.95, front: 3.05, rear: 2.15 };

/** A vehicle that holds its heading and speed, as the traffic would (`turn`: rad/s, along an arc). With a `shove` the engine may push it. */
export const vehicle = (x, z, yaw, mph = 0, shape = TOURER, extra = {}) => ({
  x, z, yaw, vx: (Math.sin(yaw) * mph) / MPH, vz: (Math.cos(yaw) * mph) / MPH, radius: 1.6, restitution: 0.38,
  kind: mph === 0 && shape === TOURER ? 'parked-car' : 'vehicle', box: shape, shove: noShove(), ...extra,
});
const person = (x, z, vx = 0, vz = 0) => ({
  x, z, vx, vz, radius: 0.42, kind: 'pedestrian', restitution: 0.92, actorType: 'walker', actorIdx: 0,
});

const round = (v, d = 3) => Number(v.toFixed(d));

/** How far the car stands inside the worst wall or post, by the same measure for both engines. */
export function insideStatics(car, mode, loose) {
  let worst = 0;
  let what = '';
  for (const b of getActiveWorldColliders(mode)) {
    if (car.x < b.minX - 2 || car.x > b.maxX + 2 || car.z < b.minZ - 2 || car.z > b.maxZ + 2) continue;
    const d = carPenetration(car, aabbFootprint(b.minX, b.maxX, b.minZ, b.maxZ)).depth;
    if (d > worst) [worst, what] = [d, b.label];
  }
  for (const p of getStandingPropColliders()) {
    if (Math.abs(p.x - car.x) > 3 || Math.abs(p.z - car.z) > 3) continue;
    if (loose && p.label?.startsWith('Road obstruction')) continue; // a loose prop moves; its old place is not solid
    const d = carPenetration(car, { kind: 'circle', x: p.x, z: p.z, r: p.radius }).depth;
    if (d > worst) [worst, what] = [d, p.label ?? 'post'];
  }
  return { depth: worst, what };
}

/** How far a struck vehicle stands inside a wall, a post or another vehicle: only an engine that shoves can put it there. */
export function shovedInside(o, index, obs, mode) {
  let worst = 0;
  let what = '';
  const look = (fp, name) => {
    const d = carPenetration(o, fp, o.box).depth;
    if (d > worst) [worst, what] = [d, name];
  };
  for (const b of getActiveWorldColliders(mode))
    if (o.x > b.minX - 4 && o.x < b.maxX + 4 && o.z > b.minZ - 4 && o.z < b.maxZ + 4) look(aabbFootprint(b.minX, b.maxX, b.minZ, b.maxZ), b.label);
  for (const p of getStandingPropColliders())
    if (Math.abs(p.x - o.x) < 5 && Math.abs(p.z - o.z) < 5 && !p.label?.startsWith('Road obstruction')) look({ kind: 'circle', x: p.x, z: p.z, r: p.radius }, p.label ?? 'post');
  obs.forEach((q, k) => { if (k !== index && q.box) look({ kind: 'box', x: q.x, z: q.z, yaw: q.yaw, shape: q.box }, 'vehicle'); });
  return { depth: worst, what };
}

/**
 * Drive one scene. Returns what happened, plus the trace of the car every tick for the replay check.
 * `at`: {x, z, yaw, mph}; `obstacles`: () => obstacle[]; `each`: called after every tick with the car, obstacles, tick and lines.
 * `brakeAfterTouchS`: the driver brakes this long after the first touch.
 * `swap`: { atTick, make }: another contact world takes over at that tick, as it does in the game once Rapier has loaded.
 * `resume`: carry on from a saved moment instead of `at` ({ car, obs, lines, contacts }, plain JSON as a replay would hold it).
 */
export function drive(world, { at, obstacles = () => [], controls = CONTROLS, env = ENV, secs = 3, mode = 'pre-race', each, resume, brakeAfterTouchS, swap }) {
  const car = createInitialVehicleState({ bestLapSec: null });
  const v = at.mph / MPH;
  const dir = at.travel ?? at.yaw;
  Object.assign(car, {
    vehicle: at.vehicle ?? 'model-t', x: at.x, z: at.z, yaw: at.yaw, vx: Math.sin(dir) * v, vz: Math.cos(dir) * v, speedMps: v, speedMph: at.mph, engineRunning: true,
  });
  const obs = resume ? resume.obs : obstacles();
  if (resume) {
    Object.assign(car, resume.car);
    world?.beginTick(obs, {});
    world?.restore(resume.contacts);
  }
  const lines = resume ? resume.lines : obs.map((o) => ({
    x: o.x, z: o.z, yaw: o.yaw ?? 0, vx: o.vx ?? 0, vz: o.vz ?? 0, speed: Math.hypot(o.vx ?? 0, o.vz ?? 0), cruise: Math.hypot(o.vx ?? 0, o.vz ?? 0), turn: o.turn ?? 0,
  }));
  const from = obs.map((o) => ({ x: o.x, z: o.z, yaw: o.yaw ?? 0 }));
  const seen = {
    inside: 0, insideWhat: '', insideVehicle: 0, shovedInside: 0, shovedInsideWhat: '', impact: 0, touches: 0, struck: 0, living: 0, maxSideways: 0, maxYawRate: 0,
    unexplainedDropMph: 0, contactMs: 0, ticks: 0, firstTouchS: null, speedAtTouchMph: null, speedAfterMph: null,
  };
  const trace = [];
  const speeds = [];
  const tickMs = [];
  let lastContact = -99;
  let staticSeq = car.staticContactSeq;
  const hooks = {
    onTouch: () => { seen.touches += 1; lastContact = seen.ticks; },
    strikeActor: (o) => {
      seen.struck += 1;
      // What the traffic does today with a struck car: it slows, and holds its line.
      const line = lines[obs.indexOf(o)];
      if (o.actorType === 'car') line.speed *= 0.35;
      if (o.kind === 'pedestrian') { line.vx = 0; line.vz = 0; o.radius = 0; }
    },
    onLivingHit: () => { seen.living += 1; },
  };
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) {
    const before = Math.hypot(car.vx, car.vz);
    if (swap?.atTick === i) world = swap.make();
    const t0 = performance.now();
    const braking = brakeAfterTouchS !== undefined && seen.firstTouchS !== null && i * DT > seen.firstTouchS + brakeAfterTouchS;
    tickCarAndContacts(world, car, obs, hooks, (mover) =>
      stepVehiclePhysics(car, { ...controls, brakePedal: braking }, 'standard', env, DT, mode, false, mover)
    );
    const took = performance.now() - t0;
    seen.contactMs += took;
    tickMs.push(took);
    seen.ticks += 1;
    obs.forEach((o, k) => {
      const l = lines[k];
      if (o.kind === 'pedestrian' || o.actorType === 'barrel') {
        l.x += l.vx * DT;
        l.z += l.vz * DT;
        Object.assign(o, { x: l.x, z: l.z, vx: l.vx, vz: l.vz });
        return;
      }
      // As oamaruTraffic.ts does: the driver takes the push into his line, loses what the blow took, then drives on.
      const s = o.shove;
      if (s) {
        l.speed = takeLostSpeed(s, l.yaw, l.speed);
        l.x += s.x;
        l.z += s.z;
        s.x = s.z = 0;
      }
      if (l.speed < l.cruise) l.speed = Math.min(l.cruise, l.speed + SHAKEN_ACCEL_MPS2 * DT);
      l.yaw += l.turn * DT;
      l.vx = Math.sin(l.yaw) * l.speed;
      l.vz = Math.cos(l.yaw) * l.speed;
      l.x += l.vx * DT;
      l.z += l.vz * DT;
      Object.assign(o, { x: l.x, z: l.z, vx: l.vx, vz: l.vz, ...(o.yaw === undefined ? {} : { yaw: l.yaw + (s?.yaw ?? 0) }) });
    });
    const speed = Math.hypot(car.vx, car.vz);
    if (car.staticContactSeq !== staticSeq) { staticSeq = car.staticContactSeq; lastContact = i; }
    if (lastContact === i || (lastContact === i + 1)) {
      if (seen.firstTouchS === null) { seen.firstTouchS = round((i + 1) * DT); seen.speedAtTouchMph = round(before * MPH, 1); }
    }
    if (seen.firstTouchS !== null && seen.speedAfterMph === null && (i + 1) * DT >= seen.firstTouchS + 0.25) seen.speedAfterMph = round(speed * MPH, 1);
    speeds.push(speed);
    if (i >= 60 && i - lastContact > 60) seen.unexplainedDropMph = Math.max(seen.unexplainedDropMph, (speeds[i - 60] - speed) * MPH);
    const ins = insideStatics(car, mode, !!world);
    if (ins.depth > seen.inside) [seen.inside, seen.insideWhat] = [ins.depth, ins.what];
    for (const o of obs) {
      if (!o.box || o.radius <= 0) continue;
      seen.insideVehicle = Math.max(seen.insideVehicle, carPenetration(car, { kind: 'box', x: o.x, z: o.z, yaw: o.yaw, shape: o.box }).depth);
    }
    obs.forEach((o, k) => {
      if (!o.shove?.shakenSec) return;
      const d = shovedInside(o, k, obs, mode);
      if (d.depth > seen.shovedInside) [seen.shovedInside, seen.shovedInsideWhat] = [d.depth, d.what];
    });
    seen.impact = Math.max(seen.impact, car.impactStrength);
    seen.maxYawRate = Math.max(seen.maxYawRate, Math.abs(car.yawRate));
    seen.maxSideways = Math.max(seen.maxSideways, Math.abs(car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw)));
    trace.push(car.x, car.z, car.yaw, car.vx, car.vz, car.yawRate);
    each?.(car, obs, i, lines);
  }
  for (const k of Object.keys(seen)) if (typeof seen[k] === 'number') seen[k] = round(seen[k], 4);
  return {
    ...seen,
    tickMs: round(seen.contactMs / seen.ticks, 4),
    tickMedianMs: [...tickMs].sort((a, b) => a - b)[tickMs.length >> 1],
    end: { x: round(car.x), z: round(car.z), yawDeg: round(((car.yaw - at.yaw) * 180) / Math.PI, 1), mph: round(speeds.at(-1) * MPH, 1) },
    obstacles: obs.map((o, k) => ({
      // Across the way it was heading, then along it: along, a moving vehicle has driven as well as been pushed.
      movedM: round(Math.abs((o.x - from[k].x) * Math.cos(from[k].yaw) - (o.z - from[k].z) * Math.sin(from[k].yaw))),
      alongM: round((o.x - from[k].x) * Math.sin(from[k].yaw) + (o.z - from[k].z) * Math.cos(from[k].yaw)),
      turnedDeg: round(((o.shove?.yaw ?? 0) * 180) / Math.PI, 1),
    })),
    trace, car, obs,
  };
}

/** A start `back` metres off a wall or post at (x, z), `deg` off square to it. `inYaw`: the heading that faces it squarely. */
const approach = (x, z, inYaw, deg, back, mph) => {
  const yaw = inYaw + (deg * Math.PI) / 180;
  return { x: x - Math.sin(yaw) * back, z: z - Math.cos(yaw) * back, yaw, mph };
};

const S = Math.PI; // heading -z
const E = Math.PI / 2; // heading +x

/** Each case: id, the ledger row it serves, how to run it, and whether the result passes. */
export const CASES = [];
const add = (id, row, scene, pass) => CASES.push({ id, row, scene, pass });
const outside = (r) => Math.max(r.inside, r.insideVehicle, r.shovedInside) <= LIMITS.maxInsideM;

for (const mph of [5, 15, 25])
  for (const deg of [0, 30, 60])
    add(`facade-${mph}mph-${deg}deg`, 'U-051', mph === 5 ? { at: approach(-60, -11, S, deg, 4, 5.4), controls: COAST, secs: 3 } : { at: approach(-60, -11, S, deg, 6, mph), secs: 3 }, outside);

const [bx, bz] = WHARF_MOORING_BOLLARDS[0];
for (const mph of [3, 10])
  for (const off of [0, 0.7])
    add(`bollard-${mph}mph-off${off}`, 'U-032', { at: { x: bx - 2.4, z: bz + off * Math.sign(-bz), yaw: E, mph }, controls: COAST, secs: 3 }, outside);

add('blockade-23mph', 'C-102', { at: { x: -108.9, z: -130, yaw: S, mph: 23 }, secs: 6 }, (r) => outside(r) && r.unexplainedDropMph <= LIMITS.maxUnexplainedDropMph);

// The car on a footpath with something heavy beside the wall: today the walls are answered first and the vehicle after, so
// the second push can put the car back into the first solid. The likeliest road to U-051.
for (const [name, dx, mph] of [['parked-car', 0, 15], ['parked-car', 0, 25], ['moving-dray', 6, 10]])
  add(`pinned-${name}-${mph}mph`, 'U-051', {
    at: { x: -70, z: -9.7, yaw: E + 0.12, mph },
    obstacles: () => (name === 'parked-car' ? [vehicle(-62, -8.4, E + 0.5)] : [vehicle(-62, -8.0, -E - 0.25, dx, DRAY)]),
    secs: 4,
  }, outside);

add('person-into-standing-car', 'U-054', { at: { x: -60, z: 2, yaw: E, mph: 0 }, obstacles: () => [person(-60, 3.6, 0, -1.3)], controls: { ...COAST, handbrakePos: 1 }, secs: 2 },
  (r) => r.maxSideways <= LIMITS.maxSidewaysMps);
for (const mph of [6, 16])
  add(`car-into-person-${mph}mph`, 'U-055', { at: { x: -60, z: 2, yaw: E, mph }, obstacles: () => [person(-55, 2.5)], secs: 2 },
    (r) => r.maxSideways <= LIMITS.maxSidewaysMps && r.living > 0);

const RIVAL = { actorType: 'car', actorIdx: 0, kind: 'vehicle' };
add('rival-side-20mph', 'P-5', { at: { x: -60, z: 1, yaw: E, mph: 20 }, obstacles: () => [vehicle(-50, 1, 0, 0, TOURER, RIVAL)], secs: 3 }, outside);
add('rival-side-offset-20mph', 'P-5', { at: { x: -60, z: 2.2, yaw: E, mph: 20 }, obstacles: () => [vehicle(-50, 1, 0, 0, TOURER, RIVAL)], secs: 3 }, outside);
add('rival-rear-25-into-12mph', 'C-098', { at: { x: -72, z: 2.3, yaw: E, mph: 25 }, obstacles: () => [vehicle(-62, 1.7, E, 12, TOURER, RIVAL)], secs: 4 }, outside);
add('rival-headon-12-and-12mph', 'C-098', { at: { x: -72, z: 2.4, yaw: E, mph: 12 }, obstacles: () => [vehicle(-55, 1.7, -E, 12, TOURER, RIVAL)], secs: 4 }, outside);
add('dray-tail-15mph', 'P-5', { at: { x: -72, z: 1, yaw: E, mph: 15 }, obstacles: () => [vehicle(-60, 1, E, 3, DRAY)], secs: 3 }, outside);
add('dray-corner-15mph', 'P-5', { at: { x: -72, z: 2.3, yaw: E, mph: 15 }, obstacles: () => [vehicle(-60, 1, E, 3, DRAY)], secs: 3 }, outside);

// A dray on the brewery shuttle's tight arc (3 m radius, 3.1 m/s) swinging its nose across the car, and a rival held up by it.
add('dray-turning-into-car', 'C-098', { at: { x: -60, z: 1, yaw: E, mph: 6 }, obstacles: () => [vehicle(-50, 4.4, -E, 6.9, DRAY, { turn: -0.7 })], secs: 4 }, outside);
add('rival-held-nose-to-nose', 'C-098', { at: { x: -60, z: 1.7, yaw: E, mph: 4 }, obstacles: () => [vehicle(-55, 1.7, -E, 6, TOURER, RIVAL)], secs: 10 }, outside);
add('cask-20mph', 'C-098', { at: { x: -72, z: 1, yaw: E, mph: 20 }, obstacles: () => [{ x: -60, z: 1.2, vx: -2.4, vz: 0, radius: 0.42, kind: 'prop', restitution: 0.45, actorType: 'barrel', actorIdx: 0 }], secs: 3 },
  (r) => outside(r) && r.struck > 0);
// The harbour engine (20 t, not to be moved) and a tethered horse: solids that do not give way.
add('train-10mph', 'U-059', { at: { x: -72, z: 1, yaw: E, mph: 10 }, obstacles: () => [vehicle(-60, 1, E, 3, { halfWidth: 1.2, front: 3.4, rear: 3.4 }, { shove: undefined, radius: 3 })], secs: 3 }, outside);
add('horse-10mph', 'C-123', { at: { x: -72, z: 1, yaw: E, mph: 10 }, obstacles: () => [vehicle(-60, 1.3, 0, 0, { halfWidth: 0.35, front: 1.2, rear: 1.1 }, { shove: undefined, kind: 'animal', actorType: 'horse', actorIdx: 0 })], secs: 3 }, outside);
add('race-barrier-23mph', 'C-102', { at: { x: -104, z: -140, yaw: S, mph: 23 }, secs: 4, mode: 'race' }, (r) => outside(r) && r.unexplainedDropMph <= LIMITS.maxUnexplainedDropMph);
// U-055: three people round the car on the grass at a walking pace.
add('grass-three-people', 'U-055', { at: { x: -118, z: -160, yaw: E, mph: 3 }, obstacles: () => [person(-114, -161.6, 0, 1.2), person(-113, -158.4, 0, -1.2), person(-112.5, -160, -1.2, 0)], secs: 3 },
  (r) => r.maxSideways <= LIMITS.maxSidewaysMps);

add('town-edge-20mph', 'U-056', { at: { x: -104, z: -165, yaw: S + 0.4, mph: 20 }, secs: 3 }, (r) => outside(r) && r.end.z >= WORLD_EDGE.minZ - LIMITS.maxInsideM);

const roadHalf = (x, z) => ROAD_RIBBON_SPECS.filter((r) => r.materialKind !== 'mud' && x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax);
for (const o of ROAD_OBSTRUCTIONS)
  for (const mph of [10, 20]) {
    // Along the road the prop stands in, square to it, a little off centre as a real clip is.
    const road = roadHalf(o.x, o.z)[0];
    const alongX = !road || road.xMax - road.xMin > road.zMax - road.zMin;
    const at = alongX ? { x: o.x - 7, z: o.z + 0.25, yaw: E, mph } : { x: o.x + 0.25, z: o.z - 7, yaw: 0, mph };
    add(`prop-${o.id.slice(4)}-${mph}mph`, 'C-098', { at, secs: 10, controls: COAST, brakeAfterTouchS: 0.6, prop: o.id, propKind: o.kind }, outside);
  }

/**
 * Where a struck prop lies once the driver has braked: whether every part is at rest, how far the nearest is from the car, and
 * how many parts lie on a road at all (the row asks for none on the road ribbon; every prop here starts on one).
 */
export function propRest(world, car, id) {
  const parts = world.loosePropPoses().filter((p) => p.id === id);
  return {
    atRest: parts.every((p) => world.looseAtRest(id, p.part)),
    nearestToCarM: round(Math.min(...parts.map((p) => Math.hypot(p.x - car.x, p.z - car.z))), 2),
    partsOnRoad: parts.filter((p) => roadHalf(p.x, p.z).length > 0).length,
    parts: parts.length,
    lowestY: round(Math.min(...parts.map((p) => p.y)), 2),
    asideM: parts.map((p) => {
      const start = ROAD_OBSTRUCTIONS.find((o) => o.id === id);
      const f = [Math.sin(car.yaw), Math.cos(car.yaw)];
      return round(Math.abs((p.x - start.x) * f[1] - (p.z - start.z) * f[0]), 2);
    }),
  };
}

/** U-051 at large: seeded approaches to the nine town blocks, some with a parked car in the way. */
export function wallSweep(makeWorld, count = 240) {
  let seed = 1914;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const blocks = WORLD_COLLIDERS.slice(0, 9);
  const out = { runs: 0, over: 0, worst: 0, worstCase: null, worstCarInWall: 0 };
  while (out.runs < count) {
    const b = blocks[Math.floor(rnd() * blocks.length)];
    const side = Math.floor(rnd() * 4);
    const t = 0.05 + rnd() * 0.9;
    const deg = (rnd() - 0.5) * 140;
    const mph = 4 + rnd() * 22;
    const withCar = rnd() < 0.5;
    const [x, z, yaw] = side === 0 ? [b.minX + (b.maxX - b.minX) * t, b.minZ, 0] : side === 1 ? [b.minX + (b.maxX - b.minX) * t, b.maxZ, S]
      : side === 2 ? [b.minX, b.minZ + (b.maxZ - b.minZ) * t, E] : [b.maxX, b.minZ + (b.maxZ - b.minZ) * t, -E];
    const at = approach(x, z, yaw, deg, 5, mph);
    const free = createInitialVehicleState({ bestLapSec: null });
    Object.assign(free, at);
    if (insideStatics(free, 'pre-race', false).depth > 0) continue;
    if (at.x < WORLD_EDGE.minX || at.x > WORLD_EDGE.maxX || at.z < WORLD_EDGE.minZ || at.z > WORLD_EDGE.maxZ) continue; // no start outside the town
    // The parked car stands along the wall, one car's width off it, where the approach meets the wall.
    const off = 1.4 + rnd() * 1.2;
    const parked = withCar ? [vehicle(x - Math.sin(yaw) * off, z - Math.cos(yaw) * off, yaw + E + (rnd() - 0.5) * 0.6)] : [];
    if (parked.length && carPenetration(free, { kind: 'box', x: parked[0].x, z: parked[0].z, yaw: parked[0].yaw, shape: TOURER }).depth > 0) continue;
    if (parked.length && shovedInside(parked[0], 0, parked, 'pre-race').depth > 0) continue; // nobody parks in a tree guard
    const world = makeWorld();
    const r = drive(world, { at, obstacles: () => parked, secs: 2.5 });
    world?.dispose();
    out.runs += 1;
    out.worstCarInWall = Math.max(out.worstCarInWall, r.inside);
    const deep = Math.max(r.inside, r.insideVehicle, r.shovedInside);
    if (deep > LIMITS.maxInsideM) out.over += 1;
    if (deep > out.worst) { out.worst = deep; out.worstCase = { at, mph: round(mph, 1), deg: round(deg), withCar, car: r.inside, vehicle: r.insideVehicle, shoved: r.shovedInside, what: r.shovedInside === deep ? r.shovedInsideWhat : r.insideWhat }; }
  }
  return out;
}

/** C-014 and C-015: the tyre model on its own, nothing to hit. Same code in both engines unless the engine takes over the tyres. */
export function tyreProbes(makeWorld) {
  const rows = [];
  for (const [name, wetness, snowCover] of [['dry', 0, 0], ['rain', 1, 0], ['snow', 0.4, 1]]) {
    const env = { ...ENV, wetness, snowCover };
    const world = makeWorld();
    const lock = drive(world, { at: { x: -56, z: 0, yaw: E, mph: 15 * MPH }, controls: { ...COAST, steer: 1 }, env, secs: 1 });
    const straight = drive(world, { at: { x: -56, z: 0, yaw: E, mph: 15 * MPH }, controls: COAST, env, secs: 1 });
    world?.dispose();
    rows.push({ road: name, fullLockEndMps: round(lock.end.mph / MPH, 2), straightEndMps: round(straight.end.mph / MPH, 2), turnedDeg: lock.end.yawDeg });
  }
  return rows;
}

export const MODEL_T_FOOTPRINT = VEHICLE_SPECS['model-t'].footprint;
