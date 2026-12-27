# MOOD.md - Place bible for Oamaru and its countryside, 1914

Status: first draft, 15 Dec 2026; second pass the same afternoon from 1914 newspapers read in Papers Past (H-059 to H-069; Gilles: "Manage this using MOOD.md as root"). (Gilles: "You really need to capture the mood and feel of Oamaru streets in 1914 and of the immediately surrounding countryside"; "Start the draft"). Owner: Claude (research and review). Builders: any coding pass, Claude or Gemini.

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

Architecture note (for the build after the Thu 17 Dec reset). Today the date is computed once (`climate.ts`, `gameState.ts`: `weekday`, `isMarketDay`, `isSunday`) and nothing reads it. The intended pipeline is one table, `src/sim/townRhythm.ts`, keyed by (day type from `RACE_DAYS.md` or `climate.ts`, hour), giving per-zone density and mix for pedestrians, vehicles and animals, shop state (open, closed, half-day), bells due, smoke level and soundscape layers. `oamaruTraffic.ts`, `oamaruWorld.ts` (window and lamp state), `audio.ts` and `streetVoices.ts` read that table and hard-code nothing. The tables in section 4 are its first contents; a JSON draft of them is `research/town-rhythm-seed-2026-12-15.json` on branch `qa`, derived from this file (this file wins). Not built yet; tracked as a gap (G-01). `src/sim/raceDays.ts` from `RACE_DAYS.md` does not exist yet either; when it lands, `townRhythm.ts` takes its day type from it.

## 1. The whole town in one paragraph

**D** A small, prosperous, dry wool-and-grain port of pale limestone that has already stopped growing: grand 1870s-80s stone facades along Thames Street, an older harbour quarter left "marooned" after the station moved in 1900, a working breakwater and wharves, and open sheep and crop country a few minutes' drive out. It is quiet, dusty and horse-paced on a weekday, busy on Saturday evening, silent on Sunday morning except for church bells. The Ford is a novelty in a town of drays, gigs and bicycles. Sources for each claim: H-047, H-050 (marooned harbour quarter), H-010 (dry), H-041 (sparse, mostly horse traffic), H-026 (Saturday night), H-037 (no Sunday trains).

## 2. Zones

Each zone lists: who is about, vehicles and animals, signs and fronts, surfaces and dirt, sounds. The map names follow `oamaruWorld.ts` and `terrain.ts`.

### 2.0 The stone itself (all zones; Gilles, 17 Dec 2026)

- **V** Whitestone unpainted or limewashed in pale colours (H-031).
- **D** Colour reference: Gilles's eight modern photographs of the Harbour/Tyne precinct and the Criterion (17 Dec, project files `visual-overhaul/whitestone-reference/`, not in the repo: third-party photos). Warm cream in daylight; creamy pink and apricot at dusk, with warm lamp light on the stone; cool blue-grey only in deep shade. Gilles on the C-116 sheet: "The stone is nice and creamy" (the C-116 whitestone tokens are the accepted base).
- **D** Grime (Gilles: "the stone can get a bit dirty (was not so bad before petrol engines - would have been dust)"): in 1914 the soiling is dust and horse traffic, not petrol soot. Light, dusty and low: a fawn-grey haze on the lower metre and the plinth, dust on sills, ledges and cornice tops, darker splash and damp at the foot of walls in winter, water staining under sills and cornices. Never black streaks or a sooty top-to-bottom wash; chimney soot only in thin traces near chimney stacks (C-113).
- **D** Grime range (Gilles, 17 Dec: "Note the grime!", modern photo of the painted Connell and Clowes store beside a bare whitestone warehouse, Harbour/Tyne St): bare whitestone darkens to grey-brown where water runs and dust lodges: heaviest on cornices, string courses, window heads and the bottom metre, lightest on flat wall faces. A painted or limewashed neighbour stays clean and white, so painted and bare stone side by side is a real variation. The photo shows a century and more, petrol era included; in 1914 these buildings were 30 to 45 years old. So the game uses a range per building: **dust-light** (the default, most Thames St buildings and anything built after 1900), **weathered** (1870s-80s warehouses on Harbour and Tyne Streets, the north and seaward faces), and at most **grey-brown at the heavy end of that photo** only on the oldest, most exposed stores, never on civic buildings in good repair. Pattern always follows the architecture (ledges, heads, base), never uniform.
- **D** Signs in stone (model for C-066 and C-122): painted or raised lettering on the parapet, pediment and frieze band of the building itself, serif capitals, dark on the cream stone, naming the firm and its trade, as on the Connell and Clowes buildings (H-070; one modern photo shows painted CONNELL & CLOWES / AUCTIONEERS lettering of this kind). A sign must name the 1914 occupant from HISTORY.md: Connell and Clowes' 1881 store was the National Mortgage and Agency Company's in 1914 (H-070).
- **D** Not 1914 in those photos: cars, bunting, café boards, tourist signage and the "Woolstore" lettering; sealed asphalt roads and painted road lines.

