# A. Crash / contact path (main 300474e)

Marks: READ = seen in code (file:line), DOC = stated in a doc, INFERRED = reasoned, not run (no node_modules).

## 1. How it works now

1. Frame to ticks: `fixedTicker.ts:25-39` runs whole 1/120 s ticks, at most 12 a frame; no remainder is handed to the renderer (READ).
2. Each tick `OamaruViewport.tsx:4388-4418` calls `tickCarAndContacts` (`contactWorld.ts:109-131`): `beginTick` stores the obstacle list, then `stepVehiclePhysics`.
3. The driving model sets the tick's speeds: `physics.ts:636-637` (vx, vz), yaw and yawRate from `solveTyres` (`physics.ts:580-602`).
4. Step 8 (`physics.ts:658-664`) hands position to `moveCar` (`rapierWorld.ts:369-499`). The car is a dynamic body locked to x, z and yaw, gravity 0, CCD plus 0.4 m soft CCD (`:159-167`). Every tick it is teleported to the state and given the model's speeds (`:376-379`); non-living obstacles within 14 m are placed the same way (`:383-411`); one `world.step()` with 8 iterations (`:150`, `:413`); position, yaw and speeds are read back (`:416-426`).
5. Visible effects: `state.impactStrength` from the speed change (`rapierWorld.ts:427,469`) feeds the scold line and traffic alarm (`OamaruViewport.tsx:4468-4480`), the passenger "bump" line (`:4946`) and Arthur's tip timer (`:4707`). A `StaticHit` (`rapierWorld.ts:458-463`) feeds the QA static log (`physics.ts:780-784`, `OamaruViewport.tsx:4438-4449`). Struck vehicles get a `Shove`, folded into their line by `settleShove` (`oamaruTraffic.ts:819-840`) and drawn by `applyShove` (`:844-856`). Loose props are full 3D bodies drawn from `loosePropPoses()` (`OamaruViewport.tsx:4489`, `render/loosePropMeshes.ts:39-51`).
6. After the solve, people and animals move the car by the old rules (`contactWorld.ts:130`, `trafficContacts.ts:88-112`).

## 2. Faults, ranked by what the player notices

**F1. A car touching a wall can be held at 0 mph with no record.** `physics.ts:787-794` zeroes vx and vz whenever a fixed solid was touched and speed is under 0.14 m/s. One tick of full throttle adds about 0.03 m/s, so speed can never build while any wall impulse exists. `touched` is any impulse above 0, no threshold (`rapierWorld.ts:448,458`). The record needs 0.05 m/s lost in one tick (`physics.ts:780`), so none is written. INFERRED triggers: tail swinging into the wall when steering away (the car turns about its middle), cross-wind (`physics.ts:528`), leftover overlap being pushed out. Same clamp on the built-in path. This fits C-102 "stuck under throttle for 20 s".

**F2. A standing person stops the car like a wall.** Every tick of overlap removes (1 + 0.9) x 0.3 = 57% of the closing speed, then x 0.88 above 1.2 m/s (`trafficContacts.ts:97-105`). The numbers date from per-frame use and now run at 120 Hz. From rest, `softContactCarPush` returns 0 (`pedestrianContact.ts:83-91`): INFERRED terminal speed about 0.03 m/s, the car creeps through the figure. The contact log gets one row per tick per obstacle and holds 400 (`OamaruViewport.tsx:4390-4403`): 3.3 s of history, so the first hit is gone when someone looks.

**F3. Drawn walls outside their colliders (U-051).** Buildings come from a table local to `oamaruWorld.ts:2502-2934` (36 entries; wall box `:3124`); colliders are 10 hand-typed blocks (`terrain.ts:335-347`). Comparing the two by arithmetic (READ numbers, computed inline):
- Steam Flour Mill: wall spans z -137 to -111, collider z -136 to -112. **1.0 m of north and south wall has no collider.** The 14 Dec sighting was "near the Steam Flour Mill" (ISSUES.md:340).
- Six faces flush (0.0 m margin), so foundation (+0.07 m, `:3099`), sills and returns stand outside: Loan & Mercantile west (x -12) and Iron Foundry west (x -12), both beside the Tyne North blockade (the "red barrier and barrel" corner); Opera House front (x -114); Bank of NSW, Bank of NZ, Star & Garter north (z -58).
- Elsewhere the collider stands 0.5 to 4 m in front of the wall (invisible wall; Courthouse 2 m, mill front 4 m).
No wall audit exists: `src/qa/carIntrusionAudit.ts` compares meshes with the car, not with colliders; `tests/shopfronts.test.mjs:53` covers the Thames shops only.

