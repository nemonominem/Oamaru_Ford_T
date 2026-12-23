# PLAN_TONIGHT.md - Thu 24 Dec 2026 evening Mac run (21:16 NZ)

**DRAFT**, written by the 24 Dec 09:16 Duet pass (cloud channel thread). The 15:16 Work pass checks and finalises it.

Main when written = **8ddbe5f**. Live = 3256a7d v1.9.5 (index-B2_ooSQq.js), so main is ahead: PR #70 (C-092: traffic and every crash on the car's fixed tick) https://github.com/nemonominem/Oamaru_Ford_T/pull/70 and PR #71 (C-092: circuit driving in its own module) https://github.com/nemonominem/Oamaru_Ford_T/pull/71 are not live yet.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/fixedTicker.ts`, `src/sim/trafficContacts.ts`, `src/sim/circuitDriving.ts` (C-092, 24 Dec), `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/engineVoice.ts`, `src/sim/gait.ts`, `src/sim/circuitPath.ts`, `src/sim/driverRig.ts`, `src/sim/piperLanding.ts`, `src/sim/pedestrianContact.ts`, `src/sim/carFootprint.ts`, `src/sim/propColliders.ts`, `src/sim/harbourPlunge.ts`, `src/components/HarbourGameOverCard.tsx`, `src/sim/shopfrontPlan.ts`, `src/sim/harbourRail.ts`, `src/sim/railStock.ts`, `src/sim/looseHorses.ts`, `src/sim/skinnedFigure.ts`, `src/sim/assetModels.ts`, `src/sim/assetCredits.ts`, `src/sim/steeringWheel.ts`, `src/sim/gripPlanner.ts`, `src/sim/modelTGeometry.ts`, `src/sim/characterModels.ts`, `src/sim/badDriving.ts`, `src/App.tsx`, `src/components/WorkshopSheet.tsx`, `src/qa/*`, `tests/*`, `package.json`, `.gitignore`, `.github/workflows/ci.yml`, `QA.md`, `AGENTS.md`
`src/sim/passengers.ts`: forbidden EXCEPT the string literals named in passes 1 to 4 (inside `pickPassengerRideLine`).
`src/sim/streetVoices.ts`: forbidden EXCEPT new entries appended to the pools named in passes 5 and 6 (inside `SCOLDING_LINES`).
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, `APPLICATIONS.md`, `docs/TECHNICAL.md`, the Schedule section of `ISSUES.md`, the C-092, C-097, C-098, C-116, C-122, C-123, C-126 to C-136, U-031, U-047 and U-057 to U-064 rows and Details in `ISSUES.md`, `src/help/topics/oamaru-1914.md`. In `ISSUES.md` and `FIXES_AUDIT.md` only new lines appended by the pass.

**C-098 (24 Dec, thread A):** PR #74 (Rapier behind `?contacts=rapier`) is HELD for Gilles: never merge it. Until he decides, Gemini must not edit `src/sim/contacts/*`, `src/sim/trafficContacts.ts`, `src/sim/physics.ts`, `src/sim/gameState.ts`, `tools/contactTrial/*`, `package.json` or the lock files. Nothing of it is on main, so there is nothing to check on the published build; if he has said yes and it is merged, play it once with `?contacts=rapier&fps=1`: crate on Harbour St, churns on the quay road, a parked car, a rival, and note the frame rate with and without.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish once before pass 1 (main is ahead of live 3256a7d).

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real voices and real keys)
1. **C-092, traffic and crashes on the fixed tick (new tonight):** three minutes of ordinary driving on Harbour and Thames Streets: drays, cars, cyclists and walkers move evenly beside the car, no stutter against the road. Bump a parked car at walking pace and at 15 mph: the car stops or bounces as before, nothing passes through. Nudge a walker at a crawl (they step aside) and drive at one at about 8 mph (bump, stagger, courtesy drops). Frame rate with `?fps=1` or the overlay: note p50 and p95 against 60/30 (the traffic now updates 120 times a second).
2. **Race, brewery cask (heard for the first time):** in Race, hit a cask that falls off the dray: a wooden thump and one bystander line about the barrel.
3. **C-097, first real listen:** idle 10 s, Low, High, full throttle, stop; horn six times. T-015 is Gilles's own listen.
4. **U-064, P-14 and the carried list** (pane hidden every run since Sat 19): look down in the driver's view; dray horses and Baa-bara walk without sliding feet; U-063 piper beside the crate, C-131 parts 1 and 2a, U-061 grass, C-122 shopfronts, U-031 harbour plunge, voices (C-129 to C-134 lines, last night's ride pools), U-057 hands, U-058/U-059 harbour, U-060 train, P-12 figures.
5. With a hidden pane, log 1-4 as not run.

