# Town-aware terrain and datum prerequisite

**Status: APPROVED WITH EXCLUSIONS — recipe 17 lines 1–18 complete 30 Dec 2026 (C-254) with stated independent-review limits and no substantive faults; Gilles's acceptance and separate latest-main integration pending; T2 and every altitude-correction group remain unapproved.** Gilles approved the architecture, research order, coverage-first export and versioning the tried scripts under `tools/lidar/`. T0/T1 may start, including the numeric classification, both gutter-height callers and the drawing-side rules listed in §4. Specifically reviewed 1911 classification/gutter and drawing-rule differences may ship only after their own before/after report, independent review and Gilles's acceptance. No raw 2021 height, any of the 229 correction groups, T2 physical layout, memorial move, pothole removal, bank-corner change or lettering change is approved. Any new 1911 guess remains registered and held rather than silently built.

Governing order unchanged: **existing-deviation audit → LiDAR baseline and 2021→1914 correction research → town-layout implementation → layout-dependent visual work**. `plans/visuals/OVERHAUL.md` is not the master plan. Recipe 15 owns the horizontal audit; recipe 16 and REF-104 own the read-only elevation baseline. A confirmed horizontal error remains confirmed whatever the elevation result.

## 1. Measured starting point

| Topic | What the code and REF-104 actually show | Consequence for the plan |
|---|---|---|
| Town switch | `src/sim/town.ts` decides `TOWN` once at module load. `ROAD_RIBBON_SPECS` and `FOOTPATH_RECTS` switch through `roads1911()` and `walks1911()` in `town1911.ts`. | Export and test `now` and `1911` in separate processes; never assume one process can evaluate both. |
| Hybrid surface classification | `getTerrainHeightAndSurface()` in `terrain.ts` still computes `onHarbourSt`, `onTyneSt`, `onItchenSt`, `onQuayRoad`, `onThamesSt`, `onSevernSt`, `onWansbeckRidge`, `onWanbrowSummit` and `onNorthCivicLoop` from hardcoded now-layout rectangles/spans. `onHarbourStreet` separately reads the now-layout `HARBOUR_STREET_GROUND` table; only `onSlantingStreet` reads the active shared `ROAD_RIBBON_SPECS` directly. | The 1911 drawing tables have switched, but physics surface and height classification have not fully switched. This is a code-structure prerequisite, not permission to invent replacement heights. |
| Hybrid gutter | `getRenderedGroundHeight()` calls `gutterDip(x, z)`; the detailed ground mesh in `oamaruWorld.ts` also calls `gutterDip(vx, vz, GROUND_MESH_STEP_M)`. `thamesStreet.ts` holds now-layout `THAMES_KERB` x positions and world-z `GUTTER_SPANS` (`[-138,-107.7]`, `[-100.3,-77.6]`, `[-57.8,-12.8]`, `[12.8,103]`). | Both callers need one town/frame-aware gutter rule derived from the same street and footpath tables. A rendered-only fix would leave the mesh and physics disagreeing. |
| Base and rendered heights | `computeBaseDatumHeight()` starts from the game's own landform formula; `getTerrainHeightAndSurface()` adds surface rules; `getRenderedGroundHeight()` separately applies shared road lifts, gutter and footpath rules. REF-104 measured rendered corner **1.078 m**, separate base corner **1.05 m**, and DEM corner **8.427712949573618 m NZVD2016** in each layout. | Base sample, rendered sample and absolute DEM height are different quantities. Keep them as separate named fields; never substitute one for another or compare absolute NZVD2016 directly with game-relative y. |
| Drivable edge and drawn ground | `WORLD_EDGE = { minX: -190, maxX: 180, minZ: -172, maxZ: 222 }` is the car stop in `terrain.ts`. `GROUND_MESH = { minX: -255, maxX: 225, minZ: -256, maxZ: 304 }`, 2 m step, is the larger detailed drawing mesh in `countryside.ts`; far ground joins its edge. REF-104 flags **491 rows in 1911 / 422 in now** outside `WORLD_EDGE` as extrapolated. | “Outside `WORLD_EDGE`” is not synonymous with “outside every drawn mesh”. The next export must label drivable-edge, detailed-mesh and far-ground coverage separately before any new edge number is chosen. |
| Baseline result | 2,214 point/layout rows: **38 final within-baseline-margin rows / 2,176 evidence-insufficient holds**. Direct numeric boundaries are 1911 **1,107 beyond / 46 within / 4 null-margin**, now **1,008 / 45 / 4**. Eight slope-fallback rows have null margins and remain held. | Numeric agreement is not historical confirmation or Gilles's acceptance. Null margins must remain null; JavaScript must never coerce them to zero. |
| Largest differences | `current-road:wanbrow-summit:corner2` **14.87679800463235 m** and `current-road:quay-main:corner3` **14.868234554773846 m** absolute deltas. | Investigate horizontal placement, landform formula, coverage and later works before calling either an altitude error. No global vertical shift follows from these values. |

