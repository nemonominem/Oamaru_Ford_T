# Oamaru 1914 pipeline: who does what, when (Gilles, 16 Dec 2026)

This file is the overview. The detailed procedure is in [SKILL.md](SKILL.md) §2e (evening run), §2e.5 (republish) and §2f (turn-taking, Discard, budget). The design and its reasoning are in the design doc: https://claude.ai/artifact/RwaUXrRF5pVimSU1RnQrGU

## Three daily slots (NZ time)

| Slot | Actor | Runs on | Credit | Does | Writes |
|---|---|---|---|---|---|
| 09:16 | **Duet** coding pass | Cloud, Duet chat "ford-t-oamaru-1914" | Free Duet credit: about two thirds of US$500/week (~US$45-50 a day, Gilles 17 Dec; overrides the prompt's half) | QA of what went live last night (real input, after the fact), then serious coding: regressions, the engine files Gemini is barred from, items Gemini failed, refactors, tests. One PR per item, auto-merged when CI is green and checked. | PRs merged into main; runs/<date>-am.md; PLAN_TONIGHT.md as a **draft**; USAGE.md line |
| 15:16 | **Work** check and prep | Mac (Claude desktop, built-in browser) | Standard Claude credits, ~20-30 min | Checks Duet's merges and CI; QA of the live game (loads, version, Mac voices); research with Papers Past and Monica; **finalises** PLAN_TONIGHT.md | PENDING.md P- items; runs/<date>-1516.md; PLAN_TONIGHT.md final |
| 21:16 | **Work** steering **AI Studio** | Mac (built-in browser, signed in to Google) | Standard Claude credits; Gemini's free daily AI Studio credit | Conservative Gemini pass, then small passes until the quota. Before each pass: Pull. After each clean pass: Push, then Republish. | main (AI Studio pushes); the live game; runs/<date>-pm.md |

Thursday: before the Duet reset, the Duet chat spends what is left of the week's credit (minus US$20) on coding (Gilles 17 Dec: "the usual clear out (except for $20)").

## Rules that hold it together

1. **GitHub main is the only source of truth.** The AI Studio workspace is a working copy: it pulls before every pass and pushes after every clean pass. Gemini cannot push; Work presses Push in AI Studio's GitHub panel.
2. **One writer of main at a time.** Duet merges only between 09:16 and 20:30, by PR only (docs too), while `pipeline/lease.json` is free. From 21:16 Work holds the lease (until it clears it, or 02:00) and only AI Studio pushes reach main.
3. **Files are split.** Gemini never edits the files PLAN_TONIGHT.md forbids (always including every file of an open Duet branch). Duet never edits a file handed to Gemini that night.
4. **Republish after every clean Gemini pass, no gate** (Gilles, 15 Dec: "Publish at the end of each Gemini pass (till you hit the daily limit). Do not wait for a verification."). Verification is after the fact (09:16 Duet, 15:16 Work, Gilles's own play) and ends in issues, never in a hold.
5. **A pass cut by the quota is Discarded** (never Saved or Restored), not pushed, not published, and re-sent first the next night, smaller.
6. **Spend is logged.** Every pass writes one line to USAGE.md (minutes, tool calls, estimated US$). Claude cannot read the real credit balance; Gilles's Thursday usage screenshot corrects it.
7. **Plan check before PLAN_TONIGHT.md is final (Gilles, 17 Dec 2026, after the 16 Dec catch-up run, where C-066 1a assumed Thames St shopfronts that do not exist):** the 15:16 pass checks every Gemini item against main before it finalises the plan. (1) Premise: grep or read the named files and confirm that what the item acts on exists as described (buildings, functions, scenarios, rows); an item whose premise fails is rewritten or dropped, never sent. (2) Files: the item's files are not on the do-not-edit list and not in an open PR. (3) Volume: the plan queues enough small, checked items after the conservative pass to use Gemini's daily credit, ordered so a quota cut loses the least. Record the check per item in runs/<date>-1516.md.

8. **Gilles does not validate PRs** (Gilles, 17 Dec 2026 16:19 NZ: "Don't ask me to validate PR. This is meant to be automated thanks to the Claude Work oversight. So just trust Claude Work. I need to be involved where I am purely needed."). A PR merges when the Duet AUTO-MERGE conditions hold and the 15:16 Work pass's checks (drift check, CI, reference shots) pass; the 15:16 pass records GO or a named fix in PLAN_TONIGHT.md and the next Duet pass acts on it. This includes gates written as "held for Gilles" (C-116). Ask Gilles only for what no rule or source can settle, and as a decision, never as a PR review.

9. **Every run report lists blocked PRs and overdue items** (Gilles, 18 Dec 2026, SKILL.md §2h): every open PR that is not merging and why, and every planned item past its date and not done. Never leave these out of a run check.

10. **The 15:16 pass does research last** (Gilles, 21 Dec 2026: "yes"): checks, plan and run log are committed and pushed first; only then may it open a site that can show a bot check. On 21 Dec an unanswered check card held the whole pass for four hours. Findings go in a second commit; they change PLAN_TONIGHT.md only before 20:45 NZ with the lease free.

11. **Branches reach main or disappear** (Gilles, 25 Dec 2026: "There is nothing worse than branches all over the place with nobody knowing what's there."). One branch per PR, cut from main; the merging pass deletes the head branch; trials and probes are deleted by the pass that made them; no unmerged branch without an open PR lives past 48 h, no stack past 24 h; worktrees only main and qa. `scripts/staleness_check.py check` prints `scripts/branch_hygiene.py`'s report every day; every run report lists what it flags. Detail: SKILL.md §2i.
12. **The standards for everything visible are in `STANDARDS.md` on main** (Gilles, 27 Dec 2026): measure, never draw by eye; overlay on the photograph before Gilles sees a sheet. Every slot reads it before building or judging. Who applies it when: SKILL.md §2j. To read it: the dashboard's tab Standards.

## Visual overhaul series (16 Dec 2026)

C-116 to C-121 (stone, light, dust, sea), planned in `plans/visuals/OVERHAUL.md` on main. Built by the 09:16 Duet pass, one PR a day; C-116 is a proof of concept on one Thames Street block; its gate is decided by Claude Work (the 15:16 drift check and reference shots), not by Gilles (rule 8). The 15:16 pass applies the scope-drift check (SKILL.md §2g, OVERHAUL.md §6). Gemini stays off the series files (SKILL.md §2g.3).

## Scheduled task registry (checked 17 Dec 2026, 07:40 NZ)

Rule: no local Claude Code scheduled tasks for this project. Every task is an account scheduled task, visible in claude.ai (Your library > Scheduled, or the Duet chat), with an approval mode that never waits for a click.

| Task | Where it lives | Time (NZ) | Approval | Folder |
|---|---|---|---|---|
| Oamaru 1914 daily Duet coding pass (09:16) (trig_…) | Cloud, Duet chat "ford-t-oamaru-1914" | 09:16 daily | cloud session (no prompts); push via add_repo | none (clones the repo) |
| Oamaru 1914 Afternoon research and prep pass (trig_…) | Account task bound to Gilles's Mac | 15:16 daily | auto | /Users/gillesdemaneuf/Work/AIStudio/Oamaru_Ford_T |
| Oamaru 1914 QA: evening AI Studio slice (21:16) (trig_…) | Account task bound to Gilles's Mac | 21:16 daily | auto | /Users/gillesdemaneuf/Work/AIStudio/Oamaru_Ford_T |
| Oamaru 1914 Thursday credit sweep reminder (trig_…) | Cloud, Duet chat | 09:41 Thursdays | reminder only | none |

Retired: the old local Claude Code tasks "Oamaru 1914 QA (evening AI Studio slice)" and "Oamaru 1914 Afternoon research and prep pass (Claude Work)" (disabled 17 Dec 07:35 NZ). The evening one fired on 16 Dec at 21:19 in permission mode "default", waited on its first git command and closed unanswered at 22:07: nothing ran. Local tasks do not show in claude.ai lists, which is why they are banned here.

## Where things are exchanged

Only through GitHub: `main` for code and shared docs (ISSUES.md, HISTORY.md, MOOD.md), `qa` (this branch) for the plan, logs, lease and usage. Not Google Drive, not the project's cloud folder.

## Known limits

- The cloud cannot reach AI Studio or the published game; only the Mac can, and only the Mac has Gilles's Google sign-in and real voices.
- Scheduled Mac runs see the built-in browser pane hidden (about 1-4 fps): fine for clicks and text checks, not for judging driving feel.
- The Mac's Linux VM has no network; git on the Mac goes through osascript.
- Scheduled task prompts: the 09:16 task can only be edited from the Duet chat; the Mac-bound tasks are edited from claude.ai (Your library > Scheduled).
