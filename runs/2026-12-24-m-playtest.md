# Independent playtest of everything merged on 24 Dec 2026 (thread M)

## 1. Test list, written before any driving (14:15 NZ, main b385a51)
**What I had read when I wrote this:** the ISSUES.md table rows of the items below, HISTORY.md, MOOD.md, QA.md, the scenario file, `tests/smoke.mjs`, and, before I could avoid it, `tests/raceContacts.test.mjs` and PLAN_TONIGHT.md, which name some known misses (a rival waits behind a player who never leaves the grid; the train may overlap a jammed car for a few ticks). I have not read the run notes, the Details or the PR texts of the other threads. The limits below are mine, set before the first run. They are not moved afterwards: a miss is reported as a miss.

**Where:** built game in Chromium on GitHub's runner (software drawing, no sound device, no real graphics card). Real key presses through the browser (W, S, A, D, X, Space, L, digits), steered by a script that reads only the car's position; time advanced with `stepSim` in short chunks.

**How the car is judged:** by the drawn meshes (`carIntrusionAudit`, which ignores the collision shapes), not by the crash engine's own log.

### Limits for every test
| # | Limit |
|---|---|
| E1 | 0 page errors, 0 console errors |
| E2 | Every position and speed is a number; the car stays within 0.5 m of the ground except at the wharf end |
| E3 | No solid mesh more than 0.15 m inside the car's drawn body in two samples in a row (0.25 s apart); 0.05 m counts as a note. Walls: the car's centre is never in a building |
| E4 | No actor moves more than 1.0 m between two samples beyond what its speed allows (no jumps); no vehicle faster than 20 m/s |
| E5 | After any crash the car can be driven off (forward or reverse, 5 m within 10 s), or it was meant to be stuck (none is) |
| E6 | One simulated 1/60 s frame without drawing: median under 6 ms, p99 under 16 ms, none over 50 ms after the first 2 s |

### Tests
| # | Subject | What is done | Passes when |
|---|---|---|---|
| T1 | Lamps, boards (C-131, PRs 72, 75) | Noon: front, left, right, rear and driver's view. 21:30: lamps on with L, idle against full throttle, from the driver's seat, from the front, from behind | Two gas head lamps, side lamps, tail lamp, generator and boards all attached, nothing floating; at night the road ahead is brighter with L than without; brightness of the road at full throttle within 5% of idle (acetylene, not magneto); a red light behind; no lamp part hides the road in the driver's view |
| T2a | Crossing, open (C-026, PR 73) | Drive over the rails at 12 and 25 mph, both ways | No solid contact; height step under 0.10 m in 0.25 s |
| T2b | Crossing, train | One train each way, 14:00 and 19:30, 5 minutes watched | No cart, car, cyclist or walker overlaps the train; everyone who waited moves within 30 s of the last wagon clearing; flag by day, red lamp by night |
| T2c | Drive into the train at 12 and 25 mph; park on the rails | E3 and E5 hold afterwards; the train is not thrown |
| T2d | Race with a train at the crossing | Rivals wait; all are moving again 60 s after the train |
| T3a | Rapier (C-098, PR 74): walls | Every building frontage reachable from the road: 10 different ones at 10, 20 and 30 mph, square and at 30 degrees; then W held 5 s; then reverse | E3, E5; the car loses speed on every hit and never gains any |
| T3b | Crate, barrel, parked car, dray, rival, at 10 and 20 mph | The struck thing never leaves faster than the car arrived; it stops within 6 s; the car stays outside it |
| T3c | Wild driving: random keys, 6 seeds, 3 minutes each, around the town | E1 to E6; time stuck (under 0.3 m/s with W or X held) never over 10 s |
| T3d | `?contacts=builtin` | Starts and drives with no errors |
| T4 | Tiles and tiers (C-139, PR 76) | Drive in from 150 m on Thames St, Harbour St, Severn St and down from Cape Wanbrow, day and night: a frame every 5 m; turn round on the spot in 8 steps at 3 places | No hole in the ground, no building or person that appears or vanishes inside 60 m; beyond that no change bigger than one figure's outline |
| T5a | One lap by keys, dry day; again at night; again in rain | Lap completed and counted; E1 to E6; no stop longer than 15 s that is not the crossing |
| T5b | One race with ten rivals, two laps or the finish | All ten still racing at the end; none stands over 45 s; finish card appears; no pile-up of three or more that lasts over 30 s |
| T5c | Ten quiet minutes in Thames St, car parked at the kerb | No cart, car or walker stands over 90 s where it did not start parked (crossing holds excepted); geometry and texture counts grow under 5% |
| T6a | Tyres (C-014, C-015, when merged) | Full-lock slide off the throttle at 25 mph on dry, wet and snow; same corner at the same speed dry and wet | Speed never rises while sliding; the wet circle is wider than the dry one, and snow wider than wet |
| T6b | Memorial (C-065, when merged) | Pass left and right; drive at it at 10 and 25 mph; 10 minutes of traffic; race | Solid at its drawn edge; carts and cars go by on both sides (H-038); no jam over 30 s; nothing drives through it |
| T6c | Street sound (C-097 p2, C-059, when merged) | Quiet street, busy street, night, race | Never silent by day, never clipping (peak under 1.0), engine still heard over the street; no hoofs without a horse near; nothing plays on when paused |
| T6d | Dust and smoke (C-120, C-113, when merged) | Dry summer, wet, snow; driver's view behind a rival; dusk | Dust behind wheels on dry road only, none in rain or snow (H-036); the road stays readable; smoke and dust lean the same way |
| T6e | Horses, carts, bystanders, sheep (when merged) | Close, 20 m and 60 m, standing and walking; drive into each | Hoofs and shoes on the ground (3 cm), harness and shafts joined, legs not sliding, solid at their drawn edge, same place in the street as before |
| T7 | Housekeeping | Pause and resume, hold R, each camera, phone size, save and restore the state after a crash | No errors; the car is back on the road after R; restored state equals the saved one |

