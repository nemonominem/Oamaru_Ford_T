// The harbour train (src/sim/railStock.ts): vehicle sizes match the Blender specs and the built models, the
// vehicles couple buffer to buffer, and the engine's motion stays joined (rods on the crank pins, crosshead on
// its slide bars) through a full turn of the wheels. HISTORY.md H-019, H-080..H-082; APPLICATIONS.md A-020.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const { SHUNTER_CONSIST, SHUNTER_OFFSETS, F_CLASS_MOTION, RAIL_FLANGE_DEPTH, fClassMotion } = await import(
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
  assert.equal(f.crossheadRestZ, F_CLASS_MOTION.crossheadRestZ);
  const axles = [0, 1, 2].map((i) => f.wheelbaseCentreZ + f.wheelbase / 2 - (i * f.wheelbase) / 2);
  axles.forEach((z, i) => assert.ok(Math.abs(z - F_CLASS_MOTION.axleZ[i]) < 1e-9));
  assert.ok(RAIL_FLANGE_DEPTH > 0 && RAIL_FLANGE_DEPTH < 0.04);
});

test('vehicles are coupled buffer to buffer, engine first', () => {
  assert.equal(SHUNTER_CONSIST[0].id, 'loco-nzr-f-1914');
  for (let i = 1; i < SHUNTER_CONSIST.length; i++) {
    const gap = SHUNTER_OFFSETS[i] - SHUNTER_OFFSETS[i - 1] - SHUNTER_CONSIST[i - 1].halfLength - SHUNTER_CONSIST[i].halfLength;
    assert.ok(Math.abs(gap) < 1e-9);
  }
});

test('engine motion: connecting rod keeps its length, crosshead stays between the slide bar ends', () => {
  const f = spec('loco-nzr-f-1914').dimensions;
  for (const phase of [F_CLASS_MOTION.phaseL, F_CLASS_MOTION.phaseR]) {
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const m = fClassMotion(a, phase);
      const restPinY = F_CLASS_MOTION.wheelRadius + F_CLASS_MOTION.crankRadius * Math.cos(phase);
      const restPinZ = F_CLASS_MOTION.axleZ[1] + F_CLASS_MOTION.crankRadius * Math.sin(phase);
      const pinY = restPinY + m.conDy;
      const pinZ = restPinZ + m.conDz;
      const headZ = f.crossheadRestZ + m.crossDz;
      const len = Math.hypot(headZ - pinZ, F_CLASS_MOTION.wheelRadius - pinY);
      assert.ok(Math.abs(len - m.conLength) < 1e-6, `rod length ${len} vs ${m.conLength}`);
      minZ = Math.min(minZ, headZ);
      maxZ = Math.max(maxZ, headZ);
    }
    // Stroke = two crank radii; the crosshead stays behind the cylinder's rear cover.
    assert.ok(Math.abs(maxZ - minZ - 2 * F_CLASS_MOTION.crankRadius) < 0.02, `stroke ${maxZ - minZ}`);
    assert.ok(maxZ < f.cylinder.z0, `crosshead at ${maxZ.toFixed(2)} reaches the cylinder (${f.cylinder.z0})`);
  }
});
