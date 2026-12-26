// C-166: the models are packed (tools/assets/pack.mjs), and packing changes no number by more than nobody can see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { loadGlb, parseGlb } from './loadGlb.mjs';
import { dropStill, packGlb, readGlb, writeGlb } from '../tools/assets/pack.mjs';

const DIR = new URL('../public/models/', import.meta.url);

/** A bent sheet of n x n vertices as Blender would export it: floats, with a second shape that moves a few vertices (stored sparse). */
function sheet(n) {
  const at = [], normal = [], weight = [], joint = [], corners = [];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / (n - 1), z / (n - 1)];
    at.push(u * 1.7 - 0.85, 0.3 * Math.sin(5 * u + v), v * 2.3);
    const l = Math.hypot(1.2 * Math.cos(5 * u + v), 1);
    normal.push((-1.2 * Math.cos(5 * u + v)) / l, 1 / l, 0);
    weight.push(1 - u * 0.37, u * 0.37, 0, 0);
    joint.push(0, 1, 0, 0);
    if (x && z) corners.push((z - 1) * n + x - 1, z * n + x - 1, z * n + x, (z - 1) * n + x - 1, z * n + x, (z - 1) * n + x);
  }
  const moved = [3, 17, 40, 41];
  const pieces = [Uint16Array.from(corners), Float32Array.from(at), Float32Array.from(normal), Uint8Array.from(joint), Float32Array.from(weight),
    Uint16Array.from(moved), Float32Array.from(moved.flatMap((i) => [i / 100, -0.02, 0.123456])), Float32Array.from([0, 0.4, 1.1]), Float32Array.from([0, 0, 0, 0.1, 0.2, 0.3, 0, 1, 0])];
  const chunks = [];
  let length = 0;
  const bufferViews = pieces.map((p) => {
    const b = Buffer.from(p.buffer);
    const gap = (4 - (b.length % 4)) % 4;
    chunks.push(b, Buffer.alloc(gap));
    length += b.length + gap;
    return { buffer: 0, byteOffset: length - b.length - gap, byteLength: b.length };
  });
  const count = n * n;
  const acc = (bufferView, componentType, type, c = count) => ({ bufferView, componentType, type, count: c });
  const gltf = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'sheet' }],
    meshes: [{ name: 'sheet', primitives: [{ indices: 0, attributes: { POSITION: 1, NORMAL: 2, JOINTS_0: 3, WEIGHTS_0: 4 }, targets: [{ POSITION: 5 }] }] }],
    animations: [{ name: 'nod', samplers: [{ input: 6, output: 7 }], channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }] }],
    accessors: [
      acc(0, 5123, 'SCALAR', corners.length), { ...acc(1, 5126, 'VEC3'), min: [-0.85, -0.3, 0], max: [0.85, 0.3, 2.3] }, acc(2, 5126, 'VEC3'), acc(3, 5121, 'VEC4'), acc(4, 5126, 'VEC4'),
      { componentType: 5126, type: 'VEC3', count, min: [0, -0.02, 0], max: [0.41, 0, 0.13], sparse: { count: 4, indices: { bufferView: 5, componentType: 5123 }, values: { bufferView: 6 } } },
      { ...acc(7, 5126, 'SCALAR', 3), min: [0], max: [1.1] }, acc(8, 5126, 'VEC3', 3),
    ],
    bufferViews, buffers: [{ byteLength: length }],
  };
  return writeGlb(gltf, Buffer.concat(chunks));
}

/** Every triangle as the numbers at its three corners, in a fixed order whatever the file's order of vertices and triangles. */
function triangles(mesh) {
  const g = mesh.geometry;
  const sets = [['position', 3], ['normal', 3], ['skinWeight', 4], ['skinIndex', 4]].map(([n, k]) => [g.getAttribute(n), k]);
  sets.push([g.morphAttributes.position[0], 3]);
  const corner = (i) => sets.flatMap(([a, k]) => Array.from({ length: k }, (_, c) => a.getComponent(i, c)));
  const out = [];
  for (let t = 0; t < g.index.count; t += 3) {
    const c = [0, 1, 2].map((k) => corner(g.index.getX(t + k)));
    const key = (v) => Math.round(v[0] * 500) * 1e5 + Math.round(v[2] * 500); // the sheet's own grid
    const first = [0, 1, 2].reduce((a, b) => (key(c[b]) < key(c[a]) ? b : a), 0);
    out.push({ key: `${key(c[first])} ${key(c[(first + 1) % 3])}`, numbers: [c[first], c[(first + 1) % 3], c[(first + 2) % 3]].flat() });
  }
  return out.sort((a, b) => (a.key < b.key ? -1 : 1));
}

