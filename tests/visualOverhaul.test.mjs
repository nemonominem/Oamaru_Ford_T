// C-116 (plans/visuals/OVERHAUL.md §2.2): composition rules for the visual overhaul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MATERIAL_TOKENS, OVERHAUL_POC_BLOCK, PALETTE, isInOverhaulPocBlock } from '../src/sim/render/palette.ts';

// Rule 1: world builders never construct materials inline. The count in oamaruWorld.ts may only go down,
// and reaches zero at the end of C-118. Lower this number when a PR removes inline materials.
const INLINE_MATERIAL_CEILING = 116;

test('C-116: oamaruWorld.ts builds no more inline materials than before (rule 1, count only goes down)', () => {
  const src = readFileSync(new URL('../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  const count = (src.match(/new THREE\.Mesh(Standard|Physical|Lambert|Basic)Material\(/g) ?? []).length;
  assert.ok(count <= INLINE_MATERIAL_CEILING, `${count} inline materials, ceiling ${INLINE_MATERIAL_CEILING}`);
});

test('C-116: render modules hold no inline colour outside the palette', () => {
  const lib = readFileSync(new URL('../src/sim/render/materialLibrary.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(lib, /color:\s*0x[0-9a-f]{6}/i, 'materialLibrary.ts takes colours from palette.ts only');
});

test('C-116: every palette token names a source (H- row or "design") and a sane surface', () => {
  assert.ok(MATERIAL_TOKENS.length >= 7);
  for (const token of MATERIAL_TOKENS) {
    const p = PALETTE[token];
    assert.ok(p.sources.length > 0, `${token} has no source`);
    for (const s of p.sources) assert.match(s, /^(H-\d{3}|design)$/, `${token}: bad source ${s}`);
    assert.ok(p.roughness > 0.5 && p.roughness <= 1, `${token}: stone is matte`);
    assert.ok(p.courseM >= 0.25 && p.courseM <= 0.6, `${token}: course height ${p.courseM} m`);
  }
});

test('C-116: the whitestone family stays pale and close in tone (no unrelated looks side by side)', () => {
  const luma = (hex) => {
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const stone = MATERIAL_TOKENS.filter((t) => t.startsWith('whitestone.')).map((t) => luma(PALETTE[t].color));
  assert.ok(Math.min(...stone) > 200, 'whitestone stays pale cream (H-031)');
  assert.ok(Math.max(...stone) - Math.min(...stone) < 20, 'whitestone tokens are one family');
});

test('C-116: the proof-of-concept block covers the Thames St north reference view (car at -105, -26)', () => {
  assert.ok(isInOverhaulPocBlock(-105, -26));
  assert.ok(isInOverhaulPocBlock(-82, -48), 'Bank of New South Wales');
  assert.ok(isInOverhaulPocBlock(-127, -48), 'Star & Garter');
  assert.ok(!isInOverhaulPocBlock(-49, -24), 'Union Bank stays outside');
  assert.ok(OVERHAUL_POC_BLOCK.xMin < OVERHAUL_POC_BLOCK.xMax && OVERHAUL_POC_BLOCK.zMin < OVERHAUL_POC_BLOCK.zMax);
});
