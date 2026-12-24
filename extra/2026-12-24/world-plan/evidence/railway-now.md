# Railway: what the game has now and what a 1914 Oamaru railway still lacks

Read from `main` at commit 300474e on 24 Dec 2026. Planning note only: nothing in the repo was changed.
Numbers come from the code or the docs named beside them. Anything worked out from those numbers and not written in the repo is marked **(inferred)**. Lengths and arc positions were recomputed with `/tmp/world-plan/calc.mjs`, which copies the segment tables of `railway.ts` and `harbourRail.ts`; the repo's own tests were not run (no `node_modules` here).

Pull request 91 (branch `claude/project-thread-mv74br`, one commit cfbf0c5, C-156) is **not** in this commit. What it adds is listed in section 6.

---

## 1. Axes

| Fact | Evidence |
|---|---|
| East is +x (the harbour), north is -z | `src/sim/railway.ts:11`, `src/sim/harbourRail.ts:13`, `tools/visual/trainshots.mjs:7-8` |
| Yaw 0 faces +z (south), yaw pi/2 faces +x (east) | `tools/visual/trainshots.mjs:7-8` |
| Rail vehicles: local +Z is forward, heading = `atan2(tx, tz)` | `src/sim/railStock.ts:9` (header), `src/sim/oamaruWorld.ts:1550`, `src/sim/railway.ts:362` |
| Road direction for the crossing rule: +1 is south (+z), -1 is north | `src/sim/railway.ts:106` |
| Height is y; a vehicle's origin is 0.025 m under the rail top | `src/sim/railStock.ts:32`, `src/sim/oamaruWorld.ts:1547-1548` |

The game's street grid is not the real town turned to these axes. In the game Itchen Street lies north of Harbour Street (`ROAD_RIBBON_SPECS`, `src/sim/terrain.ts:569-583`: itchen z -74.8 to -61.2, wansbeck z 110.8 to 125.2), and the level crossing is 29 m north of the Itchen corner (`railway.ts:8-9`). So a source that says "south end of Thames Street" does not give a game coordinate by itself (see the creek bridge, 5.6).

---

## 2. Track geometry now

Gauge: `NZR_HALF_GAUGE = 0.5335` (`harbourRail.ts:18`), so 1.067 m between rails (H-007 verified). One shared path maker, `makeRailPath()` (`harbourRail.ts:62-98`). Three paths, all single track.

### 2.1 Main line, `MAIN_LINE_SEGMENTS` (`railway.ts:23-33`), length 531.81 m

| # | Kind | From (x, z) | To (x, z) | Radius | Length | Starts at s |
|---|---|---|---|---|---|---|
| 0 | straight, running east | 30, -198 | 75, -198 | | 45.00 | 0 |
| 1 | curve to the south | 75, -198 | 95, -178 | 20 (centre 75, -178) | 31.42 | 45.00 |
| 2 | straight, running south "along the reclaimed land by the seawall" | 95, -178 | 95, -129 | | 49.00 | 76.42 |
| 3 | curve to the west | 95, -129 | 70, -104 | 25 (centre 70, -129) | 39.27 | 125.42 |
| 4 | straight, running west at `MAIN_LINE_Z = -104` (`railway.ts:20`) | 70, -104 | -196, -104 | | 266.00 | 164.69 |
| 5 | curve to the south | -196, -104 | -226, -74 | 30 (centre -196, -74) | 47.12 | 430.69 |
| 6 | straight, running south | -226, -74 | -226, -20 | | 54.00 | 477.81 |

- s rises from the station side (north-east) to the south end (west) (`railway.ts:22`, `239`).
- Limits of the drivable world: `WORLD_EDGE = { minX: -190, maxX: 180, minZ: -172, maxZ: 222 }` (`terrain.ts:333`). The line is inside them from s 82.4 (95, -172) to s 424.7 (-190, -104): **342 m of the 532 m** (inferred). The first 82 m and the last 107 m lie outside, on terrain that is still drawn: the ground mesh is 480 x 560 m centred on (-15, 24), so x -255 to 225 and z -256 to 304 (`oamaruWorld.ts:157-160`).
- **North-east end, (30, -198):** the rails simply stop in open ground, 26 m north of the world edge. No buffer stop, no station, no tunnel, no fog of its own. A train going south is switched on with its engine at s 20.04, (50.04, -198), and its last wagon at s 0.5 (`S_START`, `railway.ts:233`, `282`); a train going north is switched off there (`railway.ts:346-350`; visibility is one flag, `oamaruWorld.ts:4929-4932`). What hides this is a row of nine macrocarpas at z -184, x 22 to 86 every 8 m (`oamaruWorld.ts:4489-4492`), placed with no source ("Our placement: no source for shelter belts at these spots", `oamaruWorld.ts:4488`; MOOD §3 line 154, U).
- **South end, (-226, -20):** the same. Rails stop in open ground 36 m west of the world edge. Trains appear or vanish with the engine at s 511.77, (-226, -40.04) (`S_END`, `railway.ts:234`). Hidden by eleven macrocarpas at x -196.5, z -98 to -18 every 8 m (`oamaruWorld.ts:4490`).
- The only general haze is the scene's `FogExp2` of density 0.0042 (`OamaruViewport.tsx:714`); nothing fades the train in or out.
- Whole run end to end: 491.7 m at 6 m/s = 82 s (inferred from `TRAIN_SPEED_MPS`, `railway.ts:223`).
- Ground under the track: rails and sleepers only. Sleepers every 1.6 m where the ground is not road, planks or gravel (`oamaruWorld.ts:1285-1295`); **no ballast is drawn** (the word appears only in a comment, `oamaruWorld.ts:1210`). Grass and tussock are kept off within 1.7 m (`isNearRailway`, `railway.ts:49-52`; `terrain.ts:963`).
- The boundary fence follows `WORLD_EDGE` 1.8 m outside it (`boundaryFence.ts:10`, `29-40`) and has **no opening for the railway**. From its formulas, one post stands at (95.04, -173.80), on the centre of the track, and the wires cross the track at x -191.8 between posts at z -105.04 and -102.05 **(inferred; not seen in a picture)**.
- Buildings beside the line (`WORLD_COLLIDERS`, `terrain.ts:335-348`): the two Itchen terraces end at z -102, 2 m south of the track centre; the Steam Flour Mill is x -92 to -62, z -136 to -112, north of it. The test allows 1.4 m (`tests/railway.test.mjs:44-48`).

