// Packs a built GLB (C-166): same model, about half the bytes. build.py runs it on every export; it is the last step of the build.
//
//   node tools/assets/pack.mjs public/models/<id>.glb …               packs in place, prints one JSON line for each file
//   node tools/assets/pack.mjs --manifest public/models/<id>.glb …    also writes the new size and hash to manifest.json (a file built
//                                                                     before this step existed)
//
// The geometry and the clips go through EXT_meshopt_compression, which the game's loader decodes (src/sim/assetModels.ts). After decoding,
// every number has the type it had before (32-bit floats, 16-bit triangle corners), so no code that reads a model knows about this step.
//
//   KEEP       how many bits of each number are kept, by what it is. A tenth of a millimetre on a 2 m figure.
//   order      vertices and triangles are put in the order that packs best. Which corners make a triangle does not change.
//   clips      not rounded: they are small, and a hand on a wheel is posed from them. The exporter writes place, turn and size of every bone into
//              every clip; what stays at its rest value in all clips of a file is left out (dropStill), because a bone rests there anyway.
//
// A packed file only goes through dropStill, and one that has been through it is left as it is, so the step can be repeated.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const EXT = 'EXT_meshopt_compression';
const FLOAT = 5126;
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Bits kept of each float (the sign and the size of the number come on top), and whether the numbers of a vector share one size. */
const KEEP = {
  POSITION: [16, 'SharedVector'],
  NORMAL: [10, 'SharedVector'],
  TEXCOORD: [14, 'Separate'],
  COLOR: [10, 'Separate'],
  WEIGHTS: [10, 'Separate'],
};

const pad = (n) => (4 - (n % 4)) % 4;

export function readGlb(bytes) {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonEnd = 20 + buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, jsonEnd).toString('utf8'));
  return { gltf, bin: buf.subarray(jsonEnd + 8, jsonEnd + 8 + buf.readUInt32LE(jsonEnd)) };
}

export function writeGlb(gltf, bin) {
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc(pad(json.length), 0x20)]);
  const body = Buffer.concat([bin, Buffer.alloc(pad(bin.length))]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + body.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(body.length, 0);
  mid.write('BIN\0', 4);
  return Buffer.concat([head, json, mid, body]);
}

/** Accessor `i` as tightly packed bytes. A sparse one (a shape key that moves some vertices) is written out: its zeros pack to nothing. */
function bytesOf(gltf, bin, i) {
  const a = gltf.accessors[i];
  const size = PARTS[a.type] * BYTES[a.componentType];
  const piece = (view, offset = 0, length) => {
    const v = gltf.bufferViews[view];
    if (v.byteStride && v.byteStride !== size) throw new Error(`accessor ${i} is not tightly packed`);
    const at = (v.byteOffset ?? 0) + offset;
    return new Uint8Array(bin.subarray(at, at + length));
  };
  const out = a.bufferView === undefined ? new Uint8Array(size * a.count) : piece(a.bufferView, a.byteOffset, size * a.count);
  if (a.sparse) {
    const { count, indices, values } = a.sparse;
    const width = BYTES[indices.componentType];
    const at = piece(indices.bufferView, indices.byteOffset, count * width);
    const where = width === 4 ? new Uint32Array(at.buffer) : width === 2 ? new Uint16Array(at.buffer) : at;
    const moved = piece(values.bufferView, values.byteOffset, count * size);
    where.forEach((v, k) => out.set(moved.subarray(k * size, (k + 1) * size), v * size));
  }
  return out;
}

const REST = { translation: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] };
const STILL = 1e-6;

