# F. Ledger and measuring tools (engine review, main 300474e, qa 17e7239, 24 Dec 2026)

I = `ISSUES.md`, T = `docs/TECHNICAL.md`, L = line; "qa" = file on `origin/qa`; "playtest" = qa `runs/2026-12-24-m-playtest.md`.

## 1. Open engine issues

Status: O open, P planned, FU fixed-unverified. **Bold id = raised by the owner.**

| Id | Fault, with size where given | St. | Area | Cite |
|---|---|---|---|---|
| **U-051** | Car sinks into a facade. Colliders alone: 36 mm built-in, 2 mm Rapier. Playtest on main b385a51, Rapier on: 1.25 to 1.77 m inside the Steam Flour Mill wall at (-75.2, -137.2). Fix only in draft PR 85 | O | crash | I L340; T L303; playtest L59, L99 |
| **U-024** | Invisible walls: hand-typed block boxes cover open ground; no collider overlay, no mesh/collider test (`showColliders`: 0 hits in `src`) | O | crash | I L263, L833-851 |
| **U-032** | Wheel through a wharf bollard. Row open, yet bollards are solid in code and 4 trial scenes pass | O | crash | I L298; `terrain.ts` L307-310; `scenes.mjs` L233-236 |
| **U-055** | Car slid purely sideways on grass. Not reproduced; tyre half ruled out (skid dies in 1.1 s) | O | crash / car-tyres | I L358; qa `runs/2026-12-24-e-tyres.md` |
| **U-054** | Chasers vanished and shoved the car | FU | crash | I L357 |
| C-102 | Dead stop 23 to 0 mph in 1.5 s, no contact record. Second stall near (-103, -100) never reproduced | FU | crash | I L355 |
| C-098 | Rapier on. Done-when not met: props rest on the road; one seeded case 23.5 mm (limit 20); race 20.2 mm; train jam 54 mm for 12 ticks; Jolt not run | FU | crash | I L351; T L294, L305, L314-315 |
| C-137 | Built-in crash rules kept as fallback; delete after a Mac trial | O | crash | I L402 |
| C-123 | Things inside the car; one footprint +-0.815 x +-1.74 m | FU | crash | I L384, L496-501 |
| C-147 (qa only) | Nose 0.15 to 0.41 m into open door leaves and sandwich boards | not on main | crash | playtest L57 |
| (qa only) | 9 of about 260 struck props leave faster than 1.15 x the car, one at 1.46 x | not filed | crash | playtest L58 |
| **U-031**, **U-056**, **U-063**, C-065 | Harbour plunge, edge fence, piper landing, memorial collider | FU | crash | I L297, L359, L393, L302 |
| C-014 | Slide gained speed (34 to 37.7 mph in 1 s on snow); now 31.5 | FU, not driven on the Mac | car-tyres | I L224, L608-614 |
| C-015 | Grip ignored in corners (50 deg in all weather); now 39/32/21 deg at 25 mph | FU, same | car-tyres | I L225, L1023-1038 |
| **U-004** | Skidding feature; its old probe numbers predate `tyres.ts` | FU | car-tyres | I L210 |
| C-055 | Top speed tuned near 20 mph against 40-45 real. Deferred by the owner | deferred | car-tyres | I L287 |
| C-092 | Sim not separable from the browser. Left: five traffic slices still with their meshes; part 2 untouched. Cost: traffic updates doubled at 60 fps | O | traffic-tick | I L345, L1265-1267 |
| C-138 | Rival behind a stalled player stood 44 of 45 s | O | traffic-tick | I L403 |
| C-148 (qa only) | `dray-2` jumps 1.54 m in 0.25 s; car held 12.4 s at the north fence, 40 s behind the wool bale in rain | not on main | traffic-tick | playtest L54, L81-82 |
| C-078, C-084, C-087, C-079 | Grid deadlock; race position; demo lap (2 contacts left, max 0.17); `snow-traction` crash | FU | traffic-tick | I L315, L325, L328, L316 |
| C-043 | No input replay | O | traffic-tick | I L275 |
| **U-059** | Drays pass through the shunter | FU, limit open | traffic-tick | I L362; T L51 |
| C-096 | Frame readout exists; never verified on the Mac | FU | renderer | I L349 |
| C-117 | 3,400 draw calls on Thames St; ceiling 900 desktop, 700 mobile | P | renderer | I L378 |
| C-139 | Triangles halved (391,142 to 182,556); draw calls 3,020, now the tighter limit (buildings 860 calls for 15,372 triangles) | FU | renderer | I L405; T L118 |
| C-146 (qa only) | CI measures light views. Harbour St west 13,699 calls on main; on train B 8,772 / 487,422, Wanbrow 8,868 / 508,759, Thames south 7,774 / 486,615 | not on main | renderer | playtest L73, L97 |
| (qa only) | Geometry count grows 5 to 10% in ten parked minutes, unexplained | not filed | renderer | playtest L64, L84 |
| C-033 | Recording at about 12 fps (303 frames in 24.8 s) against 30 asked | O | renderer | I L261 |
| C-093 | Viewport 6,728 lines in one effect (7,151 today) | O | renderer | I L346 |
| C-119, C-103 | One lighting table, quality tiers, golden hour; must hold 60/30 | P / O | renderer | I L380, L364 |
| **U-025** | Sign and window flicker; camera 0.12 to 520 m left as is | FU | renderer | I L264 |
| C-044, C-034 | Per-scenario reference shots; output-based QA tools | O | renderer | I L276, L267 |
| C-116, C-118, C-120, C-121 | Overhaul parts: stone, dust, sea | partial / P | scene | I L377-382 |
| C-126, C-127, C-128, C-136 | Proofs of value, each with a Mac 60/30 criterion | O | scene | I L387-389, L401 |
| C-091, C-058, **U-012** | 8 MB of screenshots shipped; traffic mix; actors grounded at road height | FU / O / FU | scene | I L344, L290, L239 |