Full evidence remains local and ignored in `sheets/lidar-elevation-baseline/`; the tracked summary is `docs/history/ground/lidar-elevation-baseline-2026.md` (REF-104). Raw tiles stay local under C-253: **1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes**, never committed, with the 72-versus-1,251 scope reconciled before reduction or sharing.

## 2. Required architecture

### 2.1 One town-aware ground model, not a second height table

1. **Classify from the shared place tables.** Road, footpath, kerb, gutter and surface queries must read the same framed rows that draw the town (`ROAD_RIBBON_SPECS`, `FOOTPATH_RECTS`, `streetFrame.ts` helpers), or explicit special-case rows derived from them. No hardcoded now-layout rectangle may silently classify a 1911 point.
2. **Keep special rules explicit.** Cobble crown and wharf ramp, shore/water, rail bumps, macadam/gravel surfaces, footpath lift, potholes and verge blending remain named rules with owner ids. Refactoring must not flatten them into a generic road height or duplicate their geometry in `oamaruWorld.ts`.
3. **Make the gutter frame-aware at both callers.** Kerb side, offset and spans come from the active layout's street/footpath frames. `getRenderedGroundHeight()`, `getTerrainHeightAndSurface()` where applicable, and the detailed mesh all call that one rule. The now-layout spans above are the baseline to preserve, not numbers to reuse in 1911.
4. **Keep base and rendered samples distinct.** Export `baseHeight`, `renderedHeight`, `surface`, `roadLift`, `gutterDip`, `footpathLift`, `potholeDip`, `railBump`, coverage flags and owning rule/id. A base sample with potholes/decks/footpaths skipped is not the rendered sample.
5. **Presentation and physics read, never decide.** Meshes, colliders, vehicle contact, people/props, cameras and QA read the same model. No world builder introduces its own height or street-classification table (`docs/TECHNICAL.md` §§2–3).

### 2.2 Datum and evidence stay outside the game's internal y unless separately accepted

- The game keeps its own relative vertical coordinate. REF-094/REF-099 comparisons happen at a named evidence boundary through a common datum; **8.427712949573618 m NZVD2016 is not a global game offset**.
- A future accepted 1914 level record must name: owner id and plan/world place; old and new level; vertical datum; survey marks and date; horizontal solve; uncertainty/margin; evidence source; independent review; and Gilles's explicit acceptance. Until then its correction is `null` and its status `unresolved`.
- Keep `dem2021Nzvd2016`, `gameBaseRelativeToCorner`, `gameRenderedRelativeToCorner`, and any future `accepted1914RelativeToCorner` as different fields. A modern node or constructed comparison never becomes a 1914 site height by relabelling.
- The rendered corner **1.078 m**, base corner **1.05 m** and DEM corner **8.427712949573618 m NZVD2016** remain baseline metadata, not a licence to shift the town. Four datum-corner keys per layout are zero by construction and are not independent confirmations.
- REF-097/REF-098 remain cite-only for measurements. Modern web pages, videos and Street View are not sources for 1914 dimensions or levels. REF-008/009/010 harbour-plan rights, REF-001 derivative status and the unread kotuia candidate survey remain open gates.

### 2.3 Coverage before landform

Before changing `WORLD_EDGE`, `GROUND_MESH`, the fence or far ground:

1. Export a dense grid as well as the 2,214 target rows, in both layouts, with drivable-edge, detailed-mesh and far-ground coverage labels.
2. Join the true-plan street/building extents to that grid. PLAN already records that true Wharfe Street lies beyond the present west edge and that step 3b must carry the ground north; it does not supply permission to guess a new rectangle.
3. Prove road/footpath/gutter continuity, detailed-mesh/far-ground seam closure, and no unintended water or hill classification at the new coverage. PLAN's 3b proof remains: no road step over 2 cm and no hole at the edge.
4. Keep drawing-only countryside outside the car's reach; do not create colliders there by accident. Any edge move still needs its own horizontal and elevation evidence and Gilles's slice approval.

