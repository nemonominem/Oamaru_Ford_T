// C-203: what has been measured against its photograph, drawing or record stays right. tools/measure/register.json holds the real sizes;
// one that the game has wrong today is marked `toMend`. When it is mended this test says so, and the mark comes off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, REGISTER } from '../tools/measure/compare.mjs';

test('C-203: every measured size of the register is right, or known to be wrong', async () => {
  const rows = await compare();
  assert.ok(rows.length > 50, 'the register is read');
  const say = (r) => `${r.name}: ${r.what}, real ${r.real} +- ${r.margin}, game ${r.game.toFixed(3)}`;
  assert.deepEqual(rows.filter((r) => r.wrong && !r.licence && !r.toMend).map(say), [], 'no size has gone wrong');
  assert.deepEqual(rows.filter((r) => !r.wrong && r.toMend).map(say), [], 'these are mended: take `toMend` off in tools/measure/register.json');
});

test('C-203: every thing of the register says what it rests on', () => {
  for (const t of REGISTER) {
    assert.ok(t.name && t.source, `${t.name} has a source or says why there is none`);
    assert.equal(t.basis === 'none', !t.sizes, `${t.name}: sizes only where there is something to measure`);
  }
});
