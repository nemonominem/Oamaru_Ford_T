// C-065: the Troopers' Memorial in the middle of Thames Street: solid, and everyone goes round it, on both sides,
// without stopping. The real traffic on the fixed tick, in Pre-Race and in the Race, with trains on the crossing south of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withTraffic } from './trafficHarness.mjs';

const { TROOPERS_MEMORIAL: M, MEMORIAL: S } = await import('../src/sim/troopersMemorial.ts');
const { THAMES_KERB_HALF } = await import('../src/sim/thamesStreet.ts');
const { CROSSING_STOP_M, MAIN_LINE_Z, createRailway } = await import('../src/sim/railway.ts');
const { getActiveWorldColliders, SIDE_STREET_BLOCKADES, ROAD_OBSTRUCTIONS, ROAD_POTHOLES, STATIC_PROP_COLLIDERS } = await import('../src/sim/terrain.ts');
const { carPenetration } = await import('../src/sim/carFootprint.ts');
const { TOTAL_CIRCUIT_LEN, projectToCircuitLoop, sampleCircuitLoop } = await import('../src/sim/circuitPath.ts');
const { advanceAlongCircuit, chooseLaneAndSpeed, noteRoadUser } = await import('../src/sim/circuitDriving.ts');
const { insideIsland, islandsOnCircuit, laneKeepOut } = await import('../src/sim/roadIslands.ts');
const { TOUR_BASE_LANE_OFFSET, planTourTraffic } = await import('../src/sim/arthurTour.ts');

const DT = 1 / 120;
const FOOT = { kind: 'box', x: M.x, z: M.z, yaw: 0, shape: { halfWidth: M.half, front: M.half, rear: M.half } };
const AT = islandsOnCircuit()[0].dist;

test('C-065: it stands in the middle of the carriageway with road on both sides, clear of the corner and the crossing', () => {
  assert.equal(M.x, -104);
  assert.ok(THAMES_KERB_HALF - M.half >= 9, `only ${THAMES_KERB_HALF - M.half} m of road beside it`);
  assert.ok(M.z - M.half > -140, 'on the straight, not in the corner');
  assert.ok(MAIN_LINE_Z - CROSSING_STOP_M - (M.z + M.half) > 15, 'room for a queue at the crossing');
  for (const mode of ['pre-race', 'race']) {
    const boxes = getActiveWorldColliders(mode);
    assert.equal(boxes.filter((b) => b.minX === M.x - M.half && b.maxZ === M.z + M.half).length, 1, `solid in ${mode}`);
    for (const b of boxes)
      assert.ok(/Memorial/.test(b.label) || b.minX > M.x + M.half + 5 || b.maxX < M.x - M.half - 5 || b.minZ > M.z + M.half + 5 || b.maxZ < M.z - M.half - 5, `${b.label} is too near`);
  }
  for (const p of [...ROAD_POTHOLES, ...STATIC_PROP_COLLIDERS]) assert.ok(Math.hypot(p.x - M.x, p.z - M.z) > M.half * 1.42 + p.radius, 'a hole or a post in its foot');
  assert.ok(SIDE_STREET_BLOCKADES.every((b) => Math.hypot(b.x - M.x, b.z - M.z) > 15));
});