## 3. All 229 correction groups remain covered

The machine-readable owner-id list is `sheets/lidar-elevation-baseline/correction-register.json` and `.csv`; the readable evidence is `correction-evidence.md`. A direct recheck printed **229/229 `registerStatus: unresolved`, 229/229 `correctionMetres: null`, 229/229 `acceptedByGilles: false`**, with group rows summing to 2,214. No group is waived by this plan, including the one group whose rows are only within the numeric baseline margin.

### 3.1 Owner-kind partition (mutually exclusive, sums to 229)

| Kind | Groups | Kind | Groups |
|---|---:|---|---:|
| plot | 68 | frontage | 20 |
| building | 45 | street | 13 |
| road | 40 | memorial | 4 |
| footpath | 31 | railway-crossing | 4 |
| creek | 2 | railway | 1 |
| datum | 1 | **Total** | **229** |

### 3.2 Evidence codes (overlapping; every group also carries urban-ground unresolved)

| Evidence code | Groups | Evidence still required |
|---|---:|---|
| `URBAN_GROUND_UNRESOLVED` | 229 | Place-specific council levels, period cross-sections or dated photographs solved on fixed marks; no network-wide correction factor |
| `HILL_CUTTINGS_UNRESOLVED` | 48 | Period surveys, quarry records and dated road/rail sections for Cape Wanbrow, Wharfe, Wansbeck and the western rise |
| `HARBOUR_RECLAMATION` | 25 | Dated harbour/engineering plans with reclamation extents, fill levels, wall sections and railway levels |
| `RAIL_CREEK_WORKS` | 5 | 1914 track/creek sections and levels plus dated later alteration plans |
| `MEMORIAL_2008` | 4 | Exact old/new coordinates, chainages, foundation levels and datum, plus an original-site survey/photograph solved on fixed marks |
| `CREEK_FLOODS_WORKS` | 2 | Dated creek cross-sections, drainage works and fixed-mark photograph solves |
| `SEVERN_1914_UNVERIFIED` | 1 | A dated 1914 crossing record before either existence or altitude is implemented; H-017 is documented in 1948 |
| `STAR_GARTER_037` | 1 | Date and extent of the 0.37 m footpath raise; it is not a network correction factor |

The separate Star & Garter drawing-level glyph-run measurement/lay-over required by C-253 is complete: `sheets/star-garter-glyph/report.md` and `final-manifest.sha256` record the clean mend verification and 55-file manifest. It proves the source-ink shortfall and projection residuals; no lettering, table or renderer fix is authorised or applied, and this terrain plan settles none of them.

### 3.3 Dependent blocks (overlapping assignments, not a partition)

| Dependent block named in the register | Group assignments |
|---|---:|
| 3a-2 slice 3 and 3d/3e buildings/frontages | 133 |
| 3a-2 streets/edge and 3b ground | 84 |
| Step 7 hills | 48 |
| 3a-2 slice 4 shore and step 6 harbour | 25 |
| 3c railway and creek | 7 |
| 3f circuit/memorial and 3b ground north | 4 |
| All dependent layout implementation (datum) | 1 |

A group can block several slices. Resolving a later harbour/hill question does not release its overlapping early street/building dependents.

### 3.4 Research order approved with C-254

1. **Datum and early ground:** the datum group and the 84 street/edge/3b assignments, with the cross-cutting urban-ground evidence. This comes first because the first physical ground/street slices depend on it. This plan itself resolves no level.
2. **Memorial and north ground:** the four memorial groups. NZ History/Heritage List 2273 confirm the 2008 40 m/180° move; NZTA identifies **Oamaru Monument Relocation, TNZ 0160/00**, awarded to **Fulton Hogan Ltd on 11 Mar 2008**, and the **Thames St (Oamaru) Safety Improvements** project. Exact old/new coordinates and levels are still missing. Separate Waitaki v2/NZTA v4 requests are local, independently reviewed and unsent; the War Graves coordinate and PR-only Severn answer are rejected.
3. **Railway and creek:** the seven 3c assignments, including Severn's unverified 1914 existence and the dated track/creek works. At-grade status alone does not prove a 2021 level was the 1914 level.
4. **Buildings and frontages:** the 133 building/plot/frontage assignments, including Star & Garter's local raise and the already separate bank-corner horizontal ruling. Research can proceed by owner id without waiting for the harbour/hill waves.
5. **Harbour and hills:** the 25 harbour and 48 hill assignments, with rights gates cleared before restricted plans or images are used. Their overlapping early dependents stay blocked until those early questions are also settled.

