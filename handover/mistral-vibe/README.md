# Mistral Vibe's own process — README (written 30 Dec 2026)

What this folder is: my (Mistral Vibe's) methodology, process and recipes for the high-quality objective Gilles set on 29 Dec 2026 — **minimal deviations from the 1914 town, as exact as reasonably possible, and great quality rendering: graphics, light, voices, effects, character animation**. It points to the repo's own docs and repeats neither (AGENTS.md, `handover/` row); where this folder and they disagree, they win.

## The roles — my choice (30 Dec 2026)

- **Coordinator: Gilles.** Owns the objective and its words, the facts (`HISTORY.md` outranks everything on fact), the plan (`plans/town-layout/PLAN.md`), accepted looks ("an accepted look is reported, not changed, without Gilles's word"), and merging. Workers propose slices and recipes; the coordinator approves them with his word. No worker ever pushes to `main` or opens/merges a pull request (RULES.md).
- **Workers: Mistral Vibe (me) and Claude**, each on their own branch cut from `main`, taking whole slices: read → capture BEFORE → implement → prove in numbers → sheets → report. Small commits with the Mistral Vibe trailer. Gemini makes no branches (AGENTS.md §5: AI Studio pushes to `main` only), so Gemini is not a worker in this structure.
- **Checker: three layers, in order** (CHECKER.md): (1) automated proofs — the repo's own commands, numbers before eyes; (2) an independent reviewer — a fresh agent child that tries to prove the worker's claims wrong and edits nothing; (3) Gilles's eye — sheets marked "For the eye", and accepted looks.

## Files

| File | What it is | Status |
|---|---|---|
| `METHODOLOGY.md` | the objective, the two quality axes (exactness / rendering quality), per-domain bars and their proofs | current |
| `PROCESS.md` | coordinator / workers / checker, the slice loop, my internal loop with agent children, discipline, stop rules | current |
| `CHECKER.md` | the three checker layers, command table, proof checklists, fail handling and Gilles's 30 Dec testing policy | current |
| `recipes/0-reference-work.md` | recording a source, fitting an anchor, sampling a DEM at plan places | **tried** 29–30 Dec 2026 (REF-099, REF-094, REF-095) |
| `recipes/4-code-slice.md` | a town code slice end to end, with the BEFORE/AFTER proof set | **tried** 30 Dec 2026 (C-239), written retrospectively |
| `recipes/10-widths.md` | measuring the south streets' real widths off the insurers' sheets | **tried** 30 Dec 2026 (C-248, H-176, REF-096); the 1200 px scans are final, so the unmeasured streets stay named guesses |
| `recipes/11-footpaths-1911.md` | footpaths south of Itchen Street made from the plan | **draft rev. 3** — manual-snapshot source rule accepted; not executed; next change ID C-247 |
| `recipes/12-modern-street-evidence.md` | manual interactive modern-street snapshots, local evidence and review | **method accepted, awaiting captures** — harden/modern-street-snapshots.json; no bulk API use |
| `recipes/13-modern-video-references.md` | local walking-tour videos as qualitative rendering references, with the first rendering audit | **reference review tried** 30 Dec 2026 (REF-101…REF-103); no game code changed |
| `recipes/14-visual-ab.md` | synchronous visual A/B with an independent magenta/no-target coverage pair, so actors and tautological masks cannot contaminate the proof | **tried** 30 Dec 2026 (C-121 part 1); reusable watershots/waterdiff tools and synthetic mask self-test |
| `recipes/15-existing-deviation-audit.md` | read-only audit that classifies existing differences before layout or visual work, with native-resolution measurement and an independent reviewer | **draft rev. 1, being tried** 30 Dec 2026; no game source edits |
| `proofs/C-121/` | compressed game-generated before/after sheet, numeric JSON and slice report for the harbour-water work | **tracked with Gilles's approval** 30 Dec 2026; no external photographs or video frames |
| `recipes/90-rendering-pass.md` | template for a rendering-quality pass (graphics, light, voices, effects, animation) | **template** — fill per pass |

## How to use

Start at `METHODOLOGY.md` for the objective and the per-domain bars, `PROCESS.md` for the loop and the roles, `CHECKER.md` for what must pass before anything is called done. Pick a recipe and follow it line by line, quoting printed output after each line (RULES.md form); finish with the report form and the `changes/` file. When a numbered recipe exists for a step (the `02-step-3a.md` form), it wins over the patterns here.

Session scripts live in `/tmp` during a session; on request they are committed under `tools/measure/` so a recipe can be re-run (offered to Gilles 30 Dec 2026).