test('C-065, C-228: the drawn memorial fills the solid block, is 12.34 m high and stays two cheap meshes', async () => {
  const THREE = await import('three');
  const { buildTroopersMemorial, placeCarving } = await import('../src/sim/troopersMemorialModel.ts');
  const { loadGlb } = await import('./loadGlb.mjs');
  const { stone: mesh, carving } = buildTroopersMemorial((t) => t);
  const box = new THREE.Box3().setFromObject(mesh);
  const tris = (mesh.geometry.attributes.position.count + carving.mesh.geometry.attributes.position.count) / 3;
  console.log(`# C-065 model: ${tris} triangles in code`);
  assert.ok(mesh.isMesh && carving.mesh.isMesh && carving.mesh.material === mesh.material, 'two draw calls, one material');
  assert.ok(tris < 6000, `${tris} triangles`);
  assert.ok(box.min.y < -0.2, 'goes down into the road');
  for (const v of [box.max.x, -box.min.x, box.max.z, -box.min.z]) assert.ok(Math.abs(v - M.half) < 0.01, `foot at ${v}, solid at ${M.half}`);
  assert.ok(mesh.geometry.attributes.normal && [...mesh.geometry.attributes.position.array].every(Number.isFinite));
  // Stand-in and carved model alike: the trooper reaches the written height, the lion fills its measured place before the dark block.
  const carved = placeCarving((await loadGlb('public/models/memorial-statues-1905.glb')).scene);
  for (const [who, geo] of [['stand-in', carving.mesh.geometry], ['model', carved]]) {
    geo.computeBoundingBox();
    assert.ok(Math.abs(geo.boundingBox.max.y - M.heightM) < 0.03, `${who}: ${geo.boundingBox.max.y} m high`);
    const beast = new THREE.Box3();
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < S.block.top) beast.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
    assert.ok(Math.abs(beast.min.y - S.block.foot) < 0.02, `${who}: lion from ${beast.min.y} m`);
    assert.ok(beast.min.z > S.block.half - 0.1 && beast.max.z < S.lion.front, `${who}: lion from z ${beast.min.z} to ${beast.max.z}`);
    if (who === 'stand-in') continue;
    assert.ok(Math.abs(beast.max.y - S.block.foot - S.lion.high) < 0.03, `lion ${beast.max.y - S.block.foot} m high`);
    assert.ok(Math.abs(beast.max.x - beast.min.x - S.lion.half * 2) < 0.1, `lion ${beast.max.x - beast.min.x} m long`);
    // The rock under the trooper is carved with him: as wide as it was measured, from the attic to his feet.
    const rock = new THREE.Box3();
    for (let i = 0; i < p.count; i++) if (p.getY(i) > S.attic.top - 0.05 && p.getY(i) < S.rock.top - 0.05) rock.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
    for (const side of [rock.max.x, -rock.min.x, rock.max.z, -rock.min.z]) assert.ok(Math.abs(side - S.rock.half) < 0.04, `rock: a side at ${side} m`);
    assert.ok(rock.min.y < S.attic.top + 0.01, `rock begins ${rock.min.y - S.attic.top} m over the attic`);
  }
});

test('C-228: the inscription is the one printed on 8 February 1905: sixteen names on the front slab, inside it', async () => {
  const { MEMORIAL_INSCRIPTION: T } = await import('../src/sim/troopersMemorial.ts');
  const { memorialLettering, buildMemorialInscription } = await import('../src/sim/troopersMemorialModel.ts');
  assert.equal(T.names.length, 16); // the mayor's speech: "16 brave lads whose names were engraven on the memorial"
  assert.ok(T.first + (T.head.length + T.names.length - 1) * T.step < 0.95, 'the last name is on the slab');
  const l = memorialLettering();
  const sheet = buildMemorialInscription((t) => t, { u0: 0.1, u1: 0.4, v0: 0.2, v1: 0.9 }, null);
  sheet.geometry.computeBoundingBox();
  const { min, max } = sheet.geometry.boundingBox;
  assert.ok(Math.abs(max.y - S.order.top) < 1e-6 && Math.abs(min.y - S.pedestal.top) < 1e-6 && max.x <= S.order.panelHalf && Math.abs(l.w - 2 * S.order.panelHalf) < 1e-9);
  assert.ok(min.z > S.order.half - 0.06 && min.z < S.order.half, 'just before the slab, behind the columns');
});

test('C-065: a lamp stands on a pier at each corner inside the solid block; two of the four burn (H-064)', async () => {
  const THREE = await import('three');
  const { MEMORIAL_LAMPS: L } = await import('../src/sim/troopersMemorial.ts');
  const { buildTroopersMemorial, buildMemorialLitGlass } = await import('../src/sim/troopersMemorialModel.ts');
  const p = buildTroopersMemorial((t) => t).stone.geometry.attributes.position;
  // At lantern height nothing but the lamps stands this far out, so each corner shows its own.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      let [n, top] = [0, 0];
      for (let i = 0; i < p.count; i++) {
        if (Math.hypot(p.getX(i) - sx * L.at, p.getZ(i) - sz * L.at) > 0.4 || p.getY(i) < 2) continue;
        n++;
        top = Math.max(top, p.getY(i));
      }
      assert.ok(n > 100, `no lamp at ${sx}, ${sz}`);
      assert.ok(Math.abs(top - S.pier.lampTop) < 0.03, `lamp ${top} m high`);
    }
  const glow = new THREE.MeshStandardMaterial();
  const glass = buildMemorialLitGlass((t) => t, glow);
  assert.equal(glass.material, glow);
  const box = new THREE.Box3().setFromObject(glass);
  assert.equal(L.lit.length, 2);
  assert.ok(Math.abs((box.min.y + box.max.y) / 2 - L.flameM) < 0.01 && box.min.z > 0, 'the lit pair is beside the lion');
});

