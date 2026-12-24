# Oamaru 1914: plan for the bigger town, the countryside and the railway

Written 24 Dec 2026 (evening, NZ) for Gilles's ask of 14:57: "Check also the countryside, railway and city extensions. The city is rather small and boxed in right now."

- **Looked at:** `main` at commit `300474e` (after pull request 86). Pull requests 91 (railway, C-156) and 92 (town edges, C-157) were read on their branches (`cfbf0c5`, `868748c`); neither was on `main` then. The marshal is merging tonight, so re-check the numbers of section 1 against the `main` of the day before building.
- **This is a plan. No game code was changed, no pull request opened.**
- **Files in this folder:** `plan.md` (this file, built by `maps.py` from `plan.src.md` and `target.json`), `now.png` / `now.svg`, `target.png` / `target.svg`, `target.json` (every coordinate of the target, the one place to change them), `maps.py`, and `evidence/` (the three inventories this plan rests on: `world-now.json` with file and line for every number, `railway-now.md`, `facts-in-repo.md`).
- **How sure each part is.** Section 1 is measured from the code. Section 2 is a design: what existed in 1914 is cited, where it stands in the game is nearly always assumed. The drawing costs in section 3 are estimates from today's measured costs per kind of object; no build was run for this plan (the project's packages are not installed in this session), so each pull request replaces the estimate with `__oamaruQa.renderBreakdown()` numbers.

Marks used for every item of the target, as asked:

| Mark | Meaning |
|---|---|
| **repo** | from a source already in the repo (the `H-` row or `MOOD.md` section is given) |
| **today** | from today's research in `/mnt/project-files/extra-2026-12-24/research/` (file number given). Not yet in `HISTORY.md`: it is filed there first (slice 1), with the status the research itself gives |
| **assumed** | no source: a staging choice, to be replaced when a source is read |

---

## 1. The world as it is, and why it feels boxed in

![The world as it is](now.png)

Axes: +x is east (the sea), -z is north, +z is south (Cape Wanbrow); metres. The origin is on the centre line of Harbour Street, 56 m east of the start arch.

### 1.1 Extent

| What | Numbers | Where in the code |
|---|---|---|
| Ground that is drawn | 480 x 560 m: x -255 to 225, z -256 to 304, in 2 m cells | `oamaruWorld.ts:158-163` |
| Where the car is stopped (`WORLD_EDGE`) | x -190 to 180, z -172 to 222. On land that is about 292 x 394 m | `terrain.ts:333`, `physics.ts:691-692`, Rapier walls `rapierWorld.ts:196-206` |
| Boundary fence | 1.8 m outside the stop line on the north, west and south; 332 posts; no gate, no opening, not even where the railway passes (by its formula one post stands on the centre of the track at (95, -173.8)) | `boundaryFence.ts:10-40` |
| Street grid | 9 streets, all straight and square to the axes, inside x -160 to 102, z -156 to 204 (262 x 360 m), about 2,220 m of street | `terrain.ts:569-583` |
| Race circuit | the rectangle x -152 to 95, z -148 to 196, 1,161 m round | `terrain.ts:14-28` |
| Buildings | 36 stone buildings and 9 shopfronts in ten rectangular blocks, all between z -137 and 102; then the signal hut, flag shed and keeper's hut. No house, church, school, station or shed | `oamaruWorld.ts:2502-2934` |
| Height | street level 1.0; 13.0 at the south-east (Cape Wanbrow), 3.2 in the west, 6.2 in the north; level beyond x -195, z 198 and z -230 | `terrain.ts:675-700` |
| Sea | everything with x over 107, at every z: a straight coast 560 m long. Water is drawn to x 356. One wharf, one breakwater, no far shore | `terrain.ts:778` |
| How far a player can see | fog hides 51% at 200 m and 94% at 400 m; nothing is drawn past 520 m | `OamaruViewport.tsx:714, 725-730` |
| Railway | main line 532 m, of which 342 m is inside the stop line; it starts at (30, -198) and ends at (-226, -20), bare track behind two rows of trees. Harbour line 189 m. No station, platform, signal or shed | `railway.ts:23-42`, `harbourRail.ts:38-49` |

### 1.2 What the driver sees at each edge

From the same-camera pictures the town-edges thread took on `main` today (`/mnt/project-files/town-edges-2026-12-24/`, the "before" halves).

| Edge | Last road | Last building | Car stops | Ground ends | What is in the windscreen |
|---|---|---|---|---|---|
| North (end of Thames St) | z -156 | the mill, z -137 | z -172 | z -256 | a barricade with two constables, the wire fence 18 m on, a bare green slope 5 m high, sky |
| West (Severn St) | x -160 | the terrace, x -183 | x -190 | x -255 | the fence 38 m from the racing line, one cabbage tree, sky |
| South (summit road) | z 204 | the signal hut, z 174 | z 222 | z 304 | the fence, level grass, sky. No sea, though this is a cape |
| East (quay) | x 102 | x 83 | the seawall at x 103 | sea to x 356 | open water with one wharf and the breakwater; no far land |

Longest straight views: Severn Street 360 m, the quay road 299 m, Thames Street 281 m. Each ends square on a barricade and the fence.

### 1.3 Why it feels boxed in: eight causes, each with its number

1. **The circuit runs round the outside of the town.** Its legs are 24 m (north), 38 m (west) and 26 m (south) from the stop line, so the fence runs beside the car for three quarters of a lap, like the wall of an arena.
2. **No road leaves the town.** All nine streets end at one of 14 barricades, 8 m before a fence with no gate.
3. **The edge is a rectangle.** Fence, stop line and the end of the ground are three nested rectangles. Nothing meets the eye at an angle.
4. **Nothing stands beyond the fence.** The ground ends 63 to 82 m past it, with grass clumps and two rows of trees. No paddock, hedge, house or hill.
5. **The skyline is flat.** Past x -195 and z -230 the land is level. The tallest things are the Post Office tower and the memorial. No spire, chimney, gasometer or hill shows above the roofs.
6. **There is no town between the stone blocks and the grass.** 48 roofed buildings in all, none of them a house. The southern 94 m of the circuit has two huts.
7. **The coast is a ruled line** and the cape has no sea to its south.
8. **The railway comes from nowhere and goes nowhere.** Both ends are bare track; no train ever stands anywhere.

