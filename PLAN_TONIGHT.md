# PLAN_TONIGHT.md - Mon 28 Dec 2026 evening Mac run (21:16 NZ)

**Finalised 15:16 28 Dec 2026** (Work pass, Mac). **No 09:16 draft existed, second day running:** no runs/2026-12-28-am.md, no STATE.md or USAGE.md line. The free Duet credit is spent until the Thu 31 Dec 16:00 NZ reset (one-shot tasks trig_… "Resume building after credits renew" and "Start building the new town (step 3a)" fire Thu 31 Dec 16:10 and 16:15 NZ). Expect no Duet merges before Thu 31. This plan was written from scratch by the 15:16 pass.

**Main for tonight = 6a3393b** (14:50 NZ, merge of PR #233, handover for the 1911 town: docs, handover/, tools/measure, tools/visual only; no game code). **CI on 6a3393b is RED:** "Browser smoke test" (npm run test:smoke) failed, so the summary check failed too. The same tree's PR head 4ea4b3d was 6/6 green and 345d191 (#231) was 6/6 green, and #233 changes no file the smoke test loads: most likely a flaky smoke run, not proven. Nobody can re-run it from the Mac (no token). **Tonight's first push re-runs CI: read its result in the run log** (check-runs of the pushed sha). Red smoke again on a Gemini string-only push = a real failure on main: write it at the top of the run log and STATE.md for the Duet pass of Fri 1 Jan; it does not stop the passes or the republishes (SKILL §2e.5).

**Live = 02129f4** (checked 15:20 NZ: bundle index-OPDx6Lre.js, v1.9.5, 0 console errors, 0 page errors). Main is ahead (PRs #215 to #233 since 02129f4): **republish once before pass 1.**

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

**Open PRs at 15:16: none.** Branches besides main and qa (SKILL §2i.6, scripts/branch_hygiene.py at 15:18 NZ):
- DELETE (fully on main, standing approval §2i.7, for the next Duet pass; the 27 and 28 Dec 09:16 passes did not run): claude/farm-dog, claude/goose, claude/pale-roofs.
- Real work not on main, no PR: claude/harbour-breakwater (C-190, +7, last commit 26 Dec 19:54 NZ), claude/harbour-mole (C-191, +14, STACKED on harbour-breakwater, 26 Dec 19:55 NZ): **the 48 h rule (§2i.1) runs out tonight ~19:55 NZ; deleting them needs Gilles; asked in today's post.** claude/engine-measured (C-217, +1, 27 Dec 19:51 NZ, docs/tools only): deadline 29 Dec ~19:51 NZ.
- claude/thames-street-40m has gone from the remote (deleted since 15:16 yesterday).

## Files Gemini must not edit tonight

**No open PR.** Fenced because open branches hold them (SKILL §2f.3):
- claude/harbour-breakwater, claude/harbour-mole: AGENTS.md, APPLICATIONS.md, ISSUES.md, docs/TECHNICAL.md, changes/C-190-*, changes/C-191-*, src/components/MinimapOverlay.tsx, src/sim/harbour1914.ts, src/sim/harbourModel.ts, src/sim/oamaruWorld.ts, tests/harbour1914.test.mjs, tools/visual/harbourshots.mjs.
- claude/engine-measured: changes/C-217-*, entries/H-155-*, tools/measure/game.mjs, tools/measure/register.json, tools/measure/solid/*.

**At 21:16 list open PRs again.** A PR opened after 15:16 adds its files to this list before pass 1; a pass whose file is held is skipped and logged.

**Every file except those a pass names under "Files".** Any other file in the panel's list, a `bun.lock` or `package-lock.json` included: no push, Discard. PERSONALITIES.md stays read-only (prompts only ask Gemini to read it). **FIXES_AUDIT.md, changes/ and entries/: never edited by Gemini**; Claude writes each pass's change note in the run log.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish once before pass 1.
4. If auto mode blocks a push, stop after the first pass, say so at the top of the log, and do not queue the rest.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real keys, sound on)
With a hidden pane log them as not run (not run with a hidden pane since 24 Dec).
1. **CI after the first push** (above): the smoke result on the pushed sha.
2. Carried, texts unchanged in `git show b7f245f:PLAN_TONIGHT.md` and the 27 Dec plan (`git show 2602901:PLAN_TONIGHT.md`): C-207 Ford's shape and C-211 Buick drivers, C-210 frame rate `?fps=1` on Harbour and Thames Streets, C-098 d, C-014/C-015 (0D), U-041 (1a), U-079 (1e), U-078 (1f).
3. Voice: not needed tonight (measured 27 Dec 15:20, PENDING P-52; no voice file changed on main since).

## Gemini workload (small passes, each pushable alone)
Every prompt opens: "Claude has pulled main into this workspace (Step 1 Pull done; merged Claude PRs are in); the workspace must be at main <sha>. Edit only the files this pass names under Files; every other file is off limits, package and lock files included. Do not edit FIXES_AUDIT.md, and add nothing under changes/ or entries/: Claude writes the change note for this pass." and ends: "Do not run the full npm test suite. Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Common rules, in passes 1 and 2: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the speaker's own things and memories, or the thing that triggers its pool; never a street, building, animal, person, view, mud or onlooker that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export except the literals this pass names. Read the speaker's entry in PERSONALITIES.md and all the lines of the pool first; each new line is a different idea, under 110 characters."

**Order: 1, 2, 7.** These are the Set B passes of 26 and 27 Dec, skipped three nights because open PRs held passengers.ts and TOUCHES.md; nothing holds them now. **Premises re-read on 6a3393b at 15:20 NZ:** `bump` pools still 6 entries each; sheep: "pothole", "crater ... ruts"; lady: "craters", "hollows"; schoolboy: "pothole", "big bump"; captain: "pothole", "chop", "reefs", "swell".

- **Pass 1 (S): what a passenger says when the car hits something (C-171, words only).** Files: `src/sim/passengers.ts`. Body: "In pickPassengerRideLine, pool `bump` of the sheep and of the lady: the pool fires when the car has knocked into something (a wall, a post, a cart), never on a hole in the road. Reword only the entries that speak of a pothole, a crater, a hollow, ruts, bumps or a rough road, so that they fit any knock; same voice, same number of entries. Baa-bara's lines open with one bleat (Baaa!, Maaa!)."
- **Pass 2 (S): the same for Tommy and Captain Pike.** Same file. Body as pass 1, for the schoolboy and the captain (his chop, swell and reefs may stay: a sailor's words for a knock; his "pothole" line is reworded).
- **Pass 7 (S, docs): TOUCHES.md.** Files: `TOUCHES.md`. No common rules. Body: "In the Varied lines section bring 'Current pool sizes' up to what the code now holds for SCOLDING_LINES livestock and speedTrap, grudgeShout, kiwiGrudgeRemembered, kiwiCleared, RACE_SPECTATOR_CHEERS, RACE_CONSTABLE_LINES (streetVoices.ts), COMPANY gilles and amanda remarks (roster.ts) and DRIVER_LINES archie and upperlip (driverLines.ts). Count them in the code. Do not edit code."

Volume: three passes (about 3 Gemini minutes). If quota remains, stop. No new pass added from research on file: HISTORY.md register rows merged today (H-164 to H-173: town plan, Arthur's lines, picture theatres) are already in the Duet threads' hands, and no sign or text row is waiting for Gemini.

## NOT BEFORE Thu 31 Dec, 21:16 (Gilles, Mon 28 Dec 11:54 NZ: weekly credits are running out, "we will wait until Thursday"; PENDING P-51)
EXTRA five street people, Flow + Meshy -> staged (C-141): `staged/street-bodies-2026-12-27/run-block.md`, Meshy signed in first. Do not run tonight.

## Not in tonight's run
Blender fits (P-9 hand, P-38 cat, P-39 elbows and neck, U-019 cats, passenger outfits, C-136): bpy is on the Mac (`~/.venvs/bpy313`), they go to a Mac session, one fit at a time (SCHEDULE.md 27 Dec 17:55 block); not part of the 21:16 Gemini run. C-126 POV 1 fetch: re-dated (SCHEDULE.md 28 Dec 15:16 block).