### 2.0b Mood, generated (look targets, not history; Gilles, 17 Dec 2026)

Gilles made four stills and two short videos in Google Flow from Gemini prompts, to set the tone (project files `visual-overhaul/mood-generated/`: `thames-st-carnival-1.jpg`, `thames-st-start-2.jpg`, `wanbrow-road-1.jpg`, `wanbrow-road-2.jpg`, `wanbrow-road-video-1.mp4`, `wanbrow-road-video-2.mp4`, `contact-sheet.jpg`; not in the repo). Gilles: "save and use these for good references in terms of details colors and atmosphere". **Tier: mood, generated.** They are the main target for detail, colour and atmosphere. They are never a historical source: no line in HISTORY.md may cite them, and where they disagree with a V line here or with HISTORY.md, the V line wins.

- **Look targets (Thames Street):** pale grey-cream unsealed gravel road with soft wheel ruts and a light dust haze, no seal and no lane marks; creamy whitestone facades with light grime low down; continuous iron-post verandas with corrugated roofs over the footpaths; young street trees in white timber picket guards along the kerb (agrees with H-068); bright overcast-to-sunny summer light, soft shadows, no deep blacks.
- **Look targets (people):** women in white blouses and long dark skirts, wide hats, parasols; men in dark suits with boaters or bowlers; bicycles at the kerb; horse vehicles mixed with a few cars; dense footpath crowds only on an event day.
- **Look targets (Cape Wanbrow road):** dry tawny tussock and pale summer grass, harvest stubble on the slopes, dark green gorse clumps, wind-bent macrocarpa shelter, post-and-wire fences with timber posts, a gravel road with a stony crown, a pale dust plume behind the car drifting downwind, the signal hut on the skyline, a blue-green sea and a pale far coast.
- **Invented, do not copy as fact:** every shop name and lettering (e.g. "COOPER & CO"), the cars' makes, the chalked "MOTOR CARNIVAL" and START lines, the exact building layout and the hut's form (H-045 governs the hut).
- **How to use them (Gilles, 17 Dec: "Obviously we have to downgrade the rendering without a proper game engine, but at least we get a good target"):** every look experiment sheet puts the game shot beside the matching mood frame, same place and hour. Match what a browser engine can carry: the palette, the brightness of road against stone, distance haze and dust, silhouettes (verandas, trees, figures, fences, skyline), and crowd density. Do not chase fine detail (faces, lettering, gravel stones, fabric).
- **Sound target (Gilles: "The sounds are good too. That sound of the Ford T is great in the video").** Audio extracted to `wanbrow-road-video-1.wav` and `-2.wav` beside the videos (4.0 s each, 48 kHz stereo AAC source, mono WAV 44.1 kHz). Measured by Claude, which cannot hear them:

  | Measure | Video 1 | Video 2 | Game engine today (`audio.ts`) |
  |---|---|---|---|
  | Loudness | RMS -29.3 dBFS, peak -14.9 | RMS -29.2, peak -14.0 | gain 0.22-0.42 on the master bus (not measured in dBFS) |
  | Strongest tone 25-400 Hz | 119 Hz | 127 Hz | sawtooth at the firing rate (rpm/30: 17 Hz idle at 520 rpm, 35 Hz at 1,050 rpm) + triangle at twice that |
  | Energy by band | 20-80 Hz 8%, 80-200 23%, 200-500 25%, 500-2000 37%, 2-6 kHz 5% | 0%, 30%, 21%, 43%, 6% | all below a low-pass at 140-460 Hz, so almost nothing above 500 Hz |
  | Firing rhythm in the envelope | weak, not steady (11-50 Hz by second) | weak, not steady | strict, one pulse per firing |

  Reading: the video's car sounds brighter and busier than ours: a steady tone near 120 Hz (plausibly a harmonic of the firing rate at about 900 rpm) and most of its energy in 500-2000 Hz (valve and chassis clatter, gravel, wind), with no clean pulse. Our engine is a dull low thump with nothing in the mid band. Target for C-097 part 1: add a mid-band mechanical layer (500-2000 Hz, about 40% of the engine's energy), keep the firing pulse but soften it, and centre the main tone near 120 Hz at cruise. Check by the same measures on a recording of the game. Built 23 Dec (C-097 part 1, `src/sim/engineVoice.ts`): cruise at 950 rpm computes to RMS -30.0 dBFS, tone 127 Hz, bands 4/43/6/38/7%; a listen on the published build is still to do.
  Option, not decided: Gilles made these clips, so short loops from them could be used in the game (engine on gravel, wind). Risks: 4 s is short for a seamless loop, the clips mix engine, gravel and wind, and the pitch would not follow rpm without resampling.
