# PLAN_TONIGHT.md - Tue 29 Dec 2026 evening Mac run (21:16 NZ)

**Finalised 15:16 29 Dec 2026** (Work pass, Mac). **No 09:16 draft existed, third day running:** no runs/2026-12-29-am.md, no STATE.md or USAGE.md line. The free Duet credit is spent until the Thu 31 Dec 16:00 NZ reset (one-shot tasks trig_… fire Thu 31 Dec 16:10 and 16:15 NZ). Expect no Duet merges before Thu 31. This plan was written from scratch by the 15:16 pass.

**Main for tonight = 9e27d3f** (last night's pass 7, TOUCHES.md only). **CI on 9e27d3f is RED again:** "Browser smoke test" failed (08:29-08:49Z, exit code 1) on a docs-only commit; the same code at 6b4f005 was 6/6 green. Second red smoke on a docs-only commit in two days (6a3393b on 28 Dec, then c4cf68c green). Not a code regression; a flaky smoke step, filed as PENDING P-54 for the Duet pass of Fri 1 Jan. **Tonight's first push re-runs CI: read its result** (check-runs of the pushed sha) and write it in the run log. It does not stop the passes or the republishes (SKILL §2e.5).

**Live = 9e27d3f** (checked 15:20 NZ: bundle index-Chdjn2QQ.js, start card v1.9.5, 0 console errors, 0 page errors). Live equals main: **no republish before pass 1** unless main moves before 21:16 (then republish once).

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

**Open PRs at 15:16: none.** Branches besides main and qa (checked 15:20 NZ, `git rev-list origin/main..branch`):
- DELETE (fully on main, standing approval §2i.7, for the next Duet pass, Fri 1 Jan): claude/farm-dog, claude/goose, claude/pale-roofs.
- Real work not on main, no PR, all past or at the 48 h rule (§2i.1): claude/harbour-breakwater (C-190, +7, 26 Dec 19:54 NZ), claude/harbour-mole (C-191, +14, stacked on harbour-breakwater), claude/engine-measured (C-217, +1, 27 Dec 19:51 NZ, docs/tools only; 48 h runs out tonight ~19:51 NZ). **Deleting or PR-ing them needs Gilles; asked again in today's post.**

Verified at 15:20 on 9e27d3f: last night's pass 7 counts in TOUCHES.md match the code exactly (streetVoices.ts: impact 8, speeding 10, the other eleven SCOLDING_LINES pools 9, RACE_SPECTATOR_CHEERS 9, RACE_CONSTABLE_LINES 9; roster.ts gilles 4/6/6/6/6/7, amanda 5/7/6/6/6/8; driverLines.ts all as written).

## Files Gemini must not edit tonight

**No open PR.** Fenced because open branches hold them (SKILL §2f.3):
- claude/harbour-breakwater, claude/harbour-mole: AGENTS.md, APPLICATIONS.md, ISSUES.md, docs/TECHNICAL.md, changes/C-190-*, changes/C-191-*, src/components/MinimapOverlay.tsx, src/sim/harbour1914.ts, src/sim/harbourModel.ts, src/sim/oamaruWorld.ts, tests/harbour1914.test.mjs, tools/visual/harbourshots.mjs.
- claude/engine-measured: changes/C-217-*, entries/H-155-*, tools/measure/game.mjs, tools/measure/register.json, tools/measure/solid/*.

**At 21:16 list open PRs again.** A PR opened after 15:16 adds its files to this list before pass 1; a pass whose file is held is skipped and logged.

**Every file except those a pass names under "Files".** Any other file in the panel's list, a `bun.lock` or `package-lock.json` included: no push, Discard. PERSONALITIES.md stays read-only (prompts only ask Gemini to read it). **FIXES_AUDIT.md, changes/ and entries/: never edited by Gemini**; Claude writes each pass's change note in the run log.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull** if offered. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish before pass 1 only if main moved after 9e27d3f.
4. If auto mode blocks a push, stop after the first pass, say so at the top of the log, and do not queue the rest.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real keys, sound on)
With a hidden pane log them as not run (not run with a hidden pane since 24 Dec).
1. **CI after the first push** (above): the smoke result on the pushed sha.
2. Carried, texts unchanged in `git show b7f245f:PLAN_TONIGHT.md` and the 27 Dec plan (`git show 2602901:PLAN_TONIGHT.md`): C-207 Ford's shape and C-211 Buick drivers, C-210 frame rate `?fps=1` on Harbour and Thames Streets, C-098 d, C-014/C-015 (0D), U-041 (1a), U-079 (1e), U-078 (1f).
3. Voice: not needed tonight (measured 27 Dec 15:20, PENDING P-52; no voice file changed on main since).

## Gemini workload (small passes, each pushable alone)
Every prompt opens: "Claude has pulled main into this workspace (Step 1 Pull done; merged Claude PRs are in); the workspace must be at main <sha>. Edit only the files this pass names under Files; every other file is off limits, package and lock files included. Do not edit FIXES_AUDIT.md, and add nothing under changes/ or entries/: Claude writes the change note for this pass." and ends: "Do not run the full npm test suite. Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Common rules, in passes 1 and 2: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the speaker's own things and memories, or the thing that triggers its pool; never a street, building, animal, person, view, mud or onlooker that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export except the literals this pass names. Read the speaker's entry in PERSONALITIES.md and all the lines of the pool first; each new line is a different idea, under 110 characters."

**Order: 1, 2, 3.** Premises read on 9e27d3f at 15:20 NZ.

- **Pass 1 (S): Tommy's last road-bump line (C-171 follow-up, words only).** Files: `src/sim/passengers.ts`. Body: "In pickPassengerRideLine, pool `bump` of the schoolboy: the pool fires when the car has knocked into something (a wall, a post, a cart), never on a hole in the road. Reword only the entry 'WOOHOO!! Did you feel the front springs bottom out?! What a wallop!' so that it fits a knock (springs bottoming out is a road bump); keep Tommy's voice and the opening 'WOOHOO!!'. Change no other entry; same number of entries." Premise: the line is at passengers.ts ~734; the other five schoolboy `bump` lines already fit a knock.
- **Pass 2 (S): Gilles's and Amanda's knock remarks to six (roster.ts, add-only).** Files: `src/sim/roster.ts`. Body: "In COMPANY, the `remarks.bump` pool of `gilles` (4 entries) and of `amanda` (5 entries): add lines at the end of each so that both hold 6. The pool fires when the car has knocked into something (a wall, a post, a cart), never on a hole in the road, so each new line fits any knock. Gilles is the courteous, dry motorist; Amanda is dry-witted (read their entries in PERSONALITIES.md). Words of address in braces as the pool already uses them ({driver}); nobody speaks of the driver by name. Add only; change no existing entry." Premise: gilles bump 4, amanda bump 5 (counted 15:20).
- **Pass 3 (S, docs): TOUCHES.md.** Files: `TOUCHES.md`. No common rules. Body: "In the Varied lines section, 'Current pool sizes', Company remarks bullet: set `gilles` `bump` and `amanda` `bump` to the counts the code now holds in src/sim/roster.ts (count them). Change nothing else. Do not edit code." Only after pass 2 was pushed; skip if pass 2 was not.

Volume: three passes (about 2-3 Gemini minutes). If quota remains, stop. No pass added from research on file: no HISTORY.md row with sign or text work is waiting for Gemini (the 28 Dec check stands; nothing new merged since).

## NOT BEFORE Thu 31 Dec, 21:16 (Gilles, Mon 28 Dec 11:54 NZ: weekly credits are running out, "we will wait until Thursday"; PENDING P-51)
EXTRA five street people, Flow + Meshy -> staged (C-141): `staged/street-bodies-2026-12-27/run-block.md`, Meshy signed in first. Do not run tonight.

## Not in tonight's run
Blender fits (P-9 hand, P-38 cat, P-39 elbows and neck, U-019 cats, passenger outfits, C-136): bpy is on the Mac (`~/.venvs/bpy313`); one fit per Mac session (SCHEDULE.md 29 Dec 15:16 block). C-126 POV 1 fetch: Thu 31 15:16.
