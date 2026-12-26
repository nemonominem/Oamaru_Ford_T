import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const PLACE = /^(\S+\.md) > /;

/** HISTORY.md, APPLICATIONS.md or ISSUES.md, followed by the rows that still wait for it in entries/ (tools/ledger.py). */
export function readLedger(name) {
  const text = readFileSync(new URL(name, ROOT), 'utf8');
  const dir = new URL('entries/', ROOT);
  const waiting = [];
  for (const file of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md') : []) {
    let into = '';
    for (const line of readFileSync(new URL(file, dir), 'utf8').split('\n')) {
      const place = PLACE.exec(line);
      if (place) into = place[1];
      else if (into === name) waiting.push(line);
    }
  }
  return waiting.length ? `${text}\n${waiting.join('\n')}\n` : text;
}
