# PRIORITIES FOR GILLES
 1. Q-DATA-006 — ground-height reference and early street levels.
This is the most important. All 229 height-correction groups remain unresolved. Alongside it, Q-DATA-014 can help clarify the LiDAR study area and what evidence would justify corrections.
 2. Q-DATA-009 — the above-bridge roads, buildings and frontages.
We already have measured overlaps and large position discrepancies. I should not move those features until the evidence is reconciled.
 3. Q-DATA-007 and Q-DATA-008 — memorial and railway/creek evidence.
These become priority when those particular corrections are next. The memorial records-request drafts are ready but still unsent.
 4. Q-DATA-015 — permission to use modern imagery and videos; Q-DATA-011 for restricted harbour plans.
These are important before further Street View, video or restricted harbour-plan collection. They do not stop unrelated work.
 5. The remaining questions can wait for their relevant slice.
Q-DATA-017 below is still open, but it is less urgent than the ground heights and above-bridge layout.

Best use of your time now: review the ready visual sheets—especially sheets/c121-water-part2/drawcall/whole-sea-report.md—and help with Q-DATA-006 and Q-DATA-009 when you can. You do not need to answer the whole list before work can continue.

# Data and QA requests for Gilles

**One review file, current 30 Dec 2026.** These are requests for missing historical/technical data and for Gilles's visual or auditory QA. They are **not** questions about refactoring, tests, recipes or other process logic. Mistral Vibe owns those choices and continues with recorded best guesses under Gilles's latest instruction. An answer here closes a guess or supplies evidence; no answer is needed to keep the current recorded-guess work moving.

For every item: please supply the source, its date, the exact observation or measurement with margin, and enough fixed marks/camera/plan information to place it. New reference images must have reuse rights and be listed through `entries/` and `docs/history/` in the same change. Modern images alone do not prove a 1914 fact.

## A. Current terrain/gutter/drawing guesses

### Q-DATA-001 — Thames gutter cross-section in 1914

- **Needed:** a dated c.1905–1918 photograph, council cross-section, tender or works record showing the east and west kerb/gutter existence, side, width, depth, edge and kerb dimensions.
- **Current recorded guess:** east retains the now cross-section (`gutterM 0.36`, `gutterDeepM 0.07`, `edgeM 0.11`, `kerbM 0.15`); west has no gutter (`gutterM null`, `gutterDeepM 0`, `edgeM 0.15`, `kerbM 0.2`). Every 1911 value is marked `basis: "guess"`.
- **Why:** H-162 records an 1894 request, not construction; REF-059 is about the 1920s. The current numbers must not silently become 1914 facts.
- **Record:** `harden/thames-gutter-1911.json`.

### Q-DATA-002 — Gutter endpoints and junction continuity

- **Needed:** dated plans or photographs at each Thames footpath end, side street, railway and creek showing whether the channel continues and where it stops.
- **Current recorded guess:** spans derive from active footpath rows with the existing 2 m free-end rule. Only rows sharing the active Thames frame count as continuations in 1911, preventing retained now-world rectangles from making accidental junctions. Derived local spans are west `[-566,-324], [-306,-120], [-102,-80]`; east `[-586,-485], [-462,-138], [-102,-80]`.
- **Proof already held:** the same derivation reproduces all four now spans exactly: `[-138,-107.7], [-100.3,-77.6], [-57.8,-12.8], [12.8,103]`.
- **Record:** `harden/thames-gutter-1911.json`.

### Q-DATA-003 — Thames cutter, channel and crossing slabs

- **Needed:** dated evidence for the southern cutter end, channel face/levels and any pedestrian crossing slabs, especially evidence before the 1920s.
- **Current recorded guess:** the 1911 cutter ends at the active Thames row's frame corner; channel geometry follows the active gutter rows. Crossing slab count is **0** in 1911 because the held source explicitly says no source shows the crossing before the 1920s. This is a conservative guess, not proof of absence.
- **Record:** `harden/thames-tyne-drawing-1911.json`.

### Q-DATA-004 — Tyne kerb channels

- **Needed:** a dated Tyne Street cross-section or photograph giving channel existence, both offsets, width, level and span ends at junctions.
- **Current recorded guess:** each active 1911 Tyne road piece is drawn whole with the now Tyne material because the active pieces already end at plan junctions. Each carries the now channel cross-section on both edges: width **0.54 m**, lift **0.034 m**, with a **0.4 m** junction trim at each piece end. The material, cross-section and trim are guesses; the road-piece geometry comes from the active table.
- **Record:** `harden/thames-tyne-drawing-1911.json`.

### Q-DATA-005 — Footpath materials and kerbs in the 1911 frames

- **Needed:** dated evidence for gravel/tar surfaces, stone/timber kerbs and their dimensions on each side of Thames Street and at Tyne Street.
- **Current recorded guess:** the now materials and kerb dimensions are carried into the active 1911 rows with `basis: "guess"`; the side itself comes from active `kerbEdge`/frame geometry rather than float equality.
- **Record:** `harden/thames-gutter-1911.json` and `harden/thames-tyne-drawing-1911.json`.