### 1.4 What the two builder threads opened today

- **Town edges, pull request 92 (draft, C-157):** far ground 480 m past the detailed ground in pasture, stubble and rough grazing; Thames Street carried north and Wansbeck Street west as gravel roads; a farm track; 23 fence runs (1,039 posts), 6 gorse lengths, 9 plain houses. All drawing only, outside the fence; about 9,000 more triangles in the north views, no new texture or shader. A fresh review found four faults before it can merge: three houses float 0.26 to 0.34 m; the far ground lies 2.5 to 8 m below the detailed ground at the north edge; the country roads start 18 to 32 m of grass past the street ends under an unbroken fence; roofs have no underside.
- **Railway, pull request 91 (C-156):** nothing parked or standing on the harbour rails; one rule `isNearAnyTrack()`. Its list of what is still missing: station signpost, goods office, creek bridge, passenger trains, troop train.

This plan starts from both: slice 1 finishes pull request 92, and the railway list is placed in slices 4, 5, 6 and 10.

---

## 2. The target

![The target](target.png)

### 2.1 What "believable" means here, in six rules

These are the composition rules. Each slice is checked against them, and each has a test or a picture check in section 3.

1. **Big directions are the real ones; the street plan is staged.** North is the North Road, the station and Pukeuri; west is inland, the hill, the Gardens and the road to Weston; south is the cape and the hill; east is the sea. That already holds in the game. The fine layout does not: the repo's own sources put the Itchen corner, the level crossing and the creek bridge at the south end of Thames Street and the memorial at its north end (H-014, H-048, H-038), and the game has all four at the north end. No survey plan has been read (`HISTORY.md` "To check next", T-002). The extension therefore puts real streets and landmarks in their real order along a road, at about a third of their real spacing, and never claims a real distance. This needs one licence entry in `HISTORY.md` (see section 6).
2. **A way out passes through four bands:** stone street, then timber houses on half-filled blocks with gardens and paling fences, then the town belt, then paddocks with wire fences and gorse. No stone block stands next to open grass. (today, file 06: the borough had 5,152 people in 1911 against 5,791 in 1881, so outer blocks were thinly built; the north end was the populous suburb.)
3. **No dead end is in view.** A road out either comes back by another street or goes over a crest before it stops. Where the car must stop, the reason is on the road: a mob of sheep with a drover, a closed five-bar gate, a cliff-top fence, the sea. The stop line of today stays only as a last guard, 30 to 40 m behind the visible reason (U-024 asked for exactly this).
4. **Every long view ends on something.** From each corner of the circuit and the far end of each straight, something taller than the land stands past today's fence: a spire, a gasometer, a chimney, a homestead behind its trees, a hill with houses, a ship. The last column of the landmark table says which view each one closes.
5. **Fences cross the view, they do not run along it.** Rural edges are post-and-wire with a gate at each paddock on a road, and lengths of gorse (MOOD 3, H-057; Gilles, 15 Dec). They follow the paddocks, at angles to the roads, never in a rectangle round the town.
6. **The world grows; what is drawn and simulated at one moment does not.** Section 2.6.

### 2.2 The target, sector by sector

