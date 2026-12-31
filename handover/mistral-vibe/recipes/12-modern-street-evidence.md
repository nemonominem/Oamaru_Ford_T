# Recipe 12 — manual modern-street evidence for footpaths and openings

**Status: METHOD ACCEPTED BY GILLES 30 Dec 2026; AWAITING MANUAL CAPTURES — not tried.** The acceptance and the unresolved rights question are recorded in `harden/modern-street-snapshots.json`, which `node tools/harden.mjs` prints and the project dashboard reads from `main`. **No bulk API downloading is approved.** The earlier 37-image API batch (38 image loads) is excluded from measurement and commit candidates; its retention or deletion awaits Gilles's separate word.

**Goal.** Collect ordinary interactive Street View snapshots as **modern** evidence for footpath widths and openings. Modern widths are a named-guess basis for 1914, never verified historical facts. Images stay in local project files, not `docs/history/` or any public image folder.

**Rights and scope rules (binding):**
1. Read the acceptance and open guess in `harden/modern-street-snapshots.json` before collecting anything. A free pricing cap is not a rights grant.
2. Use manual, interactive capture only, one view at a time. No scraping, pre-fetching, bulk download, automated panorama collection or API batch.
3. Do not commit modern photographs that are not ours, photographs of living people, contact sheets made from them, or derived metadata tables to the public repository. The whole local `handover/photos/` directory is ignored by `.gitignore`; keep it that way and check `git status --porcelain` plus `git diff --cached --name-status` before committing. `tools/measure/README.md` requires protected pictures to stay outside the repo and be fetched locally by whoever measures again.
4. Every derived width or opening is labelled **modern observation** or **named guess for 1914**, with its margin and source. Written historical sources outrank modern appearance.
5. Stop if Gilles withdraws the acceptance, if the terms review settles against the use, or if a capture would publish restricted material.

**Files you may change:** local `handover/photos/manual-street-YYYY-MM-DD/` evidence and sidecars; `entries/` rows; `harden/modern-street-snapshots.json`; the recipe and target note; `changes/C-NNN-*.md`. Game tables change only in a separately approved slice.

## Lines

1. Read `harden/modern-street-snapshots.json`, this recipe and REF-100 (`docs/history/streets/modern-snapshot-targets-2026.md`). Run `.vibe/env python3 tools/measure/snapshot_targets.py --check docs/history/streets/modern-snapshot-targets-2026.md`; it must print `snapshot targets check PASS`.
2. Capture the **16 core views first** (eight forward/reverse pairs), then the **16 junction and cross-street views**, using the requested WGS84 coordinates and true headings in REF-100. Open the coordinates in interactive Google Maps, drop the pegman, and rotate to the named street. The pegman may snap; record the actual place rather than assuming the requested point.
3. Frame both kerbs and both footpaths where present. Do not stage or alter the scene. If a vehicle, crowd, wall or interior prevents measurement, mark the frame partial or rejected and capture a different direction or nearby plan target instead of measuring around the obstruction.
4. Save each image under local `handover/photos/manual-street-YYYY-MM-DD/` with a sidecar JSON: view ID, filename, actual place and direction, browser-shown imagery date and copyright word-for-word, obstructions, and review status. No API key or bulk metadata dump is stored.
5. Inspect **every** frame with the file reader and labelled contact sheets. Record `usable`, `usable_with_caveats`, `partial` or `rejected` and the reason in the sidecar. A successful HTTP request or a real JPEG is not evidence of usefulness.
6. Measure only usable frames, following `STANDARDS.md`: one table per street and side, source image and imagery date, method, margin, and overlay or geometric check where the photograph allows it. If perspective or occlusion prevents a defensible number, write **named guess** and ask Gilles; never bend a number to fit.
7. Assess openings from the junction pairs. Modern paint, kerbs and traffic islands are modern evidence only; do not infer a 1914 opening from them without a written source or an explicitly labelled inference.
8. Record new evidence through `entries/` (a `project files:` REF row for restricted images, never a `docs/history/` image), update the harden guess when evidence settles it, and run `.vibe/env python3 tools/ledger.py`, `.vibe/env python3 tools/build_history_sources.py --check`, `node tools/harden.mjs`, the target-generator check and the named tests. `HISTORY_INDEX.md`, `HISTORY_SOURCES.json` and `FIXES_AUDIT.md` are rebuilt only by their folds on `main`, never hand-edited in a pull request.
9. Obtain an independent read-only review before calling the evidence slice done; then report to Gilles for his eye and merging decision.

**Proof of the method setup (not of captured evidence):** `.vibe/env python3 tools/measure/snapshot_targets.py --check docs/history/streets/modern-snapshot-targets-2026.md` printed `snapshot targets check PASS: 32 views; plan-only coordinates and headings`, and `npx tsx --test tests/townPlan.test.mjs` printed `ℹ tests 9 / ℹ pass 9 / ℹ fail 0`. No manual capture has yet been taken, so no width or opening is claimed.
