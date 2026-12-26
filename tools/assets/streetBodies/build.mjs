// Builds the generated street people (C-141, P-30): spec + source.glb -> makeBody.ts -> public/models/<id>.glb + manifest entry.
//
//   npx tsx tools/assets/streetBodies/build.mjs                       every spec with "builder": "street_body"
//   npx tsx tools/assets/streetBodies/build.mjs street-worker-1914    one of them
//
// No Blender: Node and the game's own code, so a figure is tied to the very bones it walks on. The file holds one skinned mesh on the 16
// bones of src/sim/people/builds.ts, no clips (motion.ts moves everybody) and no picture; the fourth number of a colour says what the
// corner belongs to (BODY_PARTS in src/sim/people/generatedBody.ts), so the game can dye each cloth.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BONE_COUNT, BONE_NAMES, BONE_PARENT } from '../../../src/sim/people/builds.ts';
import { PARTS_IN_ALPHA } from '../../../src/sim/people/generatedBody.ts';
import { packGlb, readGlb, writeGlb } from '../pack.mjs';
import { makeBody } from './makeBody.ts';

const ROOT = new URL('../../../', import.meta.url).pathname;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The one mesh of a source.glb as plain numbers. */
export function readSource(file) {
  const { gltf, bin } = readGlb(readFileSync(file));
  const [primitive] = gltf.meshes[0].primitives;
  const KIND = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
  const numbers = (i) => {
    const a = gltf.accessors[i];
    const at = (gltf.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
    const Kind = KIND[a.componentType];
    const length = a.count * { SCALAR: 1, VEC3: 3 }[a.type] * Kind.BYTES_PER_ELEMENT;
    return new Kind(new Uint8Array(bin.subarray(at, at + length)).buffer);
  };
  return { positions: numbers(primitive.attributes.POSITION), colors: numbers(primitive.attributes.COLOR_0), indices: Uint32Array.from(numbers(primitive.indices)) };
}

export const bodyOf = (spec) => makeBody(readSource(ROOT + spec.source.path), spec.streetBody);

/** Bodies as a plain, unpacked GLB: one skinned mesh for each [name, body], all on the bones of the first. */
export function toGlb(named, generator = 'tools/assets/streetBodies/build.mjs') {
  const { rest } = named[0][1];
  const chunks = [], bufferViews = [], accessors = [];
  let length = 0;
  const store = (data, componentType, type, more) => {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const gap = (4 - (bytes.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    accessors.push({ bufferView: accessors.length, componentType, type, count: data.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], ...more });
    chunks.push(bytes, Buffer.alloc(gap));
    length += bytes.length + gap;
    return accessors.length - 1;
  };
  const meshes = named.map(([name, body]) => {
    const n = body.parts.length;
    const colours = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) colours.set([...body.colors.subarray(i * 3, i * 3 + 3), body.parts[i] / PARTS_IN_ALPHA], i * 4);
    const [min, max] = [Math.min, Math.max].map((f) => [0, 1, 2].map((c) => body.positions.reduce((m, v, i) => (i % 3 === c ? f(m, v) : m), body.positions[c])));
    const indices = store(Uint16Array.from(body.indices), 5123, 'SCALAR');
    const attributes = {
      POSITION: store(body.positions, 5126, 'VEC3', { min, max }), NORMAL: store(body.normals, 5126, 'VEC3'), COLOR_0: store(colours, 5126, 'VEC4'),
      JOINTS_0: store(Uint8Array.from(body.skinIndices), 5121, 'VEC4'), WEIGHTS_0: store(body.skinWeights, 5126, 'VEC4'),
    };
    return { name, primitives: [{ material: 0, indices, attributes }] };
  });
  const unbind = new Float32Array(BONE_COUNT * 16);
  for (let b = 0; b < BONE_COUNT; b++) unbind.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -rest[b * 3], -rest[b * 3 + 1], -rest[b * 3 + 2], 1], b * 16);
  const inverseBindMatrices = store(unbind, 5126, 'MAT4');
  const FIRST_BONE = named.length;
  const nodes = named.map(([name], mesh) => ({ name, mesh, skin: 0 }));
  for (let b = 0; b < BONE_COUNT; b++) {
    const p = BONE_PARENT[b];
    const children = BONE_PARENT.flatMap((q, c) => (q === b ? [c + FIRST_BONE] : []));
    nodes.push({ name: BONE_NAMES[b], translation: [0, 1, 2].map((k) => rest[b * 3 + k] - (p < 0 ? 0 : rest[p * 3 + k])), ...(children.length ? { children } : {}) });
  }
  return writeGlb({
    asset: { version: '2.0', generator },
    scene: 0, scenes: [{ nodes: [...named.keys(), FIRST_BONE] }], nodes,
    skins: [{ joints: BONE_NAMES.map((_, b) => b + FIRST_BONE), skeleton: FIRST_BONE, inverseBindMatrices }],
    materials: [{ name: 'body', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.88 } }],
    meshes, accessors, bufferViews, buffers: [{ byteLength: length }],
  }, Buffer.concat(chunks));
}

