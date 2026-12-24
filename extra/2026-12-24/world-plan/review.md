# Fresh review of the world plan (bigger town, countryside, railway)

Reviewed: `/mnt/project-files/extra-2026-12-24/world-plan/plan.md` (built 24 Dec 05:05 UTC) with `target.json`, the two maps and `evidence/`.
Checked against: the game repo at `300474e` (the plan's commit) and `origin/main` `101605c`; `HISTORY.md`, `APPLICATIONS.md`, `MOOD.md`, `ISSUES.md`, `RACE_DAYS.md`, `TOUCHES.md`, `docs/TECHNICAL.md`; research files 02, 05, 06; the town-edges review (`/mnt/project-files/town-edges-2026-12-24/review-findings.md`).
Geometry by computation: `/tmp/world-plan/review_geom.py`, output in `/tmp/world-plan/review_geom.out.txt`.
Nothing was changed, committed, pushed or installed. No build or test was run: every "would fail" below is from reading the test, not from running it.

Grades: BLOCKER = would mislead a builder or is false; FIX = wrong number or citation; NOTE.

Totals: 3 blockers (BL1 to BL3), 38 fixes, 34 notes.

---

## Blockers

### BL1. The footbridge is placed at the Humber Street station; the research file the plan cites says it was not there
- Where: section 2.2 (North-east), landmark 9 (98, -215), section 2.4 row "Footbridge", slice 4 "Adds" and its test ("the footbridge clears the tallest vehicle by 0.5 m").
- Research 05, "Answer in short" and section A6: the foot over-bridge of 1908-09 was promised "at Wansbeck street" for access to Holmes Wharf over the old yard, was "in hand" in January 1909, and "It was not at the Humber Street station". The first-round reading ("most likely near the south end of the station") is withdrawn in the file: "that reading is not supported". "Five tracks pass under the footbridge" (1916) sits among the Harbour Street and Wansbeck Street entries. Whether the Humber Street station had any footbridge: not found.
- Size: one landmark, one row, one test. `H-015` says "approved in 1908", not built 1908; `A-015` ("station footbridge only") rests on the same reading and needs the same correction.

### BL2. The troop train and the express times follow first-round research that the same files now contradict
- Where: section 2.4 rows "Troop train" and "Trains"; slice 5 "Adds" and its test `tests/troopTrain.test.mjs` ("it runs on the war day and on no other").
- Research 02 (status MOSTLY FOUND, second round): the men left on the ordinary afternoon south express, due out 2.30 p.m., "did not leave till after 3 p.m.", not a special; "label it 'the 2.30 express', never 'special'". The plan says "Hour of departure not found: stays a placeholder" and builds and tests a separate train.
- Research 05 section A5 (sourced from two NZR advertisements, Dec 1913 and Apr 1914): "Down express" to Dunedin leaves Oamaru 12.47 p.m.; Dunedin trains 7.40 a.m., 2.35 p.m., 5.38 p.m. (mail); Timaru 7.5 a.m. and 3.50 p.m.; Kurow 4.10; Ngapara and Tokarahi 4.15; Palmerston 4.45; goods 9.20 p.m. The plan keeps "Expresses each way at about 2 to 3 p.m. (H-037, pattern only)".
- Cause, as far as the files show: research 02, 05 and 06 were last written 05:01 to 05:02 UTC, the plan 05:05; no second-round finding of any of the three appears in the plan (see also C3, C4, C5, C6).
- Also in 02's second round and absent from the plan: the route's last leg is "round the Ribble Street corner to the station", the crowd filled Humber Street, schools lined "the Wear street crossing and the gasworks bridge", the 10th Regiment Band (about 30) led.

### BL3. Slice 4 is ordered before slice 7 but stands on ground that is sea until slice 7
- Where: section 4 table (order 1, 2, 3, 4, 6, 7; slice 4 "waits on slice 3 for Coquet Street east" only).
- The code has water at every x over 107 (`terrain.ts:778`, `:804` on `101605c`). Slice 4 items east of x 107: the third loop at x 107.6 (z -325 to -215); the engine shed at (108, -385), about x 99.5 to 116.5 for four roads; the station yard rectangle to x 122 (15 m of its width); 221 m of the new north line from (107, -533) to (205, -730). The ground mesh and the water plane both end at z -256; the yard runs to z -420, the line to z -730. Pull request 92's far ground stops at x 105 and z -728.
- Related, slice 2: moving `WORLD_EDGE` to z -640 opens 468 m of straight coast at x 107 (z -172 to -640) with no seawall: the seawall colliders end at z -170, the promenade at z -172.5 (`terrain.ts:352-353`, `507-518`).
- Size: slice 4 needs slice 7a and the north half of 7c first, or the yard moved 15 m west.

---

## A. Section 1 numbers against the code

Confirmed at `300474e` (and unchanged on `101605c` unless said): ground 480 x 560 m, x -255..225, z -256..304; `WORLD_EDGE` -190/180/-172/222; land about 292 x 394 m; fence 1.8 m out, 332 posts (99 + 133 + 100), a post at x 95.04 on the track at z -173.8; nine streets, 2,221.5 m; circuit polygon 1,182 m, 1,161.4 m with six 8 m fillets (`circuitPath.ts:57`); 36 facade buildings, 9 shopfronts, 10 block colliders, 14 blockades; heights 1.0 / 13.0 / 3.2 / 6.2; water x over 107, plane to x 356; fog density 0.0042 (`FogExp2`, clear day), 51% at 200 m and 94% at 400 m at street level; far plane 520; main line 531.8 m, 342 m inside the stop line, ends (30, -198) and (-226, -20); harbour line 188.9 m; budget figures of 2.6 (182,272 to 190,672 triangles against 235,000 / 243,000, room 51,360; 2,990 to 3,027 calls against 3,400, room 373; harbour 111,544 / 160,000 and 1,344 / 1,550; 52 programs; 106 to 119 textures); Thames camera (-105, -26) yaw pi; 860 calls for 15,372 building triangles; track in 90 m stretches; nine tests in `tests/railway.test.mjs`; nine timetable rows without stock.

| # | Grade | Where | Fault | Size |
|---|---|---|---|---|
| A1 | FIX | 1.3 cause 1 | "the fence runs beside the car for three quarters of a lap". The legs beside a fence are north 48 m, west 344 m, south 247 m = 639 m | 54% of 1,182 m, not 75% |
| A2 | FIX | 1.2 West row | "the fence 38 m from the racing line": 38 m is the stop line; the fence is at x -191.8 | 39.8 m |
| A3 | FIX | 1.3 cause 2 | "All nine streets end at one of 14 barricades, 8 m before a fence". Only the two north-end barricades are 8 m (7.8) before the fence; the two south ones 10.8 m; Wansbeck west 23.8 m; the other nine are inside the town | 2 of 14 |
| A4 | FIX | 1.1 row "How far a player can see"; 2.6 rule 5 | The fog figures hold only at street level on a clear day. `heightFog.ts:31` multiplies the density by 0.30 for anything 10 m or more above street level and by up to 1.75 below it; rain is 0.011, snow 0.015 (`OamaruViewport.tsx:5055-5066`) | at 400 m: 94% at street level, 22% ten metres up; at 520 m: 99% and 35% |
| A5 | FIX | 2.6 rule 1; slice 11 | `roadBands` is named as a live second copy of the roads and as something slice 11 removes. It has not existed in `src/` since C-094 (13 Dec, `ISSUES.md:347`). The second copy today is the literal street tests in `terrain.ts:788-797` and `:842` | one stale identifier, used twice |
| A6 | NOTE | 1.3 cause 5 | "The tallest things are the Post Office tower and the memorial": the memorial is drawn 9 m; three-floor walls are 14.2 m; the flagstaff is 12 m on 13 m of hill | |
| A7 | NOTE | 2.6 rule 4 | "277 textures against 275" is in no file of the repo and does not fit the same sentence's 106 to 119 textures with a 5% allowance (111 to 125) | |
| A8 | NOTE | 1.1, 1.3 | "Race circuit: the rectangle": it is a six-point L; the rectangle is its bounding box | |
| A9 | NOTE | 1.2 | "Longest straight views" are street lengths, not measured lines of sight (the method asked for the longest sight lines). From Turn 3 north along Severn Street the ground runs 460 m to the mesh edge | |
| A10 | NOTE | 1.1 | Line numbers on `101605c`: `terrain.ts:333` is now 339, 569 is 595, 675 is 701, 778 is 804; `OamaruViewport.tsx:714` is 718, 725-730 is 729-734; `oamaruWorld.ts:158` is 161, 2502 is 2506 | |

### Does it still hold on `101605c`?
- `tools/visual/budget-baseline.json`: identical file. But `views` was measured before pull request 93 (chimney smoke, dust, sheep, sounds); nothing in the repo says what the views cost now, so "about 51,000 triangles and 380 calls of room" is the room on paper, not measured room.
- `WORLD_EDGE`, `CIRCUIT_LOOP_POINTS`, `ROAD_RIBBON_SPECS`, `computeBaseDatumHeight`, the x 107 coast: unchanged.
- `railway.ts` `MAIN_LINE_SEGMENTS`: unchanged. New: `isNearAnyTrack()` and `TRAIN_HALF_WIDTH = 1.15` (pull request 91 is merged). Slice 4's platform edge at x 93.6 is 0.25 m clear of that half width: consistent.
- `drawBudget.ts`: still no entry for trains; new `skinnedTiers` (C-145) that slice 2's mob and slice 8's cow fall under.
- `docs/TECHNICAL.md` now has the "Working tips" section the method names (it did not exist at `300474e`); §4.1's run-in is now 102 m, not 150.
- `boundaryFence.ts`, `harbourRail.ts`, `rapierWorld.ts`, `physics.ts`, `MinimapOverlay.tsx`, `tests/railway.test.mjs`, `tests/sim.test.mjs`: no change.
- Pull request 92 (C-157) is still not on `main`: no `countryside.ts`. C-145 and C-156 are on `main` now; they were not at `300474e`.

---

## B. Citations (H-, A-, G-, C- ids, MOOD sections)

Every cited id exists. Rows that say what the plan says, with the status the plan implies: H-001, H-003, H-004, H-010, H-011, H-014, H-016, H-018 (verified in part), H-019, H-031, H-037 (unverified, and the plan says "pattern only"), H-041, H-043, H-049 (unverified, said), H-050, H-053 (127 ft = 38.7 m), H-055 (verified, secondary), H-056, H-061, H-065, H-066, H-073; A-023, A-031; MOOD 0 rule 2, 2.4, 2.5, 2.7, 3; G-04 = C-112; C-113; C-026; U-024; VR-009 on `qa` ("villas climbing the hill").

| # | Grade | Where in the plan | Row | Mismatch |
|---|---|---|---|---|
| B1 | FIX | 2.2 North; 2.6 rule 1; slice 3 "Adds" and its test "Lamps only between Ribble Street and the Post Office" | H-064 | The row records a request of June 1914 for extra lamps in that stretch. It does not say lamps stop at Ribble Street or that the request was met. H-009 has "gas lamps at every cross street on Thames Street". The plan calls the darker street past Ribble Street "from a source" and turns it into a test |
| B2 | FIX | 2.2 West; 2.4 row "South-west end"; `target.json` `rail.southWest` | H-020 | The row is about branch lines: Kurow from Pukeuri, Ngapara and Tokarahi from Waiareka Junction "(south)", "both junctions are outside the town map". Nothing on a climb, a cutting, a creek valley or a south-west direction. All of that is assumed |
| B3 | FIX | landmark 7; `creek.exists` | H-022 | The row is the law on street racing (status refuted). One phrase, "the run down Severn Street to the bridge", is the whole basis. It does not say the bridge is on Severn Street or over the creek. Marked "repo"; it is an inference |
| B4 | FIX | 2.2 North; roads `coquet-west`; landmark 1 | H-038, H-054 | H-038: the memorial stood "where Thames, Severn and Coquet Streets met". So Severn Street is one arm of that junction; nothing puts a "Coquet Street" west of the game's Severn Street. H-054 gives no side of Thames Street for St Paul's. A "Coquet Street" sign on `coquet-west` has no source |
| B5 | FIX | 2.1 rule 1; section 6 | T-002 | T-002 is the old-photo review (`MOOD.md` section 5). The survey plan (Kotuia 57941092) is in `HISTORY.md` "To check next" with no T- number |
| B6 | FIX | 2.4 "Not built"; section 6 | A-019, A-015 | A-019 is an Adopt: "low rail bridge over Oamaru Creek" beside the Thames Street crossing, and C-026 still lists the creek bridge. The plan moves the bridge 240 m west and cites neither. A-015 (Adopt, "station footbridge only") is not cited either (see BL1) |
| B7 | FIX | slice 10 | A-018 | A-018 rejects rails "along Humber, Harbour or waterfront streets beyond documented track"; C-003 records "zero rails on public streets". Slice 10 lays 130 m of rails in the quay road on a 1916 description. The plan asks for a go because of the circuit, not because of A-018 |
| B8 | NOTE | 2.1 rule 5; 2.5 | H-057 | Status is "verified (general NZ and Otago; Oamaru district unverified)"; the row is about gorse and hawthorn, not wire. The wire fence comes from `MOOD.md` 3 (D) |
| B9 | NOTE | 2.2 West; road `inland-road` | H-058 | The row has quarries "near Weston"; no road. The inland road is `MOOD.md` 2.7 and 3 |
| B10 | NOTE | `thames-north` note | H-047 | "the town is a surveyed grid (H-047)": the row says who laid it out and how the streets were named, not that it is a grid |
| B11 | NOTE | landmark 6 | H-048 | The row has footpaths on both sides; parapets are not mentioned |
| B12 | NOTE | 2.2 South; `coast.south`; gate `cliff-top` | MOOD 2.8 | A D line (design): "the whole bay and the breakwater below". It does not put sea south of the cape |
| B13 | NOTE | 2.5 "Paddocks" marked repo | MOOD 3 | The line on what grew on the downs is tagged U |
| B14 | NOTE | 5.6 | H-017 | "No road bridge over the railway" is "unverified (no evidence)", not refuted; listed with the refuted ones |
| B15 | NOTE | slice 4c | MOOD 2.4 | "a burst of foot traffic into Thames Street"; the plan has Coquet Street |
| B16 | NOTE | header; slice 2 | C-145 | Used as existing ("the paddock ewe of C-145"); it was not on `main` at the commit the plan says it looked at. It is now |

---

## C. Claims marked "today"

Found as stated: 5,152 (1911) and 5,791 (1881); "the populous portion at the north end where the woollen factory and many big residences are situated"; "only a small suburb at the south"; North Town Belt with houses, 1881 to 1894; "Town Belt, Oamaru" 1915-16; its line not found; the old woollen factory "just north of the town boundary, between the railway line and the coast", 1884, the Spey Street mill 1918-20; the hinterland triangle; Weston 5 km (modern figure); the 1940 borough map 32182104; the 1916 yard: crossing loop and four loops, signal cabin at the south end of the loop, engine shed with four dead-end tracks, turntable, coal, a track to the foreshore; "Signalling and interlocking" 4 Dec 1907; goods shed across the extension of Coquet Street; two dead ends to the gas works; second yard at the south end; a siding to the Breakwater; road approach 1915; a siding moved landwards (1903); crossing keeper applied for at Severn Street 1889; the long gabled verandah on turned posts; the march north up Thames Street past St Luke's behind a band; the index, not the file, was read (said in section 6).

| # | Grade | Where | Fault |
|---|---|---|---|
| C1 | BLOCKER | see BL1 | footbridge |
| C2 | BLOCKER | see BL2 | troop train, express times |
| C3 | FIX | 2.1 rule 2; 2.2 North; area "North Town Belt" then paddocks | File 06 (sourced 1911 and 1913): the built-up town ran past the borough line on the north, "a populous north-end suburb outside the borough"; six-room houses to let on the North Road in October 1913. The plan goes from the belt straight to paddocks |
| C4 | FIX | 2.2 North; road `north-road` | "the name was in use by 1917": file 06's second round has "North Road" and "Main North Road" in October 1913, and its surface: a county road of coarse unbound red sandstone metal, "almost impassable" in places, no tar |
| C5 | FIX | section 6 "Sources that disagree" | The plan sets H-017 against H-043 and adds only the 1889 application. File 05 has a press telegram of 7 Aug 1914 that names "the severn street crossing" (sourced for 1914) and three reports (1909, July 1914, 1915) that it had no keeper, bell, gate or signal. The same telegram puts it "about a quarter of a mile" from the rail "viaduct on the eastern side of thames street"; in the game the two crossings are 48 m apart |
| C6 | FIX | 2.2 West; `target.json` | File 06 second round: a "West Town Belt" is named in August 1914 with a house on it and a county road beyond. No West Town Belt is in the target, on the side where the plan puts the Gardens and the back road |
| C7 | FIX | 2.5 "Not built until sourced" | "(today, file 06: all exist ...)" covers windmills and named farms; file 06 says nothing about either |
| C8 | NOTE | 2.1 rule 2 | "so outer blocks were thinly built" is given as fact; file 06 marks it "[inference from sourced figures]" |
| C9 | NOTE | landmarks 10, 11, 12, 13 | The 1916 description is "inference for 1914" in file 05; the landmark rows drop that. File 05 also says which shed the water tank belongs to is unclear, and that street positions (Coquet, Weir, Clyde) "must be checked on a town plan before anything is placed from them" |
| C10 | NOTE | landmarks 11, 12 | 1916: the goods shed and the gas works are reached by a dead-end track "off the third loop". The target has both on the other side of the main line from the loops, with no track to either. 1909 (file 05 A2): the gasworks "could only be reached across railway land", access asked for "at the foot of Coquet street" |
| C11 | NOTE | 2.4 "Station" | File 05 (1916): a dock platform with one dead-end track at each end of the building. Not in the target |
| C12 | NOTE | 2.4 "Signal cabin and signals" | File 05's reading for 1914: Thames Street crossing has a keeper with a box and an electric bell; Severn Street has nothing and trains whistle. Usable, not used |

---

## D. Geometry of the target (computed)

No new road body overlaps a block collider. Nearest: `coquet-east` 6.0 m from the flour mill collider, `itchen-west` 4.0 m from the Severn Street terrace. Humber Street does not pass through the station building (x 72 to 84 against x 41 to 55); the platform (x 84 to 93.6) is 5.6 m from the nearest loop centre; no landmark stands in the target sea except the mole and the moorings, which belong there. No new road crosses the circuit line or the kept railway.

| # | Grade | Items | Overlap | Coordinates |
|---|---|---|---|---|
| D1 | FIX | `hill-road` (slice 2) through the Public Gardens (slice 6) | 15 m of road inside the rectangle | (-310.0, 55.8) to (-304.9, 70.0) |
| D2 | FIX | St Patrick's (landmark 3) on `hill-road` | Its centre is 7.3 m from the road's centre line, 4.3 m from its edge; any footprint wider than 8.6 m covers the road. It also lies 32 m outside the North End rectangle, inside the paddocks rectangle | (-262, -412) against segment (-250, -412) to (-292, -380) |
| D3 | FIX | `hill-road` (slice 2), creek and south-west line (both slice 6) | The road crosses the line at (-337.9, -44.7) and the creek at (-337.4, -41.4), 3.3 m apart. The plan names the farm crossing; it has no bridge, ford or culvert for the road over the creek. The line crosses the creek at (-349.6, -37.0), not "about (-340, -42)": 11 m off. Slice 2 builds the road; slice 6 cuts it twice | as given |
| D4 | FIX | Creek against the frozen circuit | The creek crosses the circuit line at (-152, -97) and (-104, -97); 48 m of it lies inside the circuit polygon, against 2.6 rule 3 ("every row is zero inside the circuit"); 34 m lies in the 9 m corridor whose ground height slice 1's test freezes (18 m at Severn Street, 16 m at Thames Street); it crosses the Thames Street west footpath (x -115.2 to -111.5) | z -97, x -161 to -143 and x -113 to -97 |
| D5 | FIX | Creek against the kept main line | 102 m of creek runs 7 m from the track centre (z -97 against z -104), from x -198 to -97. Northbound road traffic waits 6 m from the track (`CROSSING_STOP_M`), so a nose stops at z -98, 1 m from the creek line, at both crossings | x -198 to -97 |
| D6 | FIX | Landmark 6, Thames Street Bridge parapets | On the circuit: Thames Street from z -148 to 0 is the last leg. Slice 6 and section 6 guard only the Severn Street parapets ("beside the circuit's west leg") | (-104, -97) |
| D7 | FIX | Ways out | `north-drove` gate (-150, -600) to the road end (-168, -640): 43.9 m. `south-crest` (-360, 338) to (-400, 356): 43.9 m. Slice 2's own test allows 40 m | |
| D8 | FIX | Dead ends (rule 3; slice 2 test "every road end is a junction, a way out or a return") | For good: Eden, Ribble and Dee Streets end at x -230 on nothing (the back road is 100 to 120 m further west); `itchen-west` ends at (-200, -68), 18 m short of the Gardens rectangle. Between slices: the east ends of Coquet, Eden, Ribble, Dee and Usk Streets at x 48 meet nothing until Humber Street (slice 4); `coquet-west` at (-262, -148) meets nothing until `coquet-lane` (slice 6) | |
| D9 | FIX | Pull request 92 (merged by slice 1a) against later slices | Fences `n-road-west` and `n-road-east` (x -109 and -99, 243 m each) and three hedges stand inside the 15 m carriageway of `thames-north` (slice 2: the plan says "same line", but pull request 92's road is 7 m wide). House `north-3` (-119, -210) overlaps Eden Street by 6 m. Fence `n-back-east` (z -247) runs through the station building, the platform, Humber Street, the main line and a loop. `w-back-north` (x -246) runs 120 m through the Gardens and 9 m from the rotunda; `w-b`, `w-c` 46 m each into the Gardens. `n-corner-west` passes 3.8 m from St Paul's. The homestead (-160, -236), its shed and track lie inside the North End. `w-road-south` and a hedge lie in the carriageway of `inland-road` where it bends at x -270. `s-back` (z 295) ends 25 m out in the target sea | see `review_geom.out.txt` |
| D10 | NOTE | Station yard rectangle | Overlaps the North Harbour Seawall collider by 8 x 20 m; its south-east corner is up to 15 m into the target sea (the target coast runs 52 m inside it); the mole's root is inside it | x 107 to 122, z -222 to -150 |
| D11 | NOTE | Areas | Gardens and paddocks overlap 50 x 120 m; South Hill and paddocks 40 x 94 m | |
| D12 | NOTE | Landmark 15, mole and Holmes Wharf "with a track" | At x 185 to 238: past the kept stop line (x 180) and partly past the ground mesh (x 225) | |
| D13 | NOTE | St Luke's (landmark 4) | Fits only a strip 20 m deep: 10 m from the edge of `itchen-west`, 13 m from the creek, 20 m from the main line; today's fence line (x -191.8) and shelter belt (x -196.5) run through the site | (-181, -84) |
| D14 | NOTE | North End rectangle | Today's north railhead (30, -198) is 4 m inside it; slice 3 comes before the stub is replaced | |
| D15 | NOTE | Target polylines | The roads are corner polylines (26 degrees at the second point of `hill-road`); `makeRailPath()` takes lines and arcs, and its test rejects a kink (`tests/harbourRail.test.mjs:38`) | |

---

## E. Internal consistency

Road lengths: the table, the 3,685 m total and slice 2's 1,630 m all agree with `target.json` (3,684.5 m; 274 + 222 + 579 + 409 + 146).

| # | Grade | Where | Fault |
|---|---|---|---|
| E1 | BLOCKER | section 4 | see BL3 |
| E2 | FIX | 5.2 and 2.6 rule 5 ("the 14 barricades seal the same loop; no new road is open") against 2.6 rule 1 ("one where each street leaves the circuit") | Three new roads leave the circuit where no barricade stands: `coquet-east` (straight on at Turn 5), `coquet-west` (at Turn 4), `itchen-west` (off the Severn Street leg). 17 are needed, and slice 1's frozen test fingerprints 14 |
| E3 | FIX | 5.3 ("the trains' frequency in every mode" must not change) against slice 5 | Of the 15 timetable rows, 12 pass over the crossings; 6 of those run today (goods and yard). Slice 5 runs the rest: 6 to 12 closings per timetable weekday, in the Race too, with longer trains. A-023 wants the timetable's frequency, so the fault is in 5.3's wording, but a builder reading 5.3 would stop |
| E4 | FIX | 5.2 against `RACE_DAYS.md` | The seven days, War Day among them, are Race settings (section 1: "Race setup offers: Day"; free roam "not in scope now"), and section 4 has "the race may finish at the station". The plan puts the station outside the sealed loop, allows no new traffic in the Race, and puts the march on Thames Street, which is the circuit. It does not say in which mode War Day happens |
| E5 | FIX | section 4, row 1 and last paragraph | "removes causes 3, 4 and 5 ... from every view at once", "changes the picture at every edge". Pull request 92: all 23 fence runs are parallel or square to the old edge, and the back fences at x -246, z -247 and z 295 are a fourth rectangle (against rule 5 too); the east edge gets nothing; its review says the land behind the north crest "cannot be seen from any drivable point" until fault 2 is fixed |
| E6 | FIX | `target.json` against section 3 | `coquet-lane` is slice 6 in the data and absent from slice 6's text. Usk Street is slice 3 in the table; 146 m of it is built in slice 2 (the text says so). The paddocks area is marked slice 1; slice 1 builds no paddock table |
| E7 | FIX | section 6, licence text | "real streets and landmarks in their real order" against the same section's "order ... from general knowledge, to be checked"; "about a third of their real spacing" when no real spacing has been read |
| E8 | NOTE | slice 4a | "day kinds ... holiday, war day" need `raceDays.ts`, which the plan first builds in slice 5c |
| E9 | NOTE | 2.3 landmark table | St Luke's and the gasworks "close the view from Thames Street north"; neither cost is counted in the Thames north views. Running total there for slices 1 to 3: 29,000 of 51,360 triangles; calls are given for slice 3 only (60 of 373) |
| E10 | NOTE | slice 4, slice 7 costs | The harbour reference view looks east (yaw 1.48 from (96, 4.5)). "The harbour view looking north" is not a reference view, and the moorings (54 degrees off its axis) and most of the mole are outside it |

---

## F. The method checklist

| Required part | Verdict | What is missing |
|---|---|---|
| Read first | partly | `MOOD.md`, §4.1, circuit, world, terrain, rails, ISSUES, HISTORY: cited. `RACE_DAYS.md`: cited once, its section 4 not used (E4). "Working tips": not cited (added to `main` after `300474e`) |
| Measure the world | present | Sight lines are street lengths (A9) |
| Research read and cited | partly | First rounds only (BL1, BL2, C3 to C6) |
| 1. Map of now, coordinates, why boxed in | present | A1 to A4 |
| 2. Target, each item marked | partly | Streets, blocks, landmarks, roads, creek, shore, railway: present with marks. Paddocks: one 300 x 1,040 m rectangle. Shelter belts and fences: no coordinates. Two marks wrong (rows B2, B3 of section B) |
| 3. Slices | partly | table below |
| 4. Order, most un-boxing first | partly | Present and argued; BL3 and E5 |
| 5. What must not change | present | E2, E3, E4 |
| Owner: wire fences, mood | partly | Rule 5 present; contradicted by what slice 1 merges (E5) |
| Owner: data pipeline, composition rules | present | 2.1, 2.6 |
| Owner: faults with their size | partly | Section 1 yes; section 6 lists unknowns without sizes |

| Slice | Adds | Files | Cost against limits | How tiers keep it inside | Tests | Blender or Meshy |
|---|---|---|---|---|---|---|
| 1 | present | present (`tests/sim.test.mjs` missing, G2) | present (9,000 triangles; no draw calls) | partly (pull request 92's 45 m wire rule not named) | present | present (nothing) |
| 2 | present | present (`boundaryFence.ts`, `tests/railway.test.mjs` missing) | partly (new views; Thames north triangles only, no calls) | present (two ground densities, active set) | present | present (nothing) |
| 3 | present | present | present | present (kits, 80 m tiles, 3a first) | present | present |
| 4 | present | present | partly (no cost in the Thames north views for the gasworks) | partly (trains "added to the tiers", no rule) | present | present |
| 5 | present | present | partly (the express only; crowd and march not costed) | present (8,000 past 45 m) | partly | present (required) |
| 6 | present | partly (`coquet-lane` missing) | present | missing | partly (one test) | present |
| 7 | present | present | partly (in a view that does not see it, E10) | missing | present | present |
| 8 | present | present | partly (stooks only) | partly | missing | present |
| 9 | partly | missing | missing | missing | missing | missing |
| 10 | partly | missing | missing | missing | missing | missing |
| 11 | partly | partly | missing | missing | partly ("identical output") | missing |

Slice size: slice 5 holds carriage research, four Blender models, `raceDays.ts` (which `RACE_DAYS.md` assigns to Gemini, U-036), a crowd and a march: more than one pass of three pull requests.

---

## G. Feasibility risks the plan does not mention

| # | Grade | Risk | In the code | Size |
|---|---|---|---|---|
| G1 | FIX | The station stands on the north rise | `terrain.ts:695-697` (701 on `101605c`): the ground climbs 5.2 m between z -160 and -230 across the whole width; rails follow the ground (`oamaruWorld.ts:1217`). Heights today: goods shed 1.2 m, gasworks 2.6, signal cabin and loop throat 3.6, platform south end 5.2, station 6.2 | the main line on x 95 climbs 1 in 13 on average, 1 in 9 at the steepest (11%), through the loop throat; the first 20 m of platform slopes 1 m. The landform table of slice 2b is described only for the west hill |
| G2 | FIX | Slices 1 and 2 turn two existing tests red, and the plan does not list them | `tests/sim.test.mjs:1717-1739` (U-056): every post on the `WORLD_EDGE` rectangle, no gap over 3.1 m: fails on slice 1a's gates and rail openings; line 1706 has the literal -172. `tests/railway.test.mjs:56-60`: both railheads must be outside `WORLD_EDGE`: fails in slice 2, when the edge moves past (30, -198) and (-226, -20), not in slice 4 where the plan changes that rule | two tests; slice 4a's "pass unchanged" holds only if slice 2 has edited one already |
| G3 | FIX | The boundary fence follows `WORLD_EDGE` | `boundaryFence.ts:29-40` builds the fence from `WORLD_EDGE`. Moving the edge in slice 2 redraws it as a rectangle round the new edge (about 2,200 m and 730 posts with slice 2's edge), against rule 5. No slice says the fence is taken out; `boundaryFence.ts` is not in slice 2's files | |
| G4 | FIX | Bare railheads in open, drivable country for several passes | After slice 2 the north stub (to slice 4) and the south-west stub at (-226, -20) (to slice 6c) lie inside the stop line; the two shelter belts (`oamaruWorld.ts:4489-4492`) no longer hide where trains appear; the south-west stub is in plain view from the back road, 100 to 120 m away | cause 8 gets worse before it gets better |
| G5 | FIX | Far plane and height fog against the new high ground and the overlook | Far plane 520 m; fog at 0.30 density from 10 m up. Quay to the hill road 435 m, wharf end to it 508 m: a 25 to 30 m hill face there is 26 to 34% fogged and is cut by the far plane just behind. Overlook to the seawall 468 m, to the wharf end 524 m: street level is 98 to 99% fogged and the water 100%, so "the view back over the roofs and the harbour" shows roofs (12% fogged at 280 m) above a fogged town and no harbour. No slice touches the fog or the far plane | |
| G6 | FIX | Tight curves and one train at a time | The kept 25 m radius curve (`railway.ts:28`) will carry a 4-6-2 and bogie carriages (`railway-now.md` 7, row 18: untested). `railway.ts:310-318`: one train at a time on `MAIN_LINE` only; slice 4b's goods train standing in the loop while another passes needs a second path and two trains | |
| G7 | NOTE | `isInUrbanBuildingLot` and `urbanVergeBlend` read "the first 12" colliders (`terrain.ts:702-709`, `729-733`) | New blocks and lots are not levelled or verge-blended unless that rule is replaced; slice 3 does not name it |
| G8 | NOTE | `tests/harbourRail.test.mjs:40` | Harbour line must be 180 to 200 m; slice 10's rails must be their own path |
| G9 | NOTE | Rapier edge walls, 300 m half-length (`rapierWorld.ts:199-202`) | Cover 600 m; the target edge is 740 x 1,040 m. Slice 2a covers this in words |
| G10 | NOTE | `tools/tyreGrip/slides.mjs:84-85`, `tools/contactTrial/scenes.mjs:278` | The first walks the whole `WORLD_EDGE` box at 2 m (4.5 times more points after slice 2); the second starts at the literal z -165 |
| G11 | NOTE | `TOUCHES.md` level crossing keeper | "Only when the Ford is jammed against a building or the town's edge does he stop": reads the 'World edge' contact, which moves |
| G12 | NOTE | Ground at 2 m cells | The target land at 2 m cells would be 346,840 triangles against 134,400 today; the two-density rule is what keeps it down and it is not costed in total |

---

## Method of this review
- Section 1 numbers recomputed from the code at `300474e` (lengths, fence posts, fog from the `FogExp2` and `heightFog.ts` formulas), then the same constants looked up on `101605c`.
- Every cited id opened in the documents at `300474e`; the research files opened as they stand now.
- `target.json` checked by sampling every polyline at 0.5 m against the colliders, roads, footpaths, circuit and railway of `evidence/world-now.json` and the segments of `railway.ts`; landmarks are points, so a footprint is only assumed where one is stated in the plan (station 60 x 12 m, platform).
- Not done: no build, no test run, no picture rendered; the evidence inventories were spot-checked (colliders, streets, railway segments, fence, fog, budget all agree with the code), not re-derived in full.

---

## What was done about this review (added by the plan's author, 24 Dec 2026, 19:10 NZ; not part of the review)

- BL1, BL2, BL3: corrected (foot bridge taken off the station and listed under what cannot be shown; War Day and the timetable rewritten from the second-round research; a new slice 4 makes the north shore land before the station).
- A1 to A9, B1 to B16, C3 to C12, D1 to D9, E2 to E7, G1 to G5: corrected in the text or in `target.json`.
- Slices renumbered 1 to 13; slices 8 to 13 now have files, cost, tests and Blender or Meshy needs, 10 to 13 in a table.
- Still open: G6 (the 25 m curve is only checked by picture in slice 8b); G12 (the two-density ground is not costed in total, only the 347,000 it avoids); F (slice 9's crowd has no number; section 6 gives sizes for what cannot be shown but not for every unknown); every drawing cost is an estimate, no build was run.
- Not reviewed: the second version as a whole, and sections 2.5 (paddocks, gardens, ponds) and 2.10 (trees and shade), which were added after this review.
