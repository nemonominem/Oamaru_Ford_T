import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { overBudget, sharesDrawn } from '../tools/visual/budgetCheck.mjs';

const base = JSON.parse(readFileSync(new URL('../tools/visual/budget-baseline.json', import.meta.url), 'utf8'));
const kind = (key, triangles, shadowTriangles = 0) => ({ key, triangles, shadowTriangles, calls: 1, shadowCalls: 0 });

test('C-210: every view has a ceiling, and what was measured is inside it', () => {
  for (const [name, was] of Object.entries(base.views)) {
    assert.ok(base.limits[name]?.triangles, name);
    const { shares } = base.limits[name];
    if (shares) assert.ok('other' in base.shares[shares], `${name}: a kind without a row of its own is counted as other`);
    assert.deepEqual(overBudget({ ...base, limits: { [name]: { ...base.limits[name], shares: undefined } } }, { [name]: was }, {}), []);
  }
});

test('C-210: shadows count, and a kind without a row goes to other', () => {
  assert.deepEqual(sharesDrawn({ people: 10, other: 10 }, [kind('people', 3, 2), kind('grass', 4), kind('trees', 1)]), { people: 5, other: 5 });
});

test('C-210: a lost saving fails although the view is far under its ceiling', () => {
  const name = 'harbour-w-1400';
  const share = base.shares.harbour.people;
  const ask = (kinds) => overBudget(base, { [name]: base.views[name] }, { [name]: { kinds } });
  assert.deepEqual(ask([kind('people', share)]), []);
  assert.match(ask([kind('people', share, 1)]).join(), /triangles of people/);
  assert.match(overBudget(base, { [name]: base.views[name] }, {}).join(), /no count by kind/);
});
