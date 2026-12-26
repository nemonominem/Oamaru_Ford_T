// One file per change (changes/README.md), joined into FIXES_AUDIT.md by tools/changelog.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fold, line, readChange, readChanges } from '../tools/changelog.mjs';

test('every file in changes/ can be joined into the log', () => {
  const log = readFileSync(new URL('../FIXES_AUDIT.md', import.meta.url), 'utf8');
  const changes = readChanges();
  const joined = fold(log, changes);
  for (const c of changes) assert.equal(joined.split(line(c)).length, 2, c.file);
  assert.equal(joined.length - log.length, changes.reduce((n, c) => n + line(c).length + 1, 0), 'nothing else moves');
});

test('newest first, then by id; under the newest version or a new one', () => {
  const log = '# Log\n\n### `v1.0.1` — B\n- old\n\n### `v1.0.0` — A\n';
  const a = readChange('U-002-second-thing.md', '2026-12-25 Second\n\n`a.ts`,\n`b.ts`.\n');
  const b = readChange('C-010-first.md', '2026-12-26 First\n`c.ts`.');
  const two = '- **`C-010` First (26 Dec)**: `c.ts`.\n- **`U-002` Second (25 Dec)**: `a.ts`, `b.ts`.\n';
  assert.equal(fold(log, [a, b]), `# Log\n\n### \`v1.0.1\` — B\n${two}- old\n\n### \`v1.0.0\` — A\n`);
  assert.equal(fold(log, [a, b], 'v1.0.2 — C'), `# Log\n\n### \`v1.0.2\` — C\n${two}\n${log.slice(7)}`);
  assert.throws(() => fold(log, [a], 'v1.0.1 — B'), /already/);
  assert.throws(() => fold(log, [a], '1.0.2'), /name the version/);
});

test('a file that breaks the rules says how to write it', () => {
  assert.throws(() => readChange('arthur.md', '2026-12-26 T\nx'), /name it/);
  assert.throws(() => readChange('U-001-a.md', 'Arthur rebuilt\nx'), /first line/);
  assert.throws(() => readChange('U-001-a.md', '2026-02-30 T\nx'), /first line/);
  assert.throws(() => readChange('U-001-a.md', '2026-12-26 T\n'), /which files/);
});

test('from 28 December 2026 a change says what it was measured against', () => {
  const of = (says) => readChange('C-001-a.md', `2026-12-28 T\n\`a.ts\`.\n${says}\n`);
  for (const says of ['Measured: ford', 'Measured: ford, bus', 'Measured: no reference, no photograph of the hut found', 'Measured: nothing visible']) of(says);
  for (const says of ['', 'Measured: no reference', 'Measured: by eye']) assert.throws(() => of(says), /Measured: ford/, says);
});