**North (the direction the real town grew, today file 06).** Thames Street carries on north through four cross streets whose names are in the repo: Eden (H-064), Ribble and Dee (the brewery block, H-011) and Usk (St Patrick's at its head, H-055). The existing North Loop is where Coquet Street meets Thames Street at the memorial (H-038) and is carried east to Humber Street and west past St Paul's (H-054). Gas lamps and the young plane trees in white guards stop at Ribble Street (H-064: lamps "between Ribble Street and the Post Office"; H-068), so the street gets darker and rougher as it leaves the centre, from a source. Houses are generic and unnamed in the H-031 colours (MOOD 2.5), on half-filled blocks. Then the North Town Belt (today, file 06: a named place with houses; its line was not found), then the North Road (today: the name was in use by 1917) through paddocks, over a crest.

**North-east: Humber Street and the station.** The station of 1900 (H-004, H-015) with its platform, long verandah and footbridge of 1908 (H-015; today, file 05), a forecourt for cabs and the motor taxis (H-041), the yard with a crossing loop and loops beyond (today, file 05: yard description of 29 Dec 1916, used as inference for 1914), signal cabin, goods shed, the gasworks with its two gasometers (H-009; site unverified, placed by the 1916 sidings), engine shed, turntable, coal and water at the north end. The main line runs on north along the shore and leaves round a low cliff point, past the old woollen factory of 1884 (today, file 06).

**West: the hill, the Gardens and the valley.** The land rises behind Severn Street to a hill face 25 to 30 m high within 250 m (the "villas climbing the hill" of the c.1909 view, qa `VISUAL_REF` VR-009, to be filed). A back road climbs along it from Usk Street round to the inland road: it gives a second high view, back over the roofs to the harbour. In the valley between two spurs lie the Public Gardens with the band rotunda of 1912-13 (H-056), Oamaru Creek, the inland road to Weston (H-058) and the main line climbing south-west in a shallow cutting (H-020). St Luke's with its new spire of 1913, 127 ft (H-053), stands at the west end of Itchen Street: the tallest thing in the town, seen from the whole west leg.

**South: the cape and South Hill.** The coast bends west round the cape, so the summit road looks over tussock, a cliff-top fence and the sea (MOOD 2.8). A south road leaves from the top of Severn Street over the hill, with a few houses (today, file 06: "only a small suburb at the south").

**East: a harbour.** The north mole with Holmes Wharf (1907) and its track (H-018, H-073) closes the basin, so the view from the quay is a harbour with a mid-distance, not open water. Fishing boats and yachts at moorings (H-061). The coast north of the harbour becomes a beach and a low cliff.

**Behind everything: the horizon.** A far band of ranges (today, file 06: the hinterland is a triangle of farmland between the sea, the Waitaki and the Kakanui Mountains), painted by the sky shader from one table of bearing against height, so the land does not end at the fog.

### 2.3 Landmarks, roads and areas

Generated from `target.json`. "Its place in the game" is assumed for every row: see rule 1.

<!-- generated by maps.py from target.json; edit target.json, not this -->

| # | Landmark | Game position (x, z) | Height | That it existed in 1914 | Its place in the game | Slice | Closes the view from |
|---|---|---|---|---|---|---|---|
| 1 | St Paul's Presbyterian Church | -205, -170 | 16 m | repo: H-054 (Coquet Street; no tower, tourelle with slated spire) | assumed | 3 | Turn 4, the Severn Street leg |
| 2 | North Otago Brewery | -68, -313 | 18 m | repo: H-011 (block between Ribble and Dee Streets, working until 1915) | assumed (which side of Thames Street is not in the source) | 3 | Thames Street looking north |
| 3 | St Patrick's (no main dome in 1914) | -262, -412 | 17 m | repo: H-055 (head of Usk Street; portico and two front domes 1903) | assumed | 3 | Usk Street, the back road |
| 4 | St Luke's Anglican Church (spire of 1913, 127 ft) | -181, -84 | 38.7 m | repo: H-053 (Tees and Itchen Streets); T 02 (the men of 17 Aug 1914 marched past it) | assumed (the game's Severn Street stands where Tees Street does, one street west of Thames) | 6 | the whole west leg, Thames Street north, the summit road |
| 5 | Band rotunda (octagonal, 1912-13) | -255, 5 | 7 m | repo: H-056 | assumed | 6 | the Gardens gates |
| 6 | Thames Street Bridge parapets (stone arch, 40 m wide) | -104, -97 | 1.2 m | repo: H-048 | assumed | 6 | the Itchen corner and the level crossing |
| 7 | Severn Street bridge parapets | -152, -97 | 1.2 m | repo: H-022 ('the run down Severn Street to the bridge', 1912) | assumed | 6 | the Severn Street leg |
| 8 | Railway station (1900) and platform | 78, -270 | 7 m | repo: H-004, H-015; T 05 (long gabled verandah on turned posts) | assumed | 4 | Humber Street, the quay looking north |
| 9 | Station footbridge (1908) | 98, -215 | 6.5 m | repo: H-015, H-017; T 05 (built 1908; five tracks pass under it, 1916) | assumed | 4 | Humber Street |
| 10 | Signal cabin, south end of the loop | 90, -195 | 6 m | today's research: file 05 (interlocking Dec 1907; cabin in the 1916 description) | assumed | 4 | the quay looking north |
| 11 | Goods shed | 84, -168 | 6 m | today's research: file 05 (goods shed across the line of Coquet Street, 1916) | assumed | 4 | Coquet Street east |
| 12 | Gasworks: two gasometers, retort house | 66, -186 | 12 m | repo: H-009 (two gasometers by 1878); T 05 (sidings to the gas works, 1916) | assumed (site unverified, MOOD 2.7) | 4 | Thames Street north, the quay |
| 13 | Engine shed (four roads), turntable, coal, water tank | 108, -385 | 7 m | today's research: file 05 (1916 description of the north end) | assumed | 4 | Humber Street north |
| 14 | Old woollen factory (1884) on the cliff | 128, -520 | 14 m | today's research: file 06 (just north of the town boundary, between the railway and the coast; the Spey Street mill is 1918-20 and must not be built) | assumed | 7 | the North Road, the station |
| 15 | North mole and Holmes Wharf (1907), with a track | 185, -138 | 3 m | repo: H-018, H-073 | assumed | 7 | the quay, Sumpter Wharf |
| 16 | Fishing boats and yachts at moorings | 150, -70 | 6 m | repo: H-061 | assumed | 7 | the quay, Sumpter Wharf |
| 17 | NZR goods office (the first station) | 70, 140 | 6 m | repo: H-015 (foot of Wansbeck Street); T 05 (second yard at the old station, 1916) | assumed | 10 | the quay climb |
| 18 | Homestead with shelter belt (generic) | -300, -520 | 8 m | repo: MOOD 3 (D) | assumed | 2 | the North Road |
| 19 | Homestead with shelter belt (generic) | -455, -90 | 8 m | repo: MOOD 3 (D) | assumed | 2 | the back road |

