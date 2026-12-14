# MOOD.md - Place bible for Oamaru and its countryside, 1914

Status: first draft, 15 Dec 2026 (Gilles: "You really need to capture the mood and feel of Oamaru streets in 1914 and of the immediately surrounding countryside"; "Start the draft"). Owner: Claude (research and review). Builders: any coding pass, Claude or Gemini.

## 0. What this file is for and how to use it

This file says what each part of the game's town and countryside should look, sound and feel like, by place, by hour and by day. It is the reference every pass checks its work against before it adds or changes anything in the world, traffic, audio or voices.

Order of authority. This file sits under `HISTORY.md` and adds no facts of its own: every factual line points to a `HISTORY.md` row (H-NNN) or names its source. Where this file and `HISTORY.md` differ, `HISTORY.md` wins and this file is corrected. It sits above `TOUCHES.md` and `GAME_DESIGN.md` on mood: a touch that contradicts a zone here gets flagged, not built.

Tags on every line:

| Tag | Meaning | What a pass may do |
|---|---|---|
| **V** | Verified, with a source (H-NNN or named) | Build it as fact |
| **U** | Unverified: plausible, no source read yet | Do not build as fact; a generic, unnamed version is fine only where the line says so |
| **L** | Approved licence (`HISTORY.md` Licence section) | Build it inside the limits of that licence |
| **D** | Design direction: a mood choice, not a claim of fact | Build it if it contradicts no V line |

Rules for passes:

1. Before touching a zone, read its section here and the gap list (section 6). Say in the PR which zone lines the change serves.
2. Never add a proper name (business, person, building, ship) that is not V in `HISTORY.md`. Use a plain trade sign instead (DRAPER, SADDLER, GRAIN STORE).
3. Street life must follow the clock and the calendar (section 4). A change that makes the town look the same at 7 a.m. on Sunday as at 11 a.m. on Saturday works against this file.
4. Anything that recurs (a line, a bell, a passer-by) varies (Varied lines rule, `AGENTS.md` §3).
5. New facts go to `HISTORY.md` first, then get a line here.

Architecture note (for the build after the Thu 17 Dec reset). Today the date is computed once (`climate.ts`, `gameState.ts`: `weekday`, `isMarketDay`, `isSunday`) and nothing reads it. The intended pipeline is one table, `src/sim/townRhythm.ts`, keyed by (day type from `RACE_DAYS.md` or `climate.ts`, hour), giving per-zone density and mix for pedestrians, vehicles and animals, shop state (open, closed, half-day), bells due, smoke level and soundscape layers. `oamaruTraffic.ts`, `oamaruWorld.ts` (window and lamp state), `audio.ts` and `streetVoices.ts` read that table and hard-code nothing. The tables in section 4 are its first contents. Not built yet; tracked as a gap (G-01). `src/sim/raceDays.ts` from `RACE_DAYS.md` does not exist yet either; when it lands, `townRhythm.ts` takes its day type from it.

## 1. The whole town in one paragraph

**D** A small, prosperous, dry wool-and-grain port of pale limestone that has already stopped growing: grand 1870s-80s stone facades along Thames Street, an older harbour quarter left "marooned" after the station moved in 1900, a working breakwater and wharves, and open sheep and crop country a few minutes' drive out. It is quiet, dusty and horse-paced on a weekday, busy on Saturday evening, silent on Sunday morning except for church bells. The Ford is a novelty in a town of drays, gigs and bicycles. Sources for each claim: H-047, H-050 (marooned harbour quarter), H-010 (dry), H-041 (sparse, mostly horse traffic), H-026 (Saturday night), H-037 (no Sunday trains).

## 2. Zones

Each zone lists: who is about, vehicles and animals, signs and fronts, surfaces and dirt, sounds. The map names follow `oamaruWorld.ts` and `terrain.ts`.

### 2.1 Thames Street (civic and main shopping street)

