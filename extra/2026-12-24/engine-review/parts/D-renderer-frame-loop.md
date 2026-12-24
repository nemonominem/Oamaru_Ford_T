# D. Renderer and frame loop (review of main 300474e, 24 Dec 2026)

Nothing was run (no `node_modules`); no frame time here is measured. Claims are marked READ (seen in code), DOC (stated in a doc) or INFERRED. `VP` = `src/components/OamaruViewport.tsx`.

## 1. How it works now

**Path of one frame** (READ)

| # | Step | Where | Cost class |
|---|---|---|---|
| 1 | `tick()` from `requestAnimationFrame`, no cap; paused: 60 ms timer, redraw only when a key string changes | VP:6273-6387 | trivial |
| 2 | Clock, weather, mode sync, tour, countdown, head-look | VP:3995-4335 | trivial |
| 3 | Fixed ticks of 1/120 s (2 a frame at 60 fps, 4 at 30, up to 9 at the 0.08 s cap): car, Rapier contacts, railway, then `traffic.update()`, which also poses the figures | VP:4371-4418, `fixedTicker.ts:12` | per actor, times ticks |
| 4 | `world.update` (tree cards re-aimed per instance, ship, smoke, shunter), standings, audio, speech, passengers | VP:4490-5012 | per actor |
| 5 | Light block (sky, fog, sun and shadow box, exposure, PMREM key) | VP:5014-5129 | trivial |
| 6 | Weather particles (rain 360, snow 320, wind 130), car pose, tracks, steam 26, dust 48 | VP:5134-5404 | trivial |
| 7 | Occupant IK, camera | VP:5489-5611 | trivial |
| 8 | `distanceTiers.update(camera)`: `updateWorldMatrix` per actor | VP:5614, `drawBudget.ts:380-403` | per actor |
| 9 | `renderer.render`: matrix update of every object, shadow pass, cull, sort, main pass | VP:5680 | 3 full-scene traversals (INFERRED from three.js) |
| 10 | Every 50 ms: HUD push (2 `setState` here, 4 in `App`); vignette style write every frame | VP:5683-5774, 6368 | React render |
| 11 | `frameStats.push`; overlay text every 500 ms | VP:6375-6380 | trivial |

Passes: shadow + main; no post-processing, no render target except PMREM (READ). Recording with another angle: two full renders, each with its shadow pass, plus a canvas copy, every frame (VP:5635-5663).

**Renderer configuration** (READ)

| Item | Value | Where |
|---|---|---|
| Antialias | on (off on software GL) | VP:673 |
| Pixel ratio | min(dpr, 1.5 "fun" / 2 "realistic"); 1 on software GL; set at start and on quality change only | VP:681, 552-558 |
| Tone mapping, output | ACES Filmic; exposure 1.14/1.0 by day to 0.56/0.44 at night; sRGB | VP:678-680, 5113 |
| Shadows | sun only, PCF, 2048 x 2048, box ±28 m = 2.7 cm a texel, centred 12 m ahead of the car plus 14 m along the view; redrawn every frame; not snapped to texels | VP:685-686, 742-756, 5074-5086 |
| Lights | 14: hemisphere, sun, 10 street `PointLight`, 2 headlamp `SpotLight`; switched by intensity, never `visible` | VP:739-742, `oamaruWorld.ts:4456-4475, 5013`, `modelTFittings.ts:274, 371` |
| Environment map | PMREM at start, then when `weather|bucket|round(sunAngle x 3)` changes | VP:721, 5116-5124 |
| Fog | `FogExp2` 0.0042 (clear) to 0.015 (snow); height patch on materials present at start | VP:714, 5057-5067, 1054 |
| Camera | fov 50 (46 orbit), near 0.12, far 520 m in all weather | VP:725-730 |
| Programs | 52 a view; all 6 `onBeforeCompile` patches set `customProgramCacheKey` | `budget-baseline.json`, `heightFog.ts:65`, `oamaruWorld.ts:251, 298`, `materialLibrary.ts:127`, `modelTFittings.ts:415`, `modelTGeometry.ts:150` |
| Left at defaults (grep: 0 hits) | `matrixAutoUpdate`, `shadowMap.autoUpdate`, `sortObjects` (opaque objects sort by material, then depth: INFERRED), `info.autoReset` (`renderer.info` is read only by QA hooks, VP:2493-2498); no `BatchedMesh` | `src/` |

Tiers in code: software GL or not, and fun/realistic (pixel-ratio cap, exposure, sun strength). No adaptive resolution (READ).

## 2. Faults, ranked by likely cost on a Mac mini

