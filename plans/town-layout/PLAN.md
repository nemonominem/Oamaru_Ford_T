# The town in its true layout of 1914

Gilles, 28 Dec 2026, on three faults of the layout (Thames Street ends at Itchen Street, where the A.M.P. building closes the view; both banks stand beyond the railway and the creek; the Church of England has the west corner of Tees Street): "Fix everything".

The layout is one table, `src/sim/townPlan.ts` (finding H-163, test `tests/townPlan.test.mjs`): true metres of 1911, and one rule that places them in the game. This file says what hangs on the old layout, in which order it moves, and where the game knowingly departs. It goes when the last step is merged.

## The rule

"Everything must be true to what the city plan and layout was in 1914" (Gilles, 28 Dec 2026). So:

- Every street and building stands at its true place, in its true direction, width and distance. No scale but 1, no departure for convenience. What is not known is marked as a guess, not bent to fit.
- **It holds for the harbour, the creek and the hills too**, "except the few 'fancy' villas we added" (Gilles, same day): the row on the Cape Wanbrow road (U-071) stays as a licence. It may move with its hill, but is not measured against 1914.
- **The day is August 1914, the plan is of March 1911.** What was built, burnt, moved, opened or renamed in between has to be found, street by street, before a place counts as true (3a-2, slice 1). Until then a place is "1911, not checked for 1914". The switch keeps its name `?town=1911`.

## What changes

| Now | Then |
|---|---|
| "Thames Street" runs past Itchen Street to Wansbeck Street | Its southern half is Tees Street; Thames Street begins at Itchen Street and runs north, 527 m to the memorial (H-184), 7.8 degrees towards the sea |
| Post office, banks, Empire Hotel, Opera House, court and Athenaeum stand south of Itchen Street | Each at its measured place north of railway and creek |
| "Severn Street" is the west side of the circuit | That road is Wharfe Street; Severn Street leaves Thames Street at the memorial |
| The railway crosses north of the memorial's square and turns to the harbour | It crosses Thames Street 41 m north of Itchen Street |

## Decided by Gilles, 28 Dec 2026

- **The Race's lap grows to about 2.0 km** (reckoned with the old town at 0.72; at true scale it has to be worked out again, and if it comes out much longer, Gilles is asked), up Thames Street to the memorial and back: "Absolutely requied indeed."
- **Arthur's lesson goes down Thames Street too**: "he can takes us down Thams street toio and give a bit of an contemprary comment on how the 'new' car traffic is being handed", "and how the city is getting very modern". It drives the Race's circuit, so there is one circuit in the game: 2,050 m, some five and a half minutes at his pace, three now.
- **The creek**: "We also need a good rendering of the crrek".
- **Claude-credit building waits** until the credits renew on 31 Dec 2026, 4 pm. Until then Claude does only plan and research. Gilles, 30 Dec 2026: this hold applies to Claude credits (Duet, Claude Work or Claude CLI), **not to Mistral Vibe**.
- **Cross-plan order (Gilles, 30 Dec 2026):** existing-deviation audit → **LiDAR elevation baseline and 2021→1914 correction register** → this layout plan → layout-dependent visual work. Getting the LiDAR elevations in is critical before layout implementation, or the work may need fixing again. Raw 2021 heights are evidence for the baseline, not 1914 facts. C-121 part 1 is accepted; remaining C-121 may run as a narrow independent exception before layout-dependent visual work. `plans/visuals/OVERHAUL.md` is **not** the master plan.

## What hangs on the old layout

