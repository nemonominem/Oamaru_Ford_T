# Recipe 15 — existing-deviation audit before layout or visual work

Status: **draft rev. 2, lines 1–13 complete for the read-only audit 30 Dec 2026; post-mend checks and independent reviews are clean within their stated scope; Gilles’s C-253 ruling selects targeted research only, with no physical layout-fix slice authorised**. Goal: find and classify what is already different from the sourced 1914 town before any layout or visual slice moves, removes or redraws it. This is a read-only game-code audit: no implementation, no new downloads and no bulk Street View collection.

Gilles confirmed the cross-plan order on 30 Dec 2026: **existing-deviation audit → LiDAR elevation baseline and 2021→1914 correction register → town-layout correction → layout-dependent visual work**. Recipe 16 owns the elevation gate; no first layout-fix slice starts before that baseline and Gilles's decision. Remaining C-121 may run only as a narrow independent exception after his acceptance of part 1. `plans/visuals/OVERHAUL.md` is not the master plan.

## Files you may change

- `sheets/cross-plan-audit/` — local, ignored measurements, captures, register and report; no external photograph or video frame enters the repository.
- `handover/mistral-vibe/recipes/15-existing-deviation-audit.md` — this recipe's tried status and lessons.
- `entries/C-121-harbour-water-part-1.md` — the planning record's audit status; `entries/C-253-ref-104-research-gate-rulings.md` — Gilles's six gate rulings.
- `plans/town-layout/PLAN.md` and `changes/C-253-ref-104-research-gate-rulings.md` — only to record those rulings and the research-only next slice; no implementation.
- New `entries/*.md` rows only for a sourced finding, checked with `tools/ledger.py`; never edit generated indexes.
- An existing `harden/*.json` file only to register a newly found guess with a unique thing/guess name, what would settle it and what was searched; run `node tools/harden.mjs`.
- No file under `src/`, no test, no `tools/measure/*.json`, no `tools/visual/budget-baseline.json`, no generated ledger or changelog file.

## Classification

- **Confirmed error**: a dated or otherwise governing source and a measurement show the current table or drawn world outside its margin. Name both sides and the delta.
- **Accepted departure**: Gilles explicitly accepted the difference or licence in a record. Name that record; do not relabel an error as accepted.
- **Registered open guess**: no governing data exists and the guess already has a unique `harden/` or measure record with what would settle it and what was searched.
- **Evidence insufficient** is a temporary hold, not a fourth final classification: measure and search first; never invent a replacement or silently turn the difference into a guess.

## Numbered lines

1. Read the four governing plans, `ISSUES.md`, all current `changes/` and fitting `entries/` notes, and the relevant `harden/` records. Print their line counts and the corpus counts. **Must print:** the four plan paths and the notes actually read; no plan is treated as master by its own claim alone.
2. Write `sheets/cross-plan-audit/register.md` with one row per candidate difference: evidence, current owner table/mesh, measured delta, classification, and the exact later decision or fix slice. **Must print:** the register path and the four classification names.
3. Inspect both panels of `sheets/3a-2-widths/after-1911/above-bridge.jpg` at native resolution with `.vibe/env python3` and PIL/numpy, not coordinates eyeballed from a downscaled file-reader image. Print image size/mode and panel bounds. **Must print:** actual numeric image metadata; if the file is absent, STOP.
4. Trace every above-bridge difference to `src/sim/townPlan.ts` and its derived road/footpath/building tables. Measure current and sourced positions in plan or world metres and print row ids and deltas. **Must print:** a table of owned rows and numeric deltas, or `evidence insufficient` with the missing source; do not move anything.
5. Capture the matching current `?town=1911` view with the existing visual tools and the same camera as the held sheet, if that camera can be reproduced. Print the command, output path and any page errors. **Must print:** a usable same-camera BEFORE capture or a named reason the camera cannot yet be reproduced; never invent a camera to force a comparison.
6. Locate the round dark ground cover Gilles called a wrong “manhole”: search the owning tables/meshes and inspect the live scene read-only. Print file, table row or mesh name and place. **Must print:** an owning reference, or `owner not found` as a stop message; do not remove or redraw it.
7. Search `HISTORY.md`, fitting `entries/`, `MOOD.md` and held dated references for 1914 ground covers, manholes, drains and street furniture. Print finding/reference ids and dates. **Must print:** dated evidence with ids, or `no dated 1914 evidence found`; without evidence the ground cover stays untouched and the question goes to Gilles.
8. Audit the other recorded conflicts: harbour live-versus-waiting status, 71 % fronts, Empire Hotel place, memorial scale record, crossing 29 m versus 41 m, bank corner angle, H-177 near-connections, stale C-066 coordinates, Star & Garter lettering, and any view-blocking addition. Print one classified row per item with exact references. **Must print:** counts by classification and every unresolved item named; no silent resolution.
9. Record rights/evidence blockers and decisions only Gilles can settle: Street View terms and excluded batch, modern-video licences, LiDAR's 2021-versus-1914 limit, harbour-plan rights, true-scale lap, Arthur lines, Finch name, hill heights and harbour shape. **Must print:** the blocker/gate list; no collection or implementation follows from an unresolved right.
10. If any entry, harden record or change note changed, run only its documentation checks: `.vibe/env python3 tools/ledger.py`, `.vibe/env python3 tools/build_history_sources.py --check`, `node tools/harden.mjs`, and `node tools/changelog.mjs` when a change note exists. **Must print:** `N entries fit`, `N findings and M references, no faults`, the harden counts, and no changelog error. Documentation-only changes do not trigger builds, captures or the full suite.
11. Write `sheets/cross-plan-audit/report.md` in the report form below and inspect every evidence sheet with the file reader, describing what is actually visible. **Must print:** the report path and every sheet path; a look never overrides a failed or missing measurement.
12. Spawn a fresh read-only reviewer child with the register, report, claims and quoted command output; instruct it to try to prove them wrong and edit nothing. **Must print:** its faults or explicit clean review. Mend supported faults or stop; never delegate the final claim.
13. Show Gilles the confirmed-error candidates, accepted departures, registered guesses and evidence holds, then complete recipe 16's elevation baseline and correction register. Ask him to accept that baseline and confirm the first layout-fix slice. **Must print:** his recorded baseline acceptance and slice decision before any `src/` edit.

## Report form

Copy `handover/mistral-new-town/RULES.md`'s report form, fill every line, write it to `sheets/cross-plan-audit/report.md` and show it:

```
Step:
Branch and last commit:
Lines done (numbers):
Lines not done, and why:
Checks: command | last line printed (quoted) | PASS or FAIL
Files changed (output of: git diff --stat origin/main):
Sheets for Gilles (path | first line on the sheet):
Guesses in this step:
Still different from the reference:
Seen on the way, not changed:
Stopped at (line, message), or "finished":
```
