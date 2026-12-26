import test from 'node:test';
import assert from 'node:assert/strict';
import { HARBOUR_LINK, MAIN_LINE, MOLE_LINK, trackWear } from '../src/sim/railway.ts';
import { getRenderedGroundHeight, getTerrainHeightAndSurface } from '../src/sim/terrain.ts';
import { TRACK_BED, trackBedGeometry } from '../src/sim/render/trackBed.ts';

// U-088 (Gilles, 26 Dec): rails never lie on grass; the ground under them is prepared.
const PAVED = ['cobbles', 'macadam', 'wharf', 'gravel'];
const paved = (x, z) => PAVED.includes(getTerrainHeightAndSurface(x, z, true).surface);
const groundY = (x, z) => getTerrainHeightAndSurface(x, z, true, true).height;
const LINES = { 'main line': MAIN_LINE, 'harbour link': HARBOUR_LINK, 'mole link': MOLE_LINK };
const across = TRACK_BED.section.length * 2 - 1;

for (const [name, path] of Object.entries(LINES)) {
  test(`${name}: gravel lies under every sleeper off the road, over the ground and under the rail`, () => {
    const geo = trackBedGeometry(path, 0, path.length, groundY, paved, 1);
    assert.ok(geo);
    const { position, normal } = geo.attributes;
    const used = new Set(geo.index.array);
    const steps = position.count / across - 1;
    let bare = 0;
    for (let i = 0; i <= steps; i++) {
      const p = path.at((path.length * i) / steps);
      if (paved(p.x, p.z)) continue;
      const near = [i - 1, i + 1].filter((n) => n >= 0 && n <= steps).map((n) => path.at((path.length * n) / steps));
      if (near.every((q) => paved(q.x, q.z))) continue;
      bare++;
      const middle = i * across + (across - 1) / 2;
      assert.ok(used.has(middle), `no bed at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      const over = position.getY(middle) - getRenderedGroundHeight(p.x, p.z);
      assert.ok(over > 0.01 && over < 0.052, `${over} m over the ground at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      assert.ok(normal.getY(middle) > 0.9, 'it faces up');
    }
    assert.ok(bare > 1, `${bare} places looked at`);
  });
}

test('the grass is worn off beside a track and nowhere else', () => {
  const p = MAIN_LINE.at(MAIN_LINE.length / 2);
  assert.ok(trackWear(p.x, p.z) > 0.95);
  assert.ok(trackWear(p.x, p.z + 1.5) > 0.8);
  assert.equal(trackWear(p.x, p.z + 6), 0);
});
