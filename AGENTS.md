# AGENTS.md (branch `qa`)

This file is for any agent or harness that reads `AGENTS.md` on the QA branch. The instructions are in [CLAUDE.md](CLAUDE.md) and [SKILL.md](SKILL.md): read them and follow them as if they were this file. (The game's own AGENTS.md, for Gemini, is on branch `main`.)

## Standards: read `STANDARDS.md` on `main`

How anything visible in the game is made, measured, checked and shown to Gilles is written in `STANDARDS.md` on branch `main`, and only there. Read it before building or judging anything visible: `git fetch origin main && git show origin/main:STANDARDS.md`. Which daily slot applies it when: SKILL.md §2j.

## Artifacts: read `ARTIFACTS.json` first

`ARTIFACTS.json` at the root of this branch is the only authority on which main artifacts belong to this project and which are live, frozen, superseded or retired. Granular items (reviews, plans, findings, tasks) are tracked inside a main artifact, named in its `contract.coverage` list. Its rules are inside the file, under `contract` (schema artifacts-contract/2).

- Before publishing or updating an artifact, read `ARTIFACTS.json`. Update the live record's artifact instead of publishing a duplicate; never write to a frozen, superseded or retired one.
- After publishing a new artifact or changing what a record states, update its record, run `python3 scripts/artifacts_check.py`, and commit on branch `qa`. Only Gilles retires or deletes an artifact.

The full wording is in the section of the same name in [CLAUDE.md](CLAUDE.md).
