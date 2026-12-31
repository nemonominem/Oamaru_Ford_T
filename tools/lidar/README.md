# LiDAR and game-ground evidence scripts

Versioned 30 Dec 2026 under Gilles's **C-254** choice of `tools/lidar/`. These are the tried recipe-16 scripts with repo-relative imports, env-selected evidence/DEM paths, exact key checks and null-safe margins. They do not authorise a correction, a physical layout move or a new DEM grid.

## Non-negotiable evidence rules

- **Separate processes:** `src/sim/town.ts` chooses `TOWN` at module load. Run `OAMARU_TOWN=now` and `OAMARU_TOWN=1911` in different processes; never evaluate both layouts in one process.
- **Datums stay separate:** rendered game corner **1.078 m**, base corner **1.05 m**, DEM corner **8.427712949573618 m NZVD2016**. The DEM corner is not a global game offset. Keep `dem2021Nzvd2016`, `gameBaseRelativeToCorner`, `gameRenderedRelativeToCorner` and `accepted1914RelativeToCorner` as different fields; the last remains `null` until separately accepted.
- **Raw 2021 is not 1914 fact.** All **229** correction groups remain `registerStatus: "unresolved"`, `correctionMetres: null`, `acceptedByGilles: false`. No script derives or applies a correction.
- **Null margins stay null.** Numeric comparison is `abs(delta) <= margin` only when both values exist. Missing delta, slope or pixel-centre method margin gives `null`, never zero and never a within/beyond classification. `margins.mjs` and `lidar_common.py` hold the shared rules; `tests/fixtures/lidar/margin-rows.json` distinguishes null from a real zero margin.
- **Margin budget:** `0.2 + slope × (1.0 + anchorHorizontal) + abs(centredMinusHeld)`. DEM vertical accuracy is ±0.2 m (95%), horizontal ±1.0 m (95%). Anchor horizontal error is **0.5 m only within 0.05 m** of a primary-fit centreline, otherwise **3 m**. Slope uses **2 m central samples**. REF-094's primary fit is 11 named streets, 251 samples, RMS **0.45 m**, maximum **3.25 m**.
- **Coverage before any edge change:** label `drivable` inside `WORLD_EDGE`, `detailed` inside `GROUND_MESH` but outside `WORLD_EDGE`, and `far-ground` outside `GROUND_MESH`. `WORLD_EDGE`/`GROUND_MESH`/fence/far-ground moves are T2 and are not authorised here.
- **Raw tiles are read-only and local:** default `handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff/`, override with `OAMARU_LIDAR_DEM_DIR`. The held set is **1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes**; the **72 versus 1,251** scope remains unreconciled. Never commit tiles, restricted imagery or derived restricted sheets. `assert_output_outside_dem()` refuses evidence output inside the tile directory.
- **Geometry-hash keys:** footpaths are keyed by a hash of their four corners. Any geometry edit can rename keys. After such an edit regenerate **raw exports → targets → heights → merge → DEM sample → join → focus → corrections → sheets** in full; exact key-set assertions must pass at every join.
- **Attribution for a derivative, word for word:**
  `Copyright in the underlying dataset from which this work has been derived is owned by Otago Regional Council`
- **Attribution for a copy:**
  `Copyright in this work is owned by Otago Regional Council`

## Files