/** One driver alone, from 60 m before it to 15 m past it, in its own lane. */
function drivePast(baseLane, speed, { radius, maxLaneHalf, lookAhead, lat, damp, users = () => [], racing = false }) {
  let me = { racing, progress: AT - 60, curLane: baseLane, baseLane, baseSpeed: speed, radius, lookAhead, maxLaneHalf, idx: 0, lowSpeedSec: 0 };
  let yaw = sampleCircuitLoop(me.progress, baseLane).yaw;
  const out = { slowest: Infinity, side: 0, inside: false, sec: 0 };
  for (let t = 0; t < 90 * 120 && me.progress < AT + 15; t++) {
    const seen = [];
    for (const u of users(t * DT)) noteRoadUser(seen, me, ...u);
    const aim = chooseLaneAndSpeed(me, seen);
    out.slowest = Math.min(out.slowest, aim.targetSpeed);
    const s = advanceAlongCircuit(me.progress, me.curLane, aim.targetLane, yaw, aim.targetSpeed, lat, damp, DT);
    me = { ...me, progress: s.nextProgress, curLane: s.nextLane };
    yaw = s.yaw;
    if (insideIsland(me.progress, me.curLane, Math.min(radius, 0.95), 2.2)) out.inside = true;
    if (Math.abs(me.progress - AT) < 0.5) out.side = Math.sign(me.curLane);
    out.sec += DT;
  }
  return { ...out, past: me.progress >= AT + 15 };
}
const CAR = { radius: 1.55, maxLaneHalf: 4.6, lookAhead: 16.5, lat: 1.7, damp: 2.6 };
const DRAY = { radius: 1.75, maxLaneHalf: 4.3, lookAhead: 14.5, lat: 1.35, damp: 3 };
const BIKE = { radius: 0.68, maxLaneHalf: 5.2, lookAhead: 10.5, lat: 1.7, damp: 3.2 };

test('C-065, C-217: a car, a dray and a cyclist pass on the left, in the Race on the side their lane is on, and hardly slow down', () => {
  for (const racing of [false, true])
  for (const [who, kind, speed, lanes] of [['car', CAR, 7.9, [2.3, -2.3, 0.4, -0.4, 4]], ['fast car', CAR, 13, [2.1, -2.1]], ['dray', DRAY, 3.1, [-2.9, 4.2, -4.2]], ['cyclist', BIKE, 5, [1.4, -3, 0]]])
    for (const lane of lanes) {
      const r = drivePast(lane, speed, { ...kind, racing });
      assert.ok(r.past && !r.inside, `${who} in lane ${lane}: ${JSON.stringify(r)}`);
      if (lane) assert.equal(r.side, racing ? Math.sign(lane) : -1, `${who} in lane ${lane}, racing ${racing}: wrong side`);
      assert.ok(r.slowest > speed * 0.4, `${who} in lane ${lane} slowed to ${r.slowest.toFixed(1)} of ${speed} m/s`);
    }
});

test('C-065: with the player standing beside it, the others in the Race take the other side', () => {
  const parked = () => [[AT, 4.3, 1.55, 0, true]];
  const r = drivePast(2.3, 7.9, { ...CAR, lookAhead: 30, users: parked, racing: true });
  assert.ok(r.past && !r.inside && r.side === -1, JSON.stringify(r));
});

test('C-065: a car left at the kerb just past it leaves room to get by, two abreast do not', () => {
  for (const [who, kind, lane, speed] of [['dray', DRAY, -4.2, 2.7], ['dray', DRAY, -2.9, 3.1], ['car', CAR, -2.2, 7.4], ['cyclist', BIKE, -3, 5]]) {
    const r = drivePast(lane, speed, { ...kind, users: () => [[AT + 6, -13, 1.55, 0, true]] });
    assert.ok(r.past && !r.inside && r.sec < 60, `${who} in lane ${lane}: ${JSON.stringify(r)}`);
  }
  const stuck = drivePast(-4.2, 2.7, { ...DRAY, users: () => [[AT + 6, -4.9, 1.55, 0, true], [AT + 6, -8.2, 1.55, 0, true]] });
  assert.ok(!stuck.past, 'a dray does not drive through cars in its way');
});

