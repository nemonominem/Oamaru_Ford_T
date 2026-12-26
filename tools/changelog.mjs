// The change log: one file per change in changes/ (rules in changes/README.md), joined into FIXES_AUDIT.md when a version is made.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('..', import.meta.url);
const NAME = /^([UCG]-\d{3})-[a-z0-9]+(-[a-z0-9]+)*\.md$/;
const HEAD = /^(\d{4}-\d{2}-\d{2}) (\S.*)$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** From this day on every change says what it was measured against (AGENTS.md, "Measure, never draw by eye"). */
const MEASURED_FROM = '2026-12-28';
const RECORDS = new Set([
  ...JSON.parse(readFileSync(new URL('tools/measure/register.json', ROOT), 'utf8')).map((t) => t.id),
  ...readdirSync(new URL('tools/measure/', ROOT)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)),
]);
const HOW = 'add a line "Measured: ford" (ids of tools/measure/register.json, or records in tools/measure/), "Measured: no reference, <what was looked for>" or "Measured: nothing visible"';

/** What the `Measured:` line names must exist; the two other answers are "no reference, ..." and "nothing visible". */
export function checkMeasured(file, day, text) {
  if (day < MEASURED_FROM) return;
  const says = /^Measured: (.+)$/m.exec(text)?.[1].trim();
  if (!says) throw new Error(`changes/${file}: ${HOW}`);
  if (says === 'nothing visible' || /^no reference, \S/.test(says)) return;
  const unknown = says.split(',').map((id) => id.trim()).filter((id) => !RECORDS.has(id));
  if (unknown.length) throw new Error(`changes/${file}: "${unknown.join(', ')}" is not in the register: ${HOW}`);
}

/** One change from its file, or an error that says what to write instead. */
export function readChange(file, text) {
  const id = NAME.exec(file)?.[1];
  if (!id) throw new Error(`changes/${file}: name it <id>-<a few words>.md, e.g. U-086-no-block-people.md`);
  const [first, ...rest] = text.trim().split('\n');
  const [, day, title] = HEAD.exec(first.trim()) ?? [];
  const at = new Date(`${day}T00:00:00Z`);
  if (!title || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== day) {
    throw new Error(`changes/${file}: the first line is the day and a title, e.g. "2026-12-26 No more block people"`);
  }
  checkMeasured(file, day, text);
  const body = rest.map((l) => l.trim()).filter(Boolean).join(' ');
  if (!body) throw new Error(`changes/${file}: say after the title which files changed and what holds it`);
  return { file, id, day, title, body };
}

/** Newest first; on one day by id, so that the order does not depend on who joins them. */
export const inOrder = (changes) => [...changes].sort((a, b) => b.day.localeCompare(a.day) || a.file.localeCompare(b.file));

export const line = ({ id, day, title, body }) => `- **\`${id}\` ${title} (${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]})**: ${body}`;

/** The log with the changes under its newest version, or under a new one. */
export function fold(log, changes, version) {
  const at = log.search(/^### `v/m);
  if (at < 0) throw new Error('FIXES_AUDIT.md has no version heading');
  const lines = inOrder(changes).map((c) => `${line(c)}\n`).join('');
  if (!version) {
    const start = log.indexOf('\n', at) + 1;
    return log.slice(0, start) + lines + log.slice(start);
  }
  const [, number, title] = /^(v\d+\.\d+\.\d+) — (\S.*)$/.exec(version) ?? [];
  if (!number) throw new Error('name the version like "v1.9.6 — Title"');
  if (log.includes(`### \`${number}\``)) throw new Error(`${number} is in the log already`);
  return `${log.slice(0, at)}### \`${number}\` — ${title}\n${lines}\n${log.slice(at)}`;
}

export const readChanges = () =>
  readdirSync(new URL('changes/', ROOT))
    .filter((f) => f !== 'README.md')
    .map((f) => readChange(f, readFileSync(new URL(`changes/${f}`, ROOT), 'utf8')));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, version] = process.argv.slice(2);
  try {
    const changes = readChanges();
    if (command === 'fold') {
      const log = new URL('FIXES_AUDIT.md', ROOT);
      writeFileSync(log, fold(readFileSync(log, 'utf8'), changes, version));
      for (const { file } of changes) rmSync(new URL(`changes/${file}`, ROOT));
      console.log(`${changes.length} changes moved into FIXES_AUDIT.md`);
    } else if (command) {
      throw new Error('usage: node tools/changelog.mjs [fold ["v1.9.6 — Title"]]');
    } else {
      console.log(inOrder(changes).map(line).join('\n'));
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