- **V** The business centre after the Humber Street station opened in 1900 (H-050). Wide street, about two chains between buildings (H-049 is still U, inferred from the bridge width H-048).
- **V** Pale unsealed shingle or macadam roadway with ruts and dust, kerb and channel at the footpaths; continuous shop verandas with fascia signboards; hotels with two-storey cast-iron verandas (H-039).
- **V** Civic set pieces: Chief Post Office with its clock tower (tower 1894, clock and chimes started September 1903, H-052); Bank of New South Wales and National Bank porticoes side by side (H-013, register); Oamaru Town Hall and Opera House, 1907, electrically lit inside while the street is gas-lit (H-033); Athenaeum; Courthouse; South African War memorial standing in the middle of the roadway, traffic passing on both sides (H-038).
- **V** Gas lamps on posts at the kerb at every cross street; timber telephone and telegraph poles with several crossarms; no power lines; no street trees before about 1915 (H-009, H-040).
- **V** Traffic: sparse and mostly horse-drawn (drays, gigs, cabs), many cyclists of both sexes; motor taxis waiting at the railway station by 1912 (H-030, H-041).
- **V** The railway crosses lower Thames Street on the level at the Itchen Street corner, with a crossing keeper (H-014). The Thames Street bridge over Oamaru Creek at the south end is a stone arch with footpaths (H-048), with a low rail bridge beside it (H-016).
- **D** Who is about on a weekday: farmers in town on business (felt hats, waistcoats, boots), clerks and bank staff (bowlers, stiff collars), women shopping in long skirts and hats, delivery boys on bicycles, a newsboy near the newspaper offices, the constable. Children only before and after school hours.
- **D** Sounds: hooves on shingle, iron tyres crunching, harness jingle, bicycle bells, shop doorbells, a dog barking, the Post Office clock on the quarters and hours (section 4.3), gulls carried up from the harbour. No motor hum as a background: the Ford is the loudest machine in the street.
- **D** Dirt: dried dung dust in summer, mud and puddled ruts in winter (H-029, H-036, V in general NZ). Dust settles on verandas and window ledges; manure is swept into heaps by the kerb.

### 2.2 Harbour Street, Tyne Street and Itchen Street (the stone warehouse quarter)

- **V** The Harbour Board's 1874 endowment land; Harbour Street its first subdivision (H-047). Left "marooned" when trade moved to Thames Street after 1900; new building had largely stopped by 1885 (H-050).
- **V** Grain stores and merchants' stores in whitestone: NZ Loan and Mercantile (1882), Harbour Board offices (1876), and the documented candidates Connell and Clowes, A. H. Maude, Dalgety Rattray, Neill Brothers (register; 1914 occupants still U).
- **V** Criterion as a temperance or private hotel, not a pub; Star and Garter in Itchen Street working without a licence until the fire of 14 Feb 1915 (H-010, H-044).
- **V** Railway sidings ran to the wharves; the exact 1914 track layout in these streets is U (H-008, H-018).
- **D** Mood: wider than it is busy. Wool bales and grain sacks on drays, men in shirtsleeves and waistcoats loading at hoists and doors, a horse waiting at a hitching rail, cats on sills, sparrows in spilled grain. More dust and spilled chaff than on Thames Street, fewer women shoppers, more working men. Painted wall bills on blank side walls, older and more torn here (consistent with TOUCHES.md posters).
- **D** Sounds: block-and-tackle creak, sacks thumped down, a shunting engine's whistle and buffer clank from the sidings, the sea and gulls closer.

### 2.3 Wharves and breakwater (Sumpter Wharf, harbour edge)

- **V** Breakwater built 1871-1884 (H-005; Wikipedia, Oamaru); wharves in 1914: Macandrew, Normanby, Sumpter, Cross and Holmes (1907) (H-018).
- **V** Export trade in wool and grain since the 1860s (H-058). Union Steam Ship Co. coastal steamers called (sailing advertisement, 2 Jun 1914, H-046); no steamer named Oamaru (H-046).
- **D** Who: wharf labourers, carters, a harbour official, a ship's officer, fishermen. Animals: gulls in numbers, the wharf geese of TOUCHES.md, dogs.
- **D** Sounds and smells: swell against the piles, hawsers creaking, a steamer's whistle, winch chatter when a ship works, tar, coal smoke, fish, wet wool.