### 2.2 Harbour link, `HARBOUR_LINK_SEGMENTS` (`railway.ts:35-42`), length 105.19 m

| # | Kind | From | To | Radius | Length |
|---|---|---|---|---|---|
| 0 | curve leaving the main line | 95, -140 | 97.75, -125.42 | 40 | 14.92 |
| 1 | reverse curve | 97.75, -125.42 | 100.5, -110.85 | 40 | 14.92 |
| 2 | straight, running south | 100.5, -110.85 | 100.5, -35.5 | | 75.35 |

- Leaves the main line at (95, -140) and meets the harbour line at (100.5, -35.5), the start of the quay straight (`railway.ts:37`; test `railway.test.mjs:35-40`).
- It crosses the east end of Itchen Street (ribbon x to 102, z -74.8 to -61.2) and runs in the quay road from z -95 (`terrain.ts:574`, `580`). The wheel bump is felt from z -95 to -35.5 (`railway.ts:157`).
- **No train ever runs on it.** The main-line train is placed only by `MAIN_LINE.at()` (`railway.ts:324`, `359`) and the shunter only by `harbourRailAt()` (`oamaruWorld.ts:1542`). No points are drawn at either junction: `layTrack` lays each path's two rails over the other's (`oamaruWorld.ts:1297-1300`) **(inferred)**.

### 2.3 Harbour line, `HARBOUR_RAIL_SEGMENTS` (`harbourRail.ts:38-49`), length 188.91 m

| # | Kind | From | To | Radius | Length | Starts at s |
|---|---|---|---|---|---|---|
| 0 | the old siding, running east at `HARBOUR_SIDING_Z = -52` | 14, -52 | 84, -52 | | 70.00 | 0 |
| 1 | curve onto the quay | 84, -52 | 100.5, -35.5 | 16.5 | 25.92 | 70.00 |
| 2 | street running at `QUAY_TRACK_X = 100.5` | 100.5, -35.5 | 100.5, -10 | | 25.50 | 95.92 |
| 3 | curve through the wharf mouth | 100.5, -10 | 107.5, -3 | 7 | 11.00 | 121.42 |
| 4 | along Sumpter Wharf at `WHARF_TRACK_Z = -3` | 107.5, -3 | 164, -3 | | 56.50 | 132.41 |

- West end: timber buffer stop at `SIDING_BUFFER_X = 13.6` (`harbourRail.ts:33`; drawn `oamaruWorld.ts:1384-1385`). East end: buffer stop at `WHARF_BUFFER_X = 164.6` (`harbourRail.ts:31`); the deck ends at x 168 (`terrain.ts:262-268`).
- The siding lies on a mud strip, x 12 to 86, z -61.5 to -45 (`terrain.ts:582`). It is inside the collider "Harbour St North Arcade" (x -12 to 84, z -58 to -11, `terrain.ts:338`), so the car cannot reach it; it is seen from Itchen Street.
- The quay road is x 88.2 to 101.8, so the track is on its seaward edge (`harbourRail.ts:26`). The wharf deck is z -7.2 to 7.2 and the moored steamer lies on the -z side (`harbourRail.ts:28`).
- Rails lie flush in setts, macadam, planks and gravel, and stand on sleepers elsewhere (`oamaruWorld.ts:1211-1218`).
- History note in the file: fitted to photographs, not to a track plan (`harbourRail.ts:5-11`; H-008, H-073; licence in MOOD §2.3).

---

## 3. Timetable, stock, crossings, keeper

### 3.1 Timetable as coded: `TIMETABLE_1914` (`railway.ts:185-201`)

Every hour is an estimate; no 1914 table has been found (H-037 unverified; `railway.ts:178-184`).

| id | Hour (clock) | Type | To | Over the crossing | Saturday | Runs now? |
|---|---|---|---|---|---|---|
| goods-early | 6.67 (06:40) | goods | Palmerston | south | no | yes |
| timaru-am | 7.83 (07:50) | passenger | Timaru | none | yes | no (never at the crossing) |
| ngapara-am | 8.5 (08:30) | branch | Ngapara | south | yes | no stock |
| yard-out-am | 9.33 (09:20) | yard | Goods office | south | no | yes |
| palmerston-in | 10.83 (10:50) | passenger | Oamaru | north | yes | no stock |
| goods-up | 12.67 (12:40) | goods | Timaru | north | no | yes |
| yard-out-pm | 13.5 (13:30) | yard | Goods office | south | yes | yes |
| express-south | 14.25 (14:15) | express | Dunedin | south | yes | no stock |
| express-north | 14.75 (14:45) | express | Christchurch | north | yes | no stock |
| yard-in-pm | 15.25 (15:15) | yard | Station yard | north | yes | yes |
| timaru-pm | 15.75 (15:45) | passenger | Timaru | none | yes | no (never at the crossing) |
| kurow-pm | 16.17 (16:10) | branch | Kurow | none | yes | no (never at the crossing) |
| goods-pm | 16.83 (16:50) | goods | Dunedin | south | no | yes |
| palmerston-pm | 17.67 (17:40) | passenger | Palmerston | south | yes | no stock |
| ngapara-pm | 19.5 (19:30) | branch | Oamaru | north | no | no stock |