1. **Draw calls: 3,020 on Thames St, shadow pass included** (DOC, TECHNICAL §4.1). Buildings 860, people 808, side-street blockades 783: 81% of the frame, at 18 to 49 triangles a call. At the harbour the blockades are 595 of 1,344. §4.1's "Not done" list omits blockades. INFERRED the largest main-thread item.
2. **Per-pixel load is fixed** (INFERRED). Every lit material loops over 12 point and spot lights by day too, because lamps are dimmed to 0, not removed; the canvas goes up to dpr 2 with antialiasing; nothing lowers resolution when frames run long.
3. **Simulation cost rises as the frame rate falls** (READ). Figures are posed inside each tick (`oamaruTraffic.ts:4123-6232`, about 279 pose writes in `update`): twice a frame at 60 fps, 4 times at 30, 9 at the cap. A slow frame makes the next one slower.
4. **No frame cap** (READ, VP:6385). On a 120 Hz display the whole render runs twice as often; the readout still says "60 ok".
5. **React work 20 times a second** (READ). One push sets four states in `App` (`App.tsx:1084-1086, 1552, 1555`) and two in the viewport (VP:5697, 5714). No `React.memo` in `src/` (grep: 0), so `App` (1,774 lines), the viewport's JSX and the SVG minimap (1,187 lines) re-render on every third frame, outside `workMs`. Also per frame: `setIsRecordingUi(false)` (VP:5678).
6. **Nothing is frozen** (READ). Every object's matrix is recomposed every frame; parts hidden by the distance tiers stay in the traversal (`drawBudget.ts:399`). The object count is recorded nowhere.
7. **Shadow pass**: every caster in the 56 m box, every frame; every GLB mesh casts (`assetModels.ts:98`); 145 `castShadow = true` sites, no size rule. Without texel snapping, edges crawl while driving (INFERRED).
8. **PMREM rebuilt every 2.1 to 3.3 s when the clock runs on auto** (READ: 0.45 game hours a second, VP:4045, and the `round(sunAngle x 3)` term). Each rebuild makes a new target (VP:5120-5123) and makes three.js look up every material's program again (INFERRED). The default preset is `day` (`App.tsx:69`), so normal play is spared.
9. **Recording doubles the frame** (READ); C-033 (12 fps recordings) is open.
10. **Far plane 520 m in all weather** (READ). In rain (density 0.011) fog passes 99% at 195 m; everything beyond is drawn in full.
11. **Height fog installed once** (VP:1054). GLBs mounted later (`assetModels.ts:118-131`: wagons, wheelbarrow, drivers, skinned figures) never get it: different fog on them, extra program variants, a compile on first sight.
12. **Smaller**: `devicePixelRatio` changes are not followed (VP:1063-1074); about 25 to 40 small objects are allocated a frame (VP:4351-4416, 5072-5090, 5126, 5283), INFERRED harmless.
13. **The readout cannot decide anything** (READ, `frameStats.ts`): last 600 frames only, wiped on pause (VP:6286), no worst frame, no split by phase, no GPU time, no export; `work` leaves out React and the GPU process.

## 3. Proposed changes, ranked

| # | Change | Player gains | Size, risk | Proof | Must not break |
|---|---|---|---|---|---|
| 1 | Frame probe and switches (§5) | nothing directly; every row below needs it | S, low | JSON from the Mac | smoke test |
| 2 | Merge still parts by material per 80 m tile: blockades, then buildings | INFERRED 1,200 to 1,500 fewer calls on Thames St | M, medium | `renderBreakdown` calls for both kinds; probe `submitMs` p50, view A | refshots pixel compare (0.02%, 20 a block); plaque clicks; blockades opening by mode. Plain merging suits the world-space stone UVs; `BatchedMesh` does not yet (`materialLibrary.ts:103`: no batching branch) |
| 3 | Pose figures once a frame: `traffic.update` split into move (per tick) and pose (per frame) | figure cost halves at 60 fps, quarters at 30 | M, medium | probe `simMs` p50 at a race start | replay identity tests, `raceContacts.test.mjs` |
| 4 | Cap at 60 (skip a callback under 12 ms) | no wasted frames on 120 Hz | S, low | `intervalP50` 8.3 to 16.7 ms | 144 Hz judder: check by eye |
| 5 | Three pooled `PointLight`s moved to the nearest lamps (14 lights to 7) | lower per-pixel cost at any hour | S, low | view A p95 at full window, only if §5 says pixel-bound | `thames-n-1900` refshot; halos stay |
| 6 | HUD bridge: telemetry in a store read by the few components that show it; minimap at 10 Hz | steadier frames | M, medium | React commit ms and commits a second (probe) | smoke test HUD |
| 7 | Freeze still world objects (`matrixAutoUpdate = false`) | INFERRED about 1 ms | S-M, medium | `submitMs` p50 | clock hands, ship, train, blockades: refshots, trainshots |
| 8 | Shadow caster rule in `drawBudget.ts`: parts under 1.5 texels (4 cm) do not cast; snap the box to texels | fewer shadow calls, steady edges | S, low | `shadowCalls` in `breakdown.json` | refshots compare |
| 9 | Pixel-ratio governor in steps of 0.25, only if pixel-bound | holds 60 | S-M, low | `overTargetShare` | text sharpness, by eye |
| 10 | Far plane from fog density above 0.007 | fewer calls in rain and snow | S, low | calls in `thames-rain-1500` (2,999) | that refshot |
| 11 | Each S: PMREM on bucket change with one reused target; recorder's second camera at 30 fps with one shadow pass (C-033); height fog and compile on model mount | no hitch on auto clock; recordings at 30 fps; same fog on GLBs | S each, low | probe frames flagged `envRegen`; recorded fps; programs count | dusk reflections; trainshots; programs +5% |

