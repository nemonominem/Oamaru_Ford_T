// A driver of the game as he sits, his hands closed, as plain numbers: where every corner is, which bones hold it, its colour from the
// picture, and where the joints are. Node only; the picture is unpacked by Python (Pillow), which the Blender route needs anyway.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { settleShape } from '../../../src/sim/seatedShape.ts';
import { parseGlb } from '../../../tests/loadGlb.mjs';
import { readGlb } from '../pack.mjs';

const UNPACK = `
import io, sys
from PIL import Image
im = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')
sys.stdout.buffer.write(im.width.to_bytes(4, 'little') + im.height.to_bytes(4, 'little') + im.tobytes())`;

function pictureOf(file) {
  const { gltf, bin } = readGlb(file);
  const texture = gltf.textures[gltf.materials[0].pbrMetallicRoughness.baseColorTexture.index];
  const view = gltf.bufferViews[gltf.images[texture.extensions?.EXT_texture_webp?.source ?? texture.source].bufferView];
  const raw = execFileSync('python3', ['-I', '-c', UNPACK], { input: bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), maxBuffer: 1 << 28 });
  return { width: raw.readUInt32LE(0), height: raw.readUInt32LE(4), rgb: raw.subarray(8) };
}
const linear = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

/** Each corner takes the mean of the picture over its triangles, most from near by: one sample would catch a thread of the tweed. */
function cornerColours(picture, uv, index, count) {
  const sum = new Float32Array(count * 3);
  const weight = new Float32Array(count);
  const STEPS = 6;
  for (let t = 0; t < index.length; t += 3) {
    const c = [index[t], index[t + 1], index[t + 2]];
    for (let i = 0; i <= STEPS; i++) for (let j = 0; j <= STEPS - i; j++) {
      const share = [i / STEPS, j / STEPS, 1 - (i + j) / STEPS];
      const [u, v] = [0, 1].map((k) => c.reduce((s, q, n) => s + share[n] * uv[q * 2 + k], 0));
      const x = Math.min(picture.width - 1, Math.max(0, Math.floor(u * picture.width)));
      const y = Math.min(picture.height - 1, Math.max(0, Math.floor(v * picture.height)));
      const at = (y * picture.width + x) * 3;
      c.forEach((q, n) => {
        const w = share[n] ** 3;
        weight[q] += w;
        for (let k = 0; k < 3; k++) sum[q * 3 + k] += w * linear[picture.rgb[at + k]];
      });
    }
  }
  return sum.map((v, i) => v / (weight[Math.floor(i / 3)] || 1));
}

/** Bones that take the closed hand of the clip `grip`; the rest of him is in the clip `sit`. */
const FINGERS = /^(index|middle|ring|pinky|thumb)\d_/;

export async function takeFigure(path) {
  const file = readFileSync(path);
  const { scene, animations } = await parseGlb(file);
  settleShape(scene, true);
  const pose = (name, wanted) => {
    const mixer = new THREE.AnimationMixer(scene);
    const clip = animations.find((c) => c.name === name).clone();
    clip.tracks = clip.tracks.filter((t) => wanted(t.name));
    mixer.clipAction(clip).play();
    mixer.update(0);
  };
  pose('sit', (name) => !FINGERS.test(name));
  pose('grip', (name) => FINGERS.test(name));
  scene.updateMatrixWorld(true);
  const joints = {}, skins = [];
  scene.traverse((o) => {
    if (o.isBone) joints[o.name] = o.getWorldPosition(new THREE.Vector3()).toArray();
    if (o.isSkinnedMesh) skins.push(o);
  });
  if (skins.length !== 1) throw new Error(`${path}: one skinned mesh expected, not ${skins.length}`);
  const [skin] = skins;
  const { geometry: g, skeleton } = skin;
  const { position, skinIndex, skinWeight, uv } = g.attributes;
  const index = Uint32Array.from(g.index.array);
  const n = position.count;
  const positions = new Float32Array(n * 3);
  const bones = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld).toArray(positions, i * 3);
    bones.push([0, 1, 2, 3].flatMap((k) => (skinWeight.getComponent(i, k) > 0 ? [[skeleton.bones[skinIndex.getComponent(i, k)].name, skinWeight.getComponent(i, k)]] : [])));
  }
  // How far each bone has turned since the figure was tied to it, as three columns.
  const frames = Object.fromEntries(skeleton.bones.map((b, i) => {
    const turn = new THREE.Matrix4().extractRotation(new THREE.Matrix4().multiplyMatrices(b.matrixWorld, skeleton.boneInverses[i])).elements;
    return [b.name, [turn.slice(0, 3), turn.slice(4, 7), turn.slice(8, 11)].map((c) => [...c])];
  }));
  return { positions, index, bones, joints, frames, colors: cornerColours(pictureOf(file), uv.array, index, n) };
}
