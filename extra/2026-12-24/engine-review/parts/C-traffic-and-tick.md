# C. Traffic simulation, fixed tick, state/mesh split (C-092)

Read at main 300474e. Nothing was run (no node_modules). T = `src/sim/oamaruTraffic.ts`, V = `src/components/OamaruViewport.tsx`, CD = `src/sim/circuitDriving.ts`. READ = seen in code, DOC = stated in a doc, INFERRED = worked out, not measured.

## 1. How it works now

- **Frame** (V:6275-6370): `rawWallDt` is a `performance.now()` difference capped at 0.45 s; `frameDt = min(0.08, rawWallDt)` (V:6366); `elapsed += frameDt`. READ
- **Per frame, before the ticks:** race countdown on `rawWallDt` (V:4203); Arthur's lap chooses controls once from `traffic.getObstacles()` (V:4227); `traffic.beginFrame()`; the harbour shunter's boxes are read once (V:4386). READ
- **Ticks owed:** `floor(owed × 120)`, at most 12, the rest dropped (`fixedTicker.ts:27-35`). READ
- **Per tick** (V:4388-4418): `contactWorld.beginTick` → `stepVehiclePhysics` (Rapier moves the car inside it, `physics.ts:660`) → `railway.step` (V:4414) → people and animal contacts (`contactWorld.ts:130`) → `traffic.update(1/120, tickTime, …)` (V:4352). READ
- **`traffic.update`** (T:4123-6231, 2,109 lines) moves and poses every actor in one pass. There is no pose step: `update(0)` is the "re-pose" call (V:4421). READ
- **Drawing:** the car mesh takes `state.x/y/z` as the last tick left them (V:5204); actors were posed in the tick. No interpolation or extrapolation anywhere. READ

**File split (T: 7,485 lines, 587 `THREE.` uses).** Counts READ, split INFERRED:

| Region | Lines | `THREE.` | Content |
|---|---|---|---|
| 1-663 types | 663 | 76 | actor interfaces hold `THREE.Object3D` fields beside state |
| 664-4114 builder | 3,451 | 423 (364 `new`) | about 2,850 mesh building; about 600 state setup and logic (grid, standings, shoves) |
| 4123-6231 update | 2,109 | 83 (81 `MathUtils`) | 263 pose-write lines, 27 ground-height lines, 103 clock-driven animation lines; about 60% movement, 40% posing |
| 6232-7197 handlers, capture, queries | 966 | 0 | plain state |
| 7198-7485 grounding audit | 288 | 5 | raycaster, QA only |

About 2,750 lines are movement and state, about 4,000 mesh building and posing. 26 builder-level functions, 25 handle methods.

**Actors** (READ, spec tables): about 190 spectators (85 at blockades, 100 in clusters, 5 others; 102 solid), 31 walkers, 16 idle horses, 11 sheep, 6 dogs, 6 geese, 4 cats, 15 gulls, a beat constable, Finch, keeper, piper; 3 drays and the brewery dray, 3 rival cars, 3 parked cars, 2 cyclists. Race adds 5 animals, 5 casks, the marshal; pre-race night adds the kiwi. About 205 obstacles. `TrialMode` is `'pre-race' | 'race'` only. T never reads hour or weekday (0 matches): the same crowd at any time of day.

## 2. Faults, ranked

