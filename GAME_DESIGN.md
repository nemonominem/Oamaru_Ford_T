# Oamaru 1914 — Game Design & Principles

**Version:** `v1.9.0` · **Authors:** Gilles DEMANEUF & AIStudio  
**Related Docs:** [`HISTORY.md`](./HISTORY.md) (Historical Accuracy Register) · [`ISSUES.md`](./ISSUES.md) (Shared Bug Ledger) · [`TOUCHES.md`](./TOUCHES.md) (Script & Cinematography Touches) · [`PERSONALITIES.md`](./PERSONALITIES.md) (Character & Voice Profiles) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md) (Version & Fixes Log) · [`IDEAS.md`](./IDEAS.md) (Idea Statuses & Roadmap) · [`PLATFORM.md`](./PLATFORM.md) (Desktop & Mobile) · [`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md) (Visual Pass Spec)

---

## 1. Game Concept & Core Loop

**Oamaru, 1914** is a historical 3D driving simulation of a **1914 Ford Model T Touring** navigating the Victorian Whitestone streets, harbour, and hills of Oamaru, New Zealand. It pairs mechanical fidelity—hand cranking, spark advance, planetary pedals, and thermosyphon cooling—with a living 1914 town and dry British/Otago humour.

### Core Gameplay Loop
1. **Start Card & Four-Layer HUD** — Launch card displays `v1.9.0`, authors, GitHub link, and three direct choices: **Learn with Arthur** (shotgun guided lap), **Free drive** (open Pre-Race streets), or **Race** (sealed circuit, 11-entrant Start Grid). While driving, four clean layers stay separated: **Instruments** (`InstrumentPill`, `MinimapOverlay`), **Live Hands** (`LiveHandsStrip` / `MobileTouchControls`), **Narrative** (top-right `ObjectiveChip` + single bottom-centre `CaptionLine`), and **Workshop** (`Esc` / `Pause` tabbed sheet freezing simulation & audio cleanly).
2. **Start the Model T** — Switch on the trembler-coil ignition (`I`), retard the spark lever (`Q`) to avoid crank kickback, pull the front hand-crank (`C`), and adjust the hand throttle—demonstrated live by Mechanic Arthur during the Pre-Race passenger tour.
3. **Master the Planetary Gearbox** — Switch (while parked inside **Pause → Driving**) between accessible **Simple** driving (`W`/`Up` accelerate, `S`/`Down` brake & reverse, `A`/`D` steer; gears shift automatically) and **Authentic 1914** control (`Shift` Low pedal, `X` Reverse pedal, `S` Brake pedal, `Space` Park/Neutral/High lever).
4. **Guided Tour, Passengers & Errands** — Ride beside Mechanic Arthur (`src/sim/arthurTour.ts`) for a full voiced circuit tour with local gossip, landmark commentary, bagpiper humour, and nocturnal Kiwi warnings before stepping into the driver's seat at the arrival line; ferry 5 distinct personalities (`src/sim/passengers.ts`, with Baa-bara the Merino Sheep riding as the sole Race-legal passenger across all boarding/jump paths using expressive bleat audio and film-style bottom subtitles); and complete 4 multi-stop Pre-Race chauffeur errands (`src/sim/errands.ts`).
5. **Explore Seasons, Heritage, Milestones & Circuit Races** — Drive across changing Southern Hemisphere weather and time-of-day (**Pause → World**), read 20 clickable historical building plaques (`src/sim/historicalBuildings.ts`) inside **Pause → Journal**, unlock 6 Oamaru 1914 milestones (`src/sim/achievements.ts`), keep your Courtesy Score (`0–100`) high, capture 1914 postcard snapshots (`F2`), enter Photo mode, and record video from any camera angle (**Pause → Camera**).

6. **Who is playing, and company in the car** — Whoever is finished in the cast (`src/sim/roster.ts`, `U-075`) can be chosen on the start card; with one such driver the question is not asked. **Gilles and Amanda are never apart** (`U-079`, `PAIRS`): when one drives the other is beside them, in the Race too; when anybody else drives they are both on foot, walking the dogs on the Cape Wanbrow road, or both picked up and both behind. **Dogs ride behind.** One exception, chosen in the Journal under Passengers: Amanda drives with Teddy in front, and Gilles sits behind with the other dog. Dogs and other friends are picked up and set down with the passenger key; they have no destination and pay nothing. A fare, Baa-bara included, has the seat in front only if it is free, else one behind. In the lesson Arthur drives and the two of them sit behind him. One rule for every vehicle, `claims()` in `roster.ts`. **Archie Drysdale and Miss Upperlip** (`U-078`) can drive too. They talk to themselves at the wheel, each insults or laments the other on driving past, and Archie's wheel wanders a little, always the player's to correct, never in the Race or the lesson.
7. **What do you drive** — The Ford, or Searle's town bus (`U-077`, from the c.1914 photograph, H-092), chosen on the start card. The bus seats nine beside the driver, so friends, dogs and a fare can all come along. Arthur's lesson and the Race are always in the Ford. Colours, benches and the tail are guesses (A-039).

---

## 2. Scene, Geography & Living World

### Historic City of Oamaru (1914)
- **Victorian Whitestone Precinct**: 30+ limestone and brick buildings along **Harbour, Thames, Itchen, and Severn Streets**, reflecting **dry (no-licence, 1906–1960) 1914 Oamaru** and `HISTORY.md` (`Criterion` Temperance Hotel `H-010`, `Star & Garter`, `Queen’s Hotel`, `Union Bank of Australia`, `Bank of New Zealand` `H-012`, `Bank of New South Wales`, `National Bank` `H-013`, `Chief Post Office` with its 1894 clock tower, `Oamaru Town Hall and Opera House`, `Oamaru Courthouse`, `Oamaru Athenaeum`, `Oamaru Mail`, NZ Loan & Mercantile, Harbour Board Offices, `Connell & Clowes`, `A. H. Maude`, `Dalgety, Rattray & Co.`, `Neill Brothers`, `J. G. Flett`, `N.Z. Elevator Company`, and plain period trade signs; 20 landmarks documented with clickable architectural plaques).
- **Harbour & Sumpter Wharf**: Working port with a Union Company coastal steamer, breakwater mole, timber wharf decking, customs bond store, and 3 ft 6 in (`1.067 m`) NZR harbour siding worked by a small shunter (no anachronistic urban street tramway or overhead trolley wires).
- **Main line & Thames Street level crossing (C-026 part 2, first slice)**: One track runs from the shore north of the harbour, behind the Itchen Street terrace, and over Thames Street and Severn Street on the level. At Thames Street a keeper waits by his hut; when a train is due he walks to the kerb and holds a red flag out over the road (a red lamp after dark). Everyone waits: carts, cars, cyclists, walkers, Arthur's lap and, in the Race, the rivals. The player may drive past the flag, but the train is solid. A hold lasts about 20 s. Trains follow one timetable table (`TIMETABLE_1914`, busier in the afternoon, lighter on Saturday, none on Sunday); one timetable hour takes 150 s of play and the railway keeps to the hours around the one shown. Goods trains and yard trips run now; expresses and passenger trains wait for their rolling stock.
- **Troopers' Memorial (C-065)**: the South African War memorial stands in the middle of Thames Street at its north end, facing down the street, with about 5 m of road on each side. Everyone passes it left or right; in the Race it is a chicane straight after the corner from Severn Street. Each side is one vehicle wide in practice, so nobody overtakes there. It is solid from the lowest step. A lamp stands at each corner; the two beside the lion burn after dark with the street's gas lamps (H-064).
- **Off the wharf, into the harbour (`U-031`, `src/sim/harbourPlunge.ts`)**: no invisible wall at the water. Drive off the end or the open north side of Sumpter Wharf and the Model T tips over the lip, splashes, floats a moment and sinks nose first (engine dead, bubbles, the camera stays on the planks looking down). Nobody drowns: a dry surfacing line for whoever was aboard (Arthur, each passenger, or you alone; varied, never repeated back to back). Then a **Game over** card: *Restart here* (back on the planks 6 m from the edge, facing inland, engine off) or *Main menu*; in Race the result is *Retired (in the harbour)* with *Restart grid*. The moored steamer's hull is solid, so the south side beside it is a visible stop.
- **Cape Wanbrow Ridge & Summit Lookout**: 12% uphill climb past Merino sheep paddocks to the plain Oamaru stone summit lookout pavilion—requiring Low gear and careful thermosyphon heat management.
- **Surfaces & Traction (`ROAD` in `src/sim/physics.ts`)**: Limestone macadam, bluestone cobbles, Otago gravel, muddy rail ruts, timber wharf planks, Otago tussock/dry verges, and deep potholes. Per-axle load transfer and friction-circle limits (`dry macadam > dry cobbles > Otago gravel > wet cobbles > mud`) govern 30×3 / 30×3.5 clincher grip: normal cruising stays crisp and zero-slip, while excessive cornering speed or hard rear-only braking triggers controllable understeer, rear slides, brake lockup (`rearLockup`), dark tyre tracks, surface-tinted spray, `tyreScrub` audio, and subtle camera shake.

### Dynamic Climate, Seasons & Time of Day (`src/sim/climate.ts`)
- **Southern Hemisphere Astronomy (45.1°S)**: Day-of-year (`1–365`) controls accurate Oamaru daylight duration (summer ~15.4h vs winter ~8.8h) and diurnal ambient temperature.
- **Five Weather Modes + Auto**: `Sunny`, `Overcast`, `Coastal Rain` (wet road reflections, reduced grip; no wiper, which a 1914 Touring did not have), `Winter Snow` (snow-covered roofs/ground, breath/cold cranking), and `Nor'wester Wind`, plus seasonal `Auto` selection.
- **Time Presets**: Dawn, Noon, Dusk, and Night with flickering 1914 cast-iron **municipal gas streetlamps** (`H-009`), telegraph/telephone poles with glass insulators (no municipal electricity mains in 1914, `H-003`), gas-lit head lamps with kerosene side and tail lamps (`H-083`), and glowing shopfront windows.

### Traffic, Wildlife & Street Interactions (`src/sim/oamaruTraffic.ts`)
- **Shared 1914 Roadways**: Horse-drawn drays (including the **North Otago Brewery** out-of-town export dray, `H-011`), period touring cars, cyclists, a 3 ft 6 in NZR harbour steam locomotive, and a Highland bagpiper marching near the precinct.
- **Articulated Townsfolk & Animals**: Sidestepping pedestrians, chasing/barking dogs, Merino sheep, goats, and street cats—all modelled with grounded, solid bouncing physics collisions (`notifyActorCollision`) and AI lookahead/lane separation.
- **The ball on the green** (`U-083`, `dogPlay.ts`): stop at the green on the Cape Wanbrow road and somebody throws a ball for the dogs; three fetch, one has her own plans, one is too old to notice at once. The rounds go sit and wait, throw or pretend to, race, bring back, "drop it", each with the dogs' own habits (`U-084`) and called aloud by Gilles and Amanda (`dogCalls.ts`). A pause to look at, with no score and no effect on driving, and never in the Race.
- **Pre-Race vs. Race Set-Pieces**: In **Pre-Race**, side-street blockades sit half-built with clear centre lanes, players can begin in the passenger seat while **Mechanic Arthur** demonstrates the Model T and drives a full narrated circuit lap before handing over the wheel at Harbour Street, Constable Finch runs the Thames North speed trap, and a nocturnal Kiwi occasionally darts across lit roads after dark—trying to run it down triggers a last-second evasion leap and a **browser-persisted town-wide grudge** (`localStorage`: chasing crowds/animals, `"we remember you!"` callouts and shouting passers-by; no weapons, `C-089`) cleared only by stopping beside Constable Finch on Thames North. In **Race**, barricades lock flush, **only Baa-bara may ride aboard**, speed-scolding gives way to spectator cheers and Constable Finch waving drivers cleanly onward, and all **11 competitors**—your Model T, **3 generic touring cars**, **2 Edwardian bicycles**, and **5 articulated racing animals (horse, sheep, dog, goose, cat)**—line up across 3 staggered rows on the Harbour Street Start / Finish grid for a **3-2-1-GO** flag-drop launch directed by a kerbside Race Marshal while the **North Otago Brewery Dray** hauls export casks past the harbour rail approach, tipping loose oak export casks onto the roadway. Leading late in the lap triggers a rolled 3-challenger catch-up surge calibrated so a front-running player faces **no better than ~50% odds of winning**, culminating in a full `1st/11` Official Trial Standings modal. See [`TOUCHES.md`](./TOUCHES.md), [`PERSONALITIES.md`](./PERSONALITIES.md), and [`HISTORY.md`](./HISTORY.md).

---

## 3. Cinematography & Scene Direction

The visual and acoustic direction aims for **lived-in 1914 coastal Otago realism with painterly charm**—grounded, atmospheric, and humorous, **without going overboard** into heavy post-processing bloat or sterile perfection.

### Camera Framing & Movement
- **Four Driving & Scenic Views (`1–4`)**: Driver/Passenger Cockpit (conflict-free head-look via RMB/MMB drag with pointer lock while held, `KeyB` quick over-the-shoulder look-back clamped to `±105°`, `KeyZ` recentre, Gamepad right stick, mobile 1-finger canvas drag, and opt-in Gyro Look; spring-returns smoothly on release), Chase cam, Bonnet cam (supports the same free head-look), and automated **Cinema Director Orbit** (`createCinemaDirector`).
- **Cinema Director Cuts**: Alternates roadside passes, upper-verandah balconies, pedestrian eye-level, rolling quarter-rear tracking, and rival-passenger perspectives, checking line-of-sight clearance so stonework never blocks the car.
- **Independent Angle Recording, Photo Mode & Period Snapshots**: Built-in WebM video capture (`480p@15fps` on software GL, `720p@30fps` on hardware GL) records from any selected camera angle independently of the viewport camera currently being driven, named **Photo Mode** hides HUD chrome with a crisp `PHOTO MODE` / `REC · PHOTO MODE` badge, and **Period Postcard Snapshots (`F2` or `Save Postcard`)** export a cream archival postcard PNG stamped with the nearest historical building, 1914 date/time, weather, and speed.
- **Period Lens Discipline**: Measured focal lengths (~46°–50° for orbit/chase) keep Victorian limestone facades upright rather than fish-eye bowed.

### Light & Surface Effects (Restrained, Not Overdone)
- **Outdoor Atmosphere (`outdoorSky.ts`, `heightFog.ts`)**: Procedural sky-dome and outdoor PMREM environment reflections matched to solar elevation, height-layered harbour mist, and a car-following 2048² orthographic shadow box—explicitly avoiding town-wide bloom or heavy motion blur that blows out Whitestone.
- **Quality & HUD Toggles**: `Realistic` mode (pixel ratio up to 2×, exposure `1.0`) vs brighter `Fun` mode (1.5× cap, exposure `1.14`) selectable inside **Pause (`Esc`) → Settings**, plus `KeyU` to cycle Full/Minimal HUD while keeping `InstrumentPill` visible.
- **No Boring Overclean Facades**: Limestone blocks, brick piers, and corrugated iron carry mortar variation, cornice soot streaks, damp plinth moss, chipped generic 1914 period handbills (`PUBLIC NOTICE`, `WOOL SALE`, `AUCTION`, `TO LET`, `LOST DOG`), open shopfront doors, and raised-sash open windows.
- **Dust and chimney smoke share one wind (`src/sim/render/airborne.ts`)**: dry summer roads trail dust behind cars and drays, wet and winter roads do not; chimneys smoke by the hour and the season. Both lean inland with the sea wind, and dust never blinds the driver.

### Sea, Grass, Trees & Painted Flowers
- **No Flat Blue Sea (`waterSurface.ts`)**: Subdivided South Pacific harbour mesh displaced by dual low swells, scrolling procedural ripple normals, deep harbour slate (`#264859`), and sky-tinted Fresnel glint.
- **No Uniform Flat Green Grass (`textures.ts`)**: Paddocks and verges blend sun-baked North Otago tussock, dry limestone gravel edges, damp wheel-rutted mud, and seasonal snow tinting.
- **Detailed Trees & Painted Flowers**: Local silhouettes from one table (`src/sim/vegetation.ts`, U-069): young planes in white-slatted guards along Thames Street, there from 27 June 1914 when the avenue was planted, bare until October (H-068), pines and cypresses in a fenced plot on the Cape, native shrubs on the Itchen Street bank, *Cordyline australis* cabbage palms and macrocarpa shelterbelts, each with its patch of shade, and a band of shade under every shop verandah, moving with the sun—paired with **hand-painted folk-style flowers** and verandah planter boxes whose tactile painted character is preserved.

### Soundscape, Natural Voices, Local Accents & Humour
- **Living Town & Mechanical Audio (`audio.ts`)**: Procedural 4-cylinder flathead chug, starter cranking, brass bulb horn, horse hooves and iron tyres that follow each cart and its road surface, a town background by hour and place (`streetSounds.ts`), the sea where the water is (far roar, breakers, water lapping on the piles), gull calls, dogs answering from streets away (`openAirSounds.ts`), constable whistles, sheep bleats, and spatial Highland bagpipes (which silence immediately when the piper is knocked down).
- **Natural Voices & Local Accents (Nothing Mechanical)**: Spoken street chatter, constable scoldings, and piper-hit reactions (`streetVoices.ts`) rank neural/natural `en-NZ`, `en-AU`, `en-GB`, and `en-SC` voices first, explicitly filter out robotic desktop voices, and keep period speech cadence warm and un-mechanical.

---

## 4. Tone & Dead-Pan Humour

The game uses **understated, dead-pan British/New Zealand humour** grounded in 1914 Oamaru life:
- **Street Banter & Scoldings**: Citizens comment casually on Otago wool prices, steamers at Sumpter Wharf, and motorcar novelty—or scold reckless driving, gravel skids, horn spamming, livestock spooking, and knocking down the bagpiper (*"Good gracious—you've silenced the Highlander!"*).
- **Passenger Personalities**: A Merino sheep bleats with excitement at 20 mph; a truant schoolboy urges you to race the rival red tourer and the bagpiper; a sea captain treats the Model T like a coal-free steam tug.
- **Period Automotive Quirks**: Hand-crank wrist kickback if you forget to retard the spark, thermosyphon steam boiling if you lug uphill in High gear, and unburnt-petrol exhaust backfires when snapping the throttle shut.

---

## 5. Design Principles

1. **Historical Authenticity First**: Authentic 1914 Model T controls, Southern Hemisphere sun/seasons, and real 1914 Oamaru buildings—made approachable through `Simple` mode and Mechanic Arthur's guided tour.
2. **Restrained Craft Over Bloat**: Rich procedural weathering, outdoor light, moving sea, varied grass, detailed trees, and painted flowers without noisy post-processing stacks.
3. **Respectful, Warm Personality**: Dry British/NZ humour and characterful local voices—never robotic, loud, or gimmicky.
4. **Solid World Integrity**: Characters, vehicles, and props sit cleanly on terrain with solid physical collision response rather than ghosting or merging.
5. **Accessible Anywhere**: Runs directly in desktop and mobile browsers (`WorkshopSheet` + `LiveHandsStrip` + `MobileTouchControls`) with automatic software-GL fallback so lower-end GPUs stay playable.

## 6. Game State, Scenarios & Saves (approved by Gilles, 4 Dec 2026)

One mechanism serves three uses: QA starting points, player saves, and staged roll-out of features. Ledger: U-028 (state format), U-029 (QA scenarios and step runner), U-030 (player saves).

### 6.1 The game-state record (U-028)
- A single versioned, plain-JSON record, `GameState`, with `schemaVersion`, `appVersion` and `seed`. Two functions own it: `captureState(): GameState` and `applyState(state: GameState): ApplyResult`. Every other feature (QA scenarios, player saves, share codes) goes through these two functions only; nothing writes sim internals directly.
- Contents: the whole environment, not just a location. Every field is optional in the record, but an omitted field takes a fixed, documented default, never the real clock, the browser, or a previous session, so the same record always gives the same scene:
  - **mode**: free drive, Arthur tour (with tour step), race (with race phase: grid, countdown, lap n).
  - **car**: position, heading, speed, gear and pedal state, handbrake, spark and throttle levers, ignition, engine cold, warm, running or stalled, lamps, hood up or down, and car status: fuel and radiator water, tyres, damage, mud and dust, and any fault the game models (when those exist; the record reserves the fields).
  - **people**: passenger aboard (id) and their trip; waiting passengers; Arthur tour phase; errand progress.
  - **date and calendar**: full date (day, month, 1914), day of week (market day, Sunday quiet), and any dated event the town reacts to.
  - **light**: time of day and the sun and moon position derived from date, time and Oamaru latitude; sky and cloud cover; gas street lamps lit or out; shop and window lights; car lamps (oil or acetylene) lit or out; fog and visibility.
  - **weather**: preset and intensity, rain, snow or frost, wind speed and direction, road wetness, mud and snow cover (which feed traction).
  - **characters**: Arthur (present, tour step, mood or grudge), passenger aboard and trip, waiting passengers, race rivals and their grid or lap positions, pedestrians, drays, horses and animals (by seed, or explicit positions and states).
  - **world**: season; traffic seed and, optionally, explicit actor positions (cars, drays, horses, pedestrians, animals).
  - **view**: camera mode, head-look, quality preset, HUD level.
- **Determinism**: all randomness in the sim draws from the seeded generator, so the same record plus the same inputs replays the same way.
- **Clean break points**: speech, Arthur lines and passenger lines restore at the start of the current step, never mid-utterance. Transient effects (skid marks, dust, splashes) are not saved.
- **Versioning**: `applyState` migrates older records it knows and refuses unknown or newer ones with a clear message. It never half-applies: validate first, then apply, then report what was applied and what was defaulted.
- **Size**: a typical record stays under about 4 KB so it fits in localStorage and in a short share code (compressed, base64url).

### 6.2 QA scenarios (U-029; dev builds only)
- A named library of records in `src/qa/scenarios/`, each with `id`, `title`, `purpose`, `reachableInPlay: true | false` and the issue IDs it serves.
- Loaded by URL (`?scenario=criterion-wall`) or by `window.__oamaruQa.loadScenario(idOrState)`; plus `captureState()`, `listScenarios()` and `stepSim(steps, dt)` that advances the whole simulation and renders a frame without real time passing (so QA works even when the tab is hidden or throttled).
- Never shipped in the public build (same gate as the QA hook, see C-013). A loaded scenario shows a small "QA scenario: <id>" tag so screenshots are labelled.
- **Reachable or not**: scenarios with `reachableInPlay: false` are legitimate (testing a feature before it is switched on for players, or isolating one system), but must be marked, and a fix verified only in such a scenario still needs one in-play check before it counts as verified.
- Starter set: `criterion-wall` (close-up of the Criterion / Harbour St facade, noon), `race-grid-go` (grid, 1 s before GO), `night-rain-thames`, `snow-traction` (snow, 25 mph, approaching a corner), `arthur-step-1` and `arthur-step-6`, `passenger-<id>-aboard` for each of the 5 passengers, `crank-start` (cold engine, ignition off), `phone-portrait-driving` (view and HUD only; the viewport itself is set by the tester), `passengers-busy-street` (start line, a street voice just starting a line, all 5 passengers waiting; serves C-045 and C-048).
- **Checks per scenario**: each scenario lists the checks it must pass (for example seatBoundsAudit, groundingAudit, speechAudit, its reference shot from C-044); one command runs every scenario with its checks after a build (C-034), so the library doubles as a regression suite.

### 6.3 Player saves (U-030)
- **Continue**: autosave to localStorage at safe moments (stopped or below 5 mph, not mid-speech, not during a race) and on leaving the page; the start shield offers "Continue" when a save exists.
- **Save slots**: 3 named slots in the Pause menu, with date, place and mode shown; Load asks for confirmation if the current drive is unsaved.
- **Share code**: export the current state as a short code or link that another player can open; nothing leaves the browser otherwise.
- Races are not saved mid-race (a race save restores to the grid).
- Achievements, errands and Arthur's grudge keep their existing storage; the save record references them, it does not duplicate them.

### 6.4 Feature roll-out
- New playable features can ship behind a flag that is on only in named QA scenarios until Gilles approves them for players; the scenario then becomes the feature's regression test.