Research waves may run in parallel when independent, but implementation follows the confirmed cross-plan order and each group's own block list, not the size of its delta.

## 4. Authorised T0/T1 and still-gated later slices

### T0 — town-aware classification/gutter refactor, no DEM correction

- Export before heights and surfaces first. Refactor the hardcoded classification and gutter calls into the shared town/frame model without importing any DEM height.
- **Now layout:** exact height/surface equality at every exported grid/target point, or every difference is explicitly listed and separately approved. Deterministic traffic fingerprint and reference views must remain unchanged unless Gilles approves a named difference.
- **1911 layout:** Gilles chose **Allow reviewed 1911 fixes**. Every changed sample must name the removed now-layout rule and owner id, with its own before/after report, independent review and Gilles's acceptance before it ships. A new 1911 kerbside, gutter, footpath or drawing value without evidence remains a registered open guess and is not built.
- **Drawing rules are inside the approved T0 scope:** the Thames road cutter and gutter channel mesh, gutter slabs, Tyne kerb channels, and footpath side/kerbside classification in `oamaruWorld.ts`, as well as numeric classification and both gutter-height callers. These are reviewed as classification/gutter rules, not permission to move streets, buildings, `WORLD_EDGE`, `GROUND_MESH`, the fence or far ground.
- No memorial move, pothole removal, bank-corner change, lettering change, new landform or physical layout correction is folded into T0.

### T1 — datum/evidence schema and QA, no visual change

- Add the separate base/rendered/DEM/accepted-1914 fields, null-safe margin checks and coverage labels through the approved tables and tests.
- Version the export/sampling scripts under **`tools/lidar/`**, the exact directory Gilles approved, with tests and documentation. Outputs and raw tiles remain local and ignored.
- Before code, distil the approved slice into `handover/mistral-vibe/recipes/17-town-aware-terrain-datum.md`, with numbered lines, focused checks and the RULES.md report form; do not treat this prerequisite draft as an executed recipe.
- Update `docs/TECHNICAL.md` in the same pull request as any architecture decision, and `STANDARDS.md` for any visible measuring rule. New historical facts go through `entries/`; no generated index is hand-edited.

### T2 and later — physical ground/layout only after dependent evidence

- `WORLD_EDGE`/`GROUND_MESH`/fence/far-ground changes, street/building moves, railway/creek, memorial, harbour and hills remain separate slices under `plans/town-layout/PLAN.md`.
- A slice starts only when every group in its block list has place-specific evidence and the required acceptance, its horizontal classification is settled, and its before/after proof is approved.
- The 18 unregistered pothole rows remain ruled for **later removal in a separately authorised visual-plus-terrain-physics slice**, not as proof of historical absence. They are not removed by T0/T1.
- C-121's remaining water work stays only the confirmed narrow independent exception; it does not bypass this terrain gate.

## 5. Proof and review required for any approved code slice

1. **Batch source edits before testing.** During iteration run only the relevant focused tests; run the full suite once immediately before commit. Documentation-only work, including this draft, does not justify builds, captures or the full suite.
2. **Before/after numeric export:** all target rows plus a dense grid, both layouts, separate processes, with base/rendered/surface/rule/coverage fields. Preserve deterministic fingerprints and investigate every unexplained difference.
3. **Focused existing checks:** choose from `tests/thamesGround.test.mjs`, `tests/countryside.test.mjs`, `tests/sim.test.mjs`, `tests/harbour1914.test.mjs`, `tests/railway.test.mjs`, `tests/trackBed.test.mjs`, `tests/wheelContact.test.mjs` and the town-plan/ground tests actually affected. Do not skip, weaken or delete a test to make the run faster.
4. **Traffic and visual proof:** `npx tsx tools/trafficTrace/run.mjs` before/after for any change meant to leave traffic unchanged; same-camera reference views and independent masks for any intended visual change. A look never overrides a failed measurement.
5. **Final verification:** `npm run lint`, `npm run build` and the full suite once immediately before commit, using one final build for final captures. Report slow tests and wait for the final pass/fail summary.
6. **Independent review:** a fresh read-only reviewer tries to prove the classification, datum, null-margin, coverage and before/after claims wrong. No files are edited while it runs. Any shell/tool limitation is quoted; worker-executed git/raster/game/image checks are not described as reviewer-executed.
7. **Records:** recipe, `docs/TECHNICAL.md`, `STANDARDS.md` where visible, `entries/` for new facts, `changes/` for the slice, and the RULES.md report form with current `git diff --stat origin/main`. No PR or push without Gilles's explicit word.