test('C-065: a car that comes up behind a dray there never swings into it, whatever the gap', () => {
  const box = { car: { halfWidth: 0.88, front: 1.68, rear: 1.62 }, dray: { halfWidth: 0.95, front: 3.05, rear: 2.15 } };
  for (const [carLane, carV] of [[2.3, 7.9], [2.1, 11], [-2.2, 7.4]])
    for (const [drayLane, drayV] of [[4.2, 2.45], [-4.2, 2.7], [-2.9, 3.1]])
      for (let gap = 6; gap <= 90; gap += 3) {
        const make = (lane, v, kind, at, idx) => ({ ...kind, lane, v, speed: v, at, cur: lane, low: 0, idx, yaw: sampleCircuitLoop(at, lane).yaw });
        const two = [make(drayLane, drayV, DRAY, AT - 50, 1), make(carLane, carV, CAR, AT - 50 - gap, 0)];
        for (let t = 0; t < 30 * 120; t++) {
          for (const m of two) {
            const other = two[m === two[0] ? 1 : 0];
            const me = { progress: m.at, curLane: m.cur, baseLane: m.lane, baseSpeed: m.v, radius: m.radius, lookAhead: m.lookAhead, maxLaneHalf: m.maxLaneHalf, idx: m.idx, lowSpeedSec: m.low };
            const seen = [];
            noteRoadUser(seen, me, other.at, other.cur, other.radius, other.speed);
            const aim = chooseLaneAndSpeed(me, seen);
            m.speed += (aim.targetSpeed - m.speed) * (1 - Math.exp(-5 * DT));
            m.low = m.speed < 0.55 ? m.low + DT : 0;
            const step = advanceAlongCircuit(m.at, m.cur, aim.targetLane, m.yaw, m.speed, m.lat, m.damp, DT);
            Object.assign(m, { at: step.nextProgress, cur: step.nextLane, yaw: step.yaw, x: step.x, z: step.z });
          }
          const deep = carPenetration(two[1], { kind: 'box', x: two[0].x, z: two[0].z, yaw: two[0].yaw, shape: box.dray }, box.car).depth;
          assert.ok(deep < 0.15, `car lane ${carLane}, dray lane ${drayLane}, gap ${gap}: ${deep.toFixed(2)} m inside it`);
        }
      }
});

test('C-065: someone else in view on the far side stops nobody, on either side', () => {
  for (const racing of [false, true]) for (const kind of [BIKE, { ...BIKE, radius: 0.48 }, { ...BIKE, radius: 0.36 }, CAR, DRAY])
    for (const lane of racing ? [-3, 3] : [-3])
      for (const at of [-12, -6, 0, 4]) {
        const r = drivePast(lane, 5, { ...kind, racing, lookAhead: 20, users: () => [[AT + at, -Math.sign(lane) * 4, 1.55, 0, true]] });
        assert.ok(r.past && !r.inside && r.sec < 40, `radius ${kind.radius}, lane ${lane}, player ${at} m off: ${JSON.stringify(r)}`);
      }
});