**F4. Jam sinks (114 / 54 / 23.5 mm, DOC §6.3).** Causes in code: (a) trains and tethered horses carry no shove, so they are kinematic bodies that cannot yield (`rapierWorld.ts:318,324`; `oamaruTraffic.ts:6232-6234`); (b) a rival's own speed is re-imposed every tick (`:402-409`), a pusher with no force limit; (c) one solve per tick, default contact softness (only `numSolverIterations` and `timestep` are set, `:150,371`). INFERRED from Rapier defaults (30 Hz, damping 5): overlap decays with a 0.05 s constant, which matches "13 ticks". (d) The train only backs off after 3 ticks over 20 mm (`railway.ts:230,336-340`). (e) The person push (F2) moves the car after the solve with no wall check (`trafficContacts.ts:90-92`): up to 0.36 x depth a tick into a wall (cyclist 0.58).

**F5. A crash has almost no body.** Present: yaw kick (7 degrees in the rival trial, DOC), rival pushed and turned, props thrown, voices. Missing (READ): any impact sound for wall, vehicle or prop (`audio.ts` one-shots: barrel thump and bagpipe only); camera response (only skid shake, `OamaruViewport.tsx:1731-1738`); pitch or roll on impact (`physics.ts:848-855` uses terrain, acceleration, cornering only); damage (`carStatusExtras.damage` is 0 and never written, `:1192`). The yaw kick is steered out at up to 8.5 rad/s2 (`physics.ts:585`). `StaticHit` carries a label and speed lost, no normal, point or impulse (`contactWorld.ts:23-27`), so nothing downstream can place a sound or a dent. Small bug: `playBarrelThump(spatialHints.barrelPan)` passes pan as loudness (`OamaruViewport.tsx:4603` vs `audio.ts:2105`).

**F6. Harbour shunter is per frame, not per tick.** `getTrainObstacles(frameDt)` is read once a frame (`OamaruViewport.tsx:4385`); speed is last frame's travel over this frame's dt (`oamaruWorld.ts:4917-4918`). The body is put back on the same spot each tick and jumps at the frame edge: INFERRED 4 to 8 cm steps at 60 to 30 fps, and crashes with it depend on frame rate.

**F7. "Wool bale stop at x 73.5" is the built-in rules.** Bale at x 76, declared radius 0.78 (`terrain.ts:233`), car nose 1.74: 76 - 0.78 - 1.74 = 73.48. The drawn bales reach about 0.45 m (`looseProps.ts:37-43`), so the stop is 0.3 m short of them. Under Rapier that circle is skipped (`rapierWorld.ts:232`). So that run was on the fallback; nothing on screen says which engine runs (only `__oamaruQa.contactEngineNow()`, `:2458`; failure is a console warning, `:1113`).

**F8. Known limits, confirmed.**
- Kerbs: no kerb collider exists (`terrain.ts:335-384`); the car's body is plan-only; props see kerbs as 1 m ramps (`rapierWorld.ts:259-272`).
- Traffic avoids a prop's first position: tables built once (`oamaruTraffic.ts:2115,5700,6111`); 12 props.
- Parked car pushed at 9 mph (DOC): its brake is 4.5 m/s2 taken off the shove after the solve (`rapierWorld.ts:53,541-549`), about what the Model T's rear grip can deliver. INFERRED: near balance, not a bug in the solve.
- World paused: countdown (`physics.ts:658`) and harbour (`physics.ts:270-273`) skip `moveCar`, the only `world.step()`; props hang, shoves freeze.
- Other speed zeroing without a contact row: brake and neutral snaps (`physics.ts:558-563`), grid hold (`:629-634`), Arthur's tour (`arthurTour.ts:506,553,1056`).

**F9. Cost.** DOC: 0.06 to 0.13 ms a tick, under 0.5 ms at p99 (CI runner). Bodies: car (3 colliders), 4 edge boxes, 16 prop bodies (32 colliders), vehicles within 14 m. Static: every wall (31 in Race) and every post in town inserted at once, not windowed, rebuilt in full on mode change (`rapierWorld.ts:213-237`); the post count is only known at run time. Per-tick garbage: a Set and three closures (`:434-435`), vector objects per placement and read, 16 prop reads even asleep (`:493-497`), the hooks object (`OamaruViewport.tsx:4389-4418`). Not a frame-rate risk on these numbers.

## 3. Proposed changes, ranked

