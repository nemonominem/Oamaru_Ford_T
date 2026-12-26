// C-156: nothing that is put down to stand still may stand where a train runs (src/sim/railway.ts, terrain.ts).
// Found 24 Dec 2026: outside the Race the quay-north blockade's parked dray, its horse and three bystanders stood on
// the harbour line, and the shunter ran through them. Pure checks under Node.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const T = await import('../src/sim/terrain.ts');
const R = await import('../src/sim/railway.ts');
const H = await import('../src/sim/harbourRail.ts');
const { SHUNTER_BOXES, SHUNTER_REAR_REACH } = await import('../src/sim/railStock.ts');

const HALF = R.TRAIN_HALF_WIDTH;
/** Centreline points of every stretch a train runs on in this mode. */
function tracks(race) {
  const { sMin, sMax } = H.shunterRange(race);
  const from = sMin - SHUNTER_REAR_REACH;
  const to = sMax + SHUNTER_BOXES[0].front;
  const harbour = [];
  for (let s = from; s <= to; s += 0.25) harbour.push(H.harbourRailAt(s));
  return [...R.MAIN_LINE.points(0.25), ...R.HARBOUR_LINK.points(0.25), ...harbour];
}
const toRect = (p, c) => Math.hypot(Math.max(c.minX - p.x, 0, p.x - c.maxX), Math.max(c.minZ - p.z, 0, p.z - c.maxZ));
const toPoint = (pts, x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));

test('C-156: outside the Race no blockade dray, horse or bystander stands in the way of a train', () => {
  const pts = tracks(false);
  const drays = T.getActiveWorldColliders('pre-race').filter((c) => /parked dray$/.test(c.label ?? ''));
  assert.equal(drays.length, T.SIDE_STREET_BLOCKADES.filter((b) => b.hasCart).length, 'one parked dray for each blockade with a cart');
  for (const c of drays) {
    const gap = Math.min(...pts.map((p) => toRect(p, c))) - HALF;
    assert.ok(gap > 0.5, `${c.label}: ${gap.toFixed(2)} m from the side of a passing train`);
  }
  T.SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
    if (!blk.hasCart) return;
    const horse = T.blockadeOpenHorsePlace(blk, idx);
    const horseGap = toPoint(pts, horse.x, horse.z) - HALF - 0.95;
    assert.ok(horseGap > 0.3, `${blk.id}: the horse is ${horseGap.toFixed(2)} m from the side of a passing train`);
    const total = blk.spectatorCount + 3;
    const places = [];
    for (let s = 0; s < total; s++) {
      const closedX = -4.3 + (s / Math.max(1, total - 1)) * 8.6;
      const { localX, localZ } = T.blockadeOpenSpectatorPlace(blk, s, closedX);
      const w = T.blockadeLocalToWorld(blk, localX, localZ);
      const gap = toPoint(pts, w.x, w.z) - HALF - 0.42;
      assert.ok(gap > 0.3, `${blk.id}: bystander ${s} is ${gap.toFixed(2)} m from the side of a passing train`);
      for (const o of places) assert.ok(Math.hypot(o.x - w.x, o.z - w.z) > 0.6, `${blk.id}: bystander ${s} stands in another`);
      places.push(w);
      // Not in the parked dray or its horse either.
      const dray = drays.find((c) => c.label === `${blk.id} parked dray`);
      assert.ok(toRect(w, dray) > 0.45, `${blk.id}: bystander ${s} stands in the dray`);
      // 0.91 m: the man who stands at the horse's shoulder at every blockade.
      assert.ok(Math.hypot(horse.x - w.x, horse.z - w.z) > 0.85, `${blk.id}: bystander ${s} stands in the horse`);
    }
  });
});

test('C-156: only the bystanders who stood on the rails have moved; every other blockade is as it was', () => {
  T.SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
    const pose = T.blockadeOpenDrayPose(blk, idx);
    if (blk.id !== 'quay-north') assert.equal(Math.sign(pose.localX), idx % 2 === 0 ? -1 : 1, `${blk.id}: dray end`);
    const total = blk.spectatorCount + 3;
    for (let s = 0; s < total; s++) {
      const closedX = -4.3 + (s / Math.max(1, total - 1)) * 8.6;
      const { localX, localZ } = T.blockadeOpenSpectatorPlace(blk, s, closedX);
      const moved = Math.sign(localX) !== (closedX < 0 ? -1 : 1);
      if (moved) assert.ok(blk.id === 'quay-north' || blk.id === 'wharf-gate', `${blk.id}: bystander ${s} moved, and no railway is near`);
      assert.equal(localZ, s % 2 === 0 ? -0.4 : 0.85);
    }
  });
});

test('C-156: in a Race the built blockades are clear of the trains that still run', () => {
  const pts = tracks(true);
  for (const c of T.getActiveWorldColliders('race').filter((b) => b.isBlockade)) {
    const gap = Math.min(...pts.map((p) => toRect(p, c))) - HALF;
    assert.ok(gap > 0.5, `${c.label}: ${gap.toFixed(2)} m from the side of a passing train`);
  }
});

test('C-156: isNearAnyTrack knows all three lines and nothing else', () => {
  assert.ok(R.isNearAnyTrack(H.QUAY_TRACK_X, -14), 'the quay rails');
  assert.ok(R.isNearAnyTrack(130, H.WHARF_TRACK_Z + 1.5), 'the wharf rails');
  assert.ok(R.isNearAnyTrack(-104, R.MAIN_LINE_Z), 'the main line in Thames Street');
  assert.ok(R.isNearAnyTrack(H.QUAY_TRACK_X, -60), 'the link');
  assert.ok(!R.isNearAnyTrack(90.45, -13.7), 'the west side of the quay road');
  assert.ok(!R.isNearAnyTrack(24, 0), 'Harbour Street');
});

test('no street cat or goose prowls through a parked dray, its horse, a building or a thing in the road (Gilles, 24 Dec: "It also merged with the wheels")', async () => {
  const { CAT_SPOTS } = await import('../src/sim/streetCats.ts');
  const { GOOSE_SPOTS } = await import('../src/sim/streetGeese.ts');
  const round = ({ id, label, x, z, radius: r }) => ({ label: label ?? id, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  const solid = [...T.getActiveWorldColliders('pre-race'), ...T.STATIC_PROP_COLLIDERS.map(round), ...T.ROAD_OBSTRUCTIONS.map(round)];
  for (const c of [...CAT_SPOTS, ...GOOSE_SPOTS]) {
    assert.ok(c.x >= c.minX && c.x <= c.maxX && c.z >= c.minZ && c.z <= c.maxZ, `the animal at ${c.x}, ${c.z} starts outside its strip`);
    for (const o of solid) {
      const across = Math.min(c.maxX, o.maxX) - Math.max(c.minX, o.minX);
      const along = Math.min(c.maxZ, o.maxZ) - Math.max(c.minZ, o.minZ);
      assert.ok(across <= 0 || along <= 0, `the animal's strip at ${c.x}, ${c.z} runs ${across.toFixed(2)} x ${along.toFixed(2)} m into ${o.label}`);
    }
    T.SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
      if (!blk.hasCart) return;
      const h = T.blockadeOpenHorsePlace(blk, idx);
      const gap = Math.hypot(Math.max(c.minX - h.x, 0, h.x - c.maxX), Math.max(c.minZ - h.z, 0, h.z - c.maxZ));
      assert.ok(gap > 1, `the animal's strip at ${c.x}, ${c.z} comes within ${gap.toFixed(2)} m of the horse at ${blk.id}`);
    });
  }
});
