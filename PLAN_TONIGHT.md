# PLAN_TONIGHT.md - Sun 20 Dec 2026 evening Mac run (21:16 NZ) - DRAFT

DRAFT written Sun 20 Dec ~09:45 NZ by the 09:16 Duet pass (cloud channel thread; runs/2026-12-20-am.md). The 15:16 Work pass checks each item (premise, files, volume; PIPELINE rule 7) and finalises this file. Replaces the Sat 19 plan.

Main at the time of writing = **17b4014** (Gemini pass 4 last night, live). This pass opened **PR #58** (U-061 part 2 + U-062..U-064 rows + schedule copy): https://github.com/nemonominem/Oamaru_Ford_T/pull/58 . Status at the end of runs/2026-12-20-am.md. If it has merged, main is its merge commit: use the main SHA you see after Step 1 Pull in each prompt, and republish once before pass 1 (it changes code). Live = **17b4014 v1.9.5**.

Open items carried (not for Gemini): drays on the quay road pass through the harbour shunter (U-059 note; give-way not built); the 1914 harbour track plan is unconfirmed (H-018/H-073: layout inferred). Model T Touring part 1 (P-10 + P-19 G16/G21) did not run today (lean day: QA + 1 PR); the 15:16 pass re-dates it (Mon 21 with part 2, or Mon 21 part 1 and Tue 22 part 2).

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, `src/sim/pedestrianContact.ts`, `src/sim/carFootprint.ts`, `src/sim/propColliders.ts`, `src/sim/harbourPlunge.ts`, `src/components/HarbourGameOverCard.tsx`, `src/sim/shopfrontPlan.ts`, `src/sim/harbourRail.ts`, `src/sim/railStock.ts`, `src/sim/looseHorses.ts`, `src/sim/skinnedFigure.ts`, `src/sim/assetModels.ts`, `src/sim/assetCredits.ts`, `src/sim/steeringWheel.ts`, `src/sim/gripPlanner.ts`, `src/sim/modelTGeometry.ts` (Model T Touring, Duet), `src/sim/characterModels.ts`, `src/sim/badDriving.ts` (new, PR #58), `src/components/WorkshopSheet.tsx`, `src/qa/*`, `tests/*`, `package.json`, `.gitignore`, `.github/workflows/ci.yml`, `QA.md`.
`src/sim/passengers.ts`: forbidden EXCEPT the string literals inside the ride-line pools of `pickPassengerRideLine` (pass 2 below), and only if PR #58 has merged (it touches two of those strings); if #58 is still open, drop pass 2.
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, `APPLICATIONS.md`, `docs/TECHNICAL.md`, the Schedule section of `ISSUES.md`, the C-116, C-122, C-123, C-126 to C-129, U-031 and U-057 to U-064 rows and Details in `ISSUES.md`, `src/help/topics/oamaru-1914.md`. In `ISSUES.md` and `FIXES_AUDIT.md` only new lines appended by the pass.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish once before pass 1 if main is ahead of live (PR #58).

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real voices and real keys)
1. **U-061 (if #58 is live):** leave the road onto grass beside people (Harbour St verge by the Customhouse, or the Thames St gardens edge), 5-15 mph with wheelspin in Low: only off-road lines ("Keep off the grass verge..."), never a skid line; then a hard slide on macadam: the skid pool still speaks. Screenshot one subtitle each.
2. **Carried from Sat 19 (not run, pane hidden):** C-122 shopfronts, U-031 harbour plunge, voices (C-089/C-101 grudge shouts, C-100 verge warning, C-124, C-129), the possible false skid line at the north fence, U-057 hands, U-058 wharf mouth and U-059 shunter, U-060 train and the P-12 figures (live since 263a69c). Steps as in the Sat 19 plan (git show qa~N:PLAN_TONIGHT.md).
3. With a hidden pane, log 1-2 as not run.

## Gemini workload (first pass conservative, then small passes, each pushable alone)
Every prompt opens: "Pull main first; the workspace must be at main <sha>. Do not edit these files: <the list above, verbatim>." and ends: "Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

1. **Pass 1 (S, docs): U-061 and C-129 in TOUCHES.md.** Files: `TOUCHES.md`, `FIXES_AUDIT.md`. "In TOUCHES.md, Varied lines section: add one paragraph saying that street and passenger lines never name a place, surface, animal or object that may not be near the car (C-129, U-061), and that a slide on grass or mud is scolded as off-road, not as a skid (rule table src/sim/badDriving.ts; read it, do not edit it). Change no other paragraph. Extend the v1.9.5 U-061 FIXES_AUDIT line with 'TOUCHES.md notes the rule'."
2. **Pass 2 (S): passenger ride lines that name absent places or use modern words (only if PR #58 merged).** Files: `src/sim/passengers.ts` (string literals in the ride-line pools only), `ISSUES.md` (new C- row, next free ID, after the last row), `FIXES_AUDIT.md`. Known on 17b4014: Tommy 'EPIC DRIFT! Do a donut outside the Oamaru Courthouse!' (modern slang, place named anywhere); Captain Pike 'Smooth sailing, lad. Fair winds and calm tarmac down Harbour Street.' ('tarmac' is not the 1914 Oamaru word, H: macadam; street named anywhere). Read every ride-line pool and reword any other line that names a street, building or surface that may not be near the car, or uses modern slang. Keep each character's voice (PERSONALITIES.md): Tommy excitable schoolboy, Pike nautical, Baa-bara bleats (keep the words 'baaa', 'maaa', 'regret', 'drift' etc. where present: parseSheepSubtitle reads them for the bleat mood), Mrs Kensington genteel. No 'mate', no figures or by-laws, no pubs (H-010; the Criterion is a temperance hotel). Change no function, type, export or entry order. Row text: '<ID> | <date> | CONTENT | P3 | Passenger ride lines named streets or buildings anywhere in town and used modern slang (drift, donut, tarmac) | fixed-unverified | S, Gemini'.
3. **Pass 3 (S): passenger ride pools to four (only if pass 2 ran).** Same files. "Grow every ride-line pool in pickPassengerRideLine that has fewer than 4 entries to 4, by adding new lines; same rules as pass 2. Only add entries. Extend your pass 2 FIXES_AUDIT line."

The 15:16 pass may add Gemini-safe text items (Help topics, TOUCHES, voice pools outside the forbidden list). If the quota is left after the last pass, stop: nothing outside this plan (SKILL §2e.4).

## Research slice (Mac, if time; carried)
Still open: an Oamaru speed by-law text or figure (P-3), Saturday shop hours and the Thursday half-holiday (H-028), Post Office clock quarters and night silence (P-1), any 1914 photo placing an H-062 trader on Thames St, a dated 1913-15 photo of the Model T radiator cap (P-19 G21), and the 1914 harbour track plan (H-018/H-073).
