import fs from 'node:fs';
const buf = fs.readFileSync(process.argv[2]);
const jsonLen = buf.readUInt32LE(12); const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString());
const bin = buf.slice(20 + jsonLen + 8);
const acc = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView]; const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  const off = (v.byteOffset || 0) + (a.byteOffset || 0); const stride = v.byteStride || 0; const out = [];
  const rd = { 5126: (o) => bin.readFloatLE(o), 5121: (o) => bin.readUInt8(o), 5123: (o) => bin.readUInt16LE(o), 5125: (o) => bin.readUInt32LE(o) }[a.componentType];
  const sz = { 5126: 4, 5121: 1, 5123: 2, 5125: 4 }[a.componentType];
  for (let k = 0; k < a.count; k++) { const row = []; for (let c = 0; c < n; c++) row.push(rd(off + k * (stride || n * sz) + c * sz)); out.push(row); } return out; };
const skin = json.skins[0]; const names = skin.joints.map((j) => json.nodes[j].name);
const want = process.argv.slice(3);
const box = {}; let all = { min: [9, 9, 9], max: [-9, -9, -9] };
for (const mesh of json.meshes) for (const p of mesh.primitives) {
  const P = acc(p.attributes.POSITION), J = acc(p.attributes.JOINTS_0), W = acc(p.attributes.WEIGHTS_0);
  P.forEach((pt, i) => { for (let c = 0; c < 3; c++) { all.min[c] = Math.min(all.min[c], pt[c]); all.max[c] = Math.max(all.max[c], pt[c]); }
    let best = 0; for (let k = 1; k < 4; k++) if (W[i][k] > W[i][best]) best = k; const nm = names[J[i][best]];
    const b = (box[nm] ??= { min: [9, 9, 9], max: [-9, -9, -9], n: 0 }); b.n++;
    for (let c = 0; c < 3; c++) { b.min[c] = Math.min(b.min[c], pt[c]); b.max[c] = Math.max(b.max[c], pt[c]); } });
}
const f = (b) => b.min.map((m, c) => (b.max[c] - m).toFixed(3)).join(' x ') + '  y ' + b.min[1].toFixed(3) + '..' + b.max[1].toFixed(3);
console.log('meshes', json.meshes.map((m) => m.name).join(','), '| joints', names.join(','));
console.log('whole figure size (x y z):', f(all));
for (const nm of want.length ? want : Object.keys(box)) if (box[nm]) console.log(nm.padEnd(14), 'verts', String(box[nm].n).padStart(5), 'size', f(box[nm]));
