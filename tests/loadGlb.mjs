// Loads a committed GLB in Node as the game's loader would, without its pictures: Node cannot decode images, and the
// tests measure shapes and bones.
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;

export async function loadGlb(file) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const buf = readFileSync(ROOT + file);
  const jsonEnd = 20 + buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, jsonEnd).toString('utf8'));
  for (const m of gltf.materials ?? []) delete m.pbrMetallicRoughness?.baseColorTexture;
  delete gltf.textures;
  delete gltf.images;
  delete gltf.samplers;
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.from(buf.subarray(0, 20));
  head.writeUInt32LE(20 + json.length + (buf.length - jsonEnd), 8);
  head.writeUInt32LE(json.length, 12);
  const all = new Uint8Array(Buffer.concat([head, json, buf.subarray(jsonEnd)]));
  return new Promise((resolve, reject) => new GLTFLoader().parse(all.buffer, '', resolve, reject));
}
