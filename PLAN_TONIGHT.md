# PLAN_TONIGHT.md - Sun 13 Dec 2026, evening Gemini slice (21:16 NZ)

Written by the morning pass, 13 Dec ~08:20 NZ. **Update 13 Dec ~09:00 NZ: Gilles merged PR #3 and PR #4; main = 414cd63 (dee4376 + #3 + #4). No Claude PRs are open, so every file is free tonight. Step 1 Pull in AI Studio before pass 1 is essential: without it Gemini works on a workspace missing #3 and #4 and its push would clash.**

**Update 13 Dec ~17:55 NZ (playtest fixes thread): Claude PR #5 (Gilles's 13 Dec playtest, 12 fixes) touches `src/sim/oamaruWorld.ts`, `src/sim/terrain.ts`, `src/sim/oamaruTraffic.ts`, `src/components/OamaruViewport.tsx`, `src/sim/controlSchemes.ts`, `src/components/WorkshopSheet.tsx` and ISSUES.md (new rows U-040 to U-052). It is meant to be merged before 21:16. If it is merged: Pull first, then all files are free and pass 1 below adds U-008. If it is still open: hold pass 1 (oamaruWorld.ts) and run only C-073 and C-046.**

## Pass 1 addition: U-008 balcony railings (S), same balustrade code as U-025
- Gilles 13 Dec: "Still no fix to the missing railings". Add railings to the two open side ends of every first-floor balcony (U-008 row and Details), in the same facade pass as U-025 so the balustrade offsets are set once. File: `src/sim/oamaruWorld.ts`.

## Further small passes from the 13 Dec playtest (after pass 1, each alone)
- **U-035** driver hands on the wheel (M): grip the rim at about 10 and 2, sleeves leading back to the body. Files: `src/sim/characterModels.ts`, `src/sim/modelTGeometry.ts` (steering wheel section).
- **U-044** plain crate and barrel at the kerb (S): find where the untextured crate and barrel come from (likely the race blockade wings outside Race) and give them the textured crate/cask kit or hide them outside Race. File: `src/sim/oamaruTraffic.ts`.
- Not tonight (L/M, scheduled later): U-041 shop interiors behind open doors, U-047 Baa-bara legs, U-051 car sinking into a facade (needs a repro first).

## Before pass 1
1. In AI Studio's GitHub panel, Step 1 Pull (SKILL §2e.4), so anything Gilles merged today is in the workspace.
2. Check which Claude PRs are still open (github.com/nemonominem/Oamaru_Ford_T/pulls). Gemini must not touch the files of an open one:
   - **PR #3** fix/demo-drive-cart-collision (demo-lap traffic): `src/sim/arthurTour.ts`, `src/components/OamaruViewport.tsx`.
   - **PR #4** fix/minimap-touch-targets (C-068): `src/components/MinimapOverlay.tsx`, `tests/smoke.mjs`.
   If a PR was merged during the day, its files are free again and the bookkeeping lines below apply.

## Pass 1 (conservative, expected well within the day's credit): U-025 flicker (P1, M)
- Issue: U-025 (row and Details). Files: `src/sim/oamaruWorld.ts` (sign boxes vs round columns; window glass, frame, sill, lintel and balustrade offsets from the wall), `src/sim/textures.ts` only if needed.
- Constraint: keep the fix in the facade geometry; change the camera near/far planes only if the geometry fix cannot work alone, and say so.
- Acceptance as in U-025 Details; a check that fails before the fix (e.g. a geometry audit: no sign box intersects a column, every facade detail at least the depth step proud of the wall at 250 m).
- Bookkeeping in the same pass (ISSUES.md, FIXES_AUDIT.md):
  - C-085: append "Claude 13 Dec am, dee4376: silent path verified with a real click, full lap: 16/16 lines in order, 0 queue-expired, all subtitles shown; spoken path still to check with real voices." Status stays fixed-unverified.
  - New **C-087** (BUG, P2): "Arthur's demo lap bumps into traffic: contacts at Harbour St x 75, Wanbrow climb x 96 z 138 and Thames St x -103 z -83 (Claude 12-13 Dec)". Status: fixed-unverified (Claude PR #3, merged 13 Dec; 2 light contacts left, max 0.17).
  - C-068: fixed-unverified (Claude PR #4, merged 13 Dec).
- New version: v1.9.5 bump only if U-025 lands; one FIXES_AUDIT block.
- End the prompt with: "When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself."
- Claude pushes: `v1.9.5 2026-12-13 pass 1: U-025 C-085 C-087 C-068` (drop ids that did not change).

## Small optional passes (each alone, each pushed before the next; stop at any quota text)
2. **C-073** (DOC, S): IDEAS.md errand name (Cape Wanbrow Lookout Run) and the version lines in IDEAS.md and TOUCHES.md. Files: IDEAS.md, TOUCHES.md.
3. **C-064** (VIS, S): Opera House windows electric-white at night, all other windows and lamps warm gas light. File: `src/sim/oamaruWorld.ts` (free again once pass 1 is pushed).
4. **C-046** (AUDIO, S): give Mechanic Arthur and Captain Pike different voices and duck the engine bed under speech. File: `src/sim/audio.ts` only; keep C-085's pacing and getTourSpeechBridgeStatus() unchanged; npm test must stay green.
5. **C-035** (HIST, S): solar noon for NZ Mean Time (~12.1 h) in `src/sim/climate.ts` (and the Unity export text only if trivial), HISTORY.md note with source.

Also possible now that #3 and #4 are merged: C-067 (circuit-map labels, MinimapOverlay.tsx, S) as pass 6. Leave Arthur's tour code (arthurTour.ts) alone tonight; the spoken C-085 check comes first.

## After the passes
- Republish only after real-input verification on the dev preview (§2e.5). C-085 spoken path is the most useful real-voice check tonight: Learn with Arthur, no input, ~60 s with sound: no line dropped, each spoken line starts within ~1 s of its subtitle.