## B. Elevation, topography and physical layout

### Q-DATA-006 — Datum and early-ground levels (84 overlapping assignments)

- **Needed:** place-specific council levels, period road cross-sections or dated photographs solved on fixed marks for the datum group and the early street/edge/ground assignments. A network-wide vertical shift is not an acceptable substitute.
- **Current state:** all **229** correction groups remain `unresolved`, `correctionMetres: null`, `acceptedByGilles: false`; raw 2021 DEM heights are evidence, not 1914 facts. Null margins remain null.
- **Registers:** REF-104 in `docs/history/ground/lidar-elevation-baseline-2026.md`; local machine registers `sheets/lidar-elevation-baseline/correction-register.json`, `.csv` and `correction-evidence.md`.

### Q-DATA-007 — Troopers' Memorial original and relocated sites

- **Needed:** exact old/new coordinates and levels, the 2008 dismantling/relocation plan or consent, foundation levels and datum, and an original-site survey or photograph solved on fixed marks.
- **Known facts already held:** unveiling **2 Feb 1905**; dismantling/relocation in **2008**, **40 m south / 180°**. NZTA award **Oamaru Monument Relocation, TNZ 0160/00**, tender close **11 Dec 2007**, Fulton Hogan Ltd, contract price **$685,356.95**, awarded **11 Mar 2008**. These do not supply the exact sites or levels.
- **Open measurement:** PLAN `(0,508)` versus the constructed/modern-node comparison near **490.1 m** remains unresolved; the constructed `(0,489.6)` row is not sourced.
- **Ready request drafts, still unsent:** `claude_workspace/email_drafts/2026-12-30_waitaki-thames-st-memorial-records_v2.txt` and `claude_workspace/email_drafts/2026-12-30_nzta-thames-st-memorial-records_v4.txt`.

### Q-DATA-008 — Railway and creek works (7 overlapping assignments)

- **Needed:** dated 1914 track/creek sections, crossing records and later alteration plans, including whether a Severn Street crossing existed in 1914 and its level.
- **Current state:** H-017 is documented in **1948**, not verified for 1914. PR-only answers do not settle it. Live-minus-plan railway delta remains **-3.5729026991125465 m** pending evidence.

### Q-DATA-009 — Above-bridge roads, buildings and frontages (133 overlapping assignments)

- **Needed:** dated plans/photos that settle the above-bridge road and footpath overlaps, Empire Hotel position, memorial approach, railway crossing, narrowed frontages and building front distances.
- **Measurements awaiting source reconciliation:** 1911 above-bridge export has **21 building/road overlaps / 2743.894815 m²** and **12 footpath/road overlaps / 988.249490 m²**; road-id partition **8 now-only / 26 1911-only / 6 shared**. Narrowed frontages are four sea-side rows at **0.7128099173553719×** and five Tyne rows at **0.8125×**. Built-minus-plan front distances include bank-nsw **122.37355507926848 m**, national-bank **123.31267322629094 m**, empire-hotel **232.61984118991404 m**.
- **Bank corner:** please supply the period corner evidence for the measured approximately **83°** proposal; the current **90°** remains unchanged in this slice.

### Q-DATA-010 — Star & Garter lettering and footpath level

- **Needed:** a dated close photograph or specification giving the actual lettering text, glyph run, scale, gaps and paint colour, plus works records dating and locating the footpath raise.
- **Proof already held:** `sheets/star-garter-glyph/report.md` measures photograph mark **3.958960 m**, actual ink **3.110000 m**, shortfall **0.848960 m / 21.444016%**; wall-plane residual max **0.382303089372 px**. The table cell **4.1 m** is not the drawn glyph run. The footpath is separately measured **0.37 m higher** than in the 1880s; date and extent are unknown.
- **QA requested:** please inspect `sheets/star-garter-glyph/frontviews/star-garter-old-photograph-over-annotated.png` and report any visible mismatch. No lettering or level change is implied by this request.

### Q-DATA-011 — Harbour reclamation and shore levels (25 overlapping assignments)

- **Needed:** dated harbour/engineering plans with reclamation extents, fill levels, wall sections and railway levels, plus rights-cleared copies of REF-008/009/010 and clarification of the committed REF-001 derivative.
- **Current state:** modern shoreline geometry and 2021 levels do not prove the 1914 shore. No harbour move is made by the current terrain recipe.

### Q-DATA-012 — Hills, cuttings and western rise (48 overlapping assignments)

- **Needed:** period surveys, quarry records, road/rail sections and dated photographs for Cape Wanbrow, Wharfe, Wansbeck and the western rise, with horizontal and vertical datums.
- **Current state:** the largest absolute baseline differences include `current-road:wanbrow-summit:corner2` **14.87679800463235 m** and `current-road:quay-main:corner3` **14.868234554773846 m**. They are not accepted altitude corrections.

### Q-DATA-013 — Ground disc and the 18 unregistered pothole rows