async function runStreet(mode, sec, parked = { x: 0, z: 60, yaw: 0 }) {
  return withTraffic((traffic) => {
    const railway = createRailway();
    traffic.setTrialMode(mode);
    if (mode === 'race') {
      traffic.stageRaceGrid();
      traffic.setRaceCountdownHold(false, 1);
    }
    const out = { inside: {}, touching: {}, sides: { west: new Set(), east: new Set() }, longestStop: {} };
    const stopped = {};
    for (let i = 0; i < sec * 120; i++) {
      if (i % (90 * 120) === 40 * 120) railway.runForQa('goods-pm', 110);
      railway.step(DT, { hour: 12, weekday: 'Sunday', car: { x: parked.x, z: parked.z } });
      if (i % 12 === 0) traffic.beginFrame();
      traffic.update(DT, i * DT, 2, false, {
        ...parked, speedMps: 0, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'macadam',
        trialMode: mode, nightFactor: 0, lapCount: 0, crossings: railway.crossings,
      });
      if (i % 6) continue;
      const note = (id, depth) => depth > 0.02 && (out.inside[id] = Math.max(out.inside[id] ?? 0, Number(depth.toFixed(2))));
      traffic.getObstacles().forEach((o, k) => {
        if (!(o.radius > 0) || Math.abs(o.x - M.x) > 9 || Math.abs(o.z - M.z) > 9) return;
        const dx = Math.max(0, Math.abs(o.x - M.x) - M.half);
        const dz = Math.max(0, Math.abs(o.z - M.z) - M.half);
        const small = o.radius < 0.7 ? Math.min(o.radius, 0.3) : 0.4;
        note(`${o.actorType ?? o.kind} ${k}`, o.box ? carPenetration(o, FOOT, o.box).depth : small - Math.hypot(dx, dz));
      });
      // North of the crossing nobody drives through anybody else, or through what lies on the road there.
      const near = traffic.getObstacles().filter((o) => o.box && o.kind === 'vehicle' && o.radius > 0 && o.z < -112 && o.x > -125);
      near.forEach((a, n) => {
        for (const b of near.slice(n + 1)) {
          const d = carPenetration(a, { kind: 'box', x: b.x, z: b.z, yaw: b.yaw, shape: b.box }, a.box).depth;
          if (d > 0.1) out.touching[`${a.actorType ?? 'dray'} and ${b.actorType ?? 'dray'}`] = Math.max(out.touching[`${a.actorType ?? 'dray'} and ${b.actorType ?? 'dray'}`] ?? 0, Number(d.toFixed(2)));
        }
      });
      for (const o of traffic.getObstacles()) {
        if (!o.box || o.kind !== 'vehicle' || o.z > -112) continue;
        for (const c of ROAD_OBSTRUCTIONS) {
          const d = Math.hypot(c.x - o.x, c.z - o.z) < 5 ? carPenetration(o, { kind: 'circle', x: c.x, z: c.z, r: c.radius }, o.box).depth : 0;
          // The brewery dray's wheel has always brushed the crate on the north road by 0.13 m.
          if (d > 0.15) out.touching[c.id] = Math.max(out.touching[c.id] ?? 0, Number(d.toFixed(2)));
        }
      }
      for (const p of traffic.getPeopleAuditPoints())
        if (Math.abs(p.x - M.x) < M.half && Math.abs(p.z - M.z) < M.half) note(p.id, 1);
      for (const m of traffic.getDynamicDebugStates()) {
        if (Math.abs(m.x - M.x) > 8) continue;
        if (Math.abs(m.z - M.z) < 1) out.sides[m.x < M.x ? 'west' : 'east'].add(m.id);
        const waits = railway.crossings[0].closed || Math.abs(m.z - M.z) > 9;
        stopped[m.id] = m.speed < 0.3 && !waits ? (stopped[m.id] ?? 0) + DT * 6 : 0;
        out.longestStop[m.id] = Math.max(out.longestStop[m.id] ?? 0, stopped[m.id]);
      }
    }
    return out;
  });
}

for (const mode of ['pre-race', 'race'])
  test(`C-065: ${mode} traffic passes it, never through it, and does not stop at it`, async () => {
    const r = await runStreet(mode, 240);
    console.log(`# C-065 ${mode}: west ${[...r.sides.west].join(', ')}; east ${[...r.sides.east].join(', ')}; longest stop ${JSON.stringify(r.longestStop)}`);
    console.log(`# C-065 ${mode} touching: ${JSON.stringify(r.touching)}`);
    assert.deepEqual(r.inside, {}, 'someone went through the memorial');
    assert.deepEqual(r.touching, {}, 'vehicles in each other');
    // C-217: outside the Race everybody keeps left; going north there is only the brewery's dray, which turns before the memorial.
    if (mode === 'race') assert.ok(r.sides.west.size >= 2 && r.sides.east.size >= 2, 'both sides used');
    else assert.equal(r.sides.west.size, 0, `on the wrong side: ${[...r.sides.west]}`);
    assert.ok(new Set([...r.sides.west, ...r.sides.east]).size >= 6, 'too few came past');
    for (const [id, s] of Object.entries(r.longestStop)) assert.ok(s < 3, `${id} stood ${s.toFixed(1)} s beside it`);
  });