## 2. The Mac record

| Date | What | Number | Cite (qa) |
|---|---|---|---|
| 30 Nov | pane hidden, not measured | about 1 fps, p50 973 ms | `runs/2026-11-30.md` L16 |
| 11 Dec | pane hidden, live v1.9.1 and dev v1.9.3 | 4 fps | `runs/2026-12-11.md` L26 |
| 14 Dec pm, pm2 | pane hidden | 1 fps; 2.5 fps | `runs/2026-12-14-pm.md` L28; `-pm2.md` L7 |
| 14 Dec pm3 | pane visible, dev d3b30f7 | rAF 61 fps (60 in AI Studio) | `runs/2026-12-14-pm3.md` L4 |
| 14 Dec pm4 | pane visible, dev 66410fa, view not named | `frameStats` about 55 fps, p50 16.7 ms; no p95 | `runs/2026-12-14-pm4.md` L7 |
| 16 to 23 Dec | every scheduled Mac run: pane hidden | none | `runs/2026-12-22-pm.md` L65; `runs/2026-12-17-1516.md` L26 |

Feel: one session, 14 Dec pm3, key taps only; it produced C-102, U-051, U-054, U-055.

**The 60/30 target has not been checked on the Mac against any build since 15 Dec.** The two readings predate the visual overhaul, shopfronts, generated figures, traffic at 120 ticks a second, Rapier, the tyres and C-139. No p95 verdict, no race start and no heavy view is on record. `tools/assets/PLAN.md` L139-141 requires a before/after Mac reading in every model-rollout PR; none has one.

Papers: `PLATFORM.md` §3 gives caps only (pixel ratio 1.5 or 2.0 on hardware GL, 1.0 with shadows and smoothing off on software GL; recording 720p at 30 or 480p at 15). Neither it nor `FIXES_AUDIT.md` (L77) holds a measured frame rate.

Cloud stand-ins: a 1/60 s frame without drawing, median 1 to 2.5 ms, p99 under 6 ms (playtest L67); a traffic update about 1 ms (qa `runs/2026-12-24-am.md` L25); Rapier tick 0.06 to 0.13 ms (T L314).