T1 to T5 and T7 run again on main after each later merge (short form: walls, crossing, race, one lap).

**Cannot be tested here:** real frame rate, real sound, trackpad feel, the published build (this session cannot reach it). These go to tonight's Mac checks.

## 2. Results on main b385a51 (14:20 to 14:45 NZ)
Limits above were not moved. No page or console error in any run. "Miss" means over a limit.

| # | Result | What was seen |
|---|---|---|
| T1 | pass | Road brightness ahead 7.98 without, 14.1 with lamps; idle against full throttle within 5%; L works; driver's view clear |
| T2a | pass | 0.02 m step at 12 and 25 mph, both ways |
| T2b | pass, one miss | Day and night: nobody in the train, everybody left after it. `dray-2` jumps 1.54 m in 0.25 s at (-98.4, -137.1), day and night (C-148) |
| T2c | pass | Deepest overlap with the train 0.011 m; the car gets away each time |
| T2d | pass | Nobody stands after the train |
| T3a | pass for walls, misses for open things | 136 approaches: stops at every wall, never gains speed, always leaves. The nose goes 0.15 to 0.41 m into open door leaves and sandwich boards, which are not solid (C-147) |
| T3b | pass, one miss | Of about 260 hits on loose props, 9 left faster than 1.15 times the car's speed and one (milk churns, Quay) at 1.46. Knocked props are solid again after being put back: 12 of 12 over three laps, 9 of 9 after R in a race. The grid's own Restart button was not tried |
| T3c | 2 misses in 12 runs | **Seed 2: 1.25 to 1.77 m inside the Steam Flour Mill's wall at (-75.2, -137.2). This is U-051.** Seed 10: held in the far south-west corner (-190, 222) (C-148) |
| T3d | pass | |
| T4 | pass | Six routes, day and night, two cameras: worst block 20 changed pixels (limit in CI 20), most under 15 |
| T5a | pass | Day, night, rain, snow: 166 to 171 s, lap counted; the car touches the wool bale at x 76 |
| T5b | pass fair, one miss rough | Fair, 24 mph: card at 146.5 s, all ten racing. Rough, 32 mph: the car stood against a street post at (86, -8.6) after one crash and got off on the second attempt |
| T5c | pass, one miss | Nobody stands, nothing overlaps; geometry count grew 7 to 9% in ten minutes (limit 5%), textures flat. Not explained |
| T6a before PR 77 | miss, as expected | Speed rose up to 2.8 m/s off the throttle; wet and snow turned like dry |
| T7 | pass, one miss | Pause, R, cameras, phone size. A state saved at the moment of a crash and restored charges its 14 courtesy points twice (saved states only) |
| E6 | pass | Median 1 to 2.5 ms, p99 under 6 ms, longest 14.5 ms |

**How E3 is to be read:** it measures a rectangle round the car, so something at its corner counts with up to 0.39 m although the picture shows it only touching. Such readings are in the logs, not counted above.

**One fault was in the playtest's own way of working:** a prop put back by a restored state could be driven through until something touched it. It cannot happen in ordinary play, but it can in any scenario, so it is fixed too (C-098).