| Road | Name on a sign | From, to (x, z) | Length | Width, surface | That it existed | Its line in the game | Slice |
|---|---|---|---|---|---|---|---|
| `coquet-east` | Coquet Street | -96.5, -148 to 48, -148 (2 points) | 144 m | 12 m, macadam | repo: H-038, H-054 | assumed | 3 |
| `coquet-west` | Coquet Street | -160, -148 to -262, -148 (2 points) | 102 m | 12 m, gravel | repo: H-054 | assumed | 3 |
| `thames-north` | Thames Street | -104, -156 to -104, -430 (2 points) | 274 m | 15 m, macadam to Ribble Street, gravel beyond | repo: H-050, H-064 | assumed | 2 |
| `north-road` | North Road | -104, -430 to -168, -640 (5 points) | 222 m | 7 m, gravel | today's research: file 06 (address 'North road, Oamaru', 1917) | assumed | 2 |
| `eden` | Eden Street | -230, -214 to 48, -214 (2 points) | 278 m | 12 m, gravel | repo: H-064 | assumed (order of the cross streets from general knowledge, to check on the 1940 borough map) | 3 |
| `ribble` | Ribble Street | -230, -280 to 48, -280 (2 points) | 278 m | 12 m, gravel | repo: H-011, H-064 | assumed | 3 |
| `dee` | Dee Street | -230, -346 to 48, -346 (2 points) | 278 m | 12 m, gravel | repo: H-011 | assumed | 3 |
| `usk` | Usk Street | -250, -412 to 48, -412 (2 points) | 298 m | 12 m, gravel | repo: H-055 | assumed | 3 |
| `humber` | Humber Street | 48, -148 to 48, -420 (2 points) | 272 m | 14 m, gravel | repo: H-004, H-015 | assumed | 4 |
| `hill-road` | (back road, no name) | -250, -412 to -270, 118 (9 points) | 579 m | 6 m, earth and gravel, grass down the middle (MOOD 3) | assumed | assumed | 2 |
| `coquet-lane` | (lane, no name) | -262, -148 to -348, -152 (3 points) | 88 m | 5 m, earth | assumed | assumed | 6 |
| `inland-road` | (inland road to Weston) | -160, 118 to -560, 80 (6 points) | 409 m | 7 m, gravel | repo: H-058 (quarries inland at Weston), MOOD 2.7; T 06 (Weston 5 km) | assumed | 2 |
| `itchen-west` | Itchen Street | -159, -68 to -200, -68 (2 points) | 41 m | 12 m, gravel | repo: H-050, H-053 | assumed | 6 |
| `south-road` | (south road) | -152, 204 to -400, 356 (6 points) | 301 m | 7 m, gravel | today's research: file 06 (a small suburb at the south; South Town Belt on the way to the cemetery) | assumed | 9 |
| `station-yard-road` | (station forecourt) | 63.5, -330 to 63.5, -210 (2 points) | 120 m | 17 m, gravel | repo: H-041 (taxis at the station); T 05 (road approach to the station, 1915) | assumed | 4 |

| Area | Rectangle (x, z) | Size | That it existed | Its place in the game | Slice |
|---|---|---|---|---|---|
| North End: houses on half-filled blocks | x -230 to 34, z -445 to -160 | 264 x 285 m | today's research: file 06 (the populous north end, many big residences; a town no bigger than in 1881); R MOOD 2.5 (generic unnamed houses, H-031 colours) | assumed | 3 |
| North Town Belt | x -260 to 34, z -475 to -445 | 294 x 30 m | today's research: file 06 (named place with houses, 1881-1894; 'Town Belt, Oamaru' 1915-16) | assumed (its line was not found) | 3 |
| Station yard | x 70 to 122, z -420 to -150 | 52 x 270 m | repo: H-004, H-015; T 05 (yard description of 29 Dec 1916) | assumed | 4 |
| Public Gardens | x -310 to -200, z -50 to 70 | 110 x 120 m | repo: H-056 | assumed | 6 |
| South Hill: a few houses | x -300 to -165, z 236 to 330 | 135 x 94 m | today's research: file 06 (only a small suburb at the south); R MOOD 2.5 | assumed | 9 |
| Paddocks: pasture, stubble, rough grazing, wire fences, gorse | x -560 to -260, z -640 to 400 | 300 x 1040 m | repo: H-057, H-058, H-066, MOOD 3 | assumed | 1 |

New road in all: 3685 m (today: about 2,220 m of streets, 1,161 m of them the circuit).

### 2.4 Railway target

| Piece | Target | Mark |
|---|---|---|
| Kept as it is | Main line from (95, -178) south and west to (-196, -104), both level crossings, the harbour link and the harbour line | frozen |
| North end | The stub that turns west to (30, -198) is replaced by a straight on x 95 through the station to z -440, then a wide curve round the cliff point, out of sight behind the woollen factory | repo H-015; today 05, 06; line assumed |
| Station | Platform 120 m on the town side (x 84 to 93.6, z -330 to -210), building 60 x 12 m, forecourt, Humber Street behind | repo H-004, H-015; form: today 05 (long gabled verandah on turned posts); size assumed |
| Yard | Crossing loop and two more loops drawn (the 1916 description has a crossing loop and four); only the crossing loop carries a train | today 05; 1914 inferred |
| Footbridge | South end of the platform, over the drawn tracks (1916: five tracks pass under it) | repo H-015, H-017; today 05 |
| Signal cabin and signals | A cabin at the south end of the loop; interlocking from Dec 1907. Signals at the station only; none at the Thames Street crossing (H-014 still says gates or signals unverified there) | today 05 |
| North end of the yard | Engine shed with four roads, turntable, coal stage, water tank, a short track to the foreshore | today 05 (1916) |
| South-west end | The R30 curve and the stub to (-226, -20) are replaced by a line that climbs the creek valley in a shallow cutting and leaves behind the south spur; a farm crossing on the back road and a low bridge over the creek at about (-340, -42) | repo H-020; line assumed |
| Trains | Each timetable row gets its own make-up. Goods trains stand in the loop. Expresses each way at about 2 to 3 p.m. (H-037, pattern only) with a 4-6-2 (H-019), carriages and a van; none on Sunday | repo; carriage form needs research first |
| Troop train | Monday 17 Aug 1914 only: about 100 men, the crowd at the station, the Middle School children at the Severn Street crossing (H-043). The men march north up Thames Street past St Luke's behind a band (today, file 02). Hour of departure not found: stays a placeholder | repo H-043; today 02 |
| Not built | Rails in new streets beyond what is documented (A-018); a road bridge over the line (H-017); the Spey Street woollen mill (1918-20); the rail bridge of H-016 beside the Thames Street bridge, which this layout cannot show (section 6) | |

### 2.5 Countryside target

| Piece | Target | Mark |
|---|---|---|
| Paddocks | A table of paddocks, each with a use (pasture, stubble, crop, rough grazing, tussock) that follows the game's calendar: stooks in February, stubble February to March (H-066), gorse in flower in spring (MOOD 3). Never uniform green (AGENTS §3.2) | repo |
| Fences and gates | Post-and-wire, timber posts, a wire or five-bar gate where each paddock meets a road; gorse hedge lengths along roads | repo MOOD 3 (D), H-057 |
| Shelter belts | Macrocarpa near homesteads only, never as forest (MOOD 3, U: generic allowed) | repo |
| Homesteads | Generic: iron roof, chimney, shed, water tank. No windmill (U) | repo MOOD 3 (D) |
| Stock and traffic | Sheep in mobs with a dog and a man; a mob on the inland road on Tuesday morning for the Waiareka sale (H-065); a farm cart on the back road; a few cattle; a stone cart from Weston now and then (H-058; frequency U) | repo |
| Sound | Wind first, then sheep, a dog, a gate chain, far surf, a train across the paddocks (MOOD 3, D) | repo |
| Not built until sourced | Windmills, named farms, the cemetery, the hospital "on the hill", the showgrounds, Waitaki Boys' High School (today, file 06: all exist, none has a sourced place within reach) | |

