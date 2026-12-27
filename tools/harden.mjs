// What is accepted for the beta but still partly a guess (harden/README.md): reads and checks the files, prints the list.
//   node tools/harden.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const KEYS = ['thing', 'accepted', 'made', 'register', 'findings', 'guesses'];
const DAY = /^\d{4}-\d\d-\d\d$/;
const said = (text) => typeof text === 'string' && text.trim().length > 0;

/** Every finding on record: rows of HISTORY.md and those waiting in entries/. */
export function findingIds(repo = REPO) {
  const waiting = readdirSync(`${repo}entries`).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => readFileSync(`${repo}entries/${f}`, 'utf8'));
  const text = [readFileSync(`${repo}HISTORY.md`, 'utf8'), ...waiting].join('\n');
  return new Set([...text.matchAll(/^\| *(H-\d+) *\|/gm)].map((m) => m[1]));
}

export const measuredRows = (repo = REPO) => JSON.parse(readFileSync(`${repo}tools/measure/register.json`, 'utf8'));

export function hardenList(repo = REPO) {
  return readdirSync(`${repo}harden`).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ id: f.slice(0, -5), ...JSON.parse(readFileSync(`${repo}harden/${f}`, 'utf8')) }));
}

/** What is wrong with one file, in words; nothing when it is right. */
export function faultsOf({ id, ...item }, { findings, rows, repo = REPO }) {
  const faults = [];
  const fault = (text) => faults.push(`${id}: ${text}`);
  if (Object.keys(item).join() !== KEYS.join()) fault(`its keys are ${KEYS.join(', ')}, in this order`);
  if (!said(item.thing)) fault('the thing has no name');
  if (!item.accepted?.length) fault('nobody has accepted it: it does not belong here');
  for (const a of item.accepted ?? []) {
    if (!DAY.test(a.day)) fault(`"${a.day}" is not a day`);
    if (said(a.words) === said(a.reported)) fault('an acceptance has either his words or a report of them');
  }
  if (!item.made?.length) fault('it does not say where its numbers are');
  for (const file of item.made ?? []) if (!existsSync(repo + file)) fault(`${file} does not exist`);
  for (const row of item.register ?? []) if (!rows.has(row)) fault(`${row} is not in the measured register`);
  for (const h of item.findings ?? []) if (!findings.has(h)) fault(`${h} is not on record`);
  if (!item.guesses?.some((g) => g.state === 'open')) fault('nothing is open: delete the file');
  for (const g of item.guesses ?? []) {
    for (const key of ['guess', 'settle', 'searched']) if (!said(g[key])) fault(`a guess without "${key}"`);
    if (!['open', 'settled'].includes(g.state)) fault(`"${g.state}" is neither open nor settled`);
    if (g.state === 'settled' && !findings.has(g.by)) fault(`settled by ${g.by}, which is not on record`);
  }
  return faults;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const known = { findings: findingIds(), rows: new Set(measuredRows().map((r) => r.id)) };
  const list = hardenList();
  for (const item of list) {
    console.log(`\n${item.thing} (harden/${item.id}.json)`);
    for (const g of item.guesses.filter((x) => x.state === 'open')) console.log(`  - ${g.guess}\n      to settle: ${g.settle}`);
  }
  const faults = list.flatMap((item) => faultsOf(item, known));
  console.log(`\n${list.length} things, ${list.flatMap((i) => i.guesses).filter((g) => g.state === 'open').length} open guesses`);
  if (faults.length) { console.error(faults.join('\n')); process.exitCode = 1; }
}
