// The roster (U-075): who can be chosen, where everybody is, who sits where, what the passenger key does and what they say.
// And of the two figures with a picture (U-072): how they sit and what they cost to draw.
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import { ADDRESS } from '../src/sim/address.ts';
import {
  COMPANY,
  DEFAULT_DRIVER,
  DRIVERS,
  PAIRS,
  claims,
  companyRow,
  partyOf,
  rideAction,
  say,
  validDriver,
  sayableTo,
  whereabouts,
  whoSpeaks,
} from '../src/sim/roster.ts';
import { LESSON_SEAT, VEHICLE_SEATS, seatIn, seatPerson } from '../src/sim/carSeats.ts';
import { assignSeats } from '../src/sim/seating.ts';
import { spotIsFree } from '../src/sim/propColliders.ts';
import { SEAT_SWAP_SEC, partnerInSwap, playerOnFoot } from '../src/sim/seatSwap.ts';
import { VEHICLE_SPECS } from '../src/sim/vehicles/vehicleSpecs.ts';
import { walkAt } from '../src/sim/pairWalk.ts';
import { cloneFigure } from '../src/sim/figureClone.ts';
import { attachSkinnedFigure } from '../src/sim/skinnedFigure.ts';
import { createRiderTiers } from '../src/sim/render/riderTiers.ts';
import { steadyNearest } from '../src/sim/company.ts';
import { DRAW_RULES } from '../src/sim/render/drawBudget.ts';

const AMANDA = 'public/models/passenger-amanda-1914.glb';
const AMANDA_FIGURE = companyRow('amanda').figure;
const GILLES = 'public/models/driver-gilles-1914.glb';
const skins = (root) => {
  const out = [];
  root.traverse((o) => o.isSkinnedMesh && out.push(o));
  return out;
};

const CHECKED = JSON.parse(readFileSync('tools/assets/manifest.json', 'utf8')).assets;
const has = (file, clip) => readGlb(file).animations?.some((a) => a.name === clip);
const readGlb = (file) => {
  const bytes = readFileSync(file);
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
};

test('U-075 whoever can be chosen is finished: own closing hands, a seat, a standing figure, a portrait', () => {
  assert.ok(DRIVERS.length >= 1);
  assert.equal(validDriver('nobody'), DEFAULT_DRIVER);
  assert.equal(validDriver(null), DEFAULT_DRIVER);
  for (const row of DRIVERS) {
    const file = `public/models/${row.figure.model}.glb`;
    for (const clip of ['grip', 'idle', 'walk', 'sitLap']) assert.ok(has(file, clip), `${row.name}: no clip "${clip}"`);
    assert.ok(existsSync(`public/${row.drives.portrait}`), `${row.name}: no portrait`);
    assert.equal(row.drives.id, row.id);
    // The figure check (tools/assets, C-163) has looked at this very model at the wheel and found nothing torn or bent wrong.
    const poses = Object.entries(CHECKED[row.figure.model]?.figureCheck?.poses ?? {}).filter(([name]) => /wheel/.test(name));
    assert.ok(poses.length >= 3, `${row.name}: not checked at the wheel, straight and at both locks`);
    for (const [name, pose] of poses) assert.ok(pose.ok, `${row.name}: the figure check fails "${name}"`);
  }
  for (const row of COMPANY) {
    if (row.drives && !row.drives.playable) assert.notEqual(validDriver(row.id), row.id, `${row.name} is not finished`);
  }
});

const IDS = COMPANY.map((c) => c.id);
const DOGS = COMPANY.filter((c) => c.kind === 'dog').map((c) => c.id);
/** As many dogs as the Ford has room for behind the pair in front. */
const TWO = ['bibi', 'teddy'];
const LADY = { id: 'lady', kind: 'person' };
const EWE = { id: 'sheep', kind: 'sheep' };
/** 'mechanic' stands for any driver who is not one of a pair. */
const party = (more) => ({ driver: 'gilles', lesson: false, fare: null, boarded: [], dogInFront: false, ...more });
const seated = (vehicle, more) => assignSeats(VEHICLE_SEATS[vehicle], claims(party(more)));

