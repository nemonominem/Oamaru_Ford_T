import { readFileSync } from 'node:fs';
const dir = process.argv[2];
const ids = process.argv.slice(3);
const out = {};
for (const id of ids) {
  const buf = readFileSync(`${dir}/${id}.glb`);
  const jsonLen = buf.readUInt32LE(12);
  const g = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const joints = (g.skins ?? []).map((s) => s.joints.map((j) => g.nodes[j].name));
  const prims = g.meshes.flatMap((m) => m.primitives);
  const anims = (g.animations ?? []).map((a) => {
    const times = a.samplers.map((s) => g.accessors[s.input]);
    return `${a.name}:${a.channels.length}ch,${Math.max(...times.map((t) => t.count))}keys,${Math.max(...times.map((t) => t.max?.[0] ?? 0)).toFixed(2)}s`;
  });
  out[id] = joints;
  console.log(id, '| verts', prims.map((p) => g.accessors[p.attributes.POSITION].count).join('+'), '| tris', prims.map((p) => g.accessors[p.indices].count / 3).join('+'),
    '| attrs', Object.keys(prims[0].attributes).join(','), '| mats', (g.materials ?? []).map((m) => m.name + (m.pbrMetallicRoughness?.baseColorTexture ? '(tex)' : '')).join(','),
    '| images', (g.images ?? []).length, '| joints', joints.map((j) => j.length).join('+'), '| anims', anims.join(' '), '| binBytes', g.buffers.map((b) => b.byteLength).join('+'));
}
for (let i = 0; i + 1 < ids.length; i += 2) {
  console.log(ids[i], 'vs', ids[i + 1], 'same joint names and order:', JSON.stringify(out[ids[i]]) === JSON.stringify(out[ids[i + 1]]));
}
