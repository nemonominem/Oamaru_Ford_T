# PLAN_TONIGHT.md - Mon 14 Dec 2026, evening Gemini slice (21:16 NZ)

Written by the morning pass, 14 Dec ~07:50 NZ. main = **3b6daf8** (Gemini v1.9.5 + Claude PR #10 C-091, #11 C-090/C-016, #12 C-089). Live is still **v1.9.4**.

## Before anything
1. In AI Studio's GitHub panel, Step 1 Pull (SKILL §2e.4). Expect 3b6daf8 or later; check that 743f9bf is an ancestor.
2. Open Claude PRs: only **#9** (Blender asset pipeline trial, held for Gilles). Gemini must not touch its files: `tools/assets/`, `public/models/`, `src/sim/assetModels.ts`, `tests/assets.test.mjs`, `package.json`, and the wheelbarrow code in `src/sim/oamaruWorld.ts`.

## Main job tonight: republish gate (most valuable)
Eleven fixes on main are unverified because live is v1.9.4. On the Mac dev preview, with real input and real voices (jump-to-scene, not full laps):
- **C-089**: `?qa=1&scenario=kiwi-grudge-night`, drive a few seconds: a street shout is spoken (no gunshot, no lance), then stop by Constable Finch: clear line spoken, notice "Town grudge cleared by Constable Finch...".
- **C-090**: Learn with Arthur, no input, ~40 s: Criterion line spoken ("Mind the boarders stepping out of the Criterion Hotel..."), bagpiper line still on time.
- **C-085 / C-046**: in the same tour, each spoken line starts within ~1 s of its subtitle; Arthur and Captain Pike sound different; engine ducks under speech.
- **U-035** hands on wheel (cockpit, steer), **U-025 + U-008** (orbit past the Criterion balconies: no flicker, railings on the side ends), **C-064** (night: Opera House windows white, the rest warm), **U-044** (no plain crate/barrel at the kerb outside Race), **C-067** (map labels).
- **C-091**: the published build should be about 3 MB, not 12 MB.
If all pass: republish, then record "verified" for what was seen on the published build. If one fails: do not republish; log it in runs/2026-12-14-pm.md.

## Optional Gemini pass (only after the gate, one pass, stop at any quota text)
- **U-047 Baa-bara's legs** (M): `src/sim/characterModels.ts`, sheep rig only (tapered legs, hock bend, hooves set into the fleece; walk cycle check). A test that fails before the fix if practical (e.g. legs meet the body with no gap).
- Bump v1.9.6 only if it lands; one FIXES_AUDIT block; ISSUES U-047 fixed-unverified.

## Files Gemini must NOT edit tonight (Tue 15 morning pass codes C-092 DOM-free sim core there)
`src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/gameState.ts`, `src/sim/arthurTour.ts`, `src/qa/`, plus PR #9's files above. ISSUES.md and FIXES_AUDIT.md: append only.

## Not tonight
U-041 interiors (L), U-051 car into facade (needs Gilles's repro), C-044 reference shots (Tue 15, Claude).

End the Gemini prompt with: "When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself."
