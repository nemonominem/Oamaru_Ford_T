// The harbour train (src/sim/railStock.ts): vehicle sizes match the Blender specs and the built models, the
// vehicles couple buffer to buffer, and the engine's motion stays joined (rods on the crank pins, crosshead on
// its slide bars) through a full turn of the wheels. HISTORY.md H-019, H-080..H-082; APPLICATIONS.md A-020.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const { SHUNTER_CONSIST, SHUNTER_OFFSETS, F_CLASS_MOTION, RAIL_FLANGE_DEPTH, F_CLASS_CHIMNEY, fClassMotion, motionAt } = await import(
  '../src/sim/railStock.ts'
);
const manifest = JSON.parse(readFileSync(join(ROOT, 'tools/assets/manifest.json'), 'utf8')).assets;
const spec = (id) => JSON.parse(readFileSync(join(ROOT, `tools/assets/specs/${id}.json`), 'utf8'));

test('each train vehicle matches its spec and its built model (length, width, wheels)', () => {
  for (const v of SHUNTER_CONSIST) {
    const d = spec(v.id).dimensions;
    assert.ok(Math.abs(d.lengthOverBuffers / 2 - v.halfLength) < 1e-6, `${v.id}: halfLength`);
    assert.ok(Math.abs(d.wheelRadius - v.wheelRadius) < 1e-6, `${v.id}: wheelRadius`);
    const m = manifest[v.id];
    assert.ok(m, `${v.id}: not built`);
    assert.ok(Math.abs(m.boundsMax[2] - v.halfLength) < 0.03 && Math.abs(-m.boundsMin[2] - v.halfLength) < 0.03,
      `${v.id}: model length ${m.boundsMin[2]}..${m.boundsMax[2]} vs halfLength ${v.halfLength}`);
    assert.ok(m.boundsMax[0] <= v.halfWidth + 0.01, `${v.id}: wider than its collision box`);
    for (const node of Object.keys(m.nodes)) assert.ok(/^(body|axle_\d|rod_[LR]|conrod_[LR]|crosshead_[LR])$/.test(node), node);
    assert.ok(Object.keys(m.nodes).filter((n) => n.startsWith('axle_')).length >= 2, `${v.id}: wheelsets`);
  }
  const f = spec('loco-nzr-f-1914').dimensions;
  assert.equal(f.crankRadius, F_CLASS_MOTION.crankRadius);
  assert.equal(f.wheelRadius, F_CLASS_MOTION.wheelRadius);
  assert.equal(f.pistonTilt, F_CLASS_MOTION.pistonTilt);
  assert.equal(f.conrodLength, F_CLASS_MOTION.conrodLength);
  assert.ok(Math.abs(f.chimney.topY + RAIL_FLANGE_DEPTH - F_CLASS_CHIMNEY.topY) < 1e-9 && f.chimney.z === F_CLASS_CHIMNEY.z, 'smoke beside the chimney');
  assert.deepEqual(f.axleZ, [...F_CLASS_MOTION.axleZ]);
  assert.ok(RAIL_FLANGE_DEPTH > 0 && RAIL_FLANGE_DEPTH < 0.04);
});

test('vehicles are coupled buffer to buffer, engine first', () => {
  assert.equal(SHUNTER_CONSIST[0].id, 'loco-nzr-f-1914');
  for (let i = 1; i < SHUNTER_CONSIST.length; i++) {
    const gap = SHUNTER_OFFSETS[i] - SHUNTER_OFFSETS[i - 1] - SHUNTER_CONSIST[i - 1].halfLength - SHUNTER_CONSIST[i].halfLength;
    assert.ok(Math.abs(gap) < 1e-9);
  }
});

test('engine motion: connecting rod keeps its length, crosshead stays on its bars and out of the cylinder', () => {
  const f = spec('loco-nzr-f-1914').dimensions;
  const rest = manifest['loco-nzr-f-1914'].nodes;
  assert.ok(rest, 'no nodes');
  let min = Infinity;
  let max = -Infinity;
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const m = motionAt(a);
    assert.ok(Math.abs(Math.hypot(m.headZ - m.pinZ, m.headY - m.pinY) - f.conrodLength) < 1e-9, 'rod length');
    assert.ok(Math.abs(m.headY - f.wheelRadius - f.pistonTilt * (m.headZ - f.axleZ[1])) < 1e-9, 'crosshead off its line');
    assert.ok(Math.abs(m.pinY - f.conrodLength * Math.sin(m.pitch) - m.headY) < 1e-9, 'pitch');
    min = Math.min(min, m.headZ);
    max = Math.max(max, m.headZ);
    for (const phase of [F_CLASS_MOTION.phaseL, F_CLASS_MOTION.phaseR]) {
      const from = motionAt(phase);
      const to = motionAt(a + phase);
      const moved = fClassMotion(a, phase);
      assert.ok(Math.abs(from.headZ + moved.crossDz - to.headZ) < 1e-9 && Math.abs(from.headY + moved.crossDy - to.headY) < 1e-9);
      assert.ok(Math.abs(from.pinZ + moved.rodDz - to.pinZ) < 1e-9 && Math.abs(from.pinY + moved.rodDy - to.pinY) < 1e-9);
    }
  }
  assert.ok(Math.abs(max - min - 2 * f.crankRadius) < 0.02, `stroke ${max - min}`);
  assert.ok(max + 0.1 < f.cylinder.z0, `crosshead at ${max.toFixed(2)} reaches the cylinder (${f.cylinder.z0})`);
});