| What | Where | How it is written now |
|---|---|---|
| Roads, footpaths, kerbs, surfaces, height of the ground | `terrain.ts` | rectangles along the world's axes |
| The circuit: Race, lesson, rivals, drays, laps | `terrain.ts` (`CIRCUIT_LOOP_POINTS`), `circuitPath.ts`, `circuitDriving.ts`, `raceCourse.ts`, `breweryRun.ts` | corner points; places as distances along the loop |
| Lesson beats | `arthurTour.ts` | distances along the loop |
| Ground mesh and the edge of the world | `terrain.ts` (`WORLD_EDGE`, `GROUND_MESH`), `boundaryFence.ts`, `countryside.ts`, `countryRoads.ts` | one rectangle; the north edge is 104 m past the corner and must lie beyond 600 m |
| Thames Street's own things: trees, carts, cars, rails, crossing, gutter, verandas | `thamesStreet.ts`, `vegetation.ts`, `standingCarts.ts`, `shopfrontPlan.ts` | from the street's middle line and front line: ready to be placed by a frame |
| Measured fronts | `thamesRows.ts`, `itchenRows.ts`, `townBuildings.ts`, `openings.ts`, `render/rowStores.ts` | one of four directions |
| Railway, crossings, keeper, hut | `railway.ts`, `crossingKeeper.ts`, `keeperHut.ts`, `harbourRail.ts` | segments, crossings on straight axes |
| The memorial and going round it | `roadIslands.ts`, `troopersMemorial.ts` | a place on the axis of the road |
| Moving things | `oamaruTraffic.ts`, `people/crowd.ts`, `streetDogs.ts`, `streetCats.ts`, `streetGeese.ts` | places in world metres |
| Words and maps | `MinimapOverlay.tsx`, `historicalBuildings.ts`, `streetVoices.ts`, `errands.ts`, `whosWho.ts`, help topics | street names, map bounds, places of plaques |
| Checks | about 45 tests and tools, `src/qa/scenarios/`, `benchPlan.ts`, reference views | positions typed in |

**A name used twice.** A real J. Q. Finch had a shop in Thames Street in 1911, and the game's constable is called Finch. No real name belongs to a character (`characterNames.ts`): before that shop is lettered in step 5, the constable gets another name or the shop stays without one.

## Elevation gate before step 1 (Gilles, 30 Dec 2026)

**No layout implementation slice starts until recipe 16's LiDAR elevation baseline is complete and Gilles accepts it.** Export every affected id and coordinate; sample it through REF-094 with the held DEM; compare it with `getRenderedGroundHeight()` in both layouts; apply the DEM's ±0.2 m vertical (95%), ±1.0 m horizontal (95%) and the anchor/slope margins. Cover above-bridge roads, the Empire Hotel and banks, the memorial at PLAN (0,508), the centred comparison (0,489.6) and REF-094's actual OSM node (3.0,489.6), live and planned railway crossings, and narrowed frontages. A separate 2021→1914 register records later cuttings, quarries, reclamation and raised footpaths, including the Star & Garter 0.37 m lesson. Raw 2021 heights are not promoted to 1914 facts. Fresh independent review and Gilles's acceptance precede any `src/` edit.

**Gilles's gate rulings, 30 Dec 2026 (C-253):**

- **Baseline and next slice:** REF-104 is accepted **only as read-only evidence** for targeted 2021→1914 correction research. No physical layout slice is authorised; a town-aware terrain/datum plan must return for his approval. This does not accept raw 2021 heights as 1914 facts or any of the 229 unresolved correction groups.
- **Memorial, settled 2 Jan 2027 (C-270):** Gilles: "Put the memorial is your best estimate of the position and orientation in 1914". PLAN (0,527), within 2 m, looking down Thames Street (H-184); the two record requests stay unsent until his own analysis. The ruling it replaces: hold PLAN (0,508) versus the modern-node 490.1 m comparison for the 2008 relocation plan/consent with exact old/new coordinates and levels, plus an original-site survey or photograph solved on fixed marks. The constructed (0,489.6) comparison is not a sourced target; no move is authorised.
- **Ground disc and potholes:** all 18 unregistered `ROAD_POTHOLES` rows are ruled for **later removal as a process correction**, in a separately authorised visual-plus-terrain-physics slice with before/after proof. This is not proof that no pothole existed; no row is removed now.
- **Bank corner:** plan the measured approximately **83°** correction for the first authorised bank slice; the current 90° geometry stays untouched until then.
- **Star & Garter:** a drawing-level glyph-run measurement and lay-over is required before front handover; the table-box comparison does not measure the rendered glyphs, and no lettering changes now.
- **LiDAR tiles:** keep all **1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes** local and ignored through baseline use and targeted corrections. Never commit raw tiles; reconcile the 72-study-box versus 1,251-downloaded scope before any reduction or sharing.

**Targeted research since the ruling, 30 Dec 2026 (read-only):** `docs/history/ground/lidar-elevation-baseline-2026.md` now holds the C-253 query/source log. NZTA identifies **Oamaru Monument Relocation, TNZ 0160/00**, awarded to **Fulton Hogan Ltd on 11 Mar 2008**, and names **Thames St (Oamaru) Safety Improvements**; NZ History and Heritage List 2273 confirm the 40 m/180° move but still supply no exact old/new coordinates or levels. The War Graves coordinate and PR-only Severn Street answer are rejected; ODT exact dates remain unverified. Separate Waitaki v2/NZTA v4 drafts are local, independently reviewed and unsent. The required Star & Garter drawing-level glyph proof is now complete (`sheets/star-garter-glyph/report.md`, clean mend verification); no lettering change is authorised or applied. The memorial and all 229 correction groups remain on hold; no physical layout or `src/` edit is authorised.

