import test from 'node:test';
import assert from 'node:assert/strict';
import { CARRIAGEWAY, HARBOUR_SEA_ROW, HARBOUR_STREET_LENGTH, LANE, TYNE_EAST_ROW } from '../src/sim/harbourStreet.ts';

const FT = 0.3048;
const width = (rows, id) => { const b = rows.find((r) => r.id === id); return b.to - b.from; };
const depth = (rows, id) => { const b = rows.find((r) => r.id === id); return Math.max(...b.back) - b.front; };

test('C-196: the scale read off the plan of 1911 gives the sizes on record (H-126)', () => {
  const near = (got, want, name) => assert.ok(Math.abs(got - want) < 0.08 * want, `${name}: ${got.toFixed(1)} m, on record ${want.toFixed(1)} m`);
  near(width(TYNE_EAST_ROW, 'oamaru-mail'), 44 * FT, "Smith's store, front");
  near(depth(TYNE_EAST_ROW, 'oamaru-mail'), 100 * FT, "Smith's store, depth");
  near(width(HARBOUR_SEA_ROW, 'national-mortgage-store'), 60 * FT, "Anderson's or Sumpter's store, front");
  near(width(HARBOUR_SEA_ROW, 'lane-emulsion'), 33 * FT, "Maude's store of 1876, front");
});

test('C-196: the buildings of a row touch, but for the lane and the yard', () => {
  for (const rows of [HARBOUR_SEA_ROW, TYNE_EAST_ROW]) {
    const gaps = rows.slice(1).map((b, i) => b.from - rows[i].to);
    assert.equal(gaps.filter((g) => g > 0.01).length, 1);
    assert.ok(gaps.every((g) => g > -0.01));
    for (const b of rows) assert.ok(b.to > b.from && Math.min(...b.back) > b.front, b.id);
  }
});

test('C-196: the street is as long and as wide as the plan says', () => {
  assert.ok(HARBOUR_STREET_LENGTH > 150 && HARBOUR_STREET_LENGTH < 165, String(HARBOUR_STREET_LENGTH));
  assert.ok(CARRIAGEWAY.to - CARRIAGEWAY.from > 9 && CARRIAGEWAY.to - CARRIAGEWAY.from < 12);
  assert.ok(LANE.to - LANE.from > 3 && LANE.to - LANE.from < 5);
});
