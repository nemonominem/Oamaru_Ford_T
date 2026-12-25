/**
 * C-092: proves that a change to the traffic's code is a pure move. Runs the whole traffic in Node, writes down where everything is ten
 * times a second, and prints a fingerprint: position, speed and size of everybody, and place, turn and visibility of every drawn part. The same fingerprint
 * before and after means the same traffic to the last digit, for what happens in this run. Each part of the run has a fingerprint of its
 * own, to see where two versions part. If they differ, run one version twice first: it must agree with itself.
 *
 *   npx tsx tools/trafficTrace/run.mjs [file]      (with a file: the full trace, to diff two versions)
 *
 * The player's car is moved by rule, not driven: round the circuit, then close to the brewery dray, so that people, animals, casks,
 * the waiting place and the crossings can all have something to react to.
 */
import { createHash } from 'node:crypto';
import { closeSync, openSync, writeSync } from 'node:fs';
import { withTraffic } from '../../tests/trafficHarness.mjs';

const { sampleCircuitLoop } = await import('../../src/sim/circuitPath.ts');
const TICK = 1 / 120;
const out = process.argv[2] ? openSync(process.argv[2], 'w') : null;
const hash = createHash('sha256');
let moments = 0;
/** Every object of the drawn traffic: where it stands in its parent, which way it is turned, whether it is shown. */
const drawn = (group) => {
  const numbers = [];
  group.traverse((o) => numbers.push(...o.position, ...o.quaternion, o.visible ? 1 : 0));
  return createHash('sha256').update(new Float64Array(numbers)).digest('hex').slice(0, 12);
};
/** Who makes a sound where; `key` is the 3D object itself, whose ids three.js draws at random. */
const heard = ({ street, ...hints }) => ({ ...hints, street: street.map(({ key, ...e }) => e) });
/** Going north on Thames Street in the Race, 13 m before the waiting place. */
const BREWERY_BEFORE_STRIP = { shuttleDist: 145.9, x: -107, z: -100, yaw: Math.PI };
const seen = { casks: 0, struck: 0, waited: 0 };

await withTraffic((traffic) => {
  let t = 0;
  let car = { x: 0, z: 0, yaw: 0 };
  const run = (label, mode, secs, place, { night = 0, lap = 0 } = {}) => {
    const part = createHash('sha256');
    for (let i = 0; i < Math.round(secs / TICK); i++) {
      t += TICK;
      const at = place(i * TICK);
      const speedMps = Math.min(12, Math.hypot(at.x - car.x, at.z - car.z) / TICK);
      car = at;
      if (i % 2 === 0) traffic.beginFrame();
      traffic.update(TICK, t, 2, night > 0.4, {
        ...car, speedMps, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: i % 900 === 0, surface: 'macadam', trialMode: mode, nightFactor: night, lapCount: lap,
      });
      if (i % 12) continue;
      const obstacles = traffic.getObstacles();
      const casks = obstacles.filter((o) => o.actorType === 'barrel' && o.radius > 0);
      seen.casks = Math.max(seen.casks, casks.length);
      // Every 5 s the first cask on the road is struck, as the car would.
      if (casks.length && i % 600 === 0) {
        traffic.notifyActorCollision(casks[0], 0.6, 0.8, 5);
        seen.struck++;
      }
      const dray = traffic.captureState().breweryDray;
      if (mode === 'race' && dray.curSpeedMps < 0.5) seen.waited++;
      const line = `${JSON.stringify([label, i, drawn(traffic.group), obstacles.map((o) => [o.x, o.z, o.vx, o.vz, o.radius]), traffic.getDynamicDebugStates(), traffic.getPeopleAuditPoints(), dray, heard(traffic.getSpatialAudioHints(car.x, car.z, car.yaw))])}\n`;
      hash.update(line);
      part.update(line);
      if (out) writeSync(out, line);
      moments++;
    }
    console.log(`  ${label}: ${part.digest('hex').slice(0, 12)}`);
  };
  const round = (mps, from) => (s) => {
    const p = sampleCircuitLoop(from + mps * s, -2);
    return { x: p.x, z: p.z, yaw: p.yaw };
  };
  const nearDray = (gap) => () => {
    const d = traffic.captureState().breweryDray;
    return { x: d.x + Math.sin(d.yaw) * gap, z: d.z + Math.cos(d.yaw) * gap, yaw: d.yaw };
  };
  run('street', 'pre-race', 40, round(6, 20));
  run('ahead of the dray', 'pre-race', 15, nearDray(6));
  const saved = structuredClone(traffic.captureState());
  run('night', 'pre-race', 20, round(4, 60), { night: 1 });
  traffic.setTrialMode('race');
  traffic.stageRaceGrid();
  traffic.setRaceCountdownHold(false, 1);
  run('race', 'race', 60, round(9, 48));
  run('behind the dray', 'race', 60, nearDray(-16), { lap: 2 });
  // C-065: put down again and again before the strip beside the memorial, so that it meets somebody there and has to wait.
  for (let k = 0; k < 6; k++) {
    const now = traffic.captureState();
    const spot = BREWERY_BEFORE_STRIP;
    traffic.applyState({ ...now, breweryDray: { ...now.breweryDray, ...spot } });
    run(`before the strip ${k + 1}`, 'race', 6, round(9, 48 + 60 * k), { lap: 2 });
  }
  traffic.applyState(saved);
  run('put back', 'pre-race', 15, round(6, 200));
  traffic.applyState(saved, { resetActors: true });
  run('started again', 'pre-race', 15, round(6, 200));
});

if (out) closeSync(out);
console.log(`${moments} moments, ${seen.casks} casks at once, ${seen.struck} struck, dray standing in ${seen.waited}; fingerprint ${hash.digest('hex').slice(0, 16)}`);
