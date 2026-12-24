const { advanceAlongCircuit, chooseLaneAndSpeed, noteRoadUser } = await import('/home/user/review-main/src/sim/circuitDriving.ts');
const { insideIsland, islandsOnCircuit, laneKeepOut } = await import('/home/user/review-main/src/sim/roadIslands.ts');
const { sampleCircuitLoop } = await import('/home/user/review-main/src/sim/circuitPath.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const M = (await import('/home/user/review-main/src/sim/troopersMemorial.ts')).TROOPERS_MEMORIAL;
const AT = islandsOnCircuit()[0].dist; const DT = 1/120;
function drivePast(baseLane, speed, { radius, maxLaneHalf, lookAhead, lat, damp, rate }, startLane = baseLane) {
  let me = { progress: AT - 60, curLane: startLane, baseLane, baseSpeed: speed, radius, lookAhead, maxLaneHalf, idx: 0, lowSpeedSec: 0 };
  let yaw = sampleCircuitLoop(me.progress, baseLane).yaw; let v = speed;
  const out = { slowest: Infinity, inside: false, sec: 0, maxDecel: 0, stopSec: 0, minClear: Infinity, kerb: false };
  for (let t = 0; t < 90 * 120 && me.progress < AT + 15; t++) {
    const aim = chooseLaneAndSpeed(me, []);
    const v0 = v; v += (aim.targetSpeed - v) * (1 - Math.exp(-rate * DT));
    out.maxDecel = Math.max(out.maxDecel, (v0 - v) / DT);
    out.slowest = Math.min(out.slowest, v);
    if (v < 0.3) out.stopSec += DT;
    const s = advanceAlongCircuit(me.progress, me.curLane, aim.targetLane, yaw, v, lat, damp, DT);
    me = { ...me, progress: s.nextProgress, curLane: s.nextLane }; yaw = s.yaw;
    if (insideIsland(me.progress, me.curLane, Math.min(radius, 0.95), 2.2)) out.inside = true;
    const dx = Math.abs(s.x - M.x) - M.half, dz = Math.abs(s.z - M.z) - M.half;
    if (dz < 2.2) out.minClear = Math.min(out.minClear, dx);
    out.sec += DT;
  }
  return { ...out, past: me.progress >= AT + 15 };
}
const CAR = { radius: 1.55, maxLaneHalf: 4.6, lookAhead: 16.5, lat: 1.7, damp: 2.6, rate: 5.2 };
const DRAY = { radius: 1.75, maxLaneHalf: 4.3, lookAhead: 14.5, lat: 1.35, damp: 3, rate: 4.5 };
const BIKE = { radius: 0.68, maxLaneHalf: 5.2, lookAhead: 10.5, lat: 1.7, damp: 3.2, rate: 5 };
for (const [who, kind, speeds] of [['car', CAR, [7.9, 11.8, 14.1]], ['dray', DRAY, [2.45, 3.1]], ['bike', BIKE, [5, 8]]]) {
  for (const speed of speeds) {
    let worst = null; const rows = [];
    for (let lane = -kind.maxLaneHalf; lane <= kind.maxLaneHalf + 1e-9; lane += 0.1) {
      const r = drivePast(lane, speed, kind);
      rows.push({ lane: +lane.toFixed(1), ...r });
    }
    const bad = rows.filter((r) => !r.past || r.inside);
    const slow = rows.reduce((a, b) => (a.slowest / speed < b.slowest / speed ? a : b));
    const dec = rows.reduce((a, b) => (a.maxDecel > b.maxDecel ? a : b));
    const clr = rows.reduce((a, b) => (a.minClear < b.minClear ? a : b));
    console.log(who, speed, 'bad', bad.length, bad.slice(0, 3).map((b) => b.lane), 'slowest ratio', (slow.slowest / speed).toFixed(2), '@lane', slow.lane, 'maxDecel', dec.maxDecel.toFixed(1), '@', dec.lane, 'minCentreClear', clr.minClear.toFixed(2), '@', clr.lane, 'stopSec max', Math.max(...rows.map((r) => r.stopSec)).toFixed(2));
  }
}
// base lanes in game
for (const [who, kind, speed, lane] of [['car', CAR, 14.1, 2.3], ['car', CAR, 14.1, 2.1], ['car', CAR, 14.1, -2.2], ['car', CAR, 11.8, 2.1]]) console.log(who, speed, lane, JSON.stringify(drivePast(lane, speed, kind)));
// shoved to the middle: base lane 2.3 but currently at lane 0 at various distances
for (const d of [40, 25, 15, 10, 6]) {
  let me = { progress: AT - d, curLane: 0, baseLane: 2.3, baseSpeed: 11, radius: 1.55, lookAhead: 16.5, maxLaneHalf: 4.6, idx: 0, lowSpeedSec: 0 };
  console.log('at', d, 'm before in lane 0:', JSON.stringify(chooseLaneAndSpeed(me, [])), JSON.stringify(laneKeepOut(me.progress, 1.55)));
}
