# Oamaru 1914: plan for the bigger town, the countryside and the railway

Written 24 Dec 2026 (evening, NZ) for Gilles's ask of 14:57: "Check also the countryside, railway and city extensions. The city is rather small and boxed in right now." Second version, 19:00: corrected after a fresh review, brought up to the second round of today's research, and extended for Gilles's two messages of the evening: 18:11 ("These houses are too basic. NZ houses would have been Victorian style", the Te Ara page, the Severn Street baths) 18:38 ("We need paddocks for the horses, vegetable gardens, ponds, etc": section 2.5) and 18:48 ("No trees, no shade. We need some vegetation": section 2.10, from which the tree-planting job builds).

- **Looked at:** `main` at commit `300474e`. `main` moved to `101605c` during the work (pull request 93, the evening train, which holds the railway thread's C-156); the reviewer checked that the stop line, the circuit, the coast, the main line and the drawing limits are the same there. What the views cost after that merge is not measured: the room quoted in 2.9 is room on paper.
- **This is a plan. No game code was changed, no pull request opened.**
- **Files in this folder:** `plan.md` (this file, built by `maps.py` from `plan.src.md` and `target.json`), `now.png` / `now.svg`, `target.png` / `target.svg`, `target.json` (every coordinate of the target: the one place to change them), `maps.py`, `review.md` (the fresh review, 3 blockers, 38 fixes, 34 notes, and what was done about each), and `evidence/` (the three inventories the plan rests on: `world-now.json` with file and line for every number, `railway-now.md`, `facts-in-repo.md`; and `paddocks-gardens-ponds.md`, the sources looked up at 18:45 for section 2.5).
- **How sure each part is.** Section 1 is measured from the code. Section 2 is a design: what existed in 1914 is cited; where it stands in the game is assumed in every row. The drawing costs in section 3 are estimates from today's measured cost per kind of object; no build was run (the project's packages are not installed in this session), so each pull request replaces its estimate with `__oamaruQa.renderBreakdown()` numbers.

Marks used for every item of the target:

| Mark | Meaning |
|---|---|
| **repo** | from a source already in the repo (the `H-` row or `MOOD.md` section is given) |
| **today NN** | from today's research, file NN in `/mnt/project-files/extra-2026-12-24/research/`. Not yet in `HISTORY.md`: it is filed there first (slice 1c) with the status the research gives it. "1914 inferred" means the source is for another year |
| **today PG** | from `evidence/paddocks-gardens-ponds.md` in this folder (looked up tonight for the message of 18:38), same rule as the line above |
| **assumed** | no source: a staging choice, to be replaced when a source is read |

---

## 1. The world as it is, and why it feels boxed in

![The world as it is](now.png)

Axes: +x is east (the sea), -z is north, +z is south (Cape Wanbrow); metres. The origin is on the centre line of Harbour Street, 56 m east of the start arch.

### 1.1 Extent

| What | Numbers | Where in the code (`300474e`) |
|---|---|---|
| Ground that is drawn | 480 x 560 m: x -255 to 225, z -256 to 304, in 2 m cells | `oamaruWorld.ts:158-163` |
| Where the car is stopped (`WORLD_EDGE`) | x -190 to 180, z -172 to 222. On land that is about 292 x 394 m | `terrain.ts:333`, `physics.ts:691-692`, Rapier walls `rapierWorld.ts:196-206` |
| Boundary fence | 1.8 m outside the stop line on the north, west and south; 332 posts; no gate and no opening, not even where the railway passes (by its formula one post stands on the centre of the track at (95, -173.8)) | `boundaryFence.ts:10-40` |
| Street grid | 9 streets, all straight and square to the axes, inside x -160 to 102, z -156 to 204 (262 x 360 m); 2,222 m of street | `terrain.ts:569-583` |
| Race circuit | a six-cornered loop inside x -152 to 95, z -148 to 196; 1,161 m round | `terrain.ts:14-28`, `circuitPath.ts:57` |
| Buildings | 36 stone buildings and 9 shopfronts in ten rectangular blocks, all between z -137 and 102; then the signal hut, flag shed and keeper's hut. No house, church, school, station or shed | `oamaruWorld.ts:2502-2934` |
| Height | street level 1.0; 13.0 at the south-east (Cape Wanbrow), 3.2 in the west, 6.2 in the north; level beyond x -195, z 198 and z -230 | `terrain.ts:675-700` |
| Sea | everything with x over 107, at every z: a straight coast 560 m long. Water is drawn to x 356. One wharf, one breakwater, no far shore | `terrain.ts:778` |
| How far a player can see | Nothing is drawn past 520 m. On a clear day at street level the fog hides 51% at 200 m and 94% at 400 m. Fog thins with height: anything 10 m or more above the street is hidden only 22% at 400 m and 35% at 520 m. Rain and snow are 2.6 and 3.6 times denser | `OamaruViewport.tsx:714, 725-730`, `heightFog.ts:31` |
| Railway | main line 532 m, of which 342 m is inside the stop line; it starts at (30, -198) and ends at (-226, -20), bare track behind two rows of trees. Harbour line 189 m. No station, platform, signal or shed | `railway.ts:23-42`, `harbourRail.ts:38-49` |

### 1.2 What the driver sees at each edge

From the same-camera pictures the town-edges thread took on `main` today (`/mnt/project-files/town-edges-2026-12-24/`, the "before" halves).

| Edge | Last road | Last building | Car stops | Ground ends | What is in the windscreen |
|---|---|---|---|---|---|
| North (end of Thames St) | z -156 | the mill, z -137 | z -172 | z -256 | a barricade with two constables, the wire fence 18 m on, a bare green slope 5 m high, sky |
| West (Severn St) | x -160 | the terrace, x -183 | x -190 | x -255 | the fence 40 m from the racing line, one cabbage tree, sky |
| South (summit road) | z 204 | the signal hut, z 174 | z 222 | z 304 | the fence, level grass, sky. No sea, though this is a cape |
| East (quay) | x 102 | x 83 | the seawall at x 103 | sea to x 356 | open water with one wharf and the breakwater; no far land |

