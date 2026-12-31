# Oamaru 1914: Technical Paper

**Status:** living document, first written 18 Dec 2026 (v1.9.5, main `d24f402`). **Owner:** Claude (QA, architecture), decisions by Gilles.
**Related:** [`AGENTS.md`](../AGENTS.md) (guardrails) · [`plans/visuals/OVERHAUL.md`](../plans/visuals/OVERHAUL.md) (rendering architecture) · [`RACE_DAYS.md`](../RACE_DAYS.md) (race-day data) · [`QA.md`](../QA.md) (QA workflow) · `PIPELINE.md` on branch `qa` (who codes, when, on what credit) · [Fable peer review, 11 Dec](https://claude.ai/artifact/PtpVMVFtXp8XDTk7rfeDyk) (independent review this paper starts from)

This paper records the architecture: what each layer owns, where each kind of data has its single source, and the rules that keep it that way. Read it before any change to the engine, the simulation, collisions, rendering or the pipeline. Update it in the same PR when such a decision changes. Game content and history are not here: they live in `GAME_DESIGN.md`, `MOOD.md` and `HISTORY.md`.

---

## Working tips

Read these first. A new lesson that holds beyond one feature goes here, in a few lines, with its evidence and a link to the full rules.

- **A view is slow, or its drawing budget is full.** Measure before cutting: `__oamaruQa.renderBreakdown()` lists the cost by kind of object. Look first for things drawn that nobody can see: out of view, or smaller than a pixel at that distance. Fix them with one shared rule, not by trimming models one by one. Prove it with pictures from the same cameras. Never raise the limit. Evidence (24 Dec 2026, C-139): Thames Street went from 391,142 to 182,556 triangles with the same picture. Rules: [§4.1](#41-what-is-not-drawn-c-139-24-dec-2026).
- **Many small things that must look deep, and no triangles left.** A flat rectangle whose shader follows the line of sight can hold a window reveal, a shelf or a whole room for two triangles, and one table in a texture lets every such rectangle share one material and one draw call a building. Evidence (25 Dec 2026, U-041): about 1,600 openings with rooms cost no more triangles than the flat panes before them, and Thames Street went from 1,505 draw calls to 979. Rules: [§4.6](#46-doors-windows-and-the-rooms-behind-them-u-041-25-dec-2026).
- **On a phone, something important arrives last.** Files asked for together share the link, so all of them come late. `arrivals.ts` says who comes when: whoever drives, Arthur, the tree pictures, the driver's partner, each alone; then everybody else, two at a time, nearest to the car first; Rapier's 811 KB wait for those four (U-086, C-197). The queue (`fetchQueue.ts`) runs in a worker, because building the town holds the page up for seconds and the next file would be asked for only after it; the worker must run before that starts, so `main.tsx` waits for it. On a 1.4 Mbit/s link the driver's file is here after 8.8 s (12.8 when it shared the link with Arthur's), Arthur's after 11.5 (11.8); on 8 Mbit/s every figure of the street after 7 s (14 before). Then unpacking is the wait: the first two are unpacked at once, the others one at a time after them. Measure with a throttled server, not with the browser's own throttle: that one does not reach a worker. What each moment may weigh: `tests/loading.test.mjs`. Code-built stand-ins are never seen while a model is on its way: every loader calls `standInFor()`.
- **A shader program too many.** three.js draws a material that is `transparent` and `DoubleSide` in two passes, each with a program of its own. Leaf cards with `alphaTest` need neither: leave out `transparent`, or set `forceSinglePass`. Evidence: joining the villas' gardens (U-071) to the trees (U-069) took the town from 55 to 57 programs, limit 56, and both extra ones were the garden leaves' two passes (25 Dec 2026).
- **A visual A/B must not move the actors, pin the wrong weather or invent its mask.** Separate page loads can change people, carts and loading order, so their pixel diff is not a shader proof. `__oamaruQa.stage()` exposes the live scene: clear any captured fog-density override, assert the read-back weather density, then render old, new, a flat-key target mask and the no-target frame synchronously in one browser evaluation, without `stepSim` or an animation frame between them. Coverage is `mask != no-target`, with the scene's occluders retained; `(old != no-target) | (new != no-target)` is tautological and proves nothing. Every changed pixel must lie inside the independent mask; degenerate full-frame coverage and a key in the no-target frame are rejected, and a synthetic self-test must prove those failures. Evidence (30 Dec 2026, C-121 part 1): read-back densities 0.0042/0.011/0.015 and lifts 1/1.475/1.95; sunny 67,997 changed pixels, rainy 67,922, snowy 61,275, each against 67,997 independent visible-water coverage pixels with 0 outside. `tools/visual/watershots.mjs` and `waterdiff.py` reproduce it; `waterdiff.py --self-test` proves the checker can fail.

---

## 1. Engine and stack

**Decision: stay on three.js in the browser.** React 19, TypeScript (strict), Vite 8, Tailwind 4, three.js 0.187. The stack is right for a browser-first game written by agents: plain-text code, testable in Node, a large training corpus. The weaknesses found by the 11 Dec review are structural (one giant viewport effect, a simulation tied to the DOM, duplicated world data). They are fixed by restructuring, not by changing engine.

| Alternative | Verdict | Reason |
|---|---|---|
| Godot 4.x (GDScript, Jolt physics) | Only on a trigger | Web stops mattering, authored art becomes the bottleneck, or full rigid-body physics is needed and PoC A (§4) fails in the browser |
| Unity 6 | Rejected | Editor-bound, binary-ish scenes, weak fit for agent-written code |
| Unreal 5 | Rejected | No real web build (pixel streaming only), C++/Blueprints |
| Native C++/OpenGL rewrite (seen 18 Dec) | Rejected | Ends the browser build, AI Studio publishing and the QA harness; our frame-rate limits come from the hidden pane in unattended runs, not from JavaScript |

Downloadable build, if wanted: wrap the Vite build in Tauri (no rewrite). Network play, if wanted: a relay first, then an authoritative Node server running the same DOM-free sim core; never lockstep.

## 2. Layers and data pipelines

```
data (single sources)                     simulation (fixed step)            presentation (per frame)
-----------------------------------       --------------------------         ------------------------
HISTORY.md / MOOD.md  (facts, mood)
terrain.ts, oamaruWorld.ts tables  --->   physics.ts  (car, 1/120 s)  --->   OamaruViewport.tsx (three.js)
  road ribbons, footprints, props         oamaruTraffic.ts (actors)           render/lightingTable.ts
  colliders derived from these            contact engine (PoC A)             render/materialLibrary.ts
RACE_DAYS table, climate.ts               gameState.ts (schema v1)           audio.ts, streetVoices.ts
vehicles/vehicleSpecs.ts, ROAD            seededRng.ts (no Math.random)      HUD components
```

Composition rules:

1. **One source per kind of data.** Roads, footprints and props are defined once in the world tables. Meshes, colliders, the minimap and the dust emitters all read them. A second definition is a bug (known case: road geometry in both `oamaruWorld.ts` `roadBands` and `terrain.ts` `ROAD_RIBBON_SPECS`).
2. **Colliders are derived, never hand-typed.** Static colliders come from the same data that places the meshes (U-024). The player car has one footprint, measured from its rendered meshes (C-123: `carFootprint.ts`, `propColliders.ts`, PR #36).
3. **The simulation is deterministic.** Fixed 1/120 s step with an accumulator, seeded RNG, no `Math.random` in `src/sim/`. Two identical replays must end in byte-identical state; this is tested.
4. **The simulation does not touch the DOM or three.js.** `physics.ts` already holds to this. Known debt: `oamaruTraffic.ts` imports three.js. Since 24 Dec (C-092) the traffic steps on the same 1/120 s tick as the car (`src/sim/fixedTicker.ts`): one tick is the car, its contacts (`src/sim/trafficContacts.ts`, plain data, no three.js), then the traffic; frames only decide how many ticks run. The contact engine trial (C-098) goes in at `resolveTrafficContacts()`.
5. **Presentation reads, never decides.** No world builder, shader or viewport block picks a colour or a light value on its own (OVERHAUL §2).
6. **Historical claims carry an H- id; adopted mechanics carry an A- id** (`HISTORY.md`, `APPLICATIONS.md`).

## 3. Simulation and collisions

- **Car:** `physics.ts` owns the driving model: planetary transmission, spark and throttle, cooling. The numbers of a vehicle (weight, wheelbase, ratios, brakes, plan) are one row in `vehicles/vehicleSpecs.ts`, picked by `state.vehicle`; the road's grip by surface and weather is `ROAD` in `physics.ts`, the same for all. Every `CarPose` names its vehicle, so the compiler finds a rule that forgets which body it is keeping things out of; no file outside the table holds a size of the car, except the allowances of Arthur's lesson, which is always in the Ford. This model stays ours whatever contact engine is chosen. What a vehicle looks like is a `VehicleBody` that `vehicles/vehicleRig.ts` hangs on the one rig: the driver, his wheel and pedals, the hubs and the two lamps' lights are the same objects in every vehicle, because the hands are fitted to that wheel and three.js compiles its shaders for a number of lights.
- **Tyres (C-014, C-015, 24 Dec):** `tyres.ts`, `solveTyres()`: plain numbers in, plain numbers out, no state. One rule: each axle asks for the sideways force that takes out its own slip by the end of the tick and gets at most grip x load, shared with drive and brake (the friction circle). Within the grip the car follows its front wheels exactly; past it the front runs wide or the tail comes round. There is no separate skid model to tune: weather and surface act only through grip. A tyre's force stands square to the way its wheel rolls and against its slip, and the velocity is turned exactly with the car, so only the engine, a slope, the wind or a blow can add energy. One thing is a help for the driver and not a tyre force: a spin faster than the front wheels point dies away (`skidYawDamping`), by no more than the axles could do at full grip. What the player sees and hears of a slide follows the tyres' sliding speed (`SLIDE_SHOWN` in `physics.ts`), not how hard they work. Invariants, held by `tests/tyreGrip.test.mjs`: no tick adds energy without the engine, no axle gives more than its grip x load, no corner is harder than the grip, less grip turns the car less, a coasting car comes to rest, and dry driving within the grip keeps the numbers of main 6092e67. `tools/tyreGrip/run.mjs` prints the table. Limits: the car turns about its middle, as it always has, not about its rear axle; no sideways slope force; mud is not measured.
- **Contacts before C-098:** hand-written impulses against box and circle colliders. That approach is the cause of the recurring bug family: the car sinks into facades (U-051), wheels pass through bollards (U-032), the car stops dead with no contact record (C-102), and person contacts push the car sideways (U-054, U-055).
- **Water edges (U-031, PR #42):** water is a surface, not a wall. `terrain.ts` says where water is and where its surface lies (`HARBOUR_WATER_SURFACE_Y`); when the car's centre crosses onto water, `physics.ts` hands every later step to `harbourPlunge.ts` (pure, deterministic: fall with a pivot over the lip, splash, float, sink, game-over test, restart pose). Invariant: a plunging car's centre is always over water; a car found on land has been moved there and leaves the plunge. The viewport only reacts to the plunge record (sound, `render/harbourSplashFx.ts`, camera, card). Solid things at the water's edge (the moored steamer's hull, `MOORED_STEAMER_COLLIDER`) are colliders shared with the meshes, never a stop line. A contact engine (below) must keep this hand-over: it owns contacts on land, not the plunge.
- **Harbour railway (U-059):** `harbourRail.ts` is the one source for the harbour line: segments and arc-length sampling for the rails `oamaruWorld.ts` draws, the shunter's path and timing, its two solid boxes (fed to the car's contact loop through `world.getTrainObstacles()`, like a dray) and the wheel bump on the rails (`terrain.ts`). Moving rail traffic does not yet avoid drays on the quay road; drays pass through the shunter.
- **Main line and level crossings (C-026 part 2):** `railway.ts` is the one source for the track (segments, shared `makeRailPath()` with the harbour line), the timetable, the running train and the crossings, in plain numbers, stepped on the fixed tick before the contacts and the traffic. Every road user asks one rule, `crossingHoldSpeed()`: the speed at which it can still stop short of a closed crossing, or null when the road is open or it is too close and must clear the rails. The traffic applies it after its lane choice (`holdBehindQueue()`), Arthur's lap sees the closed crossing as a barrier in his obstacle list, and the train's vehicles go to the car's contact loop as solid boxes. The meshes are in `oamaruWorld.ts` (rails, train), `keeperHut.ts` and `crossingKeeper.ts`.
- **Contacts (C-098, 24 Dec):** one door, `src/sim/contacts/contactWorld.ts` (`tickCarAndContacts()`). Rapier (`rapierWorld.ts`) solves walls, posts, vehicles and loose props together and is the default. The hand-written impulses remain as the fallback: until Rapier has loaded, if it fails, and with `?contacts=builtin`; they go once Rapier has been tried on the Mac (C-137). The game may change from one to the other between any two ticks, because a contact world holds nothing about the car. People and animals are met after the solve; their push on the car is taken back when it would put it into a wall or a fixed post (C-161), a vehicle or a train (C-178). Result and limits: §6.3.
- **Why a library:** a physics library that owns broadphase, contacts and impulses only, behind one `ContactWorld` interface in `src/sim/`. Rapier and Jolt are compared in PoC A (§6). Gilles, 14 Dec: accidents are part of the race, so the library must also make real crashes. The engine that loses the comparison is deleted, not kept as an option.

### 3.1 Town-aware ground and the evidence boundary (C-254, 30 Dec 2026)

- **One active classification.** `town.ts` chooses `TOWN` once at module load, so `now` and `1911` are evaluated in separate processes. `classifyGroundAt()` in `terrain.ts` classifies from the active `ROAD_RIBBON_SPECS` / `FOOTPATH_RECTS` and framed helpers, with explicit owner rules for the wharf deck, water, harbour shore, urban lots, verge and other special cases. The public height functions and `sampleGroundModel()` use that same classification; the diagnostic exposes base, base-sample, full, rendered and detailed-mesh heights, surface, lifts, dips, bumps, coverage and owner ids rather than keeping a second height table. `GROUND_MESH` and its step are passed as options, avoiding an import cycle with `countryside.ts`.
- **One gutter rule for height and drawing.** `sampleGutterRule()` in `thamesStreet.ts` is the pure sampler; `ACTIVE_GUTTER_RULE` and `gutterDipAt()` serve the rendered-height caller, detailed mesh, diagnostic and independent export formula. `thamesFootpathSide()` and `derivedThamesGutterSpans()` use the active frame and `kerbEdge`, and continuity is derived only between rows in the same street frame. Rendered height keeps reach **0**; the detailed mesh keeps reach **`GROUND_MESH_STEP_M` (2 m)** and its separate existing **−0.1 m** mesh-only drop. The Thames cutter/channel, crossing-slab gate, Tyne pieces/channels and footpath side/kerbside drawing in `oamaruWorld.ts` read the active rows and rule. Unsourced 1911 dimensions or drawing choices remain named guesses in `harden/`, not verified 1914 facts.
- **Evidence is not a game offset.** The ground export keeps `baseHeight`, `baseSampleHeight`, `fullHeight`, `renderedHeight` and `meshHeight` distinct. `tools/lidar/` joins `dem2021Nzvd2016` only as read-only evidence and keeps `accepted1914RelativeToCorner: null`; a null margin never becomes zero. The 2021 DEM is not a 1914 fact or a global vertical offset, and all 229 correction groups remain unresolved.
- **Proof and open limits at the line-18 checkpoint.** Separate-process BEFORE/AFTER exports cover every target and all **67,721** detailed-grid vertices per layout, with actual scene-mesh, deterministic-traffic, plan-JSON and ten-view comparisons. The `now` town has zero shared-field numeric differences, zero scene/traffic/plan differences, byte-identical view lines and zero changed pixels. The original-BEFORE→AFTER register holds **10,001 owned 1911 numeric differences** (211 targets / 9,790 grid), zero unowned rows, plus the registered drawing changes. These are not historically accepted: line 11 retains **53 street/drawing review-required attributions** (23 scene + 30 drawing), with **168 terrain mesh-hash changes deferred to line 12** under identity-before-path matching, line 14 retains its airborne/grid-resolution limits including **6,037 spatial-variation points**, and line 17 independent review is complete with stated tool limits and no substantive faults, while Gilles's visual/historical acceptance is still pending. Commands and limits are indexed in `tools/lidar/README.md`; execution evidence is in `sheets/terrain-t0/recipe-17-log.md`.

## 4. Rendering

The rendering architecture is in [`plans/visuals/OVERHAUL.md`](../plans/visuals/OVERHAUL.md) §2. In short, there are three data pipelines with passive consumers:

- **Light:** `climate.computeCelestialLight()` -> `render/lightingTable.ts` (rows by solar elevation and weather) -> sun, hemisphere light, sky, PMREM, fog, haze, water and lamps. Neutral tone mapping, with exposure from the table.
- **Materials:** `render/palette.ts` tokens cited to H- rows -> `render/materialLibrary.ts` shared cached materials with declared weathering layers. World builders never construct a material or write a colour literal; a test counts the remaining ones.
- **Dust and smoke (C-120, C-113):** rules in tables -> emitters -> one kind of puff pool -> one draw call per pool. `render/surfaceTable.ts` says what each surface throws up by month, wetness and snow, and what each road user stirs; `render/dustSystem.ts` reads the car and the traffic's obstacle list against it. `render/chimneySmoke.ts` has the fires by hour, month and kind of building, and smokes only from the pots `oamaruWorld.ts` lists (`getChimneys()`). Both add puffs to a `render/puffPool.ts` pool (plain numbers, tested in Node), drift on `render/wind.ts` and are drawn by `render/puffMesh.ts`. A new source is a row, not code. The pool also holds the rule that puffs hide at most 35% of the road ahead and 50% to either side of it (`keepViewClear()`). `render/airborne.ts` is all the viewport sees. Two tables will be replaced where they plug in: `puffLight()` by C-119's lighting table, `fireLevel()` by C-057's town rhythm.

Quality tiers (`swgl`, `mobile`, `desktop`) are decided once at start. Budgets per reference view are in `tools/visual/budget-baseline.json` and enforced in CI. Visual restraint rules (no town-wide bloom, no overclean facades) are in `AGENTS.md` §3.

### 4.1 What is not drawn (C-139, 24 Dec 2026)

One module decides what is left out of a picture: `src/sim/render/drawBudget.ts`. All its numbers are in `DRAW_RULES`. It is presentation only: the simulation never reads it, and collisions, colliders and positions do not depend on it.

**Measured first.** `__oamaruQa.renderBreakdown()` (`src/qa/renderBreakdown.ts`) renders the current frame and charges each draw call, shadow pass included, to a kind of object, a distance band and a part. Its total equals the renderer's own count. Builders label what they add with `tagKind(group, 'kind')` at the end of each section; anything unlabelled is reported as `untagged`.

What C-139 changed, from the game itself in CI at 960 x 600 (shadow pass included):

| Triangles / draw calls | Thames St 09:00, before | after | Harbour St 17:00, before | after |
|---|---|---|---|---|
| terrain | 134,400 / 1 | 28,800 / 36 | 134,400 / 1 | 3,220 / 14 |
| side-street blockades | 68,692 / 1,164 | 18,683 / 783 | 34,792 / 595 | 34,792 / 595 |
| poles, wires and fences | 37,656 / 10 | 13,980 / 19 | 37,656 / 10 | 2,112 / 6 |
| player's car | 33,824 / 206 | 33,824 / 206 | 33,824 / 206 | 33,824 / 206 |
| people | 52,546 / 924 | 39,768 / 808 | 11,896 / 208 | 11,896 / 208 |
| harbour | 7,648 / 3 | 7,648 / 3 | 16,780 / 205 | 16,780 / 205 |
| street lamps | 8,400 / 7 | 2,656 / 11 | 8,400 / 7 | 1,456 / 5 |
| buildings | 15,372 / 860 | 15,372 / 860 | 576 / 34 | 576 / 34 |
| roads and footpaths | 7,000 / 94 | 7,000 / 94 | 1,920 / 3 | 1,920 / 3 |
| horse drays | 8,256 / 123 | 2,333 / 89 | 0 / 0 | 0 / 0 |
| trees | 4,784 / 10 | 2,528 / 11 | 1,928 / 7 | 584 / 8 |
| grass | 3,220 / 1 | 620 / 4 | 3,220 / 1 | 0 / 0 |
| railway | 3,700 / 13 | 3,700 / 13 | 432 / 9 | 432 / 9 |
| motor cars | 3,296 / 66 | 3,296 / 66 | 0 / 0 | 0 / 0 |
| sky, tyre tracks and effects | 1,576 / 6 | 1,576 / 6 | 1,576 / 6 | 1,576 / 6 |
| street furniture | 772 / 11 | 772 / 11 | 724 / 7 | 724 / 7 |
| cyclists | 0 / 0 | 0 / 0 | 740 / 13 | 740 / 13 |
| waiting passengers | 0 / 0 | 0 / 0 | 740 / 13 | 740 / 13 |
| animals | 0 / 0 | 0 / 0 | 224 / 15 | 258 / 18 |
| **All** | **391,142 / 3,499** | **182,556 / 3,020** | **289,828 / 1,340** | **111,544 / 1,344** |

**The rules.**

| Rule | Applies to | What is left out | Why it does not show |
|---|---|---|---|
| Ground tiles, 40 m | The heightfield ground (`tileGround()`) | Tiles outside the camera's view, by three.js's own culling | Every tile uses the vertices of the one whole piece, so its seams stay closed. A block of cells that lies within 8 mm of two triangles, and close to them in colour, wear and normals (`LEVEL_WITHIN`), is drawn as those, with every corner on its rim that a neighbour uses (C-201). At Harbour Street that is 20,000 triangles of 56,000, and no pixel changes by more than 24 of 255 |
| The sea, 65 x 70 m tiles; mooring ropes | `waterSurface.ts`, `tileGround(…, false)` | Tiles outside the view; every triangle is kept, because the swell moves them | Same surface |
| Fence wires | `wirePieces()` in `boundaryFence.ts`, both kinds of fence | One straight piece past as many posts as lie within 2 cm of it, up to 40 m | A wire is 2 cm thick |
| Repeated things, 80 m tiles | Every `InstancedMesh` in the world group of 1,000 triangles or more that is culled normally (`tileInstances()`): boundary fence, grass | Tiles outside the view, in the main and the shadow pass | Same instances, same matrices |
| Far actors, from 45 m | Everything under `traffic.group`: people, animals, carts, cars, stands (`createDistanceTiers()`) | Parts that fit in a sphere of 3 cm radius (eyes, ears, buttons); corners of round parts, as long as the outline moves by at most 1.5 cm | Under about 0.8 and 0.4 of a pixel at 45 m, in a window 1,080 pixels high |
| Far actors, from 100 and 160 m | The same | Parts within 6.7 and 10.7 cm; outlines within 3.3 and 5.3 cm | The same angles at 100 and 160 m |
| Skinned models of one mesh (C-145: the sheep), always, then from 14, 35 and 80 m (`skinnedTiers`) | Figures that register with `createDistanceTiers().follow()` | Triangles: `simplifySteps()` (`render/meshSimplify.ts`) joins the model's own vertices by fewer of them (sheep: 8,000 to 3,360, 1,628, 920 and 580). Poses: none off screen, 30 a second from 35 m, 12 from 80 m | 98% of the surface moves by 1.3 pixels at most at 6 m and 0.8 or less further off, in a window 1,080 pixels high (`tests/sheepFlock.test.mjs`) |
| Whatever stands behind a building, from 75 m (`behindBuildings`, C-165) | Every actor and skinned figure of the traffic (`render/behindBuildings.ts`) | The whole figure, when the lines from the camera to all eight corners of its box go through one and the same building | What a convex body hides is a convex region, so the rule is exact. The building bodies come from the builder itself (`getBuildingBodies()`). Nearer than 75 m a shadow could still fall into view |
| Skinned figures, from 12, 24, 45, 125 and 200 m | Meshes given to `createDistanceTiers()` as `TieredSkin`: the cart horses and their harness (U-062), dogs, and the street people with a generated body (§4.3) | Triangles are joined (`render/coarserSkin.ts`) as long as the surface moves by at most 2, 3, 5, 14 or 22 mm: the last two are the angle of 5 mm at 45 m | Far less than the outline's angle, because colours and shading sit on the corners: at 8 mm from 45 m a horse changed 17 to 57 pixels of the view on its own. All shapes use the vertices of the full one, so weights, colours and normals are unchanged |
| Gilles and Amanda, in the player's car and in the street, from 4.5 m (`riders`, U-072) | Skinned meshes given to `createRiderTiers()` (`render/riderTiers.ts`) | Triangles: the surface moves by at most 3 mm on the head, 5 mm on the body, 7 mm on the hands and 50 mm on the legs, less where it turns (`normalMetres`). The steering wheel by 1 mm. At 6.5, 7, 9 and 2 mm (until 26 Dec) light specks stood in the driver's hair, and the car's middle took 22 of the 20 pixels a block may change. Their picture stays, also far off: colours on the corners instead smeared the print of her dress | The chase camera is over 6 m away, the driver's and bonnet views under 2 m; the legs are down in the footwell. Photo mode always draws the full figures |
| Shadows, at every distance | Street people, cart horses with harness, the player's car and its driver (`render/shadowShape.ts`) | The shadow is thrown by a simpler shape: no corner moved by more than 1.6 cm, and nothing smaller than that throws one | A cell of the shadow map is about 3 cm wide. The simple shape uses the same vertices and lies behind the visible one in the same index; the draw range moves to it for the shadow pass only |

Distances are measured at the 50 degree driving view and stretched when a camera zooms in. A tier changes 5% past its line and changes back 5% before it. Coarser round parts use the original vertices with fewer triangles, so baked scaling and shared materials stay as they are; box parts are never changed. Hidden parts are taken off their render layer, not made invisible, because other code uses `visible`.

**Adding something new.**

1. A thing that stands many times and is worth a simpler shape from far off (lamps, telegraph poles, C-208): `repeatByDistance()` with one shape per tier; hand its `follow` out through `drawFollowers`. It sorts them by distance, one draw call for each shape, and leaves out what is not in view.
2. Other map-wide repeated things: one `InstancedMesh` added to the world group before the `tileInstances(group)` call at the end of `buildOamaruWorld()`. Nothing else to do. If its matrices change every frame, set `frustumCulled = false`; it then stays whole.
3. A figure, animal, cart or stand: add it to the traffic group while the traffic is built. It gets the tiers by itself. Build round parts from three.js spheres, cylinders, cones and tori, which have a coarser version; other shapes only lose small parts. A shape merged from many pieces into one mesh brings its own far versions through `setFarShapes()`. Do that only where it saves much: a cart is so light that it stays whole at every distance (C-140), because dropping its small parts showed more than it saved.
4. A generated animal or person (one skinned mesh): `simplifySteps()` over its geometry once, when the GLB arrives, in slices between frames (`render/slices.ts`), share the shapes between all copies, and choose the shape and the pose in a `follow()` callback, as `sheepFigure.ts` does. Without it one 8,000-triangle figure costs as much as a street of houses.
5. A skinned figure with thousands of triangles: make its shapes once with `skinShapes()` and add `{ mesh, shapes }` to the list the traffic hands over as `tieredSkins`. It may join late, when its model has loaded.
6. Label it with `tagKind()` and read its cost in the reference-shot log.

**What guards it.** `tests/drawBudget.test.mjs` checks the shapes, tiles and distances. `tools/visual/refshots.mjs` draws three of the reference views twice, as the game does and with nothing left out, and fails if more than 0.02% of the pixels change visibly, or more than 20 in any block of 16 x 16 (a person missing within about 80 m). Measured 26 Dec: 62 of 576,000 at most in a still, 67 on the way in, and 15 in a block. On the 13:00 view it also runs the camera 102 m forward in 3 m steps (past that the barriers are behind it), so figures crossing a tier line are judged at the moment they change. When it fails, `__oamaruQa.compareDrawBudget({ whole: ['horse', 'cart'] })` keeps those layers (`figureLayer()` in `renderBreakdown.ts`) at full detail in both pictures, so what is left comes from the others: find the layer first, then change its rule. The log does this by itself from three quarters of a limit on. The street's clock is held while it is measured (`?qa=1&clock=held`, only `stepSim()` moves it), so a run gives the same numbers every time (C-162); use it for any picture that is compared with another. The limits in `tools/visual/budget-baseline.json` are explained in the next paragraph. When a share is used up, measure with `renderBreakdown()` and find what to leave out.

**What the limits are for (C-202, C-210, 27 Dec 2026).** Two limits with two jobs, both in `tools/visual/budget-baseline.json`, checked by `tools/visual/budgetCheck.mjs`. The *ceiling* of a view follows from frame time: 1,000,000 triangles on Harbour Street, 500,000 on Thames Street, shadows counted. The *shares* give each kind of thing on a street its own limit close above what it draws, so a lost tier or tile fails at once although the ceiling is far away. The game may fall to 20 frames a second for carved detail on the buildings (Gilles, 27 Dec); that is a floor, not an aim, and the room above is the buildings' own share.

What the ceiling rests on (Mac, M1, published build of 26 Dec, Harbour Street x 80, 1280 x 800, about 2,030 draw calls throughout, the still things drawn again in the picture and the shadow, two runs):

| Triangles in the picture | Graphics card, ms |
|---|---|
| 515,000, as it is | 9.3 / 9.2 |
| 1,025,000 | 10.3 / 10.0 (shaded again: 10.2) |
| 1,530,000 | 11.1 / 11.4 (shaded again: 12.7) |
| 2,540,000 | 11.4 / 12.6 |

So 100,000 more cost 0.2 to 0.35 ms here. The main thread took 18 to 22 ms with or without them (25 once, in the step of 2,540,000), and 27 pieces of carts were missing (C-201). It pays for draw calls (about 3.4 microseconds each) and objects, and it is what brings this street near 20 frames a second. Draw-call limits therefore came down (Harbour Street 2,450 to 1,750, Thames Street 3,400 to 750) and never go up: new detail is instanced or joined. **Phones: no result yet**, so the ceilings are provisional. `?bench=1` (`src/bench/`) measures the same on the phone itself, up to 500,000 more on Harbour Street; it draws the added triangles over the figures and shades them again, the dear end. A ceiling goes up only with a device timing beside it. If a phone cannot bear it, the distances at which the fronts lose detail are shortened, not the fronts rebuilt.

**Lamps that give no light (C-184, 26 Dec 2026).** three.js shades every pixel for every point and spot light, also for one that is out or out of reach. `render/unlitLamps.ts` puts its own test, `directLight.visible`, in front of that work, in the shared shader text, so it holds for every material. Same sum, same picture, no new shader program. A new lamp costs little where it does not shine, but still its own place in every shader: keep the number of real lights.

**Heights are not touched.** The car, Rapier, the traffic and the figures all take the ground from `getRenderedGroundHeight()` in `terrain.ts`, never from the drawn mesh. Only a QA audit casts rays at the drawn ground, and every tile is in its list.

**Still parts, joined (C-117, 26 Dec 2026).** `joinStillParts(root)` (`render/joinStill.ts`) turns the parts of a building that never move into one mesh per material, shadow setting and set of attributes. The builders go on adding part by part. `world.joinBuildingParts()` runs once, after the post colliders have been read from the parts. A part stays by itself when it or a group above it has `userData.moves` (the post office clock's hands), when it has a `surfaceLabel` (it is walked on), when it is see-through, or when it is not plain triangles. Anything in a building that will move, or be shown and hidden, needs `userData.moves`. An audit that measures parts asks `partsOf(mesh)`. The same call works for any other still thing of many pieces. The player's car goes the same way (C-205, 27 Dec): `modelT.joinParts()` first joins each piece that moves or is shown and hidden (raised top, folded top, fan, needle, crank, levers, pedals, wheels) within itself, marks it `moves`, then joins the body. It runs once, before `simplifyShadows()`; tests and audits that ask for single parts of the car read them from an unjoined car or from `getSeatAuditRefs()`. A new moving piece of the Ford goes into the list in `joinParts()`. The barrow, the bandstand and the two flower beds are joined where they are built. From far off they still lose what each part would lose by its own size: `createDistanceTiers()` makes their far shapes from the parts (`joinedWith()`).

Roads, gutters, kerbs, footpaths and potholes are joined too (C-209, 27 Dec), in the same `joinBuildingParts()`: everything tagged `STREET_KIND` in `oamaruWorld.ts`, one mesh per material and square of `DRAW_RULES.streetTileM` (`joinStillParts(root, { tileM, walkedOn })`), so that what is out of view is still left out. The builders keep adding ribbons and kerb stones one by one from `ROAD_RIBBON_SPECS` and `FOOTPATH_RECTS`. The single pieces are drawn no more but stay in `getWalkableMeshes()`, where feet and audits ask them for the ground. A piece of the street that moves or is shown and hidden needs `userData.moves`.

**What the frame time goes on (C-146, 26 Dec 2026).** Measured on Gilles's Mac (Apple M1, 1280 x 800, build da57af4, 14:00, chase view, car standing), each frame driven and timed one by one with a fixed 1/60 s of game time; medians of 20 to 40 frames.

| ms a frame | Harbour St west, x 65 | Thames St north, z -25 |
|---|---|---|
| Draw calls, shadows in | 7,692 | 1,527 |
| Main thread: game logic, crashes, poses | 3.0 to 4.4 | 3.4 to 4.3 |
| Main thread: preparing the draw | 26 to 28 | 12 to 14 |
| of which the shadow pass | 4.8 | 3.0 |
| Graphics card (works beside the main thread) | 12.2 to 12.9 | 9.2 to 9.8 |
| of which twelve lamps that are out | about 7 (C-184 saves 4.4 of it) | not measured |

The published game of the same evening (main fa1fd97, with C-117, C-184 and the openings of U-041), measured the same way, medians of 60 frames:

| ms a frame | Harbour x 95 | Harbour x 65 | Harbour x 5 | Thames z -25 |
|---|---|---|---|---|
| Draw calls, shadows in | 2,106 | 1,920 | 1,640 | 794 |
| Main thread: game logic, crashes, poses | 4.0 | 3.7 | 3.6 | 3.8 |
| Main thread: preparing the draw | 12.4 | 11.7 | 10.8 | 7.9 |
| Main thread in all, median (95th percentile) | 16.3 (21) | 15.5 (18) | 14.4 (17) | 11.8 (14) |
| Graphics card | 8.1 | 8.0 | 7.6 | 5.8 |

So the main thread needs half the time it did at x 65, and one frame at 60 a second has 16.7 ms. The car stood still and nobody has read the rate in play yet. The findings below are those of da57af4.

These frames lacked some carts: a fault in the draw budget (C-201) left carts, loads and a driver out of sight while their horses stayed. Counted in the build with C-199 (PR 187), whose draw calls are the same as in the table: 28 to 30 pieces hidden at each place. With the repair the four places draw 2,136, 1,946, 1,669 and 810 calls, 27, 26, 29 and 16 more, and 15,000 to 23,000 more triangles. At the table's cost per call that is about 0.2 ms, an estimate and not a timing. Look for the carts before any new timing.

- **The main thread is the limit on Harbour Street, and the buildings are the reason.** Taking them out of the scene brought the draw from 25.6 to 8.4 ms. No other kind of object cost more than about 1 ms.
- **A part costs time even out of view**, because three.js visits every object several times a frame. Hiding the buildings' meshes left 14.4 ms where removing them left 8.4. So fewer objects, not only fewer calls. Freezing the matrices of 9,917 still objects gained nothing measurable.
- **Joined parts, tried in the running page on that build:** main thread 30.4 -> 20.3 ms at x 65, 32.1 -> 24.3 at x 95, 25.8 -> 21.6 at x 5, Thames Street 17.6 -> 13.2.
- **Rapier is not the cause.** Game logic with it and with the old rules: 3.8 and 3.7 ms at 60 frames a second, 7.9 and 6.2 at 20. Both rise as frames get longer, because a slow frame has more 1/120 s ticks to run: a faster draw makes the game logic cheaper too.
- There is no post-processing. The interface takes about 1 ms on the frames that refresh it.

**The same method on the build published on 27 December 2026, 22:30 NZ** (new Harbour Street fronts, Thames Street at 40 m, C-199, C-204, C-205, C-209 in; every cart drawn, C-201; car standing; two runs of 60 frames, both given where they differ):

| ms a frame | Harbour x 95 | Harbour x 65 | Harbour x 5 | Thames z -25 |
|---|---|---|---|---|
| Draw calls, shadows in | 1,344 | 1,229 | 978 | 528 |
| Triangles, shadows in | 767,000 | 770,000 | 697,000 | 450,000 |
| Main thread in all, median (95th percentile) | 11.2 to 12.1 (15) | 11.2 to 11.5 (14) | 9.7 to 10.2 (12) | 8.4 to 8.5 (11) |
| Graphics card | 7.8 | 7.9 | 7.5 to 7.9 | 5.6 to 5.8 |

The aim of 12 ms at x 65 is met, with 1.5 to 2 times the triangles of the build before. The list that follows is from that earlier build. Not timed: the rate while driving, and any phone.

**What is left, in order of gain (fa1fd97, Harbour Street x 65).** Each kind was taken out of the scene and the draw timed again, so the figures are good to about 1 ms and the order below the second row is not firm:

| Kind | ms | Calls |
|---|---|---|
| Buildings, joined | 2.1 | 622 |
| Placing every object of the scene once a frame (12,191 objects, half of them bones, drawn or not) | 1.8 | none |
| The player's car | 1.2 | 199 |
| Motor cars, parked and rival | 1.1 | 134 |
| Street people | 1.0 | 136 |
| Street blockades, whose horses and people are posed far out of view | about 1 | 60 |
| Flowers, barrow and bandstand | 0.1 | 133 |

Nothing left costs as much as the buildings did. The next worthwhile step is the second row: the bones of figures that are not drawn need no placing.

### 4.2 The cart horses (U-062, 24 Dec 2026)

Three modules with one job each; the first two are plain numbers and run in Node.

| Module | Owns | Rule |
|---|---|---|
| `src/sim/horseGait.ts` | Which hoof lifts when, where it lands, how the leg reaches it | A hoof on the ground is a point of the street. It stays there while the body moves over it, whatever the speed does, and the leg is solved to reach it. A gait only times the lifts and landings. A hoof the leg can no longer reach, as when a crash shoves the cart, is lifted at once and stepped after the body, which never sinks more than 9 cm (`HORSE_PACE.deepestSinkM`) |
| `src/sim/horseHarness.ts` | `HARNESS`, one table of the parts, and `HARNESS_JOINTS`, where they meet the cart | A part is described by where it lies on the body and is laid on the skin by casting rays. It takes the bone weights of the skin under it, so it moves with the horse and needs no animation of its own |
| `src/sim/harnessedHorse.ts` | The model's bones, head, neck and tail, coats, the code-built horse until the model has loaded | `move()` on the simulation tick notes speed and time; `drawFrame()` poses the horses near the camera from where their carts are drawn. The simulation never reads a pose. All horses share one skeleton object, so the stable costs one bone texture, not one a horse |

**The joint with a cart** is `CART_JOINT` in `cartKinds.ts` (C-140), read by both sides: the horse's origin is on the ground between its hooves, 1.72 m ahead of the cart's, and the shafts run beside it at x +-0.39, y 0.96. The chains end on two hooks and a prop on each shaft (`HARNESS_JOINTS`); the reins end wherever `setReins()` puts them, for a carter in his fists, every tick (`cartDriver.ts`, §4.4). These ends hang on three extra bones that stand still in the cart, so horse and cart stay joined in any pose. A new kind of cart needs nothing from the horse.

**Gait.** The drays travel at 2.45 to 3.1 m/s. At a walk that takes 2.6 strides a second, so a cart horse walks below 1.6 m/s and trots above 1.9 m/s, with strides of 1.2 and 1.9 m. Changing pace changes stride, timing and order together over 0.8 s. A horse that stops finishes its step and squares up. A parked horse pushed a metre aside stands square again after about a second and a half.

**Measured by** `tests/harnessedHorse.test.mjs` on the shipped model (planted hooves within 4 mm at cart speeds, in turns, through changes of pace, at 8 frames a second and when shoved; the drop of the body in a shove; joint ranges; chain ends on the shafts; harness close to the skin and not buried in it; triangle counts) and in the running game by `__oamaruQa.cartHorses()`, which the smoke test reads. Pictures: `tools/visual/horseshots.mjs`. Fitting the harness and making the distance shapes takes about 0.3 s in Node, once, when the model arrives.

**The Race's horse (C-168)** is a row of the same stable: `add(coat, seed, ridden)` puts the riding tack on him instead of the harness and lets the mover gallop. The tack (C-172) is a second table for the same fitter: `RIDING_TACK` in `ridingTack.ts`, laid on the skin by `fitHarness(body, parts)`, a number painted on the cloth it follows (`kind: 'figure'`). The farmer hangs on `horse.back`, the group that rocks and leaps, sits, stands and holds on where `HORSEBACK` says, and is told the rocking (`horse.rock()`) so that his trunk takes most of it out; the reins end on the same numbers as his fists. A cart horse never does, whatever its cart's speed. At a gallop the body rocks and leaps in a group inside the one the traffic moves, so crashes and places do not see it. A hoof in the air swings from where it left the body, not from where it left the street, which by then lies metres behind; that is what keeps the legs from snapping. `gallopWeights()` evens out the skin weights at the top of the legs for this horse alone.

**Model debt.** The generated mesh lets chest and hips hold up to a fifth of the hooves' weight, which stretched the hooves at a trot. `legWeights()` corrects it when the model loads; the proper place is `tools/assets/builders/organic_quadruped.py`, at the next Blender build. The loose horses and the race horse are not changed.

### 4.3 Street people (C-141, 24 Dec 2026)

Everyone on foot in the street is made in `src/sim/people/`. Body, dress and movement are separate layers, each one table; only the last file knows three.js.

```
builds.ts   BUILDS (10 rows: height, widths, stoop) -> jointsOf(): every joint worked out from the height
outfits.ts  STYLES (what a style may wear) -> dressFor(style, number): one person's clothes, neighbours never alike
      \-> figure.ts: one function per garment, hat, face -> shape.ts: lofts and patches -> positions, colours, bone weights
motion.ts   GAITS, STANCES, ARMS, MANNERS -> PersonMotion.step({ action, dt, elapsed, movedM, speedMps }) -> a pose (35 numbers)
      \-> streetPerson.ts: one SkinnedMesh on 16 bones per person, all on the traffic's one skeleton, one shared material, coarser versions for the distance tiers
```

**Composition rules.**

1. No code for one person. A new kind of person is a row in `STYLES`; a new garment is one function that takes the joints; a new stance is a row in `STANCES`.
2. A garment never has a position of its own: it is a set of rings round the joints, and lapels, aprons, belts and buttons are `patch()`es that lie on those rings and bend with them.
3. A walk goes from the ground up. `footAt()` says where a foot is at each moment of the cycle (heel down, flat, rolling over the toe, swinging through); hip height, hips, knees and ankles follow from it (`solveLeg()`). The phase moves only with distance (§6.0, P-14). Speed changes both step length and pace.
4. The traffic says what a person is doing (`act({ action: 'walk' | 'stand' | 'talk' | 'cheer' | 'startled' | … })`) and never turns a joint. Three callers put the right arm somewhere of their own (`rightArm`): the keeper's flag, the marshal's flag and the running constable's signal; the keeper also turns his head up the line.
5. Nothing here draws from `simRng` or changes a position, so replays stay byte-identical.
   What an onlooker does (watch, talk, clap, cheer) is picked by `pastime()` from the shares in `crowd.ts`, by seed and clock; `Movers` tells them what to look at. Change the mood of a crowd in those tables, never in the traffic.
6. Colours are linear vertex colours from `CLOTH`; there are no textures.

**One skeleton (C-164, 25 Dec 2026).** three.js keeps the bones of each skeleton in a texture. Everybody in the street, the cart horses and the dogs therefore hang on one (`sharedSkeleton.ts`), each on their own stretch of its bones; dress and body are still made once for each dress and shared. Textures: Thames St 09:00 259 -> 100, harbour 17:00 294 -> 105, with the same draw calls, triangles and picture. The price is that all 4,000 bones are refreshed each frame, in view or not: 0.25 ms on the build machine. Do not give a figure that stands in the street a skeleton of its own (`tests/carters.test.mjs`, and the texture limit in `budget-baseline.json`).

**Figures at rest (C-199, 26 Dec 2026).** Half of the scene's 12,000 objects are bones. three.js places every one in every frame and looks through them for something to draw, once for the picture and once for the shadow map. `render/figuresAtRest.ts` runs last among the distance tiers, before every picture. It asks of each mesh what three.js will ask (shown, on the camera's layers, sphere in the view or in the sun's shadow camera), and a figure with no mesh to draw rests: its bones are neither placed nor sent to the card. Because the questions are the same, a figure can never be drawn from bones that rested. Bones of the shared skeleton are hidden (`visible = false`), which stops the search and changes nothing in the drawing. If something that is not a bone hangs on one (a drum, a flag), the figure stays awake. Asking a resting bone for its place (`getWorldPosition()`) still gives the right answer; reading its `matrixWorld` without `updateWorldMatrix(true, false)` does not. On Harbour Street 220 of 279 figures rest.

**Posed for the picture (C-204, 27 Dec 2026).** The traffic moves 120 times a second and a picture is made 60 times, so everybody on foot was posed twice for each picture, in it or not. Now `person.act()` only notes what was asked and adds up time and ground; `rest()` of the shared skeleton, which already knows who will be drawn, has those take the pose, once (`posedByPicture()`). Whoever comes back into the picture is posed for that moment, not for the moment they left it. What a person does with an arm or the head of their own (a flag, a look up the line) goes through `act()` as `OwnPose`: a joint turned from outside would be turned back. Those who sit are still posed at every step, because reins and wheel are led to their hands in the same step. Where nobody makes pictures (tests, `tools/trafficTrace`) every step poses at once.

**Cost, measured in CI (shadow pass included).** Thames St 09:00: 3,020 -> 1,749 draw calls, 182,556 -> 194,207 triangles; people 808 -> 50 calls, 39,768 -> 42,547 triangles. Harbour St 17:00: 1,344 -> 703 calls, 111,544 -> 111,127 triangles.

**Cost.** One draw call a person (was about 25), plus one for its shadow. On average 2,390 triangles near, 2,100 from 45 m, 980 from 100 m and 700 from 160 m, made to the limits of §4.1 (`DRAW_RULES.tiers`), the far ones held closer (outline 0.8, 1.8 and 3 cm, hidden parts 1.2, 3.5 and 5.5 cm) because a white apron on a dark skirt shows a move that a plain shape hides. Every version keeps its width when it loses sides (`swell()`), so nobody gets thinner at 45 m. The shadow is always thrown by a simpler figure (about 550 triangles) that sits behind the visible one in the same index: `onBeforeShadow` moves the draw range to it and `onAfterShadow` moves it back. The coarser versions are handed over with `setFarShapes()`, as the carts' are. People further than 45 m from the car are posed 30 times a second, beyond 110 m 10 times. Each skeleton keeps its bones in a small 1 KB texture, so the texture count rises by the number of people seen so far (155 on Thames Street, 0.2 MB); that is why `budget-baseline.json` has new texture numbers.

**Generated bodies (P-30, 26 Dec 2026).** Three cuts (sack coat, waistcoat, jacket and skirt: 77 of 188 grown people on foot, 27 Dec) are worn by bodies that came from Meshy instead of from rings, because only those have faces and hands that hold up beside the car. The person stays the same: the same dress row, bones, walk, gestures and things carried.

```
source.glb (20,000 triangles, arms held out) + streetBody in the spec
      \-> tools/assets/streetBodies/makeBody.ts: weld, stand, measure the joints, say what each corner belongs to (BODY_PARTS), tie to the 16 bones,
          let the arms hang, join triangles -> build.mjs -> public/models/street-*-1914.glb (4,400 triangles, about 50 KB, no picture, no clips)
dressFor() -> generatedFor(dress, turn, company): body by the cut (GENERATED_BODIES), head by the face (GENERATED_HEADS), hat by the dress
      \-> headAndBody(): each model gives one body and one head, cut in the collar -> bareheaded(): without its own hat, if the dress has another
      \-> fitted(): each layer stretched onto this build's joints, each cloth dyed as the dress says, the fingers bent, closed in the hand that carries something
      \-> buildProp(): the hat of the dress from figure.ts where HatFit says, hair to close the crown, a throat inside the collar, what is carried
      \-> streetPerson.ts: takes the place of the built body, on the same bones and material, when the model has loaded; if it cannot load, the built body stays
```

1. The dress decides, never the model: a new generated figure is a spec with `"builder": "street_body"`, a row in `GENERATED_BODIES`, one in `GENERATED_HEADS` and an id in `assetModels.ts`. It clothes everybody of its cut under any hat, and its head can be worn on the other bodies. A head that was made bareheaded needs only `size`, `up` and `ahead` for its hats. Rebuild with `npx tsx tools/assets/streetBodies/build.mjs` (Node only, no Blender). The man who sits in or on a vehicle (C-206, `seated-man-1914`) is made the same way by `tools/assets/seatedBodies/`: one body from a driver's model as he sits, several heads; a row in `RIDERS` (`people/riding.ts`) says `body: { head, hat }`.
2. Triangles are joined by one rule, near and far (`lighterSteps()`): the head is reckoned 2.6 times its size, a colour edge counts as a shape edge, and cloths count as middle tones, so folds that a black model hides are kept for whoever wears it in tan. The far versions take their light from their own triangles (`lightened()`): corners kept from a fold or a hem darkened a whole skirt 45 m away.
3. They are TieredSkins (`DRAW_RULES.skinTiers`, errors in `DRAW_RULES.generatedPeople`), as the dogs and horses are. No draw call, texture or shader program is added.
4. Nobody meets their double: in a street group each head is worn once; whoever finds none left stays built. A group is one `Company` handed to `create()` (`tests/generatedBodies.test.mjs`, which also holds the clothes together in every stance and gesture with the measures of the figure check, C-163).
5. Loading never holds up a frame: the lighter versions and every wearer are made in slices of a few milliseconds (`render/slices.ts`), one person after the other.
6. The poses were made for the trunks of `figure.ts`; a model's coat is up to 8 cm deeper in front. `people/armsClear.ts` leads a hand that lies before the body straight ahead until it and the forearm rest on the cloth, from the trunk's own measures, so no pose needs a second version.
7. The seam between arm and trunk is found by distance from the sleeve's own axis, beside, before and behind it, and spread over the corners next to it (`weigh()`, `softArmholes()`). By the height alone the front of the chest went up with a waving arm.

**Looking at them.** `tools/visual/peoplebench/` (`set=generated`, and `built=1` for the same people without the models) shows line-ups, the walk cycle and reactions, with `old=1` for the figures of before; `tools/visual/peopleshots.mjs` makes the before/after set. `tests/people.test.mjs` runs the real joints: foot slide, soles on the ground, hands outside the body, neighbours unlike, triangle counts.

### 4.4 The men on the carts (U-068, 25 Dec 2026)

They are street people (§4.3) who drive. Two tables and one joint; nothing is written for one cart.

```
cartKinds.ts      CART_KINDS[id].driver: seat (or floor) and footboard, drawn from the same numbers  \
people/carters.ts CARTERS[id]: build, dress, how he holds the reins, his own seed                      -> streetPeople.carter(id, cart)
people/driving.ts HOLDS (fists, elbows, knees), RIDE (what road and reins do) -> Reinsman              /
people/limbs.ts   reach(): a two-bone limb put where it has to be (arms to the reins, legs to the board)
cartDriver.ts     putDriverOn(cart, horse, people): stands the man in his place and leads the reins to his fists each tick
```

**Rules.**

1. What must meet is solved, not posed: soles to the footboard, fists to their place in the cart. The trunk between them may do what it likes, and the reins follow the fists because both read `reinEnds`.
2. The ride is a function of the metres this cart has rolled and the man's own seed; the clock moves only breath, glances and a small shift of the hands. So nobody moves in step, and a standing cart has a quiet man on it.
3. A seated figure is cut as one (`buildFigure(…, sits)`): the apron lies on the thighs, the loose rein end is short. Whether a hand is made as a fist follows from `HOLDS.reins` (`dressOf()`), not from the dress. Any build can sit on any seat (tested).
4. A new cart: a row in `CART_KINDS` with its seat and footboard 40 to 46 cm lower and 35 to 45 cm further forward, and a row in `CARTERS`.

**Presentation only.** Nothing here draws from `simRng` or moves a cart. Far men are posed less often, as in §4.3. **Pictures:** `tools/visual/cartershots.mjs`, four views of each man six moments of the ride and one after the horn.

### 4.5 The other motorists and the cyclists (C-167, 25 Dec 2026)

Street people too, with their hands and feet on something else. The vehicle says where, the row says who.

```
rivalCar.ts      RIVAL_CAR   -> CAR_CONTROLS      (seat, a place on the rim, pedals)       \
safetyBicycle.ts BICYCLE     -> BICYCLE_CONTROLS  (saddle, grips, pedals, foot on the road) -> streetPeople.rider(id, controls)
people/riding.ts RIDERS[id] (build, dress, posture, seed), POSTURES -> Rider               /
people/seatedLimbs.ts  putFoot(), putHand(): shared with the carters of §4.4
mountedRider.ts  putRiderOn(vehicle, id, controls, people): one step passes the wheel's or the cranks' angle
```

1. The drawing and the man read the same table, so a moved wheel or pedal takes his hand or foot with it.
2. The wheel follows the turn of the road just covered (`wheelTurn()`), at most 43 degrees, as he does not let go. The cranks follow the metres covered (`totalDist`), not the clock: they stop with the bicycle, and a restored scene has them where they were.
3. A cyclist below 0.45 m/s leans the bicycle 14 degrees to the left and puts that foot on the road; a shorter rider gets a lower saddle.
4. A new motorist or cyclist is a row in `RIDERS`; a new vehicle brings its own `RiderControls`.
5. The motor cars are one Buick Model 25 (C-198, `vehicles/buick25.ts`): `buickTable.ts` (sizes, colours) -> parts named by their stuff -> `STUFF` (finish, cell of the one picture, colour) -> one mesh per finish -> `shadeBody()`. The shapes are built once, four times over for near and the three distances of §4.1 (about 6,200, 4,000, 2,500 and 1,500 triangles), and every car shares them; only the coach paint is a material of its own. In the Thames Street view at 13:00 the motor cars take 25 draw calls, where the boxes before them took 69. Door mouldings, louvres, radiator core and the maker's name are in the picture, not in triangles.
6. Its shadow is thrown by a simpler shape that is in the index twice, once turned over (`shadowFromBothSides()`): the shadow map draws the backs of surfaces, so an open skin facing the sun would throw none, and `DoubleSide` there would cost a shader program.

Presentation only, as in §4.4. **Pictures:** `tools/visual/ridershots.mjs`. Held by `tests/riders.test.mjs`.

### 4.5 Trees and shade (U-069, 25 Dec 2026)

```
tools/assets/foliage/build_atlas.py   PICTURES: every tree and shrub, painted by rule or cut from a source picture
        -> src/assets/foliage/foliage-atlas.webp and src/sim/foliageCells.ts (where each picture lies, where its foot is)
src/sim/vegetation.ts                 PLANT_KINDS, STREET_TREES, PLANTED_PLOTS, SINGLE_TREES, SHELTER_BELTS; leafState(), stands(),
                                      crownShade(), verandahShade(), layPatch(), inShadowBox()                     no three.js, tested in Node
        -> terrain.ts                 guards and plots as solid things, from the same rows
        -> render/vegetationMesh.ts   draws the rows; decides nothing
```

**Rules.**

1. A tree is one card of four triangles (a shrub two) that turns about its foot to face the camera, in the shader, so its matrix never changes and a site out of view costs nothing. A card nearer to the camera than half its height is not drawn: the camera would look out of its leaves. One picture atlas and one material serve all kinds and seasons; changing the season swaps the card's geometry; every other card is mirrored and widths differ, so neighbours are not twins; snow whitens the lit parts in the shader. Cut out by `alphaTest`, never blended: no sorting, no shimmer from half-clear leaves.
2. In the shadow map the same card turns to the sun instead (`faceTheSun`, the material's depth twin), so the picture throws the shadow leaf by leaf, and a bare tree that of its twigs. The crown keeps its full height about its own middle, because it is round; the trunk runs from there to the foot.
3. Beyond the shadow map's square (56 m a side, round the car) shade is a soft patch on the ground: the outline of the crown's shadow, an ellipse, worked out from the sun and laid on `getRenderedGroundHeight()`. `inShadowBox()` leaves the patch out where the real shadow falls. It asks for the patch's middle, so at the edge of the square a patch may lie half in and half out; that is why a verandah is laid in pieces of at most 3 m. A verandah's patch is its roof moved away from the sun; it starts at the shop's wall, because with the sun behind the shop the wall shades the rest. Patches multiply the ground's colour by a blue-grey measured from the shadow map's own shade, so the two match and dark grass never gets lighter.
4. Shade is as strong as the sun: none at night, next to none in rain, about a third under cloud, fading as the sun gets low, no longer than the lowest useful sun gives. A bare tree throws a thin one. Patches of a planted plot overlap, so each is made weaker by the share it overlaps on average (`patchShare()`).
   They are laid again as the sun moves, one 80 m tile a frame, and all at once when the time jumps.
5. Each site is its own small mesh (under 1,000 triangles, tested), so three.js leaves out what is not in view. Never one mesh for the whole map.
6. A plant may have a `plantedDay`: the day of 1914 from which it is there. `stands()` is the one rule for it: the drawing hides the piece, its patch of shade is not laid, and the guard is not solid before that day. `stepVehiclePhysics()` tells `propColliders.ts` the day, so a test at any date meets what the player meets; Rapier rebuilds its posts when the list changes. A car standing where a tree is planted when the date is moved is put on the nearest free ground (`moveClearOf()`). Plants of one site and kind share a day.
7. Every kind and plot says what is sourced and what is assumed, and names its row in `HISTORY.md` (tested).

**A new tree** is a row. **A new kind** is a row and a picture in `PICTURES`; run `build_atlas.py` (Python with Pillow and numpy) and commit both files it writes.

**The avenue of Thames Street (C-220).** One number each in `thamesStreet.ts` (kerb, tree rows, fronts) -> `STREET_TREES` -> `THAMES_AVENUE` in `roadIslands.ts` -> `laneKeepOut()` for everybody on the circuit. Its ground is closed all year, planted or not, so that the traffic does not change its ways on 27 June. Outside the Race everybody passes it on the left; coming over, a driver lets in who is beside him or ahead and not over yet (`letIn()`), else a car slid into a dray 1.8 m deep. `roadEdgeLane()` widens the road beside it. Before a longer row of anything with a planting day: a set of 1,000 triangles or more is cut into drawing tiles and loses its day (`guardsPerMesh`).

### 4.6 Doors, windows and the rooms behind them (U-041, 25 Dec 2026)

```
townBuildings.ts   a building: place, size, style, use        shopfrontPlan.ts   a shop of Thames Street: place, name, room
        |                                                              |
openings.ts        USES[use] -> kinds of opening and rooms, wall by wall; KINDS -> measures, surround, joinery
        |          layoutOpenings() / layoutShop(): one bay, one group, by rule
roomKinds.ts       ROOMS[kind] -> floor, walls, back, counter, what stands free, lamp, and what it rests on (H- id or "assumed")
        |
render/openingsMesh.ts      two triangles for an opening; sills, stallboards      render/roomPictures.ts   59 pictures from numbers
        \_______________ render/openingsMaterial.ts: one material, one table texture, one array texture ______________/
```

**Decision: the room is found by the shader ("interior mapping"), the wall stays solid.** Over each opening lies one rectangle. For every pixel the shader follows the line of sight past the surround, the thickness of the wall, the joinery and the glass into a box with a floor, walls, a counter and a row of things that stand free.

| Way | Triangles for an opening | Draw calls | Why (not) |
|---|---|---|---|
| Painted pane or sheet (before) | 74 to 86, seven meshes | 7 | No depth; the orange sheet |
| Real rooms in real holes | about 150 and more for a plain box with a counter | 1 or more for a room kind (instanced) | Walls are boxes: each would have to be cut, for the picture, the shadows and `getBuildingBodies()`; about 1,600 openings do not fit in the 18,000 triangles Thames Street had left |
| **Room in the shader (now)** | **2, and 8 to 10 for a sill** | **1 for all openings of a building** | Depth, parallax, sun on the floor and lamplight in one place; costs time only for the pixels an opening covers. One shader program more, paid for by drawing the iron lace and the balustrades in one pass |

**Rules.** Written at the top of `openings.ts` and held by `tests/openings.test.mjs`: a wall with 4 m of air before it has windows on every floor; one without names its reason (`WallReport`); openings stand in the bays and clear of pilasters, stringcourses and wall bills; every room and use says what it rests on.

**Light.** `setLight()` gets the sky, the sun and the lamps the town already has. Daylight comes from the opening and falls off inward; where the sun stands before the wall it draws the opening's shape on the floor; under a verandah it does not. After dark each room has a gas pendant (the Opera House electric, H-033), and about seven of ten private rooms are lit.

**Doors.** The leaves of a street door open inward and belong to the shader too: boards for goods, panels under a fanlight for people (`leaf` in `USES`). The board over the footpath comes from the same row (`board`), so it says what the room is.

**Seen from the road.** Nearly every window is seen at a slant, and a deep reveal then hides the glass: sashes stand 0.09 to 0.12 m back (doors 0.26 m), and bars are smoothed over the wider span a slanted pixel covers.

**Adding something.** A building: a row with its `use`. A trade: a row in `USES`, and one in `ROOMS` if its room is new. A picture: an entry in `PICTURES` (`npx tsx tools/visual/roomSheet.mjs` puts all of them on one sheet, no browser). Another builder: make `Opening` rows and give them to `buildOpenings()` or `openingPanes()` before `openings.table.finish()`. Never a door or window by hand.

**Limits.** Nothing moves in the rooms and nobody is in them. The things that stand free are flat pictures, seen at an angle up to about 60 degrees before it shows. The rooms of two walls of one building do not know of each other. Shops do not close: doors and lamps do not follow the hour or the weekday yet (the table meant for that is `townRhythm.ts`, MOOD.md section 0). Pictures: `tools/visual/openingshots.mjs`.

### 4.7 The harbour works and the shore (C-190 to C-192, 26 Dec 2026)

- `src/sim/harbour1914.ts` holds the works as plain numbers: line, width, height, real length, source, what is assumed. `src/sim/harbourModel.ts` draws them; `MinimapOverlay.tsx` draws the same lines.
- Lengths along the works are 0.35 of the real ones, the ratio Sumpter Wharf already had; the mole's are 0.165, or it would shut the harbour (`scale` on the row). Heights are real. Widths are in between.
- One material for stone, concrete, grass and iron: colour on the corners, one grain picture over all (`textures.wornEarth`), whose mean colour is divided out, so that a paint in the table comes out as written. A new work costs one draw call and no shader program.
- Walls go 1.1 m under the sea, so no swell shows their lower edge.
- **Water look (C-121 part 1, 30 Dec 2026).** `WATER_LOOK` in `render/lightingTable.ts` is the one table for the deep colour, horizon-reflection cap and water fog scale. `waterSurface.ts` reads it; the cap is a named guess in `harden/harbour-of-1914.json`, not a measured 1914 colour. Water keeps street-level fog density instead of adding the below-quay multiplier, and composites fog after tone mapping and the output colour space, as land does. `HEIGHT_FOG_WEATHER` is shared with `heightFog.ts`, restoring the rain/snow density lift on water; `glslFloat()` keeps integer-valued future constants valid GLSL, rejects extreme magnitudes rather than risking exponent notation, and leaves today's evaluated land fragment byte-identical to the base (784 bytes). Both the old fog placement and the missing water lift were pre-existing defects found in review. Distance colour, foam, full glitter and the one-draw-call target remain later C-121 work (32 water meshes, 21 visible tiles in the proof view). `tools/visual/watershots.mjs` clears the captured fog override, asserts read-back densities 0.0042/0.011/0.015 and captures old/new/magenta-mask/no-water frames synchronously; `tools/visual/waterdiff.py` proves the changed pixels are inside the independent visible-water mask and rejects coverage above 50%, a no-water key or key pixels outside coverage. The tracked sheet and numbers are in `handover/mistral-vibe/proofs/C-121/`.
- The town shore is a list of stretches (`HARBOUR_SHORE`), each of one kind with one cross-section (`SHORE_PROFILES`: broken stone, shingle beach, wharf head, mole root); `shoreHeight()` blends neighbours over 4 m. It is the one height for the drawing and for `terrain.ts`. The ground mesh, with its 2 m cells, lies 0.16 to 0.66 m under the drawn skin (`shoreBedM`), so it never shows through.
- Loose stone has two pictures, heaps of stones made from numbers at start-up (`STONE_PICTURES` in `render/stonePicture.ts`, no file): `broken` for the shore and the mole, `gravel` for the bed of the railway. `render/stoneMaterial.ts` makes one material of each, both of the shader program the world already has. `STONES_M` in `harbourModel.ts` sets the metres of one repeat; so the same picture is shingle and broken stone. No edge runs straight: rows wander, and wet stones and tide lines are colours on the corners.
- No track lies on grass (U-088). `render/trackBed.ts` lays a bank of gravel under every track that is not flush in a road, from one cross-section (`TRACK_BED`), in the same pieces as the rails; `trackWear()` in `railway.ts` wears the grass of the ground mesh off beside it. A new line gets both by being in `railway.ts` and going through `layTrack()`.
- Loose stones are last in each mesh and are left out of the draw range at a distance (`DETAIL_WITHIN_M`): no second mesh, no extra draw call.
- The mole's track (`MOLE_LINK` in `railway.ts`) leaves the harbour link half-way round its curve. The timber gate across it is a guess: it shows why the car stops there.

### 4.8 The measured fronts of Harbour, Tyne and Thames Streets (C-196, C-211, 27 Dec 2026)

```
photographs, straightened (tools/measure/)      tools/measure/<id>.json: marks, cameras, depth of the windows
        |                                               |  tests/frontMeasures.test.mjs compares what is built with the marks
sim/fronts/<street>.ts      one table a front: part name -> { is: kind, box in shares of the width, how far out }
        |                   written with the words of fronts/kit.ts (many, along, pilasters, twin, balusters ...)
frontLayout.ts              metres, bays, holes and the depth of the reveal
        |____ openings.ts               doors and windows (4.6); `bare` in a measured front: no surround of their own
        |____ render/frontParts.ts      stone: near and far shape of every kind of part
        |        |____ render/mouldings.ts      outlines (PROFILES), mitred, or round an arch
        |        |____ render/ornaments.ts      carved things, modelled once, repeated for the whole town
        |____ render/storeLetters.ts    names, raised or painted, and those on a hanging board
render/rowStores.ts         wall, roof, steps, and all of it joined
```

- **Near and far.** The full shape is drawn within `DRAW_RULES.frontFineToM` of its nearest stone, beyond it a plain shape of the same outline. The plain one throws the shadow of both. Ornaments change by distance on their own (`repeatByDistance.ts`), and by size: a plain shape is made for one of 0.4 m (`DRAW_RULES.ornamentMadeForM`), so the metre-high capitals of the banks keep their leaves nearly three times as far.
- **One material.** Mouldings and ornaments carry the light in their hollows in their corners (`lit`), painted timber its colour (`dye`). So a front adds no shader program.
- **What a mark covers.** A mark is compared with the part of its name alone, or with that part and all whose names begin with it (`balustrade 1`, `balustrade 1 foot`). Parts without a mark were read by eye off the straightened picture (`read`) or are named in `assumed`.
- **Depth.** A window sits `reveal` behind the front plus its kind's own `revealM`. `deep` in the record is read from the jamb a far window shows; too deep a reveal hides the glass from the side and makes every window look narrow.
- **Porticoes.** `portico` holds what stands before the wall (`by`: how far), with its low wall, steps and railing, and `over` what its columns carry. `before` says how far the plane that was measured lies behind the line of the fronts, `nave` puts a gabled roof behind a pediment, `sides` gives a side wall a table of its own, `tower` the post office's clock tower. Each part says on which plane it lies (`on`, `out`); no two faces share one plane.
- **The check** of such a front is `tools/visual/frontviews.mjs`: the game from the very stand of the photograph, laid over it as it was taken. It takes the hour at which the sun lights that side of the street, a day before the street trees, and leaves out what stands in front (`WITHOUT`).
- **Fine repeats flicker.** What repeats finer than about four pixels (flutes) needs a third shape between near and far (`mid`, with its own `madeForM`): the same pattern as faint stripes on a smooth body. A row of them changes together, by the distance of its middle. Check it in motion, frame by frame.
- **Rows.** Where a building of Thames Street stands is a row in `thamesRows.ts` (side, north end, length of the front); how it looks is its table, by the id.
- **Outlines.** `plan` says where each wall of a building that is no rectangle ends, from the front's right end round (`planShape.ts`, plain numbers). Each wall is drawn as a front is and turned into its place; mouldings of one name on two walls that meet run on round the corner in a mitre. A building of parts with different heights is several rows that touch, put together from the same words (`fronts/bankOfNewZealand.ts`).
- **Old plates.** A photographer of the time kept the camera level and slid the lens: the horizon then lies off the picture's middle while upright lines stay upright. `shift` in the camera of a record says by how much; solve such a plate together with a view of today, over the same marks.
- **Trap.** A pane needs air before the wall behind it (`PANE_AIR_M`), or the wall flickers through it from afar. A column between two lights stands on that same wall, not at a fixed depth.

## 5. Verification and review

| Stage | What runs | Where |
|---|---|---|
| Type and build | `npm run lint`, `npm run build` | CI on every PR (`.github/workflows/ci.yml`) |
| Simulation tests | `npm test` (sim, assets, driver rig, frame stats, voice casting, pedestrian contact, visual overhaul) | CI |
| Figure check (C-163) | Each build of a generated figure compares it with its source and measures it in every pose the game shows (`tools/assets/figure_check.py`, `tools/assets/figureCheck/`); `tests/figureCheck.test.mjs` repeats the poses | Build, and CI without Blender |
| Browser smoke | `npm run test:smoke`, headless Playwright, with screenshots kept | CI |
| Reference shots | `tools/visual/refshots.mjs`: fixed views, contact sheet, `budget.json` checked against the baseline | CI |
| QA scenarios | `src/qa/scenarios` loaded through `window.__oamaruQa` (dev builds or `?qa=1`) | Claude QA passes |
| Real input on the published build | The 15:16 Work pass and Gilles | Mac, built-in browser |
| Look and sound | Gilles answers "For your eye" checks: a labelled before/after or a clip, with 1-3 questions | Dashboard |
| Independent visual critic | PoC B (§6): a model other than the PR's author grades before/after sheets against the 1914 references | Planned, 15:16 Work pass |

**How CI is laid out (C-150).** The type check, build and simulation tests, the smoke test, the reference shots and the car and cockpit shots each run on their own machine at the same time, and each installs and builds for itself (about 10 s, and usually 15 to 30 s more for the browser). A run therefore takes as long as its longest part, not the sum. One last job, "Type check, build, sim tests, browser smoke test", is green only when every part is: that one is "CI is green". To add a browser check, add a row to the `browser` table in `.github/workflows/ci.yml`; do not lengthen the smoke test for something that can stand alone.

Rule: a change is "verified" only with real input on a deployed build. "Fixed on dev" never counts as verified.

## 6. Proofs of concept

Opened 18 Dec 2026 after a review of six posts on X. Two led somewhere: Physika (built on Jolt) and a prototype whose quality came from independent critiques by several agents. Full plans are in the peer-review addendum and the `qa` queue (`PENDING.md` P-5, P-6).

| PoC | Question | Slot | Pass criteria (summary) | Result |
|---|---|---|---|---|
| A: contact engine bake-off (widens C-098) | Rapier (`@dimforge/rapier3d-compat`) or Jolt (`jolt-physics`, WASM)? | Tue 22 Dec, Duet pass, after C-092 | U-051 facade at 5/15/25 mph and 0/30/60 deg: penetration <= 0.02 m; U-032 bollard: no point inside; C-102 replay: no drop > 5 mph/s without a contact record; person contact: no sideways car speed > 0.3 m/s; two crash scenarios with no tunnelling; byte-identical replays; <= 0.5 ms per step. A failed row knocks an engine out; on a tie, the lower worst-case penetration wins, then the smaller bundle | Rapier half run 24 Dec: §6.3. Jolt not run. Gilles, 24 Dec: Rapier, switched on |
| B: independent visual critic | Can a second model catch visual defects and write the "For your eye" questions? | Sat 19 Dec, 15:16 Work pass | On ~10 real and 10 injected-defect before/after pairs: finds >= 9/10 defects, matches every recorded Gilles call, same verdict in 3 reruns, <= US$0.50 per PR. Advisory only; Gilles still judges the look | pending |

When a PoC ends, replace its "pending" with the result and the decision. Move a decision that changes the architecture into §1-§5.

### 6.0 Organic route pilot (P-12), 19 Dec 2026: result

Question: can generated meshes replace the code-built people and animals without giving up the spec-to-GLB
pipeline? Pilot: the lady passenger. Result: yes. Meshy image-to-3D output (948k triangles, 2048 px texture)
becomes a committed 20k-triangle source with baked vertex colours (`organic_prep.py`), then an 8.5k-triangle
skinned GLB on the shared figure skeleton and clips (`builders/organic.py`, 364 KB). In game she passes the seat
audit seated (hands in lap, and hand on the hat brim above 12 mph) and waves from the footpath. Decision: people
and animals go this route (`tools/assets/README.md`); gestures are Blender clips the game selects, and seated
legs are solved to the car's floor in `src/sim/skinnedFigure.ts`. Raw generator files stay out of git; licence
and credit live in the spec and `src/sim/assetCredits.ts`.

Second subject, same day: a draught horse (Meshy, 1.77M triangles raw; 24k source; 9k skinned GLB, 361 KB). The
quadruped skeleton is measured from the mesh, not authored per animal (`builders/organic_quadruped.py`), and
one mesh serves several coats through a runtime recolour. The in-game check also found both loose-horse spots
wrong (one on a footpath, one inside the Harbour St North Arcade); spots now live in `src/sim/looseHorses.ts`
and a test keeps each horse's collision box on open grass.

P-14 (22 Dec 2026), motion: Gilles found walkers "shifting more than walking", horse legs "very straight" and
feet sliding. Causes: every street walker is a code pivot rig animated from the clock, so foot travel and ground
travel never match; and the measured horse skeleton stacked its hind joints in a straight line. Decision: walks
are driven by distance, never time (`src/sim/gait.ts`); a generated quadruped's walk is built from planted hoof
paths with a build-time check (hooves within 3 mm of their path) and carries its stride in the GLB. The
code-built walkers (pedestrians, chasers, dray horses, dogs, sheep, cats) use the same rule: each pivot rig's
stride is 4 x leg length x sin(swing amplitude), phase advanced by distance with a cadence cap
(`PIVOT_GAITS`, `pivotGaitPhase`).

### 6.1 Tech watch, 19 Dec 2026: proof of value from Nocturne

Gilles sent eight X posts. One led somewhere: Blendi's Nocturne (patch.gg), a 1930s city game on our own stack (three.js r187 + Vite) with cars, trams and pedestrians. Its own code and art are under Patch's licence, so we read it for ideas and never copy it. Its licence notes point to free sources and methods we can use. Gilles asked for these as proofs of value (POV): each is judged on what it adds to the game, against fixed pass/fail criteria on one block, before any wider rollout.

Common protocol: the Thames St Post Office block (the C-116 block); before/after screenshots from the same saved chase and cockpit cameras at 12:00 and at golden hour, same date and weather; frame rate read on the Mac (60 fps target, 30 floor). Pass needs every criterion; a fail is recorded with its numbers and stops the trial. Rollout to the rest of town only on Gilles's go after he has seen the comparison.

| POV | Question | Slot | Pass criteria (summary) | Result |
|---|---|---|---|---|
| 1: scanned textures (C-126) | Do CC0 photo scans (Poly Haven, ambientCG) under our palette tints make the stone and road read as real? | Wed 23 Dec, Duet pass, before C-118 | Stone warm cream Oamaru limestone, not cold white; road pale shingle with grain; <= +5 MB compressed; Mac 60 fps target, >= 30 floor; block draw calls within +5% | pending |
| 2: motion-capture walks (C-127) | Do CMU motion-capture walks look better than our sine-wave walkers, at little cost? | Sun 20 Dec, Blender pass | Natural 1914 gait side by side with today's walkers; no foot sliding at 1.2-1.4 m/s; <= +1 MB of clips; Mac 60/30 | pending |
| 3: pre-computed light (C-128) | Does a baked contact-darkening and bounce map (after reading Nocturne's baked light, visibility and shelter maps) ground the block without frame cost? | Before C-118, Claude pass | Soft contact line at wall, kerb and post bases at both times; warm bounce on sunlit facades; <= +1 MB of maps; no per-frame cost, Mac 60/30; OVERHAUL §6 drift check clean | pending |

Not taken up, with the reason:
- Meta's Muse Video 2 (30-second AI video clips): makes video, not a real-time game; at most trailer material later.
- Dimillian's WebGPU lighting rewrite by GPT-6.3 Astra (35 to 70 fps, baked and dynamic GI): no code shared; it only confirms that lighting work (C-103, C-119) can pay off.
- Coldwave, a Rust engine with exact replay: an engine change, ruled out by §1; its replay idea is already C-043; proven only on Apple-silicon Macs.
- The GPT-6.3 Astra prompting course (0xMovez): its render-look-fix loop, single clock and place-first briefs are what we already run (contact-sheet QA, `stepSim`, MOOD.md); it also pushes Blender MCP, which Gilles rejected.
- 3DWorldBuilding skill (Blender `.blend` scenes for offline renders): our pipeline builds real-time GLBs from JSON specs (`tools/assets/`).
- An ancient Athens demo (three.js + Blender in an hour): a demo with nothing to reuse.
- Anthropic's Rattle language: a research preview, not maintained; no help for the Tauri desktop build.

### 6.2 Blender Cycles: proof of value for baked shading (POV 4, C-136), planned 23 Dec 2026

Gilles, 23 Dec: "Is it worth using Blender with Cycles?", then "plan a POV and add that to our technical writeup". Players never see a Cycles render: three.js draws every frame. Cycles can only add value by computing, once and offline, light the game cannot afford per frame. This POV did not come from the tech watch; it keeps the 6.1 rule (every criterion must pass, a fail is recorded with its numbers and stops the trial, rollout only on Gilles's go) but not the 6.1 place, because the buildings of the Post Office block are not Blender models.

| POV | Question | Slot | Pass criteria (summary) | Result |
|---|---|---|---|---|
| 4: baked ambient shading (C-136) | 1. Does baked shading make the three harbour wagons look better at driving distance? 2. If so, does Cycles beat a plain ray-cast in our own builder? | Proposed Thu 31 Dec, Duet pass; before C-118; the 15:16 pass confirms | Gilles prefers the baked shots; sunlit open faces unchanged within 2%; <= +200 KB a wagon; same triangles and draw calls; Mac 60/30; switching it off gives back today's file byte for byte | pending |

**Test subject.** `wagon-nzr-l-{wool,grain,coal}-1914`: rigid, Blender-built, seen from the quay road at 5-25 m, with deep shade between boards, frame and load, and with both dark (timber, iron, coal) and pale (wool, sacks) surfaces.

**What was measured first (23 Dec, on the committed GLBs).** A standalone ray-caster, not Blender (this session could not reach PyPI to install `bpy`), computed the "ambient share" of the wagons' surfaces: the light a point gets from sky and ground with the wagon there, divided by what it would get on open ground. 0 is black, 1 is unshaded. Scripts and output: `research/cycles-pov-2026-12-23/` on branch `qa`.

| Finding | Wool | Grain | Coal | Consequence |
|---|---|---|---|---|
| Average ambient share of the exposed surface (game today: 1 everywhere) | 0.51 | 0.43 | 0.56 | there is a real effect to add |
| Error (RMS) if the shading is stored at today's vertices / spread of the shading itself | 0.33 / 0.38 | 0.33 / 0.32 | 0.39 / 0.38 | vertex colours on today's mesh are no better than one flat grey: a side board is one box with corners only at its ends (longest edge 5.02 m) |
| Triangles if every edge is cut to 0.25 m (error 0.10-0.11); today's budget is 7,000 | 58,224 | 42,580 | 45,746 | vertex colours would cost 7-10 times the triangles |
| Error (RMS, upper bound) with a texture at 3 cm / 4 cm a texel | 0.07 / 0.08 | 0.06 / 0.08 | 0.07 / 0.09 | a 512 x 512 map holds every wagon at 3-4 cm |
| Change from light bouncing between surfaces: timber and iron / load | +0.01 / +0.06 | +0.01 to +0.03 / +0.08 | +0.01 / +0.01 | this is all Cycles can add over a one-bounce ray-cast, and it shows only on pale loads |

Estimated effect on screen for the wool and coal wagons at 12 m, using only the hemisphere light as ambient: about 32-37% of the wagon's pixels get more than 10% darker at noon, and 13-15% when the low sun is on the side facing the camera. This is a prediction for criterion 1, not a result.

**Design decisions**

1. **Texture, not vertex colours**, for the reason in the table. This replaces the vertex-colour idea first suggested for the trial. `COLOR_0` keeps its one job, the per-piece colour jitter; the bake never touches it.
2. **Ambient light only.** The map is the glTF `occlusionTexture`, which three.js loads as `aoMap` and applies to indirect light (hemisphere light and environment map), never to the sun or lamps. Multiplying the same values into `COLOR_0` would also darken faces in full sun: on the estimate above, by 4-13% on average instead of 2-5% on the wool wagon's sunlit pixels. The sun's own shadows stay with the shadow map, so nothing is counted twice.
3. **No sun in the bake.** The sun moves with the clock and the day of the year. The bake is lit by a uniform white dome, so one map is valid at every hour and in every season.
4. **The ground is a light source, not only a blocker.** The hemisphere light already gives light from below. The bake scene therefore has an infinite flat ground of reflectance 0.16 (the ratio of the game's two hemisphere colours, `0x6f624c` / `0xd9e8f2`), and the stored value is `E / (0.5 (1 + n_y) + 0.16 x 0.5 (1 - n_y))`: light received, over light an open face with the same tilt receives. Without this division every vertical board would lose about half its ambient light for no reason.
5. **A part is shaded only by what is rigid relative to it.** The body is baked with its load, the ground and, in place of the turning wheels, two plain discs (spokes would print a fixed pattern). Each `axle_N` node is baked alone, without body or ground, so its shading stays true while it turns. Neighbouring wagons and the engine are left out: the gap changes on curves and the train's make-up may change.
6. **One owner per surface (boundary with C-118 and C-128).** The pipeline that owns a mesh is the only one that darkens it. Town bakes darken streets, kerbs and walls from `getFootprintEntries`; this bake darkens only the prop's own faces, and its result never enters the footprint bake. Moving vehicles are never in the town bake. The setts under the wagon therefore stay as they are; if the train still seems to float, the remedy is a moving contact patch like the player car's, a separate row.

**Data path**

```
specs/<id>.json                 new optional block "bake": { "occlusion": { "engine": "cycles" | "raycast", "size": 512,
  |                               "groundReflectance": 0.16, "samples": 256 } }      absent = exactly today's build
  v
build.py --uv                   geometry as today, plus one non-overlapping UV layout per file; geometryHash (positions + UVs)
  v
bake.py (new; the only slow step)
  |  raycast: mathutils BVH, one bounce          same UVs, size, ground and normalisation;
  |  cycles:  CPU, fixed seed, no sun, all bounces   only the engine differs
  v
sources/<id>/occlusion.png      committed input, 8-bit grey, like the organic route's source.glb
sources/<id>/bake.json          geometryHash, engine, settings, Blender version, seconds, sha256 of the PNG
  v
build.py                        packs the PNG as occlusionTexture; no baking here, so the GLB hash stays reproducible
  v
public/models/<id>.glb  -> GLTFLoader -> material.aoMap; strength 0 or 1 from a QA switch, for the comparison
```

- **Reproducible build.** Cycles is not assumed to give identical bytes on two different processors, so its output is a committed, hashed input and `build.py` only packs it. `tests/assets.test.mjs` gains two checks, without Blender: the PNG matches its hash, and `bake.json`'s `geometryHash` matches the manifest. Changing a board's size then fails the test until the wagon is baked again; a stale bake cannot ship.
- **Removable.** Deleting the `bake` block and rebuilding gives today's GLB, with today's sha256 in the manifest.
- **Composition with other shaders.** `aoMap` is a stock three.js feature, so there is no shader patch to order against `heightFog.ts`. It adds one shader program and one texture a wagon.

**Method**

1. Calibrate: an isolated cube baked in the same scene must read 1.00 +/- 0.02 on all faces, with both engines.
2. Wool wagon only, both engines. It has the palest load, so it is where Cycles has most to show. If criterion 1a fails here, stop.
3. Grain and coal, then the comparison. Three versions from one build and one camera: A today (strength 0), B ray-cast, C Cycles.
4. Shots with `tools/visual/trainshots.mjs` (`?qa=1&render=full`, train held by `placeShunter`, all `__oamaruModels` loaded), 14 Feb, sunny, chase and cockpit: the quay road at 12 m and 25 m at 12:00 (side in shade) and one hour before sunset (side in sun), and Sumpter Wharf from the car lane at 12:00.
5. The sheets go to Gilles labelled X, Y, Z; the key is kept on `qa` until he has answered.

**Pass criteria** (numbers are Claude's proposals; Gilles can change them before the run)

| # | Criterion | Fails when |
|---|---|---|
| 1a | Measurable: at 12 m, noon, quay view, at least 25% of the wagon's pixels are more than 10% darker than A | the effect is too small to be worth a file |
| 1b | Visible: without knowing which is which, Gilles prefers a baked version to A in at least 2 of the 3 places and times at 12 m | he prefers A, or sees no difference |
| 2 | Clean: open faces in full sun within 2% of A; no seams, bleeding or black blots; after a quarter turn of the wheels no shading has stayed behind or turned wrongly | any of these shows |
| 3 | Size: at most +200 KB a wagon and the budget of one game (`tests/loading.test.mjs`); triangles and draw calls unchanged; at most +1 program and +3 textures | any limit is passed |
| 4 | Speed: Mac verdict with `?fps=1` unchanged at the quay (60 fps target, 30 floor), p95 frame interval at most +0.3 ms | the Mac run shows more. Headless frame times do not count |
| 5 | Upkeep: two builds give the same hash; a changed dimension fails the test; removing the block restores today's hash; a bake takes at most 5 minutes a wagon | any check fails |

**What the result decides**

| Outcome | Decision |
|---|---|
| A criterion fails for both B and C | Baked shading is not worth it for props. Nothing merges except this table's result; C-103 part 3 closes for Blender props |
| Only B passes; or both pass and Gilles prefers B or cannot tell them apart (a mean difference under 2 of 255 levels on the wagon's pixels counts as the same, without asking) | Baking is worth it, Cycles is not: keep the ray-cast, remove the Cycles branch from `bake.py`. Cycles stays for model previews only |
| Only C passes; or both pass and Gilles prefers C | Cycles is worth it: keep it, remove the ray-cast |
| Either pass | On Gilles's go only: engine body, wheelbarrow, then new rigid props. People and animals stay out (their shading changes as they move). Buildings stay with C-118 |

The measurements leave Cycles little room on timber, iron and coal (0.01-0.03 of the ambient share); its case rests on the wool and grain loads (0.06-0.08). Only one engine is kept in the end, never both.

**Before it starts:** a session that can install `bpy` 5.3.1 (it installed in the cloud on 13 Dec; PyPI was blocked in the planning session on 23 Dec). To confirm on day one, as neither could be run while planning: the exporter writes `occlusionTexture` from Blender's "glTF Material Output" node, and `aoMap` in our three.js version leaves direct light alone. Effort M, about US$15-20 of Duet credit by the OVERHAUL §5 rate for an M item.

### 6.3 PoC A, Rapier half (C-098), 24 Dec 2026: result

**Question:** can Rapier own the crashes while our Model T keeps its engine, gears, brakes and tyres?

**How it is built.** `src/sim/contacts/contactWorld.ts` is the one door: `tickCarAndContacts()` runs the car and all it touches for one 1/120 s tick, on a `ContactWorld` or, without one, on the built-in rules. `rapierWorld.ts` is the contact world (`@dimforge/rapier3d-compat` 0.19.3, its own chunk, fetched behind the start screen). `physics.ts` hands its position step to the contact world (`CarMover`) and is otherwise untouched. Data flows one way each tick: our speeds in, one solve for walls, posts, vehicles, props and the town's edge together, positions and speeds out. A struck dray or rival hands the push back to its driver: distance into progress and lane, lost speed into his own (`settleShove()`, `takeLostSpeed()`), so its line is always where its body is. Prop shapes and weights are in `looseProps.ts`, every tuning number in `CRASH`. People and animals keep today's rules.

**Measured** ("today" is the built-in rules; `tools/contactTrial/`: the same scenes and limits for both, committed before the Rapier side; GitHub's runner, Node; browser pictures of five crashes in the built game):

| | Today | Rapier |
|---|---|---|
| Scenes inside their limits | 55 of 58 | 58 of 58 |
| Deepest the car ends in a wall or post | 36 mm (pinned between a parked car and a wall at 25 mph) | 2 mm |
| 240 seeded approaches to the town blocks, half with a parked car | car in a wall: 17 mm at worst | car in a wall: 1.4 mm at worst; once, a parked car crushed against a wall at 20 mph overlaps the car by 23.5 mm, over the 20 mm limit |
| 20 mph into a crate | dead stop | 18 mph, the crate thrown aside |
| 20 mph into a rival's side, off centre | dead stop, nobody moves or turns | 10 mph, the rival pushed 7 m under held throttle and turned, the car turned 7 deg |
| Car's tick, three vehicles near | 0.006 ms | 0.04 to 0.07 ms (limit 0.5) |
| Same crash twice | identical | identical |
| Picked up from a saved state | identical | within 0.1 mm |
| Extra download | none | 834 KB compressed (2.24 MB), beside the game's first load, never in its way |

**What the trial does not settle**
- U-051 does not reproduce on today's engine against its colliders, apart from the pinned case. If a wall is drawn where no collider stands, neither engine helps.
- C-014 (speed gained in a full-lock slide) and C-015 (grip ignored in corners) are faults of the tyre model: same numbers in both. Fixed the same day in `tyres.ts` (§3).
- "Stay out of the road ribbon" is not met: a knocked prop comes to rest, but on the road, where every one of them starts. It is put back when the car is 60 m off.
- Two of today's three failures (22 and 31 mm in a moving dray) are one tick of the dray's own movement after the solve, not a bad crash.
- Not measured: Jolt; frame rate and feel on the Mac; kerbs as solids; the real U-051 frontages in the built world.

**Known limits:** traffic still steers round the place a prop or parked car stood before it was hit; the contact world pauses during the race countdown and once the car is in the harbour; full throttle pushes a parked car along the street at about 9 mph; prop weights are estimates.

**After a fresh review (24 Dec)** the scenes changed for both engines: slow rows coast so that they touch near their named speed, prop scenes brake after the hit, shoved vehicles are measured too, eight scenes were added. No limit was changed.

**Switched on (Gilles, 24 Dec: "Merge it, switched on").** Added for it, on GitHub's runner:
- **A race start with all twelve entrants** (`tools/contactTrial/race.mjs`, `tests/raceContacts.test.mjs`: the real traffic, 45 s after the flag, a player who races, one who rams rivals for 25 s, one who never starts; limits written before the first run). It found one fault, now fixed: the traffic's own spacing, which keeps vehicles 3 m apart, pushed a struck rival back into the player's car, up to 22 cm; a struck vehicle is now left to Rapier until its driver has recovered. After the fix: car in a wall 1 mm at worst; car in a rival 20.2 mm for one tick, 0.2 mm over the limit and held there by the test; as drawn, 31 to 46 mm for at most 15 ticks (0.13 s) (built-in rules in the same races: 38 to 52 mm). A driver who has just been struck turns no faster than the turning circle allows (`swingAfterBlow()` in `circuitDriving.ts`): at the traffic's usual 3.2 rad/s the nose swung 8 cm into the car in the tick after the blow, and one race of the 40 m street showed 61 mm; with the rule the same race shows 21 mm. No rival is stopped by a ramming, and each covers over 80% of its distance on the built-in rules. The car's tick is 0.06 to 0.13 ms (median), under 0.5 at the 99th percentile. The same race replays the same.
- **The level crossings with trains running** (200 s races, a rammer all through, and a car left on the rails at seven angles, both ways). Vehicles queue, take a shunt and drive on; none is left standing after the road opens, none is run over. The car on the rails is shoved along ahead of the engine. Two places jam it between engine and terrace or engine and town's edge: there the built-in rules leave it up to 1.18 m inside the terrace, and Rapier left it 0.55 m in the wall and as deep in the train. `railway.ts` now stops the train when it feels a jam (114 mm in the terrace at worst, for 13 ticks), sets it back clear of the car, waits 12 s, and then backs it off the line, so the road opens again. A third miss, held in the test: the train shoving the car into a rival that stands against the keeper's hut, 54 mm for 12 ticks.
- **Before Rapier has loaded** the car drives on the built-in rules and Rapier takes over between two ticks. Tested at six moments round five crashes (no jump over 4 cm, no car left in a wall) and in the browser with the download held back until the race was under way.
- **If it cannot load, or breaks down while driving,** the built-in rules carry on, with a console warning.
- **Next:** try it on the Mac, then delete the built-in rules and the switch (C-137).

## 7. Structural debts (ranked)

| Debt | Effect | Plan |
|---|---|---|
| `OamaruViewport.tsx` (6,773 lines) holds render, input, sim stepping and UI in one effect | Every change risks regressions far from its target | Split behind a render adapter (review rec. 5) |
| `oamaruTraffic.ts` (about 6,980 lines) imports three.js; movement and meshes share one closure | Needs a canvas stub to run in Node; cannot run on a server | On the fixed tick since 24 Dec, contacts and circuit driving out (`trafficContacts.ts`, `circuitDriving.ts`), the brewery dray and its casks since 26 Dec (`breweryRun.ts`); next, the rest of movement and state into modules without three.js (C-092) |
| Hand-written contact impulses | U-051, U-032, C-102, U-054, U-055 | PoC A |
| Road geometry defined twice | Mismatched roads, colliders and minimap | One road table (rec. 6, data-first town) |
| `package.json` name "react-example" and unused deps (`@google/genai`, `express`, `dotenv`) | Noise; larger installs | Clean in a tooling PR |