- 15 rows; 10 on Saturday; none on Sunday (`movementsOn`, `railway.ts:207-210`). The day kinds are only weekday, Saturday, Sunday: there is no holiday or war-day row.
- Only `goods` and `yard` have rolling stock (`TRAIN_TYPES_WITH_STOCK`, `railway.ts:205`): **6 of the 15 run, 9 never do.** On a Saturday afternoon only `yard-out-pm` and `yard-in-pm` run (`tests/railway.test.mjs:81`).
- "Hour" is when the train passes lower Thames Street (`railway.ts:169`). It leaves its end of the line early by the run time: 53 s from the north-east end, 29 s from the south end (inferred from `leadHours`, `railway.ts:285-286`).
- Railway time: one timetable hour takes 150 s of play; the railway runs from one hour before to two hours after the hour shown, then again (`railway.ts:217-218`), so the same three hours repeat every 450 s.
- One train at a time; a movement due while the line is taken is dropped (`railway.ts:310-318`). Nothing is launched for hours skipped in the menu (`railway.ts:302-306`).
- Speed 6 m/s (`railway.ts:223`). With the player's car on the rails within 22 m ahead it creeps at 1.5 m/s and pushes the car; if the car is jammed it sets back, waits 12 s, then backs off the line at 4 m/s (`railway.ts:225-231`, `319-345`).
- The engine whistles once when a crossing first closes (`OamaruViewport.tsx:4521-4525`).

### 3.2 Rolling stock: `SHUNTER_CONSIST` (`railStock.ts:47-52`)

| Vehicle | Half length | Half width | Wheel radius | Drawn as |
|---|---|---|---|---|
| `loco-nzr-f-1914`, NZR F class 0-6-0 saddle tank | 3.55 | 1.15 | 0.457 | GLB `public/models/loco-nzr-f-1914.glb` from `tools/assets/specs/loco-nzr-f-1914.json`; moving axles, coupling rods, connecting rods and crossheads (`railStock.ts:35-45`, `76-152`) |
| `wagon-nzr-l-wool-1914`, L class high-side wagon, wool | 2.665 | 1.08 | 0.381 | GLB from its spec |
| `wagon-nzr-l-grain-1914`, grain | 2.665 | 1.08 | 0.381 | GLB |
| `wagon-nzr-l-coal-1914`, coal | 2.665 | 1.08 | 0.381 | GLB |

- Train length over buffers 23.09 m; from the engine's centre to the last buffer 19.54 m (`SHUNTER_REAR_REACH`, `railStock.ts:69-70`; inferred sum).
- Each GLB is mounted by `mountModel()`, with a primitive engine and a primitive wagon as fallback (`oamaruWorld.ts:1448-1498`, `1510`).
- **Two copies of the same train exist:** the harbour shunter and `mainTrain`, hidden until the railway runs a train (`oamaruWorld.ts:1517-1520`). Seven steam puffs on each engine (`oamaruWorld.ts:1524-1534`).
- Sources: H-019 (classes verified, the engine at Oamaru in 1914 unverified), H-080 (F class: dimensions verified; at Oamaru in 1914 and its livery unverified), H-081 (L wagon verified), H-082 (wool, grain and meat by rail, verified in part). The engine carries no number (A-020).
- Not in the game: any tender engine, any carriage, guard's van, insulated meat wagon (form unverified, H-082; A-020 says none until verified), cattle or sheep wagon.

### 3.3 The harbour shunter (`harbourRail.ts:153-183`)

- Moves on a sine at up to about 1.5 m/s between two ends, on its own clock; it waits for nobody (`docs/TECHNICAL.md` line 51: "drays pass through the shunter").
- Outside the Race: engine centre from s 20.14 (34.1, -52) to s 185.11 (160.2, -3); one there-and-back takes about 346 s (inferred).
- In the Race: yard only, s 20.14 to 66.45 (80.45, -52), so the engine's front stops at x 84; about 97 s there and back (inferred). Set by `setTrainRaceMode` (`oamaruWorld.ts:4902-4904`).
- Each vehicle is a solid box for the car (`oamaruWorld.ts:4917-4927`; `OamaruViewport.tsx:4373-4386`).

### 3.4 Level crossings (`railway.ts:56-94`)

| id | Middle of the road (x, z) | Half carriageway | Half width with footpaths | s on the main line | Keeper |
|---|---|---|---|---|---|
| thames | -104, -104 | 7.5 | 12 | 338.69 | yes |
| severn | -152, -104 | 7.2 | 9.5 | 386.69 | none; planks only |