Longest straight streets: Severn Street 360 m, the quay road 299 m, Thames Street 281 m. Each ends square on a barricade or the fence. The longest line of sight over land is 460 m, from Turn 3 north along Severn Street to the end of the drawn ground (the reviewer's figure).

### 1.3 Why it feels boxed in: eight causes, each with its number

1. **The circuit runs round the outside of the town.** Its legs are 24 m (north), 38 m (west) and 26 m (south) from the stop line, and a fence runs beside the car for 639 of the lap's 1,182 m (54%), like the wall of an arena.
2. **No road leaves the town.** Every street ends at a barricade or on grass, and the fence behind has no gate.
3. **The edge is a rectangle.** Fence, stop line and the end of the ground are three nested rectangles. Nothing meets the eye at an angle.
4. **Nothing stands beyond the fence.** The ground ends 63 to 82 m past it, with grass clumps and two rows of trees. No paddock, hedge, house or hill.
5. **The skyline is flat.** Past x -195 and z -230 the land is level. Nothing beyond the stone blocks rises above them: no spire, chimney, gasometer or hill.
6. **There is no town between the stone blocks and the grass.** 48 roofed buildings in all, none of them a house. The southern 94 m of the circuit has two huts.
7. **The coast is a ruled line** and the cape has no sea to its south.
8. **The railway comes from nowhere and goes nowhere.** Both ends are bare track; no train ever stands anywhere.

One more wall is not a fence: **the far plane at 520 m.** From any high ground the fog is thin, so the place where drawing stops shows as a cut. The new hill and the overlook of slice 2 run into it (2.9).

### 1.4 What the two builder threads opened today

- **Town edges, pull request 92 (draft, C-157), not merged:** far ground 480 m past the detailed ground in pasture, stubble and rough grazing; Thames Street carried north and Wansbeck Street west as gravel roads 7 m wide; a farm track; 23 fence runs (1,039 posts), 6 gorse lengths, 9 plain houses. Drawing only, outside the fence; about 9,000 more triangles in the north views, no new texture or shader. Its own fresh review found four faults: three houses float 0.26 to 0.34 m; the far ground lies 2.5 to 8 m below the detailed ground at the north edge, so the land behind the crest cannot be seen; the country roads start 18 to 32 m of grass past the street ends under an unbroken fence; roofs have no underside. Gilles on its picture, 18:11: the houses are too basic. Measured against this plan it has two more: all 23 fence runs are parallel or square to the old edge and its back fences make a fourth rectangle (cause 3 again); and several rows stand where later slices build (its road fences inside the 15 m of Thames Street north, a house on the line of Eden Street, a fence through the station and the Gardens).
- **Railway, C-156 (merged tonight in pull request 93):** nothing parked or standing on the harbour rails; one rule `isNearAnyTrack()`. Its list of what is still missing: station signpost, goods office, creek bridge, passenger trains, troop train.

This plan starts from both: slice 1 finishes pull request 92, and the railway list is placed in slices 1, 5, 8, 9 and 12 (the creek bridge is in section 6: it cannot be shown where the sources put it).

---

## 2. The target

![The target](target.png)

### 2.1 What "believable" means here, in six rules

These are the composition rules. Each slice is checked against them, and each has a test or a picture check in section 3.

1. **Big directions are the real ones; the street plan is staged.** North is the North Road, the station and Pukeuri; west is inland, the hill, the Gardens and the road to Weston; south is the cape and the south road; east is the sea. That already holds in the game. The fine layout does not: the repo's own sources put the Itchen corner, the level crossing and the creek bridge at the south end of Thames Street and the memorial at its north end (H-014, H-048, H-038), and the game has all four at the north end. No survey plan has been read (`HISTORY.md` "To check next"; candidate: Kotuia item 57941092). So the extension puts sourced streets and landmarks along the right road, in the order a source gives where one does, and claims no distance. This needs one licence entry in `HISTORY.md` (section 6).
2. **A way out passes through four bands:** stone street; timber cottages and villas on half-filled blocks; the town belt; paddocks with wire fences and gorse. No stone block stands next to open grass. (today 06: 5,152 people in 1911 against 5,791 in 1881, from which the research infers thinly built outer blocks; the north end was the populous suburb and ran on past the belt along the North Road.)
3. **No dead end is in view.** A road out either comes back by another street or goes over a crest before it stops. Where the car must stop, the reason is on the road: a mob of sheep with a drover, a closed five-bar gate, a cliff-top fence, the sea. Today's stop line survives only as the bounding box of that hull (U-024 asked for exactly this).
4. **Every long view ends on something.** From each corner of the circuit and the far end of each straight, something taller than the land stands past today's fence: a spire, a gasometer, a chimney, a farm behind its trees, a hill with houses, a ship. The last column of the landmark table says which view each closes.
5. **Fences cross the view, they do not run along it.** Rural edges are post-and-wire with a gate where each paddock meets a road, and lengths of gorse (MOOD 3, a design line; H-057 for gorse; Gilles, 15 Dec). They follow the paddocks, at angles to the roads, never in a rectangle round the town.
6. **The world grows; what is drawn and simulated at one moment does not.** Section 2.9.

### 2.2 The target, sector by sector

**North.** Thames Street carries on north, metalled and untarred (today 10), through four cross streets named in the repo: Eden (H-064), Ribble and Dee (the brewery block, H-011) and Usk (St Patrick's at its head, H-055). Ribble Street leads to the station: on 17 Aug 1914 the men went "round the Ribble Street corner to the station" (today 02). The existing North Loop is where Coquet Street meets Thames Street at the memorial (H-038); it is carried east to Humber Street, past St Paul's (H-054). Gas lamps stand at every cross street (H-009); more were asked for between Ribble Street and the Post Office in June 1914 (H-064), so that stretch is the better lit. Young plane trees in white guards as far as the lamps go (H-068). Then the North Town Belt (today 06: a named place with houses; its line was not found), then the North Road (today 06: so named in 1913, a county road of coarse loose metal, red-brown, no tar) with houses still along it past the belt, one large stone house in grounds (today 09: Casa Nova, 1861), then paddocks, over a crest.

**North-east: Humber Street and the station.** The station of 1900 (H-004, H-015) with its platform, long verandah and a dock platform at each end (today 05), Humber Street packed on a send-off day (today 02), cabs and motor taxis (H-041). The yard on the foreshore: a crossing loop and loops beyond, signal cabin, engine shed, turntable and coal at the north end, and on a dead-end track off the third loop the goods shed and the gasworks with its two gasometers (H-009; today 05: all from the 1916 description, 1914 inferred; the gasworks "reached only across railway land" in 1909). This land does not exist yet: today everything east of x 107 is sea, so the shore comes first (slice 4). The main line runs on north along the shore and leaves round a low cliff point, past the old woollen factory of 1884 (today 06).

**West: the hill, the Gardens and the valley.** The land rises behind Severn Street to a hill face 25 to 30 m high within 250 m ("villas climbing the hill", c.1909 view, qa `VISUAL_REF` VR-009, to be filed). A back road follows it from Usk Street round to the inland road, on the line of a West Town Belt (today 06: named in August 1914, with a county road beyond; its line was not found). In the valley between two spurs lie the Public Gardens with the band rotunda of 1912-13 (H-056), the creek, the inland road (MOOD 2.7) and the main line climbing out south-west in a shallow cutting (assumed). The Gardens have a pond with two white swans and a weeping willow, lawns with daffodil beds along the stream (today PG: September 1912), and a corner still called "the horse paddock", being cleared for children's swings from November 1913 (today PG). On Severn Street's west side stand St Luke's with its new spire of 1913, 127 ft (H-053), the tallest thing in the town, and the Public Baths opened on 30 January 1908 (today 10) on Takaro Park, a playing field by the creek with cricket pitches and football in season (today PG).

**South: the cape and the south road.** The coast bends west round the cape (assumed: the real cape is a headland), so the summit road looks over tussock, a cliff-top fence and the sea. The main south road leaves from the top of Severn Street past Newborough, a private township against the borough line with town water and gas and an open drain (today 06).

**East: a harbour.** Fishing boats and yachts at moorings (H-061). A mole with Holmes Wharf (1907) and its track (H-018, H-073) to close the basin: which side of Sumpter Wharf it lies on is not settled by what has been read (section 6), so it waits for a source.

**Behind everything: the horizon.** A far band of ranges (today 06: the hinterland is a triangle of farmland between the sea, the Waitaki and the Kakanui Mountains), painted by the sky shader from one table of bearing against height, so the land does not end at the fog or at the far plane.

**The Te Ara page Gilles gave at 18:11** (`teara.govt.nz/en/otago-places/page-1`, read through a summariser, first 100,000 characters of a stored copy of 10 Dec): on Oamaru it has the 1858 layout by J. T. Thomson with streets named after British rivers (the same as H-047), the shelter of Cape Wanbrow and a modern population. Nothing on houses, and no geometry the repo lacks. Research file 10 looked at Te Ara on Oamaru as well.

### 2.3 Landmarks, roads, areas and paddocks

Generated from `target.json`. "Its place in the game" is assumed in every row: see rule 1.

<!-- generated by maps.py from target.json; edit target.json, not this -->

| # | Landmark | Game position (x, z) | Height | That it existed in 1914 | Its place in the game | Slice | Closes the view from |
|---|---|---|---|---|---|---|---|
| 1 | St Paul's Presbyterian Church | -40, -174 | 16 m | repo: H-054 (Coquet Street; no tower, tourelle with slated spire) | assumed (which side of Thames Street is not in the source) | 3 | Coquet Street, Thames Street north of the memorial |
| 2 | North Otago Brewery | -68, -313 | 18 m | repo: H-011 (block between Ribble and Dee Streets, working until 1915) | assumed (which side of Thames Street is not in the source) | 3 | Thames Street looking north |
| 3 | St Patrick's (no main dome in 1914) | -290, -420 | 17 m | repo: H-055 (head of Usk Street; portico and two front domes 1903) | assumed | 3 | Usk Street, the back road |
| 4 | Large stone house in grounds (after Casa Nova, 1861) | -205, -520 | 9 m | today: file 09 (Casa Nova, two storeys of stone, then a rural property just north of the town boundary; Heritage NZ 9261) | assumed | 3 | the North Road |
| 5 | Public Baths (opened 30 Jan 1908) | -179, -126 | 4 m | today: file 10 (Severn Street, on Takaro Park; basin 75 x 40 ft, open to the sky, a high close fence, an office at the entrance; shut in winter) | assumed (which side of Severn Street and the cross streets are not in the source) | 6 | Turn 4 and the Severn Street leg |
| 6 | St Luke's Anglican Church (spire of 1913, 127 ft) | -181, -84 | 38.7 m | repo: H-053 (Tees and Itchen Streets); today: file 02 (the men of 17 Aug 1914 marched past it) | assumed (the game's Severn Street stands where Tees Street does, one street west of Thames; the site is a strip 20 m deep) | 6 | the whole west leg, Thames Street, the summit road |
| 7 | Band rotunda (octagonal, 1912-13) | -255, 5 | 7 m | repo: H-056 | assumed | 6 | the Gardens gates |
| 8 | Creek culvert parapet, west side of Severn Street | -164, -97 | 1.2 m | assumed (inferred from one phrase of 1912 in H-022, 'the run down Severn Street to the bridge', and T 10: a creek near the baths) | assumed | 6 | the Severn Street leg |
| 9 | Railway station (1900), platform, a dock platform at each end | 78, -270 | 7 m | repo: H-004, H-015; today: file 05 (long gabled verandah on turned posts; dock platforms 1916, 1914 inferred) | assumed | 5 | Humber Street |
| 10 | Signal cabin, south end of the loop | 90, -195 | 6 m | today: file 05 (interlocked 1907 to 1910; cabin in the 1916 description, 1914 inferred) | assumed | 5 | Humber Street, Coquet Street east |
| 11 | Goods shed, on a dead-end track off the third loop | 109, -205 | 6 m | today: file 05 (1916, 1914 inferred; a fire in the goods shed 16 Jul 1914) | assumed | 5 | Coquet Street east, across the line |
| 12 | Gasworks: two gasometers, retort house | 113, -190 | 12 m | repo: H-009 (two gasometers by 1878); today: file 05 (reached only across railway land, at the foot of Coquet Street, 1909); today: file 02 ('the gasworks bridge', 17 Aug 1914) | assumed (site unverified, MOOD 2.7) | 5 | Thames Street north, Coquet Street east |
| 13 | Engine shed (four roads), turntable, coal, a track to the beach | 108, -385 | 7 m | today: file 05 (1916 and 1918; in use Jan 1912; 1914 layout inferred) | assumed | 5 | Humber Street north |
| 14 | Old woollen factory (1884) on the cliff | 128, -520 | 14 m | today: file 06 (just north of the town boundary, between the railway and the coast; the Spey Street mill is 1918-20 and must not be built) | assumed | 4 | the North Road, the station |
| 15 | North mole and Holmes Wharf (1907), with a track | 155, -165 | 3 m | repo: H-018, H-073 | assumed | 7 | the quay, Sumpter Wharf |
| 16 | Fishing boats and yachts at moorings | 150, -70 | 6 m | repo: H-061 | assumed | 7 | the quay, Sumpter Wharf |
| 17 | NZR goods office (the first station) and the old yard | 70, 140 | 6 m | repo: H-015 (foot of Wansbeck Street); today: file 05 (second yard at the old station, 1916) | assumed | 12 | the quay climb |
| 18 | Farm house with its yard (generic) | -300, -520 | 8 m | repo: MOOD 3 (D); today: file 09 (4 to 6 rooms; stable, byre, shed, woolshed) | assumed | 2 | the North Road |
| 19 | Farm house with its yard (generic) | -455, -90 | 8 m | repo: MOOD 3 (D); today: file 09 | assumed | 2 | the back road |

| Road | Name on a sign | From, to (x, z) | Length | Width, surface | That it existed | Its line in the game | Slice |
|---|---|---|---|---|---|---|---|
| `coquet-east` | Coquet Street | -96.5, -148 to 48, -148 (2 points) | 144 m | 12 m, macadam | repo: H-038 (meets Thames Street at the memorial); today: file 05 (its line runs on to the railway, 1916) | assumed | 3 |
| `west-street` | (street, no name) | -160, -148 to -230, -148 (2 points) | 70 m | 12 m, gravel | assumed (H-038 has Severn Street itself as the western arm of the memorial junction; nothing names a street here) | assumed | 3 |
| `upper-street` | (street, no name) | -230, -148 to -230, -412 (2 points) | 264 m | 12 m, gravel | assumed (lead: 'Reed St' in a catalogue caption, qa VISUAL_REF VR-014, not filed) | assumed | 3 |
| `west-lane` | (lane, no name) | -230, -148 to -348, -152 (3 points) | 120 m | 5 m, earth | assumed | assumed | 3 |
| `thames-north` | Thames Street | -104, -156 to -104, -430 (2 points) | 274 m | 15 m, metalled, untarred | repo: H-050; today: file 10 (untarred, metalled, from the Monument to the bridge until at least Nov 1914) | assumed | 2 |
| `north-road` | North Road | -104, -430 to -168, -640 (5 points) | 222 m | 7 m, coarse loose metal | today: file 06 ('North Road' and 'Main North Road', Oct 1913; a county road of coarse unbound metal, red-brown stone, no tar; six-room houses to let on it) | assumed | 2 |
| `usk-west` | Usk Street | -250, -412 to -104, -412 (2 points) | 146 m | 12 m, gravel | repo: H-055 | assumed (order of the cross streets: Ribble and Dee are neighbours by H-011; the rest from general knowledge, to check on the 1940 borough map) | 2 |
| `usk-east` | Usk Street | -104, -412 to 48, -412 (2 points) | 152 m | 12 m, gravel | repo: H-055 | assumed | 3 |
| `eden` | Eden Street | -230, -214 to 48, -214 (2 points) | 278 m | 12 m, gravel | repo: H-064; today: file 09 (large residences of 1889 to 1910 in Eden Street) | assumed | 3 |
| `ribble` | Ribble Street | -230, -280 to 48, -280 (2 points) | 278 m | 12 m, gravel | repo: H-011, H-064; today: file 02 (the men of 17 Aug 1914 went 'round the Ribble Street corner to the station') | assumed | 3 |
| `dee` | Dee Street | -230, -346 to 48, -346 (2 points) | 278 m | 12 m, gravel | repo: H-011 | assumed | 3 |
| `humber` | Humber Street | 48, -148 to 48, -420 (2 points) | 272 m | 14 m, gravel | repo: H-004, H-015; today: file 02 ('a dense sea of heads in Humber street', 17 Aug 1914) | assumed | 3 |
| `hill-road` | (back road, no name) | -250, -412 to -282, 118 (9 points) | 579 m | 6 m, gravel, the water channel down the middle in places (T 06) | today: file 06 (a 'West Town Belt' with a house on it and a county road beyond, Aug 1914) | assumed (the belt's line was not found) | 2 |
| `inland-road` | (inland road to Weston) | -160, 118 to -560, 80 (6 points) | 409 m | 7 m, gravel | repo: MOOD 2.7 and 3 (the inland road); H-058 (quarries near Weston); today: file 06 (Weston 5 km; inland county roads of gravel) | assumed | 2 |
| `itchen-west` | Itchen Street | -159, -68 to -200, -68 (2 points) | 41 m | 12 m, gravel | repo: H-050, H-053 | assumed | 6 |
| `south-road` | (main south road) | -152, 204 to -400, 356 (6 points) | 301 m | 7 m, gravel, an open ditch beside it (T 06) | today: file 06 (Newborough, a private township against the borough line, touched 'the main south road', 1911) | assumed | 11 |
| `station-yard-road` | (station forecourt) | 63.5, -330 to 63.5, -210 (2 points) | 120 m | 17 m, gravel | repo: H-041 (taxis at the station); today: file 05 (road approach to the station, 1915) | assumed | 5 |

| Area | Rectangle (x, z) | Size | That it existed | Its place in the game | Slice |
|---|---|---|---|---|---|
| North End: cottages and villas on half-filled blocks | x -230 to 34, z -445 to -160 | 264 x 285 m | today: file 06 (the populous north end, 'many big residences'); today: file 09 (house kinds); repo: MOOD 2.5, H-031 (colours) | assumed | 3 |
| North Town Belt | x -260 to 34, z -475 to -445 | 294 x 30 m | today: file 06 (a named place with houses, 1881 to 1894; 'Town Belt, Oamaru' 1915-16) | assumed (its line was not found) | 3 |
| Beyond the belt: houses along the North Road | x -150 to -62, z -570 to -478 | 88 x 92 m | today: file 06 (the built-up town ran past the borough line on the north; six-room houses to let on the North Road, 1913) | assumed | 3 |
| Station yard, on the foreshore | x 70 to 124, z -420 to -176 | 54 x 244 m | repo: H-004, H-015; today: file 05 (yard described 29 Dec 1916; 1914 inferred) | assumed | 5 |
| Public Gardens | x -310 to -200, z -60 to 70 | 110 x 130 m | repo: H-056 | assumed | 6 |
| South side: Newborough, a few houses | x -300 to -165, z 236 to 330 | 135 x 94 m | today: file 06 (a private township against the borough line on the main south road; borough water and gas, an open drain, Aug 1914) | assumed (the compass side is the research's own inference) | 11 |

| Paddock | Rectangle (x, z) | Use | Slice |
|---|---|---|---|
| `p-north-west` | x -260 to -180, z -640 to -480 | pasture | 2 |
| `p-north-east` | x -55 to 60, z -640 to -480 | stubble in February and March, crop before | 2 |
| `p-far-north` | x -560 to -270, z -640 to -440 | rough grazing; homestead | 2 |
| `p-hill-north` | x -560 to -362, z -430 to -220 | pasture, sheep | 2 |
| `p-hill-mid` | x -560 to -362, z -210 to -70 | stubble and stooks in February; homestead | 2 |
| `p-inland` | x -560 to -292, z 142 to 300 | pasture, a few cattle | 2 |
| `p-south-slope` | x -282 to -170, z 128 to 228 | tussock and rough grazing | 2 |

Shelter belts and tree rows: `belt-homestead-n` from -325, -500 to -278, -542; `belt-homestead-w` from -478, -70 to -432, -112; `belt-town-north` from -250, -460 to 30, -460.

exists: R MOOD 3 (wire fences and gates, D; what grew on the downs is U), H-057 (gorse, verified for New Zealand and Otago in general), H-066 (stooks and harvest), H-065. place: A. A fence runs along every paddock edge with a gate where it meets a road; gorse along the road sides. Shelter belts only at homesteads (MOOD 3, U: generic allowed) and one tree row on the town belt.

| Horse paddock, garden or pond | Where (x, z) | Size | That it existed | Its place in the game | Slice |
|---|---|---|---|---|---|
| Town grazing reserve with a water trough: house cows (`reserve-e`) | x -20 to 38, z -272 to -222 | 58 x 50 m | today: file 07 (Oamaru Mail, 4 Apr 1914: cows on 'the reserve on the east side of Eden street', a trough in 'Reserve E', ground worn by 'the continuous treading of the cattle') | assumed (the game's Eden Street runs east to west; the reserve is put at its east end) | 3 |
| 'The horse paddock' in the Gardens: in 1914 a cleared corner with new swings (`gardens-horse-paddock`) | x -308 to -284, z 28 to 60 | 24 x 32 m | today: file PG (Oamaru Mail, 15 Nov 1913: 'the site known as the horse paddock for swings, etc.') | assumed | 6 |
| Horse paddock on an empty section (`hp-dee-west`) | x -222 to -170, z -338 to -288 | 52 x 50 m | today: file 06 (half-filled outer blocks with horse paddocks between: the research's inference); today: file 10 (1907: 'the Corporation paddock behind Mr Waddell's shop', 'the paddock near Dr Wait's': paddocks inside the town) | assumed | 3 |
| Horse paddock on an empty section (`hp-usk-east`) | x -10 to 38, z -404 to -354 | 48 x 50 m | today: file 06; today: file 10 (as the row above) | assumed | 3 |
| Farm horse paddock, beside the yard (`hp-farm-n`) | x -322 to -272, z -495 to -455 | 50 x 40 m | today: file 09 (farms advertised with a stable, 1913 to 1915: working horses kept) | assumed | 2 |
| Farm horse paddock, beside the yard (`hp-farm-w`) | x -428 to -385, z -112 to -68 | 43 x 44 m | today: file 09 (as above) | assumed | 2 |
| Orchard of the large stone house (`orchard-big-house`) | x -252 to -218, z -548 to -512 | 34 x 36 m | today: file 09 (a ten-room stone house on 2 acres with a 1-acre orchard 'in full bearing', Oamaru, Oct 1913); today: file PG (pear trees in bloom in gardens near Oamaru, Sep 1912) | assumed | 3 |
| Market garden on the valley flat (generic, no name) (`market-garden`) | x -420 to -342, z 30 to 100 | 78 x 70 m | assumed (market gardens at Oamaru were looked for tonight and not found) | assumed | 6 |
| Farm pond (a dammed hollow) (`pond-farm-n`) | -345, -505 | about 18 m across | assumed | assumed | 2 |
| Farm pond (a dammed gully) (`pond-farm-w`) | -440, -50 | about 16 m across | assumed | assumed | 2 |
| Pond in the Public Gardens: two white swans, a weeping willow (`pond-gardens`) | -270, 40 | about 20 m across | today: file PG (Oamaru Mail, 6 Sep 1912: 'the pond on which the two white swans disport themselves') | assumed | 6 |
| Watering place where the back road crosses the creek (`creek-watering`) | -336, -40 | about 10 m across | assumed | assumed | 6 |
| Beautifying Society's plantation on the reclamation (`plantation-reclamation`) | x 106 to 126, z -470 to -428 | 20 x 42 m | today: file PG (Oamaru Mail, 15 Nov 1913: 'the Society's plantation on the reclamation') | assumed (on the new north foreshore of slice 4) | 4 |

Horse paddocks, gardens and ponds (Gilles, 24 Dec 18:38). Fenced with post and wire like every paddock, with a gate on the road side. Vegetable plots, fruit trees, fowl runs and sheds on house lots are not rows here: the yard rule of section 2.5 places them on every lot. 'today: file PG' is `evidence/paddocks-gardens-ponds.md`.

New road in all: 3948 m (today: about 2,220 m of streets, 1,161 m of them the circuit).

### 2.4 Houses: Victorian and Edwardian cottages and villas, not boxes

Gilles, 18:11: "These houses are too basic. NZ houses would have been Victorian style." Research file 09 checked this the same evening: right, and the exact words for 1914 are "Victorian and Edwardian timber cottages and villas". What the boxes lack is "verandah, chimneys, sash windows, bay, lean-to, sheds, fence". Its build sheet becomes the house kit of slice 3. Shares are the research's design suggestion, not a count.

| Kind | Share | What it is | Mark | Triangles |
|---|---|---|---|---|
| 1. Two-room gabled cottage with lean-to (1860s to 1880s) | 2 to 3 in 10 | 6 to 7 m wide, ridge along the street, weatherboards, full-width verandah on plain posts, one sash each side of a four-panel door, one brick chimney outside an end wall, privy behind | today 09 (Heritage NZ 9701, 44 Tyne Street, 1861); width inferred | about 120 |
| 2. Plain villa, 4 to 5 rooms (1880s to 1900s) | 3 in 10 | hip or pyramid iron roof at 30 to 45 degrees, tall (3 to 3.6 m stud), verandah across the front with a curved roof and corner brackets, tall sashes, two chimneys through the roof, kitchen lean-to, wash-house and privy as sheds | today 09 (general New Zealand, BRANZ; inferred for Oamaru) | about 170 |
| 3. Bay villa, 6 to 7 rooms (1890s to about 1910) | 3 in 10 | as kind 2, with one front room pushed forward under its own gable with a faceted bay window; the verandah runs from the door into the bay; fretwork or iron brackets, a decorated gable end; half an acre, shed, stable, orchard | today 09 (form general New Zealand; rooms and grounds from Oamaru advertisements of 1910 and 1914) | about 230 |
| 4. Small farm house with its yard | 1 to 2 in 10, beyond the last streets | kind 1 or 2, with stable, byre, implement shed, woolshed and sheep yards, a men's hut | today 09 (advertisements 1913 to 1915) | about 300 with the yard |
| 5. Large stone house in grounds | one or two on the whole edge | two storeys of cream limestone, gabled front, bay and sash windows, slate or iron; clipped hedges, lawn, a row of yews on the drive, stables and coach-house | today 09 (Casa Nova, 1861, Heritage NZ 9261) | about 600, one merged model |

- **Colours** (H-031; today 09, the Waitaki paint fact sheet): boards cream, fawn or pale green; door and sashes dark red; frames dark green or brown; iron roofs bare grey or dark red; on bay villas small accents on the verandah trim. Never bright white with black trim.
- **Where:** cottages nearest the centre and on the oldest streets; large residences among them in Eden Street (today 09); villas on the half-filled blocks; kind 4 past the belt; kind 5 once, north of the belt.
- **Not to show** (today 09): bare boxes; streets of stone cottages (stone houses were few and large); bungalows as a type (the council's own example is 1927); tile roofs on ordinary houses; motor sheds; and no proper name on any house.
- **How it is drawn.** A kit of instanced parts shared by every house in the world: wall box, gable roof, hip roof, lean-to, verandah roof, bay with its gable, chimney, sash window, door, paling fence panel, shed. A house is a row in the table (kind, lot, colours from the palette, seed); the builder places parts. Small parts (brackets, glazing bars, pickets, finials, and the yard parts of 2.5) are a second set of instances, built only for lots within 45 m of where the car can be (the rule pull request 92 uses for fence wires) and drawn only while their 80 m tile is within 120 m of the camera: one new rule, `smallParts`, in `DRAW_RULES`. Weatherboards need one small procedural texture: the only new texture in this plan; if the texture room is gone, boards stay plain and the trim carries the look.
- **The same applies to what stands in the street.** Gilles's remark on the two big boxes is about street props. They need the same treatment (sources first, research file 11, then a kit) and are a job of their own outside this plan.

### 2.5 Horse paddocks, vegetable gardens, ponds, and what else stands round a house

Gilles, 18:38: "We need paddocks for the horses, vegetable gardens, ponds, etc". A town of 1914 runs on horses and feeds itself partly from its back yards, so this is land use, not decoration: it is what fills the half-empty blocks of rule 2 and what stands between a house and the paddocks. A helper looked up sources the same evening (`evidence/paddocks-gardens-ponds.md`, about 29 lookups in the two Oamaru papers). What it found, and what it did not:

| Thing | What the sources give | Mark | In the game |
|---|---|---|---|
| Town cows on a borough reserve | April 1914: owners of cows "used the reserve on the east side of Eden street" (Reserve E); it had a water trough, and the ground was "worn low with the continuous treading of the cattle" | today 07, today PG | `reserve-e`: a fenced reserve at the east end of the game's Eden Street, a trough, bare trodden ground round it, a few house cows, a path worn to the gate |
| Paddocks inside the town | 1907: "the Corporation paddock behind Mr Waddell's shop", "the paddock near Dr Wait's". Outer blocks half-filled, with horse paddocks between the houses (the research's inference from the census) | today 10; today 06 (inference) | two horse paddocks on empty sections of the North End (`hp-dee-west`, `hp-usk-east`): wire fence, a gate on the street, a trough, a lean-to shelter, one to three horses |
| A horse paddock in the Public Gardens | November 1913: the Gardens Committee chose "the site known as the horse paddock for swings, etc." and had it cleared | today PG | `gardens-horse-paddock`: in 1914 a cleared corner of the Gardens with new swings; nothing grazes there |
| Farm horses | farms near Oamaru advertised with a stable, 1913 to 1915 | today 09 | a horse paddock beside each of the two farm yards (`hp-farm-n`, `hp-farm-w`), draught horses in it when they are not at work |
| Orchards and fruit trees | 1913: a ten-room stone house with a one-acre orchard "in full bearing"; 1910: half an acre with "shed, stable, etc.; fine orchard"; September 1912: gardens near Oamaru with pear trees in full bloom | today 09, today PG | an orchard at the large stone house (`orchard-big-house`); fruit trees on villa and farm lots; blossom in September |
| Kitchen gardens behind houses | not found for Oamaru (three searches of 1913-14 house advertisements gave nothing); ordinary for New Zealand houses of the time | general New Zealand, not sourced | a vegetable plot on most house lots, by the yard rule below; nothing about it is claimed as Oamaru fact |
| Market gardens | not found at Oamaru: no place, no grower. The one "Chinese market gardener" item in the Oamaru Mail of 1914 is a Dunedin court telegram. One unread lead (Oamaru Mail, 11 Apr 1913) | not found | `market-garden`: one generic garden on the valley flat, long rows, a shed, a cart track, no name and no sign: the same standing as the generic farms. It is replaced or removed when a source is read |
| A pond in the Gardens | September 1912: "the pond on which the two white swans disport themselves", a weeping willow beside it; "the stream" by lawns with beds of yellow daffodils | today PG | `pond-gardens`: the pond, two white swans, the willow, daffodils along the stream in spring |
| A lagoon on the lower creek | 1912: when shingle blocked the creek's outlet the water backed up under the Thames Street bridge, "covering the sewer pipe alongside of the lagoon". The name "Brewery Lagoon" is from a present-day brochure only | today PG, today 06 | cannot be shown: it lay between the Thames Street bridge and the sea, which in the game is inside the circuit and the stone blocks (section 6) |
| The Craig Fountain | bequest reported September 1912. Heritage New Zealand: opened at the Floral Fete on 13 April 1914, in a round concrete pool. The council's page says 1915 | today PG; the two disagree | not built until the Oamaru Mail of 14 April 1914 is read. If Heritage New Zealand is right it appears on Easter Monday 1914 and is absent before |
| Farm ponds, duck ponds, horse ponds, fords | not found | assumed | one small dammed pond at each farm (`pond-farm-n`, `pond-farm-w`) and a watering place where the back road crosses the creek (`creek-watering`): generic |
| The borough reservoir | on the road to Weston (today 06); not looked up tonight | not placed | a candidate for the inland way out, once its place is read |

**The yard rule** ("etc."). A house is not finished by its walls. Every lot of the house kit gets a back yard put together from one small set of instanced parts, chosen by the house kind and the lot's seed:

| House kind | Its yard |
|---|---|
| 1. Cottage | vegetable plot (four to six rows), privy, wood heap and chopping block, clothes line, a paling fence on the street and wire or palings behind |
| 2. Plain villa | vegetable plot, two to four fruit trees, wash-house, fowl house with a netting run, clothes line, rain-water tank on a stand |
| 3. Bay villa | flower beds and a path in front; behind, a vegetable plot, six to ten fruit trees, shed, and on one lot in three a stable with a small horse paddock (half an acre with "shed, stable, etc.; fine orchard", 1910) |
| 4. Farm house | a larger vegetable plot fenced against stock, orchard, fowls, dog kennel, stack yard with a haystack after harvest, sheep yards, the horse paddock and the pond of the table above |
| 5. Large stone house | hedges, lawn, the drive with its yews, stables and coach-house, the orchard |

- **By season and by day**, from the game's calendar: bare dug soil in winter, rows of green from October, bean and pea sticks in summer, blossom in September, fruit in late summer; washing on the line on Monday (assumed: the usual wash day).
- **Fences.** Horse paddocks, the reserve and the market garden are post-and-wire with a gate on the road side, like every paddock (Gilles, 15 Dec). Vegetable plots in the town are behind palings; on farms, behind wire netting.
- **What it costs to draw.** A vegetable plot near the car is about 100 triangles (rows as low strips with leaf cards, a few sticks); from 120 m it is a tinted patch of the lot's ground and costs nothing. A whole yard is about 250 triangles near and about 40 far (the fruit-tree cards and the sheds stay). A horse paddock is about 50 fence posts in the existing fence kit plus a trough and a shelter: about 400 triangles before its horses. A pond is a flat sheet in the existing water material (no new shader) with a bank: about 60 triangles; a swan about 150. **The horses are the cost:** the game's draught horse is about 9,000 triangles near. Grazing animals therefore stand in the existing animal distance tiers and in the active set of 2.9 (alive only within 150 m of the car), no paddock holds more than three, and no horse paddock is placed within 45 m of the reference camera of a tight view. If the horse's far tier proves dearer than about 600 triangles, a still far model is made in Blender.
- **Where they are built:** farm yards, farm horse paddocks and farm ponds in slice 2; the yard rule, the two town horse paddocks, the grazing reserve and the orchard in slice 3; the Gardens pond, the old horse paddock with its swings, the market garden and the watering place in slice 6; the animals' and people's daily round (horses brought in and turned out, cows walked to the reserve and home for milking, hens, someone digging) in slice 10.

### 2.6 Railway target

| Piece | Target | Mark |
|---|---|---|
| Kept as it is | Main line from (95, -178) south and west to (-196, -104), both level crossings, the harbour link and the harbour line | frozen |
| The crossings | Thames Street: a keeper with his box and an electric bell, no gates (1909 and 1915; 1914 inferred). Severn Street: nothing, trains whistle; it existed on 7 Aug 1914. This is what the game has, bar the bell | today 05 |
| North end | The stub that turns west to (30, -198) is replaced by a straight on x 95 through the station to z -440, then a wide curve round the cliff point, out of sight behind the woollen factory | repo H-015; today 05, 06; line assumed |
| Station | Platform 120 m on the town side (x 84 to 93.6, z -330 to -210), building 60 x 12 m with a long gabled verandah on turned posts, a dock platform with a dead-end track at each end, forecourt, Humber Street behind. On level ground: today the north rise would put it on a 1 in 13 slope, so slice 4 flattens the foreshore | repo H-004, H-015; today 05; sizes assumed |
| Yard | Crossing loop and two more loops drawn (1916: a crossing loop and four more); the crossing loop carries a standing train | today 05, 1914 inferred |
| Signals | A cabin at the south end of the loop and semaphore arms at the station (interlocked 1907 to 1910; cabin 1916). None at the two road crossings | today 05, 1914 inferred |
| North end of the yard | Engine shed with four roads, turntable, coal stage, a track down to the beach | today 05 (1916, 1918) |
| Goods shed and gasworks | East of the main line, on a dead-end track off the third loop that crosses the line of Coquet Street | today 05 (1916); gasworks site otherwise unverified (MOOD 2.7) |
| South-west end | The R30 curve and the stub to (-226, -20) are replaced by a line that climbs the valley in a shallow cutting and leaves behind the south spur; a farm crossing where the back road meets it and a low bridge over the creek | assumed (H-020 only places the branch junctions, outside the map) |
| Timetable | The game's hours are estimates (H-037). Sourced for December 1913 to November 1914: to Timaru 7.5 a.m. and 3.50 p.m.; to Dunedin 7.40 a.m., 12.47 p.m. (the Down express), 2.35 p.m., 5.38 p.m. (the Down mail); Palmerston 4.45 p.m.; Kurow 4.10; Ngapara and Tokarahi 4.15; goods to Dunedin 9.20 p.m.; a train in from Palmerston about 9.48 a.m. The north express and the morning branch arrivals were not found. None on Sunday (H-037) | today 05 |
| Trains | Each timetable row gets its own make-up: a 4-6-2 (H-019), carriages and a van for passenger rows. What an NZR carriage of 1914 looked like is in no file yet | repo; research first |
| War Day, Monday 17 Aug 1914 | Not a special: the men went on the ordinary south express, due out 2.30 p.m., which left after 3. About 100 men; the 10th Regiment Band, about 30, led them north up Thames Street past St Luke's and round the Ribble Street corner; Humber Street "a dense sea of heads"; the Mayor spoke; "God Save the King" as the train moved; schools with flags at the Ribble Street corner, the Wear Street crossing and the gasworks bridge, and the Middle School at the Severn Street crossing (H-043). Cool and dry | today 02; repo H-043 |
| Cannot be shown in this layout (section 6) | The rail bridge over the creek beside the Thames Street bridge (H-016, A-019), called "the viaduct on the eastern side of Thames street" in 1914; the foot bridge of 1908-09, which stood at Wansbeck Street over the old yard and not at the Humber Street station (today 05, against the reading in H-015 and A-015) | |
| Not built | A road bridge over the line (H-017: no evidence of one); the Spey Street woollen mill (1918-20) | |

### 2.7 Countryside target

| Piece | Target | Mark |
|---|---|---|
| Paddocks | The seven of the table above, each with a use that follows the game's calendar: stooks in February, stubble February to March (H-066), gorse in flower in spring. Never uniform green (AGENTS §3.2). What actually grew next to the town is unverified (MOOD 3, U) | repo; uses assumed |
| Fences and gates | Post-and-wire, timber posts, a wire or five-bar gate where each paddock meets a road; gorse along roads | repo MOOD 3 (D), H-057 (general New Zealand and Otago) |
| Shelter belts | Macrocarpa at the two farms and one tree row on the town belt; never as forest (MOOD 3, U: generic allowed) | repo |
| Farms | Kind 4 of 2.4 with the yard of 2.5: house, stable, byre, shed, woolshed, vegetable plot, orchard, a horse paddock and a small pond. No windmill (U) | today 09; repo MOOD 3; pond assumed |
| Roads | The North Road: coarse loose metal, rough, dusty. Inland roads: gravel, in places with the water channel down the middle. No tar anywhere out of town | today 06 |
| Stock and traffic | Sheep in mobs with a dog and a man; a mob on the inland road on Tuesday morning for the Waiareka sale (H-065); a farm cart on the back road; a few cattle; a stone cart from Weston now and then (H-058; how often is unverified) | repo |
| Sound | Wind first, then sheep, a dog, a gate chain, far surf, a train across the paddocks (MOOD 3, D) | repo |
| Not built until sourced | The cemetery, the hospital "on the hill", the showgrounds, the racecourse and Waitaki Boys' High School exist in today 06 but none has a sourced place within reach; windmills and named farms have no source at all | |

### 2.8 Data path

```
HISTORY.md (H- rows)  ->  src/sim/townPlan.ts            one table, plain data, no three.js
MOOD.md (zones)            roads (centre line, width, surface, name, source id, status)
                           areas and lots (frontage, set-back, house kind)
                           landmarks (model id, source id)
                           paddocks (use by season), fences, hedges, gates, belts
                           ways out (the visible reason, the stop behind it)
                                  |
          +-----------------------+---------------------------+----------------------+
          v                       v                           v                      v
   terrain.ts               colliders (Rapier,          world builders          minimap, QA
   surface and height       built-in)                   (instanced kits,        scenarios,
   under every road         derived, never typed        tiles, tiers)           barricades, lamps
```

### 2.9 Five rules that keep the cost from growing with the map

1. **One table.** Everything new is a row in `townPlan.ts`. Surfaces, colliders, meshes, lamps (one at each cross street, H-009), Race barricades (one where each street leaves the circuit), the minimap and the QA "drive here" points are derived from it. Today the streets are typed three times: `ROAD_RIBBON_SPECS`, the literal street tests in `terrain.ts:788-797`, and `MinimapOverlay.tsx`, which is already out of date. The new table does not add a fourth. The old streets move into it last (slice 13), behind a test that the result is identical.
2. **Roads are paths, not rectangles.** `makeRailPath()` in `harbourRail.ts` already gives lines and arcs with positions by distance. The same maker serves roads, so a country road can curve, traffic can follow it by distance, and a crossing is found by projecting one path on another instead of by segment number.
3. **Ground has two densities, chosen by where the car can be.** Within 30 m of a road or an open paddock: 2 m cells drawn from the same height function the car uses (`getRenderedGroundHeight()`), so wheels and ground agree as today. Elsewhere: 8 m cells, a sixteenth of the triangles, stitched to the fine ground along shared edges. (The whole target at 2 m cells would be about 347,000 triangles against 134,400 today.) Hills are rows in one landform table read by both; every row is zero inside the circuit and its 9 m strip. Beyond the detailed ground the far cells of pull request 92 carry on.
4. **Repeated things are kits of instanced parts** (2.4), cut into 80 m tiles by the existing `tileInstances()`. A district of 80 houses costs a handful of draw calls per tile in view, not 24 per building as the stone facades do. Landmarks are single merged models, two or three draw calls each.
5. **The active set follows the car.** People, carts and stock belong to areas in the table and are alive only within about 150 m of the car at street level; beyond that they are neither stepped nor drawn. The choice comes from the seeded sim, so a replay is identical.

**The drawing budget on paper** (`tools/visual/budget-baseline.json`, the same file on `300474e` and `101605c`): Thames Street views 182,272 to 190,672 triangles against 235,000 (243,000 in rain): 51,360 of room. 2,990 to 3,027 draw calls against 3,400: 373 of room. Harbour view 111,544 against 160,000 and 1,344 calls against 1,550. Programs 52 and textures 106 to 119, each allowed 5% more. The Thames Street camera stands at (-105, -26) looking north, so every slice that builds north lands in the tightest view in the game.

| In the Thames north views | Triangles (estimate) |
|---|---|
| Slice 1, far land (measured by pull request 92) | 9,000 |
| Slice 2, the far part of Thames Street north and its fences | 6,000 |
| Slice 3, houses with their yards, streets, three landmarks | 19,500 |
| Slices 5 and 6, gasworks and St Luke's above the roofs | 4,500 |
| Slice 8, an express on the crossing 78 m from the camera | 12,000 |
| **Sum** | **51,000 of 51,360** |

Four consequences:

- **There is no margin.** Limits are never raised (Gilles, 24 Dec; `docs/TECHNICAL.md` §4.1). So slice 3 begins by giving room back, in triangles and in draw calls. By today's breakdown the candidates are the side-street barricades (18,683 triangles, 783 calls on Thames Street), the stone buildings (860 calls for 15,372 triangles, parts not merged) and far figures (about 1,300 calls); the last two are §4.1's own "not done" list.
- **A new reference view** (north road, overlook, station, Gardens) takes the Thames Street limits, never higher ones of its own.
- **Trains join the distance tiers.** Today `drawBudget.ts` has no entry for them and both trains are drawn whole at any distance. A make-up is held to 12,000 triangles from 45 m and 8,000 from 100 m by a test on the models.
- **The far plane and the fog by height are part of the design.** A 25 to 30 m hill 435 m from the quay is only about 30% fogged and stands just inside the 520 m cut. From a road on that hill the streets 280 m below are 75% fogged at street-level density and the harbour is gone, while roofs above 10 m are clear. So slice 2b measures three things with pictures before any road is laid: a far plane of 800 to 900 m with only far cells and the horizon beyond 520 m; where the high stretch of the back road must run for Thames Street to be within 200 m; and whether the fog law needs a look decision from Gilles (C-119, distance haze).

### 2.10 Trees, hedges and shade

Gilles, 18:48: "More generally the city feels a bit dead. No trees, no shade. We need some vegetation." A separate build task ("Add trees, shade and vegetation to the town") starts from this section. It is written so that the first part (V1 below) can be built on today's town, before any slice of this plan.

**What the game has today** (`300474e`): 20 tree cards in the whole town (10 cabbage trees 7.2 m high, 10 macrocarpa), 20 more macrocarpa in the two rows that hide the railway's ends, and 34 saplings in white guards: 20 along the kerbs of Thames Street and 14 along Harbour Street (`TREE_GUARD_COORDS`, `terrain.ts:246`). Three faults: the plane saplings are drawn with the cabbage-tree picture (`oamaruWorld.ts:4554`); no tree casts a shadow or has any shade under it; the 14 guards on Harbour Street have no source. Two foliage textures exist in all.

**What the sources say, street by street.** This is the part that stops a wrong avenue being planted.

| Place | 1914 | Mark |
|---|---|---|
| Thames Street | In April 1905 "a very wide pale road, bare metal", no tree and no guard. By June 1914 young plane trees in white timber guards (four posts with rails, about a man's height), new and argued over in the paper. A picture printed on 23 July 1914 shows them in rows down the middle of the roadway and again to one side, on rough planted strips, bare in winter. So: saplings, not an avenue; they give no shade yet | repo H-068, H-040; today 08 (two pictures seen) |
| Shade in Thames Street | from the post verandahs over the footpaths, continuous on one side; people stand "in the shade under verandahs" | today 08; repo MOOD 2.x look target |
| Harbour, Tyne, Itchen, Wansbeck, Severn, Humber Streets, the quay | no source for any street tree. Bare stone streets | not found: treat as bare |
| Residential streets | no street trees found. The green is private: in views of 1908 and about 1909 the houses stand "each on its own section with trees and hedges between"; a street of 1906 has a white picket fence with "shrubs and a hedge inside", and houses on a bank "behind thick trees and hedges" | today 08 (three pictures seen) |
| Public Gardens (laid out 1876) | "trees in full leaf" round the fountain; a weeping willow by the pond; lawns with daffodil beds along the stream (1912). Kinds of tree otherwise not read | today 08; today PG |
| Creek banks | the Beautifying Society had leave in April 1914 to plant bulbs on the banks | today PG |
| The reclamation (foreshore) | a "plantation on the reclamation" belonging to the Beautifying Society, dug over in November 1913. Kinds not read | today PG |
| Large houses | clipped hedges, lawn, specimen trees, a row of yews on the drive (Casa Nova as it is now) | today 09 |
| Town Belts | North, South and West belts existed as named places. Planted or bare in 1914: not found | today 06 |
| Cape Wanbrow | dry tussock, gorse clumps, wind-bent macrocarpa (the look target Gilles approved, a design line). A plantation on the cape by 1914: not found | repo MOOD (D) |
| Countryside | gorse and hawthorn hedges (general New Zealand and Otago). An orchard instructor in 1912 found North Otago short of shelter belts: so belts are few, at farms only | repo H-057, MOOD 3; today PG |
| Churchyards, schools, the Monument plot | not found | not found |

A lookup of the two Oamaru papers on these points was started at 18:52 and stopped by a usage limit before it read anything. So the build task's first step is that lookup: when and by whom the planes were planted and how far along Thames Street; the Beautifying Society's plantings; whether the belts and the cape were planted; what grew in the Gardens and the churchyards.

**Kinds, where, and what each costs to draw.**

| Kind | Where | 1914 size and season | Mark | Triangles each |
|---|---|---|---|---|
| Young plane in a white guard | Thames Street only, and on along Thames Street north as far as the lamps go | 3 to 5 m (inference: planted after April 1905); bare June to August, leaf from October, yellow in April and May | repo H-068; size inferred | about 100 with its guard, as today; the crown becomes a plane card |
| Garden tree (broadleaf, generic) | house lots of 2.4, one to three a lot; over back fences | 5 to 10 m; leaf by season | today 08 (seen); kind assumed | 2 far; about 22 within 45 m (trunk and three cards) |
| Fruit tree | yards and orchards of 2.5 | 3 to 4 m; blossom in September | today 09, today PG | 2 far; about 14 near |
| Garden hedge | along the street front or side of about one lot in three; clipped at the large house | 1.2 to 2 m | today 08 (seen), today 09; kind assumed | about 10 for each 10 m |
| Large Gardens tree (broadleaf and conifer, generic) | the Public Gardens only | 12 to 18 m (inference: up to 38 years' growth) | today 08 (seen in leaf); kinds assumed | 2 far; about 30 near |
| Weeping willow | by the Gardens pond; two or three on the creek (assumed) | 8 to 10 m | today PG (the one by the pond) | as a garden tree |
| Yew row | the drive of the large stone house | 4 to 6 m, dark | today 09 | about 12 |
| Macrocarpa, wind-bent | the two farms, Cape Wanbrow; never as forest | as today | repo MOOD 3 (U: generic allowed) | 2 (today's card) |
| Cabbage tree | today's ten, kept; a few in gardens and on the creek | as today | assumed (no source for any place) | 2 (today's card) |
| Gorse hedge and clumps | road sides out of town, the cape | yellow in spring | repo H-057, MOOD 3 | pull request 92's hedge lengths |
| Plantation of young trees | the Beautifying Society's plot on the foreshore (`plantation-reclamation`) | 2 to 4 m (assumed young) | today PG; kinds assumed | 2 each, about 60 trees |
| Tussock, flax, rough grass | the cape, creek banks, verges | | repo MOOD (D, U) | today's grass instancing |
| Bulbs and flower beds | the Gardens lawns, the creek banks from spring 1914, villa fronts | daffodils in September | today PG | the game's painted-flower style, instanced |

All new kinds share **one new foliage atlas** (plane, broadleaf in leaf, broadleaf bare, fruit tree, willow, yew, hedge): one texture, the existing card material, no new shader. Each kind is one instanced mesh per 80 m tile. In the Thames Street views V1 adds under 1,000 triangles and about 10 draw calls.

**Shade, inside the drawing budget.** Three layers, cheapest first:

1. **Shade patches everywhere.** Under every tree and along the north-facing side of every hedge, one soft dark patch on the ground: two triangles, instanced per tile, the same idea as the dark disc under the car. One uniform slides and stretches all patches away from the sun by the tree's height and the sun's elevation (`lightingTable.ts`), and fades them at night and under cloud. This is what makes shade read at any distance; it adds no shadow-pass work.
2. **Real shadows near the car.** The sun's shadow box follows the car and is 56 m square (`OamaruViewport.tsx:749`). Cards face the camera and so cannot cast a true shadow. Each tree within the box gets a hidden twelve-triangle crown that is drawn only in the shadow pass, so a tree beside the road throws a moving shadow over the bonnet and the road. Where a tree has a real shadow its patch is switched off, so shade is never doubled. Software-GL has no shadow pass and keeps the patches.
3. **Verandah shade**, which the centre really had: the footpath under each verandah a tone darker and cooler by day (MOOD: "cool blue-grey only in deep shade"), checked in the same-camera pictures. This is the honest shade for the stone streets.

No bloom, no leaf shimmer, no swaying crowns beyond what the existing cards do.

**The build, in two parts.**

- **V1, on today's town, independent of the slices:** the planes drawn as planes, with leaf by season and bare in winter; shade patches and near shadows for every existing tree; verandah shade; the Harbour Street guards taken out unless the lookup finds them; today's 20 trees re-sited by rule (none in a roadway, none where a later slice builds: checked against `target.json`). Files: `textures.ts` (the atlas), `oamaruWorld.ts` (calls), a new `src/sim/vegetation.ts` holding the kinds table and the placement rules, `terrain.ts` (`TREE_GUARD_COORDS`), `render/drawBudget.ts`. Tests: every tree stands on ground, off every road, track and footpath; no plane outside Thames Street; no street tree in a street the table above calls bare; patches lie within 0.05 m of the ground; leaf state follows the calendar.
- **V2, with the slices:** farm trees and gorse (slice 2), garden trees, hedges and fruit trees by the yard rule (slice 3), the foreshore plantation (slice 4), the Gardens' trees, willow and bulbs (slice 6), the cape (slice 7).

**What will and will not cure "dead".** The stone centre of 1914 was bare by the record, and stays bare. The life comes from four things: the planes done properly, shade that can be seen, green at the end of every street once the extension stands (gardens over fences, the Gardens' big trees, the hill with its garden trees), and the yards and paddocks of 2.5.

---

## 3. Slices

Each slice is one daily pass of two or three pull requests. Every pull request: `tests/circuitFrozen.test.mjs` green (slice 1 writes it), same-camera before and after pictures, `renderBreakdown()` before and after by kind of object, the `MOOD.md` zone lines it serves named, `HISTORY.md` first for any new fact. "Cost" is the estimated addition in the worst reference view. "Tiers" says what keeps it inside the limits. "Blender / Meshy" says what cannot be done in a cloud session, with the fallback that keeps the slice from waiting.

### Slice 1. See past the fence (finishes pull request 92)

- **Adds:** the land beyond the fence, correct this time; the horizon; the documents later slices need.
- **Pull requests:**
  - 1a. Pull request 92 fixed and merged. Its four review faults: far ground meets the detailed ground with no drop; the country roads start at the street ends; a gate in the boundary fence at each road and an opening at each of the two places the railway passes; houses on the ground, roofs with an underside. Its two faults against this plan: at least a third of the fence runs turned off the square and the three back fences (x -246, z -247, z 295) taken out; every row checked against the reservations of `target.json` (the road fences move out to clear the 15 m of Thames Street north; the house on the Eden Street line and the rows inside the station yard, the Gardens and the North End move or go). Its nine houses become kind 1 and kind 2 massing with a verandah and a chimney, so the picture Gilles saw is not merged as it was. The town-edges thread was also told at 18:40 that it may put a vegetable plot or a horse paddock beside a house it is rebuilding tonight; whatever it adds is checked against the same reservations and becomes a row of the yard rule (2.5) in slice 3.
  - 1b. The horizon: one table of bearing against height (ranges inland and to the south-west, a low coast to the north-east), painted in the existing sky shader with the haze colour of `lightingTable.ts`. And `tests/circuitFrozen.test.mjs`: a fingerprint of the circuit points and checkpoints, the nine streets' rectangles and surfaces, the ten block colliders, the 14 barricades, both crossings, the start grid, and the ground height every 2 m along the circuit and 9 m either side.
  - 1c. Documents only: today's eleven research files filed as `H-` rows with the status each gives itself; H-015, H-017, H-037, H-043 and A-015 corrected (foot bridge at Wansbeck Street; the Severn Street crossing sourced for 1914; the 1913-14 train times; the 2.30 express); `MOOD.md` 2.4, 2.5, 2.7 and 3 updated; `python3 tools/build_history_sources.py` rerun; the station signpost of C-026 as one fingerboard at the Thames and Coquet corner.
- **Files:** `src/sim/countryside.ts`, `boundaryFence.ts`, `outdoorSky.ts`, `tests/countryside.test.mjs`, `tests/circuitFrozen.test.mjs`, `tests/sim.test.mjs` (lines 1706 to 1739 require an unbroken fence on the stop line and fail on the gates: rewritten to allow gates and rail openings), `HISTORY.md`, `APPLICATIONS.md`, `MOOD.md`.
- **Cost:** about 9,000 triangles in the Thames north views (measured by pull request 92), no texture, no program. The horizon adds no triangle and no draw call.
- **Tiers:** fence wires only within 45 m of where the car can be (pull request 92's rule); far cells of about 48 m.
- **Tests:** far ground within 0.05 m of the detailed ground along the whole seam; each country road begins within 0.5 m of its street end; no fence post within 1.6 m of a track centre; house corners within 0.05 m of the ground; nothing inside a reservation; the frozen-circuit fingerprint.
- **Blender / Meshy:** nothing.

### Slice 2. Drive out and come back

- **Adds:** the first roads that leave the town. Out by Thames Street and the North Road, west along Usk Street, round by the back road on the hill face, home by the inland road and Wansbeck Street: 1,636 m of new road (`thames-north`, `north-road`, `usk-west`, `hill-road`, `inland-road`), seven paddocks, two farms each with its yard, vegetable plot, orchard trees, horse paddock and pond (2.5), two ways out that end on a mob of sheep past a crest.
- **Pull requests:**
  - 2a. No change to the world: `townPlan.ts` and the shared path maker; one drivable hull that the stop line, Rapier's walls, the fence, the minimap, the edge scenario and the tussock scatter all read; the "first 12 colliders are lots" rule of `terrain.ts:702-733` replaced by a flag on each collider. The boundary fence becomes rows of the fence table, so that moving the stop line never draws a fence round it. The world must come out identical (frozen test, reference pictures within the usual 0.02%).
  - 2b. Ground and sight: the landform table (the west hill and its two spurs, zero inside the circuit), fine ground along the new roads and coarse ground elsewhere, far cells moved out round the new hull, and the three measurements of 2.9 on the far plane and the fog.
  - 2c. The roads with verges, wire fences as solid things (one thin collider per run, derived from the table), gates, gorse, the paddocks and the two farms, the two ways out, and the active-set rule. The fence east of Thames Street north stays where it is, so the north railhead stays out of reach; the tree row and a gorse bank move to keep the south-west railhead out of sight from the back road until slice 5 replaces both.
- **Files:** `src/sim/townPlan.ts`, `src/sim/paths.ts` (from `harbourRail.ts`), `terrain.ts`, `boundaryFence.ts`, `countryside.ts`, `src/sim/worldGates.ts`, `render/drawBudget.ts` (ground densities), `contacts/rapierWorld.ts`, `MinimapOverlay.tsx`, `oamaruTraffic.ts` (active set, the mob), `src/qa/scenarios/index.ts`, `tests/railway.test.mjs` (lines 56 to 60 require both railheads outside `WORLD_EDGE` and fail when it grows: rewritten to "outside the drivable hull"), `tools/tyreGrip/slides.mjs` and `tools/contactTrial/scenes.mjs` (they walk the stop line and hold a literal z -165).
- **Cost:** about 20,000 triangles and 30 draw calls in the new north-road and overlook views (fine ground about 12,000, fences and gates about 5,000, the two farm yards with their horse paddocks and ponds about 1,500, the rest; farm horses are extra and stand in the animal tiers); about 6,000 triangles more in the Thames north views. The overlook is the dearest view the game will have: it is measured first, and if it passes 3,400 calls the room-making of slice 3a moves up into this slice.
- **Tiers:** two ground densities; fence wires within 45 m; the mob and the drover inside the existing figure tiers; active set of 150 m.
- **Tests:** `tests/worldPlan.test.mjs`: every road is continuous once its corners are rounded; no road crosses a collider; every road end is a junction, a way out or a return; every way out has its visible reason and a stop no more than 40 m behind it; no fence crosses a road without a gate; drawn ground equals `getRenderedGroundHeight()` within 1 mm wherever the car can be; coarse ground only where it cannot. Smoke: drive the loop from the memorial and back to Wansbeck Street on real input in `stepSim` chunks, never off the road surface, no wall contact. New reference views `north-road-1000` and `overlook-1500`.
- **Blender / Meshy:** nothing. The mob uses the paddock ewe of C-145; the drover is an existing walker.

### Slice 3. The North End

- **Adds:** the town past the memorial: Coquet Street east, a west street and an upper street with no name, Eden, Ribble, Dee and Usk Streets, Humber Street as a street (1,870 m in all), about 80 cottages and villas of 2.4 on half-filled blocks with gardens, paling fences and garden trees, more along the North Road past the belt, one large stone house with its orchard, a back yard on every lot by the yard rule of 2.5 (vegetable plot, fruit trees, fowl run, sheds), two horse paddocks on empty sections, the town cows' grazing reserve with its trough at the east end of Eden Street, the brewery with its chimney, St Paul's on Coquet Street, St Patrick's at the head of Usk Street, the town belt. A lamp at every cross street; young planes to Ribble Street. Two new Race barricades of the existing kind, where Coquet Street east and the west street leave the circuit at Turns 5 and 4.
- **Pull requests:**
  - 3a. Room first, with no look change: the side-street barricades and the still parts of each stone building merged by material; each far figure drawn as one mesh. Target: 10,000 triangles and 500 draw calls back in the Thames north views, proved by the same-camera check.
  - 3b. The house kit, the yard kit and the streets: lots from the table, houses, yards, fences, trees, footpaths, lamps and planes by rule; the horse paddocks and the reserve as rows of the table; fine ground under the district.
  - 3c. The landmarks as code-built massing (nave, tourelle and slated spire; portico and two small domes, no main dome; brewery sheds and chimney; the stone house), each mounted through `mountModel()` so a Blender model replaces it later.
- **Files:** `src/sim/houseKit.ts`, `townPlan.ts`, `oamaruWorld.ts` (calls only), `render/drawBudget.ts`, `terrain.ts` (barricade rows), `historicalBuildings.ts` (three plaques), `textures.ts` (weatherboards), `tools/assets/specs/` (four specs).
- **Cost:** about 19,500 triangles and 75 draw calls in the Thames north views (houses 120 to 230 each, about 50 in view; their yards about 40 each at that distance; landmarks 1,500 to 2,500 each; streets merged per tile; one texture). Horses and cows are counted with the figures. If 3a gives back fewer than 150 calls, 3b ships with every second block empty.
- **Tiers:** instanced kits in 80 m tiles; small parts by the `smallParts` rule (2.4); grazing animals in the animal tiers and the active set; landmarks merged.
- **Tests:** `tests/townPlanSources.test.mjs`: every name on a sign has an `H-` row that is verified, no name twice, an unnamed thing carries a plain trade sign or none (MOOD §0 rule 2). `tests/houseKit.test.mjs`: every house has a verandah, a chimney, sashes and a back lean-to or shed; no house on a road, a track or another house; every lot fronts a street; colours only from the palette; every lot has a yard with a vegetable plot or fruit trees; no yard part outside its lot; every horse paddock and the reserve is closed by fence with one gate on a road and holds a trough; no paddock holds more than three horses. A lamp at every cross-street junction.
- **Blender / Meshy:** Blender for the final St Paul's, St Patrick's, brewery and stone house (rigid models, on the Mac run; cloud sessions cannot install `bpy`). Not needed for the slice to land. Meshy: nothing.

### Slice 4. The north shore, and the railway's rules

- **Adds:** the land the station needs, and the code that lets the line change. Nothing a player sees moves in 4a and 4c.
- **Pull requests:**
  - 4a. `src/sim/coastline.ts`: the coast as a line, read by the terrain, the water and the plunge rule instead of "x over 107". Identical output (frozen test, `tests/harbourPlunge.test.mjs` unchanged).
  - 4b. The north shore: reclaimed foreshore out to x 126 from the end of the seawall to z -450, level at street height (the north rise is cut back east of x 40), a low sea wall, then a beach and a low cliff to the north with the old woollen factory on it; ground and water carried north of z -256.
  - 4c. No change to the trains: crossings found by projection on the path and for a road of any direction; `isNearRailway` and the rail bump from the paths; a make-up per timetable row; more than one train on the line under one block rule; day kinds read from one place. The nine tests of `tests/railway.test.mjs` pass as they stand after slice 2.
- **Files:** `coastline.ts`, `terrain.ts` (the water test, seawall spans, landform rows), `waterSurface.ts`, `harbourPlunge.ts` (water test only), `oamaruWorld.ts`, `railway.ts`, `paths.ts`.
- **Cost:** about 5,000 triangles in a new `quay-north-1700` view (ground, sea wall, factory massing). Nothing in the Thames or harbour reference views: the harbour camera looks east.
- **Tiers:** two ground densities; the factory is one merged model.
- **Tests:** the coast line gives the same water test as today at every 2 m of the old coast; the foreshore is level within 0.3 m from z -180 to -420; the car driven off the new sea wall plunges as at the old one.
- **Blender / Meshy:** nothing (the factory is massing; a Blender model later if wanted).

### Slice 5. The station and both ends of the line

- **Adds:** a place for trains to come from and stand in. The station and platform with its dock platforms, forecourt, signal cabin and signals, the yard loops, engine shed, turntable and coal, the goods shed and gasworks on their dead-end track; the main line straight through and on north round the point; the south-west end re-laid up the valley. Cabs and taxis at train times (H-041).
- **Pull requests:**
  - 5a. Both ends of the main line re-laid (segments 0, 1, 5 and 6); the farm crossing on the back road; the two tree rows stop being the trains' hiding place.
  - 5b. The yard and station buildings as massing; a goods train waits in the loop for its hour.
  - 5c. Station life by the clock (cabs, taxis, porters, walkers up Ribble Street to Thames Street after each arrival, MOOD 2.4); the Thames Street crossing's electric bell; trains in the distance tiers.
- **Files:** `railway.ts`, `src/sim/station.ts`, `src/sim/stationModel.ts`, `oamaruWorld.ts` (calls), `render/drawBudget.ts`, `audio.ts` (the bell), `tools/visual/trainshots.mjs` (main-line and station views: none exists today).
- **Cost:** about 14,000 triangles and 45 draw calls in a new `station-1430` view; about 1,500 in the Thames north views (gasometers above the roofs). Track is instanced in 90 m stretches as today.
- **Tiers:** trains: all parts to 45 m, 12,000 triangles from 45 m, 8,000 from 100 m; buildings merged.
- **Tests:** `tests/station.test.mjs`: platform edge 0.2 to 0.35 m clear of the widest vehicle; loop centres at least 4.2 m apart; rails level through the station within 1 in 200; a train stands 60 to 120 s; nothing on Sunday; both road crossings close and open with the timings of today.
- **Blender / Meshy:** Blender for the station building, cabin, gasometers and engine shed as rigid models like the wagons; massing first.

### Slice 6. The west side: Gardens, creek, St Luke's, the Public Baths

- **Adds:** Itchen Street carried west to the Gardens gates (one new Race barricade where it leaves the circuit); the Gardens with the rotunda and paths for walkers, the pond with its two white swans and willow, daffodil beds along the stream in spring, the old horse paddock with its new swings; a generic market garden on the valley flat and a watering place at the back road's creek crossing (2.5); the creek from the valley through the Gardens to a culvert parapet on the west side of Severn Street, with a plank bridge where the back road crosses it; St Luke's and its spire; the Public Baths on Severn Street north of the line, a walled open-air bath shut and empty in winter and busy on summer days, with Takaro Park's playing field beside it.
- **Pull requests:** 6a St Luke's, Itchen Street west, the Gardens, rotunda and pond. 6b the creek, the watering place, the market garden. 6c the Baths and Takaro Park.
- **Files:** `townPlan.ts`, `src/sim/gardens.ts`, `src/sim/baths.ts`, `terrain.ts` (creek bed as a landform row, barricade row), `waterSurface.ts` (a second sheet, same material), `historicalBuildings.ts` (three plaques), `oamaruTraffic.ts` (walkers, bathers by season).
- **Cost:** about 10,000 triangles and 30 draw calls in a new `gardens-1100` view (the pond, swans and market garden rows are about 1,000 of it); St Luke's about 3,000, seen from the Thames views (counted in 2.9).
- **Tiers:** trees are the existing cards; figures inside the figure tiers; St Luke's merged.
- **Tests:** the frozen-circuit fingerprint is the main one, because St Luke's, the Baths and the parapet all stand beside the circuit's west leg: nothing within 9 m of the centre line, no ground height changed in that strip, Arthur's lap time unmoved. The Baths are shut on a winter date and open on a summer one. The pond's water sheet lies within 0.05 m of its bank all round; daffodils show in September and not in January.
- **Blender / Meshy:** Blender for St Luke's and the rotunda; massing first.

### Slice 7. The south coast and the harbour

- **Adds:** sea south of the cape behind a cliff-top fence; fishing boats and yachts at moorings; the mole and Holmes Wharf if a source has settled where they lie (section 6).
- **Pull requests:** 7a the south: cliffs, fence, sea, ground carried to the cliff edge. 7b boats at moorings. 7c the mole, only with its source.
- **Files:** `coastline.ts` (rows), `terrain.ts`, `waterSurface.ts`, `oamaruWorld.ts`, `tools/assets/specs/` (two boats).
- **Cost:** about 6,000 triangles and 30 draw calls in a new `summit-south-1700` view; the moorings are 54 degrees off the harbour camera's axis and add little there.
- **Tiers:** two ground densities; boats merged, one model drawn several times.
- **Tests:** `tests/harbourPlunge.test.mjs` unchanged and green; a car driven at the cliff-top fence stops at the fence; the seawall along the quay is where it was.
- **Blender / Meshy:** Blender for two boat models, or Meshy from two Flow stills if the Mac session has credits to spare.

### Slice 8. Passenger trains, on the sourced timetable

- **Adds:** the nine timetable rows that never run today, re-timed from the 1913-14 advertisements once they are in `HISTORY.md`: the Down express at 12.47 p.m., the Down mail, the Timaru, Palmerston and branch trains.
- **Pull requests:** 8a research filed first: what an NZR carriage and van of 1914 looked like. 8b the engine, tender, carriage and van; a picture check on the kept 25 m curve east of Thames Street, which was laid for a 7 m tank engine: if a carriage reads wrong there, that one curve grows to 60 m (it is outside the circuit). 8c the rows running.
- **Files:** `tools/assets/specs/` (four specs), `railStock.ts`, `src/sim/railConsists.ts`, `railway.ts` (timetable rows only).
- **Cost:** an express is the dearest single thing in the plan: at most 19,000 triangles near, 12,000 from 45 m, 8,000 from 100 m.
- **Tiers:** as slice 5.
- **Tests:** `tests/railStock.test.mjs` extended to every make-up and its triangle ceilings; the timetable test re-based on the sourced hours.
- **Blender / Meshy:** Blender is required (four rigid models). This slice moves to whichever day a session with `bpy` exists; nothing after it waits on it except slice 9.
- **Changes the Race:** crossings close for 12 movements a timetable weekday instead of 6. A-023 (Gilles, 6 Dec) asks for exactly this: the historical frequency in every mode.

### Slice 9. War Day

- **Adds:** Monday 17 Aug 1914 as the sources of 2.6 have it: the march, the band, the crowd in Humber Street, the Mayor, the 2.30 express leaving after 3, the children at four places.
- **Pull requests:** 9a `src/sim/raceDays.ts` from `RACE_DAYS.md` (assigned there to Gemini, U-036; this slice waits on it or takes it over). 9b the march and the crowd. 9c the send-off at the station.
- **Files:** `raceDays.ts`, `oamaruTraffic.ts`, `streetVoices.ts` (varied lines), `audio.ts` (band).
- **Cost:** the crowd is the cost: about 100 marchers and a station crowd must stay inside the figure tiers and the Thames north limits; measured before the count is fixed.
- **Tests:** the send-off happens on that date and no other; the express that day is the timetable's own row, late.
- **Open, Gilles's to decide:** `RACE_DAYS.md` makes War Day a Race day and says "the race may finish at the station". The march uses Thames Street, which is the circuit, and the station is outside the sealed loop. This plan builds the send-off for Free drive and Pre-Race on that date and leaves the Race as it is.

### Slices 10 to 13, in short

| Slice | Adds | Files | Cost and tiers | Tests | Blender / Meshy |
|---|---|---|---|---|---|
| 10. Life in the paddocks and yards (G-04, C-112) | paddock use by season, stooks in February, gorse in flower; the Tuesday mob; a farm cart; cattle; horses turned out and brought in, house cows walked to the Eden Street reserve and home for milking, hens, someone digging a vegetable plot, washing on Monday (2.5); farm chimney smoke on the town's wind (C-113); the countryside's sounds | `countryside.ts`, `oamaruTraffic.ts`, `openAirSounds.ts` | stooks about 5,000 triangles in February only, instanced; stock inside the figure tiers and the active set | paddock use changes on the calendar dates of H-066; the mob is on the inland road on a Tuesday morning and on no other day; vegetable rows are bare in July and green in December | Meshy for one cow, by the route of the horse; Blender for a far horse if its tier is too dear |
| 11. The south side | the main south road over the hill, Newborough's dozen houses with an open ditch along the road, a tree row for the South Town Belt, a gate over the crest | `townPlan.ts` rows only | about 3,000 triangles in a new view; the kit | `worldPlan` and `houseKit` tests cover it | nothing |
| 12. The quay yard. **Not built without Gilles's go** | rails on down the seaward edge of the quay road to the foot of Wansbeck Street, the goods office that was the first station (H-015), the old yard (today 05, 1916) | `harbourRail.ts` (a new path: the existing one must stay 180 to 200 m by its test), `oamaruWorld.ts` | about 3,000 triangles in the harbour view | frozen circuit; a lap with the rails there | Blender for the office |
| 13. The old town into the table | the nine old streets, ten blocks, 14 barricades and the lamp rows become rows of `townPlan.ts`; the literal street tests of `terrain.ts` and the typed minimap go | `townPlan.ts`, `terrain.ts`, `MinimapOverlay.tsx`, `oamaruWorld.ts` | none | identical output or it does not merge | nothing |

Slice 12 needs a go for two reasons: it lays flush rails along 130 m of the circuit's quay leg, and it goes against A-018 ("no rails along Humber, Harbour or waterfront streets beyond documented track") and C-003 on the strength of a 1916 description. Slice 13 is the "data-first town" that the Schedule in `ISSUES.md` says needs its own decision.

---

## 4. The order, and why

| Order | Slice | Why here | Waits on |
|---|---|---|---|
| 1 | See past the fence | The largest change in what the eye sees for the least work: it is mostly built and costs 9,000 triangles. It removes causes 4 and 5 on the north and west and starts on 3 | nothing |
| 2 | Drive out and come back | Removes causes 1, 2 and 3: the fence stops being the edge, fences follow paddocks, and the player gets somewhere to go. Lays the table and the ground rules everything later uses | slice 1 |
| 3 | The North End | Removes cause 6 where the real town grew, in the view the game shows most | slice 2; the licence of section 6 before a street name goes on a sign |
| 4 | The north shore, the railway's rules | Makes the land and the code slice 5 stands on | slice 2a |
| 5 | The station, both ends of the line | Removes cause 8 | slices 3 and 4 |
| 6 | The west side | The tallest landmark and two buildings on the circuit's barest leg | slice 2 |
| 7 | The south coast, the harbour | Removes cause 7 | slice 4a |
| 8, 9 | Passenger trains; War Day | Need Blender and carriage research; take the first day both exist | slice 5 |
| 10 to 13 | Paddock life, the south side, the quay yard, the old town into the table | | 12 needs a go |

Slice 1 is first because it gives the most relief per hour of work: drawing only, already written, and it changes the picture at the north, west and south edges. Slice 2 is the one that changes how the game plays. Between slices 2 and 5 cause 8 is no better: the railheads are hidden, not fixed.

A pace that fits the 09:16 pass: slices 1, 2 and 3 on three consecutive passes, each with its own playtest of the day before; then one slice every second pass, so the pass keeps room for fixes.

---

## 5. What must not change

1. **The race circuit:** its six points and checkpoints, 1,161 m, the start arch at x -56 and the grid, the nine streets' rectangles, widths, surfaces, kerbs and footpaths, the ten blocks and their colliders, the ground height along the circuit and 9 m either side. Held by `tests/circuitFrozen.test.mjs` from slice 1 on. Nothing new is built inside the loop.
2. **The Race itself:** the same sealed loop on every race day. The 14 barricades stay; three of the same kind are added where new streets leave the circuit (Coquet Street east, the west street, Itchen Street west). No new road is open and no new traffic runs in the Race. The bigger world is for Free drive, Pre-Race and Arthur's lesson.
3. **Both level crossings** where they are, `crossingHoldSpeed()` and its timings. The timetable is the one source of how often they close (A-023); slice 8 runs the rows that have no stock today and says so.
4. **Every `TOUCHES.md` trigger and where it happens:** the brewery casks and Constable Finch on Thames Street north, the piper on Harbour Street, the kiwi, all "Drive here" plaques. One touch reads the stop line: the crossing keeper acts "only when the Ford is jammed against a building or the town's edge"; slice 2a keeps that contact's name and meaning.
5. **The drawing limits** in `tools/visual/budget-baseline.json`, the software-GL fallback and the touch controls.
6. **`HISTORY.md`'s rules:** no trams (H-001, refuted), no electric street lamps or power lines (H-003, refuted), no licensed bars (H-010), no road bridge over the railway (H-017: no evidence of one), no proper name that is not verified, wire fences not walls, no town-wide bloom.
7. **Thames Street's width.** It is 15 m against about 40 m in H-049 (unverified); widening it moves buildings and waits for Gilles (A-031). Thames Street north is built at 15 m to match.

---

## 6. Decisions and open points

**Yours, Gilles, before slice 3 puts a real street name on a sign.** `HISTORY.md` allows a licence only with your approval and an `L-` entry. The entry this plan needs: "The town beyond the 1914 circuit is a staged plan: sourced streets and landmarks along the right road, in the order a source gives where one does; no distance or position in it is a claim of fact." Without it, slices 1 and 2 are unaffected and slice 3 uses plain signs and no street names.

**Also yours, later:** how War Day and the Race fit (slice 9); the quay yard (slice 12); the fog law if slice 2b's pictures show the overlook cannot be had without it.

**Defaults this plan follows unless you say otherwise:** nothing is built inside the circuit or its 9 m strip; no install or republish is part of this plan.

**What this layout cannot show, with its size.**
- The creek between Severn Street and Thames Street, the stone bridge of H-048 and the rail bridge of H-016 (an Adopt in A-019, and still on C-026's list): 48 m of creek would lie inside the circuit and 34 m in its frozen strip, both bridges on the circuit, and east of Thames Street the stone blocks leave no room. The creek is shown west of Severn Street only.
- The foot bridge of 1908-09: at Wansbeck Street over the old yard, which in the game is the circuit's quay leg.
- The quarter of a mile between the Thames Street and Severn Street crossings (today 05): the game has 48 m.
- The lagoon on the lower creek (today PG, 1912): it lay between the Thames Street bridge and the sea.

**Not settled by what was read.**
- Which side of Sumpter Wharf the mole and Holmes Wharf lie on: today 05 has the 1908 foot bridge at Wansbeck Street giving access to Holmes Wharf, which does not fit a mole on the north side as first drawn. Slice 7c waits for the 1934 harbour plan (Culture Waitaki 120094) or a dated photograph.
- No survey plan has been read, so every position is assumed. Ribble and Dee Streets are neighbours by H-011; the rest of the order of the cross streets is from general knowledge, to check on the 1940 borough map (National Library record 32182104).
- Which side of Severn Street the Baths stood on, which side of Thames Street the brewery and St Paul's stood on, the line of all three town belts, the gasworks site.
- The 1916 yard description was read through an index, not the file; research file 05 itself says street positions "must be checked on a town plan before anything is placed from them".
- Market gardens and kitchen gardens at Oamaru: not found tonight (one unread lead, Oamaru Mail 11 Apr 1913); the game's are generic until a source is read. Carriers', cabmen's and milkmen's own horse paddocks, grazing on the Town Belt, the reservoir's place: not found or not searched.
- The Craig Fountain's opening: 13 April 1914 (Heritage New Zealand) or 1915 (the council's page); the Oamaru Mail of 14 April 1914 settles it. Both were read through a summariser, so their wording is to check on the page.
- Trees: when the planes were planted and how far they ran, what the Beautifying Society planted, whether the Town Belts and the cape were planted, the kinds of tree in the Gardens and churchyards: not looked up (the lookup was stopped by a usage limit). Every tree kind but the plane, the willow, the yews and the fruit trees is generic.
- The drawing costs are estimates; the room after pull request 93 is unmeasured. What the horse costs at its far tier is not measured.

**Sources that disagreed, now settled by today's research (to file in slice 1c).** H-017 called a Severn Street level crossing unverified for 1914 against H-043: a press telegram of 7 Aug 1914 names it, and reports of 1909, July 1914 and 1915 have it without keeper, bell, gate or signal. H-015's station foot bridge: at Wansbeck Street. H-037's express "about 2 to 3 p.m.": the Down express left at 12.47 p.m., the 2.35 p.m. was an ordinary Dunedin train. The troop train: not a special.

---

## 7. How this plan was made and checked

- Three helpers, each blind to the others and to any conclusion, read the code and the documents in full and wrote the three files in `evidence/`.
- The edges were looked at in the town-edges thread's same-camera pictures of `main`.
- Today's research was read twice: first rounds before the first version, the second rounds and files 09 and 10 before this one. For the message of 18:38 one more helper read the two Oamaru papers on horse paddocks, gardens and ponds (`evidence/paddocks-gardens-ponds.md`); sections 2.5 and 2.10 and their rows were written after the fresh review and are not covered by it.
- A fresh reviewer, who had seen neither the method's results nor any conclusion, checked the first version against the method fixed in the brief, the code at `300474e` and `101605c`, every cited row, the research files, and the geometry by computation. `review.md` is its report: 3 blockers, 38 fixes, 34 notes. All three blockers and the fixes are corrected in this version; what is still open is listed at the foot of `review.md`. The second version has not been reviewed again.
- The two maps are drawn by `maps.py` from `evidence/world-now.json` and `target.json`, so a changed number redraws them.
