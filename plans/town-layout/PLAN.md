# The town in its true layout of 1911

Gilles, 28 Dec 2026, on three faults of the layout (Thames Street ends at Itchen Street, where the A.M.P. building closes the view; both banks stand beyond the railway and the creek; the Church of England has the west corner of Tees Street): "Fix everything".

The layout is one table, `src/sim/townPlan.ts` (finding H-163, test `tests/townPlan.test.mjs`): true metres of 1911, and one rule that places them in the game. This file says what hangs on the old layout, in which order it moves, and where the game knowingly departs. It goes when the last step is merged.

## What changes

| Now | Then |
|---|---|
| "Thames Street" runs past Itchen Street to Wansbeck Street | Its southern half is Tees Street; Thames Street begins at Itchen Street and runs north, 508 m to the memorial, 7.8 degrees towards the sea |
| Post office, banks, Empire Hotel, Opera House, court and Athenaeum stand south of Itchen Street | Each at its measured place north of railway and creek |
| "Severn Street" is the west side of the circuit | That road is Wharfe Street; Severn Street leaves Thames Street at the memorial |
| The railway crosses north of the memorial's square and turns to the harbour | It crosses Thames Street 41 m north of Itchen Street |

## Open, Gilles's to decide

- **The Race's lap**: about 2.0 km with Thames Street to the memorial and back, 1.2 km now.
- **Arthur's lesson**: about 1.0 km through the old town only, without Thames Street.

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

## The steps

The game on `main` can be played after each. A step that is meant to change nothing proves it: same traffic fingerprint (`tools/trafficTrace/run.mjs`), same reference views.

1. **A street has a frame.** A frame is a corner and an angle; a road, footpath, kerb, front or crash box is a rectangle in its street's frame. Whoever asks for the ground at a point turns the point into the frame first, so the rectangles stay and no caller learns about angles. **Done for the ground, the crash boxes, the car, the camera and people on foot (C-231, `src/sim/streetFrame.ts`): nothing changed, same traffic fingerprint.** Left for step 3, with the first street that uses it: drawing roads, kerbs and footpaths in a frame, what buildings hide (`render/behindBuildings.ts`), the errand's direction along a footpath, the small map.
2. **Places by name.** Lesson beats, the start line, the race grid, carts, motorists, plaques, errands and fares take their place from the street, the building or a named leg of the circuit, no typed metres. **Done (C-232: `circuitDist()`, `START_LINE_DIST`, `stopBefore()`).** Left for step 3, because the new town needs others and not the same ones moved: the brewery dray's two rounds (`breweryRun.ts`), and Tommy, who waits in Severn Street behind the Courthouse, which will no longer be behind it.
3. **The new town beside the old one**, built from `townPlan.ts` and reached by `?town=1911` only: streets, creek, railway, ground to the north, edge of the world, the buildings moved, both circuits, the map. The old town stays the game until this one passes every check and the drawing limits.
4. **The change-over**, after Gilles has seen it: the new town is the game, the old layout and the switch are deleted in the same pull request.
5. **What is new**: A.M.P. building, Church of England, then the shops of Thames Street, front by front by their pictures (`STANDARDS.md` §3). Until a shop is measured it is a plain front of the right width, depth and storeys, marked as a guess.

**Speed.** Thames Street's view grows from about 100 m to 500 m and gains some fifty buildings. Its ceilings are 500,000 triangles, of them 250,000 for buildings, and 750 draw calls; 440,803 and 239,732 are used. So step 3 needs the far shape of a whole row in one piece before the shops are put in.

## Where the game departs from the plan

Held by `TOWN_DEPARTURES` and its test.

| Departure | Why |
|---|---|
| The old town south of Itchen Street is drawn at 0.72 of its distances, with buildings of true size | as built before; for the beta. Direction and scale are values in the table |
| Wharfe Street 47 m too near | the villas and the edge of the world stand behind it |
| Harbour Street 15 m too far to the sea | the stores between it and Tyne Street have their true depth |
| Tees Street 8 m, Wansbeck Street 12 m off | the roads stay where they were built |
| The wharf road is a full road | in 1911 only a right of way ran there between Tees and Tyne Streets; every circuit uses it |
| Quay and cape road run in straight lines | as built before |