test('U-079 everybody is in exactly one place, and the driver\'s partner is always aboard', () => {
  for (const mode of ['pre-race', 'race']) {
    for (const boarded of [[], ['bibi'], DOGS]) {
      for (const [driver, partner] of [['gilles', 'amanda'], ['amanda', 'gilles']]) {
        assert.equal(whereabouts(driver, driver, boarded, mode), 'wheel');
        assert.equal(whereabouts(partner, driver, boarded, mode), 'aboard');
        for (const id of DOGS) assert.equal(whereabouts(id, driver, boarded, mode), boarded.includes(id) && mode !== 'race' ? 'aboard' : 'street');
      }
    }
  }
  assert.deepEqual(['gilles', 'amanda'].map((id) => whereabouts(id, 'mechanic', [], 'pre-race')), ['street', 'street']);
  assert.deepEqual(partyOf('amanda').sort(), ['amanda', 'gilles'], 'picked up and set down together');
  assert.deepEqual(partyOf('teddy'), ['teddy']);
});

test('U-079 in every vehicle a pair shares a row and dogs ride behind, whoever drives and whoever else is in', () => {
  const PAIR = ['gilles', 'amanda'];
  for (const [vehicle, seats] of Object.entries(VEHICLE_SEATS)) {
    const rowOf = (id) => seats.find((s) => s.id === id)?.row;
    let tried = 0;
    for (const driver of [...PAIR, 'mechanic'])
      for (const lesson of driver === 'mechanic' ? [false] : [false, true])
        for (const fare of lesson ? [null] : [null, LADY, EWE])
          for (const dogs of lesson ? [[]] : [[], ['bibi'], ['teddy'], DOGS])
            for (const friends of driver === 'mechanic' ? [[], PAIR] : [[]])
              for (const dogInFront of [false, true]) {
                const got = seated(vehicle, { driver, lesson, fare, boarded: [...dogs, ...friends], dogInFront });
                if (!got) continue;
                tried += 1;
                const told = JSON.stringify({ vehicle, driver, lesson, fare, dogs, dogInFront, got });
                const teddyInFront = driver === 'amanda' && dogInFront && !lesson && dogs.includes('teddy');
                const rows = PAIR.map((id) => (id === driver && !lesson ? 'front' : rowOf(got[id])));
                if (teddyInFront) assert.deepEqual([rowOf(got.teddy), rowOf(got.gilles)], ['front', 'back'], told);
                else assert.equal(rows[0], rows[1], told);
                for (const dog of dogs) if (!(teddyInFront && dog === 'teddy')) assert.equal(rowOf(got[dog]), 'back', told);
                assert.equal(new Set(Object.values(got)).size, Object.keys(got).length, told);
              }
    assert.ok(tried > 40, `${vehicle}: ${tried} parties`);
  }
});

test('U-079 who gets which seat of the Ford', () => {
  const at = (more) => seated('model-t', more);
  assert.deepEqual(at({}), { amanda: 'front' });
  assert.deepEqual(at({ boarded: TWO }), { amanda: 'front', bibi: 'rear', teddy: 'rearRight' });
  assert.deepEqual(at({ fare: LADY, boarded: ['bibi'] }), { amanda: 'front', lady: 'rear', bibi: 'rearRight' });
  assert.deepEqual(at({ fare: EWE }), { amanda: 'front', sheep: 'rear' }, 'as in the Race');
  assert.equal(at({ fare: LADY, boarded: TWO }), null, 'full');
  assert.deepEqual(at({ driver: 'amanda', boarded: TWO, dogInFront: true }), { gilles: 'rear', teddy: 'front', bibi: 'rearRight' });
  assert.deepEqual(at({ driver: 'gilles', boarded: ['teddy'], dogInFront: true }), { amanda: 'front', teddy: 'rear' });
  assert.deepEqual(at({ driver: 'mechanic', fare: LADY, boarded: ['gilles', 'amanda'] }), { gilles: 'rear', amanda: 'rearRight', lady: 'front' });
  for (const driver of ['gilles', 'amanda']) assert.equal(at({ driver, lesson: true })[driver], LESSON_SEAT.id, 'where the lesson\'s camera and figure are');
  assert.equal(assignSeats([], claims(party({ fare: LADY }))), null);
});