- Both roads run north-south (`railway.ts:58`). No gates, no signals: none documented (`railway.ts:7`; H-014 "Gates or signals unverified").
- Closes when the engine's front is 84 m off (about 14 s); opens when the last buffer is 9 m past the middle of the road; `trainHere` from 16 m (`railway.ts:92-94`, `288-294`).
- **The one rule for road users:** `crossingHoldSpeed()` (`railway.ts:102-126`). It gives the highest speed from which the user can still stop 6 m short of the track centre (`CROSSING_STOP_M`), or null when the road is open, the user is on the rails already, or it is too close and must clear them. Used by walkers (`oamaruTraffic.ts:4505`), lane traffic and racers (`oamaruTraffic.ts:4993-4998`), the brewery dray with `roadQueueSpeed()` (`oamaruTraffic.ts:5307-5316`), and Arthur's lap, which sees a closed crossing as a barrier (`OamaruViewport.tsx:1088-1095`).
- Drawn: eight rows of worn planks 2.5 m long between and beside the rails across each carriageway; their form is assumed (`oamaruWorld.ts:1301-1344`). The Thames footpaths are open at the crossing (`terrain.ts:585-589`, `607-611`). Wheel bump 0.02 m on the rails (`railway.ts:155-161`).
- H-014 verified (Thames, on the level, keeper, 1911 photograph, Itchen Street corner). Severn Street: a "Severn Street railway crossing" is named on 17 Aug 1914 (H-043 verified); H-017 calls the 1914 status unverified (documented 1948). The two rows do not agree with each other; `railway.ts:5-6` goes by H-043.

### 3.5 Keeper and hut

- Hut: `KEEPER_HUT = { x: -92.6, z: -108.7, half: 1.0 }` (`railway.ts:82`), east side of Thames Street just north of the track; a solid 2 x 2 m box (`terrain.ts:372-379`). Built from primitives in `keeperHut.ts`: weatherboards, corrugated iron gable, stove pipe, a window each way along the line, eaves 2.05 m, ridge 2.65 m, merged to four meshes (`keeperHut.ts:26-28`, `101-118`). Form unverified (`keeperHut.ts:6-8`).
- Keeper: a pedestrian rig of style `worker` (`oamaruTraffic.ts:2405-2411`). Waits at (-94.9, -107.4), walks at 1.5 m/s to (-96.9, -107.4) when the Thames crossing closes, holds a red flag out, or a red lamp when `nightFactor > 0.35` (`railway.ts:84-85`; `crossingKeeper.ts:17-18`, `63`, `90-93`). He calls to a car that comes up to his flag, once per closure (`OamaruViewport.tsx:4526-4540`; lines in `streetVoices.ts:568`). Dress and colours not documented (`crossingKeeper.ts:9`).
- Plaque `thames-level-crossing` at the hut (`historicalBuildings.ts:405-422`).

---

## 4. Station and railway buildings

### Present

| Thing | x, z | Size | Where |
|---|---|---|---|
| Crossing keeper's hut | -92.6, -108.7 | 2.0 x 2.0 m plan, 2.65 m to the ridge | `railway.ts:82`, `keeperHut.ts` |
| Siding buffer stop, west | 13.6, -52 | about 0.9 x 1.4 m | `oamaruWorld.ts:1385` |
| Sumpter Wharf buffer stop | 164.6, -3 | the same | `oamaruWorld.ts:1386` |
| Level-crossing planks | -104, -104 and -152, -104 | 15 m and 14.4 m along the track, about 2.1 m along the road | `oamaruWorld.ts:1303-1343` |
| Shelter belts (trees, not railway property) | z -184, x 22 to 86; x -196.5, z -98 to -18 | 9 and 11 trees | `oamaruWorld.ts:4489-4492` |

Near the track but not railway buildings: Steam Flour Mill (x -92 to -62, z -136 to -112), N.Z. Elevator Company grain store (at z -89 in the building table, `oamaruWorld.ts:2876-2884`), the Harbour Board landmark at (82, -4) (`terrain.ts:100-107`), the breakwater mole (124 m long, 8.2 m deck, centred 155.5, 91; **no rails on it**, `oamaruWorld.ts:1664-1692`), the moored steamer.

### Absent

No station building, platform, station nameboard or signpost, goods office, goods shed, loading bank, engine shed, coal stage, water tank or column, signals, signal box, footbridge, turntable, points levers, points or crossings drawn at the junctions, ballast, lineside fence, railway gates, cattle stops, mileposts, gradient posts, telegraph poles along the line, cattle yards, wharf cranes, track on the breakwater, any second track or loop. Checked by searching `oamaruWorld.ts`, `oamaruTraffic.ts`, `terrain.ts` and `historicalBuildings.ts` for each word. The 18 telegraph poles all stand in streets (`TELEGRAPH_POLE_SPECS`, `terrain.ts:255-260`); the nearest row to the main line is Itchen Street at z -76.

---

## 5. Gap list

"Source" means a finding in `HISTORY.md` (ID and status as written there). "From a source in the repo" means the repo says it existed; "assumed" means no finding says so. Where a place is given, it is relative to the track of section 2 and is a proposal, not something the repo decides.

### 5.1 Station building and platform (Humber Street station)

- Source: H-004 verified (replacement station on Humber Street opened October 1900); H-015 verified (through station, George Troup design, first used 29 Oct 1900); H-050 verified; MOOD §2.4 V. A-015 Adopt: "Humber Street through station (1900) north of the precinct".
- Its look is not in the repo: MOOD line 77 lists "the station building's form (H-015)" among things not to copy from the mood pictures.
- ISSUES C-026 (line 662): "if the station is off-map, a signpost ... is enough".
- **Existence from a source in the repo; form and platform dimensions assumed.**
- Place: `railway.ts:22` says the north-east end is "the station side". The only straight there is segment 0, z -198, x 30 to 75 (45 m), 26 m north of the world edge and inside the drawn ground. A 23 m goods train fits; an express with carriages would need the straight carried west of x 30 (inferred). No road reaches it: Thames and Severn stop at z -156 behind race barriers at z -166 to -156, the quay road stops at z -95 (`terrain.ts:575-580`, `370-371`).
- Mood owed with it (MOOD §2.4 D; H-041 verified): cabs and motor taxis at the station by 1912, porters, a burst of people after each arrival.