- **How they were made (repeatable):** (1) Gemini, used inside Monica, wrote scene prompts from the game's history notes (shared chat "Rendering Oamaru Streets in 1914": https://monica.im/share/chat?shareId=KjGWNLy5xKQ7TeSI, full prompts there; the cloud browser cannot open Monica, so read it on the Mac); (2) Google Flow turned each prompt into two stills with Nano Banana 3, and two stills into 4-second videos with Omni 1.2 Flash, about 12 credits per video (Flow project "1914 Oamaru Summer Scenes": https://flow.google.com/project/cd7277c4-4c76-49fb-bc78-8468879044a9; screenshot `flow-session-screenshot.png` in the same folder).
- **Prompts as readable in that screenshot (partial):** Thames Street: "...white slatted wooden tree guards along the kerbs. Crowds of 1914 pedestrians in the shade under verandahs: women in slim ankle-length dark skirts, white blouses, and wide hats; men in dark wool suits, straw boaters, bowlers, and flat caps. Horse-drawn gigs and drays parked along the kerb, upright black bicycles leaning on posts, and a single 1914 vintage touring car kicking up pale dust in bright harsh summer sunlight." Cape Wanbrow: "1914 historical view of the unsealed rural shingle and clay road climbing toward Cape Wanbrow, Oamaru, New Zealand, mid-February late summer. Sun-baked golden-brown hillside covered in dry sheep grass, silver tussock clumps, and golden grain harvest stubble. Timber post-and-wire fences backed by dusty dark olive-green gorse hedges and wind-bent dark macrocarpa shelterbelts. A small white timber signal hut on the ridge overlooking the pale blue Pacific Ocean. A 1914 vintage motor car driving along twin wheel ruts, kicking up a bright pale plume of summer dust under a clear high-contrast New Zealand sky." For a new scene, reuse this pattern: place and date, season, ground and road surface, vegetation, people and dress, vehicles, light; then check every factual noun against HISTORY.md before it goes into a prompt.
- **Second set (Claude, 17 Dec, same loop, stills only):** Gemini 4 Neon in the same Monica chat wrote seven prompts from the V facts of this file (whitestone with dust grime not soot, unsealed shingle roads, gas lamps, telegraph poles and no power lines, horse traffic, plain trade signs); Flow rendered two stills each with Nano Banana 3. Files in project files `visual-overhaul/mood-generated/`: `<scene>-1.jpg`, `<scene>-2.jpg` (1456x819 captures; 2720x1530 originals stay in the Flow project) and `<scene>.txt` (full prompt and its Avoid line); overview `contact-sheet-2.jpg`. What each targets:
  - `harbour-breakwater-5pm` (§2.3, C-121): blue-green sea with white crests and no grey wash; low gold sun on the wharf; bales, sacks and drays; the breakwater curving out; the town on the hill behind. Gilles (17 Dec): this sea colour is the C-121 target.
  - `thames-st-dusk` (§2.1, §4, C-119): deep blue sky over cream-apricot stone, warm pools under kerb gas lamps, lit shop windows under the verandas, value range from lamp to shadow. Gilles (17 Dec): not too blue; this dusk is the C-119 target. Do not copy its lit clock dial: no source shows the Post Office dials lit in 1914 (H-071), so they stay dark at night; the gas lamps at the kerb are right (H-009, H-064).
  - `tyne-st-warehouses-midday` (§2.2, §2.0 grime range, C-118): weathered whitestone stores with hoists and loading doors, grey-brown on ledges and the lower metre, spilled chaff, a wide quiet street.
  - `railway-station-express` (§2.4): steam and crowd density at an arrival, footbridge silhouette, cabs and one car waiting on a dusty forecourt.
  - `race-day-crowd` (`RACE_DAYS.md`, C-120): crowd density behind a rope, white blouses and parasols, dust plumes hanging in bright air, dry gold pasture.
  - `thames-st-winter-rain` (§4.4, wet row of C-119): flat cool light, darkened stone, mud and water in the ruts, umbrellas and oilskins.
  - `dress-closeup-veranda` (§2.1 people): fabric colours and silhouettes of 1914 town dress (navy, olive and charcoal skirts, white blouses, straw hats; tweed farmer; clerk in a three-piece suit and boater).
  - **Invented or wrong in this set, do not copy:** all buildings, their layout and the Post Office tower's form (H-052 governs it); every car; the race numbers; the station building's form (H-015); wires strung between poles are fine only as telegraph wires (H-009, H-040); shop words are generic by design.

### 2.1 Thames Street (civic and main shopping street)

