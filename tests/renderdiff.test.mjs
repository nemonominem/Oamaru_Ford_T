// The render diff (tools/measure/renderdiff.py): a remove-or-move fix must change nothing
// outside its intended region (STANDARDS.md §1). Synthetic PPM images, so no photograph is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TOOL = new URL('../tools/measure/renderdiff.py', import.meta.url).pathname;

function ppm(path, w, h, paint) {
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = paint(x, y);
      const i = (y * w + x) * 3;
      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
    }
  }
  writeFileSync(path, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), buf]));
}

function run(args) {
  try {
    const out = execFileSync('python3', [TOOL, ...args], { encoding: 'utf8' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: (e.stdout || '') + (e.stderr || '') };
  }
}

const dir = mkdtempSync(join(tmpdir(), 'renderdiff-'));
const W = 40, H = 30;
const flat = () => [120, 120, 120];

test('a change inside the intended region passes', () => {
  const a = join(dir, 'a.ppm'), b = join(dir, 'b.ppm');
  ppm(a, W, H, flat);
  ppm(b, W, H, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? [200, 40, 40] : flat()));
  const r = run([a, b, '--region', '5,5,25,25']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS/);
  assert.match(r.out, /0 px outside/);
});

test('a change outside the intended region fails', () => {
  const a = join(dir, 'c.ppm'), b = join(dir, 'd.ppm');
  ppm(a, W, H, flat);
  ppm(b, W, H, (x, y) => (x === 35 && y === 5 ? [200, 40, 40] : (x >= 10 && x < 20 && y >= 10 && y < 20 ? [200, 40, 40] : flat())));
  const r = run([a, b, '--region', '5,5,25,25']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL/);
  assert.match(r.out, /1 px outside/);
});

test('without a region every change counts as outside', () => {
  const a = join(dir, 'e.ppm'), b = join(dir, 'f.ppm');
  ppm(a, W, H, flat);
  ppm(b, W, H, (x, y) => (x === 3 && y === 3 ? [200, 40, 40] : flat()));
  const r = run([a, b]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL/);
});

test('noise under the threshold is ignored, and sizes must match', () => {
  const a = join(dir, 'g.ppm'), b = join(dir, 'h.ppm');
  ppm(a, W, H, flat);
  ppm(b, W, H, (x, y) => (x === 3 && y === 3 ? [130, 130, 130] : flat()));
  const quiet = run([a, b, '--region', '0,0,0,0']);
  assert.equal(quiet.code, 0, quiet.out);
  const c = join(dir, 'i.ppm');
  ppm(c, W, H - 1, flat);
  const bad = run([a, c]);
  assert.equal(bad.code, 2);
  assert.match(bad.out, /sizes differ/);
});
