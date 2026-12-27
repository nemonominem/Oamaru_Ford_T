// C-221: a stub of rope hung in the air on the steamer's deck, between two bitts and touching neither (Gilles, 27 Dec 2026).
// Every rope is held at both ends, has no gap, and goes through nothing, however the ship lies on the swell.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BITTS, BOLLARD, CHOCK, MOORING_LINES, ROPE, chockPlace, mooringPath } from '../src/sim/moorings.ts';
import { ropeSkin } from '../src/sim/render/ropeSkin.ts';
import { MOORED_STEAMER_SPEC, WHARF_DECK_SPEC, WHARF_MOORING_BOLLARDS } from '../src/sim/terrain.ts';

/** The ship at rest and at the ends of her rise, roll and pitch (oamaruWorld.ts, update()). */
const LIES = [[0, 0, 0], [0.09, 0.012, 0.008], [-0.05, -0.012, -0.008], [0.09, -0.012, 0.008], [-0.05, 0.012, -0.008]].map(([lift, roll, pitch]) => {
  const ship = new THREE.Object3D();
  ship.position.set(MOORED_STEAMER_SPEC.x, MOORED_STEAMER_SPEC.y + lift, MOORED_STEAMER_SPEC.z);
  ship.rotation.set(pitch, 0, roll);
  ship.updateMatrixWorld(true);
  return ship;
});
const pathOn = (ship, line) => mooringPath(line, (p) => ship.localToWorld(new THREE.Vector3(...p)).toArray());
/** Points every centimetre or so along a path, with the length run so far. */
function walk(path) {
  const out = [];
  let run = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [new THREE.Vector3(...path[i]), new THREE.Vector3(...path[i + 1])];
    const length = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(length / 0.015));
    for (let k = 0; k < n; k++) out.push({ p: a.clone().lerp(b, k / n), run: run + (length * k) / n });
    run += length;
  }
  return out;
}
/** Into the chock's own frame: x along the edge, y above the deck, z outboard. */
function inChock(ship, line) {
  const { at, yaw } = chockPlace(line);
  const chock = new THREE.Object3D();
  chock.position.set(...at);
  chock.rotation.y = yaw;
  chock.applyMatrix4(ship.matrixWorld);
  chock.updateMatrixWorld(true);
  return (p) => chock.worldToLocal(p.clone());
}
const boxGap = (p, [x, y, z], [w, h, d]) => Math.hypot(Math.max(0, Math.abs(p.x - x) - w / 2), Math.max(0, Math.abs(p.y - y) - h / 2), Math.max(0, Math.abs(p.z - z) - d / 2));
const TOUCH = ROPE.radius + 0.006;
const CLEAR = ROPE.radius - 0.012;

for (const line of MOORING_LINES) {
  test(`${line.name}: made fast on the bitts, through its chock, round its bollard`, () => {
    for (const ship of LIES) {
      const path = pathOn(ship, line);
      const local = inChock(ship, line);
      const steps = walk(path);
      const here = steps.map(({ p }) => local(p));

      const begin = here[0];
      const nearest = Math.min(...[-1, 1].map((s) => Math.hypot(begin.x - (s * BITTS.apart) / 2, begin.z + BITTS.inboard))) - BITTS.radius;
      assert.ok(nearest < TOUCH, `the rope begins ${nearest.toFixed(3)} m from the bitts`);
      for (const side of [-1, 1]) {
        const gaps = here.filter((p) => p.y < BITTS.height).map((p) => Math.hypot(p.x - (side * BITTS.apart) / 2, p.z + BITTS.inboard) - BITTS.radius);
        assert.ok(Math.min(...gaps) > CLEAR, `rope in a bitt: ${Math.min(...gaps)}`);
        assert.ok(gaps.filter((g) => g < TOUCH + 0.01).length > 40, 'turns lie on both bitts');
      }
      const onDeck = here.filter((p) => p.z < 0);
      assert.ok(Math.min(...onDeck.map((p) => p.y)) > ROPE.radius, 'rope in the deck');
      assert.ok(Math.max(...onDeck.map((p) => p.y)) + ROPE.radius < BITTS.height, 'turns slip off over the bitts');

      const through = here.find((p) => p.z >= 0);
      assert.ok(Math.abs(through.x) < CHOCK.hornAt - CHOCK.hornWidth / 2 - ROPE.radius, 'the rope runs between the horns');
      for (const side of [-1, 1]) {
        const gap = Math.min(...here.map((p) => boxGap(p, [side * CHOCK.hornAt, CHOCK.base + CHOCK.hornHeight / 2, 0], [CHOCK.hornWidth, CHOCK.hornHeight, CHOCK.hornDepth])));
        assert.ok(gap > CLEAR, `rope in a horn: ${gap}`);
      }
      const lying = Math.min(...here.map((p) => boxGap(p, [0, CHOCK.base / 2, 0], [CHOCK.length, CHOCK.base, CHOCK.depth])));
      assert.ok(lying > CLEAR && lying < TOUCH, `rope over the chock: ${lying}`);

      const [bx, bz] = WHARF_MOORING_BOLLARDS[line.bollard];
      const deck = WHARF_DECK_SPEC.topY;
      const round = new Set();
      for (const { p } of steps) {
        const up = p.y - deck;
        const flat = Math.hypot(p.x - bx, p.z - bz);
        if (up < BOLLARD.height) {
          const post = BOLLARD.footRadius + (BOLLARD.topRadius - BOLLARD.footRadius) * (up / BOLLARD.height);
          assert.ok(flat - post > CLEAR, `rope in the bollard: ${flat - post}`);
          if (flat - post < TOUCH + 0.012) round.add(Math.floor(((Math.atan2(p.z - bz, p.x - bx) + Math.PI) / (2 * Math.PI)) * 12) % 12);
        }
        if (Math.abs(up - BOLLARD.height - BOLLARD.capHeight / 2) < BOLLARD.capHeight / 2) assert.ok(flat > BOLLARD.capRadius + CLEAR, 'rope in the cap');
        if (p.z > WHARF_DECK_SPEC.zMin) assert.ok(up > ROPE.radius, 'rope in the wharf');
      }
      assert.ok(round.size >= 6, `the eye lies round ${round.size} twelfths of the bollard`);
    }
  });

  test(`${line.name}: does not run through itself`, () => {
    const steps = walk(pathOn(LIES[0], line));
    // The eye is spliced to its own rope: there it must meet.
    const splice = steps[steps.length - 1].p;
    for (let i = 0; i < steps.length; i++) {
      for (let j = i + 1; j < steps.length; j++) {
        if (steps[j].run - steps[i].run < 0.25 || steps[j].p.distanceTo(splice) < 0.35) continue;
        const d = steps[i].p.distanceTo(steps[j].p);
        assert.ok(d > ROPE.radius * 1.8, `${d.toFixed(3)} m between ${steps[i].run.toFixed(2)} and ${steps[j].run.toFixed(2)}`);
      }
    }
  });
}