- **V** The business centre after the Humber Street station opened in 1900 (H-050). Wide street, about two chains between buildings (H-049, V since 25 Dec: "two chains wide" in a report of June 1914).
- **V** Pale unsealed shingle or macadam roadway with ruts and dust, kerb and channel at the footpaths; continuous shop verandas with fascia signboards, posts at the kerb about every 1.85 m, almost without a break on the east side and few on the west (H-039, H-154); hotels with two-storey cast-iron verandas (H-039).
- **V** Civic set pieces: Chief Post Office with its clock tower (tower 1894, clock and chimes started September 1903, H-052); Bank of New South Wales and National Bank porticoes side by side (H-013, register); Oamaru Town Hall and Opera House, 1907, electrically lit inside while the street is gas-lit (H-033); Athenaeum; Courthouse; South African War memorial standing in the middle of the roadway at the north end of the street, traffic passing on both sides (H-038).
- **V** Gas lamps on posts at the kerb at every cross street, more being added in mid-1914 in the middle of the road between the trees, and a lamp at each corner of the Troopers' Memorial, two of them asked to be lit in June 1914 (H-038, H-064); timber telephone and telegraph poles with several crossarms; no power lines (H-009, H-040).
- **V** Young plane trees in white timber guards, in two rows down the middle of the roadway with the traffic on either side (H-154), planted in Thames Street in June 1914, stopped by petitions before they had got far, and kept by one vote in the Council on 26 June; bare in July; a bolting trap once pulled up at the sight of the white guards (H-068). Before that the street had no trees. In the game they stand from 27 June on.
- **D** Shade here is the verandahs, not the trees: a dark band along the shop fronts that moves with the sun. The young planes throw a small patch each.
- **V** Shop fronts with names, from 1914 advertisements (H-062): Eber Glass's London House (drapery; T. Boyd Dunlop, dentist, also at London House); J. M'Diarmid, boot manufacturer, opposite the Post Office; tailors N. M. Hood and W. and A. Miller; Perks' fish shop (oysters, mutton birds); Thorne's confectioner; Simpson's furniture; jewellers F. G. Marshall and G. and T. Young; two cycle shops (M'Kenzie's, H. Brown's Leader Cycle Works); W. A. Dimick, saddler; G. L. Grenfell, undertaker; the Dainty Studio, photographer; the Opera Hairdressing Saloon; Dewar's Garage; the North Otago Foundry; the Polytechnic Building; J. Bulleid and Co. Only M'Diarmid's position is known: put the others along the street in any order, never one name twice.
- **V** Traffic: sparse and mostly horse-drawn (drays, gigs, cabs), many cyclists of both sexes; motor taxis waiting at the railway station by 1912 (H-030, H-041).
- **V** The railway crosses lower Thames Street on the level at the Itchen Street corner, with a crossing keeper (H-014). The Thames Street bridge over Oamaru Creek at the south end is a stone arch with footpaths (H-048), with a low rail bridge beside it (H-016).
- **V** People who may be named in lines or signs (H-063): Mayor W. H. Frith, Town Clerk C. W. Kent, Senior Sergeant Stagpoole, Inspector of Shops A. E. Waite, Harbour Board chairman Joseph Williams.
- **D** Who is about on a weekday: farmers in town on business (felt hats, waistcoats, boots), clerks and bank staff (bowlers, stiff collars), women shopping in long skirts and hats, delivery boys on bicycles, a newsboy near the newspaper offices, the constable. Children only before and after school hours.
- **D** Sounds: hooves on shingle, iron tyres crunching, harness jingle, bicycle bells, shop doorbells, a dog barking, the Post Office clock on the quarters and hours (section 4.3), gulls carried up from the harbour. No motor hum as a background: the Ford is the loudest machine in the street.
- **D** Dirt: dried dung dust in summer, mud and puddled ruts in winter (H-029, H-036, V in general NZ). Dust settles on verandas and window ledges; manure is swept into heaps by the kerb.

### 2.2 Harbour Street, Tyne Street and Itchen Street (the stone warehouse quarter)

- **V** Harbour Street runs north and south beside Tyne Street, with stone stores joined wall to wall on both sides; the sea side has the dressed fronts, the Tyne Street side plain back walls with cart doors; road of earth and broken stone, a kerb on the sea side only (H-127, H-128; `src/sim/harbourStreet.ts`, C-196). **Licence**: the road across it from Thames Street to Sumpter Wharf, which the lesson and the Race use, is the game's own ("the wharf road"); north of it the fronts are narrowed to 71 %.
- **V** The Harbour Board's 1874 endowment land; Harbour Street its first subdivision (H-047). Left "marooned" when trade moved to Thames Street after 1900; new building had largely stopped by 1885 (H-050).
- **V** Grain stores and merchants' stores in whitestone: NZ Loan and Mercantile (1882), Harbour Board offices (1876), and the documented candidates Connell and Clowes (their 1881 store was the National Mortgage and Agency Company's from 1893, H-070), A. H. Maude, Dalgety Rattray, Neill Brothers (register; 1914 occupants still U).
- **V** No street tree: none was found in Harbour or Tyne Street before 1919 (H-091). **V** The bank falling away from Itchen Street was planted with some 82 kinds of native shrub by August 1910, with the Hump beside it neatly railed off (H-090); which end of the street is U.
- **V** Criterion as a temperance or private hotel, not a pub; Star and Garter in Itchen Street working without a licence until the fire of 14 Feb 1915 (H-010, H-044).
- **V** Railway sidings ran to the wharves; the exact 1914 track layout in these streets is U (H-008, H-018).
- **D** Mood: wider than it is busy. Wool bales and grain sacks on drays, men in shirtsleeves and waistcoats loading at hoists and doors, a horse waiting at a hitching rail, cats on sills, sparrows in spilled grain. More dust and spilled chaff than on Thames Street, fewer women shoppers, more working men. Painted wall bills on blank side walls, older and more torn here (consistent with TOUCHES.md posters).
- **D** Sounds: block-and-tackle creak, sacks thumped down, a shunting engine's whistle and buffer clank from the sidings, the sea and gulls closer.

