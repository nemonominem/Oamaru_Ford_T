# PLAN_TONIGHT.md - Mon 14 Dec 2026, RERUN of the evening slice (Gilles: "Let's fix this now and rerun")

Rewritten 14 Dec ~21:50 NZ by the voice-fix thread, after the 21:16 run held the republish (runs/2026-12-14-pm.md). This replaces the morning plan for tonight. Run it when Gilles presses **Run now** with this routine's chat OPEN in the Claude desktop app (that is what lets the preview render at full speed; the 21:16 run saw ~1 fps because the chat was not open). If `browser.show()` still returns false, stop at once, write that in the run log and tell Gilles: do not try the gate at 1 fps.

Main = **d3b30f7** (PR #16 "Voices: period accents only, no novelty voices, warnings finish (C-099, C-100, C-101)" merged on 82e583d). Live is still **v1.9.4**.

Two phases, in this order. Phase 1 must finish (republish or not) before any Gemini prompt is sent, so the republished build never contains unverified Gemini work.

## Before anything
1. `git pull --rebase origin qa` (osascript git, as in the last run), read STATE.md and this file.
2. AI Studio GitHub panel: **Step 1 Pull**. Expect d3b30f7 or later; check that 82e583d is an ancestor and that `src/sim/voiceCasting.ts` exists in the workspace. On conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Open Claude PRs: expect none. If one is open, Gemini must not touch its files.
4. PENDING.md: P-1, P-2, P-3 are already in ISSUES.md on main as **C-099, C-100, C-101** (fixed-unverified). Empty the queue (keep the header) and log the mapping P-1=C-099, P-2=C-100, P-3=C-101 in the run log. No AI Studio manual edit needed.

## Phase 1: republish gate (dev preview, real input, real Mac voices, jump-to-scene)
Use `?qa=1&scenario=<id>` to start at the spot, real keyboard and mouse from the built-in browser, sim advanced in `stepSim(15)` chunks only where a scene needs time without input. Screenshot each visual item into the run log. Every item must pass; one failure = no republish.

Voices (tonight's fixes, the reason for the hold):
- **C-099 Arthur's voice**: real click on *Learn with Arthur*, ~40 s. `__oamaruQa.speechLog()`: every Mechanic line has a lang of en-GB, en-AU, en-NZ or en-IE (expected **Daniel en-GB** in the built-in browser; never Rishi en-IN). Then `scenario=passenger-captain-aboard`: Captain Pike's lines. Pass if neither uses en-IN, en-US or a novelty voice. Both on Daniel is expected on a Mac without extra voices; they must sound different (Pike slower and lower). Write each role's voice and lang in the run log.
- **C-099 street voices**: `scenario=kiwi-grudge-night`: every Constable, Dockworker and Gentleman line uses a period voice; **no "Wobble"** or other novelty voice anywhere in speechLog.
- **C-100 warnings finish**: same scenario, steer off the road onto the grass verge with real keys and stay there ~15 s. Each spoken verge or tussock warning is heard to the end (speechLog: no `preempted-by-interrupt` between two offroad lines; repeats show as skipped `category-cooldown`). Driving into something still cuts in at once.
- **C-101**: the Gentleman's grudge line, if heard, ends "...riding on your running boards!" (no "skewers").
- **C-089 / C-090 / C-085 / C-046** (passed on dev at 21:16; re-check only if cheap): no gunshot or lance; Criterion "boarders" line spoken; lines start within ~1 s of their subtitles; engine ducks under speech.

Blender work merged 14 Dec (Gilles asked that it is checked too):
- **U-035 rigged driver and Arthur with IK hands** (PR #13): `?qa=1&scenario=cockpit-hands`. Cockpit view and Chase view: hands on the rim at about 10 and 2 at centre; turn with real keys to **full lock left and full lock right**: both hands stay on the rim and turn with it (the lower hand may slide along the rim past ~75 degrees), no hand through the wheel, no floating gap. Screenshots: cockpit centre, cockpit full left, cockpit full right, chase centre, chase full left, chase full right. Also board Arthur (Learn with Arthur) and look at him in the passenger seat: seated, not floating.
- **Blender wheelbarrow** (PR #9): `?qa=1&scenario=wanbrow-wheelbarrow`: the new wheelbarrow model shows (wooden tray, spoked wheel, two handles), sits on the ground, no box primitive in its place. Screenshot.

The fixes waiting since 13 Dec (one look each):
- **U-025 + U-008**: orbit past the Criterion balconies: no sign or window flicker, railings on the side ends.
- **C-064**: night: Opera House windows white, other windows warm.
- **U-044**: no plain crate or barrel at the kerb outside Race.
- **C-067**: map labels readable.
- **C-091**: after republish, the published build is about 3 MB, not 12 MB.
- **C-073, C-035**: no visible regression.

Republish only if every item above passes. Then on the **published** build: one real-input drive of ~30 s from Free drive, and Learn with Arthur's first line spoken in a period voice; list in the run log each item seen there (the next Claude pass marks them verified in ISSUES.md). If anything fails: no republish, log it with the screenshot and the speechLog lines, and go on to Phase 2 anyway.

## Phase 2: real Gemini work (Gilles: "use the free Gemini credits, no need to forego them")
Run after Phase 1, one pass at a time, as SKILL.md §2e.4. Budget: about 45 Gemini minutes (capacity ~60; Phase 1 sends no prompts). After each pass that finishes clean (Gemini reports `npm run lint`, `npm run build` and `npm test` all pass): GitHub panel Step 1 Pull if offered, then **Step 2 Push** with message `v1.9.5 14 Dec pass N: <ids>`. Stop the phase at the first quota text, failed build or Error card, and push nothing from a failed pass. Every pass stays **fixed-unverified** until the 07:23 morning pass tests it with real input; no republish tonight after Phase 2.

Files Gemini must NOT edit in any pass tonight:
- Tuesday's C-092 sim-core files: `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/gameState.ts`, `src/sim/arthurTour.ts`, `src/qa/` (all), `src/sim/terrain.ts`.
- Blender files: `tools/assets/` (all, specs included tonight), `public/models/`, `src/sim/assetModels.ts`, `src/sim/driverRig.ts`, `src/sim/characterModels.ts`, `src/sim/modelTGeometry.ts`, `tests/assets.test.mjs`, `tests/driverRig.test.mjs`.
- PR #16's files: `src/sim/audio.ts`, `src/sim/voiceCasting.ts`, `src/sim/streetVoices.ts`, `tests/voiceCasting.test.mjs`, `tests/sim.test.mjs`.
- `package.json`, `AGENTS.md`, `HISTORY.md`. ISSUES.md and FIXES_AUDIT.md: edit only the rows and lines of the pass's own issue ids.

### Pass 1 (conservative, M, ~10 min): C-071 Errands tab lists all four errands
Prompt to send:
> Claude has pulled `main` into this workspace (it includes Claude's PRs up to #16). Please fix **C-071** (ISSUES.md, Details "C-071 - Errands tab hides three of the four errands"). In Pause > Map & Journal > Errands, show all four errands from `src/sim/errands.ts` as a list (name, pickup and dropoff place, best time if recorded, completed count) with a Start button on each; mark the current errand, and make Cancel then Start on another errand start that one (today `handleStartOrAdvanceErrand` in `src/App.tsx` keeps the index when the phase is idle). Keep Next Errand working. Edit only `src/components/WorkshopSheet.tsx`, the errand handlers in `src/App.tsx`, and `src/sim/errands.ts` only if a small exported helper is needed. Do not edit `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/gameState.ts`, `src/sim/arthurTour.ts`, `src/sim/terrain.ts`, anything in `src/qa/`, `src/sim/audio.ts`, `src/sim/streetVoices.ts`, `src/sim/voiceCasting.ts`, `tools/assets/`, `public/models/`, `src/sim/driverRig.ts`, `src/sim/characterModels.ts`, `src/sim/modelTGeometry.ts`, `src/sim/assetModels.ts`, `package.json`, `AGENTS.md`, `HISTORY.md` or any test file. Touch targets stay 44 px or larger on phones. Set the C-071 row in ISSUES.md to fixed-unverified with the files changed, and add one line under v1.9.5 in FIXES_AUDIT.md. When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself.

### Pass 2 (M-L, ~20 min): U-018 pause-sheet tabs by purpose
Prompt to send (only after pass 1 is pushed):
> Claude has pulled `main` (with your C-071 pass). Please do **U-018** (ISSUES.md, Details "U-018 - Pause-sheet tab structure"): restructure the pause sheet into five tabs, Journal / Driving / Recordings / World / Settings, exactly as the target table there, one job per tab, no control in two tabs and none lost. Notes for tonight: the Unity C# export no longer exists (removed 13 Dec), so About has version, credits and nothing else from the old list; the key guide moves to Driving as the table says; the main-menu Settings button (`src/App.tsx` ~408) opens the new Settings tab; five tabs must fit a 375 px phone width without horizontal scrolling (icon plus short label, icon only below a breakpoint). Keep every existing `data-testid`. Edit only `src/components/WorkshopSheet.tsx`, `src/App.tsx` (tab ids and the handlers that open a tab), and the docs `GAME_DESIGN.md`, `PLATFORM.md`, `QA.md` where they name the old tabs. Same do-not-edit list as pass 1. Set U-018 to fixed-unverified in ISSUES.md and add a FIXES_AUDIT.md line. When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself.

### Pass 3 (S, ~5 min, optional): C-054 part 1, carnival naming only
Send only if pass 2 is pushed and there is no quota text.
> Claude has pulled `main`. Please do **C-054 part 1** (ISSUES.md C-054 and APPLICATIONS.md A-001, approved by Gilles as HISTORY.md licence L-001): the Race is the council-permitted "Oamaru Motor Carnival, 1914". Name it so on the start screen's Race choice (`src/components/StartShieldModal.tsx`: keep the button label "Race" and `data-testid="start-race"`, add the carnival name as its subtitle), in the pause sheet's Race switcher and confirm text (`src/components/WorkshopSheet.tsx`), and on the race standing in `src/components/InstrumentPill.tsx` if a short label fits. If the standings text lives only in `src/components/OamaruViewport.tsx`, leave it and say so: that file is off limits tonight. Closure notices, constables at the barricades and bunting are part 2, not tonight (they need the traffic and world files). Same do-not-edit list as pass 1. In ISSUES.md mark C-054 "partial: part 1 naming fixed-unverified; part 2 notices, constables, bunting open". When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself.

### Pass 4 (M, ~10 min, optional): C-060 period building colours
Send only if pass 3 is pushed, there is no quota text and the day's Gemini minutes are under ~35.
> Claude has pulled `main`. Please do **C-060** (ISSUES.md, APPLICATIONS.md A-010, HISTORY.md H-031): building colours for 1914 Oamaru: pale whitestone and cream or fawn render on walls, **dark red and dark green joinery** (doors, window frames, shopfront timber, veranda posts and fascias), bare corrugated or red-oxide iron roofs. Change colour values only, in `src/sim/oamaruWorld.ts` and `src/sim/textures.ts`: no geometry, no new meshes, no lighting or post-processing. Keep the weathering (mortar grain, soot streaks, damp plinths, painted wall ads) and the open doorways and windows: no overclean facades (AGENTS.md 3.2). Do not change the Opera House or the Criterion signage colours. Same do-not-edit list as pass 1. Set C-060 to fixed-unverified with the files changed and add a FIXES_AUDIT.md line. When this pass builds cleanly (npm run lint, npm run build, npm test), stop and say so; Claude pushes it to GitHub. Do not try to push yourself.

Left out on purpose: C-036 snow frequency (needs a sourced climate figure in HISTORY.md first), C-065 memorial and U-032 bollards (need `terrain.ts` or `oamaruTraffic.ts`), U-021, C-047, C-052 and U-027 (need `OamaruViewport.tsx`), U-019 cats and U-047 sheep (Blender rollout), U-041 interiors (L, not tonight).

## After the run
Write `runs/2026-12-14-pm2.md` (Phase 1 table with voices and screenshots, republish yes/no with reason, prompts sent verbatim, Gemini minutes per pass, push hashes), update STATE.md, rebuild and republish the dashboard, commit and push `qa`, send Gilles the short summary. The 07:23 morning pass on Tue 15 tests every Gemini pass from tonight with real input before C-092 starts.