## 3. The measuring kit

**Physics**

| Tool | Proves | Command | Path |
|---|---|---|---|
| Crash scenes, 58 cases plus 240 seeded wall approaches | Limits: inside 0.02 m, sideways 0.3 m/s, unexplained drop 2.5 mph, tick 0.5 ms; replay hash; resume from a capture | `npx tsx tools/contactTrial/run.mjs builtin\|rapier out.json` | `tools/contactTrial/scenes.mjs` L26-35, L227-289, L311; `run.mjs` L3-4 |
| Race start, 11 entrants, 3 players; crossings | Rival stopped at most 8 s; at least 50% of built-in distance | through `tests/raceContacts.test.mjs` | `tools/contactTrial/race.mjs` L23-33 |
| Crash pictures in the built game (not in CI) | 5 scenes: crate, churns, parked, wall, rival | `BASE_URL=... node tools/contactTrial/shots.mjs crate` | `shots.mjs` L3, L17-23 |
| Tyre table and tests | Energy, grip x load, yaw by weather, per surface | `npx tsx tools/tyreGrip/run.mjs`; `tests/tyreGrip.test.mjs` | `tools/tyreGrip/run.mjs` L3 |
| `npm test`, 31 files | Tick independence within 1 cm at 30/60/144 fps; contacts in Node; crossings; scenario spawn | `npm test` | `package.json` L11 |
| Smoke, 21 browser steps | Rapier loaded, late or blocked; C-102, U-056, U-031, C-026, U-054, C-123 | `npm run test:smoke` | `tests/smoke.mjs` L53-649 |
| CI, four parts and a gate | `check`: lint, build, `npm test`. `browser`: smoke; reference shots against `budget-baseline.json`; car and cockpit shots (pictures only). `all`: green only if every part is. Not in CI: `shots.mjs`, `tyreGrip/run.mjs`, `trainshots.mjs`, `memorialshots.mjs` | push to main, every PR | `.github/workflows/ci.yml` L20-41, L45-71, L121-135 |
| QA scenarios, 33 ids | `race-grid-go`, `snow-traction`, `night-rain-thames`, `kiwi-grudge-night`, `kiwi-grudge-standstill`, `thames-north-blockade`, `north-edge-fence`, `piper-knockdown`, `wharf-edge`, `wharf-head`, `wharf-head-out`, `harbour-rail-quay`, `harbour-rail-shunter`, `level-crossing`, `-drive`, `-race` | `?qa=1&scenario=<id>` or `__oamaruQa.loadScenario(id)`, then `stepSim(600, 1/60)` | `src/qa/scenarios/index.ts` L15-1627 |
| Console probes | `probeSkidPhysics(pose, controls, env, steps, dt)`, `contactLog()`, `staticContactLog()`, `contactEngineNow()`, `looseProps()`, `contactCapture()`, `raceHealth()`, `carIntrusionAudit()`, `propColliders()`, `captureState()`, `diffState()`, `stepTraffic()` | browser console with `?qa=1` | `OamaruViewport.tsx` L2452-2998 |

**Drawing**

| Tool | Gives | Path |
|---|---|---|
| `__oamaruQa.renderBreakdown()` | Calls and triangles, shadow pass split out, by kind, distance band (20/50/100/200 m), subject, part; actors per tier | `src/qa/renderBreakdown.ts` L22, L44-99; viewport L2504 |
| `__oamaruQa.renderInfo()` | drawCalls, triangles, geometries, textures, programs, softwareGl | viewport L2493-2502 |
| `__oamaruQa.compareDrawBudget({forwardM})` | Pixels changed and worst 16 x 16 block, drawn against full | viewport L2507-2528 |
| `node tools/visual/refshots.mjs` | 5 views, 960 x 600, two camera spots, chase, parked, Pre-Race. Now / limit: Thames 09:00 3,020 / 3,400 calls, 182,556 / 235,000 triangles (13:00 and 19:00 within 1%); rain 2,999 / 3,400, 190,672 / 243,000; harbour 1,344 / 1,550, 111,544 / 160,000. Programs 52, textures 106-119, +5%. Picture: 0.02% of pixels, 20 a block | `refshots.mjs` L24-30, L35-36; `budget-baseline.json` |
| `?fps=1`, `__oamaruQa.frameStats()` | Last 600 live frames: fps, interval p50/p95/p99, work p50/p95, share over 16.7 and 33.3 ms, verdict on p95 with 10% jitter | `src/sim/frameStats.ts` L10-28, L112; viewport L6370-6379 |