### 2.3 Wharves and breakwater (Sumpter Wharf, harbour edge)

- **V** Breakwater built 1871-1884 (H-005; Wikipedia, Oamaru); wharves in 1914: Macandrew, Normanby, Sumpter, Cross and Holmes (1907) (H-018). Holmes Wharf lies on the rough stone north mole; the breakwater is grey concrete with a lattice light tower at its end (H-114 to H-117).
- **V** The shore is not a promenade: shingle beach north of the mole, gravel and rails on the quay; paths, handrails and the regular sea wall came from 1916 on (H-118).
- **V** Export trade in wool and grain since the 1860s (H-058). Union Steam Ship Co. coastal steamers called (sailing advertisement, 2 Jun 1914, H-046); no steamer named Oamaru (H-046).
- **V** Rhythm of the port (H-059): about four coastal steamers a week (16-19 a month), each in for a few hours to a day or so. Coal in from Westport, timber in, grain, flour and produce out to Wellington, Auckland and the West Coast; cargo in and out about equal. Ships come and go at any hour, often 1-6 a.m.: when a ship is in at night the wharf is lit and working. No passengers by sea: travellers use the train.
- **V** From May 1914 large Shaw Savill frozen-meat steamers (Kia Ora, Mamari, Matatua) load at Oamaru (H-060): an occasional big ship among the coasters. The pilot goes out in an oil launch.
- **V** Small craft kept in the harbour: local fishing boats (Kate, Nora, Alice, Waikana, Marion raced in the April regatta), yachts, the Boating Club's rowing fours (H-061).
- **V** Rails run onto the wharves: a train of wagons stands on Sumpter Wharf's approach (c.1899), a track runs along Holmes Wharf and the mole to the town, and tracks follow the unpaved foreshore and run through Humber Street (c.1910s). Rails lie flush in gravel, so drays and horse teams cross them (1910). Refs: qa research/east-quay-harbour-refs-2026-12-19.md (H-008, H-073).
- **V/U** Drays, horses and rail wagons work on the wharves (H-073); the wharf head is level with the ground, with no kerb or step (U: inferred; U-058). The approach is gravel and rails along the foreshore, not a paved street (V, c.1899 photo); the game's straight Harbour St onto the wharf is a licence (L).
- **D** Who: wharf labourers, carters, a harbour official, a ship's officer, fishermen. Animals: gulls in numbers, the wharf geese of TOUCHES.md, dogs.
- **D** Sounds and smells: swell against the piles, hawsers creaking, a steamer's whistle, winch chatter when a ship works, tar, coal smoke, fish, wet wool.

### 2.4 Railway station and Humber Street

- **V** Humber Street through station first used 29 Oct 1900; pedestrian footbridge from 1908; no road overbridge (H-015, H-017).
- **V** About 12 to 16 train movements on a weekday, none on Sunday; the Christchurch-Dunedin express each way about 2 to 3 p.m. (pattern U for the exact 1914 table, H-037). Locomotive classes H-019.
- **D** Around train times: cabs and the motor taxis line up (H-041 V for taxis), porters with barrows, travellers with bags, a burst of foot traffic into Thames Street after each arrival. Between trains the street is nearly empty.

### 2.5 Residential streets and terraces (Severn Street, South Hill side, the terraces in `oamaruWorld.ts`)

- **U** No source read yet on the 1914 look of Oamaru's residential streets. Build only generic, unnamed houses until T-002 photos are reviewed.
- **V** Forms (H-085): the 1860s timber cottage is single-storey and gabled, with a cat-slide lean-to behind, a verandah across the front, a central door between multi-pane sash windows and a brick chimney on a gable end; the villa has a hip roof in iron, a central door, a verandah with a curved roof below the eaves butting into one street-facing gabled bay, tall sashes and a lean-to behind. Which kind stood on which street in 1914 is still U.
- **D** (Gilles, 24 Dec 2026: "NZ houses would have been Victorian style") Houses at the town's edge are timber cottages and villas of those forms, not plain boxes. Stone houses belong to the centre and the hill (U for the edges).
- **Licence** (U-071, asked for by Gilles, 25 Dec 2026): four villas with picket fences and gardens stand on the Cape Wanbrow road, behind the block between Thames and Tyne Streets and out of the view along Thames Street, one storey to the road and two to the garden. One follows photographs of a house that is not in Oamaru. No source says villas stood there in 1914: never cite them as Oamaru. Their lawns are rough (Gilles, 25 Dec 2026: stripes come from modern mowers): uneven green, clover, dry patches, long grass along the fences, bare earth at the gate and the garden steps.
- **Licence** (U-073, asked for by Gilles, 25 Dec 2026): five dogs amble on the green south of the road, stop, look about, bark at a car, and run after a ball when somebody stands there to throw it (U-083). Two big curly white crossbreeds and three small dogs of today, without collars; no source has such dogs in Oamaru in 1914: never cite them as history.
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
- **V** Municipal gasworks, first lit 1876, two gasometers by 1878 (H-009), run by the Borough, whose manager set the lamplighter's duties (H-064). Location in the game area U (lead: gasometer on Humber Street, Culture Waitaki object 176722).
- **V** Pukeuri freezing works, new in March 1914, north of the town (H-067). Outside the map; passenger talk.
- **V** Whitestone quarried near Weston, inland of the town (H-058). Stone carts on the inland road are a fit, U for frequency.
- **V** Totara Estate, 8 km south: the 1882 first frozen meat shipment (H-058). Outside the map; mentionable in passenger talk.

