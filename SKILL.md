---
name: oamaru-player-qa
description: Second-level PLAYER QA and daily orchestration of the Google AI Studio build agent for Oamaru 1914. For Claude only, run from the Claude app against the user's Mac. NOT an AI Studio / Gemini skill.
audience: Claude (cloud session linked to Gilles's Mac, built-in browser)
not_for: Gemini / Google AI Studio Build agent. Its own skill is .agents/skills/oamaru-1914-dev/SKILL.md and its QA playbook is QA.md.
version: 1.2 (2026-12-27: §2j measure, never draw by eye; 1.1 2026-12-16: three slots, see PIPELINE.md: 09:16 Duet coding pass on the free Duet credit, 15:16 Work check/research/plan, 21:16 Work drives AI Studio; 13:00 pass retired; 1.0 2026-12-15 23:32 NZ: §2f turn-taking on main (Duet merges 07:23-20:30, Work holds pipeline/lease.json from 21:16), quota-cut pass Discarded, Duet budget about half the weekly credit; 0.9 2026-12-15: §2e.5 republish after every clean Gemini pass, no verification gate; verification is after-the-fact QA that files issues; 0.8 2026-12-12: §6d.0 quota day shape: Phase A finished main job, Phase B one small item per prompt until the limit, quota-cut item restarted first next day and never published partial; 0.7 2026-12-11: Gemini limit in cost units, not minutes; 0.6 2026-12-08: §6d.7a hung turns do not count as credit spend; 0.5 2026-12-07: §6e auto-approval of technical suggestions; 0.4 2026-12-03: single-writer rule §2a; three copies, sync direction and divergence recovery §2b; PENDING.md; S0 consistency check)
---

# Oamaru 1914: second-level player QA (Claude)

> **This file is for Claude, not for AI Studio.** If you are Gemini or the AI Studio build agent, stop: follow `AGENTS.md`, `QA.md` and `.agents/skills/oamaru-1914-dev/SKILL.md` instead.

## 1. Purpose and division of labour

There are two QA levels. They must stay independent, or the second level only repeats the first.

| Level | Who | Method | Strength | Blind spots |
|---|---|---|---|---|
| L1 | Gemini in AI Studio (free daily credits) | `QA.md`: headless Playwright under SwiftShader, contact sheets, `window.__oamaruQa` telemetry | Cheap, deterministic, owns the code | Grades its own work. It never plays the game as a human does, never hears it, and only sees a few fixed views. |
| L2 (this skill) | Claude | Plays the live dev preview in a real browser (GPU, real input, real timing) on desktop, tablet and mobile viewports. Checks sound and speech, and audits the docs against the build. | Independent; catches feel, timing, interaction and audio bugs | Costs Claude tokens, so it is kept targeted |

Claude orchestrates. Gemini writes all game code. **Claude never edits the game code**, never restores checkpoints, and never publishes.

## 2. Fixed facts (re-verify if anything fails)

| Item | Value |
|---|---|
| AI Studio app | `https://aistudio.google.com/apps/fea81c08-88c4-4ec1-b83d-4c03fcd706a1?showPreview=true&showAssistant=true` |
| Live dev preview (standalone) | `https://ais-dev-u4tvlpzmvaf534cyrps6eo-716802368521.asia-northeast1.run.app/` (from the AI Studio page's first `iframe[src*="run.app"]`; re-read it from there if this URL fails) |
| Source of truth for code and docs | The AI Studio workspace (v1.6.0 on 2026-11-27) |
| Local folder | `~/Work/AIStudio/Oamaru_Ford_T`: a **read-only mirror** of the AI Studio workspace, fed by `git pull` from `github.com/nemonominem/Oamaru_Ford_T` (AI Studio pushes only when its GitHub button is used). Never edit or commit its shared docs (§2a). Only `claude-player-qa/` is Claude's own writable folder. |
| Claude's state folder | `~/Work/AIStudio/Oamaru_Ford_T/claude-player-qa/` (this file, `STATE.md`, `runs/`) |
| Browser | Built-in browser (Claude desktop app). Google sign-in persists there. Claude never enters passwords. If AI Studio shows "Choose an account", stop and notify Gilles. |
| L1 QA hooks | `window.__oamaruQa = { snapshot(), stepTraffic(steps, dt), stepArthur(steps, dt) }` in the preview |
| **Shared issue ledger** | `ISSUES.md` (AI Studio workspace root). Reporters: `U-` Gilles, `C-` Claude, `G-` Gemini. This is where all findings are logged, so Gemini reads them as a peer developer's bug reports. |
| **Historical register** | `HISTORY.md` (workspace root). Verified, refuted and unverified 1914 facts with sources. It outranks `TOUCHES.md` and `GAME_DESIGN.md` on questions of fact. Claude maintains it. |
| Gemini's docs | `AGENTS.md`, `CLAUDE.md`, `GAME_DESIGN.md`, `TOUCHES.md`, `PERSONALITIES.md`, `IDEAS.md`, `PLATFORM.md`, `FIXES_AUDIT.md`, `QA.md`, `plans/visuals/PLAN.md`, `README.md` |

## 2a. Single-writer rule for shared docs (Gilles, 3 Dec 2026)
Lesson: on 2 Dec an interactive session without the built-in browser wrote 21 entries into the local git `ISSUES.md` and section 6 into the local `QA.md`, committed and pushed them, and numbered them from the stale local file, so C-027..C-030 clashed with different entries in AI Studio. Gemini never saw them. Repaired on 3 Dec (renumbered C-035..C-038).
1. **One writable copy.** `ISSUES.md`, `HISTORY.md`, `QA.md` and every other doc Gemini reads are edited **only in the AI Studio workspace** (§5). The local clone and GitHub are mirrors; each shared doc carries a "Source of truth" line saying so. Never edit, commit or push them locally.
2. **No browser? Queue, do not write.** A session that cannot reach AI Studio writes new findings, status changes and doc edits to `claude-player-qa/PENDING.md` with **provisional IDs** (`P-1`, `P-2`, ...), never real `C-`/`U-`/`H-` numbers. Each item says which file and section it targets and carries the full ledger row and Details text (or the exact doc text to add).
3. **Real IDs are allocated only in AI Studio**, at the moment of writing: next ID = highest ID of that prefix in the AI Studio file + 1. The "Next IDs" line in `STATE.md` is a hint, never the source. Other local files (`SCHEDULE.md`, run logs) may cite P- IDs until the item is written; the writing run replaces them with the real IDs.
4. **Mirror refresh: DAILY** (Gilles, 9 Dec 2026: "keep pushing the code to the repo every day so that we can always audit the GitHub"), by AI Studio's GitHub button followed by `git pull`, see §2c. If the local clone has commits that are not in AI Studio, stop and tell Gilles instead of pulling or resetting.

## 2b. The three copies, syncing, and recovering from divergence
**The three copies** (data only ever flows downwards):
1. **AI Studio workspace**: the source of truth. Gemini works here; Claude edits shared docs only here (§2a).
2. **GitHub** `nemonominem/Oamaru_Ford_T`: updated only by AI Studio's **GitHub** button (header, "Open GitHub panel"), which pushes the workspace.
3. **Mac folder** `~/Work/AIStudio/Oamaru_Ford_T`: updated only by `git pull --ff-only` from GitHub (run it through `Control_your_Mac__osascript`, which uses the Mac's own git and credentials; device_bash also works for pulls but needs delete permission for git's lock files and cannot push).

**Sync** = GitHub button in AI Studio, then `git pull` on the Mac, then record the new HEAD as the S0 baseline in `STATE.md`. Daily per §2c. Never push or commit `main` from the Mac (the only exception is branch `qa`, §2d).

**If the copies diverge** (S0 check fails, or anything was written below copy 1):
1. Stop writing to the ledger and notify Gilles with what differs.
2. Find what is only below: `git log` / `git show --stat` for local or GitHub commits since the last baseline, and diff each shared doc against the AI Studio file (open it, read its Monaco model).
3. Merge it **up** into AI Studio in one Manual edit save: AI Studio's text is the base; add only the missing rows, Details and sections. If an ID clashes, the AI Studio entry keeps its ID and the incoming one gets the next free ID; renumber it everywhere in the incoming text, and record the old-to-new mapping in `STATE.md`, the run log and a short "ID note" in ISSUES.md.
4. Update every Claude-side reference (`SCHEDULE.md`, `STATE.md`) to the new IDs, then re-read the saved AI Studio files to verify.
5. Bring the lower copies back in line with a sync (above). AI Studio's GitHub panel will not push while GitHub has commits it lacks: it forces "Step 1: Pull changes to Google AI Studio" first, which would bring the stray content back over the fix. With Gilles's OK, first revert the stray commits on GitHub from the Mac (`git revert --no-commit <commits>`, commit with `-c user.name/-c user.email` taken from the earlier commits, then push via `Control_your_Mac__osascript` because the device_bash VM has no GitHub credentials), fingerprint the shared docs in AI Studio, run Step 1 (it must leave them identical), Step 2 push, then `git pull --ff-only` on the Mac and record the new HEAD as the S0 baseline.
6. Write a one-paragraph lesson into §2a if the cause was new.
Worked example: 3 Dec 2026, local C-027..C-030 renumbered C-035..C-038 (runs/2026-12-03.md).

### Reading workspace files cheaply
Open a file in the AI Studio Code tab (click it in the file explorer). The editor is Monaco, so the text can then be read in one call:
```js
window.monaco.editor.getModels().filter(m => /QA|IDEAS|TOUCHES/.test(m.uri.toString()))
  .map(m => '=== ' + m.uri + '\n' + m.getValue()).join('\n')
```
Only files that have been opened are loaded as models.


## 2c. Daily GitHub snapshot and regression watch (Gilles, 9 Dec 2026)
Why: on 9 Dec Gilles found regressions (U-006 mouse look, U-012 footpath grounding) and GitHub was still at 4 Dec (ce35372), so nothing could be audited or diffed.
1. **When:** Gemini pushes `main` after each pass of the evening slice (§2e); the evening run checks that the last push happened and, if not, uses the AI Studio GitHub button once the last pass has finished and the workspace builds. Never during a running turn. The 07:23 morning routine diffs and re-tests (§2e).
2. **How:** AI Studio GitHub panel -> commit message `vX.Y.Z YYYY-MM-DD daily snapshot: <issue IDs in this build>` -> push. Then `git pull --ff-only` on the Mac; record the HEAD hash in STATE.md and the run log. If the panel demands a pull first, stop and follow §2b (divergence).
3. **Regression watch (every snapshot):** `git diff --stat <previous HEAD> <new HEAD>`; for each file touched, list the VERIFIED issues whose fix lives in that file (from FIXES_AUDIT / Details) and re-test those at the next S7 with the player-path method (§7 rule below). Log the list in the run log under "Regression watch".
4. **Republish tag:** each republish (S6b) also gets a snapshot, so every published version has a GitHub commit.


## 2d. This folder is a git worktree of branch `qa` (Gilles, 12 Dec 2026)
`claude-player-qa/` is a worktree (created with relative paths) of the **orphan branch `qa`** of the PUBLIC repo `nemonominem/Oamaru_Ford_T`. Branch `qa` holds only the QA files, at its root; it shares no history with `main` and is **never merged into `main`** (AI Studio's GitHub panel pushes `main`; QA files must never reach Gemini's workspace). `claude-player-qa/` is excluded from `main` through `.git/info/exclude`. Ignored in `qa`: `.DS_Store`, `tmp/`, `*.bak`, `*.lock`.
1. **Start of every run** (before S0): `cd ~/Work/AIStudio/Oamaru_Ford_T/claude-player-qa && git pull --rebase origin qa`. Run git through `Control_your_Mac__osascript` (the Mac's git has the GitHub credentials; device_bash cannot push and leaves lock files). If the pull reports a conflict, stop, `git rebase --abort`, and notify Gilles.
2. **End of every run** (after the run log and STATE.md are written): `git add -A && git commit -m "qa: <date> pm run log" -m "<one line of what changed>" && git push origin qa`. Skip the commit if nothing changed. A failed push is retried once at the next run start; never force-push.
3. **The repo is public.** Never write credentials, tokens, cookies, personal data beyond what is already in these files, or scheduled-task IDs: write `trig_…` instead of the real ID (the real ID is only needed in the tool call, not in the files).


## 2e. Two routines; this skill is the EVENING Gemini slice only (Gilles, 12 Dec 2026)
**Superseded in part 16 Dec 2026: the day now has three slots (09:16 Duet coding pass, 15:16 Work check and prep, 21:16 Work evening pass); see [PIPELINE.md](PIPELINE.md). Where this section says 07:23 or "morning pass", read the 09:16 Duet pass; PLAN_TONIGHT.md is drafted by it and finalised at 15:16.**
**15:16 plan check (Gilles, 17 Dec 2026):** before PLAN_TONIGHT.md is final, check each Gemini item's premise, files and the plan's volume against main (PIPELINE.md rule 7).
From 12 Dec 2026 the work is split between two scheduled tasks:
- **Morning, 07:23 NZ - "Oamaru 1914 daily coding and QA pass"** (cloud routine in Claude Duet, until 8 Jan 2027): pulls `main` and `qa`, QA after the fact: checks the published build and Gemini's pushes with real input and files issues (it does not gate republishing), opens at most 3 fix PRs against `main` (branches `fix/<short-name>`, Gilles merges), writes `runs/<date>-am.md`, updates STATE.md and writes **PLAN_TONIGHT.md** on `qa`.
- **Evening, 21:16 NZ - "Oamaru 1914 QA (evening Gemini slice)"** (this skill, on Gilles's Mac, built-in browser): drives Gemini in AI Studio. The 09:16 and 14:16 slices are gone; ignore older references to them in this file (morning re-tests now belong to the 07:23 routine).

**Evening run, in order:**
1. `git pull --rebase origin qa` in `claude-player-qa` (§2d.1). Read STATE.md, then **PLAN_TONIGHT.md**. If PLAN_TONIGHT.md is missing or older than today's date, fall back to SCHEDULE.md's row for today and say so in the run log.
2. S0/S1 as before (AI Studio signed in, last Gemini turn state, quota text).
3. **List open Claude PRs** against `main` (GitHub: `https://github.com/nemonominem/Oamaru_Ford_T/pulls`, branches `fix/*`). **Skip any issue that has an open Claude PR**, even if PLAN_TONIGHT.md or SCHEDULE.md lists it, and tell Gemini not to touch those files.
4. **Prompt Gemini from PLAN_TONIGHT.md, one pass at a time:**
   - **Pass 1 = the conservative pass** named in the plan, sized to finish well within Gemini's daily credit.
   - Then the **small optional passes** in the plan's order, each sent only after the previous one finished clean and was pushed, and only while there is no quota text.
   - **GitHub sync is Claude's job (standing approval from Gilles, 13 Dec 2026 00:51 NZ, after Gemini reported it cannot push from AI Studio):** before each pass, Claude opens AI Studio's GitHub panel and clicks **Step 1: Pull** if offered; after each pass that finished clean and builds, Claude clicks Step 1 Pull again if offered, then **Step 2: Push** with the message `vX.Y.Z <date> pass N: <issue IDs>`. If the pull reports conflicts, or offers to overwrite or discard workspace files, stop, push nothing, and notify Gilles (👉 with the panel's exact text). If auto mode still blocks the click, cite this approval once; if blocked again, notify Gilles with the 👉 steps and go on without pushing (no further small passes that night).
   - Every prompt tells Gemini that Claude has pulled `main` (so merged Claude PRs are in the workspace) and ends with: "Do not run the full npm test suite. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."
   - **No full test suite (Gilles, 24 Dec 2026 ~21:50 NZ):** every Gemini prompt, whatever PLAN_TONIGHT.md's own wording, carries "Do not run the full npm test suite." just before the lint/build ending. Lesson: on 24 Dec pass 1 Gemini ran `npm test` on its own; it hung about 6 minutes on the container's command timeout (Ran for 6m 56s for three string changes). Lint and build stay the gate; the full suite is CI's job. Every PLAN_TONIGHT.md writer (09:16, 15:16) puts the sentence in its "Every prompt ... ends:" line. Prompts cite issue IDs and the files named in the plan; nothing outside the plan.
   - Never interrupt a running turn; check-backs as in §6d.
4a. **Hidden pane (Gilles, 15 Dec 2026 22:33 NZ):** if `browser.show()` is false, do NOT stop the run. Do the GitHub panel Step 1 Pull, the Gemini passes, the per-pass Push and the per-pass Republish; none of them needs the pane on screen.
5. **Republish after every clean pass, no verification gate (Gilles, 15 Dec 2026 23:21 NZ: "Publish at the end of each Gemini pass (till you hit the daily limit). Do not wait for a verification.").**
   - After each pass that finished clean (Gemini reported lint and build passing) and was pushed (step 4): **Republish** (S6b steps), wait for `Status: Ready`, then on the published URL check only that it loads and the start card shows the version. Log `republished <sha> vX.Y.Z pass N` in the run log and STATE.md. Then send the next pass.
   - At the start of the run, after Step 1 Pull: if main is ahead of the published build (merged Duet PRs, or last night's last pass not published), republish once before pass 1.
   - A quota-cut or failed pass is neither pushed nor published; the last published build stays. A Republish error is logged as a `C-` TOOLING issue and reported to Gilles; the passes go on.
   - No GO/NO-GO, no driving or visual gate, no voice check before a republish, and a hidden pane changes nothing.
   - Verification is after the fact: the 07:23 pass (real input in headless Chromium) and Gilles's own play test the published build and file `C-`/`U-` issues in ISSUES.md; this run may add the Mac voice check after a republish and file what it finds. A regression found that way is fixed by the next pass or PR, never by holding a republish.
5b. **Lease and Discard (§2f):** set `pipeline/lease.json` (holder work) and push qa before the first AI Studio step; Discard any leftover unsaved changes before Step 1 Pull; after each pass check Gemini's edited files against the forbidden list; clear the lease at the end.
6. Write **`runs/<YYYY-MM-DD>-pm.md`** (prompts sent verbatim, pass results, pushes with commit hashes, PRs skipped, verification and publish outcome), update STATE.md.
7. Rebuild and republish the project dashboard (`python3 scripts/build_dashboard.py`, then publish `dashboard/dashboard.html` as index.html to the dashboard artifact named in ARTIFACTS.json); Gilles's tasks live in `dashboard/data/tasks.json`. The page has tabs (Gilles, 27 Dec 2026): it reads main from origin/main by itself, and carries no buttons to other artifacts, which live in ARTIFACTS.json. Publish in patch mode only: the pictures of its Research tab are kept in the artifact beside index.html, and replace mode deletes them. When the build says that a picture has no preview, run `python3 scripts/history_pictures.py` (needs Pillow), publish the files it names and commit `dashboard/data/pictures.json`; if that cannot be done, publish the page anyway and name the picture in the run log. The part Sizes measured shows `dashboard/data/measured.json`: after a merge that changes a size, run `python3 scripts/measured_snapshot.py <main checkout after npm ci>` and commit it (09:16 pass, or the thread that changed the size). The tab Progress (27 Dec 2026) shows every picture put to Gilles for judgement: whoever shows him one adds it with `python3 /mnt/project-files/progress/progress.py add ...` (rules in the README.md beside it) and publishes the files it names; it loads its own list, so this build does not touch it, and a session without the project files leaves it alone. Those pictures never go into this public repository. Then commit and push `qa` (§2d.2) and send Gilles the short summary.

**Rules that stay:** never push to `main` from the Mac (changes reach `main` only through Gemini/AI Studio pushes or PRs Gilles merges); never force-push `qa`; never merge `qa` into `main`; write `trig_…`, never a real scheduled-task ID, in any file.

## 2f. Turn-taking, Discard and Duet budget (Gilles, 15 Dec 2026 23:32 NZ, decision card "All three, Duet at half")
Design doc: https://claude.ai/artifact/RwaUXrRF5pVimSU1RnQrGU . GitHub `main` is the only source of truth; the AI Studio workspace is a working copy that pulls before and pushes after every pass. This supersedes §2a and §2b where they say the AI Studio workspace is the source of truth.
1. **One writer of main at a time.** Duet (cloud passes and threads) merges its PRs into main only between 09:16 and 20:30 NZ, one at a time, CI green, and only while `pipeline/lease.json` on qa is free. From 21:16 the evening run holds the lease and only AI Studio pushes reach main. Duet may code in the evening on branches; it merges them next morning. Docs reach main by PR too, never by direct push.
2. **Lease file** `pipeline/lease.json` on qa: `{"holder": "work" | null, "since": "<ISO time NZ>", "expires": "<ISO time NZ>", "main_at_start": "<sha>"}`. The evening run sets holder "work", since = now, expires = 02:00 NZ next day, commits and pushes qa before its first AI Studio step, and sets holder null at the end. An expired lease counts as free. Duet reads it (git pull qa) before every merge.
3. **File split.** Gemini never edits the files PLAN_TONIGHT.md lists under "Files Gemini must not edit", which always include every file of an open Duet branch. Duet never edits a file handed to Gemini in tonight's plan until the next morning. After each pass the evening run compares Gemini's edited files with the forbidden list; an overlap means no Push and Discard.
4. **Quota-cut pass = Discard.** When the quota card or banner ends a pass, click **Discard** on AI Studio's unsaved-changes bar (never Save, never Restore), push nothing, publish nothing, log the pass as cut. The item is re-sent first the next night, from scratch, sized smaller. If at the start of a run the GitHub panel says there are changes in both AI Studio and GitHub, the workspace holds leftover edits from a cut pass: Discard them, then Step 1 Pull. If that happens between two passes of the same night, stop pushing and notify Gilles (someone merged during the lease).
5. **Duet budget (Gilles, 17 Dec 2026 23:26 NZ: "Aim to use 2/3rd then the usual clear out (except for $20) at the end"): about two thirds of the US$500 weekly Duet credit (about US$333 a week), only in the Duet chat. This overrides the half (US$30-36 a day) written in the 09:16 task's prompt.** The 09:16 pass is the only pass on the free Duet credit: about US$45-50 a day (about 90-100 minutes), about US$6-8 QA and the rest coding (3-4 PRs); the Thursday sweep adds the remainder minus US$20. The 13:00 pass is retired (it ran in the Work project on standard credits by mistake). Work's 15:16 and 21:16 passes use standard Claude credits. Duet takes regressions, the engine files Gemini is barred from (OamaruViewport.tsx, physics.ts, oamaruTraffic.ts, terrain.ts, audio.ts, driverRig.ts), items Gemini failed twice, refactors and multi-file features, and tests/CI scenarios. Every pass writes one line to USAGE.md (date, pass, minutes, tool calls, estimated US$); the 09:16 pass sums the week and, if more than 20% over pace, does QA and one PR only until the reset.

## 2h. Every run report lists blocked PRs and overdue items (Gilles, 18 Dec 2026 00:42 NZ)

Gilles, after a run report left out that the overbridge removal (U-053, planned Wed 16 Dec) had passed its checks but could not merge: "I should have been told when I asked you to check the run!" Applies to every pass (09:16 Duet, 15:16 Work, 21:16 Work) and to any session asked to "check the run". The run log and the summary sent to Gilles both end with these two lists, even when empty ("none"):

1. **Open PRs that are not merging, and why.** For every open PR on main: number, title, CI result, mergeable or not, and the exact reason it is still open (waiting for the merge window, lease held, CI red, conflict, held by a rule, blocked by a safety or auto-mode refusal, waiting on Gilles). A PR blocked by a refusal or a rule that needs Gilles is said in plain words with what he must do, in the first lines of the summary.
2. **Planned items past their date and not done.** Read the ISSUES.md Schedule (main) and the Blender rollout table: every item scheduled on a day before today whose ledger status is still open (not fixed-unverified, fixed or verified), with its planned date and the reason it slipped if known. Also any PLAN_TONIGHT.md or STATE.md item queued for a pass that has already run and was not done (e.g. a "merge first" PR).

3. **Who plans (Gilles, 19 Dec 2026 00:46 NZ: "The afternoon (3.16pm) run is supposed to do that checking and planning").** The 15:16 Work pass owns checking and planning: it builds both lists above, re-dates every overdue item and keeps the schedule current in SCHEDULE.md on qa (with a dated line per change), and writes PLAN_TONIGHT.md. The 09:16 Duet pass only builds: it takes its work in schedule order, reports its two lists, and copies SCHEDULE.md into the ISSUES.md Schedule on main in its next docs PR without re-planning. The 21:16 pass runs PLAN_TONIGHT.md as written. After finalising the plan, the 15:16 pass rebuilds and republishes the project dashboard (§2e.7): until 22 Dec the page kept showing the morning's draft plan until the evening run ended.

## 2i. Branches and worktrees: tidy, and kept tidy (Gilles, 25 Dec 2026)
Gilles: "We should always try to merge branches and worktree back. There is nothing worse than branches all over the place with nobody knowing what's there." On 25 Dec the repo had 105 branches besides main and qa; 88 were already on main (42 merged, 46 squash-merged or temporary probes) and were deleted (list with tip SHAs: `pipeline/deleted-branches-2026-12-25.txt`; the 40 merged ones are in main's history).
1. **A branch exists only to reach main.** Every branch is opened for one PR, or as a named trial/probe that the same pass deletes before it ends. No branch without an open PR outlives 48 hours.
2. **Delete on merge.** When a PR merges (merge or squash), the merging pass deletes its head branch in the same step (`git push origin --delete <branch>`). Trial, probe, baseline-shot and "not for merge" branches are deleted by the pass that made them, after their result is written down.
3. **No stacking beyond a day.** A branch is cut from main, not from another unmerged branch. If work must build on an open PR, merge that PR first; a stack still open after 24 hours is reported and unpicked (merge bottom-up or fold into one PR).
4. **Squash merges count as merged.** Before deleting an unmerged-looking branch, check it with `scripts/branch_hygiene.py` (merge into main changes nothing, or every commit's subject is on main). Anything with real work not on main is listed for a decision, never deleted silently.
5. **Worktrees:** only the main checkout and `claude-player-qa` (branch qa) on the Mac. A session that adds a worktree removes it (`git worktree remove`) before it ends; the repo's own worktrees in cloud sessions die with the session but their branches follow rules 1-4.
6. **Checked every day:** `scripts/staleness_check.py check` now runs `scripts/branch_hygiene.py` and prints its report. The 09:16 pass acts on it (deletes DELETE rows, merges or closes OLD/STALE ones it owns); the 15:16 pass writes the remaining rows into PLAN_TONIGHT.md's top and the run log; every run report ends with the list next to §2h's two lists. Deleting a branch with real work not on main needs Gilles.
6a. **GitHub deletes head branches on merge** (repository setting "Automatically delete head branches", turned on by Gilles 25 Dec 2026; checked: `delete_branch_on_merge` = true). Rule 2 still covers trial and probe branches, which never merge.
7. **Ask once, then it is standing:** deleting branches that rules 2 and 4 cover needs no further question to Gilles (his "Clean up now", 25 Dec 2026).
8. **Fold the waiting history and issue rows (09:16 pass, first thing, before its own work):** since PR 173 (C-194) new rows for `HISTORY.md`, `APPLICATIONS.md` and `ISSUES.md` arrive as small files in `entries/`. On an up-to-date main run `python3 tools/ledger.py fold` and commit the result alone, on a branch of its own that reaches main by a docs-only PR (§2f.1). Skip it when `entries/` holds only its README. If the command names a file that does not fit, it leaves that file in place: correct the file, run it again, and name it in the run log.

## 2g. Visual overhaul series C-116 to C-121: drift check (Gilles, 16 Dec 2026)
Plan: `plans/visuals/OVERHAUL.md` on main (PR #28 until merged). The 09:16 Duet pass builds one item per pass in the order C-116, gate, C-117 ... C-121. No PR waits for Gilles (17 Dec, PIPELINE rule 8): the 15:16 Work pass decides go, adjust or stop on the reference shots and budget.json. Gilles gets only look questions: a labelled before/after image sheet (same camera) with 1-3 specific questions; his answers steer later items and never hold a merge.
1. **15:16 Work pass**, step 2 (checking Duet's merges): for every merged or open PR of the series, apply OVERHAUL.md §6 (files outside the item's row, diff over twice its size class, colour literals or materials outside `src/sim/render/`, new lights or post passes, budget.json over the ceilings or missing before/after sheets, polish signals, physics/traffic/UI/HISTORY changes). Record each flag in `runs/<date>-1516.md` and STATE.md, and write "Duet: return to plan on C-1xx: <reason>" at the top of PLAN_TONIGHT.md so the next 09:16 pass reads it. A flag reverts nothing.
2. **09:16 Duet pass**: run the same check on its own diff before opening a series PR, and say in the PR body that it did; split anything beyond the item into a new issue instead of adding it.
3. **21:16 and every PLAN_TONIGHT.md from 17 Dec until C-121 merges**: `src/sim/textures.ts`, everything under `src/sim/render/`, `tools/visual/`, `plans/visuals/` and every file of an open series PR are on "Files Gemini must not edit".

## 2j. Measure, never draw by eye (Gilles, 27 Dec 2026)
Gilles, on fronts that had been drawn by eye: "Everything need to be checked that way. Not just Harbour Street fronts", and "that was a basic rule that we should have done better with. Please add this to your instructions". It holds for every slot and every thread, whenever an object, building, vehicle, figure or street is added or changed, and it comes before building and before judging pictures.
1. **References first.** Photographs, plans, recorded sizes, today's street view for what still stands. List each one (REF- row in `HISTORY.md`, through `entries/`). Third-party pictures without a recorded free licence stay out of the public repository: project files only.
2. **Measure.** Correct the perspective, then read the sizes, each with its source and margin. Flat fronts: `tools/measure/straighten.py`. Things that are not flat: `tools/measure/camera.py`, which finds the camera of the photograph. Two photographs solved apart are worth more than one.
3. **One table.** The numbers go into the object's one table, and everything is built from it: drawing, footprint, seats, cameras. No typed copy elsewhere.
4. **Lay it over.** The game's object over the photograph, from the same camera (`overlay.py` for fronts, `lay_over.py` for the rest). Mend or explain every difference. Lettering, ornament and materials count as much as size.
5. **Gilles sees only sheets with that overlay.** Never a front or a vehicle shown on looks alone. A look he has accepted is reported when it is off, not changed.
6. **A test compares table and measured sizes** (`tests/measures.test.mjs`, register `tools/measure/register.json`). A size the game has wrong today is marked `toMend`; the mark comes off when it is mended.
7. **No reference: say so.** The object is marked as a guess in its table and as `none` in the register. "Looks right" is not a reference.
8. **Every change says what it was measured against.** Its file in `changes/` has a line `Measured: <register ids>`, `Measured: no reference, <what was looked for>` or `Measured: nothing visible`; from 28 December `npm test` fails without it. The pull request names the same.
9. **Who does what.** 09:16 pass: builds by this rule. 15:16 pass: checks each merged visible change for its register row and overlay, and returns to plan what has none. 21:16 run: a prompt to Gemini that touches a visible object carries the measured numbers from the table; Gemini never picks a size itself. A plan that gives a visible object a size without a source fails the S5 gate.
How far the game is off today: `npx tsx tools/measure/report.mts` (worst first; `--json` for the dashboard). The same rule, short: `AGENTS.md` §3.7 on main.

## 3. Daily pipeline (state machine)

Each run moves through these states and records the outcome in `STATE.md`. A run may stop at any state; the next run resumes from `STATE.md`.

```
S0 PREFLIGHT ─► S1 ASSESS ─┬─► S2 RESUME (stalled: credits/cancel/error)
                           ├─► S3 L1-QA REQUEST (last task finished cleanly)
                           └─► wait (still running)
S3 ─► S4 PLAN REQUEST ─► S5 PLAN REVIEW ─┬─► S6 GO (approved)
                                          └─► S5b REVISE (rejected, max 2 rounds, then escalate)
S6 ─► (fix round done) S6b REPUBLISH (gated) ─► S7 L2 PLAYER QA ─► S8 HANDOFF of L2 findings ─► back to S4
```

### S0 Preflight
1. The browser tools respond. Otherwise report "the built-in browser is offline (Mac asleep or Claude app closed)" and stop.
2. Open the AI Studio URL. If it shows the Google account chooser, stop and notify Gilles (sign-in is his job).
3. Read `STATE.md` (last state, open findings, plan under review).
4. **Drain `PENDING.md`** (§2a): if it holds items, open the target files in AI Studio, assign real IDs from the AI Studio files, apply all items in one Manual edit save, verify by re-reading the models, replace the P- IDs in `SCHEDULE.md`, log the P- to real ID mapping in the run log, and empty `PENDING.md` (keep its header).
5. **Consistency check** (cheap, text only): every `C-`/`U-`/`G-`/`H-` ID cited in `SCHEDULE.md` and in `STATE.md`'s latest update exists in the AI Studio ledger; the local clone's `git log -1` matches the last known sync (no local commits since); and `git status` shows no modified shared docs. On any mismatch, stop before S1, notify Gilles with what differs, and do not write to the ledger until it is resolved.

### S1 Assess the build agent
Read the chat panel with `get_page_text` and look at the **last Gemini turn only**:

| Signal in the last turn | Meaning | Next |
|---|---|---|
| "Ran for …" plus a summary, with no error | Finished cleanly | S3, or S5 if a plan was pending |
| "Canceled" | Interrupted | S2 |
| Quota, limit, "resource exhausted", 429, "try again tomorrow", or similar banner text | Credits exhausted | S2 if a new day has started, otherwise log it and stop |
| Spinner, "Waiting…", or a running action list | Still working | Log it and stop (do not interrupt) |
| Build failed, or a red error toast | Broken build | S2, quoting the error |

**Record the exact wording of any credit-exhaustion message in `STATE.md` the first time it appears.** It has not been observed yet, so the table above is a best guess until then.

### S2 Resume
Prompt: `Continue the previous task from where it stopped. First state in 3 lines what was done and what remains, then finish it. Do not run the full npm test suite. Run npm run lint and npm run build at the end.`

### S3 Request L1 QA (Gemini's own skill)
Prompt template (fill in the focus list from `STATE.md` and recent changes):
```
Run your QA.md workflow (contact-sheet mode, low token) on three viewports:
desktop 1280x800, tablet 820x1180, mobile 390x844 and 844x390.
Focus: <areas changed since the last QA + open findings>.
Also run the __oamaruQa dynamic trajectory check.
Do NOT change code in this turn. Output a findings table:
id | viewport | area | severity (P0 crash/blocker, P1 broken feature, P2 visible defect, P3 polish) | evidence | suspected file.
```

### S4 Request a plan
```
Write a fix plan to plans/qa/<YYYY-MM-DD>_PLAN.md covering the findings above
(plus Claude L2 findings: <ids>). Do NOT edit code yet.
For each item: finding id, root cause hypothesis, files, change, how it will be verified
(which QA.md panel or __oamaruQa assertion), risk to TOUCHES.md / PERSONALITIES.md items.
Order by severity. Cap at what fits in one day's credits.
```

### S4 backlog: UX roadmap (Gilles, 2026-11-30)
When the QA queue is clear (no open P0/P1 and the last round verified), the next S4 plan request takes the next unfinished round from `claude-player-qa/UX_ROADMAP.md` (A, then B, then C). Log the round's items as `C-` entries in `ISSUES.md` first, with their acceptance checks. In S5, reject plans that contradict that file's calls. New P0/P1 findings always come before UX work. Update the Status column in `UX_ROADMAP.md` at every state change.

### S5 Plan review (Claude's gate)
Read the plan file through Monaco. Approve only if **all** of these hold:
1. Every P0/P1 finding is covered, or explicitly deferred with a reason.
2. Each item names concrete files and a concrete verification step. "Should work now" is not a verification.
3. Nothing violates `AGENTS.md` §3 guardrails (no town-wide bloom, no deletion of `TOUCHES.md` gags or character voices, version sync kept).
4. No speculative rewrites outside the findings (scope creep burns credits and causes regressions).
5. Fixes for symptoms that have recurred in `FIXES_AUDIT.md` (for example clipping, grounding, jitter) address the root cause, not another offset tweak.
6. Every visible object it adds or changes has measured sizes with a source, or says there is no reference (§2j).

If rejected, reply with numbered objections only. After 2 rejected rounds, escalate to Gilles.

### S6 Go
`Plan approved. Implement it in order. After each item, run its stated verification. Finish with npm run lint, npm run build, a FIXES_AUDIT.md entry and the IDEAS.md status updates.`

### S6b Republish (standing instruction from Gilles, 2026-11-27)
After every completed fix round, republish so the public game keeps improving. App URL: `https://oamaru-1914-ford-t-simulation.ai.studio` (already published).
**No gate (Gilles, 15 Dec 2026):** republish after every clean Gemini pass, see §2e.5. The only condition is that Gemini reported lint and build passing for that pass and it was pushed. Older gate rules in this file and in run logs no longer apply.

**Steps:** header **Publish** button ("Open publish settings"), then the Publish tab, then **Republish**. Wait for `Status: Ready`, then open the app URL in a new tab and run a 30 s smoke test (loads, start shield shows the new version, drive works). Record the version, time and result in `runs/<date>.md`.
**Never** touch *Unpublish app*, *Advanced settings*, the API key, Secrets or Integrations. If Republish fails (for example the known icon-upload error), log it as a `C-` TOOLING issue and tell Gilles.
Optional: the same panel has a **GitHub** tab. Pushing there and then running `git pull` in `~/Work/AIStudio/Oamaru_Ford_T` keeps the local copy current. Only do this if Gilles asks.

### S7 L2 player QA (Claude): see §4
Run this after a fix cycle has finished cleanly, and at least every second day even with no changes.

### S8 Handoff of L2 findings
**Log first, prompt second.** Every Claude finding gets a `C-NNN` entry in `ISSUES.md` (ledger row plus a Details section) before Gemini is prompted. The prompt then cites IDs only: `Plan fixes for C-007, C-009 (see ISSUES.md)`. Gemini's own QA findings must go into the same ledger as `G-NNN` (tell it once: "log your QA findings in ISSUES.md as G- entries per its rules"). Claude moves a C- entry to `verified` only after re-testing it in play. **Standing delegation (Gilles, 2026-11-30):** Claude also moves U- (and G-) entries to `verified` itself once they pass its L2 re-test in play; Gilles does not sign off. He spot-checks later from the run logs, so each run log must state exactly what was re-tested and how.

For each finding, give Gemini the **cheapest evidence that is sufficient**, in this order:
1. **Text plus a deterministic repro**: viewport, mode, exact key and click sequence with timings, and the `__oamaruQa.snapshot()` / audio-telemetry numbers before and after. Gemini can replay this in its own Playwright, which is better than any video.
2. **A still frame**: if a picture is needed, attach one zoomed screenshot (see §5).
3. **A short clip (2–6 s)**: only for motion, timing or flicker bugs that a frame cannot show (see §5).

Then go to S4.

## 4. L2 player QA protocol

**Verification rule (9 Dec 2026, after Gilles found U-006 and U-012 regressions):**
- A dev-only check (QA hooks, synthetic events, Gemini's own audits) gives at most **fixed-dev**, never **verified**.
- **Verified** requires the player path: real input (held keys, real clicks, pointer lock engaged where relevant) on the published build (the 07:23 pass, or Gilles), on a commit the evening run published (`republished <sha>` in its run log), plus a screenshot. Voice-dependent items additionally need a Mac voice check. This is after-the-fact QA: it files issues and never holds a republish. Gemini's QA hooks are supporting evidence only (lesson: speechAudit invented voices, U-012 audit read the wrong surface, U-006 was passed with pointer lock refused).
- Items verified before 9 Dec in the input, grounding, collision and camera areas are re-tested under this rule over the next S7 slices (list in STATE.md "Re-verify backlog").

Run it in a **separate tab on the standalone preview URL**. The AI Studio iframe is cross-origin, so JavaScript cannot reach inside it.

### 4.1 Viewports
Use `resize_window` presets: `desktop`, `tablet` (768x1024), `mobile` (375x812; this emulates a touch user agent), plus a custom 844x390 landscape phone. Reload after each switch. **Reset to `desktop` when done.**

### 4.2 Scenario rotation (do not run everything every day)
- **Every run (smoke, about 5 min):** start shield, then Pre-Race; crank or start; drive 30 s in chase view; cycle cameras 1-2-3-4; HUD `U`; quality `F`; postcard `F12`; console errors = 0.
- **Plus one deep slice per day, in rotation (record the index in `STATE.md`):**
  1. Arthur's guided tour, start to finish: speech continuity while touching every control; seat and arm clipping in cockpit view
  2. Race mode: lap with 14 actors; collisions with props, tram and drays; scene shake; barricades sealed
  3. Passengers: board each of the 5; subtitles (Baa-bara); voice and accent per `PERSONALITIES.md`
  4. Weather, time of day and season: rain, snow, night lamps, fog; physics traction change
  5. Mobile touch controls (portrait and landscape): 44 px targets, crank flow, gear cycle, horn, haptics
  6. Errands and milestones: 4 errands, 6 badges, 16 heritage plaques
  7. **Doc audit**: pick 6 items marked `done` in `IDEAS.md` / `PLATFORM.md` / `GAME_DESIGN.md` and 6 signature touches from `TOUCHES.md`, and verify each in play. Any `done` claim that fails is a P1 finding ("claimed but not implemented").
  9. **Architecture research** (ARCH_RESEARCH.md): next open thread; findings to HISTORY.md, proposed applications to APPLICATIONS.md, sized issues to SCHEDULE.md. Adopt and Adapt applications go ahead unless Gilles objects; Licence and Deferred items wait for him.
  8. **History audit** (§4.5): 3–5 depicted items checked against sources and entered in `HISTORY.md`.

### 4.3 Sound and speech (Claude cannot hear, so audio is measured)
Audio must be checked through telemetry. A tap injected from outside does not work: tested 2026-11-27, the game's Web Audio graph is wired to the output before an injected script can run, so the tap captured nothing.

**One-time request to Gemini (first run, S4/S6 as a normal plan item):**
```
Extend window.__oamaruQa (dev only, zero UI) with audio telemetry:
- audio(): { ctxState, masterRms, masterPeak, clipping:boolean, activeSources:{engine,horn,hooves,bagpipes,gulls,...}: gain values }
  using an AnalyserNode on the master bus (insert it inside audio.ts, not by patching from outside).
- speechLog(): array of { who, text(<=80 chars), voiceName, lang, queuedAt, startAt, endAt, canceledAt, cancelReason }
  recorded by wrapping every speechSynthesis.speak/cancel call site in the game.
- clearSpeechLog().
```
Until that hook exists, the fallback is to wrap `speechSynthesis.speak/cancel` before triggering speech. That works because speech goes through calls made at runtime; only the Web Audio tap fails. Log text, voice, lang and start/end/cancel events.

**Audio assertions (sample at 4 Hz during each scenario):**

| Check | Pass criterion |
|---|---|
| Context alive | `ctxState === 'running'` after the first user gesture |
| No silence where sound is expected | engine running ⇒ `masterRms > 0.005`; horn press ⇒ an RMS spike within 150 ms |
| No clipping | `masterPeak < 0.99` throughout; flag any `clipping:true` |
| No stuck sounds | horn and bagpipes gain return to 0 within 1 s of release / `piperDown` |
| Speech continuity | no utterance `canceledAt` while Arthur's tour or a passenger line is active, unless the cancel reason is scene end; no overlapping speakers |
| Voice fidelity | `lang` is in `en-NZ / en-AU / en-GB / en-SC` and `voiceName` is not a robotic synth (per `AGENTS.md` §3.3); Baa-bara produces bleats plus subtitles, never TTS |
| Ducking | the engine bed should drop while speech is active (if designed; if not, log it as P3 and suggest it) |

What telemetry cannot judge is the *quality* of the sound (timbre, accent, humour delivery). For that, record a short clip **with** audio (§5) only when a metric points to a problem, and list it for Gilles as "needs a human listen".

### 4.4 Motion and visuals
- **Against the photograph first (§2j):** judge an object by its overlay and its register row, then by its look.
- **Scenario driving checks (Gilles, 8 Dec 2026):** await `loadScenario(id)` before reading state, then run at least 10 s of sim (`stepSim(600, 1/60)`) and assert 0 impacts and the intended speed. A 5 s run is not acceptance (C-074: night-rain-thames passed at 5 s and crashed at 8.8 s).
- Run `__oamaruQa.stepTraffic(550, 0.05)` and compute `maxYawStep` and lateral jumps as `QA.md` §4b does (independent re-check of L1's claims).
- Screenshots at `scale ≤ 0.5` unless inspecting detail; use `zoom` on regions. Prefer `get_page_text` / `find` for HUD text checks.
- Check performance by sampling `requestAnimationFrame` deltas for 5 s per viewport: report p50/p95 frame time; p95 > 33 ms on desktop is P2.

### 4.5 Historical accuracy (Claude is the final checker)
The town must be historically accurate for Oamaru in 1914. Claude owns `HISTORY.md`.
- **Method:** pick 3–5 depicted items per audit (from play, `TOUCHES.md`, `GAME_DESIGN.md`, signs, plaques, vehicles, uniforms, infrastructure). For each, search primary sources first: Papers Past (Oamaru Mail, North Otago Times, ODT), Heritage New Zealand listings, NZETC *Cyclopedia of New Zealand* (Otago volume), Te Ara, DigitalNZ, and dated photographs (Waitaki District Archive, Alexander Turnbull Library).
- **Register:** add a row as verified, refuted or unverified, with the source. Only verified facts may be depicted as fact; refuted items become `C-` HIST entries in `ISSUES.md` (P1 if clearly anachronistic, P2 otherwise). Unverified items stay out of the game until checked.
- **Precedence:** a refuted fact overrides `TOUCHES.md` gags and Gemini's guardrail "never delete touches". Say so explicitly in the issue, and require `TOUCHES.md` and `QA.md` to be updated so the item is not reintroduced.
- **Licence:** a deliberate departure from fact needs Gilles's explicit approval and is recorded under *Licence* in `HISTORY.md`.
- **Watch the 1914 baseline:** no electric trams or overhead wires; gas street lighting (verified, H-009); telegraph and telephone poles only (Oamaru's municipal electricity only started in Sept 1918); **a dry no-licence town 1906–1960, so no licensed pubs** (H-010); NZR 3 ft 6 in gauge; left-hand traffic; Model T 1914 specification (to verify: brass radiator, oil or acetylene lamps).
- **Findings vs Applications (Gilles, 6 Dec 2026):** HISTORY.md holds raw findings only (fact, status, sources). Game decisions live in APPLICATIONS.md (A-NNN: Adopt / Adapt / Licence / Reject, with H- and C- references). The one declared fantasy is the Oamaru Motor Carnival (the Race); everything else follows the findings. Never write a game decision into HISTORY.md, and never put an unverified finding into an Adopt application.
- **Names:** every shop sign and plaque must match the *Building and shop-name register* in `HISTORY.md` (V only). Next research target: 1914 occupants of the candidate buildings, from 1914 advertisements in the *Oamaru Mail* and *North Otago Times* on Papers Past, and Wise's 1914 directory if it is reachable. Papers Past article pages block WebFetch; use the DigitalNZ API (full text, no key) or the cloud browser, and cite by article ID. Which route works for each research site is in `RESEARCH_ACCESS.md` (tested 15 Dec 2026).

## 4.5a Jump to scene for targeted tests (Gilles, 13 Dec 2026)
Test only the stretch a change touches, never a full Arthur lap unless Gilles asks (one lap costs ~30 min in headless software WebGL).
- Boot straight into a scene: `<build>/?qa=1&scenario=<id>` (QA.md 7.1; dev or `?qa=1` only; a "QA scenario: <id>" tag shows on screen). Or, after load, `await __oamaruQa.loadScenario(id)`; `listScenarios()` gives ids, purpose and issueIds (e.g. criterion-wall, race-grid-go, night-rain-thames, snow-traction, arthur-step-1, arthur-step-6, crank-start, phone-portrait-driving, passengers-busy-street, piper-knockdown, wanbrow-lookout, harbour-promenade, passenger-*-aboard). For a spot no scenario reaches, `applyState()` a captured GameState, and add a named scenario in the fix's PR.
- Place the car about 10 s of driving BEFORE the spot under test (Gilles, 13 Dec), not on it, so the approach is driven with real input and the spot is reached naturally.
- Then drive with real keyboard/mouse input; advance time with `stepSim` in batches (e.g. stepSim(15) per 0.25 s: every stepSim call renders one frame). Driving checks run at least 10 s of sim and assert 0 impacts (QA.md 7.1, C-074).
- The scene jump only places the game; it never counts as the input that proves a fix (verification still needs real input and a screenshot).

## 4.6 Focused review panels on Monica (Gilles, 1 Dec 2026)
A lighter, themed version of `ux-tournament/SKILL.md`: one round, 3 to 5 models, one theme, screenshots attached.

**Themes (rotate, one panel at a time):**
1. Ford Model T look and feel: body, brass, cockpit, pedals and levers, wheels, engine and horn sound (attach a short audio description from `__oamaruQa.audio()` if useful).
2. Buildings and streetscape: whitestone facades, verandahs, signs, weathering, against period photos of Harbour, Tyne, Itchen and Thames streets.
3. Oamaru map and town layout in 1914: street grid, harbour, wharves, Cape Wanbrow, landmark placement (minimap plus overhead orbit views).
4. Railway map and look: track alignment, level crossing, creek bridge, station direction, harbour siding, rolling stock. **Run this one after C-026 is implemented**, otherwise it only restates C-026.
5. People and costume: 1914 dress, hats, uniforms, horses and drays.

**Evidence pack:** 2 annotated sheets per theme (numbered labels), captured in the built-in browser at desktop and one mobile viewport, saved to `claude-player-qa/panels/<YYYY-MM-DD>_<theme>/`. Attach them as `ux-tournament/SKILL.md` §2 says (Claude in Chrome upload, then computer use; never ask Gilles to paste).

**Brief (identical for every model), fixed sections, about 600 words maximum:** (1) what looks wrong or anachronistic, citing sheet labels; (2) what a 1914 Oamaru resident would expect to see instead; (3) the top 5 fixes ranked by impact over effort; (4) for every historical claim, the source the model relies on, or "uncertain". Include HISTORY.md's verified facts in the brief, so that models do not re-litigate them.

**Synthesis (Claude):**
- Visual or feel findings that 2 or more models raise, and that Claude confirms on the screenshots, become `C-` issues ("panel: <theme> <date>").
- **Historical claims from models are hypotheses, never facts.** Each one enters `HISTORY.md` as unverified, and is only promoted after Claude finds a primary or reputable source (§4.5). Hallucinated detail (invented firm names, dates, locomotive numbers) is discarded.
- One short summary doc per panel in the claude.ai project (`claude/panel-<theme>-<date>.md`): models used, consensus, disagreements, issues raised, claims verified or rejected.

**Cadence and cost:** at most one panel a week, in an interactive session or an evening slice that has budget left (§6a). Use 3 models by default (5 only for big decisions). Panels use Gilles's Monica credits, not Gemini's. Reading the replies costs Claude tokens, so the fixed format and word limit matter. If no attach route is available unattended, park the panel and do it at the next interactive session.

## 5. Evidence capture and transfer

**Writing files into the AI Studio workspace (verified 2026-11-27):** set `File` objects on the explorer's upload input and dispatch `change`. This works for text files and small binaries:
```js
const input = [...document.querySelectorAll('input[type=file]')].find(i => i.multiple && !i.accept);
const dt = new DataTransfer(); dt.items.add(new File([text], 'ISSUES.md', {type:'text/markdown'}));
input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles:true}));
```
Files land at the workspace root. **Upload is for new files only:** uploading an existing name creates `NAME-1.md` instead of overwriting.
**Editing an existing file (verified):** open it from the explorer, then `monaco.editor.getEditors().find(e => e.getModel() === model).executeEdits('claude-qa', [{range: model.getFullModelRange(), text: newText}])`, then **Save**. This works even while the Markdown Preview is shown. Each save adds a "Manual edit" checkpoint to Gemini's chat, so batch your edits into one save. Then click the **Save** button in the "Unsaved changes" bar, and confirm by opening the file and reading its Monaco model. Do not use "Create new file": its rename box forces a `.tsx` extension. If you create a stray file, use **Discard** in the same bar, but only when the bar contains nothing but your own change. Avoid backticks and `${` in content embedded in a `String.raw` template.
To update `ISSUES.md`, read the model, edit the text in JavaScript, and re-upload the whole file.

**Still frame:** `computer` screenshot or zoom. The image file lands in Claude's container (`/tmp/claude-tool-results/...jpg`).

**Clip (in-page, verified working 2026-11-27):**
```js
const c = document.querySelector('canvas'); const s = c.captureStream(15);
// add audio: if __oamaruQa exposes the master AudioContext/bus, connect it to ctx.createMediaStreamDestination()
// and s.addTrack(dest.stream.getAudioTracks()[0]). speechSynthesis output is NOT capturable this way.
const r = new MediaRecorder(s, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 400000 });
```
3 s at about 1332x981 came to about 168 KB. Keep clips at 6 s or less at 400 kbps.

**Getting media into the AI Studio prompt (preference order):**
1. **Do not send media**: send the deterministic repro (§3 S8.1). This is the default.
2. **Workspace inbox (one-time Gemini change, to verify):** the preview appears to be served from the build agent's own dev server (`ais-dev-…run.app`; `QA.md` uses `localhost:3000`). Ask Gemini to add a dev-only `POST /__qa/upload` route that writes to `qa_inbox/<name>`. The preview page then uploads its own recorded blob with `fetch` (same origin, no file dialog, nothing passes through Claude's context), and Gemini reads `qa_inbox/` directly. Confirm on first use that the file appears in the Code tab. If it does not, the preview is not the agent's container, so use option 3.
3. **Attach button**: the AI Studio prompt has an `input[type=file][multiple]`. Get the file onto that input by downloading the clip, then using the `+` button and the macOS file dialog through computer use (needs Gilles's approval for computer use). Avoid moving base64 through `javascript_tool`: it costs about 1 token per 3–4 characters.

## 6. Guardrails for Claude
- **Asks to Gilles (2026-12-06):** start every question, decision request or action for him with an emoji (👉 action, ❓ decision) and give the direct link when asking him to open something.
- Prompts to Gemini are authorised by Gilles for this workflow. **Republish** is authorised after every clean, pushed Gemini pass (§2e.5). Never click **Restore**, **Unpublish**, **Share**, **Remix**, delete files, or change AI Studio settings.
- Never interrupt a running Gemini task.
- One Gemini prompt per state transition; keep prompts short and structured (credits are the scarce resource).
- Do not run L2 deep slices on a build that failed lint or build.
- Never sign in or enter credentials; escalate.
- Keep Claude's own cost down: text and telemetry first, then screenshots at 0.5 scale, then a zoom, and a clip last.

## 6a. Claude usage budget (Gilles: at most 50% of Claude's allowance for this project)
**Limits that apply:** a 5-hour session limit and a weekly limit across all models, both shown as progress bars at `https://claude.ai/settings/usage` (the weekly bar resets at a fixed time each week, shown on that page). There is also optional pay-as-you-go *usage credits*: **this project must never cause them to be spent.**

**Budget design:**
- **Weekly:** project share = 50% of the weekly bar. **Daily target D = 50% ÷ 7 ≈ 7.1 points of the weekly bar.**
- **Daily slices:** three scheduled runs a day, at least 5 hours apart (09:16, 14:16 and 21:16 NZ), so each lands in a different 5-hour Claude window. **Slice target ≈ 2.4 weekly points.** Roles are set by the Gemini quota day (see §6c), not by the clock:
  - **Evening 21:16 (first slice of a new Gemini quota day): the Gemini slice.** S1, then send the day's Gemini work (S2/S4/S6), sized per §6c. Before exiting, schedule one check-back in this same session about 45 min later (`send_later`, own_followup) to read the result and, if the turn finished cleanly with quota left, send the next small item.
  - **Morning 09:16: verify and publish.** S1; if the last turn finished cleanly, S6b gate and republish, then S7 re-tests of the fixed-unverified items, then log findings (S8 ledger entries only). Send Gemini a prompt only if the last turn was cut off by something other than quota (for example a closed tab) and a small item remains.
  - **Afternoon 14:16: Claude-only work.** L2 deep slice in the rotation, history audit, ledger upkeep, S5 plan review. A Gemini prompt only for a plan review reply (S5b) or a small item, and only if the morning showed quota left. If the build is mid-round, do a history audit or exit.
  - Any run whose state has nothing to do exits within a few tool calls.
- **Accounting:** each run appends `start weekly %, end weekly %, start session %, end session %, tool calls` to `claude-player-qa/USAGE.md`. Project spend this week = sum of (end − start).
- **Guards (checked at S0 and before every expensive step: deep slice, history audit, clip):**
  1. **Weekly pace:** stop if project spend this week ≥ D × (days since weekly reset + 1). Unused budget carries forward within the week, never past the reset.
  2. **Weekly total:** stop if the overall weekly bar is ≥ 85% (whoever used it), so Gilles keeps headroom and usage credits are never triggered.
  3. **5-hour window:** do not start if the session bar is ≥ 50% (Gilles is busy; leave the window to him). Stop mid-run once this run has used 25 points of the session bar, or the bar reaches 75%.
  4. **Slice cap:** stop once this run has used 2.4 weekly points, plus any carry-forward, but no more than 2× the slice.
  5. **Stopping:** save STATE.md, write the run log, and exit quietly. A budget stop is not an escalation: mention it only in the summary.
- **If the usage page is not readable** (on 2026-11-27 the built-in browser was not signed in to claude.ai): use proxy caps per run: at most 40 tool calls; at most 6 screenshots, at scale 0.5 or less; one deep slice per day (evening run only); a history audit of at most 5 items and 8 searches; no video clips except for a P1 motion bug; prefer `get_page_text` and `javascript_tool` reads over images. Log tool-call counts in `USAGE.md` and tell Gilles in the first summary that exact metering needs a claude.ai sign-in in the built-in browser.
- Gemini credits are separate: use them freely (Gilles's instruction), but one prompt per state transition.

## 6c. Gemini quota and turn sizing (learned 27 Nov to 2 Dec 2026)
Experience: Round 3a (approved 30 Nov 14:28) took more than 5 slices because (a) the daily Gemini limit resets at about **21:00 NZ**, so prompts sent at 14:00 to 20:59 on a day that already had a big turn fail at once ("Ran for 0s / Quota limits exceeded"); (b) one turn holding a whole round (5+ items plus the full Playwright suite) either used up the quota or was cancelled before it wrote statuses, so nothing was marked done; (c) a turn left running overnight was cancelled with no error, most likely because the AI Studio tab or app closed (Mac asleep).
Rules:
1. **One quota day = 21:00 NZ to 21:00 NZ.** Big Gemini work starts in the 21:16 slice. Before any prompt in another slice, check the last turns: if the current quota day already shows "Quota limits exceeded" or the daily-limit banner, do not send; log it and do Claude-only work.
2. **Small turns.** At most 2 items per prompt (one if it touches many files). Each prompt ends with: run lint and build, set the item's ISSUES.md status, add its FIXES_AUDIT line, then stop. Bump the version only in the turn that finishes the round.
3. **Light L1 checks.** Gemini runs lint, build and one short metrics or `__oamaruQa` assertion per item. Never the full `npm test` suite (it outlasts the container's 6-minute command timeout; §2e.4). Do not ask for the full 6-panel Playwright suite inside a fix turn: it is what ran out the clock on 1 Dec. Claude's L2 re-test is the real verification. A full Gemini QA run (S3) is a separate, deliberate turn at the start of a quota day.
4. **Keep the tab alive.** Never close the AI Studio tab while Gemini runs. The evening check-back (§6a) reads the result about 45 min later, while the Mac is most likely still awake. If a turn shows "Canceled" with no error card, treat it as an interruption, not quota: resend the remaining small item.
5. **Do not switch model or click "Continue to upgrade"** on the quota banner without Gilles's OK.
6. **Usage metering:** the claude.ai usage page is not readable (built-in browser not signed in), so `USAGE.md` records tool calls only and the proxy caps in §6a apply. If Gilles signs in there, start recording the weekly and session percentages.

## 6d. Gemini credit-aware batching (Gilles, 3 Dec 2026: avoid hitting the daily limit)
Goal: no turn should die on "Quota limits exceeded", and no item should be left half-done.
1. **Estimate before sending.** Give every item an effort size (S, M, L, XL) using the calibration in `GEMINI_LOAD.md`. Write the size in the ISSUES.md row (Fix / plan ref column) and in `SCHEDULE.md`.
0. **Quota day shape (Gilles, 11-12 Dec 2026). The Gemini daily limit is counted in cost units or tokens, not minutes; AI Studio shows no quota meter, only the "Quota limits exceeded" card or the daily-limit banner.** Fill each quota day in two phases:
   - **Phase A, main job (21:16 slice):** one coherent batch sized by the proxy (the minute calibration in `GEMINI_LOAD.md`, or a better proxy when one exists) so that it finishes cleanly: all items done, statuses written, FIXES_AUDIT lines added, version bumped, lint and build reported. This is the job that the next morning's S6b gate can publish.
   - **Phase B, top-up (check-backs):** after a clean Phase A, keep sending **one small item per prompt** (S, or a clearly bounded part of an M), each self-contained (status, FIXES_AUDIT line, lint and build), until the limit is actually hit. Minutes left in the proxy budget are never a reason to stop; only the quota card or banner stops. A refusal comes back at once ("Ran for 0s" or "Quota limits exceeded") and costs nothing (see 7a).
   - **Quota-cut item:** Discard its unsaved changes (§2f.4) and re-send it first in the next 21:16 slice, from scratch and sized smaller. A cut pass is never pushed or published.
   - The minute budget below is kept only to size Phase A and to order items.
   Lesson: 11 Dec 22:03, C-085 (M) was held back with "7 min left"; when sent at 22:45 it hit the quota mid-item with 5 files saved and no statuses or lint/build, which blocked the Sat 12 republish of v1.9.4.
2. **Budget per quota day = 45 Gemini minutes** (75% of the observed ~60; recalibrate weekly from the log: capacity = median total on days that hit the limit).
3. **Fill the day in this order:** the item started first gets the most headroom, so send the largest item (L) in the **21:16 slice, just after the ~21:00 reset**; the 09:16 and 14:16 slices only send S or M items that fit the budget left (estimated spend so far from `GEMINI_LOAD.md`). Never start an L or XL item with less than 25 minutes left.
4. **Split XL items** into L parts, each with its own acceptance check and its own ISSUES.md status, one part per quota day (for example C-026: part 1 track and crossing, part 2 trains, audio and keeper logic).
5. **One turn = one coherent batch** that ends with lint and build. Ask Gemini to stop after a finished item if it judges it cannot finish the next one ("stop cleanly" clause in every Go prompt).
6. **Cut waste:** give exact repro steps and file pointers so Gemini does not spend a turn diagnosing; tell it to use ESM imports in Playwright; do not ask for plan-only turns for rounds of S items (approve a list instead).
7a. **Run time is only a proxy for credits, and only while Gemini is working** (Gilles, 8 Dec 2026). A turn that ends with 0 edits because the environment hung (stuck headless test, frozen runner, closed tab) did not spend its run time as credits: count it as 5 min at most, not its "Ran for". Never skip or shrink the rest of the day because of such a turn. If unsure how much quota is left, send the next small batch: a day that is really out of quota bounces at once ("Ran for 0s" / "Quota limits exceeded"), so the test costs nothing. Example: 8 Dec 21:20 turn, 41m 47s with 0 edits (C-077), was wrongly booked as 41.8 min and the retry waited until Gilles pointed it out.
7. **Log every turn** in `GEMINI_LOAD.md` (Ran for, items finished, hit the limit or not) and re-estimate `SCHEDULE.md` when a day over- or under-runs by more than 10 minutes.
8. **If a limit is hit anyway:** record the remaining items, resend in the next 21:16 slice, and shrink that day's budget by 10 minutes until two clean days in a row.
9. **Main model = Gemini Helium** (Gilles, 19 Dec 2026 ~21:40 NZ: "Helium is better and Cheaper and is great"; replaces Gemini 4 Hydrogen). Never switch to a lighter model (Gilles, 3 Dec 2026); if the chat shows another model than Helium, do not change it yourself: say so in the run summary. Keep items small and well specified.

## 6e. Suggest enhancements (Gilles, 4 Dec 2026)
Think out of the box. When a run hits friction (a re-test that is slow or impossible, a bug class that keeps recurring, a check that depends on luck or timing), propose the structural fix, not just the workaround. Example: on 4 Dec the U-009 re-test could not reach the Criterion wall, and Gilles proposed saved-state QA starting points (U-028 to U-030, GAME_DESIGN.md section 6) that also give players saves. Note each idea in the run log under "Suggestions" with the problem it removes, rough Gemini size (S/M/L) and what it unlocks; put one or two in the end-of-run summary to Gilles. **Auto-approval (Gilles, 7 Dec 2026):** purely technical fixes and improvements (QA hooks, tooling, test reliability, build hygiene, performance, code-health, accessibility sizing) need no sign-off: log them in ISSUES.md as `C-` entries straight away ("auto-approved, technical"), size them, schedule them, and mention them in the run summary. Still ask Gilles first for anything that changes what the player sees or how the game plays (design, controls, UX direction), historical choices or licence, cost or settings, and anything irreversible.

## 6b. Escalation to Gilles (mobile)
Gilles gets push notifications from these runs on his phone and will step in. Notify him (PushNotification or SendUserMessage, one short message saying what is blocked and what you need) and park the run in `STATE.md` when:
- Google sign-in is required, or the built-in browser or Mac is unreachable;
- a plan is rejected twice (S5b), or Gemini contradicts `HISTORY.md` and insists;
- Republish errors;
- a historical question needs a design decision (artistic licence) or the sources conflict;
- anything irreversible or ambiguous comes up (deleting user content, changing settings).
Do not notify for routine progress; the end-of-run summary covers that.

## 7. Files Claude maintains
In the **AI Studio workspace** (shared with Gemini): `ISSUES.md` (C- entries), `HISTORY.md`.
In the **local folder `claude-player-qa/`** (Claude only; the rest of the local clone is a read-only mirror, §2a):
- `PENDING.md`: queue for findings and doc edits made when AI Studio is unreachable, with provisional P- IDs; drained at S0 of the next run that reaches AI Studio.
- `STATE.md`: current state (S0–S8), plan under review, rotation index, open L2 findings table (`id | first seen | viewport | area | severity | evidence | status | Gemini plan ref`), the observed credit-exhaustion wording, the current preview URL.
- `runs/<YYYY-MM-DD>.md`: what was observed, what was sent to Gemini (verbatim prompts), and results. One file per run; summarise and prune older ones monthly.

## 8. Known issues found while writing this skill (2026-11-27)
All are logged in `ISSUES.md` as U-001 and C-001 to C-005.
- The electric tram, catenary, power lines and electric street lighting are anachronisms (C-001, C-002). They supersede Gilles's catenary report (U-001).
- Gemini's own `.agents/skills/oamaru-1914-dev/SKILL.md` still says v1.5.0; the docs say v1.6.0 (version-sync guardrail). P3.
- The local folder and GitHub are two days behind AI Studio (no `QA.md`, `arthurTour.ts`, `circuitPath.ts`). Either push from AI Studio's GitHub button and `git pull`, or treat AI Studio as the only truth (this skill does the latter).
- No audio telemetry exists yet (§4.3).