1. **No draw interpolation; uneven ticks per frame.** At 25 mph one tick is 9.3 cm. 50 Hz: ticks 2,2,3,2,3 (steps 18.6/27.9 cm, ideal 22.4); 72 Hz: 1,2,2; 100 Hz: 1,1,1,1,2; 144 Hz: one frozen frame in six. Position error up to 0.8 tick, 7.4 cm peak to peak: about 15-20 px for a kerbside object 5 m off at 1080p (INFERRED). 60 Hz is even only if every frame measures exactly 16.67 ms; `dt` is taken from `performance.now()` at callback start (V:6275), not the rAF timestamp, so 1-then-3 pairs occur (INFERRED).
2. **All posing runs per tick.** READ: 263 pose-write lines; about 200 `getRenderedGroundHeight` calls per tick (24,000/s; only the kiwi spawn and cask bounce need them for movement); 5-point grounding for 7 vehicles (T:1168-1235); mixer update and `updateMatrixWorld(true)` for the 2 skinned horses (T:4572, `skinnedFigure.ts:286-293`); lamp material writes per car (T:5175-5178); 15 gulls. At 30 fps three of four poses are never drawn.
3. **No simulation level of detail.** Every actor is stepped and posed every tick at any distance; the C-139 distance tiers are draw-only (`drawBudget.ts:5`). READ
4. **Per-tick allocation and repeated work.** `computeAiAvoidance` (T:4892-5000) builds `me`, `users`, a closure, a `Set`, 3 more closures and 11-19 `toFixed(3)` strings (CD:101-103) per mover (8 pre-race, 13 in race), and re-projects the brewery dray for each (T:4957): 12 redundant projections per tick. `roadBodies` (T:5640-5702): 24 objects and 8 closures per tick; `westStripFree` spreads four arrays (T:4891). Roughly 30,000-65,000 short-lived objects/s (INFERRED). Quadratic loops: walkers × (102 spectators + 30 walkers), about 4,000 pair tests per tick (T:4403-4427); sheep 11×11; separation 24×24; dogs, constable and piper scan the whole collider list. **The cost of a traffic tick is measured nowhere**; `FrameStats.push(intervalMs, workMs)` has no sim field.
5. **Slow motion starts at 12.5 fps, not 10.** The 0.08 s cap gives 9-10 ticks at most; `MAX_TICKS_PER_FRAME = 12` is never reached in play. Below 12.5 fps the game runs at 0.08 × fps of real speed (8 fps: 64%) while the countdown runs on wall time. Spiral: bounded by the cap, but frame time = render/(1 − 0.12·T) for a tick of T ms: 2 ms adds 32%, 4 ms adds 92%, 8.3 ms pins the game in slow motion. INFERRED
6. **C-138.** READ: `car-roadster` starts at lane −3.9, progress 38.2 (T:2128-2129); the player at lane −1.35, progress 44.6 (V:4158-4159). A lane counts as blocked below `clearLat × 0.94` = 3.9 m between centres (CD:66, 153), for two cars 1.76 m wide; the kerb limit 4.6 leaves 3.25 m; the other side carries the 60× crossing penalty (CD:137); the deadlock breaker is off when the blocker is the player (CD:163, 207). The rival creeps to 2.2 m and stands for good.
7. **C-087, one cause.** Arthur plans from `traffic.getObstacles()` only (V:4227); the 12 `ROAD_OBSTRUCTIONS` are not in that list and `arthurTour.ts` never reads them. Wool bale at (76, 0), radius 0.78; his lane −1.6 with half-width 0.95 overlaps it by 0.13 m: the "Harbour St x 75" contact (INFERRED). He also sees drays as 1.75 m circles (box: 3.05 m ahead, 2.15 behind) and plans once per frame on last frame's positions. The other two spots match no prop.
8. **Stale obstacle positions (TECHNICAL §6.3).** Lookahead reads `parkedCarFrenet` and `roadObsFrenet`, projected once at build (T:2111-2118); separation reads `parkedCarSpecs` and `ROAD_OBSTRUCTIONS` (T:5697-5701); the piper too (T:6111). Live data exists: a shoved parked car's `obs.x/z` (T:853-854) and `contactWorld.loosePropPoses()` (`rapierWorld.ts:508`).
9. **Determinism holes** (C-043). READ:
   - Capture omits walkers, spectators, dogs, sheep, cats, geese, constable, idle horses, kiwi, casks, `grudgeShoutCooldown`, `lowSpeedSec`, hit timers, piper velocity (T:559-591, 6380-6455). Uncaptured timers gate `simRng` draws (T:4263, 4345-4351, 5359), so the random stream diverges after a restore.
   - Captured values are rounded to 4 decimals (T:6383-6447).
   - The railway has no capture; restore calls `railway.reset()` (V:3510).
   - Traffic reads and writes `localStorage` (T:3302, 4318, 6340): one seed, different traffic by browser.
   - On frame or wall time: Arthur's controls (V:4227), countdown (V:4203), `badDrivingForTraffic` (V:4482-4486), passengers (V:4711), the hour fed to the railway (V:4045), harbour shunter (V:4386, 4493).
   - QA `stepTraffic` steps traffic at 0.05 s outside the ticker (V:2818); `stepArthur` runs physics with no contacts (V:2845-2850).
   - Gait phases sit in a module `WeakMap` (`gait.ts:75`).
   - None found: `Math.random` (0 in `src`), `Date.now` in the sim.
10. **State that lives in meshes** (blocks C-092). Keep-out reads and writes `group.position` and tests `g.visible` (T:4097-4112); obstacle yaw is walked from the scene graph (T:788-796, 6229); a shove's base line is read back from `root.position` (T:844-855); wheel and leg angles accumulate in `rotation` (T:5058, 5173, 4495); gait reads `group.scale.x` (T:4464, 4531).
11. **Small visible faults** (INFERRED): cyclist pedal phase is `elapsed × speed × 1.7` (T:5273), so the pedals whirl on any change of speed, worse the longer the session; a stopped vehicle still slides sideways to its target lane (CD:238-240).
12. **C-100** (audio, outside this subsystem). A queued warning loses protection 2.5 s after queueing (`audio.ts:78`, 1055) and the stale sweep ends it (`audio.ts:1280`); uncategorised interrupts rank 2 over off-road rank 1 (`audio.ts:67-76`). A voice that takes over 2.5 s to start is pre-empted as before. INFERRED

## 3. Proposed changes, ranked

