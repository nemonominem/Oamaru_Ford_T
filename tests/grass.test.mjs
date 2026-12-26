// C-174: one source for the grass colour, and no grass darkened twice by the picture it is drawn with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { GRASS_PALETTE, GROUND_CANVASES, srgbToLinear } = await import('../src/sim/render/palette.ts');
const { GRASS_GRAIN, drawGrassGrain, fieldGrass, townGrass } = await import('../src/sim/render/grass.ts');

const linear = (hex) => [16, 8, 0].map((bit) => srgbToLinear((hex >> bit) & 255));
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** What the ground shader makes of a vertex colour: picture times colour. */
const seen = (tint, canvas) => linear(GROUND_CANVASES[canvas].mean).map((m, i) => m * tint[i]);
const FLAT = { slope: 0, long: 0 };
const STEEP = { slope: 0.3, long: 0 };
const FENCE = { slope: 0, long: 1 };
const PLACES = [];
for (let x = -250; x <= 100; x += 7) for (let z = -250; z <= 300; z += 11) PLACES.push([x, z]);

/** Same generator as textures.ts. */
function seededNoise(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('C-174: the grass picture carries grain only, and its mean is the one the colours are divided by', () => {
  const n = GRASS_GRAIN.size;
  const px = new Float64Array(n * n * 3);
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w, h) {
      const [r, g, b, a = 1] = this.fillStyle.match(/[\d.]+/g).map(Number);
      for (let j = y; j < Math.min(n, y + h); j++) for (let i = x; i < Math.min(n, x + w); i++) [r, g, b].forEach((c, k) => {
        const at = (j * n + i) * 3 + k;
        px[at] += (c - px[at]) * a;
      });
    },
  };
  drawGrassGrain(ctx, seededNoise(999));
  const mean = [0, 0, 0];
  for (let i = 0; i < px.length; i++) mean[i % 3] += srgbToLinear(px[i]) / (n * n);
  linear(GROUND_CANVASES.grass.mean).forEach((m, k) => assert.ok(Math.abs(mean[k] / m - 1) < 0.02, `channel ${k}: drawn ${mean[k].toFixed(3)}, in the table ${m.toFixed(3)}`));
  assert.ok(Math.max(...mean) / Math.min(...mean) < 1.15, 'the picture has a colour of its own again');
});

test('C-174: grass gives back as much light as real grass, on the town ground, in the paddocks and in the gardens', () => {
  const lowest = light(linear(GRASS_PALETTE.lawnClover.color));
  for (const [name, { color }] of Object.entries(GRASS_PALETTE)) {
    const l = light(linear(color));
    assert.ok(l >= lowest && l <= 0.36, `${name} gives back ${(l * 100).toFixed(0)}% of the light`);
  }
  for (const [x, z] of PLACES) {
    for (const site of [FLAT, STEEP, FENCE]) {
      const grass = light(seen(townGrass(x, z, site), 'grass'));
      assert.ok(grass > 0.11 && grass < 0.32, `the grass at ${x}, ${z} gives back ${(grass * 100).toFixed(0)}%`);
    }
    for (const kind of ['pasture', 'stubble', 'rough']) {
      const field = light(seen(fieldGrass(kind, x, z, FLAT, 1), 'grass'));
      assert.ok(field > 0.11 && field < 0.36, `${kind} at ${x}, ${z} gives back ${(field * 100).toFixed(0)}%`);
    }
  }
});

test('C-174: grass varies from place to place, wears to the verge colour and starts the far paddocks without a step', () => {
  const all = PLACES.map(([x, z]) => light(townGrass(x, z, FLAT)));
  assert.ok(Math.max(...all) / Math.min(...all) > 1.3, 'one even green');
  const verge = linear(GRASS_PALETTE.verge.color);
  seen(townGrass(5, 5, FLAT, 1), 'worn').forEach((c, k) => assert.ok(Math.abs(c - verge[k]) < 1e-9));
  for (const kind of ['pasture', 'stubble', 'rough']) assert.deepEqual(fieldGrass(kind, -255, 40, FLAT, 0), townGrass(-255, 40, FLAT));
});

test('C-174: green on the flats, straw on the slopes and along the fences', () => {
  // Red over green: under 1 is green, over 1 is straw.
  const straw = (site) => PLACES.reduce((n, [x, z]) => {
    const [r, g] = seen(townGrass(x, z, site), 'grass');
    return n + r / g / PLACES.length;
  }, 0);
  assert.ok(straw(FLAT) < 0.95, `flats ${straw(FLAT).toFixed(2)}`);
  assert.ok(straw(STEEP) > straw(FLAT) + 0.12, `slopes ${straw(STEEP).toFixed(2)}`);
  assert.ok(straw(FENCE) > straw(FLAT) + 0.12, `fences ${straw(FENCE).toFixed(2)}`);
});

test('C-174: no file sets a grass colour of its own', () => {
  const read = (f) => readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8');
  assert.match(read('oamaruWorld.ts'), /townGrass\(/);
  // Twice: where the clumps are made and where the weather whitens them.
  assert.equal(read('oamaruWorld.ts').match(/GRASS_PALETTE\.tussock/g).length, 2);
  assert.doesNotMatch(read('oamaruWorld.ts'), /tuftMat\.color\.setHex\(0x/);
  assert.match(read('countryside.ts'), /fieldGrass\(/);
  assert.doesNotMatch(read('hillGardens.ts'), /const LAWN = \{[^}]*0x/);
  assert.match(read('textures.ts'), /drawGrassGrain\(/);
});
