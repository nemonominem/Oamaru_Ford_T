// Checks the generated models (tools/assets/) without Blender: every spec has a manifest entry, the committed
// GLB is the one the manifest describes (hash), it is within the spec's budgets, it is in game units with its
// origin on the ground, and the game's model table points at it. Rebuild with: python tools/assets/build.py
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const specDir = join(ROOT, 'tools/assets/specs');
const manifest = JSON.parse(readFileSync(join(ROOT, 'tools/assets/manifest.json'), 'utf8'));
const specs = readdirSync(specDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(specDir, f), 'utf8')));

function readGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'GLB magic');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
}

test('every asset spec has a built, current GLB within budget', () => {
  assert.ok(specs.length > 0);
  for (const spec of specs) {
    const entry = manifest.assets[spec.id];
    assert.ok(entry, `${spec.id}: no manifest entry (run tools/assets/build.py)`);
    const file = join(ROOT, spec.output);
    assert.ok(existsSync(file), `${spec.id}: ${spec.output} missing`);
    const buf = readFileSync(file);
    assert.equal(createHash('sha256').update(buf).digest('hex'), entry.sha256, `${spec.id}: GLB differs from manifest`);
    assert.ok(buf.length <= spec.budget.maxBytes, `${spec.id}: ${buf.length} bytes > ${spec.budget.maxBytes}`);

    const gltf = readGlb(buf);
    let tris = 0;
    let minY = Infinity;
    for (const mesh of gltf.meshes) {
      for (const prim of mesh.primitives) {
        assert.ok(prim.indices !== undefined, `${spec.id}: unindexed primitive`);
        tris += gltf.accessors[prim.indices].count / 3;
        minY = Math.min(minY, gltf.accessors[prim.attributes.POSITION].min[1]);
      }
    }
    assert.equal(tris, entry.triangles, `${spec.id}: triangle count differs from manifest`);
    assert.ok(tris <= spec.budget.maxTriangles, `${spec.id}: ${tris} triangles > ${spec.budget.maxTriangles}`);
    assert.ok(Math.abs(minY) < 0.005, `${spec.id}: lowest point y = ${minY}, origin should be on the ground`);
    assert.ok(!gltf.extensionsUsed?.includes('KHR_draco_mesh_compression'), `${spec.id}: Draco needs a decoder`);
  }
});

test('the game model table lists each built asset at its served path', () => {
  const src = readFileSync(join(ROOT, 'src/sim/assetModels.ts'), 'utf8');
  for (const spec of specs) {
    assert.ok(spec.output.startsWith('public/'), `${spec.id}: output must be under public/`);
    const served = spec.output.slice('public/'.length);
    assert.ok(src.includes(`'${spec.id}': '${served}'`), `${spec.id}: not in MODEL_FILES as '${served}'`);
  }
});

test('organic sources: committed input matches its hash, and its credit is shown in the game', () => {
  const credits = readFileSync(join(ROOT, 'src/sim/assetCredits.ts'), 'utf8');
  for (const spec of specs) {
    if (!spec.source) continue;
    const file = join(ROOT, spec.source.path);
    assert.ok(existsSync(file), `${spec.id}: source ${spec.source.path} missing`);
    const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
    assert.equal(sha, spec.source.sha256, `${spec.id}: source.glb differs from spec source.sha256`);
    if (spec.source.credit) {
      assert.ok(credits.includes(`'${spec.source.credit}'`), `${spec.id}: credit not in src/sim/assetCredits.ts`);
    }
  }
});

test('all generated models together stay within the 8 MB total (tools/assets/PLAN.md section 5)', () => {
  const TOTAL_MAX_BYTES = 8_000_000;
  const total = specs.reduce((sum, spec) => sum + readFileSync(join(ROOT, spec.output)).length, 0);
  assert.ok(total <= TOTAL_MAX_BYTES, `public/models total ${total} bytes > ${TOTAL_MAX_BYTES}`);
});