| # | Change | Player gains | Size | Risk | Proof | Must not break |
|---|---|---|---|---|---|---|
| 1 | Replace the 0.14 clamp with "cancel only speed into the wall"; `touched` needs an impulse floor | no unexplained standstill | S | chatter at rest | scenes: side on a wall, wheel turned away, full throttle moves 1 m in 2 s; cross-wind into a wall | parked-at-wall stillness |
| 2 | Person contact: per-second constants, one log row per contact episode, wall check after the push | no wall-like people; usable log | S | U-054 regress | `pedestrianContact.test.mjs` plus "from rest" and "23 mph" cases at 60 and 120 Hz | people never push the car |
| 3 | Wall audit: export the building table; Node test "every wall inside a collider, margin 0.1 m"; `__oamaruQa.wallColliderAudit()` from `measureChildFootprints`; fix the mill and six flush faces | closes or narrows U-051 | S | none | audit list empty | shopfront slots |
| 4 | Jams: pusher's own speed capped by what the car can move when the car touches a fixed solid; train set back the same tick; then try stiffer contacts | no visible sink | S-M | rivals stall | the three DOC misses under 20 mm, limits unchanged | "no rival stopped by ramming" |
| 5 | Crash record per tick (what, normal, point, impulse) from `moveCar`; feed impact sound by material, short cockpit jolt, pitch/roll kick, damage count | crashes read as accidents | M | overdone shake (guardrail: restraint) | smoke asserts sound event and roll peak per trial scene | people not rag dolls |
| 6 | Shunter pose per tick | same crash at any frame rate | S | none | trial scene at 30/60/144 fps identical | U-059 |
| 7 | Engine id in the `?fps=1` overlay | the Mac trial is known to be on Rapier | S | none | screenshot | - |
| 8 | C-137 deletion (after 7 and the Mac trial) | one rule set | M | below | suite green | below |

**C-137, what goes:** `physics.ts` `scrubSolidHit` 105-129, the no-mover move 661-664, `meetStaticSolids` and its notes 676-770, 776-778 (about 125 lines, 4 imports); `trafficContacts.ts` solid branch 61-87 and the `only` switch; `contactWorld.ts` no-world branch 117-121; `loadContactWorld.ts` URL switch; `dropContactWorld` (`OamaruViewport.tsx:1114-1119`); `setShovable(false)`; `tools/contactTrial` "today" columns; `tests/trafficContacts.test.mjs`.
**Stays:** people and animals rules, `carFootprint.ts`, `pedestrianContact.ts`, the post grid (`passengers.ts:13`, `oamaruTraffic.ts:4081`), `MODEL_T_HULL_CIRCLES` while `arthurTour.ts:341` uses it.
**Risks:** (1) eight Node files step the car with no mover (sim, memorial, wharfHead, carKeepOut, harbourPlunge, physicsNoStorage, trafficContacts, trafficFixedTick): walls vanish there unless each loads Rapier. (2) `raceContacts.test.mjs:34-35,84` measures rivals against the built-in run: freeze those numbers first. (3) No fallback while 834 KB loads: hold Launch on `contactWorldReady` (`:1105`). (4) A mid-drive failure has no landing. (5) Replay: same-crash traces stay identical (`contactWorld.test.mjs:87`); resume stays "within 0.1 mm" because `capture()` (`rapierWorld.ts:524-527`) omits vehicle bodies' `yawAfter`/`touching` and Rapier's cached contacts.

## 4. Code against docs

- §6.3 "one solve ... together": people and animals move the car after it (`contactWorld.ts:130`).
- §3 "railway stepped before the contacts": it steps after `moveCar` (`OamaruViewport.tsx:4412-4415`); the shunter is per frame (F6).
- §3 lists U-054, U-055 under hand-written impulses to be replaced; those rules stay by design.
- `terrain.ts:703` "first 12 colliders are building compounds": 10 are; 11 and 12 are seawalls.
- `rapierWorld.ts:41` "every number the crashes are tuned by": `HUB_R`, `NOSE`, damping 0.15/0.8 (`:290`), 0.35/3.1 (`:469`) sit outside `CRASH`.
- `carFootprint.ts:1` "one plan shape": Arthur's tour uses three circles, Rapier props meet a separate hull (`rapierWorld.ts:79`).
- §7 line counts: 6,773 and 7,270; now 7,151 and 7,485.

## 5. Only on the Mac

1. `__oamaruQa.contactEngineNow()` on the published build, before any judgement.
2. `?fps=1`: frame time p50/p99 in a race start with 11 cars and during a ram; share taken by ticks; ticks per frame.
3. `__oamaruQa.propColliders().total` and the hitch on Pre-Race to Race (full static rebuild).
4. Feel, one each at 10 and 20 mph: crate, churns, parked car, rival's side, wall at 30 degrees. Note: does it read as a crash with sound off and on; does the car hang on the wall when steering away (F1).
5. Drive the mill's north and south walls and the Tyne/Harbour corner on the footpath in Race mode (F3) with `staticContactLog()` open; screenshot any overlap.
6. Uneven frame pacing: car and prop judder at 40 to 50 fps (no interpolation between ticks).
