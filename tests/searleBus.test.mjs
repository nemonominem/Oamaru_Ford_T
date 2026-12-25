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
const { BUS, roofEdgeAt } = await import('../src/sim/vehicles/searleBus.ts');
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