| File | Role |
|---|---|
| `raw-export.mts` | Export sourced plan places and current buildings/roads/footpaths/memorial/crossings/frontages as JSON on stdout, separately per layout. |
| `build_targets.py` | Join both raw exports into `targets.json`, preserving sourced versus constructed/inverse-anchor labels and geometry-hash footpath keys. |
| `heights.mts` | Sample current rendered/base game heights and surfaces at target rows, separately per layout. |
| `ground-export.mts` | Stream every target row and the full detailed grid with the diagnostic ground breakdown, independent legacy comparison, coverage and read-only evidence fields. |
| `evidence.mjs` | Keep `dem2021Nzvd2016` separate from `accepted1914RelativeToCorner: null`; never turn evidence into a game offset. |
| `merge_heights.py` | Merge both height exports and assert exact target/height key sets. |
| `sample.py` | Read the held DEM, check GeoTIFF/world-file transforms, sample held and pixel-centre bilinear values, nearest controls and 2 m slopes. Requires the real local DEM; not run by DEM-free tests. |
| `join.py` | Join DEM and game rows by layout/key, align each dataset to its own corner, compute guarded margins and conservative classifications. |
| `focus.py` | Write the required focus CSV/summary without promoting holds to corrections. |
| `corrections.py` + `correction_rules.py` | Write the 2021→1914 evidence register; side-effect-free owner-id rules are separately tested, including Wharfe versus wharf. |
| `sheets.py` + `sheet_runtime.py` | Legacy custom eye-only elevation sheets. The loader stops before `check_sheet.py`'s CLI. Recipe 17's required plan/view sheets use the `tools/measure/check_sheet.py` CLI directly. |
| `paths.mts`, `lidar_common.py`, `margins.mjs` | Repo/env paths, exact keys, geometry hashes, output/DEM guard and null-safe margins. |
| `self_test.py` | DEM-free Python helper/rule/syntax/loader tests. |
| `validate_ground_export.py` | Independently re-read ground-export JSONL and verify row/key counts, hashes, coverage/surface/rule counts and every evidence/null field. |
| `drawing-export.mts` | Export the active road/footpath rows and the now-world Thames/gutter drawing inputs as JSON on stdout, separately per layout. |
| `ground_differences.py` | Build the recipe-17 line-8 BEFORE register from both ground exports and drawing exports; retain every differing key, explicit owner, source witness and D1–D4 decision without building a fix. |
| `compare_ground_exports.py` | Compare BEFORE/AFTER target/grid exports at identical keys/world, separate schema additions, require now shared-field identity and register every 1911 removed-rule/after-owner change. |
| `scene-export.mjs` | Hash every attribute, index and world matrix of the actual `street-surfaces` and `terrain` meshes in a running preview; record bounds, paths and non-visual owner ids. |
| `compare_scene_exports.py` | Match actual scene geometry/state by exact identity before path, separate drawing-schema additions and explicitly mark BEFORE path/bounds attributions for review. |
| `traffic-drawn-dump.mjs` | Repeat `tools/trafficTrace/run.mjs` with its fingerprint control and dump per-object drawn hashes or full local/world transforms for attribution. |
| `ground-point-probe.mjs` | Probe rendered/base heights and active owner breakdown at exact world points in either a BEFORE or AFTER tree. |
| `placement-verify.mjs` | Recompute ground-dependent blockade, bandstand and vehicle placement formulas from each tree's own tables and validate them against dumped transforms. |

## Run order

Set the evidence directory (always ignored local evidence) and optionally the read-only DEM directory:

```bash
EVIDENCE=sheets/lidar-elevation-baseline
# For recipe 17 BEFORE, use EVIDENCE=sheets/terrain-t0/before instead.
export OAMARU_LIDAR_OUT="$EVIDENCE"
export OAMARU_LIDAR_DEM_DIR=handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff
mkdir -p "$EVIDENCE"

OAMARU_TOWN=now node_modules/.bin/tsx tools/lidar/raw-export.mts > "$EVIDENCE/raw-now.json"
OAMARU_TOWN=1911 node_modules/.bin/tsx tools/lidar/raw-export.mts > "$EVIDENCE/raw-1911.json"
.vibe/env python3 tools/lidar/build_targets.py

OAMARU_TOWN=now OUT="$EVIDENCE/heights-now.json" node_modules/.bin/tsx tools/lidar/heights.mts
OAMARU_TOWN=1911 OUT="$EVIDENCE/heights-1911.json" node_modules/.bin/tsx tools/lidar/heights.mts
.vibe/env python3 tools/lidar/merge_heights.py

# Only when the held local DEM and its rights/scope are in use:
.vibe/env python3 tools/lidar/sample.py
.vibe/env python3 tools/lidar/join.py
.vibe/env python3 tools/lidar/focus.py
.vibe/env python3 tools/lidar/corrections.py
.vibe/env python3 tools/lidar/sheets.py   # legacy custom eye-only sheets; inspect natively
```

