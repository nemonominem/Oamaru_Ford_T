# PLAN_TONIGHT.md - Sun 27 Dec 2026 evening Mac run (21:16 NZ)

**Finalised 15:16 27 Dec 2026** (Work pass, Mac). **No 09:16 draft existed:** the 09:16 Duet pass of 27 Dec left no run log, no STATE.md line, no USAGE.md line and no draft of this file (PLAN_TONIGHT.md still held the 26 Dec plan at 15:16). This plan was written from scratch by the 15:16 pass. Today's merges #189 to #199 came from Duet threads, not from the 09:16 pass.

**Main for tonight = 14e5dd2** (13:54 NZ, merge of PR #199; CI 6/6 green), or later if #184/#200 merge before 20:30: use the head the panel pulls and log it. **Live = fa1fd97** (checked 15:20 NZ: bundle index-DNSMyixc.js, v1.9.5, 0 console errors, 0 page errors), so main is ahead: **republish once before pass 1.**
New on main since the last republish (PRs #186 to #199): C-204 people on foot posed once per picture, C-205/C-209 car, bandstand and street surfaces in fewer pieces, C-206 the Triumph rides in the Race, C-207 the Ford's true shape from two photographs, C-208 gas lamps and telegraph poles from one measured table, C-210 triangle ceilings from frame time, C-211 the three Buicks driven by the seated man, U-090 faces and backs, STANDARDS.md (one home for the visual standards, SKILL §2j).

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

**Branches besides main and qa at 15:16 (SKILL §2i.6):**
- With an open PR: claude/harbour-street-turned (#184), claude/carts-measured (#200).
- No PR, fully on main (ahead 0): claude/farm-dog, claude/goose, claude/pale-roofs -> DELETE rows for the next 09:16 pass (standing approval, §2i.7).
- No PR, real work not on main: claude/harbour-breakwater (7 ahead, last commit 26 Dec 19:54 NZ), claude/harbour-mole (14 ahead, 26 Dec 19:55 NZ): need a PR or a decision before 28 Dec ~19:55 NZ (48 h rule). claude/thames-street-40m (57 ahead, 0 behind, last commit 27 Dec 15:08 NZ): touches passengers.ts, roster.ts, streetVoices.ts, TOUCHES.md.

## Files Gemini must not edit tonight

**Open Duet PRs at 15:16 (SKILL §2f.3):**
- **#184 C-196 Harbour Street turned** (claude/harbour-street-turned): AGENTS.md, MOOD.md, PERSONALITIES.md, PLATFORM.md, STANDARDS.md, **TOUCHES.md**, changes/*, docs/TECHNICAL.md, docs/history/buildings/*, entries/*, src/components/{MinimapOverlay,OamaruViewport,WorkshopSheet}.tsx, src/help/whosWho.ts, src/qa/pictureFrom.ts, many src/sim files including **src/sim/passengers.ts, src/sim/roster.ts, src/sim/streetVoices.ts**, src/sim/render/*, tests/*, tools/measure/*, tools/visual/frontbench/*.
- **#200 C-212 carrier's cart** (claude/carts-measured): AGENTS.md, changes/C-212-*, entries/C-212-*, docs/history/carts/*, src/sim/{assetModels,cartGeometry,cartKinds,terrain}.ts, src/sim/render/{drawBudget,outOfSight}.ts, tests/{cartKinds,drawBudget,harnessedHorse}.test.mjs, tools/measure/*, tools/visual/cartbench/*, tools/visual/cartshots.mjs.
- Branch without PR claude/thames-street-40m: treat its files as fenced too (same four voice files).

**At 21:16 list open PRs again and choose the set:**
- **Set A, #184 still open (the likely case):** passes 1, 2 and 7 of the 26 Dec plan stay skipped (passengers.ts and TOUCHES.md held). Run passes D1 and D2 below (src/sim/driverLines.ts only, which no open PR or branch touches at 15:16).
- **Set B, #184 merged:** re-read the premise of passes 1, 2 and 7 on the new main (C-196 rewrites names of stores in spoken lines in passengers.ts; the bump pools must still be as described), then run 1, 2, D1, D2, 7 in that order.
- Any other PR open then: its files join this list before pass 1. A pass whose file is held is skipped and logged.

**Every file except those a pass names under "Files".** Any other file in the panel's list, a `bun.lock` or `package-lock.json` included: no push, Discard. PERSONALITIES.md stays read-only (prompts only ask Gemini to read it). **FIXES_AUDIT.md, changes/ and entries/: never edited by Gemini** (main: "write a small file in changes/"); Claude writes each pass's change note in the run log, as on 26 Dec.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish once before pass 1.
4. If auto mode blocks a push, stop after the first pass, say so at the top of the log, and do not queue the rest.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real keys, sound on)
With a hidden pane log them as not run (they have not run with a hidden pane since 24 Dec; check 0 a to c ran live with Gilles on 26 Dec 16:20, runs/2026-12-26-c098-mac.md).
1. **New tonight, after the republish: C-207 the Ford's shape and C-211 the Buicks' drivers:** chase view and driver's view at East Quay 14:00; the Buicks in Free drive: a seated man in each, hands on the wheel.
2. **C-210 frame rate** `?fps=1` on Harbour and Thames Streets (C-146: Harbour was 26 to 28 fps on 26 Dec on both crash engines): p50 and p95 against 60/30.
3. **C-098 d** (race start driven into the pack) and **C-014/C-015 tyres (check 0D)**, **U-041 rooms (1a)**, **U-079 Gilles and Amanda (1e)**, **U-078 drivers (1f)**: texts unchanged in `git show b7f245f:PLAN_TONIGHT.md`.
4. Voice, measured 15:20 NZ with the pane hidden (real Mac voices, 180): `speechAudit()` 15/15 spoken, 0 dropped, 0 overlaps, ok false only for "Mechanic & Captain share Daniel" (pitch 1.03/0.85); in the speechLog Dockworker, Gentleman and Constable are also Daniel. C-099 (voice casting) is fixed-unverified on main; this is the Mac result against it (PENDING P-52). No need to repeat tonight.

## Gemini workload (small passes, each pushable alone)
Every prompt opens: "Claude has pulled main into this workspace (Step 1 Pull done; merged Claude PRs are in); the workspace must be at main <sha>. Edit only the files this pass names under Files; every other file is off limits, package and lock files included. Do not edit FIXES_AUDIT.md, and add nothing under changes/ or entries/: Claude writes the change note for this pass." and ends: "Do not run the full npm test suite. Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Common rules, in every pass except 7: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the speaker's own things and memories, or the thing that triggers its pool; never a street, building, animal, person, view, mud or onlooker that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export except the literals this pass names. Read the speaker's entry in PERSONALITIES.md and all the lines of the pool first; each new line is a different idea, under 110 characters."

**Set A order: D1, D2. Set B order: 1, 2, D1, D2, 7.**

- **Pass D1 (S): Archie Drysdale's horn and pipes lines, 4 to 6 (U-078).** Files: `src/sim/driverLines.ts`. Body: "In DRIVER_LINES.archie.driving append two new lines at the end of `horn` and two at the end of `near_piper`. Read the comment at the top of the file (LONGEST_LINE, C-129, no hotel and no sale of drink in the town) and every line of archie first. Archie: cheerful, never at fault, under a prohibition order; the joke is his, never a sneer at anybody. horn: the car's own bulb horn has just sounded. near_piper: bagpipes are heard nearby. Do not touch upperlip, passing, or any other pool." Expect 4 -> 6 in both (counted on 14e5dd2).
- **Pass D2 (S): Miss Upperlip's horn and pipes lines, 4 to 6 (U-078).** Same file. Body: as D1 for `DRIVER_LINES.upperlip.driving` (`horn`, `near_piper`); her voice from PERSONALITIES.md and her own lines; "Do not touch archie, passing, or any other pool."
- **Pass 1 (Set B only): what a passenger says when the car hits something (C-171, words only).** Files: `src/sim/passengers.ts`. Body: "In pickPassengerRideLine, pool `bump` of the sheep and of the lady: the pool fires when the car has knocked into something (a wall, a post, a cart), never on a hole in the road. Reword only the entries that speak of a pothole, a crater, a hollow, ruts or a rough road, so that they fit any knock; same voice, same number of entries. Baa-bara's lines open with one bleat (Baaa!, Maaa!)."
- **Pass 2 (Set B only): the same for Tommy and Captain Pike.** Same file. Body as pass 1, for the schoolboy and the captain (his chop, swell and reefs may stay: a sailor's words for a knock).
- **Pass 7 (Set B only, docs): TOUCHES.md.** Files: `TOUCHES.md`. No common rules. Body: "In the Varied lines section bring 'Current pool sizes' up to what the code now holds for SCOLDING_LINES livestock and speedTrap, grudgeShout, kiwiGrudgeRemembered, kiwiCleared, RACE_SPECTATOR_CHEERS, RACE_CONSTABLE_LINES (streetVoices.ts), COMPANY gilles and amanda remarks (roster.ts) and DRIVER_LINES archie and upperlip (driverLines.ts). Count them in the code. Do not edit code."

Volume: two passes in Set A (about 2 Gemini minutes), five in Set B (about 5). If quota remains, stop.

**NOT BEFORE Thu 31 Dec, 21:16: do not run and do not carry into an earlier plan (Gilles, Mon 28 Dec 11:54 NZ: weekly credits are running out, "we will wait until Thursday"; PENDING P-51):**

## EXTRA (Gilles 26 Dec 21:43 NZ, "Make more models"): five street people, Flow + Meshy -> staged (C-141, P-51)
Run the block in `staged/street-bodies-2026-12-27/run-block.md` **as written**, as the last item, after the Gemini passes and their republishes: at most 75 min, Meshy cap 245 credits, licence Private, sign-in page = log and stop, never buy credits or accept terms. Order 1 blouse, 2 overcoat, 3 constable, 4 ladycoat, 5 shirtman; commit and push qa after each figure. If the run ends early, the next evening run goes on with the models still missing.

## Not in tonight's run
Blender fits (P-9 hand, P-38 cat, P-39 elbows and neck, P-41 lion, U-019 cats): no `bpy` in the cloud, no Blender on the Mac; Gilles's yes to install Blender on the Mac is still open (asked 26 Dec 15:16). C-126 POV 1 texture fetch (SCHEDULE: Sun 27, 15:16 Work) not done today: re-dated Mon 28 15:16 (SCHEDULE.md).
