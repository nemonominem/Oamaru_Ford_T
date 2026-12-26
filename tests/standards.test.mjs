// STANDARDS.md is the one home of the method: whoever starts from AGENTS.md, CLAUDE.md or the build agent's skill is led to it, and
// every file it sends them to exists. A file that comes with an open pull request is written `path` (PR 184).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const REPO = new URL('../', import.meta.url).pathname;
const read = (file) => readFileSync(REPO + file, 'utf8');
const NAMED = /`(?:npx tsx |python3 |node )?((?:[\w.-]+\/)*[\w.-]+\.(?:md|mjs|mts|ts|py|json))`( \(PR \d+\))?/g;
const ELSEWHERE = new Set(['progress/README.md']); // in the project files

test('every place where a harness starts leads to STANDARDS.md', () => {
  for (const file of ['AGENTS.md', 'CLAUDE.md', '.agents/skills/oamaru-1914-dev/SKILL.md']) assert.match(read(file), /STANDARDS\.md/, file);
  assert.match(read('CLAUDE.md'), /@STANDARDS\.md/, 'CLAUDE.md loads it, not only names it');
});

test('every file STANDARDS.md names exists', () => {
  const lines = read('STANDARDS.md').split('\n');
  const named = lines.flatMap((line) => [...line.matchAll(NAMED)].map(([, file, pending]) => ({ file, pending: pending || /\(PR \d+\)/.test(line) })));
  assert.ok(named.length > 20, 'the names are read');
  assert.deepEqual(named.filter((n) => !n.pending && !ELSEWHERE.has(n.file) && !existsSync(REPO + n.file)).map((n) => n.file), []);
});