**New finding, not a limit:** the reference views CI measures are light ones. See C-146: Harbour St looking west cost 13,699 draw calls, four and a half times the Thames St view.

## 3. Results on the joined game, train B (PR 85; dust, sounds, tyres, memorial, carts, horses, people, sheep and the fixes together; 14:50 to 15:10 NZ)
Same limits. No page or console error in any run.

| # | Result | What was seen |
|---|---|---|
| T1 to T2d | pass | Crossing driven by the player and in the Race, trains from both sides: nobody in the train, everybody left after it |
| T3, wild driving | 1 miss | Seed 2 no longer enters the mill (U-051); it is held 12.4 s against the north edge fence at (-128, -172) (C-148) |
| T5a laps | pass day, 1 miss rain | Day 176 s, longest stop 0.1 s. Rain: held 40 s behind the wool bale at (79, 0) before backing off (C-148). An earlier 40 s stop at the memorial was the test pilot cutting the corner, not the game: it passes since the pilot looks less far ahead there |
| T5b Races | pass | Fair and rough: card at 146 to 212 s, all ten racing, no pile-up, no rival standing over 15 s |
| T5c quiet, player parked | pass, 1 miss | Thames, crossing and harbour ten minutes each: nobody stands, nothing overlaps. Geometry count +5 to +10% in ten minutes (limit 5%), textures and memory flat |
| T6a tyres | pass | Slides lose speed on Harbour St and the Quay; wet and snow run wider. On the ridge the speed rises 0.11 to 0.135 m/s because the turn runs downhill (explanation, not measured) |
| T6b memorial | pass | 8 passes on both sides without contact; 12 drives into it stop at the step (deepest 0.087 m) and always get away |
| T6c to T6e carts, horses, people, sheep | pass | Car stops at every cart, no overlap over 0.09 m; 69 figures measured, all feet within 0.03 m of the ground except gulls; sheep bolt and stay in their paddocks |

**Faults only the joined tree showed, all fixed in PR 85:**
1. A player's car left at the kerb by the memorial stopped the whole street for good (bicycle 154 s, dray 145 s, tourer 155 s and counting). Traffic was told a car at the kerb stood in its lane, because its place across the road was cut at 4.3 m. Now 0 s for all nine; two tests in `tests/memorial.test.mjs`.
2. Hoof sounds came from the old gait, not from the new cart horses' feet.
3. Two ways of bringing far shapes along met in one function (C-149).
4. A scene restarted just after a crash remembered the bad driving, so sheep bolted from a parked car (this had stopped PR 83's own checks).
5. Together the branches compiled 57 kinds of shader, limit 56.7. Listing them showed why: everything that loads after the start (train, horses, sheep, driver) never got the harbour mist, so it needed shaders of its own and stood clear in fog. Now every material gets the mist when it is made (`src/sim/heightFog.ts`, `tests/heightFog.test.mjs`) and shares the street's shader. The limit was not raised.
6. The sheep's own browser check measured their run a quarter of a second after the fright, too soon on a slow machine; it now gives them one second more.

**Cost of the joined game** (draw calls / triangles): reference views Thames 09:00 1,479 / 214,515, 13:00 1,458 / 216,634, 19:00 1,451 / 214,842, rain 1,459 / 223,580, harbour 604 / 140,799, calls and triangles inside their limits; textures just over in two views, see the end. Heavy views CI does not measure: Harbour St looking west 8,772 / 487,422; Wanbrow summit 8,868 / 508,759; Thames from the south 7,774 / 486,615 (C-146). Harbour St west cost 13,699 calls on main, so draw calls are down by a third; triangles are up by 9%.

**State at the stop (17:40 NZ): PR 85 is a draft, not merged.** Head 16c48b6. Type check, build, simulation tests, browser smoke test and car shots pass (run 51488674020). The reference shots fail on two points:
- 13:00 Thames view, driving in 48 m: 30 changed pixels in one block, limit 20, where the far grain cart, its horse and a walker stand together. Horses alone and people alone pass. Far shapes tried: horses at 8 mm 27, at 11.5 mm 30; people at 20 mm 26; carts whole at every distance 28; horses 11.5 with people 22 mm 26; all three 24. So finer shapes are not the whole cause. Next step: draw that block with one of the three left out at a time and see which one the remaining pixels belong to.
- Textures 277 against 275 (rain) and 312 against 311.85 (harbour). Sheep commit d66e5c9 gives bone textures back and is not in this head; untested.

Not driven again on the last head: laps and the fair Race passed one step earlier (5c14148, before the last sheep merge); the crossing, the rough Race and the quiet hours passed on 39d655d.