test('U-079 on foot the two walk abreast with the dogs, turn at the ends and never jump', () => {
  for (const { ids, abreastM, walk } of PAIRS) {
    const at = (t) => ids.map((_, i) => walkAt(walk, t, i * abreastM));
    const DT = 1 / 60;
    let before = at(0);
    for (let t = DT; t < 90; t += DT) {
      const now = at(t);
      now.forEach((p, i) => {
        assert.ok(Math.hypot(p.x - before[i].x, p.z - before[i].z) < walk.speedMps * DT * 1.01, `jumps at ${t.toFixed(2)} s`);
        assert.ok(Math.abs(p.yaw - before[i].yaw) < 0.05 || Math.abs(Math.abs(p.yaw - before[i].yaw) - Math.PI) < 0.05, `spins at ${t.toFixed(2)} s`);
        if (p.walking) assert.ok(Math.sin(p.yaw) * (p.x - before[i].x) >= 0, `walks backwards at ${t.toFixed(2)} s`);
        assert.ok(spotIsFree(p.x, p.z, 0.3), `${ids[i]} walks into something at ${p.x.toFixed(1)}`);
      });
      assert.ok(Math.hypot(now[0].x - now[1].x, now[0].z - now[1].z) > 0.6);
      before = now;
    }
    for (const id of DOGS) {
      const dog = companyRow(id).street;
      assert.ok(dog.x > walk.fromX - 1 && dog.x < walk.toX + 1 && Math.abs(dog.z - walk.z) < 7, `${companyRow(id).name} is not on the walk`);
    }
  }
});