/** Takes out of the clips what never leaves its rest value in any of them, with the numbers that only these used. `valuesOf(i)`: accessor i as floats. */
export function dropStill(gltf, valuesOf) {
  const clips = gltf.animations ?? [];
  const what = ({ target }) => `${target.node} ${target.path}`;
  const moved = new Set();
  for (const { channels, samplers } of clips) for (const c of channels) {
    const rest = gltf.nodes[c.target.node][c.target.path] ?? REST[c.target.path];
    if (moved.has(what(c))) continue;
    if (!rest || samplers[c.sampler].interpolation === 'CUBICSPLINE' || valuesOf(samplers[c.sampler].output).some((v, k) => Math.abs(v - rest[k % rest.length]) > STILL)) moved.add(what(c));
  }
  let dropped = 0;
  for (const clip of clips) {
    const kept = clip.channels.filter((c) => moved.has(what(c)));
    if (!kept.length) kept.push(clip.channels[0]); // a clip in which nothing moves still has its length
    dropped += clip.channels.length - kept.length;
    clip.samplers = kept.map((c) => clip.samplers[c.sampler]);
    clip.channels = kept.map((c, sampler) => ({ ...c, sampler }));
  }
  if (!dropped) return 0;
  const holders = [
    ...gltf.meshes.flatMap((m) => m.primitives.flatMap((p) => [[p, 'indices'], ...[p.attributes, ...(p.targets ?? [])].flatMap((set) => Object.keys(set).map((k) => [set, k]))])),
    ...(gltf.skins ?? []).map((skin) => [skin, 'inverseBindMatrices']),
    ...clips.flatMap(({ samplers }) => samplers.flatMap((one) => [[one, 'input'], [one, 'output']])),
  ].filter(([o, k]) => o[k] !== undefined);
  const used = [...new Set(holders.map(([o, k]) => o[k]))].sort((a, b) => a - b);
  const place = new Map(used.map((i, n) => [i, n]));
  for (const [o, k] of holders) o[k] = place.get(o[k]);
  gltf.accessors = used.map((i) => gltf.accessors[i]);
  return dropped;
}

/** The accessors of a packed file as floats, each piece decoded once. */
async function packedValues(gltf, bin) {
  const { MeshoptDecoder: D } = await import('meshoptimizer');
  await D.ready;
  const pieces = new Map();
  return (i) => {
    const a = gltf.accessors[i];
    if (!pieces.has(a.bufferView)) {
      const { byteOffset = 0, byteLength, count, byteStride, mode, filter } = gltf.bufferViews[a.bufferView].extensions[EXT];
      const out = new Uint8Array(count * byteStride);
      D.decodeGltfBuffer(out, count, byteStride, new Uint8Array(bin.subarray(byteOffset, byteOffset + byteLength)), mode, filter);
      pieces.set(a.bufferView, out);
    }
    return new Float32Array(pieces.get(a.bufferView).buffer, a.byteOffset ?? 0, a.count * PARTS[a.type]);
  };
}

const floats = (b) => new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);