### 2.6 Architecture: how the world grows without the cost growing

One data path, five composition rules.

```
HISTORY.md (H- rows)  ->  src/sim/townPlan.ts            one table, plain data, no three.js
MOOD.md (zones)            roads (centre line, width, surface, name, source id, status)
                           areas and lots (frontage, set-back, kind of house)
                           landmarks (model id, source id)
                           paddocks (use by season), fences, hedges, gates, belts
                           ways out (the visible reason, the stop behind it)
                                  |
          +-----------------------+---------------------------+----------------------+
          v                       v                           v                      v
   terrain.ts               colliders (Rapier,          world builders          minimap, QA
   surface and height       built-in)                   (instanced kits,        scenarios,
   under every road         derived, never typed        tiles, tiers)           blockades, lamps
```

1. **One table.** Everything new is a row in `townPlan.ts`. Surfaces, colliders, meshes, lamps (one at each cross street between Ribble Street and the Post Office, H-064), blockades (one where each street leaves the circuit), the minimap and the QA "drive here" points are derived from it. Today roads are typed three times (`ROAD_RIBBON_SPECS`, `roadBands`, `MinimapOverlay.tsx`, the last already out of date); the new table does not add a fourth. The old streets move into it last (slice 11), behind a test that the result is identical.
2. **Roads are paths, not rectangles.** `makeRailPath()` in `harbourRail.ts` already gives lines and arcs with positions by distance. The same maker serves roads, so a country road can curve, traffic can follow it by distance, and a crossing is found by projecting one path on another instead of by segment number.
3. **Ground has two densities, chosen by where the car can be.** Within 30 m of a road or an open paddock: 2 m cells, drawn from the same height function the car uses (`getRenderedGroundHeight()`), so wheels and ground agree as today. Elsewhere: 8 m cells, a sixteenth of the triangles, stitched to the fine ground along shared edges. Hills are rows in one landform table read by both; every row is zero inside the circuit. Beyond the detailed ground, pull request 92's far cells carry on to the fog.
4. **Repeated things are kits of instanced parts.** Houses (wall, roof, chimney, verandah, window, paling fence), fence posts, gates, stooks, lamp posts, sleepers: a few `InstancedMesh` per kit for the whole world, coloured per instance, cut into 80 m tiles by the existing `tileInstances()`. A district of 80 houses costs a handful of draw calls per tile in view, not 24 per building as the stone facades do. Landmarks are single merged models, two or three draw calls each. No new texture and no new shader program without taking one out: the reference views already stand at 52 programs and 106 to 119 textures against a 5% allowance, and today's second train failed its picture check at 277 textures against 275.
5. **The active set follows the car.** People, carts and stock belong to areas in the table and are alive only within about 150 m of the car (the fog hides half at 200 m); beyond that they are neither stepped nor drawn. The choice comes from the seeded sim, so a replay is identical. In the Race the 14 barricades seal the circuit as today and the new areas carry no traffic.

**The drawing budget, as it stood on `300474e`** (`tools/visual/budget-baseline.json`): Thames Street views 182,272 to 190,672 triangles against 235,000 (243,000 in rain), so about 51,000 of room; 2,990 to 3,027 draw calls against 3,400, so about 380 of room. Harbour view 111,544 against 160,000 and 1,344 calls against 1,550. The Thames Street camera stands at (-105, -26) looking north, so everything in slices 1 to 3 lies in the tightest view in the game. Three consequences:

- Limits are never raised (Gilles, 24 Dec; `docs/TECHNICAL.md` §4.1). A new reference view (north road, overlook, station, Gardens, quay north) takes the Thames Street limits, never its own higher ones.
- Draw calls are the tighter budget. The two savings §4.1 lists as "not done" become part of this plan: merging the still parts of each stone building by material (860 calls for 15,372 triangles on Thames Street today) and drawing each far figure as one mesh (about 1,300 calls). They come in slice 3, before the houses.
- Trains join the distance tiers. Today `drawBudget.ts` has no entry for them and both trains are drawn whole at any distance; an express of six vehicles would otherwise cost more than a third of the room when it crosses Thames Street.

---

## 3. Slices

Each slice is one daily pass of two or three pull requests. Every pull request: `tests/circuitFrozen.test.mjs` green (slice 1 writes it), same-camera before and after pictures, `renderBreakdown()` before and after by kind of object, the `MOOD.md` zone lines it serves named, `HISTORY.md` first for any new fact. "Cost" is the estimated addition in the worst reference view; "Blender / Meshy" says what cannot be done in a cloud session, with the fallback that keeps the slice from waiting.

### Slice 1. See past the fence (finishes pull request 92)

- **Adds:** the land beyond the fence, correct this time; the horizon; the paperwork that lets later slices use today's research.
- **Pull requests:**
  - 1a. Pull request 92 with its four review faults fixed: far ground meets the detailed ground (no drop); the country roads start at the street ends; the boundary fence gets a gate at each road and an opening at each of the two places the railway passes; houses sit on the ground and roofs have an underside. Then merge.
  - 1b. The horizon: one table of bearing against height (ranges inland and to the south-west, a low coast to the north-east), painted in the existing sky shader with the haze colour of `lightingTable.ts`. And `tests/circuitFrozen.test.mjs`: a fingerprint of the circuit points and checkpoints, the nine streets' rectangles and surfaces, the ten block colliders, the 14 barricades, both crossings, the start grid, and the ground height every 2 m along the circuit and 9 m either side.
  - 1c. Documents only: today's seven research files filed as `H-` rows with the status each gives itself (the 1916 yard description is "verified for 1916, inferred for 1914"); `MOOD.md` 2.4, 2.7 and 3 updated; `python3 tools/build_history_sources.py` rerun; the station signpost of C-026 as one fingerboard at the Thames and Coquet corner.