**Terrain/datum prerequisite:** `plans/town-layout/TERRAIN_DATUM_PREREQUISITE.md` was first drafted for Gilles's approval and is now **APPROVED WITH EXCLUSIONS under C-254 below**. It separates the town-aware classification/gutter refactor from altitude correction, distinguishes drivable `WORLD_EDGE` from detailed `GROUND_MESH`/far-ground coverage and covers all 229 unresolved groups. Recipe 17 rev. 1 has completed lines 1–18 with stated limits; separate latest-main integration and Gilles's visual/historical acceptance remain. The now-town numeric/scene/traffic/plan/view proofs are unchanged, four final sheets pass, independent review is complete with stated limits, and the owned 1911 differences still await Gilles's visual/historical acceptance. T2, every physical correction and every altitude-correction group still need their own evidence and approval.

**Terrain/datum approval, 30 Dec 2026 (C-254):** Gilles approved the architecture, §3.4 research order, coverage-first export and versioning the tried scripts under `tools/lidar/`. T0/T1 may start, and specifically reviewed 1911 classification/gutter **and drawing-rule** differences may ship after their own before/after report, independent review and Gilles's acceptance. T0 includes numeric classification, both gutter-height callers, the Thames road cutter/channel mesh and slabs, Tyne kerb channels and footpath side/kerbside classification. Raw 2021 heights, all 229 correction groups, T2 physical layout, memorial/pothole/bank/lettering changes and PR/push remain unapproved; every new 1911 guess stays registered and held. The C-253 research-only ruling above remains the historical record.

## The steps

The game on `main` can be played after each. A step that is meant to change nothing proves it: same traffic fingerprint (`tools/trafficTrace/run.mjs`), same reference views.

