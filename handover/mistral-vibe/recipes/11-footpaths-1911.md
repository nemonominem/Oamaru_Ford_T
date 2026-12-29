# Recipe 11 — footpaths south of Itchen Street, made from the plan

**Status: DRAFT rev. 3, 30 Dec 2026 — manual-snapshot source rule accepted by Gilles; NOT yet executed.** No slice owns these footpaths yet; `walks1911` still keeps the now-town's footpaths south of Itchen Street at their departed places, so after C-239 they lie off their (moved) roads in the `?town=1911` town. Checker: `CHECKER.md` layer 1, town/layout code-slice checklist. Mark TRIED only when actually executed.

**Goal.** In the `?town=1911` town, the footpaths south of Itchen Street are made from `PLAN_STREETS` like the roads (C-239), at their true places, instead of being kept from the town of now. The town of now does not change.

**Source rules (Gilles, 30 Dec 2026 — these override the rev. 1 draft):**
1. Footpath widths and openings do **not** come from the fire insurers' sheets ("they did not care about exact size of street or sidewalk"). Sources: the **old photographs already held** (`docs/history/streets/`, `docs/history/buildings/`) and **manual interactive modern snapshots** under `harden/modern-street-snapshots.json` and recipe 12. Modern widths are a named-guess basis for 1914 ("best idea"); record each capture's actual place, browser-shown imagery date and copyright. Bulk API evidence is excluded.
2. Building **fronts** measured on the insurers' sheets stand where Gilles has approved them (Itchen Street east 22.5 m between fronts, C-248, H-176).
3. The two further town maps (REF-097, REF-098) are **cite-only context**; no number is measured from them (H-175).
4. The 1200 px scans are **final** (Gilles, 30 Dec 2026): Tees, Tyne, Wansbeck, Wharfe and Itchen west keep today's widths as named guesses (H-176).
5. Standing objective (Gilles, 30 Dec 2026): **correct everything in the wrong place, and prefer moving an existing artifact over rebuilding it.** This slice moves footpaths; anything else found misplaced is recorded for a later slice, not fixed silently here.

**Files you may change:** `src/sim/town1911.ts` (`walks1911`), `tests/town1911.test.mjs` (additive), `changes/C-247-*.md`.

## Lines

1. Capture BEFORE per recipe 4, line 2.
2. Scope (decided with Gilles 30 Dec 2026): replace the now-walks of the six plan streets south of Itchen Street — **Itchen both sides, Tees, Tyne, Harbour, Wharfe, Wansbeck** — with pieces made from `PLAN_STREETS`; keep the Thames Street walks (already plan-made) and the wharf road, quay and cape road walks (those streets have no plan line yet).
3. Make a `Walk` piece per plan segment per side, offset from the street's middle line by half the carriageway, the way `piece()` makes roads. Width **for the move**: kept from the now-town walk it continues, marked named guess (read from `now`, one source — the `SOUTH_CONTINUES` pattern). Then a **refinement pass** sets each width from the held old photographs and Gilles's manual snapshots (recipe 12), every width carrying its source or "named guess" in the table comment.
4. Openings: walks stay **continuous** along each street except where a written source exists (the level crossing, C-026, on Thames North). Do not open at cross streets without a source; if a photograph shows an opening, take it from the photograph and cite it.
5. Keep the Thames Street `WALKS` table and the `kerbEdge` convention. The existing test "no footpath lies on a road of the plan" must still pass — read any failure as a real overlap to fix, not a test to weaken.
6. Proofs per recipe 4, lines 5–7: tsc; named tests (the footpath test among them); build; traffic fingerprint identical; `TOWN=now` ten view lines identical; `TOWN=1911` ten lines no PAGE ERRORS; plan sheet PASS; `views --same` PASS; eye sheet — footpaths are visible, so the eye sheet matters here. Look at every sheet with `read_file`.
7. Independent checker child (`CHECKER.md` layer 2); `changes/` file (next id **C-247**) with its `Measured:` line; report in the RULES.md form; commit with trailer; push; stop background processes.

**Open questions:** none blocking for the move. The width refinement pass (line 3) waits on (a) solving widths from the held old photographs and (b) Gilles's manual captures under recipe 12 and `harden/modern-street-snapshots.json`; the earlier bulk-API batch is excluded.
