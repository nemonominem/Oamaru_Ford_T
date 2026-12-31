# Recipe 14 — a same-scene visual A/B that actors cannot contaminate

**Status: TRIED 30 Dec 2026 (C-121 part 1, harbour water); weather-override and mask methods corrected and re-run after evidence audit.** The reusable example is `tools/visual/watershots.mjs` + `tools/visual/waterdiff.py`; the general rule is also in `docs/TECHNICAL.md` Working tips.

**Goal.** Prove what one visible rule changed, without mistaking actor animation, model loading, a different camera or a tautological mask for the effect.

## Lines

1. **Name the rule and its evidence first.** Read STANDARDS.md, the owning plan/MOOD zone and any `harden/` acceptance. Put numbers in one table and mark every guess there and in `harden/`. A modern video may guide a question, never supply a 1914 measurement.
2. **Capture the ordinary BEFORE.** Build the committed base in a separate archive, start its preview as a background process, and run the domain's fixed-camera tool (`tools/visual/refshots.mjs` for the reference views). Quote exit status, calls, triangles, programs and textures. A scoped view is named as scoped, never as the standard set; persist `compareDrawBudget` and read-back fog density in `budget.json`. Clear `captureState()`'s fog-density override on reload or the requested weather never drives the fog. Record model-loading variance in GPU memory counts and drawn/full pixels; never warm the whole town into a different budget metric just to make repeats match.
3. **Use the live QA scene for the A/B.** `__oamaruQa.stage()` exposes `scene` and `renderer`. Find the owning object, change only its material uniforms or table-driven values, and render again. **After any scenario reload, set `st.light.fogDensity = null` and assert the read-back density matches the intended weather before capturing frames**; record expected, actual and computed lift in the budget. Render old, new, mask and no-target **synchronously in one browser evaluation**: no `stepSim`, scenario reload, camera move or animation frame separates them. Keep the camera spec and clock in the output budget.
4. **Capture an independent visible-coverage pair.** Render the full scene once with the target replaced by a flat key colour (magenta for water), keeping its vertex displacement, then once with the target hidden. Coverage is `mask != no-target`: occluders and antialiased edges stay in the mask. Never infer coverage from `(old != no-target) | (new != no-target)`—that union makes “A/B outside coverage” logically always zero. An isolated target on black is also wrong when other geometry occludes it.
5. **Use lossless images and compute the mask.** Save PNG, not JPEG. Require the key colour, a non-empty coverage mask, no key in the no-target frame, no key outside coverage, and a plausible coverage bound (50% for the fixed harbour-water view). Report changed pixels, coverage pixels/share and `A/B AND NOT coverage`, which must be empty; then look at the side-by-side, difference and coverage sheet yourself. Run the tool's synthetic self-test: it must detect an outside change that the old union would hide and reject full-frame coverage and a no-target key.
6. **Measure the look, not only the diff.** Report mean RGB/luma over the independent coverage mask and any percentiles that matter. Iterate a named guess only with the same scene and record every tried value; do not silently tune by eye. Keep true old-build BEFORE separate from old uniform values on the current shader structure.
7. **Run the ordinary AFTER and the wider proofs.** Repeat the fixed-camera tool and compare budgets; run tsc, domain tests, build, software-GL path, traffic fingerprint and `TOWN=now`/`TOWN=1911` views when shared code changed. Stop every preview/background process before the full suite.
8. **Record and review.** Update the issue honestly (`partial` when the plan is not finished), `changes/` with a `Measured:` line, the owning plan and `docs/TECHNICAL.md` when architecture changes, and `harden/` for accepted uncertainty. Obtain an independent read-only reviewer before calling the slice done; Gilles's eye remains a separate gate. Keep working sheets in ignored `sheets/`; track a compressed proof only where Gilles has approved its home—never force-add an ignored image.

## Worked commands (C-121 part 1)

```sh
npm run build
npx vite preview --port 4173 --strictPort   # background process
npx tsx tools/visual/watershots.mjs
.vibe/env python3 tools/visual/waterdiff.py --self-test
.vibe/env python3 tools/visual/waterdiff.py sheets/water-ab/old.png sheets/water-ab/new.png sheets/water-ab/mask.png sheets/water-ab/no-water.png --sheet sheets/water-ab/comparison.png --json sheets/water-ab/diff.json
```

Run the rainy and snowy equivalents printed in `tools/visual/watershots.mjs`'s header. Here **old** means the previous values on the current shader structure, not byte-equivalence to HEAD; the true old-build BEFORE is the separate committed-archive refshot. Final C-121 metrics and the Gilles-approved compressed proof are in `handover/mistral-vibe/proofs/C-121/`; working PNGs and per-weather sheets remain local under ignored `sheets/`.
