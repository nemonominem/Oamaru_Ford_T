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

/** The body as a plain, unpacked GLB. */
export function toGlb(id, body) {
  const n = body.parts.length;
  const colours = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) colours.set([...body.colors.subarray(i * 3, i * 3 + 3), body.parts[i] / PARTS_IN_ALPHA], i * 4);
  const unbind = new Float32Array(BONE_COUNT * 16);
  for (let b = 0; b < BONE_COUNT; b++) unbind.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -body.rest[b * 3], -body.rest[b * 3 + 1], -body.rest[b * 3 + 2], 1], b * 16);
  const bounds = [Math.min, Math.max].map((f) => [0, 1, 2].map((c) => body.positions.reduce((m, v, i) => (i % 3 === c ? f(m, v) : m), body.positions[c])));
  const rows = [
    [Uint16Array.from(body.indices), 5123, 'SCALAR'], [body.positions, 5126, 'VEC3', { min: bounds[0], max: bounds[1] }], [body.normals, 5126, 'VEC3'],
    [colours, 5126, 'VEC4'], [Uint8Array.from(body.skinIndices), 5121, 'VEC4'], [body.skinWeights, 5126, 'VEC4'], [unbind, 5126, 'MAT4'],
  ];
  const chunks = [], bufferViews = [], accessors = [];
  let length = 0;
  for (const [data, componentType, type, more] of rows) {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const gap = (4 - (bytes.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    accessors.push({ bufferView: accessors.length, componentType, type, count: data.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], ...more });
    chunks.push(bytes, Buffer.alloc(gap));
    length += bytes.length + gap;
  }
  const FIRST_BONE = 1;
  const nodes = [{ name: id, mesh: 0, skin: 0 }];
  for (let b = 0; b < BONE_COUNT; b++) {
    const p = BONE_PARENT[b];
    const children = BONE_PARENT.flatMap((q, c) => (q === b ? [c + FIRST_BONE] : []));
    nodes.push({ name: BONE_NAMES[b], translation: [0, 1, 2].map((k) => body.rest[b * 3 + k] - (p < 0 ? 0 : body.rest[p * 3 + k])), ...(children.length ? { children } : {}) });
  }
  return writeGlb({
    asset: { version: '2.0', generator: 'tools/assets/streetBodies/build.mjs' },
    scene: 0, scenes: [{ nodes: [0, FIRST_BONE] }], nodes,
    skins: [{ joints: BONE_NAMES.map((_, b) => b + FIRST_BONE), skeleton: FIRST_BONE, inverseBindMatrices: 6 }],
    materials: [{ name: 'body', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.88 } }],
    meshes: [{ name: id, primitives: [{ material: 0, indices: 0, attributes: { POSITION: 1, NORMAL: 2, COLOR_0: 3, JOINTS_0: 4, WEIGHTS_0: 5 } }] }],
    accessors, bufferViews, buffers: [{ byteLength: length }],
  }, Buffer.concat(chunks));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wanted = process.argv.slice(2);
  const file = `${ROOT}tools/assets/manifest.json`;
  let manifest = readFileSync(file, 'utf8');
  for (const name of readdirSync(`${ROOT}tools/assets/specs`).sort()) {
    const spec = JSON.parse(readFileSync(`${ROOT}tools/assets/specs/${name}`, 'utf8'));
    if (spec.builder !== 'street_body' || (wanted.length && !wanted.includes(spec.id))) continue;
    if (sha256(readFileSync(ROOT + spec.source.path)) !== spec.source.sha256) throw new Error(`${spec.id}: source.glb is not the one the spec names`);
    const plain = toGlb(spec.id, bodyOf(spec));
    const { gltf } = readGlb(plain);
    const packed = await packGlb(plain);
    const triangles = gltf.accessors[0].count / 3;
    if (triangles > spec.budget.maxTriangles || packed.length > spec.budget.maxBytes) throw new Error(`${spec.id}: ${triangles} triangles, ${packed.length} bytes, over its budget`);
    writeFileSync(ROOT + spec.output, packed);
    const round = (v) => Math.round(v * 1e4) / 1e4 + 0;
    const entry = {
      id: spec.id, spec: `tools/assets/specs/${name}`, output: spec.output, triangles, bytes: packed.length, sha256: sha256(packed),
      boundsMin: gltf.accessors[1].min.map(round), boundsMax: gltf.accessors[1].max.map(round),
      materials: ['body'], nodes: { [spec.id]: triangles }, builtWith: 'tools/assets/streetBodies/build.mjs', bones: BONE_COUNT, animations: [],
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
