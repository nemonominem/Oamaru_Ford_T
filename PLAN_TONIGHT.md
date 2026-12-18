Finalised 15:16 18 Dec 2026 (Work pass, Mac; runs/2026-12-18-1516.md)

**PROPOSED re-dating of overdue items (coordinator proposal 19 Dec 00:45 NZ, NOT Gilles's decision; the 15:16 Work pass owns checking and planning (Gilles 19 Dec 00:46 NZ): it reviews this, dates every overdue item in SCHEDULE.md on qa and records it in its run log; the 09:16 Duet pass only builds, and copies SCHEDULE.md into the ISSUES.md Schedule by its next docs PR without re-planning):**
- U-051 car inside a wall, U-055 sideways slide, C-014 slide speed, C-015 rain/snow grip: folded into the C-098 Rapier vs Jolt bake-off, Tue 22 Dec (Duet pass).
- C-026 railway part 2 (level crossing): next Duet item after the bake-off.
- C-043 input replays, C-033 recording frame rate, C-044 reference shots: evening Gemini slice, only where the files are Gemini-safe (not engine, QA or visual-overhaul files); the 15:16 pass checks each before it goes into PLAN_TONIGHT.md.
- U-019 cats and the Blender Model T parts 1-3: wait for the Touring research.
- C-092 part 2 and C-093 parts 1-2: not covered by this proposal; the 15:16 pass dates them.

# PLAN_TONIGHT.md - Fri 18 Dec 2026 evening Mac run (21:16 NZ) - FINAL

**15:16 check (PIPELINE rule 7), against main 1ebfafe (CI green, 21:12Z 17 Dec):**
- No drift flag on #37 or #38 (OVERHAUL §6): files inside C-116's row, no colour literal or Mesh*Material outside `src/sim/render/`, no new light or pass, draw calls at the baseline. No “return to plan” note for Duet.
- Pass 1 premise holds: `streetVoices.ts` on main still has “Eighteen miles an hour” (l.171), “Oamaru borough speed limit” (l.287), “registration” / “your number” (l.309-367) and “mate”/“mates” (l.153, l.335). Note for the prompt: today's research found NO Oamaru by-law figure (PENDING P-3), so the speeding line must still name no number tonight.
- Pass 2 premise holds: offroad, hornSpam, livestock, piperHit, grudgeShout, kiwiCleared and beerBarrel each have exactly 4 entries on main.
- Passes 3-5: `src/help/topics/controls-reference.md`, `src/help/topics/world.md`, `src/sim/errands.ts` and TOUCHES.md “Still fixed (for Claude)” (l.12, errands entry l.16) all exist on main. Premises hold.
- File overlap: none of the five passes' files is in PR #36 (FIXES_AUDIT.md, ISSUES.md, QA.md, package.json, OamaruViewport.tsx, src/qa/carIntrusionAudit.ts, carFootprint.ts, oamaruTraffic.ts, passengers.ts, pedestrianContact.ts, physics.ts, propColliders.ts, terrain.ts, tests/carKeepOut.test.mjs, tests/smoke.mjs), except the shared append files FIXES_AUDIT.md and ISSUES.md. Merge #36 first (as queued), then Step 1 Pull, so Gemini's appends land after #36's lines; if #36 is still open when pass 1 starts, Gemini adds only its own new lines there and touches no C-123 text. Added `src/qa/carIntrusionAudit.ts` explicitly below.
- Volume: 5 small passes, unchanged. No history-text or sign pass added: today's research verified no new HISTORY.md row yet (P-3 needs the HISTORY.md write first, which Gemini may not do).
- Live check at 15:16 (pane hidden): loads, v1.9.5, 0 console errors. Voice checks inconclusive again (see check 2).


**MERGE FIRST (queued 18 Dec 13:00 NZ, Gilles approved on the card): PR #36 C-123 "nothing stands, parks or pokes inside the player's car"** (branch claude/c123-car-keep-out, head c0e37e9, CI green). Main has moved to 1ebfafe since the PR was cut (base 2caee42): update the branch, re-run CI, then merge it before any other PR under AUTO-MERGE (lease free).

DRAFT written Fri 18 Dec ~09:45 NZ by the 09:16 Duet pass (cloud channel thread; the routine has no add_repo; runs/2026-12-18-am.md). The 15:16 Work pass on the Mac checks each Gemini item (premise, files, volume; PIPELINE rule 7) and finalises this file. Replaces the Thu 17 plan.

Main at the time of writing = **1ebfafe** (PR #37 C-116 part 2a merged 09:45 NZ, main 7a03809, then PR #38 C-116 part 2b merged ~10:05 NZ; CI green on both). Live = **2caee42 v1.9.5**, so main is ahead: the 21:16 run republishes once before pass 1, then after each clean, pushed Gemini pass as usual (no gate, Gilles 15 Dec 23:21). Use the main SHA you see after Step 1 Pull in each prompt.

Open PRs at the time of writing:
- **#37 C-116 part 2a** road surface tokens: MERGED (main 7a03809). Thames road now fawn in the CI shots (mean road pixel about 180,175,163 against 210,208,200 before), stone and harbour unchanged, draw calls at baseline.
- **#38 C-116 part 2b** celestial sun and lighting table rows: MERGED (main 1ebfafe). Sun now placed from astronomy on the 1914 NZ Mean Time clock (midday sun due north); shadow box shortened along the sun to keep draw calls at baseline. The CI log cut the last commit's contact sheet before the 19:00 and harbour views, so check 1 below matters.
- **#36 C-123** car keep-out (opened 17 Dec 22:25 NZ from the Work channel thread, touches physics.ts, OamaruViewport.tsx, oamaruTraffic.ts, terrain.ts, passengers.ts, pedestrianContact.ts, tests, smoke). Not this pass's PR: left for the session that opened it. Gemini keeps off all its files.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, `src/sim/pedestrianContact.ts`, `src/qa/*`, `tests/*`, `package.json`, `.github/workflows/ci.yml`.
PR #36 (open): also `src/sim/passengers.ts`, `src/sim/carFootprint.ts`, `src/sim/propColliders.ts`, `src/qa/carIntrusionAudit.ts`, `tests/carKeepOut.test.mjs`, `QA.md`; in `ISSUES.md` and `FIXES_AUDIT.md` only new lines appended by the pass, no C-123 text.
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, the Schedule section of `ISSUES.md`, the C-116, C-122 and C-123 rows and Details in `ISSUES.md`, `src/help/topics/oamaru-1914.md`.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 1ebfafe or later. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. PENDING.md: P-1 and P-2 (H-052 clock, snow) are HISTORY.md items for a Claude research run, not Gemini.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real voices and real keys)
1. **Road and sun (#37/#38, live after the first republish):** `?qa=1&scenario=criterion-wall`, 14 Feb 13:00 sunny, look north along Thames St: road light fawn shingle with ruts, not white; kerb channel darker grey. Then 19:00: low warm sun from the west-north-west, long shadows across the street, and no patch of road suddenly sunlit where a building up-sun should shade it (the shadow box now reaches 45 m toward the sun). Screenshot each; say if the stone went greyer or pinker than Thursday's accepted cream.
2. **Voices (headless CI has none):** carried from Thu 17 (not run, pane hidden): `kiwi-grudge-standstill`, drive past people at ~10 mph: grudge shouts spoken and subtitled, varied, never the same line twice running, no weapons (C-089/C-101). On grass, a verge warning is spoken to the end (C-100).
3. **Possible false skid line** (carried): `?qa=1&scenario=north-edge-fence`, hold W against the fence 5 s; is "Steady on! You're skidding sideways..." spoken at 0 mph? Screenshot.
4. 15:16 18 Dec, pane hidden, synthetic W + stepSim: grudge lines and an impact line logged with real Mac voices (Daniel en-GB, Karen en-AU), subtitles shown, but every entry has `startAtMs: null` and ended 15-50 ms after queueing (same as 17 Dec): not audible with the pane hidden. False skid line at the north fence not reproduced (8 -> 12 mph -> 0 into the fence; only an impact line). Checks 2-3 need the pane VISIBLE. New observation for check 3: the impact line at the north paddock fence came from a “Dockworker” about “the bay mare” (no dock or horse there): PENDING P-4.
5. With a hidden pane, log 1-3 as not run. Anything wrong: screenshot in the run log; the next Claude pass files it.

## Gemini workload (first pass conservative, then small passes, each pushable alone)
Every prompt opens: "Pull main first; the workspace must be at main <sha>. Do not edit these files: <the list above, verbatim>." and ends: "Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

1. **Pass 1 (S): C-124 unsourced facts in street lines.** Files: `src/sim/streetVoices.ts`, `ISSUES.md` (new C-124 row only, after the last row), `FIXES_AUDIT.md`. Prompt body: "Add an ISSUES.md row: C-124 | 2026-12-18 | HIST | P3 | Street lines added 17 Dec state unsourced facts: an 18 mph figure and an 'Oamaru borough speed limit', car 'registration'/'your number', and 'mate' (modern register) | fixed-unverified | S, Gemini; HISTORY.md H-022 (limits set by local by-laws, e.g. 8 mph; no Oamaru figure sourced). In src/sim/streetVoices.ts, reword only these lines so they make no claim HISTORY.md does not hold: the speeding line with 'Eighteen miles an hour', the speedTrap line with 'Oamaru borough speed limit', the kiwi lines that mention 'registration' or 'your number' (say instead that the motor and its driver will be remembered or described to the constable), and replace 'mate'/'mates' with 1914 forms of address ('sir', 'lads'). Keep each line's idea, speaker role and length; no new proper names, no weapons or threats of harm; change no function, export, type or entry order. Add a FIXES_AUDIT.md line under v1.9.5: 'C-124 street lines: unsourced speed limit and registration claims reworded'."
2. **Pass 2 (S): four-line pools to six.** Files: `src/sim/streetVoices.ts`, `FIXES_AUDIT.md`. "Grow the SCOLDING_LINES pools offroad, hornSpam, livestock, piperHit, grudgeShout, kiwiCleared and beerBarrel from 4 to 6 entries each, same rules as pass 1 (same role and length, dry British and Otago humour, 1914 vocabulary, no modern slang, no figures, by-laws, registrations or proper names, no weapons or threats of harm; Oamaru is a dry town (HISTORY.md H-010): beerBarrel lines are about the brewery's export casks, never a pub). Only add entries. Extend the v1.9.5 'TOUCHES Varied lines: street voice pools' FIXES_AUDIT line."
3. **Pass 3 (S, docs): Help controls reference against PLATFORM.md.** Files: `src/help/topics/controls-reference.md` only. "Compare every key and touch control in src/help/topics/controls-reference.md with PLATFORM.md and AGENTS.md §2 (KeyB look-back, KeyZ recentre, F2 postcard, KeyF quality, KeyU HUD, Esc pause sheet, mouse and gamepad head-look). Fix any key that is wrong or missing in the help topic; do not change PLATFORM.md or any code. If everything matches, change nothing and say so."
4. **Pass 4 (S, docs): Help world topic against HISTORY.md.** Files: `src/help/topics/world.md` only. "Read src/help/topics/world.md against HISTORY.md (statuses verified/unverified/refuted) and MOOD.md. Any sentence that states as fact something HISTORY.md marks unverified or refuted, or does not hold, is reworded to say less or removed (as C-115 did for oamaru-1914.md). No new facts. List what you changed in your reply."
5. **Pass 5 (S, read only): fixed recurring lines left in errands.ts.** Files: `TOUCHES.md` only. "Under TOUCHES.md 'Varied lines' > 'Still fixed (for Claude)', for src/sim/errands.ts write next to each errand's pickup.prompt, dropoff.prompt and rewardNote whether the player can hear or read it more than once per session (reading the code paths in src/sim/errands.ts only). Edit no code."

If the quota is left after pass 5, stop: nothing outside this plan (SKILL §2e.4).

## Research slice (Mac, if time; carried)
15:16 18 Dec: speed by-law searched (Papers Past, Oamaru Mail 1906-14): no Oamaru figure found; magistrate in 1911 called 15 mph excessive for the main street, and the borough enforced walking pace round corners (PENDING P-3). Still open: an Oamaru by-law text or figure, shop hours (H-028), PO clock quarters (P-1).
Shop hours on a 1914 Saturday and the Thursday half-holiday (H-028), Post Office clock quarters and night silence (PENDING P-1), 1914 Oamaru speed by-law figure (for C-124: would let a line name a limit).
