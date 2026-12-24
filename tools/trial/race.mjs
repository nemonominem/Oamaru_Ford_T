/**
 * C-098: the start of a race with the whole field, on the real traffic (three rival cars, two cyclists, five animals, the
 * brewery dray and its casks), for either contact engine. Plain Node, no browser.
 *
 * Written, with its limits, before the first run on 24 Dec 2026. Two measures were put right after it, no limit was moved:
 * a struck vehicle is looked at where the engine's answer puts it, not where it stood before the tick (its share of the
 * answer reaches it through the traffic); and a rival waiting behind a player who never starts is compared with the built-in
 * rules, where it waits as long.
 */
import { withTraffic } from '../../tests/trafficHarness.mjs';
import { ENV, LIMITS, insideStatics, shovedInside } from '../contactTrial/scenes.mjs';

const { createInitialVehicleState, stepVehiclePhysics } = await import('../../src/sim/physics.ts');
const { carPenetration } = await import('../../src/sim/carFootprint.ts');
const { tickCarAndContacts } = await import('../../src/sim/contacts/contactWorld.ts');
const { projectToCircuitLoop, sampleCircuitLoop, wrapCircuitAngle } = await import('../../src/sim/circuitPath.ts');

const { createRailway, MAIN_LINE_Z } = await import('../../src/sim/railway.ts');
const { laneKeepOut, openLane } = await import('../../src/sim/roadIslands.ts');

const DT = 1 / 120;
export const RACE_LIMITS = {
  /** The car, or a rival it has struck, inside a wall or post at the end of any tick; and the car inside a vehicle when the engine answers. */
  maxInsideM: LIMITS.maxInsideM,
  /** Longest a rival car may stand still once the flag has dropped, unless the player is parked across it. */
  maxRivalStoppedS: 8,
  /** Each rival car covers at least this share of what it covers in the same seconds on the built-in rules. */
  minRivalShare: 0.5,
};

/** Players: one who races, one who goes for the nearest rival for 25 s and then races, one whose engine never starts. */
export const PLAYERS = ['racer', 'rammer', 'stalled'];

const CONTROLS = {
  steer: 0, horn: false, throttleInput: 1, brakeInput: 0, reverseInput: false, handThrottle: 0.6, sparkAdvance: 0.6,
  lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};

const asObstacle = (v) => ({ x: v.x, z: v.z, radius: 3, kind: 'vehicle', restitution: 0.2, vx: v.vx, vz: v.vz, box: v.box, yaw: v.yaw });

/**
 * C-026: a car standing on the rails when the goods train comes, handbrake on or driver aboard and driving off. The train
 * creeps and shoves it along. Limits as everywhere: never more than maxInsideM inside the train, a wall or a post.
 */
export function onTheRails(makeWorld, { yaw, off, dir, controls, secs = 60 }) {
  const world = makeWorld();
  const railway = createRailway();
  const id = dir > 0 ? 'goods-pm' : 'goods-up';
  railway.runForQa(id, 40);
  const car = createInitialVehicleState({ bestLapSec: null });
  Object.assign(car, { x: -104, z: MAIN_LINE_Z + off, yaw, engineRunning: true });
  const out = { insideTrain: 0, insideStatic: 0, insideWhat: '', met: false, fastestTrainMps: 0, fastestCarMps: 0, finite: true, jumpM: 0 };
  let overTicks = 0;
  for (let i = 0; i < secs / DT && railway.train(); i++) {
    const obs = railway.vehicles().map(asObstacle);
    const [x0, z0] = [car.x, car.z];
    tickCarAndContacts(world, car, obs, { onTouch: () => (out.met = true), strikeActor: () => {} }, (mover) => {
      stepVehiclePhysics(car, { ...CONTROLS, throttleInput: 0, handThrottle: 0, handbrakePos: 1, ...controls }, 'standard', ENV, DT, 'pre-race', false, mover);
      railway.step(DT, { hour: 12, weekday: 'Tuesday', car });
      railway.vehicles().forEach((v, k) => Object.assign(obs[k], asObstacle(v)));
    });
    if (![car.x, car.z, car.yaw, car.vx, car.vz].every(Number.isFinite)) return { ...out, finite: false };
    out.jumpM = Math.max(out.jumpM, Math.hypot(car.x - x0, car.z - z0));
    out.fastestCarMps = Math.max(out.fastestCarMps, Math.hypot(car.vx, car.vz));
    if (out.met && railway.vehicles().length && Math.hypot(car.x - railway.vehicles()[0].x, car.z - railway.vehicles()[0].z) < 6)
      out.fastestTrainMps = Math.max(out.fastestTrainMps, railway.train()?.speed ?? 0);
    let deep = 0;
    for (const v of railway.vehicles())
      deep = Math.max(deep, carPenetration(car, { kind: 'box', x: v.x, z: v.z, yaw: v.yaw, shape: v.box }).depth);
    if (deep > LIMITS.maxInsideM) overTicks += 1;
    if (deep > out.insideTrain) [out.insideTrain, out.insideTrainAt] = [deep, `${(i * DT).toFixed(1)} s, x ${car.x.toFixed(1)} z ${car.z.toFixed(1)}`];
    const s = insideStatics(car, 'pre-race', !!world);
    if (s.depth > out.insideStatic) [out.insideStatic, out.insideWhat] = [s.depth, s.what];
  }
  world?.dispose();
  return { ...out, overTicks, end: { x: car.x, z: car.z, yaw: car.yaw }, trainLeft: !railway.train() };
}