### 2.8 Cape Wanbrow

- **V** A harbour signal hut with a flag shed on the cape by about 1900; a lighthouse above the breakwater, flashing white every 14 seconds (H-119); no stone lookout or shelter documented; gun emplacements are Second World War (H-045).
- **D** Mood: exposed, windy, the whole bay and the breakwater below, sheep on rough grass, gravel track, sea noise from below, a flag on the signal mast. The best place in the game for the "end of the world" feel at dusk.

## 3. Countryside (the paddocks around the map edge)

- **V** North Otago in 1914 is farming country exporting wool and grain since the 1860s, with frozen meat from the 1880s (H-058).
- **V** Gorse hedges: a regulation of the early 1850s required leased Crown land to be fenced with gorse or hawthorn; in late 19th-century Otago gorse fences gave shelter; gorse seed was still planted deliberately into the 1900s; the Noxious Weeds Act 1900 marked the turn against it, but gorse kept an exemption and farmers kept it (H-057).
- **D** (Gilles, 15 Dec 2026: "catle wire fences is 100% NZ culture") Field boundaries are post-and-wire fences: timber posts, several plain wires, a wire gate or a five-bar timber gate at each paddock. Wire fences, not walls, for every rural edge. Mix in lengths of clipped or ragged gorse hedge along roads (H-057), yellow-flowered in spring.
- **U** Shelter belts of macrocarpa or pines around homesteads; planting dates near Oamaru need a source. The borough planted both kinds in 1895 (H-088). Keep them near buildings rather than as forest.
- **V** Cape Wanbrow was planted on Arbor Days from 1892 to 1896: fenced plots of about half an acre, then every piece of ground the borough could get there (H-088). **U** What stood there: pines, macrocarpa and other cypresses, oak, ash, elm, sycamore and poplars are named in the Arbor Day report of 1895, which does not say where they were planted. **U** Where the plots lay and how much lived to 1914. The rest of the Cape stays tussock.
- **U** Whether the downs next to the town were in pasture, crop or tussock in 1914. Tussock on Cape Wanbrow and rough slopes is fine; level paddocks should read as grazed pasture or crop stubble, not as uniform green or uniform tussock (`AGENTS.md` §3.2).
- **D** Life: sheep in mobs with a working dog and a man on horseback or foot; a farm cart or dray on a dirt road with a wheel rut each side and grass down the middle; a homestead with a corrugated-iron roof and a chimney, a shed, a windmill or water tank (windmill U); a few cattle; magpies are not yet an assumption (introduction dates U); larks, harrier hawks overhead (U).
- **V** Harvest: stooks drying in the paddocks in February, farmers busy with the harvest through February and into March, new wheat sold from early February (H-066).
- **V** Tuesday is stock-sale day at Waiareka Railway Junction, just inland of the town (H-065): sheep and cattle on the inland roads that morning, drovers and dogs (droving itself D).
- **D** Seasons on the land: summer stubble and dust after the grain harvest (Feb-Mar, H-066), autumn brown, winter mud and frost in gateways, spring lambs and gorse flower.
- **D** Sounds: wind first, then sheep, a dog's whistle and bark, a gate chain, distant surf toward the coast, a train across the paddocks.

## 4. Day and week rhythm

### 4.1 Day types

| Day type | What changes | Status |
|---|---|---|
| Ordinary weekday | Shops open; full horse traffic in business hours; trains about 12-16 movements (H-037) | V |
| Tuesday | Ordinary weekday plus the Waiareka stock sale: stock on the inland roads in the morning, more farmers in town (H-065) | V (sale); D (effects) |
| Thursday: shop half-holiday | Shops shut Thursday afternoon and the street goes quiet; chemists may reopen 7-9 p.m.; wharf, railway and factories work as usual. In a holiday week it can move or be dropped (H-028) | V |
| Saturday | Shops open until 10 p.m.; the whole town turns out in the evening, crowds parade Thames Street; pipe band marching on special nights (H-026) | V |
| Sunday | No trains (H-037); shops shut; church bells and churchgoers morning and evening (bells U); almost no carts | V in part |
| Market or sale day | No town market found for 1914. Stock sales were at Waiareka on Tuesdays (H-065); `gameState.ts` calling Saturday a market day is wrong (G-06) | V |
| Day before a holiday | Shops open until 9 p.m.; Good Friday, Easter Saturday and Easter Monday shut (H-028) | V |
| Holidays and events | New Year picnics, Easter Monday carnival and regatta, A&P Show in November, Horse Parade in September, 5 Aug and 17 Aug 1914 war days: see `RACE_DAYS.md` (VR and H sources there) | V per `RACE_DAYS.md` |

