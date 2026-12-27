# Oamaru 1914 QA branch (`qa`): project instructions for Claude

This branch holds Claude's player-QA files for the Oamaru 1914 game; the daily pipeline is [PIPELINE.md](PIPELINE.md), the procedure is [SKILL.md](SKILL.md), the current state [STATE.md](STATE.md). The game itself is on branch `main` (Gemini's workspace, mirrored from Google AI Studio).

## Standards: read `STANDARDS.md` on `main`

How anything visible in the game is made, measured, checked and shown to Gilles is written in `STANDARDS.md` on branch `main`, and only there. Read it before building or judging anything visible: `git fetch origin main && git show origin/main:STANDARDS.md`. Which daily slot applies it when: SKILL.md §2j.

## Artifacts: read `ARTIFACTS.json` first

`ARTIFACTS.json` at the root of this branch is the only authority on which main artifacts (dashboards, reports, views, Artifacts_Contract) belong to this project and which are live, frozen, superseded or retired. Granular items (reviews, plans, findings, tasks) are not listed one by one: its `contract.coverage` list names the main artifact that is their source of truth. The rules are inside the file, under `contract`. This applies to every session in every harness.

- **Before** publishing or updating an artifact: read `ARTIFACTS.json`. Update the live record's artifact instead of publishing a duplicate, following its `publish_procedure`; never write to a frozen, superseded or retired one.
- **After** publishing a new artifact, or changing what a record states (status, purpose, sources, writer, procedure, link, visibility): update the record (or add one), run `python3 scripts/artifacts_check.py`, commit on branch `qa`, and republish the file to the `Artifacts_Contract` artifact (its link is in the file). A routine republish needs no registry edit. `scripts/artifacts_contract.html` is that page's renderer; it holds no data.
- Only Gilles retires or deletes an artifact. Propose it as a task on the project dashboard (`dashboard/data/tasks.json`).

## Branches and worktrees

Every branch exists to reach main by one PR and is deleted when it merges; trial and probe branches are deleted by the session that made them; no unmerged branch without an open PR outlives 48 hours; no branch is cut from another unmerged branch for more than a day; worktrees only main and qa. Check with `python3 scripts/branch_hygiene.py` before ending a session that pushed a branch. Rules: SKILL.md §2i (Gilles, 25 Dec 2026).
