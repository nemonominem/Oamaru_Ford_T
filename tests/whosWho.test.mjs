// The Who's Who of the Help (U-081): src/help/whosWho.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLedger } from './ledgers.mjs';
import { CHARACTER_NAMES, nameWords } from '../src/sim/characterNames.ts';
import { COMPANY } from '../src/sim/roster.ts';
import { PASSENGERS } from '../src/sim/passengers.ts';
import { WHOS_WHO, briefOf, isShown, rowOf, whosWhoMarkdown } from '../src/help/whosWho.ts';
import { compileHelpMarkdown } from '../src/help/markdown.ts';

const entries = WHOS_WHO.flatMap((group) => group.entries);
const page = whosWhoMarkdown();

test('every named person and animal has one entry, and every entry with a key a name', () => {
  for (const row of CHARACTER_NAMES) {
    const own = entries.filter((entry) => rowOf(entry) === row);
    assert.equal(own.length, 1, `${nameWords(row).join(' ')} (${row.who}): ${own.length} entries in src/help/whosWho.ts`);
  }
  for (const entry of entries) if (entry.key) assert.ok(rowOf(entry), `${entry.title}: no row "${entry.key}" in characterNames.ts`);
});

test('whoever can come along or waits for a ride is on the page', () => {
  for (const { name } of COMPANY) assert.ok(page.includes(`### ${name}`), name);
  for (const { id, pickupLabel } of PASSENGERS) {
    assert.ok(entries.some((entry) => entry.passenger === id), id);
    assert.ok(page.includes(pickupLabel), pickupLabel);
  }
  for (const entry of entries) assert.equal(page.includes(`### ${entry.title}`), isShown(entry), entry.title);
});

test('what is on record rests on findings that stand', () => {
  const findings = new Map(
    readLedger('HISTORY.md').split('\n').filter((l) => /^\| H-\d+ /.test(l)).map((l) => {
      const cells = l.split('|').map((c) => c.trim());
      return [cells[1], cells[4]];
    })
  );
  for (const { title, record } of [...WHOS_WHO, ...entries]) {
    if (!record) continue;
    assert.ok(record.sources.length || record.text.startsWith('Nothing.'), `${title}: no finding named`);
    for (const id of record.sources) assert.match(findings.get(id) ?? 'missing', /verified|refuted/, `${title}: ${id}`);
  }
});

test('the friends of the game are there by first name only', () => {
  for (const { title } of WHOS_WHO.filter(({ origin }) => origin === 'today').flatMap((group) => group.entries)) assert.match(title, /^\w+$/);
});

test('the page compiles into one section for each group', () => {
  const { sections } = compileHelpMarkdown(page);
  const shown = WHOS_WHO.filter((group) => group.entries.some(isShown));
  assert.deepEqual(sections.filter((s) => s.level === 2).map((s) => s.id), shown.map((group) => group.id));
});

test('U-088 a stranger learns from the card who somebody is: a few words, true whoever is playing', () => {
  const briefs = COMPANY.map(({ id }) => briefOf(id));
  for (const [i, brief] of briefs.entries()) {
    assert.ok(brief.length >= 10 && brief.length <= 30, `${COMPANY[i].name}: "${brief}"`);
    assert.doesNotMatch(brief, /\b(you|your|rides|street|friend)\b/i);
  }
  assert.equal(new Set(briefs).size, briefs.length, 'two share their words');
});
