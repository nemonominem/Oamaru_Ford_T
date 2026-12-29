# Recipe 0 — reference work: record a source, fit an anchor, sample a DEM

**Status: tried by Mistral Vibe, 29–30 Dec 2026** (REF-093 the DEM source, REF-094 the plan anchor, REF-095 the derived height table; commits 6a78005, 1db95ab, 3a6b050 on `mistral/town-extension`). Three methods, A/B/C. Checker: `CHECKER.md` layer 1, reference-slice checklist.

## A. Record a source as a REF row + note (tried: REF-093)

1. Find the source and read its **rights word-for-word** before anything else; record the licence, the attribution lines owed for copies AND derivatives, and the citation.
2. Verify coverage and access on **public endpoints** where possible (metadata APIs, boundary polygons, tile indexes); write down what is open and what needs a login, with the exact error strings.
3. Write the note `docs/history/<subject>/<name>.md`: what it is, rights word-for-word, coverage verified, access as tried, what it is good for and what it is not (STANDARDS.md §1 step 2 — today's data is not 1914's).
4. Grep the REF number free first: `grep -rho 'REF-0NN' FIXES_AUDIT.md ISSUES.md entries/ changes/ docs/ src/ tests/ tools/ plans/ handover/ | sort -u`.
5. Write `entries/REF-NNN-<words>.md`: first line `HISTORY.md > Reference pictures and standards`, then one six-cell row `| ID | Kind | What it shows | Findings | Where | Source and rights |`. Rules that the checker enforces: cells split on `|` (no `|` inside text); the Findings cell names only findings that exist in the folded text (waiting `entries/` rows count) or is `-`; the Where cell carries the `docs/history/` path (or starts `qa: \`` / `project files: \``); the Source cell must match the republish rule for repo-stored files (`made for the game`, `no known copyright (or other) restrictions`, `public domain`, `CC0`/`CC BY`); every file under `docs/history/` is listed in a REF row and vice versa.
6. Run `.vibe/env python3 tools/ledger.py` (must print `N entries fit`) and `.vibe/env python3 tools/build_history_sources.py --check` (must print `… no faults`).
7. Commit with the trailer, push. Never edit `HISTORY.md`, `HISTORY_INDEX.md`, `HISTORY_SOURCES.json` by hand — rows wait in `entries/` and are folded on `main`.

## B. Fit an anchor: plan metres → real coordinates (tried: REF-094)

1. Dump the plan tables: a `/tmp/dump-plan.mts` that imports `src/sim/townPlan.ts` absolutely and prints `PLAN_STREETS` + `TOWN_PLACE` as JSON; run `npx tsx /tmp/dump-plan.mts > /tmp/plan.json`.
2. Fetch today's street centrelines: Overpass POST with a User-Agent (`-A 'oamaru-1914-game-research/1.0'` — without it Overpass returns 406), `out geom`, all ways named for the plan's streets inside the town bbox; project to NZTM2000 (EPSG:2193) with pyproj (`.vibe/env python3` has pyproj, rasterio, numpy).
3. Fit a **similarity transform** (scale + rotation + translation, no reflection) by iterative closest point: plan lines sampled every 10 m, each sample matched to the nearest point on **its own street's** segments, matches beyond 80 m rejected, Umeyama least squares per iteration, to convergence.
4. Run two fits: the primary **excludes** streets that OSM maps as parallel carriageways (Thames Street: ways offset 8–17 m from the centreline, drifting further where the real street bends — they bias nearest-point matching); the secondary includes everything, as the robustness check. Report both; the corners must agree within a couple of metres.
5. Cross-check with points **not used in the fit** (e.g. OSM memorial nodes): compute their plan coordinates twice — through the NZTM transform, and independently through geodesic distance + azimuth from the corner (pyproj `Geod`) — the two routes must agree.
6. Record as a note + REF row (method A): per-street RMS, scale, rotation, the corner in NZTM2000 and lat/lon, the transform formula and its inverse, true bearings (note the ~1.4° meridian convergence at Oamaru — grid bearing ≠ true bearing), accuracy statement, and **every discrepancy found** (e.g. H-163's 508 m memorial figure vs the fitted 490.1 m) flagged for re-measure, never silently mended.
7. Rights: fitted numbers made for the game; OSM © OpenStreetMap contributors, ODbL — no OSM geometry republished, only derived numbers.

## C. Sample a DEM at the plan's places (tried: REF-095)

1. Get the tiles (LDS data APIs need a login — Gilles downloads in his browser; record the crop bbox, the layer — DEM not DSM — and the tile count). Raw tiles stay out of the public repo.
2. Inspect with rasterio: CRS (EPSG:2193), resolution (1 m), dtype, nodata (−9999); read one `.xml` per tile for the datum and accuracy **word-for-word** ("Vertical Accuracy Specification is +/- 0.2m (95%)", "Vertical datum is NZVD2016."); build a tile index from the bounds; check the union bbox covers the plan area.
3. Map plan metres → NZTM2000 through the anchor (recipe B / REF-094): `real = scale · R(rotation) · plan + corner`.
4. Sample bilinear over the 2×2 pixels around each point; fall back to the nearest valid pixel when any of the four is nodata; mark over-water points honestly as no data.
5. Verify the sampling: nearest-pixel vs bilinear must agree within ~0.1 m on test points; each tile's `.tfw` world file must agree with its GeoTIFF transform; the tiles must match an independent tile index (the point-cloud tile names) — an independent confirmation the right tiles were read.
6. Write the table note (place | plan x,y | NZTM x,y | height | relative to the corner | tile) + REF row (method A), with: datum named (NZVD2016), margins (±0.2 m vertical 95 %, ±1.0 m horizontal 95 %, plus the anchor's own error × slope), the CC BY 4.0 attribution line owed for derivative works word-for-word, and the cautions (2021 ground, not 1914's — later cuttings, quarries, reclamation, raised footpaths must be taken out; a DEM is bare earth but keeps today's walls and fill; heights quoted to 0.01 m for arithmetic only).
7. Store derived heights as **relative values with the datum named** (the game's datum is its own); if they ever ship in the game, the attribution line is owed in the credits/README.