### 5.2 Signpost RAILWAY STATION (Humber Street)

- Source: the wording is an instruction in ISSUES C-026 (line 662), not a finding. That the station was on Humber Street: H-004, H-015 verified.
- **The fact from a source; the board, its wording and place assumed.** Smallest piece on the list (PR 91 note: "small, no Blender").
- Place: the PR 91 note says "where the line leaves to the north". The line leaves the drivable map at (95, -172). Roads from which a driver could read a board: the north end of the quay road (x 88.2 to 101.8, z -95), where the link runs in the road, or Thames Street by the crossing (-104, -104).

### 5.3 Goods office (the first station) and goods shed

- Goods office: H-015 verified ("the first station at the foot of Wansbeck Street, which then became the NZR goods office"; before 1900 trains from the south reversed from the Thames Street crossing into it). A-015 Adopt. Its look has no source (PR 91 note).
- Goods shed: no finding names one. **Assumed.**
- **Goods office: existence and street from a source in the repo; form assumed.** The timetable already sends two yard trips to "Goods office" (`railway.ts:189`, `192`), over the crossing to the south end.
- Place: Wansbeck Street is z 110.8 to 125.2, x -160 to 102; its harbour end meets the quay road at x 88.2 to 101.8 (`terrain.ts:577`, `580`). Taking "foot" as the harbour end **(inferred)**, the office would stand near (95, 118). No track is near: the harbour line leaves the quay at (100.5, -10), 128 m north; the main line's south end (-226, -20) is 66 m west of Wansbeck Street's west end and 131 m north of it. So either a new spur is laid (assumed track, and ISSUES C-003 says "Do not extend rails through streets for atmosphere"), or the office stands by the existing siding at z -52, away from the street H-015 names. That choice is open.
- The breakwater mole's landward end works out at about (104.5, 126.3) (inferred from `oamaruWorld.ts:1666-1668`), beside the same street end: one quay spur would serve both 5.3 and 5.11.

### 5.4 Engine shed, water tank, coal stage

- Source: none. H-080 mentions an "Oamaru locomotive dump" in 1930, which is not a shed and not 1914.
- **Assumed.** By HISTORY rule 4 ("When in doubt, leave it out") these wait for a source. If built, they belong at the station end (5.1).

### 5.5 Signals, signal box, crossing gates

- Source: H-014, "Gates or signals unverified". ISSUES C-026: "No gates or signals unless a photo is found". `railway.ts:7`: "none is documented".
- **Assumed; the repo says not to build them until a photograph is found.**

### 5.6 Creek bridge

- Source: H-016 verified ("A low rail bridge over the creek beside the Thames Street road bridge"; photographs of 1876 and c.1910). H-048 verified (the road bridge: one stone arch, 7.32 m span, widened to 40.24 m in 1876, "at the south end of Thames Street"). A-019 Adopt. MOOD §2.1 V. Listed as left to do in ISSUES C-026.
- **From a source in the repo.** Span, height and form of the rail bridge are not given.
- The game has no creek and no road bridge (no "creek" anywhere in `src/`). The PR 91 note: "the game has no creek yet, so it waits for the town's edges".
- Place: it must be on the main line and beside Thames Street. On segment 4 the free ground next to the Thames crossing is to the west, between the Thames footpath (x -115.2) and the Severn carriageway (x -144.8), at z -104; to the east stand the hut and the Itchen terrace (inferred from `terrain.ts:344`, `576`, `607-611`). Note the clash of section 1: the sources put the bridge at the south end of the real street, by the Itchen corner, and the game has that corner on its north side.

### 5.7 Passenger trains (expresses, Timaru, Palmerston and branch trains)

- Source: H-019 verified for classes (expresses worked by tender engines; Q of 1901 and A of 1906, both 4-6-2; a V class photographed on the express in 1911), unverified for the engines at Oamaru. H-037 unverified (pattern only). H-020 verified (Kurow branch from Pukeuri, Ngapara from Waiareka Junction, both off the map). A-020: "Main line: 4-6-2 express in A/Q style; no engine numbers". MOOD gap G-08.
- Carriages: ISSUES C-026 asks for "wooden bogie carriages"; **no finding describes a 1914 NZR carriage.** Engine class from a source; carriage form assumed until researched.
- State: the nine rows are in the table and wait for stock (`railway.ts:203-205`). Needs new specs under `tools/assets/specs/` and a session with Blender (`bpy` cannot be installed in cloud sessions).
- Place: the existing main line. Curves of 20, 25 and 30 m radius were laid for a 7 m tank engine and 5.3 m wagons; whether a 4-6-2 and bogie carriages look right on them is untested (inferred).

### 5.8 Troop train, Monday 17 August 1914

- Source: H-043 verified, departure time unverified: about 100 men entrained for the Tahuna Park camp at Dunedin, "an immense crowd", Middle School pupils lined the Severn Street railway crossing to cheer Lieut Cowan. RACE_DAYS.md row `war-day` and line 31: "a timetable entry that exists only on `war-day` (departure time PLACEHOLDER until sourced)"; crowd profile `send-off`; "the race may finish at the station". ISSUES U-036c, open, "needs C-026".
- **From a source in the repo; the hour, the make-up of the train and the crowd's size on screen assumed.**
- What blocks it: `TrainMovement` has only `saturday: boolean` (`railway.ts:167-176`) and `movementsOn()` knows three day kinds, while RACE_DAYS wants `trainDayType` with `holiday` and `war-day`; it needs the carriages of 5.7; it needs the station of 5.1 for the send-off.
- Place: to Dunedin, so over the crossing to the south: s rising, past Thames (-104, -104) then Severn (-152, -104), where the children stand.