### 2.4 Railway station and Humber Street

- **V** Humber Street through station first used 29 Oct 1900; pedestrian footbridge from 1908; no road overbridge (H-015, H-017).
- **V** About 12 to 16 train movements on a weekday, none on Sunday; the Christchurch-Dunedin express each way about 2 to 3 p.m. (pattern U for the exact 1914 table, H-037). Locomotive classes H-019.
- **D** Around train times: cabs and the motor taxis line up (H-041 V for taxis), porters with barrows, travellers with bags, a burst of foot traffic into Thames Street after each arrival. Between trains the street is nearly empty.

### 2.5 Residential streets and terraces (Severn Street, South Hill side, the terraces in `oamaruWorld.ts`)

- **U** No source read yet on the 1914 look of Oamaru's residential streets. Build only generic, unnamed houses until T-002 photos are reviewed.
- **V** Paint colours for houses: rendered and weatherboard walls cream, dark cream, fawn, pale green or beige; doors and sashes dark red; frames dark green or brown; corrugated iron roofs unpainted or red oxide (H-031).
- **D** Mood: picket or paling fences and gates, small front gardens, a washing line out back on a fine Monday, a woman at a gate, children and a dog in the street after school, a baker's or milk cart in the morning, chimney smoke from kitchen ranges in the evening and in winter (smoke itself U for Oamaru; coal or wood range is the general NZ norm).
- **V** The Middle School pupils lined the Severn Street railway crossing on 17 Aug 1914 (H-043); a level crossing in Severn Street is V for 1948 only (H-017).

### 2.6 Churches and the Public Gardens (not yet in the game)

- **V** St Luke's Anglican, Tees and Itchen Streets: nave 1865-76, spire (127 ft) and stone chancel completed in 1913, so brand new in 1914 (H-053).
- **V** St Paul's Presbyterian, Coquet Street: 1874-76, no tower; a tourelle with a polygonal slated spire (rebuilt 1909) and a gallery "in which to hang a bell"; renovated 1913 (H-054).
- **V** St Patrick's Catholic church (now the Basilica), at the head of Usk Street: nave opened 1894, portico with its two front domes 1903; the main dome and sanctuary only in 1917-18. In 1914 it has no main dome (H-055).
- **U** Which churches rang bells in 1914, how many and when. Until sourced, use one generic church bell for Sunday morning services only (section 4.3).
- **V** Oamaru Public Gardens opened 1876 on a reserve from the 1858 survey; an octagonal timber band rotunda built 1912-13; band concerts there (10th Regiment Band, January 1913); used to welcome the Governor in 1914 (H-056).

### 2.7 Edges of town: industry

- **V** North Otago Brewery, Ribble-Dee block, working until 1915 (H-011); the brewery export dray in TOUCHES.md fits.
- **V** Municipal gasworks, first lit 1876, two gasometers by 1878 (H-009). Location in the game area U.
- **V** Whitestone quarried near Weston, inland of the town (H-058). Stone carts on the inland road are a fit, U for frequency.
- **V** Totara Estate, 8 km south: the 1882 first frozen meat shipment (H-058). Outside the map; mentionable in passenger talk.

### 2.8 Cape Wanbrow

- **V** A harbour signal hut with a flag shed on the cape by about 1900; no lighthouse, stone lookout or shelter documented; gun emplacements are Second World War (H-045).
- **D** Mood: exposed, windy, the whole bay and the breakwater below, sheep on rough grass, gravel track, sea noise from below, a flag on the signal mast. The best place in the game for the "end of the world" feel at dusk.

## 3. Countryside (the paddocks around the map edge)