1. **A street has a frame.** A frame is a corner and an angle; a road, footpath, kerb, front or crash box is a rectangle in its street's frame. Whoever asks for the ground at a point turns the point into the frame first, so the rectangles stay and no caller learns about angles. **Done for the ground, the crash boxes, the car, the camera and people on foot (C-231, `src/sim/streetFrame.ts`): nothing changed, same traffic fingerprint.** Roads, kerbs, footpaths, the small map, what buildings hide and a walk along a footpath: done too (C-234, `src/sim/render/streetGround.ts`).
2. **Places by name.** Lesson beats, the start line, the race grid, carts, motorists, plaques, errands and fares take their place from the street, the building or a named leg of the circuit, no typed metres. **Done (C-232: `circuitDist()`, `START_LINE_DIST`, `stopBefore()`).** Left for step 3, because the new town needs others and not the same ones moved: the brewery dray's two rounds (`breweryRun.ts`), and Tommy, who waits in Severn Street behind the Courthouse, which will no longer be behind it.
3. **The new town beside the old one**, reached by `?town=1911` only; the old town stays the game until this one passes every check and the drawing limits. In pull requests of a day or less, each merged alone with the game unchanged for the player:

   | | What | Size | Proof |
   |---|---|---|---|
   | 3a | **One switch.** `town.ts` picks the layout once, at the start. `ROAD_RIBBON_SPECS`, `FOOTPATH_RECTS`, `CIRCUIT_LOOP_POINTS`, the lots and the checkpoints of the new town are made from `townPlan.ts`, with a frame for Thames Street and all that leaves it | medium | old town: same traffic fingerprint, same pictures; new: `townPlan.test.mjs` compares roads with the plan |
   | 3a-2 | **The true scale**, before 3b, in the slices below | large | `plan` sheet: every street within 1 m, no departure used; every building south of Itchen Street within 1 m |
   | 3b | **The ground north**: `WORLD_EDGE`, `GROUND_MESH` and the fence to z -900 (the station, and Thames Street as far as Ribble Street); level ground for the town (`computeBaseDatumHeight` rises beyond z -160); far ground joined | medium | no step in the road over 2 cm, no hole at the edge |
   | 3c | **Railway and creek**: main line by `PLAN_RAILWAY`, crossing 41 m north of Itchen Street with keeper and hut; the bridge, banks, water and the timber railway bridge (below) | large | train, crossing and crash tests on both layouts |
   | 3d | **The measured buildings at their places**, turned with the street: Bank of New South Wales, National Bank, Empire Hotel, Post Office, Opera House, court, Athenaeum; St Luke's place kept free on its corner. `ThamesRow` gets its place from `PLAN_PLOTS`. Street things (trees, gutter, crossing, rails, verandas, carts, cars) are laid in the frame | large | fronts against their records; ceilings |
   | 3e | **All other plots as plain buildings** (below) | medium | `PLAN_PLOTS`: right width, depth, storeys; ceilings |
   | 3f | **The circuit**: Race and lesson, start line, ropes, grid, the turn round the memorial, brewery dray, blockades, people, dogs, Tommy's place, small map | large | race tests, no one stands over 10 s in six trial races, a lap by Arthur without touching anything |
   | 3g | **Arthur's lines**, plaques, street names, help pages, `HISTORY` words in `whosWho.ts` | small | tour tests; Gilles reads the lines first |

   **3a-2 in slices.** At true scale, with the corner of Thames and Itchen Streets where it is (x -104, z -68), the middle lines lie about here in the game:

   | Street | At 0.72 | True |
   |---|---|---|
   | Tees Street, south end | x -112, z 106 | x -115, z 174 |
   | Tyne Street | x -24, z -62 to 104 | x 7, z -60 to 171 |
   | Harbour Street | x 7, z -18 to 107 | x 51, z 1 to 176 |
   | Wharfe Street | x -199, z -99 to 107 | x -236, z -112 to 176 |
   | Wansbeck Street | z 107, x -199 to 8 | z 176, x -235 to 52 |

   1. **1911 to 1914** (research, no code): newspapers, council and building notices, photographs with a date, for every street and plot of `townPlan.ts`; each find a row in `entries/`; the table gets the state of August 1914.
   2. **The streets**: `southScale` 1; the roads south of Itchen Street made from `PLAN_STREETS` like those of 3a, with their real widths, Itchen Street west and Wansbeck Street with them. 3a still takes the old roads as they are.
   3. **The buildings**: `PLAN_PLOTS` holds none south of Itchen Street yet. They are read off the insurers' sheets first, then the measured rows of Harbour, Tyne and Itchen Streets are set on them at full width.
   4. **The edge**: true Wharfe Street lies 46 m beyond today's west edge of the world (x -190), and true Wansbeck Street 20 m from where the cape road now runs (z 196). So the edge, the hill, the villas, the cape road and the quay move with them. How the shore lies to the true streets is measured before anything is moved.
   5. **The lap** worked out on the true streets, before 3f.

4. **The change-over**, after Gilles has seen it: the new town is the game, the old layout and the switch are deleted in the same pull request.
5. **Fronts**, one or two in a pull request, by their pictures (`STANDARDS.md` §3), in the order in which one passes them closest:
   1. A.M.P. building (REF-063, REF-067): it closes the view for the whole of Thames Street, first of all.
   2. St Luke's on the corner of Tees and Itchen Streets (H-053), tower and spire of 1913 seen from everywhere.
   3. The corners at the crossing and the bridge, where Race and lesson slow down.
   4. The east side from the bridge to Wear Street, then the west side: covered footpaths, shops of 4 to 7 m (Snadden, Procter, Mackintosh have pictures).
   5. North of Wear Street to the memorial.

6. **The harbour at true size**, after the town: `LENGTH_SCALE` 1, by the engineer's plan of 28 July 1914 (Culture Waitaki 120208, H-114 to H-122), joined to the true shore of 3a-2. To settle first: how far the ground and the sea are drawn, and what the view costs.
7. **The hills at true shape**: Cape Wanbrow and the rise behind the town. The official 2021 Otago coastal LiDAR DEM (**REF-099**), placed through **REF-094** and compared in **REF-104**, is the elevation baseline chosen for the audit, **not yet a 1914 height source**. REF-095 is the earlier derived place table, not the raw DEM source. Recipe 16's correction register must take out later cuttings and quarries with dated evidence before any height is built; a survey plan of the time still outranks it. Rights, accuracy, attribution and margins are recorded before use.

