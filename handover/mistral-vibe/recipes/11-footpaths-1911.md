# Recipe 11 — footpaths south of Itchen Street, made from the plan

**Status: DRAFT — offered to Gilles 30 Dec 2026, awaiting his word.** No slice owns these footpaths yet; `walks1911` still keeps the now-town's footpaths south of Itchen Street at their departed places, so after C-239 they lie off their (moved) roads in the `?town=1911` town. Checker: `CHECKER.md` layer 1, town/layout code-slice checklist.

**Goal.** In the `?town=1911` town, the footpaths south of Itchen Street are made from `PLAN_STREETS` like the roads (C-239), at their true places, instead of being kept from the town of now. The town of now does not change.

**Files you may change (draft):** `src/sim/town1911.ts` (`walks1911`), `tests/town1911.test.mjs` (additive), `changes/C-NNN-*.md`. Widths: keep each footpath's width as the now-town draws it until the widths slice (recipe 10) measures them — same rule Gilles set for the roads.

## Lines (draft)

1. Capture BEFORE per recipe 4, line 2.
2. Read `walks1911` and `WALKS_NOW` (`terrain.ts`): today it keeps now-walks with `zMax > -76` and adds the Thames Street walks from the `WALKS` table in `THAMES_FRAME`. Decide with Gilles which now-walks the plan replaces (the Itchen, Tees, Tyne, Harbour, Wharfe, Wansbeck footpaths) and which stay (the wharf road's, the quay's, the cape road's — those streets have no plan line yet).
3. Make the replaced footpaths as framed pieces along their street's plan line, both sides, the way `piece()` makes roads: a `Walk` piece per plan segment per side, offset from the middle line by half the carriageway, width kept from the now-town walk it continues (read from `now`, one source — same pattern as `SOUTH_CONTINUES` in `roads1911`).
4. Keep the existing Thames Street walks (`WALKS` table) and the `kerbEdge` convention; the existing test "no footpath lies on a road of the plan" must still pass — run it and read any failure as a real overlap to fix, not a test to weaken.
5. Proofs per recipe 4, lines 5–7: tsc, named tests (the footpath test among them), build, fingerprint identical, `TOWN=now` ten lines identical, `TOWN=1911` ten lines no PAGE ERRORS, plan sheet PASS, `views --same` PASS, eye sheet; look at every sheet — footpaths are visible, so the eye sheet matters here.
6. Independent checker child; `changes/` file; report; commit with trailer; push; stop background processes.

**Open questions for Gilles before executing:** which now-walks the plan replaces (line 2); footpath widths kept from the now town until recipe 10 measures them (same rule as the roads) — confirm; whether the footpaths should also open at the cross streets the way the Thames walks do (`WALKS` spans), and from which source.