- **V** North Otago in 1914 is farming country exporting wool and grain since the 1860s, with frozen meat from the 1880s (H-058).
- **V** Gorse hedges: a regulation of the early 1850s required leased Crown land to be fenced with gorse or hawthorn; in late 19th-century Otago gorse fences gave shelter; gorse seed was still planted deliberately into the 1900s; the Noxious Weeds Act 1900 marked the turn against it, but gorse kept an exemption and farmers kept it (H-057).
- **D** (Gilles, 15 Dec 2026: "catle wire fences is 100% NZ culture") Field boundaries are post-and-wire fences: timber posts, several plain wires, a wire gate or a five-bar timber gate at each paddock. Wire fences, not walls, for every rural edge. Mix in lengths of clipped or ragged gorse hedge along roads (H-057), yellow-flowered in spring.
- **U** Shelter belts of macrocarpa or pines around homesteads; the exact species mix and planting dates near Oamaru need a source. The game already uses macrocarpa cards; keep them near buildings rather than as forest.
- **U** Whether the downs next to the town were in pasture, crop or tussock in 1914. Tussock on Cape Wanbrow and rough slopes is fine; level paddocks should read as grazed pasture or crop stubble, not as uniform green or uniform tussock (`AGENTS.md` §3.2).
- **D** Life: sheep in mobs with a working dog and a man on horseback or foot; a farm cart or dray on a dirt road with a wheel rut each side and grass down the middle; a homestead with a corrugated-iron roof and a chimney, a shed, a windmill or water tank (windmill U); a few cattle; magpies are not yet an assumption (introduction dates U); larks, harrier hawks overhead (U).
- **D** Seasons on the land: summer stubble and dust after the grain harvest (harvest months U), autumn brown, winter mud and frost in gateways, spring lambs and gorse flower.
- **D** Sounds: wind first, then sheep, a dog's whistle and bark, a gate chain, distant surf toward the coast, a train across the paddocks.

## 4. Day and week rhythm

### 4.1 Day types

| Day type | What changes | Status |
|---|---|---|
| Ordinary weekday | Shops open; full horse traffic in business hours; trains about 12-16 movements (H-037) | V |
| Weekly shop half-holiday | One weekday afternoon the shops shut and the streets go quiet; Thursday was the factory half-holiday from 1908; the usual shop afternoon in 1914 is another weekday, which one U (H-028) | V in part |
| Saturday | Shops open until 10 p.m.; the whole town turns out in the evening, crowds parade Thames Street; pipe band marching on special nights (H-026) | V |
| Sunday | No trains (H-037); shops shut; church bells and churchgoers morning and evening (bells U); almost no carts | V in part |
| Market or sale day | `gameState.ts` labels every Saturday a market day: no source for a Saturday market in Oamaru. Stock sale days and saleyards near Oamaru (Waiareka is a candidate) are U | U |
| Holidays and events | New Year picnics, Easter Monday carnival and regatta, A&P Show in November, Horse Parade in September, 5 Aug and 17 Aug 1914 war days: see `RACE_DAYS.md` (VR and H sources there) | V per `RACE_DAYS.md` |

### 4.2 The hours of an ordinary weekday (D unless tagged)

| Time (NZ Mean Time, H-051) | Streets |
|---|---|
| Before dawn | Empty; gas lamps lit (H-009); night-soil cart at night (H-032 V for Invercargill, a no-licence town); street sweeper raising dust after midnight (H-036 V for Wellington) |
| 6-8 a.m. | Milk and baker's carts, men walking to work, first goods train, smoke rising from chimneys |
| 8-9 a.m. | Shops open, blinds and awnings down, shopkeepers sweeping footpaths, children walking to school |
| 9 a.m.-noon | Busiest business traffic: drays to the harbour stores, farmers in town, shoppers |
| Noon-1 p.m. | Midday lull; Post Office clock strikes noon (bells V H-052, striking U) |
| 2-3 p.m. | Express trains in each direction (H-037): cabs and taxis at the station, a stir in Thames Street |
| 3-4 p.m. | School out: children and dogs in the streets |
| 5-6 p.m. | Shops close (closing time U), men walking home, carts heading out of town |
| Dusk | Lamplighter's round (lamplighter U), gas lamps lit (H-009), lit windows in houses, chimney smoke |
| Evening | Quiet except Saturday (H-026); a band in Thames Street on holiday evenings (H-027) |

### 4.3 Bells and clocks

