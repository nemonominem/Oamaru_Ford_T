
**PROPOSED re-dating of overdue items (coordinator proposal 19 Dec 00:45 NZ, NOT Gilles's decision; the 15:16 Work pass owns checking and planning (Gilles 19 Dec 00:46 NZ): it reviews this, dates every overdue item in SCHEDULE.md on qa and records it in its run log; the 09:16 Duet pass only builds, and copies SCHEDULE.md into the ISSUES.md Schedule by its next docs PR without re-planning):**
- U-051 car inside a wall, U-055 sideways slide, C-014 slide speed, C-015 rain/snow grip: folded into the C-098 Rapier vs Jolt bake-off, Tue 22 Dec (Duet pass).
- C-026 railway part 2 (level crossing): next Duet item after the bake-off.
- C-043 input replays, C-033 recording frame rate, C-044 reference shots: evening Gemini slice, only where the files are Gemini-safe (not engine, QA or visual-overhaul files); the 15:16 pass checks each before it goes into PLAN_TONIGHT.md.
- U-019 cats and the Blender Model T parts 1-3: wait for the Touring research.
- C-092 part 2 and C-093 parts 1-2: not covered by this proposal; the 15:16 pass dates them.

# PLAN_TONIGHT.md - Sat 19 Dec 2026 evening Mac run (21:16 NZ) - DRAFT

DRAFT written Sat 19 Dec ~09:50 NZ by the 09:16 Duet pass (cloud channel thread; the routine has no add_repo; runs/2026-12-19-am.md). The 15:16 Work pass on the Mac checks each item (premise, files, volume; PIPELINE rule 7), dates the overdue items above in SCHEDULE.md, and finalises this file. Replaces the Fri 18 plan.

Main at the time of writing = **1e0c279** (PR #42 U-031 harbour plunge merged during the morning). If PR #44 C-122 has merged by 15:16, main is its merge commit: use the main SHA you see after Step 1 Pull in each prompt. Live = **2798b4e v1.9.5**, so main is ahead (U-053, C-123, C-125, U-057, U-031 and maybe C-122): the 21:16 run republishes once before pass 1, then after each clean, pushed Gemini pass (no gate, Gilles 15 Dec 23:21).

Open PRs at the time of writing:
- **#44 C-122 Thames St veranda shopfronts with fascia signs** (this pass, https://github.com/nemonominem/Oamaru_Ford_T/pull/44). Status in runs/2026-12-19-am.md (end). Files: `src/sim/shopfrontPlan.ts`, `src/sim/render/shopfronts.ts`, `src/sim/render/palette.ts`, `src/sim/render/materialLibrary.ts`, `src/sim/oamaruWorld.ts`, `tests/shopfronts.test.mjs`, `package.json`, C-122 row in `ISSUES.md`, one line in `FIXES_AUDIT.md`. 15:16 drift check (OVERHAUL §6): no colour literal or Mesh*Material outside `src/sim/render/`, draw calls on Thames St within +5% of the baseline (refshots budget in the CI log), files inside C-122's row.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, `src/sim/pedestrianContact.ts`, `src/sim/passengers.ts`, `src/sim/carFootprint.ts`, `src/sim/propColliders.ts`, `src/sim/harbourPlunge.ts`, `src/components/HarbourGameOverCard.tsx`, `src/sim/shopfrontPlan.ts`, `src/qa/*`, `tests/*`, `package.json`, `.github/workflows/ci.yml`, `QA.md`.
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, the Schedule section of `ISSUES.md`, the C-116, C-122, C-123 and U-031 rows and Details in `ISSUES.md`, `src/help/topics/oamaru-1914.md`. In `ISSUES.md` and `FIXES_AUDIT.md` only new lines appended by the pass.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 1e0c279 or later. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. PENDING.md: P-1 to P-3 and P-5 to P-7 are Claude items (HISTORY.md, C-098, the visual critic, U-031 row), not Gemini. P-4 becomes Gemini pass 1 below.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real voices and real keys)
1. **C-122 shopfronts (if #44 merged and republished):** `?qa=1&scenario=criterion-wall`, 14 Feb 13:00 sunny, drive north up Thames St at ~10 mph. Nine shops with verandas: fascia names readable from the road on both sides (M'Diarmid's, Boot Manufacturer, on the east side opposite the Post Office), signwriting gilt or cream on dark green or red, stone the same cream as the C-116 block. Steer gently into one veranda post at ~5 mph: the car stops or bounces, no pass-through, no impact line about a horse or a dock. Then 19:00: verandas throw shade on the footpath, no fascia glowing. Screenshot each.
2. **U-031 harbour plunge (live after the first republish):** `?qa=1&scenario=wharf-edge`, drive off the wharf end at ~10 mph: the car tips over the lip, splashes, sinks nose first, Game over card. Screenshot.
3. **Voices (carried, pane VISIBLE):** `kiwi-grudge-standstill`, drive past people at ~10 mph: grudge shouts spoken and subtitled, varied, never the same line twice running, no weapons (C-089/C-101). On grass, a verge warning spoken to the end (C-100). C-124: no speeding line names a figure or a by-law, no "registration", no "mate".
4. **Possible false skid line** (carried): `?qa=1&scenario=north-edge-fence`, hold W against the fence 5 s; is "Steady on! You're skidding sideways..." spoken at 0 mph? Screenshot.
5. With a hidden pane, log 1-4 as not run. Anything wrong: screenshot in the run log; the next Claude pass files it.

## Gemini workload (first pass conservative, then small passes, each pushable alone)
Every prompt opens: "Pull main first; the workspace must be at main <sha>. Do not edit these files: <the list above, verbatim>." and ends: "Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

1. **Pass 1 (S): C-126 impact lines that name things which may not be there (PENDING P-4).** Files: `src/sim/streetVoices.ts`, `ISSUES.md` (new C-126 row only, after the last row), `FIXES_AUDIT.md`. Prompt body: "Add an ISSUES.md row: C-126 | 2026-12-19 | CONTENT | P3 | Impact and speeding lines name things that may not be there: at the north paddock fence a 'Dockworker' spoke of 'the bay mare', and a speeding line says 'This is Harbour Street' anywhere in town | fixed-unverified | S, Gemini; PENDING P-4 (15:16 18 Dec). In src/sim/streetVoices.ts SCOLDING_LINES, reword only these: the impact lines that mention 'the bay mare' and 'that iron lamp-post', and the speeding line that names 'Harbour Street', so that none names a street, animal or object that may not be near the car (speak of 'the street', 'the town', 'someone', 'the stonework'). Then grow the impact and speeding pools to 8 entries each by adding new lines, not by copying. Rules: same speaker roles as now (Constable, Dockworker, Gentleman, Lady), 1914 vocabulary, dry British and Otago humour, no figures, by-laws, registrations or proper names, no modern slang, no 'mate', no weapons or threats of harm. Change no function, export, type or entry order of the existing entries. Add a FIXES_AUDIT.md line under v1.9.5: 'C-126 impact and speeding lines no longer name a place or animal that may be absent'."
2. **Pass 2 (S, docs): KeyF in AGENTS.md and PLATFORM.md.** Files: `AGENTS.md`, `PLATFORM.md`. "src/App.tsx binds no KeyF any more; quality is set in the pause sheet Settings tab (C-022), and src/help/topics/controls-reference.md already says so. In AGENTS.md §3 point 5 and anywhere in PLATFORM.md that lists KeyF as the Quality toggle, reword to say quality is chosen in Settings. Read src/App.tsx first to confirm no KeyF handler exists; if one does, change nothing and say so. Change no other line."
3. **Pass 3 (S): five-line pools to seven.** Files: `src/sim/streetVoices.ts`, `FIXES_AUDIT.md`. "In src/sim/streetVoices.ts, grow every SCOLDING_LINES pool to 7 entries (skid, speedTrap, kiwiGrudge and kiwiGrudgeRemembered have 5 now; offroad, hornSpam, livestock, piperHit, grudgeShout, kiwiCleared and beerBarrel have 6), by adding new lines, same rules as pass 1 (same roles, 1914 vocabulary, no figures, by-laws, registrations, proper names or weapons; Oamaru is a dry town (HISTORY.md H-010): beer lines are about the brewery's export casks, never a pub). Only add entries; skip the impact and speeding pools (pass 1 did them). Extend the v1.9.5 'TOUCHES Varied lines: street voice pools' FIXES_AUDIT line."

The 15:16 pass may add passes from the overdue list above where the files are Gemini-safe (C-043, C-033 and C-044 are not: they touch the viewport, CI or `src/qa/*`). If the quota is left after the last pass, stop: nothing outside this plan (SKILL §2e.4).

## Research slice (Mac, if time; carried)
Still open: an Oamaru speed by-law text or figure (P-3), shop hours on a 1914 Saturday and the Thursday half-holiday (H-028), Post Office clock quarters and night silence (P-1). New for C-122: any 1914 photo or advertisement placing an H-062 trader on Thames St (only M'Diarmid's is placed); a find moves that shop to its sourced side and block.