**A plain building until its front is measured**: a box of the plot's width and depth, its roof by `roofShape()`, wall by the plan's material, doors and windows from its trade (`USES`), a veranda where the plan draws one, no name, no ornament. Grey is not a colour of the game: it wears the pale stone or painted wood of its row, and `basis: 'guess'`. Nothing is invented on it.

**Speed.** Thames Street's view grows from about 100 m to 500 m and gains some sixty buildings. Its ceilings are 500,000 triangles, of them 250,000 for buildings, and 750 draw calls; on 28 Dec 438,073, 239,732 and 543 are used. Gilles, 30 Dec 2026: these ceilings govern the expanded 1911 view. For the current town, the later C-210 row in `ISSUES.md` governs (Harbour Street 1,000,000 triangles/1,750 calls, Thames Street 500,000/750, detail before frame rate down to 20 fps), provisional until the phone `?bench=1` run; the older conflicting OVERHAUL numbers do not override these later scope-specific decisions. So:
- Beyond 60 m a front is drawn plain (`DRAW_RULES.frontFineToM`); beyond 150 m a whole side of the street between two cross streets is one mesh of boxes with their openings, about 60 triangles a building. Sixty buildings cost under 10,000 triangles and about 12 draw calls that way.
- The five measured fronts no longer stand within one view: Post Office and Opera House are 200 m apart. That frees more than the plain buildings take. To be counted after 3d, before 3e.
- If a view still needs more than its ceiling, the frame-time thread gets the count first. No ceiling is raised without a timing on a device.

## The creek

What it looked like is H-164 (REF-080 to REF-084): a slow, dark, smooth pool between earth banks of 3 to 5 m with flax, grass, bushes and large trees, a basket arch of 7.3 m under the full width of Thames Street, a tall timber trestle for the railway.

- **From the car** one sees two low stone parapets with railings and the tree tops, and the water only for a moment over them; from the crossing, the trestle and the wharf side, the pool itself. So banks, trees and trestle matter more than the water's surface.
- **The ground**: the channel is cut by `PLAN_CREEK` in `terrain.ts`, as a cross-section along a line, the way `HARBOUR_SHORE` has its `SHORE_PROFILES`: a new row there, no new code for one bank.
- **The water**: the harbour's material with other numbers. Its shader has the waves' height typed in (13 cm); that becomes a number, near 0 for the creek, with a brown-green depth colour and a slow drift down to the sea. Two materials with the same shader text share one program, so the limit of 58 is not touched. No second picture. What stands on the bank is not mirrored: the water mirrors the sky, and the dark mirror of the photographs comes from a strip of shade at the foot of the banks. A true mirror would draw the street twice.
- **The bridge**: parapet, coping and railing from `PROFILES` and `RAILS`; the arch is only built on the sides that can be seen.
- **The railway bridge**: posts, rakers and deck, one mesh, repeated by bay.
- **The bank's plants**: rows in `vegetation.ts`; flax (harakeke) is a new kind, with a picture in the atlas.
- **The car**: parapets are crash boxes; the banks are fenced off (guess), so nobody drives in.

## The station and the way there

For the farewell of August 1914 (its own thread). The station lies 235 m to the sea side and 825 m north of the corner (H-165, inferred), in the game about x 241, z -853. The way of the troops is known (North Otago Times, 18 August 1914): from the drill hall along Thames Street, then "the Ribble street corner to the station". Ribble Street meets Thames Street 768 m from Itchen Street, 260 m beyond the memorial. So Thames Street goes on past the memorial one day: the road's north end stays open, nothing solid is built across it. Step 3b makes the ground wide enough; that end of Thames Street, Ribble Street and the station itself belong to the farewell and are not needed for the change-over.

## Arthur in Thames Street: draft lines

Gilles, 28 Dec 2026, on the last line: two or three more of that tone, "the akmw of progress", to contrast with the war to come, and one on where the money of the town and region comes from. Arthur himself never hints at the war. The picture theatres have their own thread; the line on the Opera House waits for it.

For Gilles to read before they are built. Each rests on a finding; a line with a day is only said from then on. No line quotes an Oamaru speed limit: there was none in 1912 and none is known for 1914 (H-022).