### 5.9 Other trains the sources name

- Special trains to the Kurow races, 1 Oct 1914, 8 and 8.40 a.m. (H-069 verified; MOOD calendar V). North of the station, so never at the crossing.
- Special stock train to the Dunedin Show, Tue 24 Nov 1914, 1.10 p.m., "passenger car attached" (H-065 verified). Needs stock wagons: form assumed.
- Frozen meat by rail until May 1914 (H-060, H-082): insulated wagon form unverified.
- Long goods trains: an evening train of 46 trucks in Dec 1918 (H-082). The game's train is one engine and three wagons.

### 5.10 Lineside fences, gates at the boundary, ballast, points

- Fences along the line: no finding. **Assumed.** The house rule for rural edges is post-and-wire (AGENTS.md §3.1; MOOD §3).
- Already wrong: the boundary fence crosses the track twice with no opening, one post on the track centre at (95.04, -173.80) (section 2.1, inferred).
- Ballast and points are not drawn (sections 2.1, 2.2). No finding gives the 1914 number of tracks or turnouts (H-008, H-018: "unverified").

### 5.11 Breakwater line, Holmes Wharf, other wharves

- Source: H-005 verified (construction tramway finished by June 1872; "its 1914 status is unverified"). H-006 partly verified. H-018 verified in part: the breakwater line was run by NZR "for many years after 1884"; wharves in 1914 were Macandrew, Normanby, Sumpter, Cross and Holmes (1907); in 1914 trucks were worked on Holmes Wharf beside ocean vessels; "Exact 1914 siding layout unverified ... no track plan or count found. No 1913-15 report found on Sumpter Wharf rails". H-073 verified: Holmes Wharf carried a track along the mole to the town; Macandrew Wharf had a line for frozen meat (1883). A-016: "breakwater line shown only where documented".
- **Rails on Holmes Wharf in 1914: from a source in the repo. A line on the breakwater in 1914: unverified. Any layout: assumed.**
- The game has one wharf, Sumpter (x 103 to 168, z -7.2 to 7.2). The mole is a mesh from about (104.5, 126.3) to (206.5, 55.7) (inferred), not a deck the car can stand on (`WALKABLE_BOX_DECKS`, `terrain.ts:521-524`), and its tip is past `WORLD_EDGE.maxX` 180.
- A-018 ("No rails along Humber, Harbour or waterfront streets beyond documented track") was written before U-059 put rails in the quay road; the two should be read together before more street running is added.

### 5.12 Wharf cranes, wagon turntables

- Source: none for cranes or turntables on Oamaru's wharves. MOOD §2.3 has "winch chatter when a ship works" as a design line (D). H-018 has trucks worked "one truck at a time" on the unfinished end of Holmes Wharf in 1915, which says nothing of how.
- **Assumed.**

### 5.13 Mileposts, telegraph line along the track

- Source: none for either. H-040 verified covers poles in the streets only.
- **Assumed.**

### 5.14 Cattle yards

- Source: H-065 verified: the weekly sale was at Waiareka Railway Junction on Tuesdays, "no sale in Oamaru town on the list". No finding puts stockyards at Oamaru station.
- **Assumed at Oamaru.** The sourced piece is the stock traffic itself (5.9) and droving on the inland roads on Tuesday morning (MOOD §3, line 158).

### 5.15 Station footbridge

- Source: H-015 verified ("A station footbridge (pedestrian, not a road bridge) was approved in 1908 and replaced in 1924"); H-017: "the only documented bridge over the tracks". MOOD §2.4 writes "pedestrian footbridge from 1908"; H-015 says approved in 1908, so the year it opened is not in the repo. ISSUES C-026: "belongs at that station only".
- **From a source in the repo; form assumed.** Place: at the station (5.1), nowhere else.

### 5.16 Behaviour gaps already written down (not buildings)

- The shunter waits for nobody; a car or person on the harbour rails is pushed or passed through (PR 91 note; TECHNICAL.md line 51).
- No keeper at Severn Street (`oamaruTraffic.ts:4136` tests only `thames`).
- The link carries no train, so a "yard" trip never actually reaches the harbour siding (2.2).
- The railway is not reset when a race is staged (ISSUES C-026, known limits).
- A car left on the track at the western fence (x -186 or beyond) is overlapped by the train for about 5 s (the same list).

### Summary table

| Piece | Repo source | Status there | From a source or assumed |
|---|---|---|---|
| Station building, platform | H-004, H-015, H-050 | verified | existence sourced; form assumed |
| Signpost to the station | ISSUES C-026; H-004 | instruction; verified fact | board assumed |
| Goods office | H-015 | verified | existence and street sourced; form and track to it assumed |
| Goods shed | none | | assumed |
| Engine shed, water tank, coal stage | none | | assumed |
| Signals, signal box, gates | H-014 | unverified | assumed; repo says wait for a photo |
| Station footbridge | H-015, H-017 | verified | sourced; form assumed |
| Lineside fences | none | | assumed |
| Creek bridge | H-016, H-048 | verified | sourced; needs a creek |
| Passenger engine | H-019 | classes verified | sourced |
| Carriages | none | | assumed |
| Passenger timetable hours | H-037 | unverified | pattern only |
| Troop train | H-043 | verified, hour unverified | sourced |
| Kurow race and stock specials | H-069, H-065 | verified | sourced |
| Wharf cranes | none | | assumed |
| Rails on Holmes Wharf | H-018, H-073 | verified | sourced; wharf not in the game |
| Breakwater line in 1914 | H-005, H-006, H-018 | unverified for 1914 | assumed |
| Mileposts | none | | assumed |
| Telegraph line along the track | none (H-040 is streets) | | assumed |
| Cattle yards at Oamaru | none (H-065 is Waiareka) | | assumed |
| Wagon turntables | none | | assumed |
| Insulated meat wagon | H-082 | form unverified | waits (A-020) |

