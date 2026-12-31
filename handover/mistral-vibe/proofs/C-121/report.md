# C-121 part 1 — slice report (30 Dec 2026)

Step: C-121 part 1, harbour-water double wash-out; recipe 14 lines 1–8 and independent review turns 1–5.
Branch and last commit: `mistral/town-extension`, base `d6c52b8`; this report is written before the C-121 commit.
Lines done (numbers): recipe 14 lines 1–8; review turns 1–5, ending **clean for commit**; final build and captures; corrected full suite.
Lines not done, and why: C-121 distance colour, breakwater/wharf-pile foam, full glitter and one draw call remain later work; Gilles's eye is still a separate gate. No post-C-121 slice starts before the four-plan reconciliation, existing-deviation audit and Gilles's priority confirmation.

## Checks: command | last line printed (quoted) | PASS or FAIL

- `npx tsc --noEmit` | no output, exit 0 | PASS
- Named tests | `ℹ tests 49 / ℹ pass 49 / ℹ fail 0` | PASS
- Focused tests after final formatting change | `ℹ tests 23 / ℹ pass 23 / ℹ fail 0` | PASS
- `npm run build` | `✓ built in 913ms` | PASS
- Land fragment comparison | `LAND GLSL BYTE-IDENTICAL TO d6c52b8: true; current 784 bytes, base 784 bytes` | PASS
- `npx tsx tools/visual/watershots.mjs` | densities/lifts `0.0042/1`, `0.011/1.475`, `0.015/1.95`; `PAGE ERRORS []` | PASS
- Sunny `waterdiff.py` | `67997` changed, `67997` coverage, `0` outside; luma `202.700` to `113.211` (`-44.149%`); `WATER-ONLY PIXEL PROOF PASS` | PASS
- Rainy `waterdiff.py` | `67922` changed, `67997` coverage, `0` outside; luma `182.256` to `125.644` (`-31.062%`); `WATER-ONLY PIXEL PROOF PASS` | PASS
- Snowy `waterdiff.py` | `61275` changed, `67997` coverage, `0` outside; luma `219.441` to `177.920` (`-18.921%`); `WATER-ONLY PIXEL PROOF PASS` | PASS
- `.vibe/env python3 tools/visual/waterdiff.py --self-test` | `WATER-DIFF SELF-TEST PASS: synthetic outside change detected: 3 (old/new union would say 0); full coverage and no-water key rejected` | PASS
- Final scoped refshots, BEFORE/AFTER final5 | both fog `0.0042`, `309` calls, `149634` triangles, `55` programs, `71` textures, `717` geometries; drawn/full `57` to `54`, worstBlock `9` | PASS
- Normal software-GL capture | `softwareGl: true`, `forceFullRender: false`, fog `0.0042`; renderInfo `212` calls/`91014` triangles; `pageErrors: []` | PASS
- `npx tsx tools/trafficTrace/run.mjs` | `2610 moments, 4 casks at once, 12 struck, dray standing in 0; fingerprint 2ff7cfb332e765f5` | PASS
- `TOWN=now` and `TOWN=1911` comparisons | ten lines identical in each town, all `fogDensity: 0.0042`, no `PAGE ERRORS` | PASS
- `.vibe/env python3 tools/ledger.py` | `65 entries fit` | PASS
- `.vibe/env python3 tools/build_history_sources.py --check` | `167 findings and 97 references, no faults` | PASS
- `node tools/harden.mjs` | `21 things, 60 open guesses` | PASS
- Changelog/standards/harden tests | `ℹ tests 10 / ℹ pass 10 / ℹ fail 0` | PASS
- Initial plain `npm test` | `ℹ tests 774 / ℹ pass 773 / ℹ fail 1`; only `tests/seatedMan.test.mjs`, plain python3 missing PIL | FAIL — environment, not a shader assertion
- `.vibe/env npx tsx --test tests/seatedMan.test.mjs` | `ℹ tests 2 / ℹ pass 2 / ℹ fail 0` | PASS
- Corrected `.vibe/env npm test`, chosen by Gilles | exit 0; `ℹ tests 775 / ℹ pass 775 / ℹ fail 0`; `ℹ duration_ms 679185.152125` | PASS
- Independent reviewer `water-review-c121`, turn 5 | **clean for commit** | PASS
- Documentation-only final review after suite/policy records, `water-review-c121` turn 7 | **clean for commit** | PASS

Files changed (output of: git diff --cached --stat d6c52b8): **20 files changed, 1439 insertions(+), 27 deletions(-)**; `water-proof-sheet.jpg` is `Bin 0 -> 802295 bytes`. The explicit staged names are `ISSUES.md`, `changes/C-121-harbour-water-part-1.md`, `docs/TECHNICAL.md`, `entries/C-121-harbour-water-part-1.md`, `handover/mistral-vibe/CHECKER.md`, `handover/mistral-vibe/README.md`, `handover/mistral-vibe/proofs/C-121/{metrics.json,report.md,water-proof-sheet.jpg}`, `handover/mistral-vibe/recipes/14-visual-ab.md`, `harden/harbour-of-1914.json`, `plans/visuals/OVERHAUL.md`, `src/sim/{heightFog.ts,waterSurface.ts}`, `src/sim/render/lightingTable.ts`, `tests/visualOverhaul.test.mjs`, `tools/visual/{refshots.mjs,townviews.mjs,waterdiff.py,watershots.mjs}`. The branch already contains earlier town/reference commits; `d6c52b8` is the C-121-specific base, not `origin/main`.
Sheets for Gilles (path | first line on the sheet): `handover/mistral-vibe/proofs/C-121/water-proof-sheet.jpg` | `C-121 part 1 — harbour water: true build comparison and same-scene weather A/B`. Numeric companion: `handover/mistral-vibe/proofs/C-121/metrics.json`. All three local weather comparison sheets, final5 contact sheets and the software-GL image were also inspected.
Guesses in this step: the `0.15` horizon-reflection cap is a named design guess in `WATER_LOOK` and `harden/harbour-of-1914.json`; no 1914 colour source exists. Model-loading variance is recorded as evidence variance, not hidden or relabelled as a look choice.
Still different from the reference: the resulting water is blue-leaning and Gilles has not accepted it as the target grey-green; distance colour, foam, full glitter and the one-draw-call target are unfinished. No dimension or 1914 colour was measured from modern videos or Street View.
Seen on the way, not changed: the stale `tools/visual/budget-baseline.json` note hash belongs to a separate budget slice; slow C-026/figure tests were not optimised or weakened; the initial PIL failure was corrected by PATH, not by editing a test. Gilles's manhole screenshot and the confirmed available `sheets/3a-2-widths/after-1911/above-bridge.jpg` (chat alias `31-s-widths/after-1911/above-bridge.jpg`) are recorded in the planning hold, not fixed in this slice. Unrelated first-line corruptions in `plans/town-layout/PLAN.md` and `plans/visuals/OVERHAUL.md` were restored to HEAD only with Gilles's explicit approval and are absent from this diff.
Stopped at (line, message), or "finished": code, captures, independent code/evidence review (turn 5), documentation review (turn 7) and corrected full suite finished. Commit waits only for explicit staging; Gilles's eye and the cross-plan priority decision remain open. No post-C-121 slice has started.
