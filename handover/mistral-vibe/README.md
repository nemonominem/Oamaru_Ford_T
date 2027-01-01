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
| `PROCESS.md` | coordinator / workers / checker, the slice loop, discipline and stop rules; Oamaru's application of the home **`gilles-collaboration`** skill for plain status updates, accessible evidence asks, objective-first limits, safe swarming and immersive HTML reports, with marked contributor fallbacks and project safeguards | current |
| `CHECKER.md` | the three checker layers, command table, proof checklists, fail handling and Gilles's 30 Dec testing policy | current |
| `recipes/0-reference-work.md` | recording a source, fitting an anchor, sampling a DEM at plan places | **tried** 29–30 Dec 2026 (REF-099, REF-094, REF-095) |
| `recipes/4-code-slice.md` | a town code slice end to end, with the BEFORE/AFTER proof set | **tried** 30 Dec 2026 (C-239), written retrospectively |
| `recipes/10-widths.md` | measuring the south streets' real widths off the insurers' sheets | **tried** 30 Dec 2026 (C-248, H-176, REF-096); the 1200 px scans are final, so the unmeasured streets stay named guesses |
| `recipes/11-footpaths-1911.md` | footpaths south of Itchen Street made from the plan | **draft rev. 3** — manual-snapshot source rule accepted; not executed; next change ID C-247 |
| `recipes/12-modern-street-evidence.md` | manual interactive modern-street snapshots, local evidence and review | **method accepted, awaiting captures** — harden/modern-street-snapshots.json; no bulk API use |
| `recipes/13-modern-video-references.md` | local walking-tour videos as qualitative rendering references, with the first rendering audit | **reference review tried** 30 Dec 2026 (REF-101…REF-103); no game code changed |
| `recipes/14-visual-ab.md` | synchronous visual A/B with an independent magenta/no-target coverage pair, so actors and tautological masks cannot contaminate the proof | **tried** 30 Dec 2026 (C-121 part 1); reusable watershots/waterdiff tools and synthetic mask self-test |
| `recipes/15-existing-deviation-audit.md` | read-only audit that classifies existing differences before layout or visual work, with native-resolution measurement and an independent reviewer | **draft rev. 2, lines 1–13 complete for read-only audit** 30 Dec 2026; independent reviews clean within their stated scope; Gilles’s C-253 ruling selects targeted research only, no physical layout slice or game source edits |
| `recipes/16-lidar-elevation-baseline.md` | read-only join of affected ids to REF-094 coordinates, REF-099 DEM heights and current game ground, with rendered/base datum alignment, slope-aware margins and a 2021→1914 correction register | **draft rev. 3, lines 1–10 complete for read-only baseline** 30 Dec 2026 (REF-104/C-253); independent reviews clean within their stated scope; Gilles accepts research only, 229 correction groups unresolved and physical slices unauthorised; C-254 has since versioned the tried tools under `tools/lidar/` for recipe 17 |
| `recipes/17-town-aware-terrain-datum.md` | bounded T0/T1 active-table ground classification, one frame-aware gutter rule for both height callers, approved drawing rules, diagnostic/dense exports and now-town zero-difference proof | **rev. 1, lines 1–18 complete with stated limits** 30 Dec 2026; now exports, scene meshes, traffic, plans, ten view lines and pixels unchanged; original-BEFORE→AFTER has 10,001 owned 1911 numeric differences and zero unowned rows; focused AFTER tests 141/141 now plus 8/8 1911; all four final sheets pass and cover ten now views, eight changed plus two identical 1911 views, and the 13-street plan; line 11 has 53 review attributions and line 14 records stated diagnostic limits and a forbidden `--force` cleanup deviation; no recipe lines pending; Gilles's acceptance and separate latest-main integration remain; raw 2021 corrections, all 229 groups, T2 physical layout and PR/push excluded |
| `DATA-QUESTIONS.md` | the single consolidated index whose opening holds accessible plain-language evidence and visual/auditory QA asks for Gilles; detailed sections are agent-facing assessment notes, annexes are linked, and no process or logic questions are assigned to him | **current** 31 Dec 2026; linked to open `harden/` guesses |
| `WATER-EVIDENCE-CHECKLIST.md` | prioritised waterfront/creek evidence requests by location, separating confirmed facts, inferences and registered guesses, with exact missing sources and owner IDs | **current** 31 Dec 2026; independent review clean; read-only, no model height or shoreline changes |
| `proofs/C-121/` | compressed game-generated before/after sheet, numeric JSON and slice report for the harbour-water work | **tracked with Gilles's approval** 30 Dec 2026; no external photographs or video frames |
| `recipes/90-rendering-pass.md` | template for a rendering-quality pass (graphics, light, voices, effects, animation) | **template** — fill per pass |

## How to use

Start at `METHODOLOGY.md` for the objective and the per-domain bars, `PROCESS.md` for the loop and the roles, `CHECKER.md` for what must pass before anything is called done. Pick a recipe and follow it line by line, quoting printed output after each line (RULES.md form); finish with the report form and the `changes/` file. When a numbered recipe exists for a step (the `02-step-3a.md` form), it wins over the patterns here.

Session scripts live in `/tmp` during a session. Gilles's C-254 approval names **`tools/lidar/`** for the tried terrain/LiDAR export scripts when recipe 17 executes; any other script location needs his explicit word. No script, raw tile or ignored evidence is silently committed.
