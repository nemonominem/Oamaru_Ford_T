# The checker — three layers (30 Dec 2026)

Nothing is called done until all three layers have passed. The checker never edits; faults go back to the worker.

## Layer 1 — automated proofs (numbers before eyes)

Command table (times are from a Linux machine; mine may differ by a factor of three — handover/mistral-new-town/RULES.md):

| Command | Right when it prints |
|---|---|
| `npx tsc --noEmit` | nothing |
| `npx tsx --test tests/<name>.test.mjs` | `ℹ fail 0` (the reporter prints `ℹ`, docs write `#` — the counts are what matter) |
| `npx vite build` | a line beginning `✓ built in` (warnings after it are normal) |
| `npx tsx tools/trafficTrace/run.mjs` | a last line ending in `fingerprint` and 16 characters — **identical before/after** for a change meant to change nothing (~100 s, run as a background process) |
| `TOWN=now npx tsx tools/visual/townviews.mjs` | ten lines with `triangles` and `calls`, **identical to before** for a pure move; no `PAGE ERRORS` (needs `npx vite build` + `npx vite preview --port 4173 --strictPort` running) |
| `TOWN=1911 npx tsx tools/visual/townviews.mjs` | ten lines, no `PAGE ERRORS` |
| `OAMARU_TOWN=1911 npx tsx tools/measure/built.mts plan > new.json` | nothing printed |
| `.vibe/env python3 tools/measure/check_sheet.py plan/views/front …` | ends `PASS` (or `For the eye: nothing is measured on this sheet` for eye sheets); exit code 1 and FAIL otherwise — **mend the fault, not the sheet** |
| `.vibe/env python3 tools/ledger.py` | `N entries fit` |
| `.vibe/env python3 tools/build_history_sources.py --check` | `N findings and M references, no faults` |
| `npx tsx tools/measure/report.mts` | the measure queue — WRONG rows are named and reported, never silently mended |
| `npx tsx --test tests/changelog.test.mjs tests/standards.test.mjs` | `ℹ fail 0` (validates the `changes/` file and that STANDARDS.md's named files exist) |

Per slice type, layer 1 means:

- **Town/layout code slice**: tsc; the named tests (`town1911`, `townPlan`, `streetFrame`, `streetGround`, `circuitPlaces` + the domain's own tests); build; traffic fingerprint identical; `TOWN=now` ten lines identical; `TOWN=1911` ten lines, no PAGE ERRORS; `built.mts plan` before/after; plan sheet PASS with the slice's `--expect` ids; `views --same` PASS; changelog + standards tests; **look at every sheet** with the file reader and describe what is seen.
- **Reference slice** (a REF row + note, like REF-099/094/095): rights recorded word-for-word; coverage and access verified on public endpoints where possible; the note in `docs/history/<subject>/`; the `entries/REF-NNN.md` row (first line `HISTORY.md > Reference pictures and standards`, six cells); the REF id grepped free first; `ledger.py` and `build_history_sources.py --check` clean; the Findings cell names only findings that exist in the folded text (waiting entries count); the Where cell carries the `docs/history/` path (or starts `qa: \`` / `project files: \``); the Source cell matches the republish rule for repo-stored files (`made for the game`, `no known copyright restrictions`, `public domain`, `CC0`/`CC BY`); every file under `docs/history/` is listed in a REF row and vice versa.
- **Modern manual-evidence slice**: the acceptance and open rights question are in `harden/` and `node tools/harden.mjs` passes; no bulk API collection and no restricted modern image or derivative sheet in `docs/history/`; plan-derived targets regenerate with `snapshot_targets.py --check` PASS; every frame has a sidecar with actual place, direction, browser-shown imagery date and copyright, and a visual review status; partial and rejected frames are replaced rather than measured around; derived values are labelled modern observations or named guesses for 1914; `ledger.py`, `build_history_sources.py --check` and the named tests pass; generated indexes are left to the main fold.
- **Rendering slice**: tsc; the domain's tests (`engineVoice`, `grass`, `tyreGrip`, …); build; `__oamaruQa.renderBreakdown()` before/after against the PLAN.md ceilings; views sheets for the eye (before/after); a software-GL run; the MOOD.md zone named; **no ceiling raised without a timing on a device**.

## Layer 2 — independent review

Before a slice is called done, the worker spawns a **fresh** agent child (`tools.agents`) with: the diff, the claims and their quoted proof lines, and the instruction — *try to prove this wrong; report faults only; edit nothing.* The child returns faults; the worker mends them or stops. The reviewer never edits and never sees the worker's reasoning, only the claims and the evidence. For Claude's slices the same layer applies with his tools. This layer exists because a worker grading his own homework is how errors ship; the standing rule in my own configuration is a child that tries to prove a result wrong, mine included.

## Layer 3 — Gilles's eye

Sheets marked `For the eye: nothing is measured on this sheet` are for the coordinator. An accepted look is **reported, not changed**, without his word. A PASS on a `front` sheet proves the table only, until the front-sheet tool measures what is drawn (LATER.md — the tool repair and the hotel mend are Claude's, not mine).

## Fail handling

Read the message; compare the file with the recipe character by character; mend what differs; rerun **only** the failed check. If it fails a second time: **STOP** — change nothing more, write the report with the command, the whole message and what was tried (handover/mistral-new-town/RULES.md). Never change a test, a limit or an expected number so that a check passes; never skip or delete a test; never show a FAIL sheet as a result; never write "done", "works" or "verified" for something not run.

## Testing policy for future work (Gilles, 30 Dec 2026)

- Do not restart or interrupt a running full suite; wait for its final summary.
- Batch source edits before testing. During iteration, run only the relevant focused/named tests; run the full suite once, immediately before commit.
- Documentation-only changes do not justify rerunning captures, builds or the full suite.
- Profile slow tests first. The main targets are the three C-026 tests (~90–97 seconds each) and the ~14-second traffic-visibility test.
- Reduce simulated durations or increase deterministic timesteps only where every existing assertion and scenario boundary remains covered. Validate any optimisation against the original test and expected deterministic fingerprints.
- Run independent test files in parallel with controlled concurrency. Keep browser/server tests serial or isolated when they share ports, previews, screenshots or other global state.
- Reuse one final build for the final captures and checks; avoid rebuilding after every documentation edit.
- Report slow tests and progress while the suite runs, but never infer success without the final pass/fail summary.
- Do not skip, weaken or delete tests merely to make the run faster. Record any optimisation and its coverage-equivalence evidence.

Interpreter lesson from C-121's final run: a test that spawns `python3` needs the same PATH as its parent. Plain `npm test` failed only `tests/seatedMan.test.mjs` with `ModuleNotFoundError: No module named 'PIL'`; the focused file passed 2/2 under `.vibe/env`, and Gilles chose the corrected `.vibe/env npm test`, which passed 775/775. This was an environment correction, not a test edit or an optimisation. The count rises from 774 to 775 because plain python3 stops the file during module evaluation and Node records one failed file, whereas the correct interpreter lets the same file register its two tests, both of which pass.
