# Oamaru 1914: engine plan, physics and drawing

Groundwork for the engine pass Gilles announced on 15 Dec 2026 ("some strong Claude Fable pass ... to improve the 3D and physic engines (crashes etc)").
Written 24 Dec 2026, evening NZ. **Code read: `main` at `300474e`** (merge of pull request 86, 15:30 NZ). Notes read: branch `qa` at `17e7239`.

How it was made: six reviewers read one subsystem each; their full reports, with file and line for every claim, are in `parts/` beside this file (A crash path, B car and tyres, C traffic and tick, D renderer and frame loop, E scene content, F ledger and tools). This file is the ranking and the plan. I re-read the code behind the claims the ranking rests on.

What this is not: nothing here was run in a browser, and **no number in it comes from the Mac**. Evidence is marked:

- **[code]** seen in the code at `300474e`
- **[run]** run outside the repo on an unmodified copy of `src/sim` (built-in crash rules, not Rapier), or a small script of mine
- **[doc]** stated in `docs/TECHNICAL.md`, `ISSUES.md` or a `qa` run note (cloud runs, software drawing)
- **[worked out]** arithmetic from the code, not measured

Work still open tonight that changes numbers below (draft pull request 85, the day's joined branch, head `16c48b6`): the flour mill's collider is built from the drawn building; every material gets the harbour mist when made; street people and carts are redrawn, which in the cloud playtest took the Thames St reference view from 3,020 to 1,479 draw calls. **Measure again on whatever `main` is when the pass starts.**

---

## 0. The short version

**The 60/30 target has not been checked on the Mac since 15 Dec.** The two readings on record (61 and about 55 frames a second, 14 Dec) are older than the visual overhaul, the generated figures, the 120-a-second traffic, Rapier, the tyres and the drawing budget [doc, F §2]. Every drawing change below is ranked without knowing whether his Mac is held back by the number of draw calls or by the number of pixels. The first drawing pull request exists to settle that.

Physics, top three:

1. **Walls stand where they are drawn.** The car can still go 1.25 to 1.77 m into the flour mill's wall with Rapier on [doc, playtest]; the cause is that buildings come from one table and their solids from ten hand-typed boxes [code]. One test for all 36 buildings, then fix what it lists.
2. **No more silent standstill, and people stop being walls.** A car touching any wall below 0.3 mph is set to zero every tick, with no record [code]; a standing person takes 57% of the car's closing speed every tick [code].
3. **A crash you can see and hear.** Today a hit on a wall, vehicle or prop makes no sound, moves no camera, rocks no body and counts no damage [code].

Drawing, top three:

1. **A frame probe**, so one evening on the Mac says where the time goes (simulation, posing, draw submission, interface, graphics card).
2. **Even motion.** At a 60 Hz display, half of all frames advance the car by one or three ticks, not two: steps of 9, 19 and 28 cm at 25 mph where every step should be 19 [run].
3. **Pose figures once a frame, not once a tick.** About 230 figures and every vehicle are posed 2 times a frame at 60, 4 times at 30 [code]; a slow frame makes the next one slower.

---

# Part A. Physics

## A1. How it works now

Data path of one frame, input to picture:

```
keys / touch (App.tsx:365-408)            steer is -1/0/+1, throttle and brake 0 or 1; only the touch arc is analogue;
  -> controlsRef                          gamepad driving bindings exist in controlSchemes.ts and no code reads them
frame (OamaruViewport.tsx:6275-6370)      frameDt = min(0.08 s, time since the last callback, from performance.now())
  -> fixedTicker.advance()                whole ticks of 1/120 s; the remainder is kept, never shown to the drawing
  per tick (OamaruViewport.tsx:4388-4418)
    contactWorld.beginTick(obstacles)     vehicles, casks, trains near the car
    stepVehiclePhysics (physics.ts:257)
      engine, gears, brakes               thrust; rear-only brake; rear lock test
      7 ground samples                    grip per axle = mean of its two wheels; load shifts front/rear only
      solveTyres (tyres.ts)               one rule for both axles: at most grip x load, shared with drive and brake
      mover.moveCar (rapierWorld.ts:369)  car = body locked to x, z, yaw; teleported to the state, given our speeds,
                                          one world.step() with 8 iterations, position and speeds read back
      water -> harbourPlunge.ts           the contact world does not step while the car is in the harbour
      body height, pitch, roll            one spring for height; pitch and roll rate-limited towards the ground angle
    railway.step                          after the car's solve (TECHNICAL §3 says before)
    people and animals                    trafficContacts.ts, the hand-written rules, after the solve
    traffic.update(1/120)                 moves AND poses every actor (oamaruTraffic.ts:4123-6231)
  drawing (OamaruViewport.tsx:5204)       the car mesh takes the last tick's state as it is: no blending
```

What a crash produces today: `state.impactStrength` (from the speed change) feeds a scolding line, the traffic alarm and a passenger remark; a `StaticHit` (label and speed lost, no direction, no point, no impulse) feeds a QA log; a struck vehicle gets a `Shove` its driver absorbs; loose props are full bodies drawn from `loosePropPoses()` [code, A §1].

Size of the car model [run, B §1]: 580 kg, constant (passengers weigh nothing); wheelbase 2.54 m; 20.4 hp; top speed 46.4 mph on macadam, 42.6 on gravel; 0 to 20 mph in 3.0 s on macadam; stop from 20 mph in 14.8 m dry, 18.1 m on gravel. Cost: 4.6 microseconds a tick on a road. Rapier: 0.06 to 0.13 ms a tick on GitHub's runner [doc].

## A2. Ranked changes

Size: S under a day, M one to two days, L more. Rank is by what the player gets, then by what later rows depend on.

| # | Change | Fault today, with its size | What the player gains | Size, risk | Proof | Must not break |
|---|---|---|---|---|---|---|
| 1 | **Walls from the buildings** (U-051, U-024, C-147) | Buildings: a 36-row table local to `oamaruWorld.ts:2502-2934`. Solids: 10 hand-typed boxes, `terrain.ts:335-347`. Mill: drawn wall z -137 to -111, solid -136 to -112, so 1.0 m of north and south wall has nothing behind it [worked out, A F3]; playtest seed 2 ended 1.25 to 1.77 m inside it [doc]. Six faces have 0.0 m margin, so plinths and sills stand outside. Elsewhere the solid stands 0.5 to 4 m in front of the wall (Courthouse 2 m, mill front 4 m). Bank of NSW steps 1.49 m past their solid. Rule 2 of TECHNICAL ("colliders are derived, never hand-typed") is not met for buildings | The car stops at the stone it sees, everywhere | S for the test and the faces that fail; M to derive every block | New Node test: every drawn wall outline lies inside a solid, margin 0.10 m: list empty. Report list: solids more than 0.5 m in front of a wall. Playtest T3c seed 2 stays out | Shopfront slots; the demo lap's contacts do not rise; blockades by mode; 58 trial scenes and 240 seeded approaches stay in their limits |
| 2 | **No silent standstill** (C-102 family) | `physics.ts:787-794`: touching a fixed solid at under 0.14 m/s zeroes the speed each tick. One tick of full throttle adds about 0.03 m/s, so speed cannot build while any wall impulse exists; "touched" is any impulse above 0 (`rapierWorld.ts:448`); a record needs 0.05 m/s lost in one tick, so none is written [code]. Fits "stood against a street post at (86, -8.6), got off on the second attempt" [doc] | A car against a wall drives off when steered away | S; risk: chatter when parked on a wall | Two new trial scenes written first: side on a wall, wheel turned away, full throttle: 1 m in 2 s; parked against a wall in a cross-wind: under 0.02 m/s for 5 s | Stillness when parked at a wall; C-102 smoke step |
| 3 | **People are not walls** (U-054, U-055 area) | `trafficContacts.ts:97-105`: each tick of overlap takes (1 + 0.9) x 0.3 = 57% of closing speed, then x 0.88 above 1.2 m/s; numbers from per-frame days, now applied 120 times a second. From rest the push is 0, so the car creeps through a figure at about 0.03 m/s [worked out]. The push moves the car after the solve with no wall check: up to 0.36 x depth a tick into a wall. The contact log takes one row a tick and holds 400: 3.3 s, so the first hit is gone | A bumped person gives way like a person; the log keeps the hit | S; risk: U-054 comes back | `pedestrianContact.test.mjs` plus: from rest, at 5, 15 and 23 mph; sideways car speed stays under 0.3 m/s; no overlap with a wall after a push | People and animals stay solid, never rag dolls (AGENTS §3.4) |
| 4 | **A crash you can see and hear** | No impact sound for wall, vehicle or prop (`audio.ts` one-shots: barrel thump and bagpipe only); no camera response; pitch and roll ignore a hit (`physics.ts:848-855`); `carStatusExtras.damage` is never written; `StaticHit` has no normal, point or impulse, so nothing downstream can place a sound or a dent. Bug: `playBarrelThump(spatialHints.barrelPan)` passes pan as loudness (`OamaruViewport.tsx:4603`) | Crashes read as accidents: Gilles's stated purpose for Rapier | M; risk: overdone shake against the restraint rule | Node: impulse in the record equals mass x speed change within 2%; same crash twice, same record. Smoke: each of the five pictured trial crashes logs an impact sound with its material and a roll or pitch peak inside limits set before the first run | No rag dolls; replays; `engineVoice` levels; pipes cut-off; varied lines for any new remark |
| 5 | **Wheels on the ground** | Roll from the ground has the opposite sign to roll from cornering (`physics.ts:849` against `:852`); parked across the 12.9% Quay Road grade the downhill tyres are 141 mm in the air and the uphill 151 mm in the ground; with the sign turned, 11 mm all round. Front hubs float 103 to 108 mm on a 13% climb (slope counted twice, `OamaruViewport.tsx:5217`) [run, B F2-F3]. No test reads roll | The car sits on its wheels on every slope and kerb | S; low | New invariant "every tyre meets the drawn ground": within 20 mm along and across 12.9%, astride a kerb, on the flat. One orbit picture before and after | Outward lean in bends; camera roll (`:1632-1634`) |
| 6 | **Jams** | Train jam 114 mm for 13 ticks, rival against the hut 54 mm for 12, parked car crushed 23.5 mm (limit 20) [doc]. Causes [code]: trains and tethered horses cannot yield; a rival's own speed is re-imposed every tick with no force limit (`rapierWorld.ts:402-409`); one solve a tick at default contact softness; the train backs off only after 3 ticks over 20 mm | No visible sink in a jam | S to M; risk: rivals stall | The three recorded misses under 20 mm with limits unchanged | "No rival is stopped by a ramming" (`raceContacts.test.mjs`) |
| 7 | **Harbour shunter on the tick** | Its boxes are read once a frame and its speed is last frame's travel over this frame's time (`OamaruViewport.tsx:4385`, `oamaruWorld.ts:4917`); the body jumps 4 to 8 cm at the frame edge [worked out] | The same crash at any frame rate | S; low | A trial scene at 30, 60 and 144 frames: identical | U-059 |
| 8 | **Keys that drive, not switch** | S held through a stop becomes reverse with no pause: from 20 mph, 3 s later -14.5 mph. Every brake press locks the rear wheels (3,450 N asked, lock near 1,485 N on dry macadam); braking at 0.4 stops shorter than at 1 (gravel 15.0 m against 18.1). A held steer key is past the grip from 12 mph on macadam, 10 on gravel [run, B F4-F6] | No surprise reverse; braking and steering stay inside the grip unless pushed | S for reverse; M for the ramps, which change a feel he has approved | "S never adds speed to a moving car"; "a tap of S at 20 mph does not lock"; "A held at 25 mph shows no slide for 0.3 s" | The dry numbers of `tests/tyreGrip.test.mjs`; Arthur's lap |
| 9 | **A gearbox with a character** | No engine braking: Quay Road descent ends at 24.4 mph in neutral, 26.0 in HIGH, 26.3 in LOW. No stall: the rule needs 220 rpm, the floor is 345. The 12.9% gravel climb is taken in HIGH, gaining speed to 30.8 mph. 0 to 20 mph in 3.0 s [run, B F7]. `IDEAS.md:55` lists engine braking as done | Low gear matters; hills are work: "a 1914 Ford" | M; risk: rivals' pace, Arthur's lap, the engine voice | "Closed throttle in gear slows more than neutral"; "HIGH from rest stalls"; "13% in HIGH loses speed"; top speed stays 40 to 45 mph | `engineVoice` ranges; cooling; the lesson |
| 10 | **A road that is felt** | The physics skips the 18 potholes (`terrain.ts:1012`): 0.3 mm of body movement, no pull. Roughness is one sine, 1.09 m long, on every surface, and reaches neither grip nor speed. Gravel is macadam at 0.71 x grip, uniform. A 144 mm kerb square on at 25 mph costs 0.3 mph [run, B F8] | Gravel and holes felt: "on gravel" | M; risk: the no-energy-gain test | "A pothole is felt": drop over 30 mm, pull over 0.02 rad, 0.2 to 1 mph lost, the same every run | C-014 (no speed gained in a slide) |
| 11 | **Slope across the road; brake that holds** | No sideways slope force (stated in TECHNICAL): up to 5% on roads, 284 N. Hand brake creeps 0.71 m in 10 s on 13% | Camber and hill starts | S; low | "Parked across 13% with the brake stays; coasting across 5% drifts downhill" | No-gain test |
| 12 | **Traffic sees where things are now** (C-087, TECHNICAL §6.3 limit) | Lookahead uses positions projected once at build (`oamaruTraffic.ts:2111-2118`); Arthur plans from a list without the 12 road obstructions, and his lane overlaps the wool bale by 0.13 m: the "x 75" contact [worked out, C F7-F8] | Carts steer round the crate where it lies; a cleaner demo lap | S to M; medium | Node: knock a crate, a dray passes its new place and no longer swerves at the old; 60 s trace identical when nothing is hit | The built-in fallback until C-137 |
| 13 | **C-138**, rival behind a stalled player | A lane counts as blocked under 3.9 m between centres for two cars 1.76 m wide; the kerb leaves 3.25 m; the deadlock breaker is off when the blocker is the player (`circuitDriving.ts:66, 153, 163, 207`). Stood 44 of 45 s [doc] | No rival parked for the whole race | S; low | Stalled-player race: no rival stopped over 6 s | Following a slow moving player; the memorial island |
| 14 | **C-137**, delete the hand-written crash rules | About 125 lines in `physics.ts`, the solid branch of `trafficContacts.ts`, the switch | One rule set | M | Suite green after the three guards below | See below |
| 15 | **Sprung body, load left and right** | Pitch and roll are rate-limited, capped at 3.4 and 5.2 degrees, no rebound; load never moves left or right; no wheel lift | A body that rocks on its springs | M to L; medium | "One overshoot, settled in 1.5 s"; no axle over its grip, per wheel | Energy tests |
| 16 | **Full capture** (C-043) | Capture omits walkers, spectators, animals, several timers and the railway; values rounded to 4 decimals; traffic reads `localStorage` [code, C F9] | Recorded drives that replay: the tool the Mac trials lack | M | Capture, restore, 60 s equals the uninterrupted run | Old saves load |
| 17 | **Turn about the rear axle** | At 4 mph on full lock the rear axle slides 0.547 m/s (17 degrees) while the model shows no slip; the tail swings 0.30 m outside the car's side [run] | Nose leads, tail follows | L; high: it moves the dry-number table, the no-gain proof, 58 trial scenes and Arthur's line | "Rear tyres do not slide in any turn within the grip" | Do it last |

**C-137 needs three guards first** [code, A §3]: (1) eight Node test files step the car with no contact world (`sim`, `memorial`, `wharfHead`, `carKeepOut`, `harbourPlunge`, `physicsNoStorage`, `trafficContacts`, `trafficFixedTick`): walls vanish there unless each loads Rapier; (2) `raceContacts.test.mjs` measures rivals against the built-in run: freeze those numbers as constants; (3) there is no fallback while the 834 KB loads: hold the Launch button on the world being ready. Also: nothing on screen says which engine is running, so a Mac trial cannot know it tested Rapier; put the engine's name in the `?fps=1` readout before the trial. The wool bale "stop at x 73.5" matches the built-in rules exactly (76 - 0.78 - 1.74 = 73.48) [worked out], so that run was on the fallback.

Not ranked, because the owner deferred it: C-055 (top speed). Note the ledger row says "tuned near 20 mph"; the model as merged reaches 46.4 mph on macadam [run]. The row is out of date.

## A3. What only the Mac can judge

Feel, with real held keys. The browser tool of the scheduled Mac runs gives key taps only [doc, F §5], so this list is for Gilles, or for a session that can hold a key:

1. First: `__oamaruQa.contactEngineNow()` must answer `rapier`.
2. One crash each at 10 and 20 mph: crate, milk churns, parked car, a rival's side, a wall at about 30 degrees. With sound on, then off: does it read as a crash? Does the car hang on the wall when steered away (row 2)?
3. Park across Quay Road near z 93, then with two wheels on a kerb, orbit view: which way does the body lean, which tyres float (row 5)?
4. Hold S through a stop on the flat; hold S on the Wanbrow climb after rolling back (row 8).
5. Hold A, then D, at 15, 25 and 35 mph on Thames St and on the summit gravel: is the scrub sound constant, is the turn enough (row 8)?
6. W from rest: is 0 to 20 mph in 3 s a 1914 Ford? Authentic mode: pull away in HIGH; descend Quay Road in LOW with the throttle closed (row 9).
7. Gravel against macadam at 25 mph, sound off: can he tell them apart (row 10)?
8. Race: stay on the grid 20 s; which rivals stand (row 13)?

## A4. First three physics pull requests

Each: limits and new tests are committed before the change, as the contact trial did; `docs/TECHNICAL.md` and the `ISSUES.md` rows change in the same pull request; take the next free issue number from `main` on the day (C-156 is used twice on open branches).

### PH-1. Walls stand where they are drawn (rows 1; closes or narrows U-051, U-024, C-147)

- **Start from:** `main` after pull request 85 is merged or closed. 85 already builds the mill's solid from the drawn building and its playtest compared every drawn mesh with the solids; reuse both, do not write a second audit.
- **Change:**
  1. Move the 36 building rows out of `oamaruWorld.ts:2502-2934` into `src/sim/buildingTable.ts` (no three.js), with `buildingWallRects()`: the plan outline of each drawn wall, plinth included (+0.07 m, `oamaruWorld.ts:3099`), turned by `facing` as `:2936-2948` does. `oamaruWorld.ts` imports the table; pictures must not change.
  2. `tests/wallColliders.test.mjs`: (a) every wall outline lies inside the union of the static solids grown by 0.10 m: must be empty; (b) every stretch where a solid stands more than 0.5 m in front of a wall, on ground the car can reach: printed as a table, not failing yet.
  3. Fix every row of (a): the mill (if 85 did not), Loan & Mercantile west and Iron Foundry west (x -12), Opera House front (x -114), Bank of NSW, Bank of NZ and Star & Garter north (z -58). Where a block is one terrace, its solid becomes the bounds of its buildings' outlines, computed, not typed.
  4. `__oamaruQa.wallColliderAudit()`: the same comparison on the built world's meshes (steps, sills, door leaves), for what the table cannot see.
- **Done when:** (a) is empty; the 58 scenes and 240 seeded approaches of `tools/contactTrial` are inside their unchanged limits; playtest T3c seed 2 stays out of the mill; reference shots unchanged.
- **Must not break:** shopfront slots (`tests/shopfronts.test.mjs`); contacts on the demo lap do not rise; blockades by mode; `carKeepOut`.
- **Out of scope:** removing the invisible walls of list (b). That opens ground with no art on it and is a town decision; the list goes into the ledger with its sizes.
- **Size:** S to M. Files: `oamaruWorld.ts`, `terrain.ts`, new table and test.

### PH-2. The car is never held without a reason (rows 2 and 3)

- **Change:**
  1. `StaticHit` (`contactWorld.ts:23-27`) gains the contact normal (x, z) and the impulse. "Touched" needs an impulse above a floor fixed before the first run (proposal: 580 kg x 0.02 m/s = 12 N s).
  2. `physics.ts:787-794`: below 0.14 m/s, remove only the part of the speed that points into the wall; keep the rest. Same on the fallback path while it exists.
  3. `trafficContacts.ts:97-105`: constants per second, not per tick. People and animals change the car's speed only; its position changes only inside `moveCar`, so a push can no longer end in a wall.
  4. Contact log: one row per contact (start, deepest, end), 400 contacts kept, not 400 ticks.
- **Tests first:** two trial scenes (side on a wall with the wheel turned away at full throttle: 1 m in 2 s; parked on a wall in a cross-wind: under 0.02 m/s for 5 s); person cases from rest and at 5, 15, 23 mph with limits on speed after 0.5 s, sideways speed (0.3 m/s) and overlap.
- **Done when:** new scenes pass on Rapier; all existing scenes stay in limits; the smoke test's C-102 and U-054 steps pass.
- **Must not break:** people solid and upright; a car parked against a wall is still; courtesy scoring per hit, not per tick.
- **Size:** S. Files: `physics.ts`, `contacts/*`, `trafficContacts.ts`, `pedestrianContact.ts`, the log in the viewport.

### PH-3. A crash you can see and hear (row 4)

- **Change:**
  1. `moveCar` returns a crash record for the tick: what was hit (wall, post, vehicle, prop and its material from `looseProps.ts`), normal, point on the car, impulse, closing speed.
  2. Sound: an impact voice computed from numbers, in the manner of `engineVoice.ts` (no samples): stone, timber, iron, tin churn, crate; loudness from the impulse, pan from the point. Fix the `playBarrelThump` argument.
  3. Body: the impulse times its lever arm kicks `state.pitch` and `state.roll` (inside the existing caps); the cockpit camera gets a jolt of a few centimetres that dies in a quarter of a second. Numbers in one table, as `CRASH` is.
  4. `damage` counts hits above a threshold (the count only; bent mudguards are a later asset job).
- **Tests first:** Node: the record's impulse equals mass x speed change within 2%; the same crash twice gives the same record. Smoke: for the five pictured crashes (crate, churns, parked car, wall, rival) an impact sound with the right material is logged within 2 ticks and the roll or pitch peak lies between limits written before the first run.
- **Done when:** Gilles answers one "for your eye and ear" check of five short clips, before and after.
- **Must not break:** no rag dolls; identical replays; no town-wide effects (AGENTS §3.2); the pipes' cut-off; any new spoken reaction comes from a pool of variants.
- **Size:** M. Files: `contacts/*`, `audio.ts` or a new `impactVoice.ts`, `physics.ts` (pitch and roll), the viewport's camera block.

Next after these, in order: row 5 (wheels on the ground, S), row 7 (shunter, S), row 6 (jams), row 13 (C-138, S), then the feel group 8 to 11 as one reviewed series with Gilles driving between them.

---

# Part B. Drawing

## B1. How it works now

One frame, callback to picture [code, D §1; E §1]:

```
requestAnimationFrame, no cap (OamaruViewport.tsx:6385)       a 120 Hz display runs everything twice as often
 1 clock, weather, mode, countdown, head-look                  trivial
 2 fixed ticks (2 at 60 fps, 4 at 30, up to 9 at the 0.08 s cap): car, contacts, railway,
   traffic.update = move AND pose about 230 figures, 16 horses, 7 vehicles, 15 gulls
   (263 pose-write lines; about 200 ground-height look-ups a tick)                      per actor x ticks
 3 world.update (tree cards re-aimed, ship, smoke, shunter), audio, passengers          per actor
 4 light block: sky, fog, sun and shadow box, exposure, environment map key             trivial
 5 weather particles, car pose, tracks, steam, dust; driver's arm solve; camera         trivial
 6 distance tiers: one matrix update per actor (drawBudget.ts:380-403)                  per actor
 7 renderer.render: every object's matrix recomposed (matrixAutoUpdate is never turned off: 0 hits in src),
   shadow pass, cull, sort, main pass                                                   three walks of the whole scene
 8 every 50 ms: interface push = 2 setState in the viewport + 4 in App; no React.memo anywhere,
   so App, the viewport's markup and the SVG minimap re-render 20 times a second
```

Renderer [code]: antialias on; pixel ratio up to 1.5 ("fun") or 2 ("realistic"), set at start; ACES tone mapping; one shadow light, 2,048 x 2,048, box of 56 m (2.7 cm a texel), redrawn every frame; 14 lights (hemisphere, sun, 10 street point lights, 2 headlamp spots) dimmed to zero by day, never removed; fog; far plane 520 m in all weather; 52 shader programs a view; no post-processing; no change of resolution when frames run long. Recording at another angle draws the whole scene twice.

What is in the scene [code, E]: everything outside the map-wide instanced things is one mesh per part: 266 creation sites in `oamaruWorld.ts`, most in loops. A street figure is 45 meshes (about 59 calls once its 13 shadow casters count); about 230 exist. A parked dray is 78. A building is 143 to 217 meshes in about 22 materials. The player's car is 206 calls, about 100 of them for parts that never move. The moored steamer is about 150 still meshes. Start-up is synchronous before the first frame (`OamaruViewport.tsx:762-775`).

Measured cost [doc]: the two views CI guards cost 3,020 and 1,344 draw calls on `main`. They are light views: **Harbour St looking west from x 80 cost 13,699 calls and 448,560 triangles, Wanbrow summit 13,806 and 471,922** (C-146, cloud playtest); buildings are half to three quarters of those calls at about 13 triangles a call.

## B2. Ranked changes

| # | Change | Fault today, with its size | What the player gains | Size, risk | Proof | Must not break |
|---|---|---|---|---|---|---|
| 1 | **Frame probe and switches** | `frameStats` keeps 600 frames, is wiped on pause and on a hidden tab, gives one "work" number for simulation, posing and draw submission together, no graphics-card time, no worst frame, no export (`frameStats.ts`, `OamaruViewport.tsx:6370-6379`). The cost of a traffic tick is measured nowhere | Nothing directly; every row below is chosen by it | S; none | JSON from one Mac run (§D) | Under 0.05 ms a frame when off |
| 2 | **Even motion** | The ticker runs whole ticks and nothing is blended. At a 60 Hz display the frame time sits exactly on a tick boundary: with 0.1 ms of timer jitter, 25% of frames run 1 tick, 50% run 2, 25% run 3 [run, script in §B4]. At 25 mph: steps of 9.3, 18.6 and 27.9 cm. Same pattern at 30 Hz (3/4/5) and 120 Hz (0/1/2). At 50, 72, 100, 144 Hz the count alternates by design | The street stops shuddering past the car, at exactly the target frame rate | S to M; one tick (8 ms) of added delay | New test: drawn step per frame varies under 5% at 30, 50, 59.94, 60, 72, 100, 120, 144 Hz with 0.5 ms jitter | Identical simulation state at any frame rate (`trafficFixedTick`); `stepSim`; recorder; driver's hands |
| 3 | **Pose once a frame** | Posing is inside the tick (row 2 of §B1). At 30 fps three of four poses are never drawn. Frame time = draw time / (1 - 0.12 x tick ms): a 2 ms tick adds 32%, 4 ms adds 92% [worked out] | Figure cost halves at 60, quarters at 30; a slow frame no longer feeds itself | M; medium (replay identity) | Probe: simulation + posing milliseconds at a race start, before and after; 60 s traces byte-identical | `raceContacts`, `trafficFixedTick`, reference shots |
| 4 | **Heavy views in the budget** (C-146) | CI guards views 4.5 times lighter than the heaviest found | The budget protects the places that are slow | S; none | Three more rows in the reference-shot log, report-only until merged work brings them under a limit set from measurement | Never raise an existing limit |
| 5 | **Buildings: still parts merged by material** | 860 calls for 15,372 triangles on Thames St, 18 triangles a call; 6,535 to 6,667 calls in the heavy views [doc]. Per window 7 meshes, per column 4, one per dentil and quoin [code] | The largest single cut in the heavy views | M; none to the look (same vertices, normals, UVs) | `renderBreakdown()` kind "buildings", before and after, in five views; picture compare under 0.02% | Clock hands, signs, murals, lit windows at night, plaque clicks, `footprintAudit` |
| 6 | **Player's car: chassis merged, wheels 10 meshes to 3** | 206 calls in every view; about 100 parts never move [code] | About 120 calls fewer everywhere [worked out] | S to M; none | Kind "player's car": 206 to about 86 | Lever and pedal highlights, mud tint, top up and down, first-person hiding, windscreen |
| 7 | **Still world frozen** | About 23,550 meshes recompose their matrix every frame, in two passes; hidden rigs stay in the tree [code, worked out] | Main-thread time, size unknown until row 1 | S to M; medium | Probe: submit milliseconds | Clock hands, ship, train, blockades |
| 8 | **Figures and horses: fewer calls each** | 45 calls a figure; blockade crowds and parked drays are filed under "blockades" (783 and 595 calls), about 70% of that kind being figures [code, worked out]. Pull request 85 changes this: re-measure first | Crowds that cost a tenth | M for merging per pivot (45 to about 18); L for one skinned mesh a figure | Kinds "people" and "blockades"; the 45 m and 100 m picture check including the 150 m run | Knock and stumble poses; piper, constable, keeper parts |
| 9 | **Steamer and roads merged** | Steamer about 150 still meshes (harbour 205 calls); roads 94 calls on Thames St | 180 calls at the harbour, 74 on Thames St [worked out] | S each; none | Kinds "harbour", "roads and footpaths" | Smoke, ropes, lamps; walkable list; puddle order |
| 10 | **Interface off the frame** | Six `setState` 20 times a second re-render `App` (1,774 lines), the viewport's markup and the minimap (1,187 lines); `setIsRecordingUi(false)` every frame (`:5678`) | Steadier frames | M; medium | Probe: React commit milliseconds and commits a second | Smoke test's interface steps |
| 11 | **Lamps pooled** | 12 point and spot lights are looped in every lit pixel by day at zero strength [code; three.js behaviour not opened, D notes] | Lower cost per pixel | S; low | Only if the Mac run says pixels bound the frame | The 19:00 reference shot; halos |
| 12 | **Shadow rule** | Every caster in the box, every frame; 145 `castShadow = true` sites, no size rule; box not snapped to texels, so edges crawl | Fewer shadow calls, steady edges | S; low | Shadow calls in the breakdown | Picture compare |
| 13 | **Small, one each** | Environment map rebuilt every 2.1 to 3.3 s when the clock runs on auto (a new target each time); far plane 520 m in rain where fog passes 99% at 195 m; recorder draws twice (C-033: 12 fps); frame cap for 120 Hz displays; resolution governor | No hitch on the auto clock; fewer calls in rain; recordings at 30 | S each | Per item, D §3 | Dusk reflections; rain reference shot |
| 14 | **Light rig out of the viewport** | 7,151 lines in one effect. Light values are literals in `:5014-5117`, against TECHNICAL §2 rule 5 and §4 | Safer changes; closes three doc rows | M; low: reads the environment, writes only lights | Node test of golden values for the five reference views; same pictures | - |
| 15 | **Simulation level of detail** | Every actor is stepped at full rate at any distance; walkers do about 4,000 pair tests a tick | Tick cost follows what is near | M; medium (the rate must be captured state) | Probe; `trafficFixedTick` | Race entrants stay at full rate |

Rows 5 to 9 are draw-call cuts and rows 11 to 13 are per-pixel cuts. **Which group comes first is decided by the Mac run, not here.** If halving the window barely moves the frame time, it is calls and scene size (5 to 9, then 7); if it drops by more than a fifth, it is pixels (11, 12, the governor).

Geometry count growing 5 to 10% in ten parked minutes [doc, playtest] has no probe and no explanation; the frame probe should record `renderer.info.memory` at start and stop so the Mac run sizes it.

## B3. What only the Mac can judge

1. Whether the frame is bound by draw calls or by pixels.
2. The display's refresh rate, and so whether row 2 shows as 1/2/3 ticks or as an alternating count.
3. Graphics-card time; start-up time to the first frame; the hitch when the 11 model files arrive.
4. Frame time at a race start with eleven cars, and during a ramming.
5. By eye: judder past the kerb at 25 mph in the driver's view; shadow edges crawling; a merged figure at 3 to 5 m beside today's.

The exact steps are in Part D.

## B4. First three drawing pull requests

### DR-1. Frame probe and switches (row 1; verifies C-096 on the Mac)

- **Change:**
  1. `src/sim/frameProbe.ts`, no DOM, tested in Node as `frameStats` is. Per frame: interval, `simMs` (the ticks, to `OamaruViewport.tsx:4422`), `poseMs` (to `:5613`), `submitMs` (`renderer.render`, to `:5681`), `uiMs`, ticks run, draw calls, triangles, `gpuMs` from `EXT_disjoint_timer_query_webgl2` where the browser offers it (otherwise null), flags (environment map rebuilt, recording).
  2. A run is not wiped by pause. Summary: p50, p95, p99 and max per field; histogram of ticks per frame; the 20 worst frames with place and flags; React commit time (`<Profiler>`); object count; `renderer.info.memory` at start and stop; pixel ratio, buffer size, graphics card name, quality, contact engine, build id.
  3. `__oamaruQa.frameProbe.start(label)` and `.stop()` returning JSON; with `?fps=1&probe=1` a "Copy JSON" button; the `?fps=1` line also shows the contact engine and the ticks-per-frame split.
  4. Switches for trials only: `?pr=1|1.5|2`, `?shadows=0`, `?lamps=0`, `?hz=60` (skip a callback that comes under 12 ms after the last drawn frame).
  5. Three heavy views (Harbour St west from x 80, Wanbrow summit, Thames St from the south) added to `tools/visual/refshots.mjs` as report-only rows (row 4). Pull request 85's C-146 row asks for the first; do it once.
- **Tests:** `tests/frameProbe.test.mjs` (percentiles, worst-20, survives pause, sum of parts within 10% of the whole); a smoke step that reads one probe JSON.
- **Done when:** one Mac run of Part D exists as JSON on `qa`.
- **Must not break:** no `setState` from the probe; cost under 0.05 ms a frame when off; the existing `frameStats()` answer unchanged.
- **Size:** S. Files: new probe, the viewport's loop (marks only), `refshots.mjs`.

### DR-2. Even motion for the car and the camera (row 2)

- **Change:**
  1. Take the frame time from the `requestAnimationFrame` timestamp, not `performance.now()` at the start of the callback (`OamaruViewport.tsx:6275`).
  2. `fixedTicker.advance` also reports `alpha`: the part of a tick owed and not yet run. The viewport keeps the car's pose at the end of the previous tick (x, y, z, yaw, pitch, roll, steer, wheel spin) and draws the pose blended between the last two ticks by `alpha`. The camera, the driver's rig and the shadow box follow the drawn pose. Simulation state is untouched: `captureState`, `snapshot`, `stepSim` and every test read the ticked state.
  3. A still frame (scene just loaded) draws the current state.
- **Test first:** `tests/evenMotion.test.mjs`: feed the ticker frame stamps at 30, 50, 59.94, 60, 72, 100, 120 and 144 Hz with 0.5 ms of jitter, car at a steady 25 mph: the drawn step per frame varies by under 5% of its mean. Today at 60 Hz it varies between 50% and 150%. The script that showed it (ticks per frame, today's rule): 60 Hz with 0.1 ms jitter gives 1: 25.2%, 2: 49.6%, 3: 25.2%; 59.94 Hz gives 2 in 95.7 to 99.8%; 50 Hz gives 2: 60%, 3: 40%.
- **Known limit, stated in the pull request:** until DR-3, other moving things are drawn at the last tick while the car is drawn blended: a rival alongside at 25 mph shifts by up to 9 cm against the car from frame to frame, a walker by 1 cm. The street itself becomes steady.
- **Must not break:** `trafficFixedTick` (same state at 30, 60, 144 frames); hands on the wheel; the recorder; the harbour plunge camera; QA shots (they load a still frame).
- **Size:** S to M. Files: `fixedTicker.ts`, the viewport's car-pose and camera blocks.

### DR-3. Pose once a frame (row 3; first slice of C-092)

- **Change, in this order inside one pull request:**
  1. Remove the five places where movement reads its state back from a mesh [code, C F10]: keep-out reads `group.position` and `visible` (`oamaruTraffic.ts:4097-4112`); obstacle yaw walked from the scene graph (`:788-796, 6229`); a shove's base line from `root.position` (`:844-855`); wheel and leg angles accumulated in `rotation` (`:5058, 5173, 4495`); gait reading `group.scale.x` (`:4464, 4531`). Each becomes a number in the actor's state.
  2. Split `traffic.update` into `step(dt, tickTime, ...)`, which writes state only, and `pose(alpha)`, which writes meshes and is called once a frame before the distance tiers. Ground heights used only for drawing, the skinned horses' mixers and their matrix updates, lamp material writes and the gulls move to `pose`.
  3. Circuit vehicles (drays, cars, cyclists, brewery dray) keep their previous tick's pose and are drawn blended by `alpha`, which removes DR-2's limit. People and animals are posed from the last tick for now.
- **Proof:** with posing switched off altogether, a 60 s race trace is byte-identical to today's (this proves step 1); with it on, reference shots unchanged; probe `simMs + poseMs` at a race start, before and after.
- **Must not break:** `raceContacts`, `trafficFixedTick`, `carKeepOut`, `piperLanding`; knocked-down and stumbling poses; QA `stepTraffic`.
- **Size:** M to L. Files: `oamaruTraffic.ts`, the viewport's loop. It touches the file every traffic branch touches: run it alone, on a quiet `main`.

Next after these: decided by the Mac JSON. Calls bound: row 5 (buildings), 6 (car), 9, then 7 and 8. Pixels bound: rows 11, 12 and the governor of 13.

---

# Part C. Where the code and `docs/TECHNICAL.md` disagree

| TECHNICAL says | The code or the ledger says |
|---|---|
| §2 rule 2: colliders are derived, never hand-typed | Building solids are 10 typed boxes (`terrain.ts:335-347`); `terrain.ts:703` says the first 12 are building compounds, 10 are |
| §2 rule 3: two identical replays are byte-identical, tested | True of vehicle traces. Capture leaves out people, animals, timers and the railway; Rapier resumed from a save is "within 0.1 mm" (§6.3) |
| §2 rule 4 and its diagram: Rapier "goes in at `resolveTrafficContacts()`"; "contact engine (PoC A)" | It went in at `tickCarAndContacts()` on 24 Dec (§3 says so itself) |
| §2 rule 4: only `oamaruTraffic.ts` imports three.js in the simulation | `arthurTour.ts:1` does too |
| §2 rule 5: presentation never picks a light value | Hemisphere, fog, sky and exposure values are literals in `OamaruViewport.tsx:5023-5113` |
| §3: the railway is stepped before the contacts and the traffic | It steps after the car's solve (`OamaruViewport.tsx:4412-4415`); the harbour shunter is per frame |
| §3 and §6.3: "one solve for walls, posts, vehicles, props ... together" | People and animals move the car after the solve (`contactWorld.ts:130`) |
| §3: U-051 "does not reproduce ... against its colliders" (§6.3) | Playtest of 24 Dec on `main`, Rapier on: 1.25 to 1.77 m inside the mill wall |
| §4: neutral tone mapping, exposure from the table | ACES (`:679`), exposure from literals |
| §4: quality tiers `swgl`, `mobile`, `desktop` decided once | No such names in `src`; software drawing or not, and fun or realistic |
| §4: dust is one emitter table and one instanced pool | 48 `Points` with inline rules (`:884-903, 5357-5403`) |
| §4: world builders never construct a material | 116 constructors in `oamaruWorld.ts` (the test's ceiling is 114), 50 in `oamaruTraffic.ts`, 48 in `characterModels.ts` |
| §4.1: tiers cover everything under `traffic.group` | Skinned, instanced and multi-material meshes are skipped (`drawBudget.ts:357-358`); waiting passengers are outside the group |
| §4.1: "far figures about 1,300" calls | Its own table gives people 808; 1,300 is reached only by counting the blockade crowds, filed under another kind |
| §4.1 "Not done" list | Omits blockades (783 and 595 calls) and the heavy views (C-146) |
| §5: `npm test` is seven suites | 31 files (`package.json`) |
| §6 table: PoC B pending; POV 1 slot 23 Dec, POV 2 slot 20 Dec | PoC B's first half ran 21 Dec (`qa` `PENDING.md`); the ledger re-dated C-126 to 26 Dec and C-127 to 24 Dec; neither has run |
| §7: viewport 6,773 lines, traffic about 7,270; hand-written impulses, plan "PoC A"; road geometry defined twice | 7,151 and 7,485; Rapier is in; C-094 fixed the roads (`roadBands`: 0 hits) |
| `fixedTicker.ts:10`: at most 12 ticks, 0.1 s | Play is capped at 0.08 s (`:6366`), so 9 or 10; slow motion starts at 12.5 frames a second |
| `fixedTicker.ts:2-3`: "the same result at 30, 60 or 144 frames a second" | True of the state, not of the motion drawn (row B2-2) |

Other papers: `IDEAS.md:55` lists engine braking as done (torque is never negative); `GAME_DESIGN.md:30` lists deep potholes under traction (the physics skips them); `plans/visuals/OVERHAUL.md` sets a ceiling of 900 draw calls where CI's limit is 3,400; `AGENTS.md` and `QA.md` say v1.9.4 where `package.json` and the start shield say 1.9.5; ISSUES U-032 is open ("bollards have no collision") while `terrain.ts:307` makes them solid and four trial scenes pass.

---

# Part D. On the Mac: what to measure, exactly

Conditions that decide whether a number counts [doc, F §5]:

- **The pane must be visible and in front.** With the routine's chat closed the built-in browser runs at 1 to 4 frames a second and `frameStats` wipes itself. Every scheduled Mac run from 16 to 23 Dec had the pane hidden.
- **The published game carries today's work only after tonight's republish** (it was `3256a7d` this morning: no Rapier, no tyres, no drawing budget). Write down the build shown on the start shield.
- Address: the published game with `?qa=1&fps=1`.

**D1. Works with the pane hidden (the 21:16 run can do it unattended), 5 minutes.** Paste the view loader below once, then for each view write down `JSON.stringify(__oamaruQa.renderInfo())`, and at view C also the eight largest kinds of `__oamaruQa.renderBreakdown()`.

```js
const view = async (x, z, yaw, hour, day = 45, weather = 'sunny') => { const q = __oamaruQa;
  await q.loadScenario('criterion-wall'); const st = JSON.parse(JSON.stringify(q.captureState()));
  Object.assign(st.car, { x, z, yaw, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
  Object.assign(st.date, { dayOfYear: day }); Object.assign(st.light, { timePreset: 'day', timeHour: hour });
  Object.assign(st.weather, { weather, autoWeather: false }); Object.assign(st.view, { cameraMode: 'chase', showHUD: false });
  st.mode = { ...st.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  return q.loadScenario(st); };
```

- A `view(-105, -26, Math.PI, 9)` Thames St reference (CI: 3,020 calls on `300474e`)
- B `view(96, 4.5, 1.48, 17)` harbour reference (CI: 1,344)
- C `view(80, 0, -Math.PI / 2, 13)` Harbour St looking west (cloud: 13,699 on `main`; west is -x, so the yaw is -90 degrees)
- Also: `__oamaruQa.contactEngineNow()` (must say `rapier`), `__oamaruQa.propColliders().total`.

**D2. Needs the pane visible, or Gilles in his own browser: 15 minutes.**

1. Console: `devicePixelRatio`, `innerWidth`, `innerHeight`, `__oamaruQa.renderInfo().softwareGl` (must be `false`). Note the Mac's chip and the display.
2. Display rate: paste and wait ten seconds; it prints how many frames came at each interval in ms.
   `(()=>{let l=0,h={},n=0;const f=t=>{if(l){const k=(t-l).toFixed(1);h[k]=(h[k]||0)+1}l=t;++n<600?requestAnimationFrame(f):console.log(JSON.stringify(h))};requestAnimationFrame(f)})()`
3. View A. Wait 20 s without pausing. Write down `JSON.stringify(__oamaruQa.frameStats())`.
4. Same view, window at half its width and half its height. Read again.
5. Full window, Quality "realistic". Read.
6. View B. Read. View C. Read.
7. View A at 21:00: `view(-105, -26, Math.PI, 21)`. Then winter rain: `view(-105, -26, Math.PI, 15, 173, 'rainy')`. Read each.
8. Race start with all entrants: read 20 s after the flag. Again with `&contacts=builtin` in the address.
9. Drive Thames St for 60 s, chase view then driver's view. Read at the end without pausing.

**Reading it:**

| Seen | Means | Then |
|---|---|---|
| Step 2 intervals near 8.3 ms | A 120 Hz display: everything runs twice as often as needed | Frame cap first |
| Step 2 intervals near 16.7 ms and the street shudders past in step 9 | Row B2-2 as predicted | DR-2 |
| Step 4 lowers the p95 interval by more than a fifth | Pixels bound the frame | Lamps pool, shadow rule, resolution governor |
| Step 4 changes little, and A and C are much slower than B | Draw calls and scene size bound it | Buildings, car, steamer merged; still world frozen |
| `workP95Ms` close to the interval | The main thread is full | DR-3, interface off the frame |
| Step 8 more than 2 ms of work above step 3 | The traffic tick at a race start | DR-3 first |
| Step 8 with the built-in rules no faster than with Rapier | Rapier is not the cost | C-137 can go ahead on speed grounds |

The feel list for physics is §A3: it needs held keys, so it is Gilles's ten minutes, not a scheduled run's.

---

# Part E. Order of the pass

```
day 1   DR-1 probe            PH-1 walls            (different files: can run side by side)
        -> Mac run of Part D that evening, JSON to qa
day 2   DR-2 even motion      PH-2 never held without a reason
day 3   DR-3 pose once a frame (alone on main)      PH-3 crash you can see and hear
then    drawing: the group the Mac JSON points to
        physics: wheels on the ground, shunter, jams, C-138; then the feel series (keys, gearbox, road, slope) with Gilles driving between steps
last    C-137 (after the three guards), full capture, C-092 slices B to E, rear-axle pivot
```

Rules the pass must keep, each easy to miss [F §6]: one source per kind of data; fixed 1/120 s tick, seeded random numbers, no `Math.random` in `src/sim` (no test forbids it today: add one); the simulation reads neither the DOM nor the draw budget; the Model T's engine, gears, brakes and tyres stay ours; people and animals are never rag dolls; water is a surface, the contact world never owns the plunge; heights only from `getRenderedGroundHeight()`; budget limits are never raised; hidden parts leave their render layer, not `visible`; software-drawing fallback and touch controls keep working; "verified" needs real input on the published game.

## Appendix: the part reports

| File | Subject |
|---|---|
| `parts/A-crash-path.md` | Rapier world, built-in rules, jams, what C-137 deletes |
| `parts/B-car-and-tyres.md` | Car numbers measured on a copy of the model, feel gaps, drawn body |
| `parts/C-traffic-and-tick.md` | Traffic update, ticks per frame, C-092 slices, C-138, replay holes |
| `parts/D-renderer-frame-loop.md` | Renderer settings, the frame step by step, the probe |
| `parts/E-scene-content.md` | Meshes per building, figure, car, steamer; merge arithmetic |
| `parts/F-ledger-and-tools.md` | Open engine issues, the Mac record, the measuring kit and its gaps |