### 4.2 The hours of an ordinary weekday (D unless tagged)

| Time (NZ Mean Time, H-051) | Streets |
|---|---|
| Before dawn | Empty, except at the wharf when a steamer is in: lamps, winches and carts at 2-5 a.m. are normal (H-059); gas lamps lit (H-009); night-soil cart at night (H-032 V for Invercargill, a no-licence town); street sweeper raising dust after midnight (H-036 V for Wellington) |
| 6-8 a.m. | Milk and baker's carts, men walking to work, first goods train, smoke rising from chimneys |
| 8-9 a.m. | Shops open (a dentist's hours 9 a.m.-5 p.m., H-062), blinds and awnings down, shopkeepers sweeping footpaths, children walking to school |
| 9 a.m.-noon | Busiest business traffic: drays to the harbour stores, farmers in town, shoppers |
| Noon-1 p.m. | Midday lull; Post Office clock strikes noon (bells V H-052, striking U) |
| 2-3 p.m. | Express trains in each direction (H-037): cabs and taxis at the station, a stir in Thames Street |
| 3-4 p.m. | School out: children and dogs in the streets |
| 5-6 p.m. | Shops close (closing time U), men walking home, carts heading out of town |
| Dusk | Lamplighter's round (the Borough's lamplighter, H-064; the route D), gas lamps lit one by one (H-009), lit windows in houses, chimney smoke |
| Evening | Quiet except Saturday (H-026); a band in Thames Street on holiday evenings (H-027) |

### 4.3 Bells and clocks

- **V** Post Office clock and chimes: four chiming bells and one hour bell, started in September 1903 (H-052). A modern article says the clock rang every 15 minutes; whether it chimed the quarters in 1914 is U.
- **D** Build: the hour bell strikes the game hour from the game clock (one stroke per hour), audible across the town centre and fading with distance; quarter chimes only once the quarter-chime fact is V. The current random two-note chime every 22-36 s (`audio.ts` `playCivicBellChime`) goes.
- **U** Church bells: until sourced, one generic bell before Sunday morning and evening services only, never on weekdays except the 5 Aug 1914 war night if a source shows it.

### 4.4 Seasons and weather

- **V** Southern Hemisphere 45° S; seasons, daylight and weather probabilities come from `climate.ts`; NZ Mean Time (H-051).
- **D** Summer: white dust from wheels, hot verandas, the radiator boiling (H-034). Winter: short days (sunset about 4.30 p.m. on 22 June per `RACE_DAYS.md`), mud, frost, lamps lit by late afternoon, more chimney smoke. The sea wind is the constant: flags, dust and smoke all lean the same way.

### 4.5 The year 1914 (V rows read in the 1914 papers)