export async function packGlb(bytes) {
  const { MeshoptEncoder: M } = await import('meshoptimizer');
  await M.ready;
  const { gltf, bin } = readGlb(bytes);
  if (gltf.extensionsRequired?.includes(EXT)) return dropStill(gltf, await packedValues(gltf, bin)) ? writeGlb(gltf, bin) : bytes;
  dropStill(gltf, (i) => floats(bytesOf(gltf, bin, i)));

  const views = [];
  const chunks = [];
  let length = 0;
  const put = (data, view) => {
    views.push({ buffer: 0, byteOffset: length, byteLength: data.length, ...view });
    const gap = pad(data.length);
    chunks.push(Buffer.from(data), Buffer.alloc(gap));
    length += data.length + gap;
    return views.length - 1;
  };
  let unpacked = 0;
  const putPacked = (data, count, size, mode, { filter = 'NONE', target } = {}) => {
    const packed = M.encodeGltfBuffer(data, count, size, mode, 0);
    const i = put(packed, {});
    const ext = { buffer: 0, byteOffset: views[i].byteOffset, byteLength: packed.length, byteStride: size, count, mode, ...(filter === 'NONE' ? {} : { filter }) };
    views[i] = { buffer: 1, byteOffset: unpacked, byteLength: count * size, ...(mode === 'ATTRIBUTES' && target ? { byteStride: size } : {}), ...(target ? { target } : {}), extensions: { [EXT]: ext } };
    unpacked += count * size + pad(count * size);
    return i;
  };

  const done = new Set();
  /** New place of each vertex, by the accessor of the corners: equal parts (wheels, rods) share their corners. */
  const orders = new Map();
  for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
    const count = gltf.accessors[p.attributes.POSITION].count;
    if (!orders.has(p.indices)) {
      const a = gltf.accessors[p.indices];
      const raw = bytesOf(gltf, bin, p.indices);
      const wide = Uint32Array.from(a.componentType === 5125 ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer));
      const [remap, unique] = M.reorderMesh(wide, true, true); // renumbers `wide` in place
      const corners = a.componentType === 5125 ? wide : Uint16Array.from(wide);
      a.bufferView = putPacked(new Uint8Array(corners.buffer), a.count, BYTES[a.componentType], 'TRIANGLES', { target: 34963 });
      delete a.byteOffset;
      orders.set(p.indices, { remap, unique });
      done.add(p.indices);
    }
    const { remap, unique } = orders.get(p.indices);
    if (unique !== count) throw new Error(`${mesh.name}: ${count - unique} vertices belong to no triangle`);
    // The numbers of each vertex, and how far each moves to another shape (the seated and the standing lower body).
    for (const [name, i] of [p.attributes, ...(p.targets ?? [])].flatMap((set) => Object.entries(set))) {
      if (done.has(i)) throw new Error(`${mesh.name}: ${name} is shared with another shape`);
      done.add(i);
      const a = gltf.accessors[i];
      const from = bytesOf(gltf, bin, i);
      const size = PARTS[a.type] * BYTES[a.componentType];
      const data = new Uint8Array(from.length);
      for (let v = 0; v < count; v++) data.set(from.subarray(v * size, (v + 1) * size), remap[v] * size);
      const keep = a.componentType === FLOAT && KEEP[name.split('_')[0]];
      a.bufferView = keep
        ? putPacked(M.encodeFilterExp(floats(data), count, size, ...keep), count, size, 'ATTRIBUTES', { filter: 'EXPONENTIAL', target: 34962 })
        : putPacked(data, count, size, 'ATTRIBUTES', { target: 34962 });
      delete a.byteOffset;
      delete a.sparse;
    }
  }

  // Clips and bind poses: all numbers of one width in one piece.
  const rest = gltf.accessors.map((a, i) => ({ a, i })).filter(({ i }) => !done.has(i));
  for (const size of new Set(rest.map(({ a }) => PARTS[a.type] * BYTES[a.componentType]))) {
    const group = rest.filter(({ a }) => PARTS[a.type] * BYTES[a.componentType] === size);
    const parts = group.map(({ i }) => bytesOf(gltf, bin, i));
    let at = 0;
    group.forEach(({ a }, k) => {
      a.byteOffset = at;
      at += parts[k].length;
    });
    const view = putPacked(new Uint8Array(Buffer.concat(parts)), at / size, size, 'ATTRIBUTES');
    group.forEach(({ a }) => (a.bufferView = view));
  }
  for (const image of gltf.images ?? []) {
    const v = gltf.bufferViews[image.bufferView];
    image.bufferView = put(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), {});
  }
  gltf.bufferViews = views;
  gltf.buffers = [{ byteLength: length }, { byteLength: unpacked, extensions: { [EXT]: { fallback: true } } }];
  gltf.extensionsUsed = [...(gltf.extensionsUsed ?? []), EXT];
  gltf.extensionsRequired = [...(gltf.extensionsRequired ?? []), EXT];
  return writeGlb(gltf, Buffer.concat(chunks));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const MANIFEST = new URL('./manifest.json', import.meta.url);
  const files = process.argv.slice(2).filter((a) => a !== '--manifest');
  let manifest = files.length < process.argv.length - 2 ? readFileSync(MANIFEST, 'utf8') : null;
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  for (const file of files) {
    const before = readFileSync(file);
    const after = await packGlb(before);
    if (after !== before) writeFileSync(file, after);
    // As text, because build.py writes this file and spells its numbers its own way.
    manifest = manifest?.replace(new RegExp(`"bytes": ${before.length},(\\s+)"sha256": "${sha(before)}"`), `"bytes": ${after.length},$1"sha256": "${sha(after)}"`) ?? null;
    console.log(JSON.stringify({ file, before: before.length, after: after.length }));
  }
  if (manifest) writeFileSync(MANIFEST, manifest);
}