test('U-079 after the lesson both walk to their seats at a walking pace, clear of the car and of each other', () => {
  const { halfWidth, front } = VEHICLE_SPECS['model-t'].footprint;
  const seen = [];
  let before = null;
  for (let sec = 0; sec <= SEAT_SWAP_SEC; sec += 1 / 60) {
    const t = sec / SEAT_SWAP_SEC;
    const player = playerOnFoot(t);
    const partner = partnerInSwap(t);
    if (partner.at !== seen.at(-1)) seen.push(partner.at);
    for (const p of partner.at === 'foot' ? [player, partner.place] : [player])
      assert.ok(Math.abs(p.x) > halfWidth + 0.1 || p.z > front + 0.1, `in the car at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    if (partner.at === 'foot') assert.ok(Math.hypot(player.x - partner.place.x, player.z - partner.place.z) > 0.8);
    if (before) {
      const pace = Math.hypot(player.x - before.x, player.z - before.z) * 60;
      assert.ok(pace > 1.2 && pace < 1.6, `${pace.toFixed(2)} m/s`);
      const turn = player.yaw - before.yaw;
      assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.12, 'turns on the spot');
    }
    before = player;
  }
  assert.deepEqual(seen, ['back', 'foot', 'front']);
});

test('U-075 one key: an arrived fare out, then whoever waits in, then the fare out early, then the last friend out', () => {
  const now = { fare: null, fareArrived: false, waiting: null, aboard: [] };
  assert.equal(rideAction(now), null);
  assert.deepEqual(rideAction({ ...now, waiting: 'amanda' }), { kind: 'board', id: 'amanda' });
  assert.deepEqual(rideAction({ ...now, fare: 'lady', waiting: 'bibi' }), { kind: 'board', id: 'bibi' });
  assert.deepEqual(rideAction({ ...now, fare: 'lady', fareArrived: true, waiting: 'bibi' }), { kind: 'unload', id: 'lady' });
  assert.deepEqual(rideAction({ ...now, fare: 'lady', aboard: ['amanda'] }), { kind: 'unload', id: 'lady' });
  assert.deepEqual(rideAction({ ...now, aboard: ['amanda', 'bibi'] }), { kind: 'unload', id: 'bibi' });
});

test('U-075 lines: pools for everything they say, the driver called by name, dogs heard but not all the time', () => {
  for (const row of COMPANY) {
    for (const [event, pool] of Object.entries({ ...row.remarks, greeting: row.greeting, farewell: row.farewell, surfacing: row.surfacing })) {
      assert.ok(pool.length >= (event in row.remarks ? 4 : 3) && new Set(pool).size === pool.length, `${row.id} ${event}: ${pool.length} lines`);
      for (const line of pool) {
        assert.doesNotMatch(say(line, 'gilles'), /[{}]/);
        if (row.drives) assert.ok(!line.replace(new RegExp(`^${row.name}\\b`), '').match(/Gilles|Amanda/), `${row.id} names a driver: ${line}`);
      }
    }
  }
  const turns = Array.from({ length: 12 }, (_, n) => whoSpeaks(['amanda', 'bibi', 'teddy'], n).id);
  assert.equal(turns.filter((id) => id === 'amanda').length, 8);
  assert.ok(turns.includes('bibi') && turns.includes('teddy'));
  assert.equal(whoSpeaks(['teddy'], 0).id, 'teddy');
  assert.equal(whoSpeaks([], 0), null);
});

test('U-072 the pieces of one figure share one skeleton; two copies do not', async () => {
  const gltf = await loadGlb(GILLES);
  const [body] = skins(gltf.scene);
  const second = new THREE.SkinnedMesh(body.geometry, body.material);
  second.bind(body.skeleton, body.bindMatrix);
  body.parent.add(second);
  const a = skins(cloneFigure(gltf.scene));
  const b = skins(cloneFigure(gltf.scene));
  assert.ok(a.length >= 2);
  assert.equal(new Set(a.map((m) => m.skeleton)).size, 1);
  assert.notEqual(a[0].skeleton, b[0].skeleton);
});

test('U-072 sitting still for a minute she keeps her pose, and changing seats puts her on the other bench', async () => {
  const gltf = await loadGlb(AMANDA);
  const group = new THREE.Group();
  const headPivot = new THREE.Object3D();
  group.add(headPivot);
  const figure = attachSkinnedFigure({ group, headPivot }, gltf, 'sitLap', seatPerson(AMANDA_FIGURE, seatIn('model-t', 'front'), group.position));
  headPivot.rotation.y = 0.3;
  const bones = ['head', 'thigh_L', 'shin_L', 'foot_L'].map((n) => figure.root.getObjectByName(n));
  figure.update(1 / 60);
  const first = bones.map((b) => b.quaternion.clone());
  for (let i = 0; i < 3600; i++) figure.update(1 / 60);
  bones.forEach((b, i) => assert.ok(b.quaternion.angleTo(first[i]) < 0.02, `${b.name} drifted ${b.quaternion.angleTo(first[i]).toFixed(3)} rad`));
  for (const seat of ['rear', 'rearRight', 'front']) {
    figure.place(seatPerson(AMANDA_FIGURE, seatIn('model-t', seat), group.position));
    figure.update(0);
    group.updateMatrixWorld(true);
    const foot = figure.root.getObjectByName('foot_L').getWorldPosition(new THREE.Vector3());
    const floor = seatIn('model-t', seat).at.y + seatIn('model-t', seat).floorY;
    assert.ok(foot.y > floor && foot.y < floor + 0.16, `${seat}: ankle ${(foot.y - floor).toFixed(3)} m over the floor`);
  }
});

test('U-072 from the chase camera about 60% of the triangles; near and in photo mode the full figure', async () => {
  for (const file of [GILLES, AMANDA]) {
    const root = cloneFigure((await loadGlb(file)).scene);
    const meshes = skins(root);
    const seen = () => meshes.reduce((n, m) => n + (m.geometry.userData.seenIndices ?? m.geometry.index.count) / 3, 0);
    const shadow = () => meshes.reduce((n, m) => n + (m.geometry.index.count - m.geometry.userData.seenIndices) / 3, 0);
    const full = seen();
    const tiers = createRiderTiers();
    tiers.add(root);
    root.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    const look = (z, all = false) => {
      camera.position.set(0, 0, z);
      camera.updateMatrixWorld(true);
      tiers.follow(camera, 1, all);
      return seen();
    };
    assert.equal(look(1.5), full);
    const far = look(DRAW_RULES.riders.fromM + 2);
    assert.ok(far < 0.65 * full, `${file}: ${far} of ${full}`);
    assert.ok(shadow() < 0.12 * full, `${file}: shadow ${shadow()}`);
    assert.equal(look(DRAW_RULES.riders.fromM + 2, true), full);
    // On foot the legs are in sight: more of them stays, and it is still lighter than the full figure.
    const walker = cloneFigure((await loadGlb(file)).scene);
    const onFoot = createRiderTiers();
    onFoot.add(walker, true);
    onFoot.follow(camera, 1, false);
    const walking = skins(walker).reduce((n, m) => n + m.geometry.userData.seenIndices / 3, 0);
    assert.ok(walking > far && walking < 0.9 * full, `${file}: on foot ${walking} of ${full}, seated ${far}`);
    // The shadow pass drops the picture, or it needs a shader program of its own.
    const depth = { map: {} };
    meshes[0].onBeforeShadow(null, meshes[0], null, null, meshes[0].geometry, depth, null);
    assert.equal(depth.map, null);
  }
});

test('U-079 Baa-bara is seen over the sides and benches of every vehicle, and fits', async () => {
  const { scene, animations } = await loadGlb('public/models/passenger-sheep-1914.glb');
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(animations.find((a) => a.name === 'idle')).play();
  mixer.setTime(0);
  scene.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(scene, true);
  for (const [vehicle, seats] of Object.entries(VEHICLE_SEATS)) {
    const hers = seats.filter((s) => s.accepts.includes('sheep'));
    assert.ok(hers.length, vehicle);
    for (const seat of hers) {
      assert.ok(seat.sheep, `${vehicle} ${seat.id}: no place for her hooves`);
      const { scale } = seat.sheep;
      const top = seat.cushion.y + size.max.y * scale;
      assert.ok(top > 1.3, `${vehicle} ${seat.id}: the top of her head is only ${top.toFixed(2)} m up`);
      const long = (size.max.z - size.min.z) * scale;
      assert.ok(long < (seat.at.y === seat.cushion.y ? 1.25 : 0.9), `${vehicle} ${seat.id}: ${long.toFixed(2)} m long`);
    }
  }
});

test('U-084 the name plate stays with one dog, and goes while they are busy with the ball', () => {
  const at = (id, distM, busy = false) => ({ row: { id }, distM, busy });
  const pick = (list, before) => steadyNearest(list, before, 45)?.row.id ?? null;
  assert.equal(pick([at('teddy', 5), at('lili', 6)], null), 'teddy');
  assert.equal(pick([at('teddy', 5), at('lili', 4)], 'teddy'), 'teddy', 'a metre nearer does not take it');
  assert.equal(pick([at('teddy', 9), at('lili', 4)], 'teddy'), 'lili');
  assert.equal(pick([at('teddy', 5, true), at('lili', 6, true)], 'teddy'), null);
  assert.equal(pick([at('teddy', 46)], 'teddy'), null, 'too far, plate or not');
});

test('U-091 no line takes the player for a man: words of address are in braces and fit whoever drives', () => {
  const tables = ['streetVoices', 'passengers', 'harbourPlunge', 'arthurTour', 'roster', 'driverLines', 'dogCalls', 'errands', 'loadingHints', 'audio'];
  for (const table of tables.filter((name) => existsSync(`src/sim/${name}.ts`))) {
    const text = readFileSync(`src/sim/${table}.ts`, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    for (const [, word] of text.matchAll(/\{([a-z][a-z ]*)\}/g)) assert.ok(word === 'driver' || word in ADDRESS || !/ |sir|lad|mister/.test(word), `${table}: {${word}} is no row of ADDRESS`);
    const bare = text.match(/.*(?:, |thanks |Nay )(?:sir|mister|lad|man|young man|my good man|old chap|laddie|son)\b[ ,.!?—].*/);
    assert.equal(bare, null, `${table}: ${bare?.[0].trim()}`);
  }
  assert.equal(say('Easy, {sir}! Good heavens, {man}.', 'gilles'), 'Easy, sir! Good heavens, man.');
  assert.equal(say('Easy, {sir}! Good heavens, {man}.', 'amanda'), 'Easy, madam! Good heavens, madam.');
  assert.equal(say('Thank you, {driver}. Steady, {lad}.', 'upperlip'), 'Thank you, Miss Upperlip. Steady, lass.');
});

test('U-091 nobody aboard talks about the driver as if they were not there', () => {
  for (const { drives } of DRIVERS)
    for (const row of COMPANY)
      for (const pool of Object.values(row.remarks)) {
        const left = sayableTo(pool, drives.id);
        assert.ok(left.length >= 3, `${row.name} has too little left to say to ${drives.id}`);
      }
  const slow = COMPANY.find((c) => c.id === 'archie').remarks.slow_cruise;
  assert.ok(slow.some((l) => l.includes('Miss Upperlip')));
  assert.ok(!sayableTo(slow, 'upperlip').some((l) => l.includes('Upperlip')));
});

test('C-226 the driver sees the near shape of the wheel at any speed, however far the car went since the last picture', () => {
  const car = new THREE.Group();
  const seat = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.0143, 12, 48));
  car.add(seat);
  seat.add(rim);
  const tiers = createRiderTiers();
  tiers.addFitting(rim);
  const near = rim.geometry;
  car.updateMatrixWorld(true); // as the last picture left it
  const camera = new THREE.PerspectiveCamera();
  const follow = (gap) => {
    camera.position.set(0, 0, car.position.z + gap);
    camera.updateMatrixWorld(true);
    tiers.follow(camera, 1, false);
    return rim.geometry;
  };
  car.position.z = 12; // moved, and not drawn yet
  assert.equal(follow(0.6), near, 'cornered wheel before the driver');
  assert.notEqual(follow(7), near, 'the chase camera still gets the light one');
});