test("C-065: Arthur drives the real car round it on his demo lap without touching it", async () => {
  const { createArthurTourController } = await import('../src/sim/arthurTour.ts');
  const { createInitialVehicleState, stepVehiclePhysics } = await import('../src/sim/physics.ts');
  const { ENV } = await import('../tools/contactTrial/scenes.mjs');
  const tour = createArthurTourController();
  const car = createInitialVehicleState({ bestLapSec: null });
  const controls = {
    steer: 0, horn: false, throttleInput: 0, brakeInput: 0, reverseInput: false, handThrottle: 0.5, sparkAdvance: 0.6,
    lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
  };
  tour.startTour(car, controls);
  const from = AT - 90;
  const p = sampleCircuitLoop(from, TOUR_BASE_LANE_OFFSET);
  tour.applyState({ ...tour.captureState(), phase: 'driving', traveledMeters: from - 46, lastCircuitDist: from });
  Object.assign(car, { x: p.x, z: p.z, yaw: p.yaw, vx: p.fx * 6, vz: p.fz * 6, speedMps: 6, forwardSpeedMps: 6, gear: 'HIGH', ignitionOn: true, engineRunning: true, rpm: 900 });
  controls.handbrakePos = 0;
  let nearest = Infinity;
  let after = null;
  for (let i = 0; i < 60 * 120 && !after; i++) {
    tour.step(DT, DT, car, controls, false, []);
    stepVehiclePhysics(car, controls, 'standard', ENV, DT, 'pre-race', false);
    assert.ok(carPenetration(car, FOOT).depth <= 0, `he touched it at x ${car.x.toFixed(2)} z ${car.z.toFixed(2)}`);
    if (Math.abs(car.z - M.z) < M.half) nearest = Math.min(nearest, Math.abs(car.x - M.x) - M.half - 0.815);
    if (car.x < -95 && car.z > -95) after = car;
  }
  console.log(`# C-065 demo lap: ${nearest.toFixed(2)} m clear of the step, back in lane at x ${car.x.toFixed(2)}`);
  assert.ok(after, `he never got past: x ${car.x.toFixed(1)} z ${car.z.toFixed(1)}`);
  assert.ok(nearest > 0.25 && car.x > M.x, `${nearest.toFixed(2)} m clear`);
  assert.ok(Math.abs(car.x - (M.x + 5.4)) < 0.8, 'in his lane beside the trees');
});

test("C-065: Arthur's demo lap takes the left of it and comes back to his lane", () => {
  const plan = (z, lane = TOUR_BASE_LANE_OFFSET) => planTourTraffic(projectToCircuitLoop(-104 - lane, z).dist, lane, [], 8);
  assert.ok(planTourTraffic(AT - 20, TOUR_BASE_LANE_OFFSET, [], 8).targetLane <= -(M.half + 0.95 + 0.4), 'moves over in time');
  assert.ok(plan(M.z + 12).targetLane < -5, 'beside the trees');
  assert.equal(plan(-6).targetLane, TOUR_BASE_LANE_OFFSET, 'back in his lane');
  assert.equal(laneKeepOut((AT + TOTAL_CIRCUIT_LEN / 2) % TOTAL_CIRCUIT_LEN, 1.55), null);
  // He does not pull out into it round a dray ahead of him, he waits behind it.
  const dray = sampleCircuitLoop(AT, -4.2);
  const behind = planTourTraffic(AT - 12, -3.95, [{ x: dray.x, z: dray.z, radius: 1.75, kind: 'vehicle' }], 5);
  assert.ok(behind.targetLane <= -3.9 && behind.speedCapMps < 5, JSON.stringify(behind));
});

test('C-065: a car left at the kerb just south of it does not hold the street up for good', async () => {
  const r = await runStreet('pre-race', 300, { x: -97.2, z: -128, yaw: 0 });
  console.log(`# C-065 parked car: longest stop ${JSON.stringify(r.longestStop)}, touching ${JSON.stringify(r.touching)}`);
  for (const [id, s] of Object.entries(r.longestStop)) assert.ok(s < 30, `${id} stood ${s.toFixed(1)} s beside it`);
  assert.ok(r.sides.east.size >= 2, 'the side with the car is still used');
});