- **Files:** `src/sim/countryside.ts`, `boundaryFence.ts`, `outdoorSky.ts`, `tests/countryside.test.mjs`, `tests/circuitFrozen.test.mjs`, `HISTORY.md`, `MOOD.md`.
- **Cost:** about 9,000 triangles in the Thames north views (measured by pull request 92), no texture, no program; the horizon adds no triangle and no draw call.
- **Tests:** far ground within 0.05 m of the detailed ground along the whole seam; each country road begins within 0.5 m of its street end; no fence post within 1.6 m of a track centre; house corners within 0.05 m of the ground; the frozen-circuit fingerprint.
- **Blender / Meshy:** nothing.

### Slice 2. Drive out and come back

- **Adds:** the first roads that leave the town. Out by Thames Street and the North Road, round by the back road on the hill face, home by the inland road and Wansbeck Street: about 1,630 m of new road (`thames-north`, `north-road`, `hill-road`, `inland-road` in the table, and the western 146 m of Usk Street as a plain gravel road to join them; its houses come in slice 3), a loop with a high view over the town. Two ways out that end on a mob of sheep past a crest.
- **Pull requests:**
  - 2a. No change to the world: `townPlan.ts` and the shared path maker; the stop line, Rapier's walls, the minimap, the edge scenario and the tussock scatter read their limits from one place. The world must come out identical (frozen test, and the reference pictures within the usual 0.02%).
  - 2b. Ground: the landform table (the west hill and its two spurs, zero inside the circuit), fine ground along the new roads and coarse ground elsewhere, the far cells moved out round the new hull.
  - 2c. The roads themselves with verges, wire fences as solid things (posts and wires as one thin collider per run, derived from the table), gates, gorse, two homesteads behind shelter belts, the two ways out, and the active-set rule. The north and Wansbeck barricades stay for the Race.
- **Files:** `src/sim/townPlan.ts`, `src/sim/paths.ts` (from `harbourRail.ts`), `terrain.ts` (landforms, path roads, `WORLD_EDGE` to x -560, z -640), `countryside.ts`, `src/sim/worldGates.ts`, `render/drawBudget.ts` (ground densities), `contacts/rapierWorld.ts`, `MinimapOverlay.tsx`, `oamaruTraffic.ts` (active set, the mob), `src/qa/scenarios/index.ts`.
- **Cost:** about 20,000 triangles and 30 draw calls in the new north-road and overlook views (fine ground about 12,000, fences and gates about 5,000, the rest); about 6,000 triangles more in the Thames north views. The overlook is the dearest view the game will have (the whole town below it): it is measured first, and if it passes 3,400 calls the two savings of slice 3 move up into this slice.
- **Tests:** `tests/worldPlan.test.mjs`: every road is continuous; no road crosses a collider; every road end is a junction, a way out or a return; every way out has its visible reason and a stop no more than 40 m behind it; no fence crosses a road without a gate; drawn ground equals `getRenderedGroundHeight()` within 1 mm wherever the car can be; coarse ground only where it cannot. Smoke: drive the loop from the memorial and back to Wansbeck Street on real input in `stepSim` chunks, never off the road surface, no wall contact. New reference views `north-road-1000` and `overlook-1500`.
- **Blender / Meshy:** nothing. The mob uses the paddock ewe of C-145; the drover is an existing walker.

### Slice 3. The North End

- **Adds:** the town past the memorial: Coquet Street east and west, Eden, Ribble, Dee and Usk Streets, about 80 generic houses on half-filled blocks with gardens, paling fences and garden trees, the brewery with its chimney, St Paul's beyond Turn 4, St Patrick's at the head of Usk Street, the town belt. Lamps and young planes as far as Ribble Street.
- **Pull requests:**
  - 3a. Room first: the still parts of each stone building merged by material, and each far figure drawn as one mesh (`docs/TECHNICAL.md` §4.1 "not done"). No look change; the same-camera check proves it.
  - 3b. The house kit and the streets: lots from the table, houses, fences, trees, footpaths, lamps and plane trees by rule.
  - 3c. The three landmarks as code-built massing first (nave, tourelle and slated spire; portico and two small domes, no main dome; brewery sheds and chimney), each mounted through `mountModel()` so a Blender model replaces it later.
- **Files:** `src/sim/houseKit.ts`, `townPlan.ts`, `oamaruWorld.ts` (calls only), `render/drawBudget.ts`, `shopfrontPlan.ts` untouched, `historicalBuildings.ts` (three plaques), `tools/assets/specs/` (three specs).
- **Cost:** about 14,000 triangles and 60 draw calls in the Thames north views (houses about 90 triangles each, landmarks 1,500 to 2,500 each, streets merged per tile). Pull request 3a should give back several hundred calls first; if it gives back fewer than 150, 3b ships with every second block empty.
- **Tests:** `tests/townPlanSources.test.mjs`: every name on a sign has an `H-` row that is verified, no name twice, an unnamed thing carries a plain trade sign or none (MOOD §0 rule 2). No house on a road, a track or another house; every lot fronts a street. Lamps only between Ribble Street and the Post Office.
- **Blender / Meshy:** Blender for the final St Paul's, St Patrick's and brewery (rigid models, on the Mac run; cloud sessions cannot install `bpy`). Not needed for the slice to land. Meshy: nothing (buildings do not go that route).

### Slice 4. Humber Street and the station

