// What Gilles accepted for the beta while part of it is a guess stays on one list until the research is done (STANDARDS.md §1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faultsOf, findingIds, hardenList, measuredRows } from '../tools/harden.mjs';

const list = hardenList();
const rows = measuredRows();
const known = { findings: findingIds(), rows: new Set(rows.map((r) => r.id)) };

test('every file says what is a guess, what would settle it and what was searched', () => {
  assert.ok(list.length > 0);
  assert.deepEqual(list.flatMap((item) => faultsOf(item, known)), []);
});

test('nothing stands twice', () => {
  for (const names of [list.map((i) => i.thing), list.flatMap((i) => i.register), list.flatMap((i) => i.guesses.map((g) => g.guess))]) {
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  }
});

test('an accepted thing of the measured register whose note holds a guess is on the list', () => {
  const listed = new Set(list.flatMap((i) => i.register));
  const guessed = rows.filter((r) => r.accepted && /guess|assum/i.test(JSON.stringify(r)));
  assert.deepEqual(guessed.filter((r) => !listed.has(r.id)).map((r) => r.id), []);
});

test('a wrong file is found', () => {
  const [good] = list;
  const wrong = (change) => faultsOf({ ...structuredClone(good), ...change }, known).length;
  assert.equal(wrong({}), 0);
  assert.ok(wrong({ findings: ['H-9999'] }));
  assert.ok(wrong({ accepted: [] }));
  assert.ok(wrong({ accepted: [{ day: 'yesterday', words: 'ok' }] }));
  assert.ok(wrong({ guesses: [{ ...good.guesses[0], state: 'settled', by: 'H-9999' }] }));
});