**Gaps**

1. No split of a frame. `work` is one number round the whole of `stepSimulation` (viewport L6370-6375): sim ticks, posing, tiers and render submit together; GPU time is not in it at all.
2. No cost per tick of traffic or Rapier inside the game; only Node and cloud figures.
3. No heavy view, race start, driver view or moving camera in the budget (C-146); `OVERHAUL.md` L105 lists a sixth, moving view that `refshots.mjs` L24-30 lacks.
4. `frameStats` cannot label, export or accumulate a run: 600 frames, cleared on pause and on a hidden tab (viewport L1127-1128, L6286).
5. No start-up or load-time figure, no bundle-size check, no JS heap figure; the geometry growth above has no probe.
6. No recorded input replay (C-043), so no identical drive on two builds, in the cloud or on the Mac.
7. The 0.5 ms tick limit is asserted on CI as a stand-in for the Mac mini (`scenes.mjs` L33-34).
8. Trial scenes stand the traffic in with a few lines (`scenes.mjs` L13). No QA scenario by id for the mill wall, a bollard (asked for at I L990), a crate, a parked car or a wet corner.
9. Not measured anywhere: mud, kerbs as solids, drawn walls against colliders (T L48, L307).
10. I found no test that forbids `Math.random` in `src/sim` (0 uses today, by search).

## 4. Where the papers disagree

| # | One says | The other says |
|---|---|---|
| 1 | T L324-325: viewport 6,773 lines, traffic about 7,270; I L346: 6,728 | Files today: 7,151 and 7,485 |
| 2 | T L125: `npm test` is seven suites; `tests/README.md`: about 2 s | `package.json` L11: 31 files; I L404: 4 to 9 min |
| 3 | `AGENTS.md` (title, `APP_VERSION`), `QA.md` L5: v1.9.4; `PLATFORM.md` L3: v1.9.0 | `package.json` L4: 1.9.5; `StartShieldModal.tsx` L7: v1.9.5 |
| 4 | T L182: POV 1 Wed 23 Dec, pending; T L183: POV 2 Sun 20 Dec, pending | I L109: C-126 re-dated Sat 26 Dec; I L89: C-127 re-dated 24 Dec. Neither run |
| 5 | T L144: PoC B, Sat 19 Dec, pending | qa `PENDING.md` L35: first half run 21 Dec, 10 of 10 defects, 0 of 3 false alarms |
| 6 | T L41: Rapier "goes in at `resolveTrafficContacts()`"; T L32: "contact engine (PoC A)"; T L326: hand-written impulses, plan "PoC A" | T L53: in since 24 Dec through `tickCarAndContacts()`; I L402 |
| 7 | T L54, L143: Rapier and Jolt compared, the loser deleted | T L143, L307: Jolt not run; the fallback stays (C-137) |
| 8 | T L38, L327: road geometry defined twice (`roadBands`) | I L347: C-094 fixed; `roadBands` has 0 hits in `oamaruWorld.ts` |
| 9 | T L60-64: quality tiers decided at start, one dust table and pool, in the present tense | I L380-381: C-119, C-120 planned; no tier or dust module in `src/sim/render/` |
| 10 | T L40: replays byte-identical, tested | T L299: Rapier resumed from a save is within 0.1 mm; frame rates agree within 1 cm (I L1265); C-043 open |
| 11 | T L303: U-051 does not reproduce against the colliders | playtest L59: 1.25 to 1.77 m in the mill wall on main |
| 12 | I L298: U-032 open, bollards have no collision | `terrain.ts` L307: "solid to the car" |
| 13 | `OVERHAUL.md` L96: ceiling 900 / 700 draw calls | `budget-baseline.json`: limit 3,400 |
| 14 | `QA.md` §7.2: 16 scenarios | `src/qa/scenarios/index.ts`: 33 |
| 15 | qa notes use C-140, C-141, C-145 to C-149, C-153 | None is in main's `ISSUES.md` or T |
| 16 | The brief's "P-2 dead stops" | qa `PENDING.md` L15: P-2 is now a snow row (the old P-2 became C-102); P-9 is used twice (L47, L77) |