test('the ropes keep clear of each other and of the hull', () => {
  for (const ship of LIES) {
    const all = MOORING_LINES.map((line) => walk(pathOn(ship, line)).map(({ p }) => p));
    for (let a = 0; a < all.length; a++) {
      for (let b = a + 1; b < all.length; b++) {
        let least = Infinity;
        for (const p of all[a]) for (const q of all[b]) least = Math.min(least, p.distanceToSquared(q));
        assert.ok(Math.sqrt(least) > ROPE.radius * 1.9, `${MOORING_LINES[a].name} and ${MOORING_LINES[b].name}: ${Math.sqrt(least)}`);
      }
    }
    // Amidships the side stands 0.12 m out from the deck's edge (bevel) below 3.22.
    for (const p of all.flat().map((q) => ship.worldToLocal(q.clone()))) {
      if (p.x > -8 && p.x < 7 && p.y < 3.22) assert.ok(p.z > 4.52 + CLEAR, `rope in the side at x ${p.x.toFixed(2)}: ${p.z}`);
    }
  }
});

test('the skin of the ropes is closed: no open end, no gap between two lengths, and it faces outwards', () => {
  const paths = MOORING_LINES.map((line) => pathOn(LIES[0], line));
  const { geometry, lay } = ropeSkin(paths, ROPE.radius, ROPE.sides);
  const index = geometry.index.array;
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[i + k], index[i + ((k + 1) % 3)]];
      assert.ok(!edges.has(`${a},${b}`), 'an edge used twice the same way');
      edges.set(`${a},${b}`, true);
    }
  }
  for (const e of edges.keys()) assert.ok(edges.has(e.split(',').reverse().join(',')), `open edge ${e}`);
  const volume = () => {
    const p = geometry.attributes.position;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const middle = new THREE.Vector3(MOORED_STEAMER_SPEC.x, 0, MOORED_STEAMER_SPEC.z);
    let v = 0;
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(p, index[i]).sub(middle); b.fromBufferAttribute(p, index[i + 1]).sub(middle); c.fromBufferAttribute(p, index[i + 2]).sub(middle);
      v += a.dot(b.cross(c)) / 6;
    }
    return v;
  };
  assert.ok(volume() > 0, 'inside out');
  for (const ship of LIES) {
    const moved = MOORING_LINES.map((line) => pathOn(ship, line));
    lay(moved);
    const p = geometry.attributes.position;
    let v = 0;
    for (const point of moved.flat()) {
      const at = new THREE.Vector3(...point);
      for (let s = 0; s < ROPE.sides; s++) {
        const d = at.distanceTo(new THREE.Vector3().fromBufferAttribute(p, v++));
        assert.ok(Math.abs(d - ROPE.radius) < 1e-4, `ring of ${d} m`);
      }
    }
  }
});
