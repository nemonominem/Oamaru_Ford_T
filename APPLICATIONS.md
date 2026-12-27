# APPLICATIONS.md - How the game uses the historical findings

> **Source of truth:** this file in the AI Studio workspace. Copies on GitHub or in a local clone are read-only mirrors: never edit them. Maintained by Claude; decisions of type Licence or Deferred are Gilles's.

Findings live in HISTORY.md (facts, status and sources only). This file records what the game does with them. The game is a 1914 Oamaru with one declared fantasy: the **Oamaru Motor Carnival** (a race on closed streets, with comic entrants; HISTORY.md L-001). Everything outside that frame follows the findings.

Decision types: **Adopt** (depict as fact; only verified findings), **Adapt** (true in spirit, stylised for play), **Licence** (declared fantasy; needs Gilles's approval and an L- entry in HISTORY.md), **Deferred** (decision parked by Gilles), **Available** (an idea kept for later: nothing is built until it becomes one of the other types), **Reject** (finding noted, not used, or the game must not show it).

Rules for Gemini: build only what an Adopt, Adapt or approved Licence entry says, through the issue it names. A finding without an application is not yet a game requirement. If code or TOUCHES.md contradicts an entry here, this file wins (HISTORY.md outranks both on facts).

Sections follow the same 11 domains as HISTORY.md. A- IDs are never renumbered.

## 1. Town plan and streets

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-025 | H-038 | Adopt | Troopers' Memorial stands mid-Thames St at its photographed position; traffic and racers pass on either side; solid collider. In Race mode it is a natural chicane and a spectator point (built 24 Dec at the north end of the street, H-038; spectators not yet) | C-065 |
| A-031 | H-048, H-049 | Adopt (Gilles, 26 Dec 2026: "Yes, the true 40 m") | Thames Street stands 40.2 m from front to front, 33.2 m from kerb to kerb, from one table (`src/sim/thamesStreet.ts`) that every edge, front, lamp, tree and cart is measured from; its middle line and the Race's route did not move. Seven carts stand at the kerbs as on the photograph of about 1881 (REF-039, `src/sim/standingCarts.ts`; which cart before which door is made up). In the Race the course is roped off to the width it had (`src/sim/raceCourse.ts`): **a guess**, no source found says how a crowd was held back at a motor event of about 1914, and none was held in the streets (H-021). The stone bridge over the creek belongs with the railway creek bridge | C-200 (bridge part: C-026) |
| A-032 | H-050 | Adapt (proposed by Claude 10 Dec 2026; goes ahead unless Gilles objects) | Traffic and crowd density by zone outside the Race: Thames Street and the station busiest; Tyne, Harbour and Itchen Streets quieter, mostly drays and stores | C-066 part 2 |

## 2. Harbour

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-028 | H-045 | Adapt (proposed by Claude 9 Dec 2026; goes ahead unless Gilles objects) | The Cape Wanbrow summit destination becomes the harbour signal station: a small timber signal hut, a flag shed and a tall flagstaff with signal flags; no stone pavilion, shelter or lighthouse. Player-visible names (plaque, minimap, errand, milestone, passenger drop-off) become Cape Wanbrow Signal Station; the view and the climb stay | C-081 (with U-034) |
| A-029 | H-046 | Reject (unverified name) | No ship named Oamaru: the wharf steamer and the Royal Mail errand use unnamed wording (the Union Company steamer, the coastal steamer) and no name on the hull, until a named 1914 steamer calling at Oamaru is verified | C-080 |
| A-045 | H-099 | Adapt (picture accepted by Gilles, 26 Dec 2026) | Captain Pike's dress: soft peaked cap with a badge, double-breasted jacket with metal buttons, white collar and tie, no belt. He is invented and keeps his white beard | C-173 |
| A-056 | H-114, H-115, H-116, H-118 | Adapt (Gilles, 26 Dec: rebuild; breakwater C-190, mole and Holmes Wharf C-191, shoreline C-192) | Seen from the quay, the wharf and the cape: a rough gravel and stone edge in place of the smooth pale promenade; the north mole with Holmes Wharf; the breakwater longer, in grey concrete, parallel to the shore, with its lattice light tower. The harbour in the game is about a third of the real size, so lengths are scaled, the order along the shore is kept | C-183 |
| A-057 | H-117, H-119, H-121 | Available | Normanby, Cross and Macandrew Wharves as plain concrete blocks by the breakwater; the lighthouse, a weatherboard house with a lamp window flashing white every 14 seconds at night; the dredge Progress and small boats at moorings (MOOD.md G-14) | none yet |
| A-058 | H-120, H-122 | Available | The night watchman or a wharf hand tells of the boat that landed two silent men from the Terra Nova; old people recall the surf boats and the storm of 1868 | none yet |

## 3. Railway and tramways

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-013 | H-001, H-002 | Reject | No passenger tram, street rails or catenary | C-001 (verified) |
| A-015 | H-004, H-015 | Adopt | Humber Street through station (1900) north of the precinct; old station at the foot of Wansbeck St as the goods office; station footbridge only | C-026 |
| A-016 | H-005, H-006, H-018 | Adopt (partial) | One siding to the wharves; breakwater line shown only where documented (domains 2 and 3) | C-026 |
| A-017 | H-007 | Adopt | All track at 1.067 m gauge | C-003 (verified) |
| A-018 | H-008, H-017 | Reject (no evidence) | No rails along Humber, Harbour or waterfront streets beyond documented track; no road overbridge | C-026 |
| A-019 | H-014, H-016 | Adopt | Level crossing at lower Thames St / Itchen St with a keeper; low rail bridge over Oamaru Creek | C-026 |
| A-020 | H-019, H-020, H-080, H-081, H-082 | Adapt | Harbour shunter: an F class 0-6-0 saddle tank built to the class's verified dimensions (tools/assets/specs/loco-nzr-f-1914.json), plain black, no number, no lining or polished brass (1914 livery unverified), hauling three L class high-side wagons with wool bales (roped, unsheeted), grain sacks and coal (wagon-nzr-l-*-1914.json); timber left a weathered neutral (colour unverified). No insulated meat wagon until its 1914 form is verified. Main line: 4-6-2 express in A/Q style; no engine numbers; branch lines named only in dialogue (domains 3 and 9) | C-026, U-060 |
| A-023 | H-037 | Adapt (decided by Gilles, 6 Dec 2026) | Trains keep the historical frequency in every mode. With the game day compressed, a scheduled movement passes the Thames St crossing every few game-minutes at the timetable's relative density: weekday busier in the afternoon, Saturday lighter, Sunday none. Race mode: the carnival does not stop the railway; a train occasionally takes precedence, the keeper closes the crossing and racers must wait or lose time (a race hazard). No train spawns more often than the timetable allows, and nothing is invented for drama. The schedule comes from one timetable data table (time, direction, train type, days), not random timers | C-026 part 2 |

## 4. Civic and commercial buildings

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-022 | H-012, H-013, building register | Adopt | Only V names on signs; Bank of New Zealand, National Bank, Bank of NSW; plain trade signs otherwise | C-007, C-008, C-009 |
| A-030 | H-044 | Adopt | Star & Garter: a working hotel without a liquor licence in 1914, on the Itchen St frontage, mid-block beside Flett's bookshop building, facade facing Itchen St; no Thames St corner and no Thames-facing balcony | C-082 (with C-072) |

## 5. Lighting and night

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-012 | H-033 | Adopt | At night the Opera House windows glow electric-white; every other window and lamp is warm gas light | C-064 |
| A-014 | H-003, H-009, H-033 | Adopt | Gas street lamps; telegraph and telephone poles only; the Opera House the one electric-lit building | C-002 (verified), C-064 |
| A-052 | H-109, H-110, H-111 | Adopt | Two road repairs, in Harbour Street and Thames Street: a heap of road gravel 18 inches high with a shovel in it, a plain timber trestle and a hurricane lantern with clear glass, burning from dusk to dawn only, with a faint pool of light, and out once knocked over. The trestle's form is assumed. Red glass is one word in `roadRepair.ts` (`GLASS_COLOUR`) if a source for Oamaru turns up or Gilles prefers it | C-177 |
| A-053 | H-110 | Unsourced (kept for now, 26 Dec 2026) | The red and white rails of the Race barricades: no source found for painted barriers in New Zealand in 1914. They stand only in the Race (L-001) and stay as they are until a source or a decision | C-177 |

## 6. Industry and edges

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-054 | H-112 | Available | Small ponds in the far paddocks, in hollows and on flat ridge tops: full in winter and spring, shrunk to a rim of mud or dry in late summer; stock and ducks at them. They may be shown as part of the 1914 land; never name a pond or give its place as documented | C-157 |
| A-055 | H-113 | Available | The rain-makers of 1907, still a joke in 1914: a farmer or Arthur recalling the bombs that brought no rain, when it is dry, and the rain that came once they had given up | none yet |

## 7. Materials, colour and weathering

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-010 | H-031 | Adopt | Colours: pale whitestone, cream and fawn render, dark red and green joinery, bare or red-oxide iron roofs | C-060 |
| A-026 | H-039, H-040, H-041, H-010 | Adopt | Streetscape follows the photographs: pale unsealed road with ruts and dust, kerb and channel, continuous verandas with fascia signs using only 1909-1914 business names from HISTORY.md, timber phone poles with crossarms and no power lines, kerb gas lamps, few or no street trees, traffic mostly horse with cars mostly around the station; no bar or beer signage anywhere | C-066 |
| A-038 | H-068, H-088, H-089, H-090, H-091, H-057 | Adapt | Trees by the record, one table (`src/sim/vegetation.ts`): guarded young planes in Thames Street only, bare in winter; two of the three fenced plots on the Cape (pines, cypresses, broadleaves, H-088), the second a quarter of its size, where it keeps the villas of the hill out of Thames Street's view; a railed bank of native shrubs at Itchen Street (H-090); cabbage trees with the borough's plantings (H-089); no tree in Harbour Street or any other street. The two lines stand in the roadway as photographed, 4.8 m from the kerb (the distance is a guess). Assumed: where the plots lie, that the kinds planted in 1895 are the Cape's (the report names no place), the heights, the leaf dates, the white rail and which shrubs. Thames Street's trees, their guards and their shade are there from 27 June 1914 on (`THAMES_STREET_PLANTED_DAY`; Gilles, 25 Dec 2026: "Only from June 1914"), so the street is bare of trees on the opening date, 14 February; one planting day for the whole avenue is assumed (H-068) | U-069, C-200 |

## 8. People and street life

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-007 | H-026, H-027, H-028 | Adopt | Weekly rhythm: Saturday-night peak (shops lit and open to 10 p.m., promenading crowds, a band in Thames Street); quiet half-holiday afternoon and quiet Sunday | C-057 |
| A-008 | H-030 | Adopt | Traffic mix: many bicycles (men and women), carts, drays, horse cabs; few cars | C-058 |
| A-009 | H-029, H-032 | Adopt | Soundscape: hooves on macadam, iron tyres on cobbles, bicycle bells, dogs, band music; night-soil cart after dark | C-059 |
| A-011 | H-029, H-036 | Adopt (gameplay touches Adapt) | Dust and manure: dust clouds behind wheels on dry macadam in summer (it is mostly dried manure); manure dropped by horses on the road; a sweeper with pan and broom by day; a water cart damping the dust in summer (driving behind it leaves wet ruts); mud and ruts in winter. Adapt: dusting pedestrians lowers the Courtesy score and draws remarks; passengers complain of dust | C-063 |
| A-027 | H-042, H-043, H-026, H-037 | Adapt (requested by Gilles, 6 Dec 2026) | The player chooses the race day (7 real dates, RACE_DAYS.md) and the time of day (Sunrise, Day, Sunset, Night); every effect reads one RaceDay data table. War Day = Mon 17 Aug 1914 troop-train day as recorded, no licence needed; the 5 Aug declaration evening is parked as a later day. Spring days use 1913 dates (before the war) | U-036 |
| A-046 | H-100, H-101 | Adopt | Piper Angus wears the band's dress of January 1914 (cap, dark doublet, tartan kilt, long white sporran, spats, the long plaid as a loose piece of cloth, in cold or bad weather; the band wore it in January, he leaves it off on a warm day: design). Still to use: the whole band, with its drum major, marching on a Saturday night (H-026); talk of the third place at Auckland in January 1914 in people's lines. The tartan of 1914 is not settled: do not name it in the game | C-182 |

## 9. Vehicles and the Ford T

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-003 | H-024 | Deferred (Gilles, 6 Dec 2026: the car already feels fast; decide later) | Race only: about 40 mph flat out on straights; Free drive keeps town speeds | C-055 |
| A-005 | H-034 | Adopt | Radiator water: boiling turns water to steam that escapes; the level drops faster on hot days, crawling in traffic, and lugging uphill in High; low water raises temperature further and costs power; refill at the standpipe, a horse trough or a tap with a can; steam at the radiator cap warns of boiling | C-061 |
| A-006 | H-035 | Adopt | Gravity fuel: with a low tank the engine starves on steep climbs; Arthur's tip: turn round and climb in reverse | C-062 |
| A-024 | H-025 | Adopt | No overhead-valve speed heads or later speed parts on the 1914 car; a stripped, lightened car is period-correct for carnival entrants | existing (keep) |
| A-036 | H-084, H-011 | Adapt | Four carts on the street, one row each in `src/sim/cartKinds.ts`: milk float (low floor, cranked axle, two tapped churns, driver standing), baker's cart (shut box, basket on the railed roof, driver on top), grain dray (blue with red wheels, shallow sides) and the North Otago Brewery's dray (casks on end behind iron rails). Inferred, not documented for Oamaru: every colour, the low float rather than a high spring cart, tinned churns, the brewery's painted name board. Signs name a trade only (NEW MILK, BAKER, BREAD), except the brewery, which is H-011 | C-140 |
| A-037 | H-087, H-084 | Adapt | Four carters, one row each in `src/sim/people/carters.ts`: milkman on his feet in a white apron, baker's man in bowler and white apron, old grain carrier in a felt hat with his forearms on his thighs, stout brewery drayman in a leather apron with both reins in his left hand. Their dress by trade is inferred, not documented for Oamaru; nobody is given a name | U-068 |
| A-039 | H-092 | Adapt (chosen by Gilles, 25 Dec 2026) | A second vehicle to drive, big enough for everybody: Searle's small town bus, built from the photograph (open sides, canvas top, boards with stops and fares). Estimated, not documented: sizes, the number and arrangement of seats, colours; that it ran in 1914 rests on the description in the record | U-077 |
| A-040 | H-093 | Available | Searle's as a motor garage and hire office with its painted window; a Commer lorry in the traffic. Check first where he was in 1914 | none yet |
| A-041 | H-094 | Available | A conductor with peaked cap and cash bag who calls the stops. The real one dates from 1916, so in 1914 it would be a licence for Gilles to approve | none yet |
| A-042 | H-095 | Available | A clever local mechanic as a character or an errand. The petrol-tin submarine dates from April 1915 and the Waitaki River, so in 1914 or in the harbour it would be a licence for Gilles to approve | none yet |
| A-043 | H-096, H-098 | Available | An open motor lorry with benches on a picnic outing; talk of motor against horse drag at the same price; bus and lorry fares in passengers' lines | none yet |
| A-044 | H-097 | Available | A Ford delivery van as another vehicle or in the traffic. Never a Ford TT truck | none yet |
| A-059 | H-123, H-124 | Available | A Triumph motor cycle on its stand at the kerb by the Post Office, its rider astride with folded arms, soft felt hat, collar and tie. Rider and owner are unknown: never give the photographed man a name. Its colours come from other Triumphs (silver-grey tank, green panels), not from the photograph | none yet |
| A-060 | H-124 | Adopt | Dress for other motorists: round flat cap and heavy dark coat for a hired driver, soft felt hat and collar for a motor cyclist, a wide dark hat for a woman passenger. Goggles are not the rule in town. Done: a hat on everybody in a vehicle, no goggles. Still free: the heavy dark coat, and the dress of a motor cyclist | U-087 |
| A-047 | H-102, H-087 | Adopt | Arthur's dress (look accepted by Gilles, 25 Dec 2026): plain dark bib-and-brace overalls over a collarless shirt, flat cap, laced boots; no brass, pale stitching or tool pocket. The navy colour is an assumption. For other garage men: rolled sleeves, or a dark buttoned work jacket and trousers | U-085 (fixed-unverified) |

## 10. Motor competition and law

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-001 | H-021, H-022, H-023 | Licence (approved by Gilles, 6 Dec 2026; HISTORY.md L-001) | The Race is the "Oamaru Motor Carnival": council-permitted closed streets, closure notices on posts, constables at the barricades, bunting; the comic entrants (horse, sheep, dog, goose, cat) are part of the carnival joke | C-054 |
| A-002 | H-021, H-023 | Adopt | An authentic event: a timed hill climb, one car at a time, stopwatch timekeepers and flags (Cape Wanbrow road) | C-056 |
| A-004 | H-022 | Adopt | Free drive: town by-law feel; the constable warns of "furious driving" and cornering speed | existing (keep) |
| A-051 | H-108 | Adapt (Gilles said yes, 26 Dec 2026) | A ridden horse in the Race: a farmer up on Barnaby, with bridle, saddle and, under it, a black cloth with a white number, as at Gisborne in 1911. That Oamaru had such cloths is not known, and the number, 7, is invented | C-172 |

## 11. Licensing and humour (dry town)

| ID | Findings | Decision | Application | Issues |
|---|---|---|---|---|
| A-021 | H-010, H-011 | Adopt | Dry town: no licensed bars; sly grog and drinkers taking the train out of town as humour; the North Otago Brewery dray hauls out of town, never to local hotels (domains 6 and 11) | C-006 (verified) |
| A-049 | H-105, H-106, H-010 | Adopt | A driver under a prohibition order: his guilty explanations, Constable Finch's interest in him, talk of the train and of Kurow, where a hotel still sold drink. He is invented: never name Greer or Collett in the game. No sale and no drinking place on screen in Oamaru | U-078 |
| A-050 | H-107 | Adopt | Miss Upperlip, a strict Presbyterian with the white ribbon bow over the heart. The badge may be shown; a meeting or a hall of the Oamaru union in 1914 is not sourced, so do not name one. Also for the temperance hall of C-106 | U-078, C-106 |
| A-033 | none (11 Dec peer review found no source) | Reject | The kiwi grudge has no gunfire and no Māori weapons: armed townsfolk shooting at and throwing carved lances at a motorist is not plausible for 1914 Oamaru and caricatures Māori. The grudge stays as shouting passers-by and Constable Finch taking the car's number (Gilles scheduled the fix, 13 Dec) | C-089 |
| A-034 | none (late-1930s NZ toy) | Licence (approved by Gilles, 15 Dec 2026; HISTORY.md L-002) | One tiny unnamed wooden pull-toy bee with spinning wings among the ambient insects, seen only when zoomed in; no brand name, logo or exact livery | C-104 |
| A-035 | none (modern trope) | Licence (approved by Gilles, 15 Dec 2026; HISTORY.md L-003) | Rare flying-piper gag: a hard hit launches Angus, kilt up, under a TV-style censor mosaic, with one fourth-wall bystander line; off with the rude-gags setting | C-105 |
| A-048 | H-103, H-104 | Adopt | Rooms by trade behind every open door and window (stores with sacks, bales and cases, shops with counter and shelves, temperance hotel hall and dining room, offices, court, library, stage), display windows beside shop doors, upright sashes above, round-headed pairs and loading doors on the stores. No bar, ale or spirits anywhere (H-010). The fittings of single rooms are assumed and marked so in `src/sim/roomKinds.ts` | U-041 (fixed-unverified) |