test('packing keeps every triangle, its facing and every number at its corners', async () => {
  const plain = sheet(24);
  const packed = await packGlb(plain);
  assert.ok(packed.length < plain.length * 0.6, `${packed.length} of ${plain.length} bytes`);
  assert.equal(await packGlb(packed), packed, 'packing again changes nothing');
  const meshOf = async (bytes) => {
    const { scene, animations } = await parseGlb(bytes);
    let mesh;
    scene.traverse((o) => o.isMesh && (mesh = o));
    return { mesh, clip: animations[0] };
  };
  const [a, b] = [await meshOf(plain), await meshOf(packed)];
  for (const n of ['position', 'normal', 'skinWeight']) assert.equal(b.mesh.geometry.getAttribute(n).array.constructor, Float32Array, `${n} comes back as floats`);
  const [was, is] = [triangles(a.mesh), triangles(b.mesh)];
  assert.equal(is.length, was.length);
  const limit = [...Array(3).fill(1e-4), ...Array(3).fill(1.5e-3), ...Array(4).fill(1e-3), ...Array(4).fill(0), ...Array(3).fill(1e-4)];
  is.forEach((t, i) => t.numbers.forEach((x, k) => {
    const off = Math.abs(x - was[i].numbers[k]);
    assert.ok(off <= limit[k % limit.length], `triangle ${i}, number ${k % limit.length}: off by ${off}`);
  }));
  assert.deepEqual([...b.clip.tracks[0].times, ...b.clip.tracks[0].values], [...a.clip.tracks[0].times, ...a.clip.tracks[0].values], 'clips are not rounded');
});

test('every model in public/models is packed and comes back whole', async () => {
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.glb'))) {
    const { gltf } = readGlb(readFileSync(new URL(file, DIR)));
    assert.ok(gltf.extensionsRequired?.includes('EXT_meshopt_compression'), `${file} is not packed: node tools/assets/pack.mjs --manifest public/models/${file}`);
    const { scene } = await loadGlb(`public/models/${file}`);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      const n = g.getAttribute('normal');
      for (let i = 0; i < n.count; i += 7) {
        const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
        assert.ok(Math.abs(l - 1) < 0.01, `${file} ${o.name}: normal ${i} is ${l} long`);
      }
      assert.ok(Array.from(g.index.array).every((i) => i < n.count), `${file} ${o.name}: a corner without a vertex`);
    });
  }
});

test('what never leaves its rest value in any clip is left out of all of them, and nothing else', () => {
  const still = [1, 1, 1, 1, 1, 1], moves = [0, 0, 0, 0, 0.5, 0], turned = [0, 0.6, 0, 0.8, 0, 0.6, 0, 0.8];
  const numbers = [[0, 1], still, moves, [0, 0, 0, 0, 0, 0], turned, [0, 1]];
  const clip = (name, outputs) => ({
    name,
    samplers: outputs.map(([, , output]) => ({ input: 0, output })),
    channels: outputs.map(([node, path], sampler) => ({ sampler, target: { node, path } })),
  });
  const gltf = {
    nodes: [{ name: 'a' }, { name: 'b', rotation: [0, 0, 0, 1] }], meshes: [], accessors: numbers.map((_, i) => ({ id: i })),
    animations: [
      clip('goes', [[0, 'scale', 1], [0, 'translation', 2], [1, 'rotation', 4]]),
      clip('stands', [[0, 'scale', 1], [0, 'translation', 3]]),
      clip('waits', [[1, 'scale', 1]]),
    ],
  };
  assert.equal(dropStill(gltf, (i) => numbers[i]), 2);
  const paths = gltf.animations.map((c) => c.channels.map(({ target, sampler }) => `${gltf.nodes[target.node].name}.${target.path} ${gltf.accessors[c.samplers[sampler].output].id}`));
  assert.deepEqual(paths, [['a.translation 2', 'b.rotation 4'], ['a.translation 3'], ['b.scale 1']], 'a clip that holds a moving bone still keeps saying so; an empty clip keeps one track for its length');
  assert.deepEqual(gltf.accessors.map((a) => a.id), [0, 1, 2, 3, 4], 'the numbers nobody uses are gone');
});