- **Adds:** a place for trains to come from and stand in. Humber Street, the forecourt, the station and platform, footbridge, signal cabin, goods shed, gasworks, the yard loops, engine shed, turntable, coal and water; the main line straight through and on north round the point. Cabs and taxis at train times (H-041).
- **Pull requests:**
  - 4a. No change to the trains: crossings found by projection on the path and for a road of any direction; `isNearRailway` and the rail bump from the paths; a make-up per timetable row; day kinds read from the calendar (weekday, Saturday, Sunday, holiday, war day). The nine tests of `tests/railway.test.mjs` pass unchanged.
  - 4b. The new north line, loops and station buildings; a goods train now waits in the loop for its hour; the two tree rows stop being the trains' hiding place.
  - 4c. Station life by the clock: cabs, taxis, porters and a burst of walkers into Coquet Street after each arrival; trains added to the distance tiers.
- **Files:** `railway.ts`, `harbourRail.ts` / `paths.ts`, `src/sim/station.ts`, `src/sim/stationModel.ts`, `oamaruWorld.ts` (calls), `render/drawBudget.ts`, `tests/railway.test.mjs` (only the rule on where the ends leave), `tools/visual/trainshots.mjs` (main-line and station views: none exists today).
- **Cost:** about 14,000 triangles and 45 draw calls in a new `station-1430` view; about 3,000 in the harbour view looking north. Track is instanced in 90 m stretches as today.
- **Tests:** `tests/station.test.mjs`: platform edge 0.2 to 0.35 m clear of the widest vehicle; loop centres at least 4.2 m apart; the footbridge clears the tallest vehicle by 0.5 m; a train stands 60 to 120 s; nothing on Sunday; both crossings close and open with the same timings as before.
- **Blender / Meshy:** Blender for the station building, footbridge, cabin, gasometers and engine shed as rigid models like the wagons; code-built massing first.

### Slice 5. Passenger trains and War Day

- **Adds:** the nine timetable rows that never run today: the expresses, the Timaru, Palmerston and branch trains. The troop train of 17 Aug 1914 with its send-off, the march up Thames Street and the children at the Severn Street crossing.
- **Pull requests:** 5a research filed first: what an NZR carriage and van of 1914 looked like (nothing in the repo). 5b the engine, tender, carriage and van as models; the expresses running. 5c the war-day row, the crowd, the march (needs `src/sim/raceDays.ts`, which `RACE_DAYS.md` specifies and nobody has built).
- **Files:** `tools/assets/specs/` (four specs), `railStock.ts`, `src/sim/railConsists.ts`, `railway.ts` (timetable rows only), `src/sim/raceDays.ts`, `oamaruTraffic.ts` (crowd and march).
- **Cost:** an express is the dearest single thing in the plan: at most 19,000 triangles near (engine and tender 7,000, four carriages of 2,500, van 2,000) and at most 8,000 past 45 m, enforced by a test on the models.
- **Tests:** `tests/railStock.test.mjs` extended to every make-up; `tests/troopTrain.test.mjs`: it runs on the war day and on no other.
- **Blender / Meshy:** Blender is required (four rigid models). This slice moves to whichever day a session with `bpy` exists; nothing after it waits on it.

### Slice 6. The Gardens, the creek, St Luke's and the line up the valley

- **Adds:** Itchen Street carried west to the Gardens gates; the Gardens with the rotunda and paths for walkers; the creek from the valley through the Gardens to Thames Street; stone parapets where Severn Street and Thames Street cross it; St Luke's and its spire; the main line re-laid up the valley with a cutting, a farm crossing and a low bridge.
- **Pull requests:** 6a St Luke's, Itchen Street west, the Gardens. 6b the creek and the two sets of parapets. 6c the south-west line.
- **Files:** `townPlan.ts`, `src/sim/gardens.ts`, `terrain.ts` (creek bed in the landform table), `waterSurface.ts` (second sheet, same material), `railway.ts` (segments 5 and 6), `historicalBuildings.ts`.
- **Cost:** about 9,000 triangles and 25 draw calls in a new `gardens-1100` view; St Luke's about 3,000.
- **Tests:** the frozen-circuit fingerprint is the main one here, because the Severn Street parapets stand beside the circuit's west leg: they go outside the footpath, the road surface, width and height are untouched, and Arthur's lap time must not move. If it does, the Severn parapets are left out.
- **Blender / Meshy:** Blender for St Luke's and the rotunda; massing first.

### Slice 7. A coast that bends

- **Adds:** `src/sim/coastline.ts`: the coast as a line, read by the terrain, the water and the plunge rule instead of "x over 107". Sea south of the cape behind a cliff-top fence; a beach and low cliff north of the harbour with the old woollen factory; the north mole and Holmes Wharf with its track; fishing boats and yachts at moorings.
- **Pull requests:** 7a the coast line with no change to the world (identical output, frozen test). 7b the south: cliffs, fence, sea. 7c the north shore, mole, boats.
- **Files:** `coastline.ts`, `terrain.ts:778` and the seawall spans, `waterSurface.ts`, `harbourPlunge.ts` (water test only), `oamaruWorld.ts`.
- **Cost:** about 6,000 triangles and 30 draw calls in the harbour view (room there: about 48,000 and 200).
- **Tests:** `tests/harbourPlunge.test.mjs` unchanged and green; a car driven at the cliff-top fence stops at the fence; the seawall along the quay is where it was.
- **Blender / Meshy:** Blender for two boat models, or Meshy from two Flow stills if the Mac session has credits to spare (rigid, small).

### Slice 8. Life in the paddocks

- **Adds:** paddock use by season, stooks in February, gorse in flower in spring; the Tuesday mob on the inland road; a farm cart on the back road; cattle; smoke from homestead chimneys on the same wind as the town's (C-113); the countryside's sounds. This is G-04 and C-112.
- **Files:** `countryside.ts`, `climate.ts` (read only), `oamaruTraffic.ts`, `audio.ts` / `openAirSounds.ts`.
- **Cost:** stooks about 5,000 triangles in February only (instanced); stock inside the existing tiers.
- **Blender / Meshy:** Meshy for one cow by the route of the horse (`organic_quadruped.py`).

### Slices 9 to 11, in short

