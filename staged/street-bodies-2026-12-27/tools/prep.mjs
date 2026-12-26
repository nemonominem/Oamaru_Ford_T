// OUT.p/.c/.i from prep.py -> about 20,000 triangles with the game's own simplifier. Takes about 45 s for 938,000 triangles (tried on the
// memorial lion, 26 Dec). GAME=<checkout of main> node --max-old-space-size=12000 --experimental-transform-types --import ./hook.mjs prep.mjs OUT
// Still to write in the fit: save as sources/<id>/source.glb (POSITION, NORMAL, COLOR_0, indices; one primitive), as streetBodies/build.mjs reads it.
import { readFileSync, writeFileSync } from 'node:fs';
const { simplifyMesh } = await import((process.env.GAME ?? process.cwd()) + '/src/sim/render/meshSimplify.ts');
const base = process.argv[2];
const read = (e, Kind) => { const b = readFileSync(`${base}.${e}`); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const [positions, colours, index] = [read('p', Float32Array), read('c', Float32Array), read('i', Uint32Array)];
const ladder = Array.from({ length: 16 }, (_, k) => 0.0004 * 1.35 ** k);
const versions = simplifyMesh({ positions, index, colours: colours.map(Math.sqrt), colourMetres: 0.02 }, ladder);
versions.forEach((v, k) => console.log(ladder[k].toFixed(5), v.length / 3));
writeFileSync(`${base}.reduced.i`, versions.find((v) => v.length / 3 < 20000) ?? versions.at(-1));
