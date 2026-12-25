// The roster (U-075): who can be chosen, where everybody is, who sits where, what the passenger key does and what they say.
// And of the two figures with a picture (U-072): how they sit and what they cost to draw.
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadGlb } from './loadGlb.mjs';
import {
  COMPANY,
  DEFAULT_DRIVER,
  DRIVERS,
  companyRiders,
  companyRow,
  rideAction,
  say,
  validDriver,
  whereabouts,
  whoSpeaks,
} from '../src/sim/roster.ts';
import { MODEL_T_SEATS, seatIn, seatPerson } from '../src/sim/carSeats.ts';
import { assignSeats } from '../src/sim/seating.ts';
import { spotIsFree } from '../src/sim/propColliders.ts';
import { placeOnNearestFootpath } from '../src/sim/terrain.ts';
import { cloneFigure } from '../src/sim/figureClone.ts';
import { attachSkinnedFigure } from '../src/sim/skinnedFigure.ts';
import { createRiderTiers } from '../src/sim/render/riderTiers.ts';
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

test('U-075 everybody is in exactly one place, whoever drives and whoever is aboard', () => {
  const ids = COMPANY.map((c) => c.id);
  for (const driver of ids.filter((id) => companyRow(id).drives)) {
    for (const aboard of [[], ['bibi'], ids]) {
      for (const mode of ['pre-race', 'race']) {
        assert.equal(whereabouts(driver, driver, aboard, mode), 'wheel');
        for (const id of ids) {
          if (id === driver) continue;
          assert.equal(whereabouts(id, driver, aboard, mode), aboard.includes(id) && mode !== 'race' ? 'aboard' : 'street');
        }
      }
    }
  }
});

test('U-075 seats: a fare in front, a friend behind, dogs where there is room, and nobody left over in silence', () => {
  const at = (first, aboard) => assignSeats(MODEL_T_SEATS, [...first, ...companyRiders(aboard)]);
  const fare = { id: 'lady', kind: 'person' };
  assert.deepEqual(at([], ['amanda']), { amanda: 'front' });
  assert.deepEqual(at([], ['bibi']), { bibi: 'front' });
  assert.deepEqual(at([], ['bibi', 'teddy', 'amanda']), { amanda: 'front', bibi: 'rear', teddy: 'rearRight' });
  assert.deepEqual(at([fare], ['amanda', 'bibi']), { lady: 'front', amanda: 'rear', bibi: 'rearRight' });
  assert.deepEqual(at([{ id: 'sheep', kind: 'sheep' }], ['amanda']), { sheep: 'front', amanda: 'rear' });
  assert.equal(at([fare], ['amanda', 'bibi', 'teddy']), null);
  assert.equal(assignSeats([], [fare]), null);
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

test('U-075 the street places: apart from each other and from any post, on the kerb and not in the road', () => {
  const people = COMPANY.filter((c) => c.figure);
  for (const { name, street } of people) {
    assert.ok(spotIsFree(street.x, street.z, 0.34), `${name} stands in a post`);
    assert.equal(placeOnNearestFootpath(street.x, street.z, 0).z, street.z, `${name} is not on a footpath`);
    for (const other of people) if (other.name !== name) assert.ok(Math.hypot(street.x - other.street.x, street.z - other.street.z) > 1.2);
  }
});

test('U-072 the pieces of one figure share one skeleton; two copies do not', async () => {
  const gltf = await loadGlb('public/models/driver-mechanic-1914.glb'); // Arthur: body and arms are pieces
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
  for (const seat of ['rear', 'front']) {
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
    // The shadow pass drops the picture, or it needs a shader program of its own.
    const depth = { map: {} };
    meshes[0].onBeforeShadow(null, meshes[0], null, null, meshes[0].geometry, depth, null);
    assert.equal(depth.map, null);
  }
});