| When | What | Status |
|---|---|---|
| January | New Year: picnics and sports (Dunedin's Caledonian sports on New Year's Day; Oamaru's own U) | U |
| February | Stooks in the paddocks; first new wheat sold; harvest starts (H-066) | V |
| 5 March | Pukeuri freezing works opening, over 1,000 guests (H-067) | V |
| March | Harvest in full; farmers too busy to draft lambs (H-066) | V |
| 9-13 April | Easter: shops open till 9 p.m. Thursday 9th, shut Friday, Saturday and Monday; regatta on Saturday 11th with HMS Pyramus in port (H-028, H-061) | V |
| From 18 May | The big overseas meat ships start calling (H-060) | V |
| Winter | Picture shows at the Opera House, 6d and 1s (H-069); short days, lamps early | V / D |
| 5 and 17 August | War news; troop train (H-042, H-043) | V |
| 1 October | Kurow races: special trains leave at 8 and 8.40 a.m. (H-069) | V |
| 19-20 November | North Otago A&P Show, cold wind on the first day (H-069) | V |
| 24 November | Special stock train to the Dunedin Show, 1.10 p.m. (H-065) | V |
| 10 December | Election polling day: half-holiday from noon, hotels shut noon-7 p.m. (H-028) | V |
| 25 December | School picnics in the district (H-069) | V |
| 31 December | Half-holiday moved to Friday 1 January (H-028) | V |

## 5. Waiting on Gilles's old-photo review (T-002) and archive access (T-001)

Leave these open until the photos or archives are read; then move each to V or drop it:

- Residential street look: fences, gardens, house types near Severn Street and the South Hill (2.5).
- Ordinary weekday closing hour and Saturday-night hours in 1914 (the half-holiday is now V: Thursday).
- Which churches had bells, and whether the Post Office chimed the quarters in 1914 (4.3).
- Countryside: shelter belts, windmills, what grew on the downs (harvest months now V) (3).
- Gasworks location, quarry carts, the lamplighter's route (the lamplighter himself is V).
- Street-level dress and who is about at each hour: the photos are the best source.

Papers Past opens in the Mac's built-in browser (15 Dec 2026; RESEARCH_ACCESS.md on `qa`). Next mining targets there: the Oamaru Mail's local column (page 4, untitled) for street incidents and mood; Saturday-evening shop advertisements for closing hours; the Union Company sailings advertisements for the weekly steamer pattern; Wise's directory for shop positions. Culture Waitaki is still needed for photographs.

## 6. Gap list: the game today against this file (read from `src/` on 15 Dec 2026, main fb7f736)

| ID | Zone | Gap | Where |
|---|---|---|---|
| G-01 | All | The date is computed (`weekday`, `isMarketDay`, `isSunday`) but nothing reads it. Traffic, crowds and shops are the same at every hour and on every day; only the kiwi grudge reads night. Sound reads the hour, weekday and place since 24 Dec (C-059, `streetRhythm()` in `streetSounds.ts`) | `gameState.ts`, `climate.ts`, `oamaruTraffic.ts` |
| G-02 | Thames St | The civic chime is a random two-note bell every 22-36 s, tied to no clock. The Post Office had an hour bell and chimes from 1903 (H-052) | `audio.ts` `playCivicBellChime` |
| G-03 | Churches | No church in the game: St Luke's (new spire 1913), St Paul's and St Patrick's (no main dome in 1914) are all missing | `oamaruWorld.ts` |
| G-04 | Countryside | Partly done 24 Dec (C-157): land, two roads and a farm track with a gate at each mouth, paddock fences, gorse lengths, cottages and villas with their wash-houses and privies, and a homestead now lie beyond the fence. Still missing: stock and farm traffic out there, horse paddocks, kitchen gardens and ponds (Gilles, 24 Dec; natural ponds H-112, A-054), gorse in flower, seasons on the paddocks. Before: Paddocks are tussock and grass with the new edge fence; no gorse hedges, gates, homestead, farm cart traffic or working dog with a mob outside the race gags | `oamaruWorld.ts`, `boundaryFence.ts`, `oamaruTraffic.ts` |
| G-05 | Residential | Done 24 Dec (C-113): chimneys smoke by hour, season and kind of building. Left: the day of the week (cold offices on Sunday), with C-057 | `render/chimneySmoke.ts` |
| G-06 | Saturday | `gameState.ts` calls every Saturday a market day, with no source. The verified Saturday is the evening crowd until 10 p.m. (H-026); the sale day is Tuesday at Waiareka (H-065); Thursday afternoon is the shop half-holiday (H-028) | `gameState.ts` |
| G-07 | Public Gardens | No Public Gardens or band rotunda (1876, rotunda 1912-13, H-056) | not in map |
| G-08 | Station | Partly done 24 Dec (C-026): goods and yard trains cross Thames Street from one timetable, none on Sunday. Still missing: the expresses at about 2-3 p.m. and the other passenger trains (no rolling stock yet) | `railway.ts` |
| G-09 | Street work | No street sweeper or water cart, no swept manure heaps, no shop blinds going up and down with opening hours | `oamaruTraffic.ts`, `oamaruWorld.ts` |

| G-10 | Wharf | Ships are not on a schedule: about four steamer calls a week, any hour including small hours, each staying hours to a day; occasional big meat ship from May (H-059, H-060) | `oamaruTraffic.ts` |
| G-11 | Thames St | No lamplighter; lamps switch on together. Should come on one by one along his round at dusk (H-064) | `oamaruWorld.ts` |
| G-12 | Thames St | Done 25 Dec (U-069): 24 young planes in white guards, bare in winter, with shade; no tree in any other street. They stand from 27 June 1914 on (A-038, Gilles's choice); before that the street has no tree | `vegetation.ts` |
| G-15 | Gardens and houses | No gardens, orchards or hedges round the houses, in town or beyond the fence; no trees of the Public Gardens (H-091, with G-07) | `countryHouses.ts`, `vegetation.ts` |
| G-13 | Thames St | Shop signs are invented or generic; 1914 names now exist (H-062). Replace invented names; keep plain trade signs where no name fits | `oamaruWorld.ts` |
| G-14 | Harbour | No fishing boats or yachts at moorings (H-061) | `oamaruWorld.ts` |

Issues in `ISSUES.md` (15 Dec): G-01 and G-06 = C-057; G-02 and G-03 = C-107; G-04 = C-112; G-05 = C-113; G-07 = C-114; G-08 = C-026; G-09 = C-063; G-10 and G-14 = C-110; G-11 = C-111; G-12 and G-13 = C-066. Order and dates: the Schedule section of `ISSUES.md`.

Top five for the next building passes, in order: G-01 (the rhythm table, which everything else reads), G-02 (Post Office hour bell), G-03 (the three churches), G-04 (countryside hedges, gates and life), G-05 (chimney smoke).