`OUT` may be repo-relative or absolute. Without `OUT`, `heights.mts` writes `heights-<layout>.json` beneath `OAMARU_LIDAR_OUT`. Python scripts read and write beneath the same evidence root. No command writes to the DEM directory.

## Detailed ground export (recipe 17 lines 7 and 12)

Run each layout in its own process. `OAMARU_LIDAR_INPUT` is the read-only baseline join; `OAMARU_LIDAR_OUT` is the new BEFORE or AFTER evidence directory:

```bash
OAMARU_TOWN=now OAMARU_LIDAR_INPUT=sheets/lidar-elevation-baseline OAMARU_LIDAR_OUT=sheets/terrain-t0/before node_modules/.bin/tsx tools/lidar/ground-export.mts
OAMARU_TOWN=1911 OAMARU_LIDAR_INPUT=sheets/lidar-elevation-baseline OAMARU_LIDAR_OUT=sheets/terrain-t0/before node_modules/.bin/tsx tools/lidar/ground-export.mts
OAMARU_LIDAR_INPUT=sheets/lidar-elevation-baseline OAMARU_LIDAR_OUT=sheets/terrain-t0/before .vibe/env python3 tools/lidar/validate_ground_export.py
```

For AFTER, change only `OAMARU_LIDAR_OUT` to `sheets/terrain-t0/after`. The exporter writes compact JSONL plus a summary with counts and SHA256 hashes:

- `ground-targets-<layout>.jsonl`: every target with a world place in that layout. Existing `elevation-join.json` evidence is joined by key as read-only `dem2021Nzvd2016`, `demRelativeToCorner`, `margin`, `withinMargin`, classification and flags. Null margins remain null.
- `ground-grid-<layout>.jsonl`: all **241 × 281 = 67,721** vertices at the existing `GROUND_MESH` bounds and 2 m step. Grid rows say `demEvidenceStatus: "not-sampled-grid"` and carry null DEM/accepted-1914 fields; no new DEM grid is sampled.
- Every row carries `rowType`, `layout`, `key`, `world`, the complete `sampleGroundModel()` breakdown and `accepted1914RelativeToCorner: null`. Gutter rows include side/span/rule ids plus `gutterTableOwnerId` and `meshGutterTableOwnerId`; `drawing-<layout>.json` carries `activeGutterRule` and `derivedThamesGutterSpans`, including frame, guess record and source footpath ids. `legacyMismatchFields` is present only on a mismatch; the summary must report zero missing fields, non-finite values and legacy mismatches.
- Coverage bounds are inclusive for this export: `drivable` inside `WORLD_EDGE`, `detailed` inside `GROUND_MESH` but outside `WORLD_EDGE`, and `far-ground` outside `GROUND_MESH`. A grid vertex on the detailed-mesh boundary is therefore `detailed` or `drivable`, not far-ground; target rows can be far-ground.
- `validate_ground_export.py` independently re-reads every line and checks exact keys, counts, file hashes, coverage/surface/rule counts, target evidence equality, grid no-DEM status and accepted-1914 nulls. Large JSONL files stay in ignored `sheets/`; never commit them.

## Compare two detailed exports

```bash
OAMARU_LIDAR_BEFORE=sheets/terrain-t0/line-09 \
OAMARU_LIDAR_AFTER=sheets/terrain-t0/line-10 \
OAMARU_LIDAR_COMPARE_OUT=sheets/terrain-t0/line-10 \
.vibe/env python3 tools/lidar/compare_ground_exports.py
```

The comparator checks identical row counts, keys and world positions; removed fields fail. New AFTER fields are listed as `schemaAdditions` and are not counted as behaviour changes. Every shared field is compared: any now difference or unowned 1911 change fails. It writes `comparison.json`, `comparison.md` and `<layout>-changes.jsonl`; each 1911 record carries `removedRule`, `ownerId`, `removedNowRuleIds`, before/after values and owner proof. A passing comparison is not historical acceptance.

## Drawing export and line-8 difference register

Run the drawing export in separate layout processes, then build the register from the detailed BEFORE exports:

```bash
OAMARU_TOWN=now node_modules/.bin/tsx tools/lidar/drawing-export.mts > sheets/terrain-t0/before/drawing-now.json
OAMARU_TOWN=1911 node_modules/.bin/tsx tools/lidar/drawing-export.mts > sheets/terrain-t0/before/drawing-1911.json
OAMARU_LIDAR_OUT=sheets/terrain-t0/before .vibe/env python3 tools/lidar/ground_differences.py
```

`drawing-<layout>.json` contains the active `ROAD_RIBBON_SPECS` and `FOOTPATH_RECTS`, `TOWN_PLACE`, `THAMES_FRAME`, the now-world Thames kerb/gutter/crossing/slab table, and the mesh gutter reach. It is evidence, not a new source of dimensions.

`ground_differences.py` writes ignored local `differences.json` and `differences.md`. It compares identical grid vertices and shared target keys, retains layout-only targets, and records every differing row under an explicit owner id in `groups[].rowEvidence`, with now/1911 geometry and the changed height/surface/rule fields. `numericEffects` aggregate identical grid vertices only; `targetGeometry` separately records shared-target world/plan changes, so a target with the same key but different geometry is never presented as a same-place height correction. Group counts and row-recording counts are separate summary fields.

The register classifies code structure as `confirmed hybrid classification` or `evidence-insufficient hold`; neither label is historical acceptance or permission to build. It cites exact source lines for the Thames cutter/channel/slabs, Tyne channels, both gutter callers, footpath classification and repeated lift constant. It ends at **D1 numeric classification, D2 gutter, D3 drawing and D4 footpath side** and stops before line 9 until Gilles answers them. No accepted departure is inferred, no new 1911 gutter/slab/Tyne value is derived, and no game file is edited by this script.

## Actual scene and traffic diagnostics (recipe 17 lines 11 and 14)

Capture each layout serially against the same preview, before and after a build. `SCENE_LABEL` must state the true build baseline; a line-9 capture is not a line-10 capture.

```bash
SCENE_LABEL=line-11 SCENE_EXPORT_OUT=sheets/terrain-t0/line-11/scene-after-now.json TOWN=now node tools/lidar/scene-export.mjs
SCENE_LABEL=line-11 SCENE_EXPORT_OUT=sheets/terrain-t0/line-11/scene-after-1911.json TOWN=1911 node tools/lidar/scene-export.mjs
.vibe/env python3 tools/lidar/compare_scene_exports.py \
  --scene-dir sheets/terrain-t0/line-11 \
  --drawing-before-dir sheets/terrain-t0/line-10 \
  --drawing-after-dir sheets/terrain-t0/line-11 \
  --numeric-owner-register sheets/terrain-t0/line-10-total/1911-changes.jsonl \
  --out sheets/terrain-t0/line-11
```

The scene comparator fails on any `now` geometry/state difference or unowned 1911 record. BEFORE meshes have no owner tags, so shared-path/bounds records remain explicitly review-required; joined meshes are not part-level BEFORE proof.

For a drawn-traffic fingerprint difference, first repeat the AFTER run and prove a clean BEFORE environment byte-identical to the original trace. Then use `traffic-drawn-dump.mjs` (`hashes`, `rest`, `full` and `registry` modes), `ground-point-probe.mjs` and `placement-verify.mjs`; their headers carry the exact arguments. Every diagnostic run recomputes the original fingerprint as a no-perturbation control. The line-14 evidence and its limitations are in `sheets/terrain-t0/line-14/README-line14-diagnostic.txt`: 81 airborne cask moments are consistency-checked rather than exact to 1e-9, and 104 sub-grid plus 5 boundary points use exact-point AFTER owners with nearby register evidence rather than an exact changed grid row. Raw temporary dumps and worktrees must be removed; RULES.md's prohibition on `--force` applies to cleanup too.

## DEM-free checks

```bash
node_modules/.bin/tsx --test tests/lidarExport.test.mjs
npm run lint
```

The tests use only `tests/fixtures/lidar/margin-rows.json` and temporary directories. They cover JavaScript and Python null margins, exact key sets and duplicates, geometry-hash changes, output/DEM separation, correction-code parentheses, Python syntax and the sheet-loader CLI boundary. They do not sample the DEM, render the game or create repository evidence.
