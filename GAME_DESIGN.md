# Oamaru 1914 — Game Design & Principles

**Version:** `v1.9.0` · **Authors:** Gilles DEMANEUF & AIStudio  
**Related Docs:** [`HISTORY.md`](./HISTORY.md) (Historical Accuracy Register) · [`ISSUES.md`](./ISSUES.md) (Shared Bug Ledger) · [`TOUCHES.md`](./TOUCHES.md) (Script & Cinematography Touches) · [`PERSONALITIES.md`](./PERSONALITIES.md) (Character & Voice Profiles) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md) (Version & Fixes Log) · [`IDEAS.md`](./IDEAS.md) (Idea Statuses & Roadmap) · [`PLATFORM.md`](./PLATFORM.md) (Desktop & Mobile) · [`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md) (Visual Pass Spec)

---

## 1. Game Concept & Core Loop

**Oamaru, 1914** is a historical 3D driving simulation of a **1914 Ford Model T Touring** navigating the Victorian Whitestone streets, harbour, and hills of Oamaru, New Zealand. It pairs mechanical fidelity—hand cranking, spark advance, planetary pedals, and thermosyphon cooling—with a living 1914 town and dry British/Otago humour.

### Core Gameplay Loop
1. **Start Card & Four-Layer HUD** — Launch card displays `v1.9.0`, authors, GitHub link, and three direct choices: **Learn with Arthur** (shotgun guided lap), **Free drive** (open Pre-Race streets), or **Race** (sealed circuit, 11-entrant Start Grid). While driving, four clean layers stay separated: **Instruments** (`InstrumentPill`, `MinimapOverlay`), **Live Hands** (`LiveHandsStrip` / `MobileTouchControls`), **Narrative** (top-right `ObjectiveChip` + single bottom-centre `CaptionLine`), and **Workshop** (`Esc` / `Pause` tabbed sheet freezing simulation & audio cleanly).
2. **Start the Model T** — Switch on the trembler-coil ignition (`I`), retard the spark lever (`Q`) to avoid crank kickback, pull the front hand-crank (`C`), and adjust the hand throttle—demonstrated live by Mechanic Arthur during the Pre-Race passenger tour.
3. **Master the Planetary Gearbox** — Switch (while parked inside **Pause → Driving Setup**) between accessible **WASD** driving and authentic **3-Pedal** control (`Shift` Low pedal, `X` Reverse pedal, `S` Brake pedal, `Space` Park/Neutral/High clutch lever).
4. **Guided Tour, Passengers & Errands** — Ride shotgun with Mechanic Arthur (`src/sim/arthurTour.ts`) for a full voiced circuit tour with local gossip, landmark commentary, bagpiper humour, and nocturnal Kiwi warnings before stepping into the driver's seat at the arrival line; ferry 5 distinct personalities (`src/sim/passengers.ts`, with Baa-bara the Merino Sheep riding as the sole Race-legal passenger across all boarding/jump paths using expressive bleat audio and film-style bottom subtitles); and complete 4 multi-stop Pre-Race chauffeur errands (`src/sim/errands.ts`).
5. **Explore Seasons, Heritage, Milestones & Circuit Races** — Drive across changing Southern Hemisphere weather and time-of-day, read 21 clickable historical building plaques (`src/sim/historicalBuildings.ts`) inside **Pause → Map & Journal**, unlock 6 Oamaru 1914 milestones (`src/sim/achievements.ts`), keep your Courtesy Score (`0–100`) high, capture 1914 postcard snapshots (`F2` / `F12`), enter Photo mode, and record video from any camera angle.

---

## 2. Scene, Geography & Living World

### Historic City of Oamaru (1914)
- **Victorian Whitestone Precinct**: 30+ limestone and brick buildings along **Harbour, Thames, Itchen, and Severn Streets**, reflecting **dry (no-licence, 1906–1960) 1914 Oamaru** and `HISTORY.md` (`Criterion` Temperance Hotel `H-010`, `Star & Garter`, `Queen’s Hotel`, `Union Bank of Australia`, `Bank of New Zealand` `H-012`, `Bank of New South Wales`, `National Bank` `H-013`, `Chief Post Office` with its 1894 clock tower, `Oamaru Town Hall and Opera House`, `Oamaru Courthouse`, `Oamaru Athenaeum`, `Oamaru Mail`, NZ Loan & Mercantile, Harbour Board Offices, `Connell & Clowes`, `A. H. Maude`, `Dalgety, Rattray & Co.`, `Neill Brothers`, `J. G. Flett`, `N.Z. Elevator Company`, and plain period trade signs; 21 landmarks documented with clickable architectural plaques).
- **Harbour & Sumpter Wharf**: Working port with coastal steamer *SS Oamaru*, breakwater mole, timber wharf decking, customs bond store, and 3 ft 6 in (`1.067 m`) NZR harbour siding with active steam train crossings (no anachronistic urban street tramway or overhead trolley wires).
- **Cape Wanbrow Ridge & Summit Lookout**: 12% uphill climb past Merino sheep paddocks to the plain Oamaru stone summit lookout pavilion—requiring Low gear and careful thermosyphon heat management.
- **Surfaces & Traction (`TRACTION_BRAKE_TABLE` in `src/sim/physics.ts`)**: Limestone macadam, bluestone cobbles, Otago gravel, muddy rail ruts, timber wharf planks, Otago tussock/dry verges, and deep potholes. Per-axle load transfer and friction-circle limits (`dry macadam > dry cobbles > Otago gravel > wet cobbles > mud`) govern 30×3 / 30×3.5 clincher grip: normal cruising stays crisp and zero-slip, while excessive cornering speed or hard rear-only braking triggers controllable understeer, rear slides, brake lockup (`rearLockup`), dark tyre tracks, surface-tinted spray, `tyreScrub` audio, and subtle camera shake.

### Dynamic Climate, Seasons & Time of Day (`src/sim/climate.ts`)
- **Southern Hemisphere Astronomy (45.1°S)**: Day-of-year (`1–365`) controls accurate Oamaru daylight duration (summer ~15.4h vs winter ~8.8h) and diurnal ambient temperature.
- **Five Weather Modes + Auto**: `Sunny`, `Overcast`, `Coastal Rain` (wet road reflections, reduced grip, active windscreen wiper), `Winter Snow` (snow-covered roofs/ground, breath/cold cranking), and `Nor'wester Wind`, plus seasonal `Auto` selection.
- **Time Presets**: Dawn, Noon, Dusk, and Night with flickering 1914 cast-iron **municipal gas streetlamps** (`H-009`), telegraph/telephone poles with glass insulators (no municipal electricity mains in 1914, `H-003`), magneto-lit brass headlamps, and glowing shopfront windows.

### Traffic, Wildlife & Street Interactions (`src/sim/oamaruTraffic.ts`)
- **Shared 1914 Roadways**: Horse-drawn drays (including the **North Otago Brewery** out-of-town export dray, `H-011`), period touring cars, cyclists, a 3 ft 6 in NZR harbour steam locomotive, and a Highland bagpiper marching near the precinct.
- **Articulated Townsfolk & Animals**: Sidestepping pedestrians, chasing/barking dogs, Merino sheep, goats, and street cats—all modelled with grounded, solid bouncing physics collisions (`notifyActorCollision`) and AI lookahead/lane separation.
- **Pre-Race vs. Race Set-Pieces**: In **Pre-Race**, side-street blockades sit half-built with clear centre lanes, players can begin in the passenger seat while **Mechanic Arthur** demonstrates the Model T and drives a full narrated circuit lap before handing over the wheel at Harbour Street, Constable Finch runs the Thames North speed trap, and a nocturnal Kiwi occasionally darts across lit roads after dark—trying to run it down triggers a last-second evasion leap and a **browser-persisted town-wide grudge** (`localStorage`: chasing crowds/animals, `"we remember you!"` callouts, warning rifle cracks & sparks, and carved Māori lances embedding in the Model T coachwork) cleared only by stopping beside Constable Finch on Thames North. In **Race**, barricades lock flush, **only Baa-bara may ride aboard**, speed-scolding gives way to spectator cheers and Constable Finch waving drivers cleanly onward, and all **11 competitors**—your Model T, **3 generic touring cars**, **2 Edwardian bicycles**, and **5 articulated racing animals (horse, sheep, dog, goose, cat)**—line up across 3 staggered rows on the Harbour Street Start / Finish grid for a **3-2-1-GO** flag-drop launch directed by a kerbside Race Marshal while the **North Otago Brewery Dray** hauls export casks past the harbour rail approach, tipping loose oak export casks onto the roadway. Leading late in the lap triggers a rolled 3-challenger catch-up surge calibrated so a front-running player faces **no better than ~50% odds of winning**, culminating in a full `1st/11` Official Trial Standings modal. See [`TOUCHES.md`](./TOUCHES.md), [`PERSONALITIES.md`](./PERSONALITIES.md), and [`HISTORY.md`](./HISTORY.md).

---

## 3. Cinematography & Scene Direction

The visual and acoustic direction aims for **lived-in 1914 coastal Otago realism with painterly charm**—grounded, atmospheric, and humorous, **without going overboard** into heavy post-processing bloat or sterile perfection.

### Camera Framing & Movement
- **Four Driving & Scenic Views (`1–4`)**: Driver/Passenger Cockpit (conflict-free head-look via RMB/MMB drag with pointer lock while held, `KeyB` quick over-the-shoulder look-back clamped to `±105°`, `KeyZ` recentre, Gamepad right stick, mobile 1-finger canvas drag, and opt-in Gyro Look; spring-returns smoothly on release), Chase cam, Bonnet cam (supports the same free head-look), and automated **Cinema Director Orbit** (`createCinemaDirector`).
- **Cinema Director Cuts**: Alternates roadside passes, upper-verandah balconies, pedestrian eye-level, rolling quarter-rear tracking, and rival-passenger perspectives, checking line-of-sight clearance so stonework never blocks the car.
- **Independent Angle Recording, Photo Mode & Period Snapshots**: Built-in WebM video capture (`480p@15fps` on software GL, `720p@30fps` on hardware GL) records from any selected camera angle independently of the viewport camera currently being driven, named **Photo Mode** hides HUD chrome with a crisp `PHOTO MODE` / `REC · PHOTO MODE` badge, and **Period Postcard Snapshots (`F2` / `F12` or `Save Postcard`)** export a cream archival postcard PNG stamped with the nearest historical building, 1914 date/time, weather, and speed.
- **Period Lens Discipline**: Measured focal lengths (~46°–50° for orbit/chase) keep Victorian limestone facades upright rather than fish-eye bowed.

### Light & Surface Effects (Restrained, Not Overdone)
- **Outdoor Atmosphere (`outdoorSky.ts`, `heightFog.ts`)**: Procedural sky-dome and outdoor PMREM environment reflections matched to solar elevation, height-layered harbour mist, and a car-following 2048² orthographic shadow box—explicitly avoiding town-wide bloom or heavy motion blur that blows out Whitestone.
- **Quality & HUD Toggles**: `Realistic` mode (pixel ratio up to 2×, exposure `1.0`) vs brighter `Fun` mode (1.5× cap, exposure `1.14`) selectable inside **Pause (`Esc`) → Settings**, plus `KeyU` to cycle Full/Minimal HUD while keeping `InstrumentPill` visible.
- **No Boring Overclean Facades**: Limestone blocks, brick piers, and corrugated iron carry mortar variation, cornice soot streaks, damp plinth moss, chipped generic 1914 period handbills (`PUBLIC NOTICE`, `WOOL SALE`, `AUCTION`, `TO LET`, `LOST DOG`), open shopfront doors, and raised-sash open windows.

### Sea, Grass, Trees & Painted Flowers
- **No Flat Blue Sea (`waterSurface.ts`)**: Subdivided South Pacific harbour mesh displaced by dual low swells, scrolling procedural ripple normals, deep harbour slate (`#264859`), and sky-tinted Fresnel glint.
- **No Uniform Flat Green Grass (`textures.ts`)**: Paddocks and verges blend sun-baked North Otago tussock, dry limestone gravel edges, damp wheel-rutted mud, and seasonal snow tinting.
- **Detailed Trees & Painted Flowers**: Local silhouettes—crossed cards for *Cordyline australis* cabbage palms and coastal macrocarpa shelterbelts plus saplings in white-slatted guards—paired with **hand-painted folk-style flowers** and verandah planter boxes whose tactile painted character is preserved.

### Soundscape, Natural Voices, Local Accents & Humour
- **Living Town & Mechanical Audio (`audio.ts`)**: Procedural 4-cylinder flathead chug, starter cranking, brass bulb horn, timber dray wheels, horse hooves, coastal gulls, harbour wash, constable whistles, sheep bleats, and spatial Highland bagpipes (which silence immediately when the piper is knocked down).
- **Natural Voices & Local Accents (Nothing Mechanical)**: Spoken street chatter, constable scoldings, and piper-hit reactions (`streetVoices.ts`) rank neural/natural `en-NZ`, `en-AU`, `en-GB`, and `en-SC` voices first, explicitly filter out robotic desktop voices, and keep period speech cadence warm and un-mechanical.

---

## 4. Tone & Dead-Pan Humour

The game uses **understated, dead-pan British/New Zealand humour** grounded in 1914 Oamaru life:
- **Street Banter & Scoldings**: Citizens comment casually on Otago wool prices, steamers at Sumpter Wharf, and motorcar novelty—or scold reckless driving, gravel skids, horn spamming, livestock spooking, and knocking down the bagpiper (*"Good gracious—you've silenced the Highlander!"*).
- **Passenger Personalities**: A Merino sheep bleats with excitement at 20 mph; a truant schoolboy urges you to race the rival red tourer and the bagpiper; a sea captain treats the Model T like a coal-free steam tug.
- **Period Automotive Quirks**: Hand-crank wrist kickback if you forget to retard the spark, thermosyphon steam boiling if you lug uphill in High gear, and unburnt-petrol exhaust backfires when snapping the throttle shut.

---

## 5. Design Principles

1. **Historical Authenticity First**: Authentic Model T controls, Southern Hemisphere sun/seasons, and real 1914 Oamaru buildings—made approachable through `WASD` mode and Mechanic Arthur's guided tour.
2. **Restrained Craft Over Bloat**: Rich procedural weathering, outdoor light, moving sea, varied grass, detailed trees, and painted flowers without noisy post-processing stacks.
3. **Respectful, Warm Personality**: Dry British/NZ humour and characterful local voices—never robotic, loud, or gimmicky.
4. **Solid World Integrity**: Characters, vehicles, and props sit cleanly on terrain with solid physical collision response rather than ghosting or merging.
5. **Accessible Anywhere**: Runs directly in desktop and mobile browsers (`WorkshopSheet` + `LiveHandsStrip` + `MobileTouchControls`) with automatic software-GL fallback so lower-end GPUs stay playable.