| # | Change | Gain | Size, risk | Proof | Must not break |
|---|---|---|---|---|---|
| 1 | Measure: sim ms and ticks per frame in `FrameStats`; a QA readout splitting car, contacts, traffic | every later decision | S, none | numbers in pre-race and race at 30 and 60 fps | nothing |
| 2 | Interpolate car and camera between the last two ticks (ticker exposes `owed`; use the rAF timestamp) | even motion at 50/72/100/144 Hz | S-M; one tick (8 ms) of latency | per-frame step spread at 25 mph under 5% at 50 and 72 Hz | cockpit rig, recorder, QA `snapshot()` (state stays as ticked) |
| 3 | C-138: after about 3 s behind a stopped player, clear width from box half-widths (0.88 + 0.88 + 0.6 m) and let the breaker run (CD:66, 153, 207) | no rival parked for the whole race | S, low | `raceContacts` stalled player: no rival stopped over 6 s; a unit case in `circuitDriving.test` | following a slow moving player; the C-065 island strip |
| 4 | Live hazards: re-project parked cars from `obstacles[]` when shoved; pass loose-prop poses in as `roadHazards`; same list to Arthur and the piper | traffic steers round where things are; removes C-087's x 75 contact | S-M, medium | Node: knock a crate, a dray passes its new place and no longer swerves at the old; 60 s trace identical when nothing is hit | the built-in fallback |
| 5 | C-092 slices A-E below, posing once per frame | half the pose work at 60 fps, three quarters at 30; Node tests without a stub; actor interpolation | L in all | per slice, below | 60 s traces byte-identical |
| 6 | Avoidance without allocation: reused `users`, integer lane candidates, one brewery projection per tick; buckets for walkers | fewer GC pauses | M, low | allocation profile; identical traces | lane-choice numbers |
| 7 | Simulation level of detail: people and animals beyond about 120 m at 10 Hz | tick cost follows what is near | M, medium (the rate must be part of captured state) | change 1 numbers; `trafficFixedTick` at 30/60/144 | circuit entrants stay at full rate |
| 8 | Complete capture (people, animals, timers, railway) at full precision; storage out of traffic | C-043 replays | M | capture, restore, 60 s equals the uninterrupted run | old saves load |

**C-092 slices** (end state: `src/sim/traffic/*` without three.js; `render/trafficMeshes.ts` builds and poses):

- **A. Circuit vehicles** (L): drays, cars, cyclists, race animals, brewery dray, avoidance, separation, shoves, grid, standings, casks. About 900 lines of state and step move (update 4879-5300, 5391-5733; builder 819-843, 3847-4065); about 250 pose lines stay. Yaw and shove line come from state, not the scene graph. Held by the `raceContacts` replay and `trafficFixedTick`, plus the 11-entrant start run with `document` undefined.
- **B. People** (M): walkers, spectators (blockade open and closed positions as data), constable, keeper, keep-out over a state list. About 180 move, 220 pose. Held by `carKeepOut`, `pedestrianContact`, the C-123 walker test.
- **C. Animals** (M): horses, dogs, sheep, cats, geese. About 200 move, 225 pose.
- **D. Piper, kiwi, grudge** (S-M): about 170 move; persistence goes to the viewport. Held by `piperLanding`, the grudge test, a no-storage test.
- **E. Mesh module** (M): builder, pose and audit (about 4,500 lines) renamed; capture and restore (513 lines) move to the sim; the stub in `tests/trafficHarness.mjs:22-26` is deleted; CI fails on any three.js import under `src/sim/traffic/`.

## 4. Code and docs disagree

- TECHNICAL §2.4: Rapier "goes in at `resolveTrafficContacts()`"; it went in at `tickCarAndContacts()` (`contactWorld.ts:109`).
- §3: railway stepped "before the contacts and the traffic"; code steps it after the car's solve (V:4414).
- §2.3: "byte-identical … tested" holds for vehicle traces only (fault 9).
- §7: T "about 7,270 lines", viewport "6,773"; now 7,485 and 7,151.
- `fixedTicker.ts:10` and ISSUES C-092 give 12 ticks, 0.1 s; play is capped at 0.08 s.
- T:600 "never on frame time"; V:2818 does.
- AGENTS §3.1 and MOOD: street life follows hour and calendar; traffic reads neither.
- C-092 acceptance "no DOM shim": the harness still stubs `document`.
- `arthurTour.ts:1` imports three.js; §2.4 names only T.

## 5. Only the owner's Mac can tell

- Display refresh rate, and the histogram of ticks per frame over 60 s of driving (all 2 at 60 Hz, or 1/3 pairs: fault 1).
- Sim ms per frame, split car / contacts / traffic (change 1): the race grid at the start, Thames St pre-race, and with CPU throttled 4×.
- Minor GC pauses in a 60 s race recording (Chrome Performance): count and longest.
- Cockpit view at 25 mph along the Harbour St kerb: judder or none, before and after change 2.
- C-138 with real keys: stay on the grid 20 s, note which rivals stand.
- Arthur's lap at 30 and 60 fps: `contactLog` entries near x 75.