## 6. Decisions recorded from Gilles, 30 Dec 2026

1. **Architecture:** approved. The shared town/frame classification, one frame-aware gutter rule, separate base/rendered/DEM fields and coverage-first method in §§2–3 become the governing prerequisite.
2. **First code slice:** T0/T1 may start. Gilles chose **Allow reviewed 1911 fixes**: specifically reviewed hybrid-classification, gutter and drawing-rule differences may ship after their own before/after report, independent review and acceptance. The approved T0 scope includes numeric classification, both gutter-height callers and the drawing-side rules named in §4. No physical correction is included.
3. **Research order:** the wave order in §3.4 is accepted, with every dependent group still blocked until its own evidence and acceptance.
4. **Tools:** the tried `/tmp` LiDAR/export scripts may be versioned under **`tools/lidar/`** with tests and documentation.
5. **Coverage:** the next read-only export must distinguish drivable `WORLD_EDGE`, detailed `GROUND_MESH` and far-ground coverage before Gilles chooses any new edge.

## 7. Approval record

**APPROVED WITH EXCLUSIONS, 30 Dec 2026 (C-254).** The four governing plans were read and reconciled with `ISSUES.md` and the current change/entry notes before this record. The governing order is unchanged: existing-deviation audit → LiDAR baseline and 2021→1914 correction research → town-layout implementation → layout-dependent visual work. C-121 remains only its confirmed narrow independent exception.

T0/T1 are authorised as recorded in §6. **Not approved:** raw 2021 heights as 1914 facts; any of the 229 correction groups; T2 or any `WORLD_EDGE`/`GROUND_MESH`/fence/far-ground, street, building, railway/creek, memorial, harbour or hill move; pothole removal; the bank-corner change; lettering; or any PR/push. Every 1911 difference needs its owner id, before/after evidence, independent review and Gilles's acceptance. Every new guess stays registered and held. Exact memorial old/new coordinates and levels remain missing, and the separate Waitaki/NZTA requests remain unsent.

## 8. Recipe 17 execution checkpoint, 30 Dec 2026

Lines 1–18 are complete with stated limits. Latest-main integration is recorded separately in `sheets/integration-main-5fd46bd/report.md`; convergence and Gilles's visual/historical acceptance are separate actions and are not inferred from this recipe. Gilles's later 30 Dec instruction to continue with **recorded best guesses** supersedes the earlier process holds for the specifically registered 1911 gutter/drawing guesses; it does not turn them into facts or release any exclusion above. `harden/thames-gutter-1911.json` and `harden/thames-tyne-drawing-1911.json` remain open, with missing evidence consolidated in `handover/mistral-vibe/DATA-QUESTIONS.md`.

At line 15 the now town has zero shared-field numeric differences, zero actual scene/traffic/plan differences, byte-identical ten view lines and zero changed pixels. Original-BEFORE→AFTER has **10,001 owned 1911 numeric differences** (211 targets / 9,790 grid), zero unowned rows, and separately registered drawing changes. Final sheets are `sheets/terrain-t0/after/now-views.jpg`, `1911-views-changed.jpg`, `1911-views-unchanged.jpg` and `plan-1911.jpg`; all pass their applicable sheet check and were inspected natively. Line 11 retains **53 review attributions**, line 14 retains its airborne/grid-resolution limits and records the forbidden `--force` cleanup deviation. Fresh independent review and the final report are complete with stated limits; preservation commit `0130cba` exists. Gilles's visual/historical acceptance remains pending. Convergence, push, PR, fold and any new full suite are separate actions with their own authorisation and evidence; all 229 correction groups and T2 stay untouched.
