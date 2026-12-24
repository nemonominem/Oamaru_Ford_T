# Oamaru 1914: fresh review of what was merged on 24 December 2026

Version 1, written 18:35 NZ on 24 Dec 2026. Part 1 covers main at **300474e** (pull requests 70 to 77, 79, 86, 87; base 3256a7d). Part 2 (the evening merge, pull request 93, main at 101605c) is added below when its read is done. Every Part 1 finding marked "still there" was re-checked by grep at 101605c.

## How this was done, and what it cannot claim

- Six independent readers, one per area, none of whom built the code. Each wrote down its findings from the code and the tests before reading any commit message, ISSUES.md row, FIXES_AUDIT.md row or pull request text; those were compared last ("Claims check" in each section). The lists as they stood before the claims step are in `evidence/<area>/findings-before-claims.txt`.
- I then re-read the lines behind the findings ranked 1 to 20 myself and checked the CI records on GitHub (run list for main, the run for pull request 79's head, branch protection).
- **The game's packages could not be installed in this session**: the session's network settings refuse registry.npmjs.org. So `npm test`, the build and the browser tests were not run here, and nothing that needs real three.js or Rapier was run. What was run, without any install: the pure-number modules (`tyres.ts`, `physics.ts`, `railway.ts`, `roadIslands.ts`, `circuitDriving.ts`, `fixedTicker.ts`, `trafficContacts.ts`, `terrain.ts`) under bun or plain Node from scratch copies, including removal checks on the tyre tests and the 58 crash scenes on the built-in rules. Scripts are in `evidence/`.
- Each finding says **run** (shown by running the real code), **read** (confirmed by reading the lines), or **inferred** (follows from the code, not run). Everything about a number Rapier would produce is inferred.
- Kinds: **FAULT** wrong behaviour. **FRAGILE** works now, breaks easily. **TEST-GAP** a test would not notice removal or breakage. **LOOSENED** a test or limit relaxed. **TASTE** opinion. Faults and taste are kept apart; taste is at the end.
- Line numbers are at 300474e. At 101605c the same lines sit a few lines lower in `OamaruViewport.tsx` (+4) and `oamaruTraffic.ts` (about -10); search for the quoted text.

No high-severity fault was found inside the game code. The two highest-ranked items are about how the merges were checked, not about what the code does.

---

## Part 1: ranked findings (main at 300474e)

### 1. Pull request 79 was merged while its own CI run was still going; that run then failed; main has no protection
- **Kind:** FAULT (process). **Size:** the memorial merge (bb1ce71) has exactly one finished CI verdict for its tree, and it is red. Every other pull request today had a green head run that finished before its merge.
- **Where:** GitHub settings (`branches/main` reports `protected: false`); `.github/workflows/ci.yml:123-136` (the `all` job is written for a required check that is not required anywhere).
- **Evidence (read, CI records):** head 7c59597: run 51485430736 started 01:46:33Z, merge at 01:54:48Z, run ended `failure` at 02:02:00Z. `git diff 7c59597 bb1ce71` is empty, so the merged tree is the tree that failed. The push run for bb1ce71 on main was cancelled after 3 minutes by the next merge. The failing line: `C-098 race started before Rapier has loaded: the car moved 5.3 m in 0.25 s` (see finding 2 for why).
- **How to show it:** `gh api "repos/nemonominem/Oamaru_Ford_T/actions/runs?head_sha=7c5959770e107e67bd66c1f3a79920efd6de84df"`.
- **Smallest fix:** protect `main` with the required check "Type check, build, sim tests, browser smoke test"; merge with auto-merge so a merge waits for the run. Until then the merging job waits for the head run to finish.
- **Still there at 101605c:** yes (settings). The run for 101605c itself is green (10 min).

### 2. The smoke check "the car moved N m in 0.25 s" depends on wall-clock time
- **Kind:** FRAGILE (flaky test; the cause of the red in finding 1). **Size:** on identical game code CI printed 2.83 m, 3.12 m and 5.30 m against a limit of 4 m: one red in three runs.
- **Where:** `tests/smoke.mjs:599-619` (`if (worst > 4) throw`; `Date.now()` at 599-605). At 101605c: line 785.
- **Evidence (read; CI logs):** the game's live loop keeps running between two `page.evaluate` calls, and each live frame may add up to 0.08 s of simulation (`OamaruViewport.tsx:6367`). The check reads the car, steps 15 frames, reads again, in separate round trips with W held. So the measured distance is stepped time plus however many live frames fitted in between. Inferred: 5.30 m is 3.1 m of stepped time plus about two live frames at 13 m/s. A real intermittent jump is not ruled out; the test as written cannot tell the two apart.
- **How to show it:** do the measuring inside one evaluate, so no live frame can come between:
  ```js
  const worst = await rp.evaluate(() => { const q = window.__oamaruQa; let w = 0;
    for (let k = 0; k < 40; k++) { const a = q.captureState().car; q.stepSim(15, 1/60);
      const b = q.captureState().car; w = Math.max(w, Math.hypot(b.x - a.x, b.z - a.z)); }
    return w; });
  ```
  If this still exceeds 4 m, the jump is real and is a game fault.
- **Smallest fix:** that snippet. Longer term, a QA switch that holds the live loop while a test drives `stepSim`. The same cause moves other smoke numbers between runs (wharf end x 99.14 against 98.05) and the reference-shot counts (finding 13).

### 3. The skid warning and the dense skid marks read the rear wheels only; the new tyre rule slides the front
- **Kind:** FAULT (regression from the tyre merge, pull request 77, in a neighbouring feature). **Size:** in a corner taken too fast the townsfolk's skid line and the dense marks no longer happen; only the sound does. Seconds classified as `'skid'` in 3 s at full lock on macadam: dry 25 mph 2.06 s before, 0.00 s now; rain 20 mph 2.11 s before, 0.00 now; snow 20 mph 2.68 s before, 0.00 now. In the same runs front slip is above 0.4 for 1.4 to 2.9 s and rear slip is 0.
- **Where:** `src/components/OamaruViewport.tsx:4467`, `:4883`, `:5287-5288`; `src/sim/badDriving.ts:44`; `src/sim/physics.ts:616-624`, `:642-644`.
- **Evidence (run, on both versions of the code; lines read):** `const isSkidding = isSliding(Math.max(state.wheels[2].slipRatio, state.wheels[3].slipRatio), state.speedMps);` and `rearSlip: Math.max(state.wheels[2].slipRatio, state.wheels[3].slipRatio),`. `physics.ts` already keeps `state.skidIntensity` as the larger of front and rear.
- **How to show it:** scenario `snow-traction` (or `night-rain-thames` at 20 to 25 mph), hold full lock: scrub sound, wheel slip about `[1, 1, 0, 0]`, no skid line in the speech log. As a test:
  ```js
  const r = slide(physics, { spot: spots.macadam, mph: 25, secs: 3, controls: { steer: 1 } });
  assert.ok(r.seen.some((s) => s.front > 0.4));
  assert.ok(r.seen.some((s) => classifyBadDriving({ impactStrength: 0, trialMode: 'race', nearestCrowdDist: 10,
    speedMph: s.mph, speedMps: s.mph / MPH, surface: 'macadam', rearSlip: s.rear, hornFired: false,
    sheepPanicIntensity: 0, badDrivingMomentum: 0 }) === 'skid'));   // fails today
  ```
- **Smallest fix:** feed the three call sites `state.skidIntensity`; rename the field `tyreSlip`.
- **Claim it contradicts:** FIXES_AUDIT and ISSUES C-014/C-015: "skid marks, sound and scolding follow the tyres' sliding speed". True for the sound only.
- **Still there at 101605c:** yes (lines 4471, 4887).

### 4. With the time preset "Cycle" the railway timetable collapses to one train, which crosses at about 23:40
- **Kind:** FAULT. **Size:** on the running clock a weekday shows `goods-early` only, launched at 06:19 shown time and closing Thames Street at 23:39 shown time, every 107 s. No afternoon train runs. On the standing clock (the default) the timetable behaves as designed.
- **Where:** `src/sim/railway.ts:217` (`TIMETABLE_HOURS_PER_SEC = 1/150`), `:285-286`, `:304-318`; `src/components/OamaruViewport.tsx:4044-4045` (`env.timeHour += frameDt * 0.45`).
- **Evidence (run, `evidence/C/t3.mjs`; lines read):** the railway follows the shown hour whenever it moves a little (`moved > 0 && moved < 0.2`). The Cycle clock runs at 0.45 h/s and railway time assumes 1/150 h/s, 67 times slower. A train needs 82 s to run the line, which is 37 shown hours, so every later movement that day falls due "while the line is taken" and is dropped.
- **How to show it:** scenario `level-crossing`, set time to Cycle, read `__oamaruQa.railway().train.id` and `captureState().light.timeHour` at each closure. As a test:
  ```js
  const rw = R.createRailway(); const seen = new Set(); let last = null;
  for (let i = 0; i < 600 * 120; i++) {
    const hour = (14 + (Math.floor(i / 2) / 60) * 0.45) % 24;
    rw.step(1 / 120, { hour, weekday: 'Tuesday', car: { x: 0, z: 100 } });
    const t = rw.train(); if (t && t !== last) seen.add(t.movement.id); last = t;
    if (rw.crossings[0].closed) assert.ok(hour > 6 && hour < 20, `road closed at ${hour.toFixed(1)} h`);
  }
  assert.ok(seen.size >= 4, [...seen].join());
  ```
- **Smallest fix:** give the railway its own compressed clock (150 s per hour) and re-anchor it to the shown hour only when the shown hour is more than the timetable window away, instead of resetting `playSec` on every small move.
- **Still there at 101605c:** yes (`railway.ts:316`).

### 5. Under Rapier the rest of the game still believes props and parked cars stand where they were built
- **Kind:** FAULT (part of it is listed as a known limit in docs/TECHNICAL.md §6.3; the push-out circles, the people and the drive-through are not). **Size:** a knocked prop or pushed parked car is known at its new place only to Rapier bodies within 14 m of the player. Rivals and drays swerve round the empty spot, are pushed out of an invisible circle there, and (inferred) drive through the object where it now lies. A pushed parked car never returns; props return once asleep and 60 m away.
- **Where:** `src/sim/oamaruTraffic.ts:2111-2118` (lane tables computed once at build), `:4929-4933`, `:5697-5701` (push-out circles at the build positions), `:6111-6121`; `src/sim/passengers.ts:13`; `src/sim/contacts/rapierWorld.ts:91`, `:339-340`.
- **Evidence (read):** `roadBodies.push({ x: parkedCarSpecs[i].x, z: parkedCarSpecs[i].z, r: 1.55, mobile: false });`.
- **How to show it:** Free drive on Harbour Street: push the parked car at (-16, -5.2) into the lane, back off 20 m, watch the next rival and dray; read `captureState().world.contacts.shoves`. A Node test sketch (set `parked.shove` by hand, run 120 s of traffic, assert no vehicle box overlaps the moved car by more than 5 cm) is in the area B section below.
- **Smallest fix:** read parked-car positions from `obstacles[k].x/z` (already updated by `applyShove`) for the lane tables and push-out circles, and have the contact world hand back the poses of moved props. Or bring a parked car home as props are.
- **Still there at 101605c:** yes.

### 6. "Frames only decide how many ticks run" is not true of the game's own loop: 11 state-changing values still advance with frame or wall time
- **Kind:** FAULT against the committed rule (docs/TECHNICAL.md:41, `fixedTicker.ts:2-3`), plus TEST-GAP. None of the 11 was added today; two were re-plumbed today. **Size:** small for a player; for QA it means a replay is the same only at identical frame pacing.
- **Where (all `OamaruViewport.tsx`, per rendered frame):** clock hour `:4045`; weather roll `:4049-4053`; wetness `:4076`; snow cover `:4077`; wind `:4078-4087`; race countdown on wall time `:4203`; Arthur's tour `:4227-4234`; harbour shunter position and speed `:4386` + `:4493`; bad-driving level `:4480-4486`; hold-R reset `:4010`; passenger drop-off dwell `:4810`. Tick time itself is derived from the frame clock (`fixedTicker.ts:37`) and is not bit-equal between 60 and 144 fps (2389 of 2400 tick times differ, max 6.6e-13; run, `evidence/A/e1.mjs`), and walker pauses and other traffic decisions are keyed on it (`oamaruTraffic.ts:4507`, `:5452`, `:5760`, `:5860`).
- **Inside the tick:** the car, the railway, contacts, traffic. `Math.random`, `getDelta`, `THREE.Clock` in `src/sim` and the viewport: none. All random draws in the traffic use the seeded generator.
- **Why no test notices:** `tests/trafficFixedTick.test.mjs:39-76` and `tests/trafficContacts.test.mjs:48-57` compare 30, 60 and 144 fps in a loop of their own with constant weather, no horn, no bad driving, no Arthur; every rate delivers the same ticks to the same callback. They would still pass if the viewport went back to one `traffic.update(frameDt)` per frame. The smoke test only ever steps at 1/60.
- **How to show it (browser):** from a fresh load each time, `loadScenario('snow-traction')` then `stepSim(600, 1/60)`, against `stepSim(300, 1/30)`; compare the car and each `snapshot().actors[i].progress`; expect under 1 cm. Repeat with `arthur-step-1` and `race-grid-go`. For tick time: `assert.deepEqual(times(144), times(60))` on `createFixedTicker()` fails today.
- **Smallest fix:** move clock hour, weather, wetness, snow, wind and the bad-driving decay into the tick callback using its `dt`; keep an integer tick counter and pass `count * SIM_TICK_SEC` as tick time; list Arthur and the shunter in TECHNICAL.md as remaining debts instead of removing the debt row.

### 7. Limits were moved after results were seen, in tests whose headers say no limit was moved
- **Kind:** LOOSENED (all in tests created today; no pre-existing assertion was loosened anywhere in the day's diff). **Size:** the stated rule is 20 mm of overlap and 8 s of a rival standing still; the assertions hold 30, 80 and 130 mm, 18 ticks, and "8 s or the built-in result plus 1 s", so a regression of up to about half again past each recorded miss still passes.
- **Where and evidence (read, per-commit diffs):**

| File:line | Stated limit | Asserted | Recorded miss |
|---|---|---|---|
| `tests/contactWorld.test.mjs:80` | 20 mm | `sweep.worst < 0.03` | 23.5 mm |
| `tests/raceContacts.test.mjs:30` | 20 mm | `< 0.03` | 20.2 mm |
| `tests/raceContacts.test.mjs:34` | 8 s | `Math.max(8, built-in + 1)` | |
| `tests/raceContacts.test.mjs:58` | 20 mm | `overTicks > 18`, `insideTrain > 0.08`, `insideStatic > 0.13` when jammed | 114 mm for 13 ticks |
| `tests/raceContacts.test.mjs:79` | 20 mm | `< 0.08` | 54 mm |
| `tests/raceContacts.test.mjs:83` | 8 s | `Math.max(45, built-in + 1)` | |
| `tools/visual/refshots.mjs:35` | 12 changed pixels in a block | 20 | 12, then 13 on the same code |
| `tests/memorial.test.mjs:163` | 0.10 m | 0.15 m | 0.13 m ("has always brushed") |

  Headers: `tools/contactTrial/scenes.mjs:4-11` "A limit is not moved after a result is seen ... No limit was changed"; test comments "This holds it there; it does not move the limit". The `LIMITS` object is unchanged, but it is not what the tests assert. `LIMITS.maxTickMs` (0.5 ms) is asserted by no test.
- **Smallest fix:** keep `LIMITS` as the asserted value and list each known miss by case id with its measured number plus a small margin (24 mm, 21 mm, 55 mm, 14 ticks), so a new case over 20 mm fails.

### 8. The level-crossing wiring into the game is held by no test, and three smoke steps hold less than their titles say
- **Kind:** TEST-GAP. **Size:** delete `crossings: railway.crossings` at `OamaruViewport.tsx:4363` and `npm test` and the smoke test stay green, while the traffic then drives into the train.
- **Where (read):** `tests/smoke.mjs:364-369` (the wait loop ends quietly after 90 rounds if the train never reaches the road; the error is thrown only when the train has vanished); `:431` ("gets across untouched" prints `contacts` and never asserts it); `:435-448` ("the keeper holds the racers" asserts only `crossings[0].closed`, a flag the railway sets itself). Every Node test passes the crossings in by hand. Arthur's barrier at the crossing is built in the viewport (`:1089-1094`) and tested against a hand-made copy (`tests/crossingTraffic.test.mjs:110-116`).
- **Smallest fix:** in the race step read `captureState().world.traffic.cars` and assert each rival north of the line is slower than 0.3 m/s and clear of the rails; assert `s.hits.length === 0` at `:431`; throw when the loop at `:364` runs out.

### 9. Any exception inside the car's tick is taken for a Rapier failure and silently switches the session to the old rules; nothing notices
- **Kind:** FRAGILE, plus a small leak, plus TEST-GAP. **Size:** a bug in `stepVehiclePhysics`, `railway.step` or a hook is swallowed once, logged with `console.warn`, and the session carries on with the built-in rules; that tick's car step is lost. The player sees nothing.
- **Where (read):** `src/sim/contacts/contactWorld.ts:122-129`; `OamaruViewport.tsx:1114-1119` (`dropContactWorld` sets `contactWorld = null` without `dispose()`, and `setShovable(false)` leaves a displaced parked car where it was pushed); `tests/smoke.mjs:23-25` (only `console.error` counts), `:87-91` (the engine is checked once, before any crash scene). `?contacts=builtin` is never run in the browser by CI apart from 3 s of driving.
- **How to show it:**
  ```js
  let failed = 0;
  assert.throws(() => tickCarAndContacts(world, car, [], {}, () => { throw new Error('physics bug'); }, () => failed++));
  // today: does not throw, failed === 1
  ```
- **Smallest fix:** catch only around `world.beginTick` and the mover; in `dropContactWorld` call `clearShoves()` and `dispose()`; at the end of the smoke test assert `contactEngineNow()` is still the expected engine and count warnings that start "Contact engine".

### 10. Tyres: "a slide only loses energy" is observed for the whole car with drag included, not enforced, and the spin help is held by nothing
- **Kind:** FAULT (model, small for the player) and TEST-GAP. **Size:** tyres alone can add up to about 37 J in a tick and can give no force while sliding sideways at 7 m/s; air and rolling drag (9 J a tick at 15 mph, 44 J at 34 mph) hide it from the test. In 6,000 random coasting runs with drag zeroed in a copy, 1,383 had a tick where the tyres added energy (worst 64 J in a run, against about 114 kJ).
- **Where:** `src/sim/tyres.ts:72`, `:77-80`, `:98`, `:102-106`, `:132`; `tools/tyreGrip/slides.mjs:29-32`, `:57`; `tests/tyreGrip.test.mjs:12`, `:25`, `:68`, `:109`.
- **Evidence (run):** the force is taken from the wanted motion, not from the slip; when the car's own rotation removes side slip faster than the calm decay, the tyres are asked for nothing. Removal checks, each leaving all 10 tyre tests green: spin damping × 5; spin damping uncapped; the "spinning" rear mode forced off; grip given to the tyres 5 to 10% below reported grip; front slide never shown; no load transfer at all; brake force doubled; gravel, wharf, grass and mud grip all set to macadam's; cobbles wet drop 0.37 to 0.15. The test builds its own car with `spinDamping: 0` (`:109`).
- **How to show it:** the one-call sketch in the area D section (34 mph, 7.5 m/s sideways, full lock: `frontUse 0.00` with `frontSlide 6.78`); add to the 20,000-moment test, for moments with no drive or brake: `assert.ok(E(after) <= E(before) + 1e-6)`.
- **Smallest fix:** in `tyres.ts:98` enter the per-axle branch whenever either axle slides faster than `SLIDE_SHOWN.fromMps`; export `AXLES` and use it in the test; add three absolute assertions on dry macadam (stop from 20 mph in 14 to 16 m; full lock at 25 mph reaches at least 0.95 × grip; front slip above 0.4 at some tick).
- **What the tyre tests do hold (run):** no number in a pre-existing car test was changed to make the new model pass; the "dry driving as before" table matches the code before the merge exactly; corner never above grip; rain and snow lower grip on macadam.

### 11. The memorial plaque names a person and a fact that are not in HISTORY.md
- **Kind:** FAULT against AGENTS.md §3.1 (no unverified proper names). **Size:** one sentence of player-visible text.
- **Where (read; grep finds the name nowhere else):** `src/sim/historicalBuildings.ts:438`: "The solicitor William Grave raised most of its cost by cycling round North Otago for donations." H-038 names Plunket, Bergamini, Reid, Forrester, Crombie and David Mickle Jack.
- **Smallest fix:** add the claim with its source to H-038 and rerun `tools/build_history_sources.py`, or delete the sentence. Everything else checked in the railway and memorial texts carries an H- tag or is marked assumed.
- **Still there at 101605c:** yes.

### 12. State that is neither saved nor reset: the Rapier world, the railway, the bad-driving level
- **Kind:** FRAGILE / TEST-GAP (QA repeatability; small for players). docs/TECHNICAL.md §2 rule 3 says two identical replays end byte-identical "and this is tested"; under Rapier that is tested for two fresh worlds only.
- **Where (read):**
  - `rapierWorld.ts:523`: `reset` puts props back and nothing else; the `vehicles` map survives a scenario load with `yawAfter` and `touching`. The game keeps one world for the whole page; the tests build a new one each run.
  - The railway is not in the captured state (`OamaruViewport.tsx:3457-3464`) and is not reset at a race start (`:4155-4190`): a capture with a train on the crossing restores to an open road; at the default Saturday 14:00 Thames Street closes at 173 s and 360 s of every 450 s for 19.3 s, so whether a train closes the circuit during a race depends on seconds since load.
  - `applyStateImpl` (`:3542`) resets the horn latch but not `badDrivingMomentum` / `badDrivingForTraffic`; its closing still frame acts on the old level (sheep bolt, dog chases, a 'livestock' penalty can follow).
- **How to show it:** `loadScenario('thames-north-blockade')`, hold W, `stepSim(600)`, note `captureState().car`; knock the Harbour Street crate; load the same scenario and repeat; compare x, z, yaw to the last digit. For the railway: `level-crossing`, `runTrain('goods-pm', 30)`, `stepSim(120)`, capture, reload the capture: `railway().train` is null.
- **Smallest fix:** in Rapier's `reset()` drop every vehicle body; capture and apply `{ id, s, dir, speed, playSec, lastHour }` for the railway; add `badDrivingMomentum = 0; badDrivingForTraffic = 0;` beside line 3542.

### 13. Drawing budget: the guards round it are weaker than its notes say
- **Kind:** TEST-GAP and LOOSENED. On the critical question the code is sound: hiding never touches collisions or the simulation, and each render (main, recording camera, paused frame) updates the tiers for the camera it uses (read).
- **Size and evidence (read; numbers from the committed §4.1 table):**
  - The call that cuts map-wide instanced sets into tiles (`oamaruWorld.ts:4821`) can be deleted and every check stays green: Thames Street would cost 216,832 triangles against a limit of 235,000, Harbour Street 158,596 against 160,000. The Node test runs the function on a hand-made scene only. The harbour view cannot fail on the distance tiers at all.
  - `tools/visual/budget-baseline.json` (changed only by pull request 76): triangle limits fell everywhere and Thames draw calls fell, but the harbour draw-call limit rose from 1,356 to 1,550 (+14%, measured figure +4%), allowed programs rose 52 to 54 and harbour textures 122 to 124; headroom over measured went from 5% to 13-43%. The file's own note says not to raise a limit.
  - Silent passes in `tools/visual/refshots.mjs:179-194`: a view missing from the baseline is skipped; a missing `renderInfo` compares nothing; a missing baseline file only reports.
  - The baseline's measured `views` are already out of date: main measures 187,066 triangles and 53 programs on Thames Street 09:00 against the recorded 182,556 and 52; programs fail at 55.
  - The picture gate waits a fixed 6 s of real time while the game runs live, so the two green runs on main differ on the same code (worst block 12, then 13; the morning's limit of 12 would have failed the second).
- **Smallest fix:** a Node test on the real world that counts ground tiles and asserts no map-wide instanced set is left whole (sketch in the area E section); per-kind limits from `renderBreakdown().kinds`; fail on a missing view, missing `renderInfo` or missing file; step the game with `stepSim` instead of sleeping; put harbour draw calls back to 1,356 or record why 1,550.

### 14. The main-line train has no pitch, and the line climbs about 5% through the Severn Street crossing
- **Kind:** FAULT (visual; AGENTS.md §3.4 floating gaps). **Size:** on the Severn Street crossing the engine's ends are 0.16 m above and below the rails, the wagons' 0.12 m; worst 0.24 m at x -139.6. Thames Street is level.
- **Where:** `src/sim/oamaruWorld.ts:4929-4937` (the vehicle is set level at the rail height under its centre).
- **Evidence:** run of the terrain functions (`evidence/C/t6.mjs`); not seen in a picture.
- **How to show it:** `level-crossing`, drive to about (-150, -116) facing south, `runTrain('goods-pm', 60)`, look at the wheels on the Severn planks.
- **Smallest fix:** sample the rail height at both ends of each vehicle, place it at the mean and set its pitch from the difference.

### 15. No interpolation, and all mesh posing runs inside the tick
- **Kind:** FRAGILE (needs measuring on the Mac; size not measured here). **Size:** at 60 Hz a frame holds 1, 2 or 3 ticks when timing wobbles across a tick boundary, so affected frames show 50% or 150% of normal movement (one tick at 20 mph is 7.4 cm); modelled, not measured: 1 to 7% of frames at 59.94 Hz in bursts, 1 frame in 6 repeating the previous pose at 144 Hz. The car had this before today; the traffic is new. Separately, `traffic.update` poses every figure, limb, ground tilt and skinned horse on every tick: 2 passes a frame at 60 fps, 4 at 30, 9 to 10 on slow frames, where yesterday it was 1. Nothing reads out ticks per frame or milliseconds per tick.
- **Where (read):** `fixedTicker.ts:30`; `OamaruViewport.tsx:6275`, `:6365-6366`, `:5204`, `:4388`, `:4417`; `oamaruTraffic.ts:4123-6231`.
- **How to show it:** the console sampler in the area A section (a smooth run gives one displacement value; this gives three in ratio 1:2:3); `t=performance.now(); __oamaruQa.stepTraffic(1200, 1/120); (performance.now()-t)/1200` for milliseconds per traffic tick; `frameStats()` in `passengers-busy-street` with and without 4x CPU throttle.
- **Smallest fix:** take the frame time from the animation-frame argument; have the ticker tell the callback which tick is the frame's last and pose limbs and tilt only then; add ticks-per-frame and tick milliseconds to `frameStats`.

### 16. Rival cars follow no grip rule and no weather
- **Kind:** FAULT (balance, from the tyre merge; effect on a race not measured). **Size:** the player's hardest corner fell from 1.4-1.9 g to 0.81-0.83 g dry, 0.66 in rain, 0.43 in snow; a standing start on full lock reaches 25 mph in 6 s where it reached 36. Rivals are unchanged: `circuitDriving.ts` and `oamaruTraffic.ts` contain no grip, wetness or snow term (grep).
- **How to show it:** `race-grid-go`, one lap flat out dry, in rain, in snow; compare `racePosition` and the gap.
- **Smallest fix:** cap a rival's corner speed at `sqrt(grip × g / curvature)` with the weather grip multiplier.

### 17. The crossing plaque's "go there" point puts the player's car on the brewery dray's track
- **Kind:** FAULT (inferred from the numbers, not run). **Size:** the centres are 1.0 m apart sideways and the bodies overlap by 0.83 m; the dray slows to 1.15 m/s for the player and does not stop.
- **Where (read):** `src/sim/historicalBuildings.ts:421-422` (`approachX: -102`); the same pull request put its scenario cars at x -104.1 "between the brewery dray's two tracks" (`src/qa/scenarios/index.ts:1487`).
- **How to show it:** Pre-Race, Buildings, "Thames Street Level Crossing", wait up to 150 s, read `__oamaruQa.contactLog()`.
- **Smallest fix:** `approachX: -104.1`.

### 18. CI wiring
- **Kind:** FRAGILE / TEST-GAP. All read; timings from the CI records.
  - **Four of eleven merge commits never had a finished run on main** (1de8922, b385a51, 8133ae8, bb1ce71), because `cancel-in-progress: true` applies to pushes on main too (`ci.yml:9-11`). For three of them the same tree was tested green as the pull request head; the fourth is finding 1. Fix: `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`.
  - **"Car and cockpit shots" cannot fail**: `tools/visual/cockpitshots.mjs:179` prints its errors and exits 0; the road brightness of the gas lamps is printed, never asserted. Fix: `process.exit(errors.length ? 1 : 0)` and one brightness floor.
  - **The browser install is unpinned and uncached**: `playwright@1` floats; on 300474e the install step took 21 min 41 s of a 45-minute job (apt at 17.6 kB/s). Fix: pin the version, cache the browser, give the step its own 6-minute limit.
  - **`railway.test.mjs` and `crossingTraffic.test.mjs` run twice in every `npm test`** (`tests/harbourRail.test.mjs:4-6` imports both, and `package.json` now lists both): about 104 s. `npm test` takes 447 s; `tests/README.md:3` says "about 2 s". Fix: delete lines 4-6.
  - **Two lock files that disagree**: CI installs with `npm install` from `package-lock.json` (vite 8.4.2, esbuild 0.28.2) while the comment at `ci.yml:32` says the repo keeps `bun.lock` (vite 8.3.8, esbuild 0.25.12). Inferred: if AI Studio builds from `bun.lock`, the published game is built with a different vite than CI tested. Fix: `npm ci`, and state which file AI Studio reads.
  - All 31 test files are in the `npm test` list; no `skip`, `todo` or `only` exists anywhere.

### 19. Crash engine: outcomes that differ between Rapier and the old rules and are held by no test
- **Kind:** FAULT (small) / TEST-GAP.
  - **A gentle touch counts as an impact under Rapier only** (`rapierWorld.ts:469`: any speed change above 0.35 m/s sets `impactStrength` to at least 0.38; the old rules need 0.8 to 0.85 m/s for walls and posts). Between about 0.75 and 1.9 mph a square touch starts bystander reactions and stops courtesy recovering on one engine and not the other. Built-in side run; Rapier side inferred. No test reads `impact`.
  - **Brewery casks** (TOUCHES.md promises "a heavy speed-sapping jolt, steering deflection"): old rules reflect, then all speed × 0.42 with a yaw jolt; Rapier treats a 200 kg body with restitution 0.08, so the car loses about 28% of closing speed and turns only if hit off centre (inferred). The test asks only that a cask was struck.
  - **Each engine is tested on a different set of things**: the memorial, the wharf plunge and the steamer hull are tested in Node without Rapier; the three crash scenes the old rules fail (36, 22 and 31 mm; run) are asserted nowhere; the old rules have no browser run in CI although they drive every session until Rapier has loaded and after any failure.
  - **Nothing holds "an idle player is not shoved at GO"** under Rapier, which makes the player's car movable by 580 kg rivals.
  - The full side-by-side table (what each engine does for each kind of thing hit, and which rows are tested on which engine) is in the area B section.
- **Smallest fix:** per-kind impact thresholds in `CRASH`; a speed band assertion for the cask scene after deciding which outcome is wanted; one more CI row running the smoke test with `&contacts=builtin` until C-137 deletes the old rules; assert the stalled player moved less than 0.1 m in 5 s.

### 20. Drawing budget: blind spots in the rule itself
- **Kind:** FRAGILE / FAULT against §4.1.
  - **The tier distances do not know the picture's height** (`drawBudget.ts:383-388`): a hidden part is up to 6 cm across, which at the 47 m line is 0.8 px in CI's 600-px picture, 1.5 px at 1080, 2.9 px at 2160 and 3.9 px at 2880. On a high-density display eyes, ears and buttons 2 to 4 pixels across switch at the line (inferred). The picture proof ran at 960 × 600 and once at 1080.
  - **A second tile rule lives outside the "one place"**: `TRACK_CHUNK_M = 90` at `oamaruWorld.ts:1229-1247` cuts rails by arc length, then the shared rule cuts curved stretches again.
  - **Skinned and late-mounted models are not covered** (`drawBudget.ts:357-358`; actors are registered once at build): the two loose horses (9,000 triangles each) are drawn whole at any distance, and the three street-people models (skinned, shipped today, mounted nowhere) could not use the tiers as they stand; their specs name a 20 m swap that is not a number in `DRAW_RULES`. Room on Thames Street is 52,444 triangles: 17 near models or 61 distance models without shadows.
  - **Flower beds**: each of 144 blooms is its own actor and draw call, and all vanish together at 100 m (the bed at (-24, 22) is about 65 px wide there; inferred). Fix: one merged mesh per colour per bed.
  - Not covered by any budget: the player's car (33,824 triangles with shadows), each train (27,926; up to 55,852 with the shadow pass), passengers (8,000 to 8,500 each).

### 21. The train is solid only to the player's car
- **Kind:** FRAGILE. **Size:** for a lone road user the hold rule is sound (run: walkers, drays, cyclists and cars from every start distance against both train directions; none ended under the train). With outside interference a road user is driven through: there is no train-against-traffic contact on the old rules; the stop rule compares the centre, not the nose (run: a dray 2.0 to 4.55 m before the track is frozen with its nose in the train's path); after a 12 s jam the train reverses at up to 4 m/s with no look behind.
- **Where:** `railway.ts:119`, `:321-326`, `:343`; `OamaruViewport.tsx:4352-4364`, `:4385-4389`.
- **How to show it:** `level-crossing-race`, `runTrain('goods-up', 80)`, ram a waiting rival about 4 m over the stop line.
- **Smallest fix:** pass the traffic's positions into `railway.step` so the engine creeps for anything within 3.2 m of the track ahead, and behind when reversing.

### 22. Older faults carried into today's code (not regressions)
- **A parked car drifts sideways in wind** (run): 3.66 m in 60 s at 11 m/s wind, 6.19 m at 18.6 m/s, handbrake on or off; same before today. `physics.ts:584` with `tyres.ts:72`. Fix: leave the wind out of `wantedV`; it is already in `sideForce`.
- **With a brake held on a slope steeper than about 11% the car creeps** (run): 1.75 m in 30 s on the 17% grass slope. `physics.ts:533`, `:546`, `:558`.
- **Every brake press locks the rear** (run): the pedal's 3,450 N is above the rear's grip on every surface and keyboard and touch are on or off, so every stop above 1.2 mph gives the skid sound and, near a crowd, the skid line. Stopping from 20 mph: 14.8 m dry (0.275 g), 17.7 m rain, 24.9 m snow; rain costs only 19% of grip on macadam. Weight transfer is computed from the pedal's demand, not from what the road can give (`physics.ts:531-542`).
- **The harbour shunter's obstacle speed divides last frame's move by this frame's time** (`oamaruWorld.ts:4885-4886`, `:4918`): double speed after a 33 ms frame followed by a 16 ms one.

### 23. Numbers kept in more than one place
- **Kind:** FRAGILE (docs/TECHNICAL.md §2: one source). All read.
  - Crash tuning outside `CRASH` (AGENTS.md says "all tuning in `CRASH`"): `rapierWorld.ts:70-79`, `:149`, `:198-203`, `:290`, `:322`, `:338`, `:343`, `:401`, `:456`, `:469`, `:520`; `contactWorld.ts:48-49`; `looseProps.ts:25-89`; per-obstacle `restitution` values that Rapier ignores.
  - Prop collision shapes typed by hand beside the meshes they copy (`looseProps.ts:30-77` against `oamaruWorld.ts:758-895`); churn parts found by mesh index.
  - Three stall limits that must agree: `Math.min(0.08, rawWallDt)` (`OamaruViewport.tsx:6366`), `MAX_TICKS_PER_FRAME = 12` (`fixedTicker.ts:12`), `Math.min(0.1, stepDt)` (`:5780`). Live, at most 10 ticks run, so the ticker's own cap is unreachable.
  - Yaw inertia formula three times (`physics.ts:80`, `rapierWorld.ts:172`, `tools/tyreGrip/slides.mjs:31`); the tyre test's own car (`tests/tyreGrip.test.mjs:109`).
  - Railway: literals beside `LEVEL_CROSSING_ROADS` (`railway.ts:156`, `:72`); the Race brewery route as hand-typed coordinates not derived from the memorial's position (`oamaruTraffic.ts:3469-3485`); Arthur's barrier radius in the viewport and in the test.
  - Test copies of code tables: `tests/trafficContacts.test.mjs:21`, `tests/memorial.test.mjs:69-71`, `tests/crossingTraffic.test.mjs:79-83`, `tests/smoke.mjs:337`, `tests/drawBudget.test.mjs:133-138`.

### 24. Smaller items
- `stepArthur` and the skid probe step the car without Rapier (`OamaruViewport.tsx:2849`, `:2920`), so those QA probes always use the old walls.
- `stepSim` does not reset the ticker (after a 6 ms live frame, `stepSim(1, 1/240)` runs 1 tick; on a fresh ticker 0; run).
- A saved state's `world.contacts` goes into Rapier unchecked (`gameState.ts:1252`, `rapierWorld.ts:528-535`): too many props throws; a non-number poisons the world, which then drops to the old rules through finding 9.
- A prop that falls below the ground or leaves the town never sleeps, so is never put back until the next scene load (`rapierWorld.ts:493-497`; inferred). The put-back at 60 m can be seen: a crate is still about 14 px tall at 1080.
- The beam cone's bright end sits 21 cm above the head lamp (`modelTFittings.ts:269-270`; by hand, inherited offsets); the cone has scene fog on, so in mist it adds fog-coloured light.
- The keeper recomputes his flag's normals every 120 Hz tick by day wherever the player is (`crossingKeeper.ts:97-103`); a struck keeper never reacts but costs 9 courtesy (no `actorType`, `oamaruTraffic.ts:2411`).
- Severn Street has no keeper, call-out or flag; the footpath gap at the Thames crossing is `grass`, so the rails stand 5 cm proud there (inferred visual).
- QA hooks ship in the production bundle and open with `?qa=1` (`src/qa/qaGate.ts`); sim code imports `tagKind` from `src/qa`. A decision, since CI needs it; noted so it is a known one.
- AGENTS.md: "20 clickable heritage plaques" (there are 22); "v1.9.4" (package.json says 1.9.5); "one merged mesh per layer" for the fittings (8 layers plus 2 separate bowls).
- Street models: 738,320 bytes shipped and fetched by nobody; caps with almost no room (159,408 of 160,000 bytes; 2,950 of 3,000 triangles).

### Taste (not faults)
- The keep-out check for walkers looks at the car every second tick; a tick-rate change moves the threshold.
- The tyre model's front wheel angle is about half the steering angle, and the rear gives no straightening force in an ordinary slide; balance flipped from tail-out to front-runs-wide at full lock above 20 mph (run). Whether that is the wanted feel is a design call.
- One failed smoke step hides every later step.
- The keeper faces west along the track and never looks east.

---

## What the pull requests and docs claim, against the code

Contradicted (each is covered by the finding in brackets):
- docs/TECHNICAL.md:41 "frames only decide how many ticks run"; debt row "not deterministic in the live loop" removed (6).
- FIXES_AUDIT / ISSUES C-014, C-015 "skid marks, sound and scolding follow the tyres' sliding speed" (3); TECHNICAL §3 "only the engine, a slope, the wind or a blow can add energy" and "held by tests/tyreGrip.test.mjs" (10); "Braking hard in a bend still brings the tail round (about as far as before)": 123 degrees now against 163 before dry, 94 against 248 on snow (run).
- TECHNICAL §6.3 and AGENTS.md "every tuning number in `CRASH`" (23); test comments "held there by the test ... does not move the limit" (7); TECHNICAL §2 rule 3 "byte-identical ... this is tested" for saved states under Rapier (12).
- TECHNICAL:52 "Every road user asks one rule, `crossingHoldSpeed()`": the player, the Kiwi, dogs, sheep, cats, geese, the piper and beat constables never ask, and two further queue rules exist; "from two seconds before the train": 2.66 s to the middle of the road, 1.41 s to the near kerb (run).
- §4.1 / AGENTS.md "one module decides what is left out" (20); "lower limits in budget-baseline.json" and "losing either [tiles or tiers] fails CI" (13); "the outline moves by at most 1.5 cm": the test allows 3 cm.
- `ci.yml:17` "install and build take about 10 s (the browser usually 15 to 30 s more)": 21 min 41 s once today; `ci.yml:32` "the repo keeps bun.lock rather than package-lock.json" (18).

Could not confirm here (nothing committed that holds them, or not runnable without the packages): "60 updates a second gives a byte-identical 60 s trace before and after"; "over 90 crashes ... median difference 0.05 mph and 1 cm"; 58 of 58 crash scenes on Rapier and its tick time of 0.04 to 0.13 ms; "Arthur's whole demo lap stays within 0.2 m and 0.4 mph of the old one"; the pixel counts of the drawing-budget picture proof; "a drive into the memorial at 20 mph on both crash engines" (the script exists, is not in CI).

Confirmed by running or reading: the circuit-driving move is a pure move (line by line); people and animals run on unchanged code on both engines with no double or skipped impulse; the old rules pass 55 of 58 crash scenes with the three stated misses (35.7, 22.4, 31.0 mm); the tyre before/after tables, the halved braking-in-a-bend distance, "no creep at rest" on the flat in still air; train hold about 20 s (19.3 s), no trains on Sunday, the train creeps and never stops for good; memorial size and clear road each side; lights on the car unchanged at 2 spot lights; fittings match H-083.

---

## Removal checks: what would go unnoticed

Features whose deletion or breakage fails **no** assertion (read; the tyre rows by running):
- Fixed tick: the viewport stepping traffic and contacts per tick; the per-60 scaling of per-update constants; the horn and bad-driving latch; the courtesy cooldown on tick time.
- Crashes: `impactStrength` from a Rapier hit; homing, coast and scrub of shoved vehicles; `reset()`, `capture()`, `restore()` of the Rapier world; the put-back of props; `loosePropMeshes.ts` (the drawn prop following the body, churns splitting); a shoved vehicle being drawn; the tick-time limit; walls, posts and vehicles on the old rules in the browser.
- Railway and memorial: the crossing wiring into the traffic; Arthur waiting at the crossing in the game; racers held, in the browser; the keeper's lines, lamp and flag; the hut's collider; the rail bump; the drawn train; both plaques; a crash into the memorial on either engine; the timetable's window wrap, running clock and one-train-at-a-time rule.
- Tyres: the spin help's size and cap; the "spinning" rear mode; the corner reaching the grip (only the upper side is held); front slide shown; load transfer size; rear-only brakes and any absolute stopping distance; grip of cobbles in the wet, gravel, wharf, grass, mud; the frost factor; the skid line following the tyres.
- Drawing: the instanced tiling call; the tier calls for the recording camera and the paused frame; the field-of-view factor (every check runs at 50°; in the cockpit at 64° the lines are at 33.6 m and 74.6 m); the values of `hiddenRadiusM` (anything from 0.017 to 0.107 passes) and `outlineErrorM`.
- Car fittings: beam cone placement and left/right symmetry; the lamps following the body; the script's shape beyond its bounds.
- CI: the cockpit-shots part going red on its own errors; the budget comparison for a view missing from the baseline.

---

## Area sections (detail and test sketches)

### Area A: fixed tick and circuit driving (pull requests 70, 71)
- Ticker facts (read, run): over 12 owed ticks the excess is dropped, under the cap the remainder carries over; paused frames reset the ticker; scenario jump resets it; order in a tick is car and railway, contacts against the traffic as it stood one tick earlier, then traffic.
- Console sampler for finding 15 (Race after GO, steady speed):
  ```js
  const d=[];let p;const f=()=>{const a=__oamaruQa.snapshot().actors.find(a=>a.kind==='car');
    if(p!=null)d.push(+(a.progress-p).toFixed(2));p=a.progress;
    d.length<900?requestAnimationFrame(f):console.log(d.reduce((h,v)=>(h[v]=(h[v]||0)+1,h),{}))};requestAnimationFrame(f)
  ```
- Test sketch for bit-equal tick time:
  ```js
  const times = (hz) => { const tk = createFixedTicker(); const out = []; let el = 0;
    for (let f = 1; f <= hz * 20; f++) { el += 1 / hz; tk.advance(1 / hz, el, (dt, t) => out.push(t)); } return out; };
  assert.deepEqual(times(144), times(60));   // fails today
  ```
- Weak assertions: `tests/circuitDriving.test.mjs:43` accepts a pass 2.7 m from a cart where the two circles touch at 3.3 m; `tests/trafficFixedTick.test.mjs:132-135` brackets the walker keep-out only as "0 hits at 3 mph, some at 7"; with Rapier on, no assertion covers a person or animal contact through the default path (`contactWorld.ts:130`).
- When the contact world throws in `beginTick`, that tick's car step and its people contacts are skipped while the traffic still ticks (`contactWorld.ts:122-129`).

### Area B: Rapier crash engine (pull request 74)
- Loading: until Rapier resolves, the old rules run; a failed load or a failure while driving is caught and warned, not shown. A race can start on one engine and continue on the other. The world is stepped only from the fixed tick with a fixed step; no clock or `Math.random` in the area.
- Coupling: no double counting found; continuous collision detection and a 0.4 m look-ahead are on; at 20 m/s the car moves 0.17 m a tick against a thinnest solid of 0.12 m.
- Side by side (short form; R = Rapier, O = old rules):

| Thing hit | Difference in outcome | Tested on |
|---|---|---|
| Building wall, blockade | R keeps more speed on a glancing hit and adds spin; O: 25 mph square leaves 0 | both in Node; O not in the browser |
| Lamp post, bollard | as walls | both |
| Crate, bales, churns, barrow | O: 20 mph to 0.3 mph (fixed circles); R: drives on, prop thrown | R only |
| Rival car, moving dray | R: both move and turn; O: 20 mph into a rival's side leaves 1.6 mph, nobody turns | R; O only printed |
| Parked car | R: stays where pushed (finding 5); O: immovable | both |
| Train | jammed against the terrace: R up to 114 mm for 13 ticks, O up to 1.18 m | R; O only printed |
| Brewery cask | finding 19 | R: struck only |
| People, animals | same code on both | both |
| Memorial, keeper's hut | as walls, same table | neither holds the hit |
| Harbour edge, town's edge | none | both |

- Test sketch for finding 5:
  ```js
  await withTraffic((traffic) => {
    traffic.setShovable(true);
    const obs = traffic.getObstacles();
    const parked = obs.find((o) => o.kind === 'parked-car' && Math.abs(o.x + 16) < 0.1);
    Object.assign(parked.shove, { x: 0, z: 3.7 });
    let deepest = 0;
    for (let i = 0; i < 120 * 120; i++) {
      traffic.beginFrame();
      traffic.update(1 / 120, i / 120, 0, false, { x: 150, z: 150, yaw: 0, speedMps: 0, badDrivingIntensity: 0,
        hornJustFired: false, surface: 'macadam', trialMode: 'pre-race', nightFactor: 0, lapCount: 0, crossings: [] });
      for (const o of obs) if (o !== parked && o.box && o.kind === 'vehicle')
        deepest = Math.max(deepest, carPenetration(o, { kind: 'box', x: parked.x, z: parked.z, yaw: parked.yaw, shape: parked.box }, o.box).depth);
    }
    assert.ok(deepest < 0.05);
  });
  ```
- Test sketch for finding 12 (reused world):
  ```js
  const scene = CASES.find((c) => c.id === 'rival-side-offset-20mph').scene;
  const fresh = createRapierWorld(); const a = drive(fresh, scene); fresh.dispose();
  const used = createRapierWorld();
  drive(used, CASES.find((c) => c.id === 'pinned-parked-car-25mph').scene); used.reset();
  const b = drive(used, scene); used.dispose();
  assert.deepEqual(b.trace, a.trace);
  ```

### Area C: railway, level crossing, memorial (pull requests 73, 79)
- Timetable clock: fixed tick plus the shown hour; on a standing clock the railway runs from the shown hour to +2 h, wraps to -1 h and repeats every 450 s. Only goods and yard trains have stock; shown hours before 04:18, 09:58 to 10:24 and after 17:28 have no train. At 14:00 a Tuesday and a Saturday run the same two trains.
- Who asks `crossingHoldSpeed()`: drays, rival cars, cyclists, racing animals, the brewery dray, the one walker route that crosses, Arthur (through a barrier). Not: the player (no gates exist), the Kiwi, dogs, sheep, cats, geese, the piper, beat constables.
- Train: 23.1 m, 6 m/s, integrated per tick; road closes 84 m ahead (14.0 s), closed 19.3 s in all.
- Road island: with no other user every lane passes the memorial at every speed tried (run); lanes close at ±3.95 m and no footpath is touched.
- New scenario ids: `level-crossing`, `level-crossing-drive`, `level-crossing-race`; all need `__oamaruQa.runTrain(id, metres)` (ids that cross: `goods-early`, `yard-out-am`, `goods-up`, `yard-out-pm`, `yard-in-pm`, `goods-pm`). There is no scenario for the memorial.
- Jam rule: in `tests/railway.test.mjs` every car has no yaw, so the jam rule (`railway.ts:335-345`) never runs there; it is exercised only in `tests/raceContacts.test.mjs`.

### Area D: tyres and car physics (pull request 77)
- One-call sketch for finding 10:
  ```js
  const car = { massKg: 580, yawInertia: 580 * 1.27 ** 2 * 0.88, frontArm: 1.3208, rearArm: 1.2192, maxCurvature: Math.tan(0.56) / 2.54, spinDamping: 3.4 };
  const dt = 1 / 120, W = 580 * 9.81, u = 15.2, v = 7.5, yawRate = 2.7;
  const ks = (Math.tan(0.56) * (1 - u * 0.014)) / 2.54;
  const o = solveTyres(car, { u, v, yawRate, steerCurvature: ks, sideForce: 0, frontMax: 0.84 * W * 0.48, rearMax: 0.84 * W * 0.52,
    rearLong: 0, lockedRear: null, wantedV: v * (1 - 5.4 * 0.84 * dt), wantedYawRate: Math.min(u * ks, yawRate + 8.5 * dt) }, dt);
  assert.ok(o.frontSlide < 1 || o.frontUse > 0.5);   // fails: slide 6.78 m/s, use 0.00
  ```
- Sketch for the wind drift (finding 22):
  ```js
  const car = createInitialVehicleState(); Object.assign(car, { x: -124, z: -152, yaw: 0, vx: 0, vz: 0 });
  for (let i = 0; i < 7200; i++) stepVehiclePhysics(car, { ...COAST, handbrakePos: 1 }, 'standard', { ...WEATHER.dry, weather: 'windy', windMps: 18.6 }, 1 / 120, 'pre-race');
  assert.ok(Math.hypot(car.x + 124, car.z + 152) < 0.05);   // fails: 6.19 m
  ```
- Friction circle: applied to the vector, not per component; 400,000 random moments at 1/120 s gave none above the limit and no NaN, including zero load, zero speed and reversing (run).
- Which tyre assertion notices which change (run in a copy): grip × 2 in the table is noticed only by the "as before" table and the braking-in-a-bend test (macadam by 0.01 degree); wet set equal to dry is noticed by two tests; the rear circle removed is noticed by the 20,000-moment test.
- `tools/tyreGrip/run.mjs`'s table is stored nowhere and run by nothing; ISSUES.md quotes its numbers by hand.

### Area E: drawing budget, lamps, street models (pull requests 76, 72, 75, 86)
- Node test sketch for finding 13 (real world, with the document stub of `tests/sim.test.mjs:405-518`):
  ```js
  const world = buildOamaruWorld(mockTextures, false);
  let tiles = 0, whole = 0;
  world.group.traverse((o) => {
    if (o.name === 'terrain') tiles = o.children.length;
    if (o.isInstancedMesh && o.frustumCulled) {
      o.computeBoundingSphere();
      const tris = ((o.geometry.index ?? o.geometry.attributes.position).count / 3) * o.count;
      if (tris >= DRAW_RULES.instanceMinTriangles && o.boundingSphere.radius > DRAW_RULES.instanceTileM) whole++;
    }
  });
  assert.equal(tiles, 168);
  assert.equal(whole, 0, 'a map-wide instanced set was left whole');
  ```
- Tiers: 5% hysteresis (47.25 m out, 42.75 m back at 50°); per frame per actor one matrix update, one distance, two compares, no allocation.
- `renderBreakdown` renders the scene once more through a temporary wrapper and restores it; hooks exist only with `?qa=1` or in dev.
- Lamps: 2 spot lights as yesterday, no shadows, always in the scene at intensity 0 by day (inherited); the gas beam is two 14-triangle additive cones shown at night; +4 materials, no texture. No Z-fighting found by reading.

### Area F: tests and CI as a whole (pull request 87 and all)
- Push runs on main today:

| Merge | Push run on main |
|---|---|
| 1de8922 (70) | cancelled by the next merge after 48 s |
| 8ddbe5f (71) | success, 9.3 min |
| adf262a (72) | success, 11.0 min |
| d06206d (73) | success, 13.1 min |
| e0cf055 (75) | success, 24.1 min |
| 6092e67 (74) | success, 17.9 min |
| b385a51 (76) | cancelled at the job's 30-minute limit |
| 8133ae8 (77) | cancelled by the next merge |
| bb1ce71 (79) | cancelled by the next merge (finding 1) |
| f5a4ff7 (87) | success, 9.0 min |
| 300474e (86) | success, 36.4 min |
| 101605c (93) | success, 10.2 min |

- The `all` job cannot be green with a red part (read; seen red on other branches). Not confirmed by any run: what it reports when the whole run is cancelled.
- Smoke test: no allow-list for console errors on the main, tablet and race pages; `console.warn` is never read; no fixed sleeps; 6.8 to 14 min.
- `tests/trafficHarness.mjs` builds the real traffic with real three.js; not present there: the world's buildings as meshes, the shunter, the viewport loop, audio, passengers, Arthur.

---

## The five checks tonight's Mac run should do first

1. **Race start, twice, W held for 30 s** (findings 1, 2, 9). Watch for any visible jump of the car or a rival in the first seconds. Then read `__oamaruQa.contactEngineNow()` (expect `'rapier'`) and look in the console for "Contact engine failed" or "did not load". This settles whether the red run was the test or the game.
2. **Skid in a front slide** (finding 3). `loadScenario('snow-traction')`, full lock through the corner; then `night-rain-thames` at 20 to 25 mph. Expect scrub sound, wheel slip about `[1, 1, 0, 0]`, and no skid line or dense marks.
3. **Level crossing** (findings 4, 8, 14). `loadScenario('level-crossing')`, time preset Cycle, five minutes: note the train id and shown hour at each closure. Then `level-crossing-race` with `runTrain('goods-up', 80)`: do the rivals stop behind the keeper and drive on after? Then a train on the Severn Street crossing (`runTrain('goods-pm', 60)` from about (-150, -116)): wheels against rails.
4. **Pushed parked car, and the same scene twice** (findings 5, 12). Harbour Street: push the parked car at (-16, -5.2) into the lane, back off 20 m, watch the next rival and dray. Then `thames-north-blockade`, W held, `stepSim(600)`, note the car; knock a crate elsewhere; load the same scenario again, repeat, compare x, z, yaw.
5. **Smoothness and cost on the real display** (findings 15, 20). Race after GO at steady speed with the console sampler from the area A section (more than one displacement value means uneven ticks per frame); `stepTraffic(1200, 1/120)` timed for milliseconds per tick; then `thames-north-blockade` approached from 120 m in chase view and in the cockpit, with `devicePixelRatio` and canvas height noted: do faces and buttons switch at the tier line?

Files: this review is `/mnt/project-files/extra-2026-12-24/code-review/review.md` and `extra/2026-12-24/code-review/review.md` on the qa branch; scripts and the readers' first lists are in `evidence/` beside it.
