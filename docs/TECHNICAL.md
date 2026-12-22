# Oamaru 1914: Technical Paper

**Status:** living document, first written 18 Dec 2026 (v1.9.5, main `d24f402`). **Owner:** Claude (QA, architecture), decisions by Gilles.
**Related:** [`AGENTS.md`](../AGENTS.md) (guardrails) · [`plans/visuals/OVERHAUL.md`](../plans/visuals/OVERHAUL.md) (rendering architecture) · [`RACE_DAYS.md`](../RACE_DAYS.md) (race-day data) · [`QA.md`](../QA.md) (QA workflow) · `PIPELINE.md` on branch `qa` (who codes, when, on what credit) · [Fable peer review, 11 Dec](https://claude.ai/artifact/PtpVMVFtXp8XDTk7rfeDyk) (independent review this paper starts from)

This paper records the architecture: what each layer owns, where each kind of data has its single source, and the rules that keep it that way. Read it before any change to the engine, the simulation, collisions, rendering or the pipeline. Update it in the same PR when such a decision changes. Game content and history are not here: they live in `GAME_DESIGN.md`, `MOOD.md` and `HISTORY.md`.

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
TRACTION_BRAKE_TABLE                      seededRng.ts (no Math.random)      HUD components
```

Composition rules:

1. **One source per kind of data.** Roads, footprints and props are defined once in the world tables. Meshes, colliders, the minimap and the dust emitters all read them. A second definition is a bug (known case: road geometry in both `oamaruWorld.ts` `roadBands` and `terrain.ts` `ROAD_RIBBON_SPECS`).
2. **Colliders are derived, never hand-typed.** Static colliders come from the same data that places the meshes (U-024). The player car has one footprint, measured from its rendered meshes (C-123: `carFootprint.ts`, `propColliders.ts`, PR #36).
3. **The simulation is deterministic.** Fixed 1/120 s step with an accumulator, seeded RNG, no `Math.random` in `src/sim/`. Two identical replays must end in byte-identical state; this is tested.
4. **The simulation does not touch the DOM or three.js.** `physics.ts` already holds to this. Known debts: `oamaruTraffic.ts` imports three.js, and its live-loop `traffic.update(frameDt, …)` runs on frame time, outside the fixed step (`OamaruViewport.tsx` ~4156; the stepped QA path uses `stepDt`).
5. **Presentation reads, never decides.** No world builder, shader or viewport block picks a colour or a light value on its own (OVERHAUL §2).
6. **Historical claims carry an H- id; adopted mechanics carry an A- id** (`HISTORY.md`, `APPLICATIONS.md`).

## 3. Simulation and collisions

- **Car:** `physics.ts` owns the Model T: planetary transmission, spark and throttle, cooling, and the per-axle friction-circle tyre model in `TRACTION_BRAKE_TABLE` (mass 580 kg, rear-only brakes, per-surface grip). This model stays ours whatever contact engine is chosen.
- **Contacts today:** hand-written impulses against box and circle colliders. That approach is the cause of the recurring bug family: the car sinks into facades (U-051), wheels pass through bollards (U-032), the car stops dead with no contact record (C-102), and person contacts push the car sideways (U-054, U-055).
- **Water edges (U-031, PR #42):** water is a surface, not a wall. `terrain.ts` says where water is and where its surface lies (`HARBOUR_WATER_SURFACE_Y`); when the car's centre crosses onto water, `physics.ts` hands every later step to `harbourPlunge.ts` (pure, deterministic: fall with a pivot over the lip, splash, float, sink, game-over test, restart pose). Invariant: a plunging car's centre is always over water; a car found on land has been moved there and leaves the plunge. The viewport only reacts to the plunge record (sound, `render/harbourSplashFx.ts`, camera, card). Solid things at the water's edge (the moored steamer's hull, `MOORED_STEAMER_COLLIDER`) are colliders shared with the meshes, never a stop line. A contact engine (below) must keep this hand-over: it owns contacts on land, not the plunge.
- **Harbour railway (U-059):** `harbourRail.ts` is the one source for the harbour line: segments and arc-length sampling for the rails `oamaruWorld.ts` draws, the shunter's path and timing, its two solid boxes (fed to the car's contact loop through `world.getTrainObstacles()`, like a dray) and the wheel bump on the rails (`terrain.ts`). Moving rail traffic does not yet avoid drays on the quay road; drays pass through the shunter.
- **Contacts next:** a physics library that owns broadphase, contacts and impulses only, behind one `ContactWorld` interface in `src/sim/`. Rapier and Jolt are compared in PoC A (§6). Gilles, 14 Dec: accidents are part of the race, so the library must also make real crashes. The engine that loses the comparison is deleted, not kept as an option.

## 4. Rendering

The rendering architecture is in [`plans/visuals/OVERHAUL.md`](../plans/visuals/OVERHAUL.md) §2. In short, there are three data pipelines with passive consumers:

- **Light:** `climate.computeCelestialLight()` -> `render/lightingTable.ts` (rows by solar elevation and weather) -> sun, hemisphere light, sky, PMREM, fog, haze, water and lamps. Neutral tone mapping, with exposure from the table.
- **Materials:** `render/palette.ts` tokens cited to H- rows -> `render/materialLibrary.ts` shared cached materials with declared weathering layers. World builders never construct a material or write a colour literal; a test counts the remaining ones.
- **Dust:** one emitter table by surface, speed, wetness and season -> one instanced billboard pool.

Quality tiers (`swgl`, `mobile`, `desktop`) are decided once at start. Budgets per reference view are in `tools/visual/budget-baseline.json` and enforced in CI. Visual restraint rules (no town-wide bloom, no overclean facades) are in `AGENTS.md` §3.

## 5. Verification and review

| Stage | What runs | Where |
|---|---|---|
| Type and build | `npm run lint`, `npm run build` | CI on every PR (`.github/workflows/ci.yml`) |
| Simulation tests | `npm test` (sim, assets, driver rig, frame stats, voice casting, pedestrian contact, visual overhaul) | CI |
| Browser smoke | `npm run test:smoke`, headless Playwright, with screenshots kept | CI |
| Reference shots | `tools/visual/refshots.mjs`: fixed views, contact sheet, `budget.json` checked against the baseline | CI |
| QA scenarios | `src/qa/scenarios` loaded through `window.__oamaruQa` (dev builds or `?qa=1`) | Claude QA passes |
| Real input on the published build | The 15:16 Work pass and Gilles | Mac, built-in browser |
| Look and sound | Gilles answers "For your eye" checks: a labelled before/after or a clip, with 1-3 questions | Dashboard |
| Independent visual critic | PoC B (§6): a model other than the PR's author grades before/after sheets against the 1914 references | Planned, 15:16 Work pass |

Rule: a change is "verified" only with real input on a deployed build. "Fixed on dev" never counts as verified.

## 6. Proofs of concept

Opened 18 Dec 2026 after a review of six posts on X. Two led somewhere: Physika (built on Jolt) and a prototype whose quality came from independent critiques by several agents. Full plans are in the peer-review addendum and the `qa` queue (`PENDING.md` P-5, P-6).

| PoC | Question | Slot | Pass criteria (summary) | Result |
|---|---|---|---|---|
| A: contact engine bake-off (widens C-098) | Rapier (`@dimforge/rapier3d-compat`) or Jolt (`jolt-physics`, WASM)? | Tue 22 Dec, Duet pass, after C-092 | U-051 facade at 5/15/25 mph and 0/30/60 deg: penetration <= 0.02 m; U-032 bollard: no point inside; C-102 replay: no drop > 5 mph/s without a contact record; person contact: no sideways car speed > 0.3 m/s; two crash scenarios with no tunnelling; byte-identical replays; <= 0.5 ms per step. A failed row knocks an engine out; on a tie, the lower worst-case penetration wins, then the smaller bundle | pending |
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

## 7. Structural debts (ranked)

| Debt | Effect | Plan |
|---|---|---|
| `OamaruViewport.tsx` (6,773 lines) holds render, input, sim stepping and UI in one effect | Every change risks regressions far from its target | Split behind a render adapter (review rec. 5) |
| `oamaruTraffic.ts` (7,262 lines) imports three.js and steps on frame time | Not testable in Node; not deterministic in the live loop | Move into the fixed step; render through the adapter (rec. 4) |
| Hand-written contact impulses | U-051, U-032, C-102, U-054, U-055 | PoC A |
| Road geometry defined twice | Mismatched roads, colliders and minimap | One road table (rec. 6, data-first town) |
| `package.json` name "react-example" and unused deps (`@google/genai`, `express`, `dotenv`) | Noise; larger installs | Clean in a tooling PR |
