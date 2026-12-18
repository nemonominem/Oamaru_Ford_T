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

## 7. Structural debts (ranked)

| Debt | Effect | Plan |
|---|---|---|
| `OamaruViewport.tsx` (6,773 lines) holds render, input, sim stepping and UI in one effect | Every change risks regressions far from its target | Split behind a render adapter (review rec. 5) |
| `oamaruTraffic.ts` (7,262 lines) imports three.js and steps on frame time | Not testable in Node; not deterministic in the live loop | Move into the fixed step; render through the adapter (rec. 4) |
| Hand-written contact impulses | U-051, U-032, C-102, U-054, U-055 | PoC A |
| Road geometry defined twice | Mismatched roads, colliders and minimap | One road table (rec. 6, data-first town) |
| `package.json` name "react-example" and unused deps (`@google/genai`, `express`, `dotenv`) | Noise; larger installs | Clean in a tooling PR |
