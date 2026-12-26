// Searle's bus (src/sim/vehicles/searleBus.ts) and the rig that shows it (vehicleRig.ts): the body is the size its row says,
// everybody aboard is inside it, and the Ford comes back as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import './setup-node.mjs';
import { stubDocument } from './stub-document.mjs';

stubDocument();

const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
const { createVehicleRig } = await import('../src/sim/vehicles/vehicleRig.ts');
const { BUS, buildSearleBusBody, roofEdgeAt } = await import('../src/sim/vehicles/searleBus.ts');
const { VEHICLE_SPECS, vehicleInPlay, validVehicle } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const { VEHICLE_SEATS, MODEL_T_SEATS } = await import('../src/sim/carSeats.ts');
const { assignSeats } = await import('../src/sim/seating.ts');
const { COMPANY, claims, whereabouts } = await import('../src/sim/roster.ts');

const ford = buildFordModelT(true);
const rig = createVehicleRig(ford, true);
const places = () => JSON.stringify({
  cab: ford.cab.position.toArray(),
  hubs: ford.wheelHubs.map((h) => [h.position.x, h.position.z]),
  axles: [ford.frontAxle.position.z, ford.rearAxle.position.z],
  lamps: ford.headBeams.map((b) => b.position.toArray()),
  crank: ford.handCrank.position.toArray(),
});
const before = places();
rig.show('searle-bus');
const { partBounds } = buildSearleBusBody((x) => x, true);

test('the footprint in the table is the body that is drawn', () => {
  ford.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig.body().group);
  for (const w of rig.body().wheels) box.union(new THREE.Box3().setFromObject(w));
  const { halfWidth, front, rear } = VEHICLE_SPECS['searle-bus'].footprint;
  for (const [what, says, is] of [['front', front, box.max.z], ['rear', rear, -box.min.z], ['half width', halfWidth, box.max.x]])
    assert.ok(says >= is - 0.001 && says - is < 0.05, `${what}: ${says} in the table, ${is.toFixed(3)} drawn`);
});

test('nothing of the Ford is left in sight, and the lights are the same two', () => {
  assert.equal(ford.bodyGroup.visible, false);
  assert.ok(ford.wheelDress.every((w) => !w.visible));
  const lights = [];
  ford.root.traverseVisible((o) => o.isSpotLight && lights.push(o));
  assert.equal(lights.length, 2);
  const [right] = ford.headlights;
  const at = right.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(at.x + BUS.headLamp.x) < 1e-6 && Math.abs(at.y - BUS.headLamp.y) < 1e-6, 'the light shines from the lamp');
});

test('every seat is inside the body, under the roof and clear of the next one', () => {
  const seats = VEHICLE_SEATS['searle-bus'];
  assert.equal(new Set(seats.map((s) => s.id)).size, seats.length);
  for (const s of seats) {
    assert.ok(Math.abs(s.at.x) < BUS.back.halfWidth - 0.2 && s.at.z < BUS.tub.front && s.at.z > BUS.back.rear + 0.2, s.id);
    if (s.accepts.includes('person')) assert.ok(s.at.y + 0.95 < roofEdgeAt(s.at.z), `${s.id}: head room`);
  }
  for (const a of seats) for (const b of seats)
    if (a.id < b.id && a.accepts.includes('person') && b.accepts.includes('person')) assert.ok(a.at.distanceTo(b.at) > 0.45, `${a.id} and ${b.id}`);
});

test('everybody of the roster and a fare fit in the bus together', () => {
  const driver = 'gilles';
  const everybody = claims({
    driver, lesson: false, dogInFront: false, fare: { id: 'lady', kind: 'person' },
    boarded: COMPANY.map((c) => c.id).filter((id) => id !== driver && whereabouts(id, driver, [], 'pre-race') === 'street'),
  });
  assert.equal(everybody.length, COMPANY.length, 'all but the driver, and the fare');
  assert.ok(assignSeats(VEHICLE_SEATS['searle-bus'], everybody));
  assert.equal(assignSeats(MODEL_T_SEATS, everybody), null, 'which the Ford cannot do');
});