---

## 6. Tests, QA hooks and the drawing budget

### Tests on `main`

- `tests/railway.test.mjs` (9 tests): both paths continuous with no kink, the link joins both lines; the track clears every collider by 1.4 m, is never on a raised footpath, crosses both streets on macadam, **both ends lie outside `WORLD_EDGE` to the west or north**, grass kept off; 12 to 16 weekday movements, lighter Saturday, busier afternoon, none on Sunday; same trains every run, on time at Thames Street, nothing launched for skipped hours; the road closes 10 to 16 s before the train and is held under 28 s, both ways; a road user stops 5 to 7.5 m short, or clears the rails; the train slows for a car and never stops for good; it creeps while it pushes a car; the brewery dray queues.
- `tests/crossingTraffic.test.mjs` (4): the real traffic for 230 s in Pre-Race and in the Race with a train every 45 s: nobody struck, at least two waited, nobody left standing, the keeper walked out and back; without the crossing told to it the same traffic is struck; Arthur stops short.
- `tests/harbourRail.test.mjs` (4; it also imports the two files above): line continuous from (14, -52) to the wharf buffer, **length between 180 and 200 m**; street running stays in the quay road, the curve goes through the wharf mouth, the track stays on the deck; shunter reaches x over 150 outside the Race and stops at x 84 in it, under 1.6 m/s; rail bump only on the rails.
- `tests/railStock.test.mjs` (3): each vehicle matches its spec and its built model; coupled buffer to buffer; rod length constant and the crosshead short of the cylinder.
- `tests/raceContacts.test.mjs:46`: a car on the rails is shoved along by the train, never into it, a wall or a post.
- `tests/sim.test.mjs:1758`: no railway overbridge anywhere (U-053, H-017).
- `tests/memorial.test.mjs:20`: the Troopers' Memorial stands clear of the crossing.
- `tests/smoke.mjs`: harbour line steps at lines 251 and 287-317; level crossing steps at 343-443 (scenarios `level-crossing`, `level-crossing-drive`, `level-crossing-race`).

### QA hooks (`window.__oamaruQa`)

- `railway()`: clock, crossings, train, vehicles; `runTrain(id, metres)` puts a timetable train on the line with its engine that far before Thames Street (`OamaruViewport.tsx:2978-2989`; `railway.ts:374-383`). `runTrain` refuses rows with `over: 'none'`, but does not check for stock.
- `shunter()`, `placeShunter(s)` (`OamaruViewport.tsx:2990-2992`; `oamaruWorld.ts:4905-4916`).
- `snapshot().trains`: the shunter and the main-line engine with position and speed (`OamaruViewport.tsx:2803-2806`).
- Scenarios (`src/qa/scenarios/index.ts`): `harbour-rail-quay` (1371), `harbour-rail-shunter` (1419), `level-crossing` (1470), `level-crossing-drive` (1525), `level-crossing-race` (1576), `wharf-head` (1269), `wharf-head-out` (1320).
- Pictures: `tools/visual/trainshots.mjs`, four views of the shunter on the quay and the wharf (`quay`, `quay-front`, `engine-close`, `wharf`). **No picture script looks at the main line, the crossings or the line's two ends.**
- QA.md line 38: the checklist row for rails.

### Added by pull request 91 (not merged at 300474e)

- `isNearAnyTrack(x, z)` and `TRAIN_HALF_WIDTH = 1.15` in `railway.ts`: one question for anything put down near any of the three lines.
- `draySide` on a blockade, `blockadeOpenSpectatorPlace()`, `blockadeOpenHorsePlace()` in `terrain.ts`; the quay-north dray, its horse and three bystanders moved off the harbour rails (C-156).
- `tests/railClearway.test.mjs` (4 tests): no blockade dray, horse or bystander within reach of a train, in or out of the Race.
- Its ISSUES note is the list this document started from: station signpost, goods office, creek bridge, passenger trains, troop train.

### Drawing budget

- `src/sim/render/drawBudget.ts` has **no entry for train, rail, wagon or locomotive** (no match for any of the four words). Its distance tiers are applied to the traffic group only (`distanceTiers.addActors(traffic.group)`, `OamaruViewport.tsx:773`), so both trains are drawn whole at every distance.
- The railway's own saving is in `oamaruWorld.ts`: rails and sleepers are instanced in stretches of 90 m (`TRACK_CHUNK_M`, `oamaruWorld.ts:1229-1247`); a rail piece runs up to 8 m while it stays within 5 mm of the curve (`1258-1278`); only the visible faces of rails, sleepers and planks are kept (`openBox`, `1220-1228`). Large still instanced meshes are also cut into 80 m tiles by `tileInstances()` when over 1,000 triangles (`drawBudget.ts:10-17`).
- Everything from the rails to the trains is labelled `railway` for the measurement (`tagKind(group, 'railway')`, `oamaruWorld.ts:1560`).
- Measured (docs/TECHNICAL.md §4.1, line 88): railway 3,700 triangles in 13 draw calls on Thames St at 09:00, 432 in 9 on Harbour St at 17:00, the same before and after C-139. Whole views: 182,556 and 111,544 triangles. Limits per view are in `tools/visual/budget-baseline.json`, checked in CI.
- Rule for anything added (TECHNICAL.md §4.1; Gilles 24 Dec): measure by kind first with `__oamaruQa.renderBreakdown()`, leave out what cannot be seen with one shared rule, prove it with same-camera pictures, never raise the limit.

