# Visual overhaul: stone, light, dust, sea (plan, 16 Dec 2026)

Owner: Claude (plan and review). Builder: the 09:16 Duet coding pass, one PR per item, on the free Duet credit. Gemini does not edit any file of this series.
Requested by Gilles, 16 Dec 2026: "We test and validate the approach. The stone tones, light, dust, sea are all important."
Later visual-series plan for `plans/visuals/PLAN.md` passes 1-6 (most of those passes shipped in v1.4.0), **not the cross-plan master** (Gilles, 30 Dec 2026); later dated decisions govern. Folds in C-103 (golden hour, haze, baked contact light) and the visual half of C-063 (dust). Issue rows: C-116 to C-121 in `ISSUES.md`. The confirmed cross-plan order, scope-specific budgets and governing review rule are recorded in §8.

## 1. What the spike showed (16 Dec, branch-local, not merged)

Thames Street looking north (car at x -105, z -26) at 09:00, 13:00 and 19:00 on 14 Feb, and the harbour at 17:00, rendered headless in SwiftShader with the full path forced on (shadows, antialias). Contact sheets: `research/visual-spike-2026-12-16/` on branch `qa` (`before` = software path as CI sees it, `hw` = full path, `spike` = full path with a retuned light rig and Neutral tone mapping).

| View | Draw calls | Triangles | Textures | Programs | Geometries |
|---|---|---|---|---|---|
| Thames St 09:00 | 3,377 | 375k | 101 | 49 | 2,575 |
| Thames St 13:00 | 3,410 | 377k | 103 | 49 | 2,575 |
| Thames St 19:00 | 3,580 | 384k | 106 | 49 | 2,579 |
| Harbour 17:00 | 1,297 | 281k | 111 | 49 | 2,831 |

The scene holds 23,550 meshes and 14 lights; `oamaruWorld.ts` builds 116 materials inline.

Findings, in order of weight:
1. **Retuning the light rig alone changes little.** Sun colour, key/fill ratio and Neutral tone mapping fixed the red cast at 19:00 and nothing else of note. The coordinator's first reading (light over models) is half right: the light needs surfaces that respond to it and shadows where the eye looks.
2. **Surfaces are the main problem.** The macadam reads as timber decking (long parallel stripes). The whitestone has two unrelated looks side by side: tan horizontal bands like weatherboard on one bank, cool grey on the other. Neither reads as Oamaru stone (pale cream, fine-grained, thin light joints; H-031).
3. **Shadows stop at the car.** The shadow box is ±28 m around the car, so facades and cornices beyond it get no shadow at any hour, and nothing marks where a wall meets the ground.
4. **The sea reads as a pale flat haze** from the chase camera at 17:00: Fresnel takes the sky colour and the fog then washes it out.
5. **Draw calls are the hard limit.** 3,400 calls on Thames Street is far above what a phone sustains at 30 fps (a few hundred is the usual comfort zone). Any per-pixel cost added on top of today's scene will land on phones first. The rollout therefore cuts draw calls before it spreads new materials and shadow coverage town-wide.
6. **CI can judge the look after all.** C-103 assumed headless renders cannot show shadows. Forcing the full path in SwiftShader renders shadows and antialiasing (slowly, about 2 fps). Frame time from it is meaningless; the image and the draw-call counts are deterministic and usable.

## 2. Architecture

Three data pipelines, each with one source of truth and passive consumers. No world builder, shader or viewport block picks a colour or a light value on its own.

### 2.1 Light: one table from the sky to every consumer

```
(dayOfYear, timeHour, weather)
  -> climate.computeCelestialLight()        sun elevation and azimuth, moon (exists; make it the only sun model)
  -> render/lightingTable.sample(elev, azimuth, weather, wetness)
       = { sunColor, sunIntensity, skyZenith, skyHorizon, hemiSky, hemiGround,
           fogColor, fogDensity, hazeColor, hazeDistance, exposure, lampsLit, envBucket }
  -> consumers: sun DirectionalLight, HemisphereLight, outdoorSky dome, PMREM rebuild (on envBucket change only),
                heightFog, distance haze, waterSurface uniforms, dust tint, window and lamp state
```

