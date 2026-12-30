# PLAN_TONIGHT.md - Wed 30 Dec 2026 evening Mac run (21:16 NZ)

**Finalised 15:16 30 Dec 2026** (Work pass, Mac). **No 09:16 draft existed, fourth day running:** no runs/2026-12-30-am.md, no STATE.md or USAGE.md line (free Duet credit spent until Thu 31 Dec 16:00 NZ; one-shot tasks trig_… fire Thu 31 16:10 and 16:15 NZ). Written from scratch by the 15:16 pass.

**Main for tonight = c219f9f.** main moved after last night's db77adf: Mistral sessions merged PR #238 (10:41 NZ, Star and Garter urns C-238, National Bank C-241/C-243, render-diff check C-244, Bank of NSW balustrade C-245) and PR #239 (11:11 NZ, handover docs C-246). 22 files, none of them a file of tonight's passes (fronts/*, thamesRows.ts, harbourRows.ts, render/rowStores.ts, tools/measure/*, harden/, entries/H-174, changes/C-238..C-246, STANDARDS.md, handover/). **CI on c219f9f: 6/6 GREEN** (also d254175 and db77adf 6/6 green; P-54's flaky smoke did not recur).

**Live = db77adf** (checked 15:20 NZ: bundle index-CnzeY_bT.js, start card v1.9.5, 0 console errors, 0 page errors). **Live is behind main: REPUBLISH c219f9f once before pass 1** (after Step 1 Pull). If main moves again before 21:16, republish the newer sha once.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

**Open PRs at 15:16: none.** Branches besides main and qa (checked 15:20 NZ, `git rev-list origin/main..branch`):
- DELETE (fully on main, §2i.7, next Duet pass Fri 1 Jan): claude/farm-dog, claude/goose, claude/pale-roofs.
- Real work, no PR, past 48 h (§2i.1), need Gilles: claude/harbour-breakwater (+7), claude/harbour-mole (+14, stacked), claude/engine-measured (+1).
- **New: mistral/town-extension** (+12, no PR, first commit 29 Dec 23:49 NZ, last 30 Dec 12:03 NZ). Heavy Mistral work in progress: tracked only, not held to the 48 h rule (Gilles, 30 Dec ~15:23 NZ: "Just keep track of it. There is heavy work there."). Fenced below. Its ids were renumbered after #238 (C-249): no collision with main seen (main C-238, C-241..C-246, H-174; branch C-239, C-240, C-248..C-251, H-175..H-177, REF-094..REF-101).

## Files Gemini must not edit tonight

**No open PR.** Fenced because open branches hold them (SKILL §2f.3):
- mistral/town-extension: .gitignore, AGENTS.md, src/sim/town1911.ts, src/sim/townPlan.ts, tests/town1911.test.mjs, tests/townPlan.test.mjs, tools/measure/snapshot_targets.py, handover/mistral-vibe/**, harden/modern-street-snapshots.json, harden/modern-video-references.json, docs/history/ground/*, docs/history/streets/*, entries/H-175..H-177, entries/REF-094..REF-101, changes/C-239, C-240, C-248..C-251.
- claude/harbour-breakwater, claude/harbour-mole: AGENTS.md, APPLICATIONS.md, ISSUES.md, docs/TECHNICAL.md, changes/C-190-*, changes/C-191-*, src/components/MinimapOverlay.tsx, src/sim/harbour1914.ts, src/sim/harbourModel.ts, src/sim/oamaruWorld.ts, tests/harbour1914.test.mjs, tools/visual/harbourshots.mjs.
- claude/engine-measured: changes/C-217-*, entries/H-155-*, tools/measure/game.mjs, tools/measure/register.json, tools/measure/solid/*.

**At 21:16 list open PRs again.** A PR opened after 15:16 adds its files to this list before pass 1; a pass whose file is held is skipped and logged.

**Every file except those a pass names under "Files".** Any other file in the panel's list, a `bun.lock` or `package-lock.json` included: no push, Discard. PERSONALITIES.md stays read-only. **FIXES_AUDIT.md, changes/ and entries/: never edited by Gemini**; Claude writes each pass's change note in the run log. GitHub panel commit box: fill only `.cdk-overlay-container textarea[formcontrolname=message]` (29 Dec incident, never a bare `textarea`).

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull** (main c219f9f). On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. **Republish c219f9f before pass 1** (live is db77adf). Check: loads, v1.9.5, new bundle name, 0 console errors.
4. If auto mode blocks a push, stop after the first pass, say so at the top of the log, and do not queue the rest.

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real keys, sound on)
With a hidden pane log them as not run.
1. **CI after the first push**: the result on the pushed sha (and on c219f9f's republish, already green).
2. New since last night, from #238 (look only, pane visible): Star and Garter urns and crests, National Bank roofline and depth, Bank of NSW open balustrade on Thames Street.
3. Carried: C-207 Ford's shape and C-211 Buick drivers, C-210 frame rate `?fps=1` on Harbour and Thames Streets, C-098 d, C-014/C-015 (0D), U-041 (1a), U-079 (1e), U-078 (1f) (texts in `git show b7f245f:PLAN_TONIGHT.md` and `git show 2602901:PLAN_TONIGHT.md`).
4. Voice: not needed tonight (no voice file changed on main since the 27 Dec measurement, PENDING P-52).

## Gemini workload (small passes, each pushable alone)
Every prompt opens: "Claude has pulled main into this workspace (Step 1 Pull done; merged Claude PRs are in); the workspace must be at main <sha>. Edit only the files this pass names under Files; every other file is off limits, package and lock files included. Do not edit FIXES_AUDIT.md, and add nothing under changes/ or entries/: Claude writes the change note for this pass." and ends: "Do not run the full npm test suite. Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Common rules, in passes 1 and 2: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no sale or giving of drink, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the speaker's own things and memories, or the thing that triggers its pool; never a street, building, animal, person, view, mud or onlooker that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export except the literals this pass names. Read the speaker's entry in PERSONALITIES.md, the rules at the top of src/sim/driverLines.ts (LONGEST_LINE 110) and all the lines of the pool first; each new line is a different idea, in one breath, under 110 characters."

**Order: 1, 2, 3.** Premises read on c219f9f at 15:25 NZ (`git show origin/main:src/sim/driverLines.ts`, 205 lines). `bump` is the same RideEvent as the passengers' and the company's (roster.ts `RideEvent`): it fires when the car has knocked into something (C-171), never on a hole in the road.

- **Pass 1 (S): Archie's knock, speeding and skid lines to six (driverLines.ts).** Files: `src/sim/driverLines.ts`. Body: "In DRIVER_LINES.archie.driving: (a) pool `bump` fires when the car has knocked into something (a wall, a post, a cart), never on a hole in the road. Reword only the entry 'The road said something. I did not quite catch it.' so that it fits a knock (it now blames the road); keep Archie's voice (cheerful, never at fault, always about to explain). (b) Add one line at the end of each of `bump`, `speeding` and `skid` so that each holds 6. Change no other entry." Premise: archie bump 5, speeding 5, skid 5 (counted 15:25); the bump line at driverLines.ts ~62.
- **Pass 2 (S): Miss Upperlip's knock, speeding and skid lines to six (driverLines.ts).** Files: `src/sim/driverLines.ts`. Body: "In DRIVER_LINES.upperlip.driving: (a) pool `bump` fires when the car has knocked into something, never on a hole in the road. Reword only the entry 'The road is not what it was. It was never very good.' so that it fits a knock (it now blames the road). (b) In `speeding`, reword only the entry 'Eleven was ample.' so that it names no figure or speed; keep it as short and as dry. (c) Add one line at the end of each of `bump`, `speeding` and `skid` so that each holds 6. Miss Upperlip: exact, no contractions, strict temperance; the joke is her certainty, never the faith. Change no other entry." Premise: upperlip bump 5, speeding 5, skid 5; 'Eleven was ample.' is a speed figure (no by-law figure is sourced: PENDING P-3, P-20). Only after pass 1 was pushed (same file).
- **Pass 3 (S, docs): TOUCHES.md.** Files: `TOUCHES.md`. No common rules. Body: "In the Varied lines section, 'Current pool sizes', Talking drivers bullet: set `archie` and `upperlip` `bump`, `speeding` and `skid` to the counts the code now holds in src/sim/driverLines.ts (count them). Change nothing else. Do not edit code." Only after passes 1 and 2 were pushed; if only pass 1 was, set archie's counts only.

Volume: three passes (about 2-3 Gemini minutes). If quota remains, stop. No pass added from research on file: no HISTORY.md row with sign or text work waits for Gemini (nothing new on HISTORY.md since 28 Dec; #238's H-174 is built already).

## NOT BEFORE Thu 31 Dec, 21:16 (Gilles, Mon 28 Dec 11:54 NZ: "we will wait until Thursday"; PENDING P-51)
EXTRA five street people, Flow + Meshy -> staged (C-141): `staged/street-bodies-2026-12-27/run-block.md`, Meshy signed in first. Do not run tonight.

## Not in tonight's run
Blender fits (P-9 hand first, then P-38, P-39, U-019, outfits, C-136): one fit per Mac session; P-9 not done at today's 15:16 (re-dated, SCHEDULE.md 30 Dec block). C-126 POV 1 fetch: Thu 31 15:16.