---

## 7. Hard-coded limits that stand in the way of a longer line

| # | Limit | Where | What it blocks |
|---|---|---|---|
| 1 | `WORLD_EDGE` minZ -172, minX -190 | `terrain.ts:333`; car stop `physics.ts:691-692`; Rapier walls `contacts/rapierWorld.ts:196-203`; fence `boundaryFence.ts:29-40` | The station end (z -198) and the south arm (x -226) cannot be reached by the car. Moving the edge moves the fence and the walls with it, but not the two shelter belts |
| 2 | Ground mesh 480 x 560 m centred (-15, 24): x -255 to 225, z -256 to 304 | `oamaruWorld.ts:157-160` | Track north of z -256 or west of x -255 has no ground under it. Today 58 m is left to the north and 29 m to the west |
| 3 | `isNearRailway` early exit: false for any z above -20 + margin, and for any point with x between -190 and 60 and z above -190 that is not on z -104 | `railway.ts:50` | Any new track south of z -20, or anywhere in the town between x -190 and 60 off the z -104 line, would get grass and tussock on it. The south arm ends at exactly z -20 |
| 4 | A crossing's arc position is `MAIN_LINE.starts[4] + (70 - x)`; its z is `MAIN_LINE_Z` | `railway.ts:71-73` | Adding or removing a segment before index 4, or moving segment 4's start from x 70, puts both crossings in the wrong place. A crossing can only be on segment 4 |
| 5 | Crossing ids are `'thames' \| 'severn'`; "Both roads run north-south"; the rule reads only travel along z | `railway.ts:57-58`, `102-126`, `152` | A crossing of an east-west street (Itchen Street at the link, Wansbeck Street) is not possible without a new rule |
| 6 | `railwayBumpAt` names x -104, x -152 and the link from z -95 to -35.5 | `railway.ts:155-161` | No bump at any new crossing or street running |
| 7 | Timing, QA placement and the keeper all use `crossings[0]` (Thames) | `railway.ts:285-286`, `378`; `OamaruViewport.tsx:4526`; `oamaruTraffic.ts:4136` | "Hour" means Thames Street only; a second keeper needs new code |
| 8 | The running train is always the shunter's make-up: `S_START`, `S_END`, the crossing's clearing distance, `vehicles()` and its type all read `SHUNTER_*` | `railway.ts:232-234`, `261`, `291`, `357-363` | A longer or different train (express, troop train) needs a consist per movement |
| 9 | `mainTrain = buildTrain()` from `SHUNTER_CONSIST`; puffs for exactly two engines | `oamaruWorld.ts:1500-1534`, `4889-4891`, `4929-4937` | The same, on the drawing side |
| 10 | `TRAIN_TYPES_WITH_STOCK = ['goods', 'yard']`; days are weekday, Saturday, Sunday | `railway.ts:205`, `207-210` | Passenger rows and a war-day row |
| 11 | One train at a time; trains run on `MAIN_LINE` only | `railway.ts:310-318`, `324`, `359` | A longer line keeps other movements out for longer (82 s now); no train can take the link or stand at a station while another passes |
| 12 | Test: both ends must be west of minX or north of minZ | `tests/railway.test.mjs:56-60` | An end inside the map (a station with a buffer stop) or an exit to the south fails |
| 13 | Test: harbour line length must be 180 to 200 m | `tests/harbourRail.test.mjs:40` | Lengthening the harbour path itself (to the breakwater or a goods office); a new spur would have to be its own path |
| 14 | Shunter range is the whole harbour path; bump box x 82 to 165.6, z -53 to -1.5 | `harbourRail.ts:125`, `153-160` | The same |
| 15 | Seawall colliders x 102.5 to 111 for z -170 to -7.2 and 7.2 to 220; the mole is not a deck; `maxX` 180 | `terrain.ts:352-353`, `521-524`, `333` | Track onto the breakwater or a second wharf |
| 16 | Shelter belts at fixed places | `oamaruWorld.ts:4489-4492` | If the edge moves out, the belts stand inside the map and no longer hide where trains appear |
| 17 | Race barriers at the north ends of Thames and Severn Streets, z -166 to -156; roads end at z -156; quay road ends at z -95 | `terrain.ts:370-371`, `575-580` | No road leads north to a station |
| 18 | Main-line curves of 20, 25 and 30 m radius | `railway.ts:25`, `28`, `31` | Untested for a tender engine and bogie carriages (inferred) |

---

## 8. Open questions this inventory raises

1. Which end of Wansbeck Street is its "foot", and is a spur to it wanted against C-003's rule on street rails (5.3)?
2. Where does the creek run in the game's grid, given that the game's Itchen corner is on the north side (5.6)?
3. H-017 and H-043 disagree on whether a Severn Street crossing is verified for 1914 (3.4).
4. Is the station to be reachable by car (moving `WORLD_EDGE` north by at least 26 m), or seen only from a distance, or only signposted (5.1, 5.2)?
5. Carriages: no finding yet; a research item before any Blender spec (5.7).