- `lightingTable` is data: rows keyed by solar elevation (-12°, -6°, 0°, 4°, 10°, 20°, 35°, 60°) times weather, linearly interpolated. Golden hour is the 4° and 10° rows, not a preset or a special case.
- The viewport's own sun model (`sunDirX = cos(angle) * 65`, fixed northing -32) is deleted; the sun's position comes from azimuth and elevation. World axes: north is -z, east is +x (harbour).
- Tone mapping: `NeutralToneMapping` for both quality modes (the spike's only clear win: it stops limestone going orange at dusk). Exposure comes from the table.

### 2.2 Materials: a palette, a library, composition rules

```
render/palette.ts      named colour and roughness tokens, each tagged with its source (H-031 etc.) or "design"
render/materialLibrary.ts
    getMaterial(token, layers?) -> shared THREE material, created once, cached by key
    layers = declared weathering: sootUnderCornice, dampPlinth, dustLedge, limewash, wet
render/surfaceTable.ts physics surface label -> { roadMaterialToken, dustEmission, dustColour, trackTint, wetResponse }
```

- **Stone tokens** (H-031: whitestone unpainted or limewashed in pale colours): `whitestone.ashlar` (pale warm cream), `whitestone.weathered` (slightly darker, warmer), `whitestone.rusticated` (base courses), `whitestone.limewash` (paler, flatter), `mortar.lime` (light, barely darker than the stone). One canvas generator for all of them: ashlar courses about 0.30-0.35 m, low-contrast joints, fine fossil grain, no long horizontal colour bands.
- **Paint tokens** from H-031: rendered and weatherboard walls cream, dark cream, fawn, pale green, beige; doors and sashes dark red; frames and sills dark green or brown; corrugated iron unpainted grey or red oxide.
- **Ground tokens** from H-039 and H-036: `road.shingleDry` (pale grey-cream, wheel ruts along travel, dung-dust patches), `road.macadamWet`, `road.cobble`, `kerb.stone`, `channel.paved`, `footpath.flag`, `verge.wornEarth`, `tussock`.
- **Composition rules** (enforced by review and, where possible, by tests):
  1. World builders never construct a `Mesh*Material` and never write a colour literal. They ask the library for a token. A test counts `new THREE.Mesh(Standard|Physical|Lambert|Basic)Material(` in `oamaruWorld.ts`; the count may only go down, and reaches zero at the end of C-118.
  2. Weathering is declared per building in data (which layers, how strong), not painted ad hoc. Defaults: damp plinth 0-0.6 m, light water staining under cornices and sills, dust low on the walls and on ledges and veranda roofs in summer (no petrol-era soot; §7). No overclean facades (AGENTS.md §3).
  3. Contact darkening is baked, not computed live: a vertex-colour or lightmap strip where walls, kerbs, posts and steps meet the ground, generated from the footprint data the world already has (`getFootprintEntries`). Bounce light on facades from the same bake (C-103 part 3 moves here; Blender bakes apply only to Blender-built props: trial C-136, `docs/TECHNICAL.md` §6.2. One owner per surface: this bake never darkens a prop's own faces, a prop's bake never darkens the street or a wall, and moving vehicles are never in this bake).
  4. A new texture canvas is allowed only when a token cannot be expressed as a tint and a layer of an existing one. Every canvas names its token.
  5. Historical source first: a token or layer that shows something (dust, ruts, soot, limewash) cites H- rows; if none exists it is tagged "design" and listed in MOOD.md's gap list, never presented as fact.

### 2.3 Dust: one emitter table

```
surfaceTable[surface].dustEmission x speed x (1 - wetness) x season (summer high, winter none)
  -> render/dustSystem.ts: one instanced billboard pool (<= 256 puffs, one draw call), soft sprite,
     lit by lightingTable.sunColor, drifting with env.windMps along the same heading as chimney smoke (MOOD 4.4)
  emitters: Model T rear wheels, drays and gigs (wheels and hooves), sweeper at night (H-036)
```

Replaced the 48-point `dustPoints` pool in the viewport (24 Dec, ahead of C-119: `puffLight()` in `render/puffMesh.ts` is where the lighting table plugs in). Water spray, the snow plume and thrown grit are rows of the same table, not separate pools. As built: `docs/TECHNICAL.md` §4.

### 2.4 Quality tiers

`render/qualityTiers.ts` decides once at start: `swgl` (today's isSoftwareGl path), `mobile` (coarse pointer or small screen), `desktop`. The player's Quality key (`F`, fun/realistic) stays a look choice, not a tier.

| Setting | swgl | mobile | desktop |
|---|---|---|---|
| Pixel ratio | 1 | min(dpr, 1.5) | min(dpr, 2) |
| Shadows | off | 1024², ±28 m | 2048², ±45 m with the box biased ahead of the camera |
| Contact darkening | baked (free) | baked | baked |
| Dust puffs | 64 | 160 | 256 |
| Water | today's shader | colour gradient, glitter | plus foam lines |
| Post-processing | none | none | none (half-resolution AO only if C-119's numbers allow; never bloom, AGENTS.md §3) |

### 2.5 Budgets (Thames Street chase view, the C-116 reference views)

**Original 16 Dec targets; scope decision by Gilles, 30 Dec 2026:** the table below is retained as the series' history, not as the current cross-plan ceiling where it conflicts with later decisions. C-210 in `ISSUES.md` governs the current town (Harbour Street 1,000,000 triangles/1,750 calls; Thames Street 500,000/750; detail before frame rate down to 20 fps), provisional until the phone `?bench=1` run. `plans/town-layout/PLAN.md` Speed governs the expanded 1911 view (500,000 triangles total, 250,000 buildings, 750 calls). No ceiling is raised without a timing on a device.

| Measure | Today | Ceiling after C-117 | Rule |
|---|---|---|---|
| Draw calls (incl. shadow pass) | 3,410 | 900 desktop, 700 mobile | each later PR may not raise it by more than 5% |
| Triangles | 377k | 450k | |
| Shader programs | 49 | 52 | new material types count here |
| Textures | 103 | 110 | canvases are shared through the library |
| Lights | 14 | 14 | no new real-time lights; lamp pools stay emissive and halo quads |
| Frame time | unknown on phones | Gilles's phone with `?fps=1`: p95 <= 33 ms (30 fps floor, C-096); Mac: p50 <= 16.7 ms | measured by hand at the C-116 gate and after C-117 and C-119 |

## 3. Validation protocol (every PR of the series)

1. `tools/visual/refshots.mjs` (built in C-116) renders the reference views with `?qa=1&render=full`: Thames St north at 09:00, 13:00, 19:00 (14 Feb), Thames St in winter rain 15:00 (22 Jun), Harbour St cobbles and the sea at 17:00, Wanbrow gravel climb at 18:00 with the car moving (dust). Output: one contact sheet and `budget.json` (draw calls, triangles, programs, textures, geometries per view).
2. CI runs it on every PR of the series and fails when `budget.json` exceeds the ceilings in §2.5 or the committed baseline by more than 5%.
3. The PR body carries the before and after contact sheets side by side, and names the H- rows and MOOD.md zone lines it serves (AGENTS.md).
4. The look is judged by Gilles, not by Claude's opinion of its own work: C-116 ends at a gate (see §5).

## 4. The series (one PR each, 09:16 Duet pass)

| Issue | Item | Size | Files (no others) | Done when |
|---|---|---|---|---|
| C-116 | **Proof of concept, one block of Thames Street** (the buildings and roadway in the Thames St north reference view, both sides, about x -125 to -85, z -70 to -10, Bank of NSW block): `render/palette.ts`, `render/materialLibrary.ts`, `render/lightingTable.ts` with the celestial sun; stone and road tokens applied to that block only; `?render=full` flag; `tools/visual/refshots.mjs` + baseline `budget.json`; CI step | L | new `src/sim/render/*`, `tools/visual/*`, `src/components/OamaruViewport.tsx` (light block and QA hook only), `src/sim/oamaruWorld.ts` (that block's materials only), `src/sim/textures.ts` (stone and road canvases), `.github/workflows/ci.yml`, `tests/` | Before/after sheets for the block; stone reads as pale cream ashlar, the road as pale rutted shingle, cornice shadows at 09:00 and 19:00, sun from the north; draw calls not raised by more than 5% |
| C-117 | **Draw-call cut**: merge static meshes per block per material (`BufferGeometryUtils.mergeGeometries`), instance repeated props (windows, sills, poles, lamps, guards, chimney pots), shared geometries | L | `src/sim/oamaruWorld.ts`, `src/sim/terrain.ts` (no surface changes), new `src/sim/render/staticBatch.ts`, tests | Thames St <= 900 calls (desktop) and <= 700 (mobile); `footprintAudit`, `groundingAudit` and colliders unchanged; heritage plaques still clickable |
| C-118 | **Stone and ground, town-wide**: every material in `oamaruWorld.ts` through the library; weathering layers declared per building; baked contact darkening and bounce from footprints; kerb channel; the material-count test reaches zero | L | `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, tests | No inline materials left; reference views show one consistent whitestone family; budgets hold |
| C-119 | **Light and time**: `lightingTable` drives sky, hemi, fog, PMREM bucket, exposure and water; golden-hour rows; distance haze (C-103 parts 1-2); quality tiers with the shadow extents of §2.4 | M-L | `src/components/OamaruViewport.tsx` (light block), `src/sim/outdoorSky.ts`, `src/sim/heightFog.ts`, `src/sim/render/*` | Sheets at 06:30, 09:00, 13:00, 19:00, 21:30 show warm walls and cooler shade, haze on Wanbrow from Thames St, full night darker than dusk; no lerp of light colours left in the viewport; C-103 closed |
| C-120 | **Dust** (visual half of C-063): `dustSystem.ts` per §2.3, Model T and dray/gig emitters, wind drift, season and wetness gating | M | new `src/sim/render/dustSystem.ts`, `src/sim/render/surfaceTable.ts`, `src/components/OamaruViewport.tsx` (replace the dust pool), `src/sim/oamaruTraffic.ts` (emitter hooks only) | Summer Wanbrow climb shows a plume that hangs and drifts downwind; wet or winter roads show none; one draw call; C-063 visuals part closed |
| C-121 | **Sea and harbour**: colour by distance and depth (grey-green inshore to slate offshore), sun glitter path from the lighting table's sun azimuth, foam lines at the breakwater and wharf piles (desktop), fog on water tuned so the sea does not wash out | M | `src/sim/waterSurface.ts`, `src/sim/heightFog.ts`, `src/sim/render/lightingTable.ts` | Harbour 17:00 sheet shows a moving grey-green sea with a glitter path toward the sun, not a pale plane; one draw call; swell kept (AGENTS.md §3) |

Sea colour has no 1914 source; it is tagged "design" (period photographs are monochrome). The Otago coast's grey-green is the default.

**30 Dec 2026 reorder and part 1 (Gilles):** he explicitly allowed C-121 part 1 ahead of the unfinished C-118/C-119 slices. Part 1 removes only the double wash-out and the review-found fog-compositing/weather-response defects: `WATER_LOOK` in `render/lightingTable.ts` holds the existing deep colour, a **named-guess** 0.15 horizon-reflection cap and fog scale 1; `waterSurface.ts` keeps street-level fog density instead of adding the below-quay multiplier and composites fog after tone mapping and the output colour space. `HEIGHT_FOG_WEATHER` is shared with `heightFog.ts`, restoring the rain/snow lift on water; the evaluated land GLSL is byte-identical to the base. Both defects were pre-existing, not regressions from the cap. Distance colour, foam, the full glitter path and the one-draw-call target remain C-121 work (32 water meshes, 21 visible tiles in the proof view). `tools/visual/watershots.mjs` clears the captured fog override, asserts read-back densities 0.0042/0.011/0.015 with lifts 1/1.475/1.95, and renders old/new/magenta-mask/no-water synchronously; `waterdiff.py` uses the independent mask/no-water pair for visible coverage, rejects degenerate or mixed masks, and has a synthetic failure self-test. The true committed-build BEFORE is a separate scoped `harbour-1700` archive refshot, not the old-uniforms A/B. GPU geometry/texture counts and drawn/full pixels can vary with model loading order; the final pair and the repeat are both recorded in the metrics, not hidden by a warm-up that changes the budget metric. The acceptance and open guess are in `harden/harbour-of-1914.json`, the issue stays partial in `ISSUES.md`, and Gilles approved the tracked compressed proof and metrics in `handover/mistral-vibe/proofs/C-121/`.

## 5. Gate and order

1. C-116 first, alone. **Gate (Gilles):** he looks at the before/after sheets and at the live preview on his phone with `?fps=1`, and answers go, adjust, or stop. **Gilles, 30 Dec 2026: §7's later rule governs over this section's former merge-hold wording**—his answers steer later items; the worker still never opens or merges a PR without his explicit word.
2. Then C-117 (it pays for everything after it), then C-118, C-119, C-120, C-121, one per Duet pass.
3. Cost: about US$25-30 of Duet credit per L item and US$15-20 per M item, so about US$130-160 for the series, roughly one week of the coding share. It competes with the Model T Blender rollout and the town-rhythm block; interleave one series PR per day with at most one other PR.
4. File split with Gemini (SKILL §2f): while a series PR is open, its files go on PLAN_TONIGHT.md's "Files Gemini must not edit". From C-116 on, `src/sim/textures.ts` and everything under `src/sim/render/` stay off Gemini's list until C-121 merges. Tonight's (16 Dec) Gemini passes C-066 1a (fascia signs) and 1b (roadway look) land before C-116; C-116 re-expresses the 1b road as library tokens and must keep the signboards.

## 6. Scope-drift check (applied by the 15:16 Work pass to every series PR, and by Duet before it opens one)

Flag the PR (note in `runs/<date>-1516.md`, STATE.md and the next PLAN_TONIGHT.md as "Duet: return to plan") when any of these holds:
1. It edits a file not listed for its item in §4.
2. Its diff is more than twice the item's size class (S <= 150 lines, M <= 400, L <= 900, excluding generated baselines and images).
3. It adds a colour literal or a `Mesh*Material` outside `src/sim/render/`.
4. It adds a real-time light, a post-processing pass, a render target or a per-frame PMREM rebuild.
5. `budget.json` exceeds §2.5, or the PR has no before/after sheet.
6. **Polish signals:** more than a quarter of the diff serves one object (a single building's ornament, one lamp, one sign); geometry or texture detail under about 5 cm (beads, rivets, mortar chips); a new texture canvas for one building; work on an item not yet due in §5.
7. It changes physics, traffic behaviour, colliders, audio, UI or HISTORY.md facts.

A flag does not revert anything on its own: the next Duet pass reads it, finishes the item as planned or splits the excess into a new issue, and says which in its run log.

## 7. Look references and decisions (Gilles, 17 Dec 2026)

- **Gate rule:** no PR waits for Gilles (PIPELINE rule 8; SKILL.md §2g on `qa`). He is shown a labelled before/after image sheet, same camera, for every light, stone or sea experiment, with 1-3 concrete look questions. His answers steer later items; they never hold a merge.
- **Stone:** the C-116 whitestone tokens are accepted ("The stone is nice and creamy"). Later items keep that rendered colour; C-118 rolls it out. Colour reference: MOOD.md §2.0 (warm cream by day, creamy pink at dusk, warm lamp light).
- **Grime layer:** dust and horse traffic, not petrol soot (MOOD.md §2.0): `dustLow` (fawn-grey, lower 1 m and plinth), `dustLedge` (sills, cornice tops), `dampFoot` (winter), `waterStain` (under sills and cornices). No black streaking layer; `sootUnderCornice` in §2.2 rule 2 is renamed `waterStain`. Strength is a per-building `grime` level from MOOD.md §2.0's range: `dustLight` (default), `weathered`, `heavy` (grey-brown, heaviest on cornices, string courses, window heads and the bottom metre, lightest on flat faces; oldest exposed stores only). Painted or limewashed buildings take no grime layer beyond dust at the foot. The level lives in the building data, not in the shader.
- **Light:** Gilles likes the 16 Dec `spike` rig (Neutral tone mapping, warmer and stronger sun, cooler and weaker fill); exact values in `research/visual-spike-2026-12-16/README.md` on `qa`. They are the starting values for C-119's day rows. He also finds the dusk and night street good on the C-116 sheet.
- **Signs in stone:** the parapet, pediment and frieze lettering in MOOD.md §2.0 is the model for C-066 and C-122, always naming the 1914 occupant from HISTORY.md (H-070: the 1881 Connell and Clowes store was NMA's in 1914).
- **Generated mood references (Gilles, 17 Dec):** MOOD.md §2.0b (stills and videos in project files `visual-overhaul/mood-generated/`) are the target for colour, detail and atmosphere in every item of this series: road and dust (C-116 part 2, C-120), stone and verandas (C-118), light (C-119: bright soft summer light, no deep blacks), sea colour (C-121), countryside and trees (C-112, C-066 part 2). Each reference-shot sheet is compared against them. They never override HISTORY.md.

## 8. Cross-plan reconciliation (Gilles, 30 Dec 2026)

This document is one visual-series plan, **not the master plan**. The four governing documents were reconciled with `ISSUES.md` and every current change/entry note before another slice started. The confirmed order is **existing-deviation audit → LiDAR elevation baseline and 2021→1914 correction register → `plans/town-layout/PLAN.md` correction → layout-dependent visual work**. Recipes 15 and 16 in `handover/mistral-vibe/recipes/` own the audit and elevation methods: sourced positions, altitudes, look and aspect first; raw 2021 heights are not 1914 facts; each difference classified as confirmed error, accepted departure or registered open guess; no invented replacement.

C-121 part 1's tracked proof **looks right to Gilles**. Its remaining distance colour, foam, full glitter and one-draw-call slices may run as a narrow independent exception before layout-dependent visual work; C-121 stays partial until they and their proofs are done. The 0.15 horizon-reflection cap and blue-leaning hue remain open guesses in `harden/harbour-of-1914.json`.

The scope-specific budget decision is in §2.5 and `plans/town-layout/PLAN.md` Speed. The governing review rule is §7, confirmed over §5.1's former merge-hold wording; the worker's separate prohibition on opening or merging a PR without Gilles's explicit word still holds. The town-layout credit-renewal hold applies to Claude credits only, not Mistral Vibe.