const drawn = (o) => {
  const out = [];
  o.traverse((m) => m.isMesh && out.push(m));
  return out;
};
const triangles = (m) => (m.geometry.userData.seenIndices ?? m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;

test('the bus is one picture and one kind of material, within its triangles', () => {
  const body = drawn(rig.body().group);
  const wheel = drawn(rig.body().wheels[0]);
  const dressed = [...body, ...wheel].filter((m) => m.name !== 'bus-glass');
  assert.equal(new Set(dressed.map((m) => m.material.map)).size, 1, 'pictures');
  for (const m of dressed) {
    assert.ok(m.material.type === 'MeshStandardMaterial' && m.material.vertexColors && m.material.side === THREE.DoubleSide, `${m.name} would take a shader program of its own`);
    const { position, normal, uv } = m.geometry.attributes;
    for (const a of [position, normal, uv]) assert.ok(a.array.every(Number.isFinite), `${m.name}: a corner that is no number`);
    assert.ok(uv.array.every((x) => x >= 0 && x <= 1), `${m.name}: outside the picture`);
  }
  const all = body.reduce((n, m) => n + triangles(m), 0) + 4 * wheel.reduce((n, m) => n + triangles(m), 0);
  assert.ok(all < 13_000, `${all} triangles: more than the Ford costs in the Thames Street view, which has little room`);
});

test('the canvas closes the rear corner: it lies over the rail, inside the roof, from the open side to the door post', () => {
  const box = partBounds.drape;
  const { back, roof, rail, drape } = BUS;
  assert.ok(box.max.x > back.halfWidth + rail.radius - 0.004 && box.max.x < roof.halfWidth + 0.02, `reaches ${box.max.x.toFixed(3)} m out`);
  assert.ok(box.min.z < back.rear - rail.radius + 0.004 && box.min.z > roof.line.at(-1)[0] - 0.02, `reaches ${box.min.z.toFixed(3)} m back`);
  assert.ok(box.min.y < rail.y - rail.radius && Math.abs(box.min.y - drape.foot) < 0.01, 'its foot is below the rail');
  // Nothing dark shows through it: no part of the rail lies outside the canvas behind the open side.
  assert.ok(partBounds.rail.max.x < box.max.x && partBounds.rail.min.z > box.min.z);
});

test('where the shape hides the light it is darker: under the roof more than on it', () => {
  const canvas = drawn(rig.body().group).find((m) => m.name === 'bus-matte').geometry.attributes;
  const mean = (facing) => {
    let [sum, n] = [0, 0];
    for (let i = 0; i < canvas.position.count; i++)
      if (canvas.position.getY(i) > 1.99 && Math.abs(canvas.position.getX(i)) < 0.55 && canvas.position.getZ(i) < -0.6 && canvas.normal.getY(i) * facing > 0.9) {
        sum += canvas.color.getX(i);
        n++;
      }
    return sum / n;
  };
  assert.ok(mean(-1) < 0.85 * mean(1), `${mean(-1).toFixed(3)} under, ${mean(1).toFixed(3)} on top`);
});

test('back in the Ford everything stands where it stood', () => {
  rig.show('model-t');
  assert.equal(places(), before);
  assert.ok(ford.bodyGroup.visible && ford.wheelDress.every((w) => w.visible));
});

test('the lesson and the Race are in the Ford, and each vehicle has its picture', () => {
  assert.equal(vehicleInPlay('searle-bus', 'race', false), 'model-t');
  assert.equal(vehicleInPlay('searle-bus', 'pre-race', true), 'model-t');
  assert.equal(vehicleInPlay('searle-bus', 'pre-race', false), 'searle-bus');
  assert.equal(validVehicle('toString'), 'model-t');
  for (const id of Object.keys(VEHICLE_SPECS)) assert.ok(existsSync(new URL(`../public/vehicles/${id}.jpg`, import.meta.url)), id);
});

test('the bus stops at walls, posts, carts and cars like the Ford, in every crash the Ford is tried in', async () => {
  const { CASES, LIMITS, drive } = await import('../tools/contactTrial/scenes.mjs');
  const { loadRapier, createRapierWorld } = await import('../src/sim/contacts/rapierWorld.ts');
  await loadRapier();
  for (const { id, scene } of CASES) {
    const world = createRapierWorld();
    const seen = drive(world, { ...scene, at: { ...scene.at, vehicle: 'searle-bus' } });
    world.dispose();
    assert.ok(Math.max(seen.inside, seen.insideVehicle) <= LIMITS.maxInsideM, `${id}: ${seen.inside.toFixed(3)} m inside a wall, ${seen.insideVehicle.toFixed(3)} m inside a vehicle`);
  }
});