`BatchedMesh` for far figures: it fits from the renderer's side (one material, a matrix and a colour per limb; `heightFog.ts:19-21` already has the batching branch), but only after row 3, and the stone UV patch needs the same branch before any building uses it.

## 4. Where code and docs disagree

| Doc | Code |
|---|---|
| TECHNICAL §4, OVERHAUL §2.1: Neutral tone mapping, exposure from the table | ACES (VP:679); exposure from literals (VP:5113) |
| §4: light table has rows "by solar elevation and weather" and feeds hemisphere, fog, sky | `lightingTable.ts` gives sun colour and scale by elevation only; weather dim, hemisphere, fog and sky colours are literals in VP:5023-5111. §2 rule 5 is not met |
| §4: tiers `swgl`, `mobile`, `desktop` decided once | no such names in `src/` (grep: 0); phones get the desktop path |
| §4: dust is one emitter table and an instanced pool | 48 `Points` with inline rules (VP:884-903, 5357-5403) |
| OVERHAUL §2.5: 900 draw calls on desktop | CI limit 3,400 (`budget-baseline.json`) |
| OVERHAUL §2.1: PMREM on bucket change only | extra sun-angle term (VP:5117) |
| OVERHAUL §2.4: desktop shadow box ±45 m | ±28 m (VP:749) |
| §7: viewport 6,773 lines | 7,151 |

## 5. What only the Mac can tell, and what to measure tonight

Unknown until measured: whether the frame is bound by draw calls or by pixels, the display's refresh rate, GPU time, Rapier's cost at a race start.

**Probe to build** (`src/sim/frameProbe.ts`, DOM-free). Per frame: `intervalMs`, `simMs` (to VP:4422), `poseMs` (to VP:5613), `submitMs` (to VP:5681), `uiMs`, `ticks`, `calls`, `triangles`, `gpuMs` (`EXT_disjoint_timer_query_webgl2`; else null, with the share of frames whose `fenceSync` was still pending at the next callback), flags (`envRegen`, `recording`). Summary over the whole run: p50/p95/p99/max per field, the 20 worst frames with place and flags, React commit ms (`<Profiler>`), object count, pixel ratio, buffer size, GPU name, quality, contact engine, build. Export: `__oamaruQa.frameProbe.stop()` returns JSON; `?fps=1&probe=1` adds a "Copy JSON" button. Switches: `?pr=`, `?shadows=0`, `?hz=60`.

**Tonight, with what exists** (about 15 minutes; pane visible and focused; published build with `?fps=1&qa=1`):

1. Console: `devicePixelRatio`, `innerWidth`, `innerHeight`, `__oamaruQa.renderInfo().softwareGl` (must be false). Note the Mac's chip and display.
2. Paste the view loader from `tools/visual/refshots.mjs:57-72` as a function. View A: x -105, z -26, yaw π, 09:00, day 45, sunny, chase. Wait 20 s without pausing; write down `JSON.stringify(__oamaruQa.frameStats())` and `drawCalls` from `renderInfo()`.
3. Halve the window's width and height (a quarter of the pixels, same view). Read again.
4. Full window, Quality "realistic" (cap 2). Read.
5. View B: x 96, z 4.5, yaw 1.48, 17:00 (1,344 calls). Read.
6. View A at 21:00, then day 173, 15:00, rainy. Read each.
7. Race start with all entrants; read; repeat with `&contacts=builtin` (C-137).
8. Drive Thames St for 60 s, chase then cockpit; read at the end without pausing.
9. Record 20 s with a record angle different from the view; read.

**Reading it.** `intervalP50Ms` near 8.3: a 120 Hz display, so the cap comes first. Step 3 lowers p95 by over 20%: pixel-bound, rows 5, 9 and 10. Step 3 changes nothing and A is much slower than B: call-bound, rows 2, 7 and 8. `workP95Ms` near the interval: main thread, rows 2, 3 and 6. Step 7 over 2 ms of `work` worse than step 2: row 3 and the Rapier check.

## Structural debt: the first cut

One effect, VP:662-6469. Seams: renderer and lights 666-758; world build 760-1058; resize 1060-1079; recorder and postcard 1604-2090; input 2217-2450; QA hooks 2451-3305; state capture and apply 3306-3900; `stepSimulation` 3987-5775 (ticks 4337-4436, light 5014-5129, effects 5134-5404, camera 5489-5611, draw 5613-5685, HUD push 5687-5774); scenarios 5809-6264; tick 6273-6387; dispose 6395-6467.

First cut: `src/render/lightRig.ts`: a pure `computeLightState(env, quality)` returning the numbers of VP:5014-5117, and `applyLightState()` writing them to sun, hemisphere, sky, fog and exposure, with set-up 739-758. About 130 lines moved. It reads `env` and the car's position and writes only light objects: no input, no React. Held by a Node test of golden values for the five reference views and by refshots (same pictures, same `budget.json`). It also moves the literals into the lighting table, closing three rows of §4.