## Gemini workload (first pass conservative, then small passes, each pushable alone)
Every prompt opens: "Pull main first; the workspace must be at main <sha>. Do not edit these files: <the list above, verbatim>." and ends: "Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Gilles, 15 Dec: vary repeated lines. Baa-bara is the only passenger allowed in the Race and now has the shortest pools (four lines each); tonight brings her to six and repairs three wrong words.

Common rules, in every pass 1 to 6 prompt: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the speaker's own things and memories, or the thing that triggers its pool; never a street, building, animal, person or view that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export except the literals this pass names."
Common rules for Baa-bara, in passes 2 to 4: "Baa-bara is a vain pedigree Merino ewe. Each line opens with one bleat in the style of her other lines (Baaa!, Maaa!, Baa~), then one sentence in her voice; the game shows it as a film subtitle and plays a bleat, so never write 'Translation'. Read her entry in PERSONALITIES.md and all her existing lines first; each new line is a different idea. Under 110 characters."

1. **Pass 1 (S): three wrong words.** Files: `src/sim/passengers.ts`, `FIXES_AUDIT.md` (one line under v1.9.5). Body: "In src/sim/passengers.ts, function pickPassengerRideLine, change exactly three string literals and nothing else. (a) block id === 'mechanic', pool near_piper: 'Our magneto coils buzz sweet' becomes 'Our trembler coils buzz sweet' (on a Model T the trembler coils buzz, not the magneto). (b) block id === 'sheep', pool skid: 'when you drift round corners like that' becomes 'when you slither round corners like that'. (c) block id === 'sheep', pool slow_cruise: the line about clover in the glovebox becomes 'Baa! Is there any clover in the toolbox? No? Only brass spanners?' (a 1914 Model T has no glovebox)."
2. **Pass 2 (S): Baa-bara, bump, speeding, horn, 4 to 6.** Files: `src/sim/passengers.ts` (the `sheep` pools), `FIXES_AUDIT.md`. Body: "In function pickPassengerRideLine, block id === 'sheep', object pools: append two new lines at the end of each of bump, speeding and horn (4 now -> 6)."
3. **Pass 3 (S): Baa-bara, skid, near_piper, slow_cruise, 4 to 6.** Same files and body with those three pools.
4. **Pass 4 (S): Baa-bara in the Race.** Same files. Body: "In block id === 'sheep': append two new lines at the end of race_pressure (4 -> 6; loose brewery casks on the road, or a rival close behind) and one at the end of raceSpeedLines (5 -> 6; going fast in the Race)."
5. **Pass 5 (S): street warnings, skid, offroad, hornSpam, 7 to 9.** Files: `src/sim/streetVoices.ts`, `FIXES_AUDIT.md`. Body: "In src/sim/streetVoices.ts, SCOLDING_LINES: append two new entries at the end of each of skid, offroad and hornSpam (7 now -> 9), same shape as the entries around them, using only roles that already appear in that pool. Skid lines name the motor car, its wheels or its tail, never the road surface (U-061); offroad lines may name grass, verge or mud."
6. **Pass 6 (S): street lines, piperHit, beerBarrel, kiwiGrudge, 7 to 9.** Same files. Body: "Append two new entries at the end of each of piperHit, beerBarrel and kiwiGrudge (7 now -> 9), same shape and only roles already in that pool. beerBarrel: export casks bound for out of town, Oamaru itself is dry. piperHit: indignant about Angus, who is winded, not hurt."
7. **Pass 7 (S, docs): TOUCHES.md.** Files: `TOUCHES.md`, `FIXES_AUDIT.md`. No common rules. Body: "Read the code on main, do not edit code. (a) In the North Otago Brewery cask bullet, add one sentence: hitting a cask gives a wooden thump and one bystander line (src/sim/oamaruTraffic.ts, audio playBarrelThump; heard since 24 Dec, C-092). (b) In the Varied lines section, bring the counts for Baa-bara's ride pools and the street pools named in passes 5 and 6 up to what the code now holds."

Volume: seven small passes, about 7 Gemini minutes; more than the last nights' five, because the plan ran out before the quota eight nights running. If quota remains after pass 7, stop: nothing else on file is Gemini-safe until C-121.
