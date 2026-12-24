import { findWater } from './copy/src/sim/openAirSounds.ts';
import { getTerrainSample, getTerrainHeightAndSurface } from './copy/src/sim/terrain.ts';
import * as SS from './copy/src/sim/streetSounds.ts';
import * as SY from './copy/src/sim/streetSoundSynth.ts';
import * as OA from './copy/src/sim/openAirSounds.ts';
let calls = 0;
const viaSample = (x: number, z: number) => { calls++; return getTerrainSample(x, z).surface; };
const viaHS = (x: number, z: number) => getTerrainHeightAndSurface(x, z).surface;
for (const [name, x, z] of [['Thames', -104, -40], ['quay', 95, 30], ['wharf', 150, 0], ['hill', 95, 150], ['Severn', -152, 0], ['Tyne/Itchen', -24, -68]] as const) {
  calls = 0;
  // warm
  for (let i = 0; i < 20; i++) findWater(x + i * 0.01, z, viaSample);
  calls = 0;
  const t0 = performance.now();
  const N = 200;
  let w: any;
  for (let i = 0; i < N; i++) w = findWater(x + (i % 7) * 0.01, z, viaSample);
  const t1 = performance.now();
  for (let i = 0; i < N; i++) findWater(x + (i % 7) * 0.01, z, viaHS);
  const t2 = performance.now();
  console.log(name, 'surfaceAt calls/probe', calls / N, 'ms/probe getTerrainSample', ((t1 - t0) / N).toFixed(3), 'ms/probe heightAndSurface', ((t2 - t1) / N).toFixed(3), 'dist', w.distM.toFixed(1), 'around', w.around, 'dir', w.dirX.toFixed(2), w.dirZ.toFixed(2));
}
// synthesis cost
const t0 = performance.now();
for (const [id, spec] of Object.entries(SS.STREET_SOUNDS) as any) for (const g of spec.byGround ? SY.GROUNDS : ['shingle']) for (let v = 0; v < spec.variants; v++) spec.render(g, v);
const t1 = performance.now();
let n = 0, samples = 0;
for (const [id, spec] of Object.entries(OA.OPEN_AIR_SOUNDS) as any) for (let v = 0; v < spec.variants; v++) { const s = spec.render(v); n++; samples += s.length; }
const t2 = performance.now();
console.log('street synthesis ms (first run, cold JIT)', (t1 - t0).toFixed(0), 'open air synthesis ms', (t2 - t1).toFixed(0), 'open air buffers', n, 'seconds of audio', (samples / 24000).toFixed(1));
const t3 = performance.now();
for (const [id, spec] of Object.entries(SS.STREET_SOUNDS) as any) for (const g of spec.byGround ? SY.GROUNDS : ['shingle']) for (let v = 0; v < spec.variants; v++) spec.render(g, v);
const t4 = performance.now();
for (const [id, spec] of Object.entries(OA.OPEN_AIR_SOUNDS) as any) for (let v = 0; v < spec.variants; v++) spec.render(v);
const t5 = performance.now();
console.log('warm: street', (t4 - t3).toFixed(0), 'open air', (t5 - t4).toFixed(0));
