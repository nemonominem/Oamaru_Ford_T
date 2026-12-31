import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marginClass, marginExcess, withinMargin } from '../tools/lidar/margins.mjs';

const REPO = fileURLToPath(new URL('../', import.meta.url));

test('JavaScript margins preserve null and distinguish a real zero margin', () => {
  assert.equal(withinMargin(0, null), null);
  assert.equal(withinMargin(null, 0), null);
  assert.equal(marginExcess(0, null), null);
  assert.equal(marginExcess(null, 0), null);
  assert.equal(withinMargin(0, 0), true);
  assert.equal(withinMargin(0.1, 0.2), true);
  assert.equal(withinMargin(0.3, 0.2), false);
  assert.equal(marginClass(0.3, 0.2), 'beyond');
  assert.equal(marginClass(0, null), null);
  assert.throws(() => withinMargin(Number.NaN, 0.2), TypeError);
});

test('JavaScript and the shared fixture agree row for row', () => {
  const rows = JSON.parse(readFileSync(join(REPO, 'tests/fixtures/lidar/margin-rows.json'), 'utf8'));
  for (const row of rows) {
    assert.equal(marginClass(row.delta, row.margin), row.expected, row.key);
    if (row.margin === null) assert.equal(row.margin, null, row.key);
  }
});

test('DEM-free Python helper and correction-rule suite passes', () => {
  const result = spawnSync('python3', [join(REPO, 'tools/lidar/self_test.py')], {
    cwd: REPO,
    encoding: 'utf8',
    env: { ...process.env },
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  assert.ifError(result.error);
  assert.equal(result.status, 0, `Python self-test failed: ${result.stdout ?? ''}${result.stderr ?? ''}`);
});

test('versioned script sources are repo-relative and contain no null-to-zero margin shortcut', () => {
  const directory = join(REPO, 'tools/lidar');
  const files = readdirSync(directory).filter((name) => /\.(py|mts|mjs)$/.test(name));
  assert.ok(files.length >= 10);
  for (const name of files) {
    const source = readFileSync(join(directory, name), 'utf8');
    assert.ok(!source.includes('/Users/'), `${name} contains an absolute user path`);
    assert.ok(!source.includes('/tmp/'), `${name} contains an absolute tmp path`);
    assert.ok(!/margin[^\n]*or 0/.test(source), `${name} contains a null-to-zero margin shortcut`);
  }
});

test('test fixtures are tiny JSON only; no DEM tile is required or present', () => {
  const files = readdirSync(join(REPO, 'tests/fixtures/lidar'));
  assert.deepEqual(files, ['margin-rows.json']);
  const rows = JSON.parse(readFileSync(join(REPO, 'tests/fixtures/lidar/margin-rows.json'), 'utf8'));
  assert.ok(rows.length <= 10);
  assert.ok(files.every((name) => !/\.(tif|tiff|tfw|png|jpe?g)$/i.test(name)));
});