- **V** Post Office clock and chimes: four chiming bells and one hour bell, started in September 1903 (H-052). A modern article says the clock rang every 15 minutes; whether it chimed the quarters in 1914 is U.
- **D** Build: the hour bell strikes the game hour from the game clock (one stroke per hour), audible across the town centre and fading with distance; quarter chimes only once the quarter-chime fact is V. The current random two-note chime every 22-36 s (`audio.ts` `playCivicBellChime`) goes.
- **U** Church bells: until sourced, one generic bell before Sunday morning and evening services only, never on weekdays except the 5 Aug 1914 war night if a source shows it.

### 4.4 Seasons and weather

- **V** Southern Hemisphere 45° S; seasons, daylight and weather probabilities come from `climate.ts`; NZ Mean Time (H-051).
- **D** Summer: white dust from wheels, hot verandas, the radiator boiling (H-034). Winter: short days (sunset about 4.30 p.m. on 22 June per `RACE_DAYS.md`), mud, frost, lamps lit by late afternoon, more chimney smoke. The sea wind is the constant: flags, dust and smoke all lean the same way.

## 5. Waiting on Gilles's old-photo review (T-002) and archive access (T-001)

Leave these open until the photos or archives are read; then move each to V or drop it:

- Residential street look: fences, gardens, house types near Severn Street and the South Hill (2.5).
- Shop hours, the 1914 shop half-holiday day and closing times (4.1, 4.2).
- Which churches had bells, and whether the Post Office chimed the quarters in 1914 (4.3).
- Stock sale days and saleyards, and whether any street market ran in town (4.1).
- Countryside: shelter belts, windmills, harvest months, what grew on the downs (3).
- Gasworks location, quarry carts, lamplighter round.
- Street-level dress and who is about at each hour: the photos are the best source.

Papers Past and the Culture Waitaki collection both refuse this session's browser (T-001 bot checks), so these need Gilles's review or his browser.

## 6. Gap list: the game today against this file (read from `src/` on 15 Dec 2026, main fb7f736)

| ID | Zone | Gap | Where |
|---|---|---|---|
| G-01 | All | The date is computed (`weekday`, `isMarketDay`, `isSunday`) but nothing reads it. Traffic, crowds, shops and sound are the same at every hour and on every day; only the kiwi grudge reads night | `gameState.ts`, `climate.ts`, `oamaruTraffic.ts` |
| G-02 | Thames St | The civic chime is a random two-note bell every 22-36 s, tied to no clock. The Post Office had an hour bell and chimes from 1903 (H-052) | `audio.ts` `playCivicBellChime` |
| G-03 | Churches | No church in the game: St Luke's (new spire 1913), St Paul's and St Patrick's (no main dome in 1914) are all missing | `oamaruWorld.ts` |
| G-04 | Countryside | Paddocks are tussock and grass with the new edge fence; no gorse hedges, gates, homestead, farm cart traffic or working dog with a mob outside the race gags | `oamaruWorld.ts`, `boundaryFence.ts`, `oamaruTraffic.ts` |
| G-05 | Residential | No chimney smoke on houses or shops (smoke only on the train and ships); evening and winter feel flat | `oamaruWorld.ts` |
| G-06 | Saturday | `gameState.ts` calls every Saturday a market day, with no source. The verified Saturday is the evening crowd until 10 p.m. (H-026) | `gameState.ts` |
| G-07 | Public Gardens | No Public Gardens or band rotunda (1876, rotunda 1912-13, H-056) | not in map |
| G-08 | Station | Train movements are not tied to a timetable or day type (no trains on Sunday, express about 2-3 p.m.); already planned as C-026 railway part 2 | `oamaruTraffic.ts` |
| G-09 | Street work | No street sweeper or water cart, no swept manure heaps, no shop blinds going up and down with opening hours | `oamaruTraffic.ts`, `oamaruWorld.ts` |

Top five for the next building passes, in order: G-01 (the rhythm table, which everything else reads), G-02 (Post Office hour bell), G-03 (the three churches), G-04 (countryside hedges, gates and life), G-05 (chimney smoke).