/** `trains`: one every 45 s, first at 12 s, so the field queues at the crossings; a rammer then rams all through. */
export async function raceStart(makeWorld, player, seed, secs = 45, trains = false) {
  return withTraffic((traffic) => {
    const world = makeWorld();
    const railway = createRailway();
    traffic.setTrialMode('race');
    if (world) traffic.setShovable(true);
    traffic.stageRaceGrid();
    const car = createInitialVehicleState({ bestLapSec: null, bestCourtesy: 0, errandsCompleted: 0 });
    Object.assign(car, { x: -59.4, z: -1.35, yaw: Math.PI / 2, engineRunning: true, lapCount: 1, nextSector: 1 });
    const seen = {
      insideStatic: 0, insideStaticWhat: '', insideVehicle: 0, insideVehicleAfterTraffic: 0, shovedInside: 0, shovedInsideWhat: '',
      insideTrain: 0, rivalInTrain: 0, rivalInTrainWhat: '', ranOver: 0, trainTouches: 0, queueHits: 0, rivalTouches: 0, vehicleTouches: 0, livingHits: 0, maxNear: 0, finite: true,
    };
    const cars = () => traffic.getDynamicDebugStates().filter((d) => d.kind === 'car');
    const rivals = cars().map((c) => ({ id: c.id, x: c.x, z: c.z, wentM: 0, stoppedS: 0, longestStopS: 0 }));
    const tickMs = [];
    const trace = [];
    const held = 3.15;
    let stuckS = 0;
    let backS = 0;
    /** `answer`: before the traffic has moved, at the pose the engine has given each vehicle. */
    const inVehicle = (key, t, before) => {
      traffic.getObstacles().forEach((o, k) => {
        if (!o.box || !(o.radius > 0) || o.kind === 'animal' || Math.abs(o.x - car.x) > 7 || Math.abs(o.z - car.z) > 7) return;
        const [s, b] = [o.shove, before?.[k]];
        const at = s && b ? { x: o.x + s.x - b.x + (o.vx ?? 0) * DT, z: o.z + s.z - b.z + (o.vz ?? 0) * DT, yaw: o.yaw + s.yaw - b.yaw } : o;
        const d = carPenetration(car, { kind: 'box', x: at.x, z: at.z, yaw: at.yaw, shape: o.box }).depth;
        if (d > 0.02) seen[`${key}Ticks`] = (seen[`${key}Ticks`] ?? 0) + 1;
        if (d <= seen[key]) return;
        seen[key] = d;
        seen[`${key}What`] = `${o.actorType ?? o.kind} ${o.actorIdx ?? ''} at ${t.toFixed(2)} s, car ${car.speedMps.toFixed(1)} m/s yaw ${car.yaw.toFixed(2)} yawRate ${car.yawRate.toFixed(2)}, it ${Math.hypot(o.vx ?? 0, o.vz ?? 0).toFixed(1)} m/s yaw ${o.yaw.toFixed(2)}${s ? `, shove ${JSON.stringify(s, (_, v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v))}` : ''}`;
      });
    };
    const n = Math.round((held + secs) / DT);
    for (let i = 0; i < n; i++) {
      const t = i * DT;
      const holding = t < held;
      traffic.setRaceCountdownHold(holding, holding ? 0 : 1);
      traffic.beginFrame();

      // The driver: steer for a point ahead; back out for two seconds when stuck, as a player would.
      const at = projectToCircuitLoop(car.x, car.z);
      const ahead = at.dist + 7 + car.speedMps * 0.7;
      const island = laneKeepOut(at.dist, 1.55); // C-065: round the memorial, on the side he is on
      let aim = sampleCircuitLoop(ahead, island ? openLane(at.laneOffset, island) : 1);
      if (player === 'rammer' && (trains || t - held < 25)) {
        const near = cars().map((c) => ({ c, d: Math.hypot(c.x - car.x, c.z - car.z) })).sort((a, b) => a.d - b.d)[0];
        if (near.d < 25) aim = near.c;
      }
      const off = wrapCircuitAngle(car.yaw - Math.atan2(aim.x - car.x, aim.z - car.z));
      stuckS = !holding && car.speedMps < 0.4 ? stuckS + DT : 0;
      if (stuckS > 1.5) [backS, stuckS] = [2, 0];
      backS = Math.max(0, backS - DT);
      const backing = backS > 0;
      const slow = Math.abs(off) > 0.5 && car.speedMps > 5;
      const c = {
        ...CONTROLS, steer: Math.max(-1, Math.min(1, off * 2.2)) * (backing ? -1 : 1),
        throttleInput: backing || slow ? 0 : 1, brakeInput: slow ? 0.6 : 0, reverseInput: backing,
      };
      if (player === 'stalled') Object.assign(c, { throttleInput: 0, handThrottle: 0, brakeInput: 1, reverseInput: false, handbrakePos: 1 });

      if (trains && i % (45 * 120) === 12 * 120) railway.runForQa(i % (90 * 120) === 12 * 120 ? 'goods-pm' : 'goods-up', 110);
      const mainLine = railway.vehicles().map(asObstacle);
      const obs = mainLine.length ? [...traffic.getObstacles(), ...mainLine] : traffic.getObstacles();
      const before = obs.map((o) => (o.shove ? { x: o.shove.x, z: o.shove.z, yaw: o.shove.yaw } : null));
      const t0 = performance.now();
      tickCarAndContacts(world, car, obs, {
        onTouch: (o) => {
          if (o.kind === 'vehicle') seen.vehicleTouches += 1;
          if (o.actorType === 'car') seen.rivalTouches += 1;
          if (mainLine.includes(o)) seen.trainTouches += 1;
          if (o.actorType && Math.abs(o.z - MAIN_LINE_Z) < 30 && railway.crossings.some((k) => k.closed && Math.abs(k.x - o.x) < k.halfWidth)) seen.queueHits += 1;
        },
        strikeActor: traffic.notifyActorCollision,
        onLivingHit: () => (seen.livingHits += 1),
      }, (mover) => {
        stepVehiclePhysics(car, c, 'standard', ENV, DT, 'race', holding, mover);
        if (!trains) return;
        railway.step(DT, { hour: 12, weekday: 'Sunday', car });
        railway.vehicles().forEach((v, k) => mainLine[k] && Object.assign(mainLine[k], asObstacle(v)));
      });
      tickMs.push(performance.now() - t0);
      inVehicle('insideVehicle', t, before);
      traffic.update(DT, t, 0, false, {
        x: car.x, z: car.z, yaw: car.yaw, speedMps: car.speedMps, badDrivingIntensity: 0, hornJustFired: false,
        surface: car.currentSurface, trialMode: 'race', nightFactor: 0, lapCount: car.lapCount, crossings: railway.crossings,
      });
      let under = false;
      for (const v of railway.vehicles()) {
        const train = { kind: 'box', x: v.x, z: v.z, yaw: v.yaw, shape: v.box };
        seen.insideTrain = Math.max(seen.insideTrain, carPenetration(car, train).depth);
        for (const o of traffic.getObstacles()) {
          if (!o.box || o.kind === 'animal' || Math.abs(o.x - v.x) > 9 || Math.abs(o.z - v.z) > 9) continue;
          const d = carPenetration(o, train, o.box).depth;
          if (d > 0.02) under = true;
          if (d > seen.rivalInTrain) [seen.rivalInTrain, seen.rivalInTrainWhat] = [d, `${o.actorType ?? o.kind} ${o.actorIdx ?? ''} at ${t.toFixed(1)} s, x ${o.x.toFixed(1)} z ${o.z.toFixed(1)}, ${Math.hypot(o.vx, o.vz).toFixed(1)} m/s${o.shove ? `, shaken ${o.shove.shakenSec.toFixed(1)} s` : ''}`];
        }
      }
      if (under) seen.ranOver += DT;
      inVehicle('insideVehicleAfterTraffic', t);

      const s = insideStatics(car, 'race', !!world);
      if (s.depth > seen.insideStatic) [seen.insideStatic, seen.insideStaticWhat] = [s.depth, `${s.what} at ${t.toFixed(1)} s`];
      if (world && (s.depth > 0.02 || (t > 126 && t < 131 && i % 30 === 0))) {
        const r = (v) => Number((v ?? 0).toFixed(2));
        const by = obs.map((o, k) => ({ o, k })).filter(({ o }) => o.radius > 0 && Math.hypot(o.x - car.x, o.z - car.z) < 5.5)
          .map(({ o, k }) => `${o.actorType ?? o.kind}#${k}(${r(o.x)},${r(o.z)} v ${r(o.vx)},${r(o.vz)} yaw ${r(o.yaw)}${o.shove ? ` sh ${r(o.shove.x)},${r(o.shove.z)} v ${r(o.shove.vx)},${r(o.shove.vz)}` : ' KIN'} d ${o.box ? r(carPenetration(car, { kind: 'box', x: o.x, z: o.z, yaw: o.yaw, shape: o.box }).depth) : ''})`);
        const pr = world.loosePropPoses().map((p, k) => ({ p, k })).filter(({ p }) => Math.hypot(p.x - car.x, p.z - car.z) < 5).map(({ p, k }) => `${p.id}/${k}(${r(p.x)},${r(p.y)},${r(p.z)})`);
        if ((globalThis.dbg = (globalThis.dbg ?? 0) + 1) < 400) console.log(`D ${t.toFixed(3)} car ${r(car.x)},${r(car.z)} yaw ${r(car.yaw)} v ${r(car.vx)},${r(car.vz)} in ${s.depth.toFixed(3)} ${s.what} thr ${c.throttleInput} rev ${c.reverseInput} hit ${car.staticContactLabel ?? ''} | ${by.join(' ')} | ${pr.join(' ')}`);
      }
      if (i % 4 === 0)
        obs.forEach((o, k) => {
          if (!o.shove?.shakenSec) return;
          const d = shovedInside(o, k, [], 'race');
          if (d.depth > seen.shovedInside) [seen.shovedInside, seen.shovedInsideWhat] = [d.depth, `${o.actorType ?? o.kind} in ${d.what} at ${t.toFixed(1)} s`];
        });
      if (!holding) {
        let near = 0;
        cars().forEach((now, k) => {
          const r = rivals[k];
          const step = Math.hypot(now.x - r.x, now.z - r.z);
          r.wentM += step;
          [r.x, r.z] = [now.x, now.z];
          r.stoppedS = step / DT < 0.3 ? r.stoppedS + DT : 0;
          r.longestStopS = Math.max(r.longestStopS, r.stoppedS);
        });
        for (const o of obs) if (o.radius > 0 && Math.hypot(o.x - car.x, o.z - car.z) < 14) near += 1;
        seen.maxNear = Math.max(seen.maxNear, near);
      }
      if (![car.x, car.z, car.yaw, car.vx, car.vz].every(Number.isFinite) || !obs.every((o) => Number.isFinite(o.x + o.z))) {
        seen.finite = false;
        break;
      }
      if (i % 12 === 0) trace.push(car.x, car.z, car.yaw, ...rivals.flatMap((r) => [r.x, r.z]));
    }
    world?.dispose();
    const sorted = [...tickMs].sort((a, b) => a - b);
    return {
      player, seed, ...seen, field: traffic.getRaceStandings(car.x, car.z, car.lapCount).length,
      carWentTo: Math.round(projectToCircuitLoop(car.x, car.z).dist), speed: car.speedMps,
      rivals: rivals.map(({ id, wentM, longestStopS }) => ({ id, wentM: Math.round(wentM), longestStopS: Number(longestStopS.toFixed(1)) })),
      tick: { median: sorted[sorted.length >> 1], p99: sorted[Math.floor(sorted.length * 0.99)], max: sorted.at(-1) },
      trace,
    };
  }, seed);
}
