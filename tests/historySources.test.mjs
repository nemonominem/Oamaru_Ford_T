// Public history files need an existing grant or Gilles's exact, ISO-dated clearance.
// Missing metadata and vague approval must not become permission by wording alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const REPO = new URL('../', import.meta.url).pathname;
const script = `
import sys, json
sys.path.insert(0, "tools")
import build_history_sources as b
samples = [
    "No known copyright restrictions",
    "public domain",
    "CC BY 4.0",
    "All Rights Reserved; Gilles's explicit rights clearance 2026-12-31",
    "no Current Rights wording",
    "All Rights Reserved",
    "Gilles says this is fine",
    "Gilles's explicit rights clearance 31 Dec 2026",
    "Gilles's explicit rights clearance 2026-12-3",
]
print(json.dumps([b.may_republish(sample) for sample in samples]))
`;

test('history rights allow existing grants or exact dated Gilles clearance only', () => {
  const result = spawnSync('python3', ['-c', script], { cwd: REPO, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [true, true, true, true, false, false, false, false, false]);
});