- **Needed:** dated evidence for the ground disc `ph-thames-north` and for the presence, absence, places and dimensions of the 18 unregistered `ROAD_POTHOLES` rows.
- **Current state:** the disc is historically unresolved. No pothole removal or new pothole is made by recipe 17; any later visual-plus-physics slice needs its own BEFORE/AFTER proof.

### Q-DATA-014 — LiDAR scope and 2021→1914 correction evidence

- **Needed:** the definition of the **72** study boxes versus the **1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes** held locally, and period evidence for each proposed correction group.
- **Held dataset:** Otago Coastal Catchments LiDAR 1 m DEM 2021, EPSG:2193, NZVD2016, vertical **±0.2 m (95%)**, horizontal **±1.0 m (95%)**. Required attribution is preserved in `tools/lidar/README.md`. Raw tiles remain local and ignored.

## C. Source rights and other missing reference data

### Q-DATA-015 — Modern imagery and video rights

- **Needed:** written permission or licence terms covering local storage and derived measurements for the manual Street View snapshots, the **34 unique tracked measurement files** naming Google Street View, the excluded **37 images / 38 loads**, and reuse of the **3 MP4s / 34 frames** under `handover/free-videos/`.
- **Current state:** the free API quota is not a rights grant. Restricted images stay out of the public repository; no bulk Street View resume is inferred. Record: `harden/modern-street-snapshots.json` and `harden/modern-video-references.json`.

### Q-DATA-016 — Names, voices and remaining reference facts

- **Needed:** primary sources for Finch's name, H-062/H-070 naming, Arthur's historical lines and any other proper name currently marked unverified; period evidence for the true-scale lap and harbour draw-distance/cost questions; the phone/Device measurements needed to close the hardware bench and C-066/C-122 records.
- **Current state:** invented or unverified names and voices remain labelled as such in `characterNames.ts`, `src/help/whosWho.ts`, `HISTORY.md` and the relevant `harden/` records. No robotic voice or unverified proper name is to be presented as fact.

### Q-DATA-017 — Bank of New South Wales balustrade in 1914

- **Needed:** a dated 1914 photograph or contemporary record showing the building's top, with reuse rights and enough fixed marks/camera information to measure it.
- **Current recorded inference:** the about-1908 photograph REF-093 shows and measures an open balustrade. NZHistory's "now slightly reduced" and the solid attic in modern photographs support the inference of a later reduction, but no dated 1914 observation is held. Gilles chose **Keep as inference** on 30 December 2026; this is not a verified 1914 fact.
- **Records:** `entries/H-174-bonsw-balustrade-1908.md`, `harden/bank-nsw.json` and `tools/measure/bank-nsw.json`. The documentation wording was aligned with the inference; no game geometry or measurement mark changed.

## D. Visual and auditory QA requested from Gilles

These are requests for your eyes and ears, not process decisions.

1. **Terrain sheets — produced and awaiting your visual QA:** please inspect `sheets/terrain-t0/after/now-views.jpg` (ten now BEFORE/AFTER pairs, each labelled 0.00% changed), `sheets/terrain-t0/after/1911-views-changed.jpg` (eight changed 1911 views, eye only), `sheets/terrain-t0/after/1911-views-unchanged.jpg` (the other two identical 1911 views), and `sheets/terrain-t0/after/plan-1911.jpg` (all 13 streets). Concentrate on Thames/Tyne gutters, footpath kerbs, road cutters and the above-bridge ground. Report any floating strip, z-fighting, wrong surface, impossible join or anachronistic detail you can see. The numeric evidence comes first; a look never overrides a failed measurement or accepts a guess.
2. **Star & Garter:** inspect the existing annotated lay-over linked in Q-DATA-010 and report the visible lettering mismatch.
3. **Sound:** no voice or sound-table change is made in recipe 17 lines 1–18. The 1911 drawn-traffic fingerprint changes with ground-driven Y/tilt, but these captures make no auditory proof. If you play the current branch, please listen for unnatural voices, wrong hooves/surfaces, bagpipe cut-off failures, robotic synthesis and missing spatialisation, and name the time/place.
4. **Current numeric proof, no eye review substituted:** `sheets/terrain-t0/after/comparison.md` records zero now shared-field differences and **10,001** owned original-BEFORE→AFTER 1911 numeric differences (211 targets / 9,790 grid), with zero unowned rows. Line 11 separately registers the drawing changes and **53 review-required attributions**; line 14 registers the traffic-diagnostic limits. None of these 1911 changes is historically accepted merely because the code runs or a sheet passes.

## How answers are applied

- A sourced answer goes through `entries/`, `HISTORY.md` on the next fold, the relevant measurement table and the guess record. The guess is then marked `settled` with its finding id, or corrected and re-proved.
- If the answer refutes the current best guess, the table and BEFORE/AFTER evidence are corrected in a named step; the old guess is not hidden.
- If no answer arrives, the guess remains open in `harden/` and linked here. It is never relabelled as verified fact.