| Where | Line | Rests on |
|---|---|---|
| Turning in at the A.M.P. corner | "Now, Thames Street. Two chains wide, they laid it out, so a bullock team could turn. Turns out it suits a motor car just as well." | width H-048; the bullocks are a common explanation, not sourced for Oamaru |
| The bridge | "You'd not know there's a creek under us. They built the bridge as wide as the street, so nobody notices it but the trout." | H-164 |
| Between the tree rows | "The cabs had their stand in the middle of the street before there was a motor in the town. Where a motor's to stand, nobody has told me yet. So I ask the horses." | H-162: cab stand in the middle, January 1893. No by-law or report on where motors stood was found up to 1914 (searched 28 Dec 2026); horses in the middle and cars at the kerb are the 1920s (REF-059) |
| Behind a dray | "Ease off behind him. The Council was asked to fix a speed for motors, and wouldn't. They leave it to the Magistrate to say what's too fast. So don't give him an opinion to form." | H-022 |
| A corner | "Slow at the corners, mind. There is a by-law for that one, and Constable Finch knows it by heart. It's the only one he does." | H-022; Finch is invented |
| Opera House | "Electric light in there, since nineteen-seven. And moving pictures now. You can watch a train come in without getting smuts in your eye." | H-033, H-069 |
| Gas lamps, from 30 April | "Four to one, they voted for the electric light, all through the town. Thirty thousand pounds! In a year or two the lamplighter'll be out of a job, and I'll be mending dynamos." | H-166 (510 to 129) |
| The young trees, from 27 June | "Plane trees down the middle, just planted. Half the town writes to the paper for them and half against. Don't you run one over and settle it." | H-068 |
| Turning at the memorial | "Ten years ago I'd have shod a horse to come up here. Now look: motors, telephones, water in the pipes. I don't know what they'll find left to invent." | the telephone poles H-040; his own words otherwise |
| On the way back: poles | "The girls at the telephone exchange know every voice in town, and most of its business. Now the Government has ordered a machine to do it. You turn a dial, and nobody says good morning. Who's going to tell us the news?" | H-168: the machine is verified as ordered, 1913; that women worked Oamaru's board is inferred. Changed after Gilles's word of 28 Dec 2026 ("Women used to man these"); his yes to this wording is open |
| On the way back: a tap or trough | "That water comes all the way from the Waitaki, through the hills and over the gullies, and out of a tap in my kitchen. My father had two buckets and a bad back. Some nights I turn it on just to hear it." | H-168, verified; father and kitchen invented |
| On the way back: the port in view, from 18 May | "A lamb goes into the cold here, sails right round the world, and comes out fresh on a plate in London. The big steamers call for them now. And I can't keep a chop till Tuesday." | H-060, H-067, verified |
| A yard or workshop | "There's a builder here made his own motor car. Drives it to the job, hitches the engine to a saw, and it cuts his timber. Give it ten years and a man'll have nothing to do but steer." | H-168, verified (1909) |
| The banks, or Harbour Street | "What paid for all this stone? Wool, wheat and mutton. The farmer grows it, the merchant stores it, the harbour sends it off, and the bank has the best columns. Draw your own conclusion." | H-058 (wool, grain, frozen meat, the quarries; secondary), H-127 (the merchants' stores, verified) |

## Departures: withdrawn

"Everything must be true to what the city plan and layout was in 1914" (Gilles, 28 Dec 2026). The 0.72 south of Itchen Street was never his choice. None of the rows below is allowed any more; `TOWN_DEPARTURES` in `townPlan.ts` still lists them, because the game is still built that way, and loses each row in the step that mends it.

| Departure, as built | Mended in |
|---|---|
| South of Itchen Street distances are drawn at 0.72, buildings at their true size | 3a-2, slice 2: `southScale` 1 |
| Wharfe Street 47 m too near | 3a-2, slices 2 and 4 |
| Harbour Street up to 16 m too far to the sea | 3a-2, slices 2 and 3 |
| Tees Street 8 m, Wansbeck Street 12 m off | 3a-2, slice 2 |
| Fronts north of the wharf road at 71 % of their width | 3a-2, slice 3 |
| The wharf road is a full road; in 1911 only a right of way ran there between Tees and Tyne Streets, and every circuit uses it | 3a-2, slice 2 (its true width) and 3f (the circuit goes another way) |
| The Criterion Private Hotel stands across Tyne Street from its true place (`harbourStreet.ts`, `CRITERION_CORNERS`) | 3a-2, slice 3 |
| Quay and cape road run in straight lines | 3a-2, slice 4 |
| Harbour works at 0.35 of their real length (`LENGTH_SCALE` in `harbour1914.ts`) | step 6 |
| The shape and height of the hills are drawn without a source | step 7 |