/** Builds every spec of `builder` (or those asked for on the command line) and writes files and manifest. `make` gives [name, body] for each mesh. */
export async function buildAll(builder, builtWith, make) {
  const wanted = process.argv.slice(2);
  const file = `${ROOT}tools/assets/manifest.json`;
  let manifest = readFileSync(file, 'utf8');
  for (const name of readdirSync(`${ROOT}tools/assets/specs`).sort()) {
    const spec = JSON.parse(readFileSync(`${ROOT}tools/assets/specs/${name}`, 'utf8'));
    if (spec.builder !== builder || (wanted.length && !wanted.includes(spec.id))) continue;
    for (const { path, sha256: sum } of [spec.source].flat()) if (sha256(readFileSync(ROOT + path)) !== sum) throw new Error(`${spec.id}: ${path} is not the file the spec names`);
    const plain = toGlb(await make(spec), builtWith);
    const { gltf } = readGlb(plain);
    const packed = await packGlb(plain);
    const primitives = gltf.meshes.map((m) => m.primitives[0]);
    const nodes = Object.fromEntries(gltf.meshes.map((m, i) => [m.name, gltf.accessors[primitives[i].indices].count / 3]));
    const triangles = Object.values(nodes).reduce((a, b) => a + b, 0);
    if (triangles > spec.budget.maxTriangles || packed.length > spec.budget.maxBytes) throw new Error(`${spec.id}: ${triangles} triangles, ${packed.length} bytes, over its budget`);
    writeFileSync(ROOT + spec.output, packed);
    const round = (v) => Math.round(v * 1e4) / 1e4 + 0;
    const bound = (f, k) => [0, 1, 2].map((c) => round(f(...primitives.map((p) => gltf.accessors[p.attributes.POSITION][k][c]))));
    const entry = {
      id: spec.id, spec: `tools/assets/specs/${name}`, output: spec.output, triangles, bytes: packed.length, sha256: sha256(packed),
      boundsMin: bound(Math.min, 'min'), boundsMax: bound(Math.max, 'max'),
      materials: ['body'], nodes, builtWith, bones: BONE_COUNT, animations: [],
    };
    // As text: build.py writes this file too and spells its numbers its own way.
    const row = JSON.stringify(entry, null, 2).replace(/\n/g, '\n    ');
    const was = new RegExp(`(    "${spec.id}": )\\{[\\s\\S]*?\\n    \\}`);
    if (!was.test(manifest)) throw new Error(`${spec.id}: no entry in manifest.json; add "${spec.id}": {\\n    } under "assets"`);
    manifest = manifest.replace(was, (_, name) => name + row);
    console.log(`${spec.id}: ${triangles} triangles, ${packed.length} bytes`);
  }
  writeFileSync(file, manifest);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildAll('street_body', 'tools/assets/streetBodies/build.mjs', (spec) => [[spec.id, bodyOf(spec)]]);
}