## 5. What the Mac sessions can do tonight

- **Can:** open the published game and AI Studio's dev preview in the built-in browser, with `?qa=1` (qa `runs/2026-12-20-1516.md` L9); run console calls and scenarios; take screenshots and commit them to `qa` through Mac git by osascript (qa `PIPELINE.md` L56); pull, push and republish in AI Studio.
- **Published build:** live was 3256a7d this morning, without Rapier, the tyres or C-139, until the republish that opens the 21:16 run (qa `PLAN_TONIGHT.md` L5, L24). The cloud cannot reach it (`PIPELINE.md` L54).
- **Local dev build on the Mac:** no record of one being run; the Mac's Linux VM has no network (`PIPELINE.md` L56).
- **Pane:** hidden in scheduled runs unless that routine's chat is open in the desktop app: 1 to 4 fps, about 1-2 s of sim per 10-12 s of wall time, speech never starts (`PIPELINE.md` L55; qa `runs/2026-12-17-1516.md` L26). Hidden in every scheduled run from 16 to 23 Dec. T L19 names this as the source of the frame-rate limits seen.
- **Works with the pane hidden:** `stepSim`, `probeSkidPhysics`, `renderBreakdown`, `renderInfo`, `contactEngineNow` (`QA.md` §7.1). `frameStats` does not: it clears on a hidden tab.
- **Input:** the browser API gave key taps only; no held key, drags release at once, "a held lock is impossible" (qa `runs/2026-12-14-pm4.md`, Input note). Tonight's check 0D asks for a steering key held one second (`PLAN_TONIGHT.md` L37).
- **Saving JSON:** no route on record other than pasting console output into the run log.

## 6. Constraints easy to miss

| Constraint | Cite |
|---|---|
| One source per kind of data; a second definition is a bug | T L38 |
| Colliders derived from mesh data, never hand-typed; one car footprint | T L39; I L263 |
| Fixed 1/120 s tick, seeded RNG, no `Math.random` in `src/sim`, identical replays | T L40 |
| The sim touches neither DOM nor three.js; frames only decide how many ticks run (at most 12 a frame) | T L41; I L1265 |
| Presentation reads, never decides; `drawBudget.ts` is never read by the sim | T L42, L68 |
| The Model T's engine, gears, brakes and tyres stay ours under any contact engine | T L47, L286 |
| A tyre adds no energy; none gives more than grip x load; dry driving within the grip keeps main 6092e67's numbers | T L48 |
| People and animals keep the hand-written rules: solid, bouncing, no rag dolls; crashes heavy and slow, no flips at 25 mph | T L286; I L351, L402; `AGENTS.md` §3.4 |
| Water is a surface: the contact engine owns land contacts, never the harbour plunge | T L50 |
| Heights only from `getRenderedGroundHeight()`, never the drawn mesh | T L116 |
| Budget limits are never raised; measure with `renderBreakdown()` and leave something out | T L114; `budget-baseline.json` note |
| Hidden parts leave their render layer, not `visible`; per-frame instanced sets need `frustumCulled = false` | T L106, L110 |
| No town-wide bloom or heavy motion blur; shadow box follows the car | `AGENTS.md` §3.2 |
| Software-GL fallback, `Quality` setting, touch controls with 44 px targets, WASD and 3-pedal parity | `AGENTS.md` §3.5; `PLATFORM.md` §3 |
| "Verified" needs real input on a deployed build; "fixed on dev" never counts | T L135 |
| Update T in the same PR as any engine decision; keep version strings aligned | T L6; `AGENTS.md` §3.6 |