- **9. South Hill:** the south road over the hill, a dozen houses, a row of trees for the South Town Belt, a gate over the crest.
- **10. The quay yard (needs Gilles's go, section 6):** rails on down the seaward edge of the quay road to the foot of Wansbeck Street, the goods office that was the first station (H-015), a siding to the breakwater (today, file 05, 1916). It lays flush rails along 130 m of the circuit's quay leg.
- **11. The old town into the table:** the nine old streets, ten blocks, 14 barricades and the lamp rows become rows of `townPlan.ts`; `roadBands` and the typed minimap go. Identical output or it does not merge. This is the "data-first town" that the Schedule in `ISSUES.md` says needs its own decision.

---

## 4. The order, and why

| Order | Slice | Why here | Waits on |
|---|---|---|---|
| 1 | See past the fence | The largest change in what the eye sees for the least work: it is nine tenths built, costs 9,000 triangles and removes causes 3, 4 and 5 of section 1.3 from every view at once | nothing |
| 2 | Drive out and come back | Removes causes 1 and 2: the fence stops being the edge, and the player gets somewhere to go and a view to go for. Also lays the table and the ground rules everything later uses | slice 1 |
| 3 | The North End | Removes cause 6 where the real town grew, in the view the game shows most (Thames Street north) | slice 2; the licence of section 6 before a street name goes on a sign |
| 4 | The station | Removes cause 8 and gives Coquet and Humber Streets somewhere to lead | slice 3 for Coquet Street east |
| 6 | Gardens, creek, St Luke's | The west side and the tallest landmark | slice 2 |
| 7 | The coast | Removes cause 7 | nothing after slice 2a; can move earlier |
| 5 | Passenger trains, War Day | Needs Blender and carriage research; takes the first day both exist | slice 4 |
| 8 | Paddock life | Mood, once there are paddocks to fill | slice 2 |
| 9 to 11 | South Hill, quay yard, old town into the table | | 10 needs a go |

Slice 1 is first because it is the one that most reduces the boxed-in feeling per hour of work: it is drawing only, it is already written, and it changes the picture at every edge of the circuit. Slice 2 is the one that changes how the game plays.

A pace that fits the 09:16 pass: slices 1, 2 and 3 on three consecutive passes, each with its own playtest of the day before; then one slice every second pass, so the pass keeps room for fixes.

---

## 5. What must not change

1. **The race circuit:** its six points and checkpoints, 1,161 m, the start arch at x -56 and the grid, the nine streets' rectangles, widths, surfaces, kerbs and footpaths, the ten blocks and their colliders, the ground height along the circuit and 9 m either side. Held by `tests/circuitFrozen.test.mjs` from slice 1 on.
2. **The Race itself:** in the Race the 14 barricades seal the same loop; no new road is open, no new traffic runs. The bigger world is for Free drive, Pre-Race and Arthur's lesson.
3. **Both level crossings,** `crossingHoldSpeed()` and its timings, and the trains' frequency in every mode (A-023: nothing invented for drama).
4. **Every `TOUCHES.md` trigger and where it happens:** the brewery casks and Constable Finch on Thames Street north, the piper on Harbour Street, the kiwi, all "Drive here" plaques.
5. **The drawing limits** in `tools/visual/budget-baseline.json`, the software-GL fallback and the touch controls.
6. **`HISTORY.md`'s prohibitions:** no trams (H-001), no electric street lamps or power lines (H-003), no licensed bars (H-010), no road bridge over the railway (H-017), no proper name that is not verified, wire fences not walls, no town-wide bloom.
7. **Thames Street's width.** It is 15 m against about 40 m in H-049; widening it moves buildings and waits for Gilles (A-031). Thames Street north is built at 15 m to match.

---

## 6. Decisions and open points

**Yours, Gilles, before slice 3 puts a real street name on a sign.** `HISTORY.md` allows a licence only with your approval and an `L-` entry. The entry this plan needs: "The town beyond the 1914 circuit is a staged plan: real streets and landmarks in their real order along each road, at about a third of their real spacing; no distance in it is a claim of fact." Without it, slices 1 and 2 are unaffected and slice 3 uses plain signs and no street names.

**Defaults this plan follows unless you say otherwise:**
- Slice 10 (rails down the quay leg) is not built without your go, because it changes the surface of the circuit.
- The Severn Street bridge parapets (slice 6) are built only if the frozen-circuit test stays green.
- No install or republish is part of this plan.

**What this layout cannot show.** H-016 puts a low rail bridge over the creek beside the Thames Street road bridge. In the game the line crosses Thames Street 7 m north of where the creek can run, and east of Thames Street the stone blocks leave no room for a creek at all. So the creek is shown west of Thames Street only (the real bridge is 40 m wide, so only parapets show from the street), and the rail bridge appears up the valley instead. Reading the survey plan (Kotuia item 57941092, T-002) may change this; it does not block slices 1 to 5.

**Not checked.** No survey plan has been read, so every position is assumed. The order of Eden, Ribble, Dee and Usk Streets going north is from general knowledge, to be checked on the 1940 borough map (National Library record 32182104). The 1916 yard description was read through an index, not the file. The drawing costs are estimates. Which side of Thames Street the brewery stood on is not in H-011.

**Sources that disagree.** H-017 calls a Severn Street level crossing unverified for 1914; H-043 names "the Severn Street railway crossing" on 17 Aug 1914; today's research adds an application for a crossing keeper at Severn Street in 1889. The game follows H-043. H-017 should be updated in slice 1c.

---

## 7. How this plan was made

- Three helpers, each blind to the others and to any conclusion, read the code and the documents in full and wrote the three files in `evidence/`: the world's coordinates with file and line, the railway as built with its gaps, and every geography fact in the repo's documents with its ID and status.
- The edges were looked at in the town-edges thread's same-camera pictures of `main`.
- Today's research was read at the end (files 02, 05, 06) and cited by file number.
- The two maps are drawn by `maps.py` from `evidence/world-now.json` and `target.json`, so a changed number redraws them.
