# AGENTS.md — Oamaru 1914 (LLM & Contributor Guide)

Welcome to **Oamaru, 1914** (`v1.9.4`, by Gilles DEMANEUF & AIStudio)—a browser-based 3D driving simulation of a 1914 Ford Model T Touring in Victorian Oamaru, New Zealand, built with **React 19, TypeScript, Vite, Tailwind CSS v4, and Three.js**.

Read this file first before modifying code or documentation.

---

## 1. How the Markdown Suite Works

Each `.md` file has one clear responsibility. Keep them synchronized whenever features, fixes, or platform capabilities change—never claim a feature is `done` unless it exists in `src/`.

| File | Role & When to Update |
|---|---|
| `README.md` | Project overview, commands, and quick navigation for humans & GitHub. |
| `ISSUES.md` | **Shared bug & historical-accuracy ledger** (`U-` owner, `C-` Claude QA/historian, `G-` Gemini agent). Read before planning; mark `fixed-unverified` (naming changed files + verification) after fixes. |
| `HISTORY.md` | **Historical-accuracy register for 1914 Oamaru** with cited sources and building/shop register. **Outranks `TOUCHES.md`, `GAME_DESIGN.md`, and `IDEAS.md` on questions of fact.** Never depict refuted or unverified claims as fact. |
| `HISTORY_SOURCES.json` | **Source log**, generated from `HISTORY.md` by `python3 tools/build_history_sources.py`: every finding with its sources split out and linked, for the planned freeze-and-point history cards. Never edit by hand; rerun the script after any `HISTORY.md` change. |
| `MOOD.md` | **Place bible**: what each zone of 1914 Oamaru and its countryside looks, sounds and feels like by hour, day and season, every line tagged verified/unverified/licence/design and cited to `HISTORY.md`, plus the gap list. **Read the zone's section before any world, traffic, audio or voice change**, and name in the PR which zone lines it serves. Sits under `HISTORY.md` on fact, above `TOUCHES.md` and `GAME_DESIGN.md` on mood. |
| `GAME_DESIGN.md` | **Executed** game design, 1914 setting, tone/humour, and **Cinematography & Scene Direction** guardrails. Add executed features here. |
| `TOUCHES.md` | **Granular script, slapstick, wildlife, mechanical, race-tension & cinematography touches** (e.g., Bagpiper cut-off, Kiwi night grudge, Baa-bara film subtitles, Pre-Race partial blockades, North Otago Brewery export casks). Read before altering gameplay or scene scripts so signature details are never reverted (subject to `HISTORY.md`). |
| `PERSONALITIES.md` | **Character & voice profiles** for all 5 passengers and key town figures (Arthur, Baa-bara, Mrs. Kensington, Tommy, Capt. Pike, Piper Angus, Constable Finch, North Otago Brewery Driver, Kiwi). |
| `docs/TECHNICAL.md` | **Technical paper** (read its **Working tips** first, at the top): engine decision, layers and single data sources, simulation/collision and rendering architecture, verification stages, proofs of concept and structural debts. Read before changing the engine, the simulation, collisions, rendering or the pipeline; update it in the same PR when such a decision changes. |
| `plans/visuals/PLAN.md` | Ordered Three.js shader/rendering pass architecture and strict visual boundaries (e.g., no town-wide bloom). |
| `FIXES_AUDIT.md` | Chronological release changelog (`v1.0.0` → `v1.9.4`) and regression fix audit. Append new fixes and bump versions here. |
| `IDEAS.md` | Feature backlog with verified statuses: **`done`**, **`partial`**, or **`not done`**. Update status and link to `GAME_DESIGN.md` / `PLATFORM.md` when shipped. |
| `PLATFORM.md` | Desktop & mobile touch capabilities, keyboard shortcuts, and hardware vs. software-GL matrix. |
| `QA.md` | Low-token headless Playwright **contact-sheet** QA workflow, `window.__oamaruQa` telemetry (spatial, audio, speech), reusable script template, and visual/functional regression checklist. |

---

## 2. Project & Codebase Map

- **`src/App.tsx`**: Top-level app state (`trialMode`, `cameraMode`, `recordCameraMode`, `controlMode`, `qualityMode`, `showHUD`, `weather`, `dayOfYear`, `timeHour`, `errandState`, keyboard shortcuts).
- **`src/components/`**:
  - `OamaruViewport.tsx`: Three.js WebGL renderer, camera modes (`cockpit`, `chase`, `bonnet`, `orbit` via `createCinemaDirector`), conflict-free head-look (RMB/MMB drag, `KeyB` look-back `±105°`, `KeyZ` recentre, Gamepad right stick, mobile 1-finger canvas drag & opt-in gyro), independent-angle WebM recorder, period 1914 postcard snapshot (`F2`), single `CaptionLine` + `ObjectiveChip` narrative layer, film-style bottom subtitles for Baa-bara, Kiwi grudge shouts & Finch stop-to-clear check, milestone evaluation/toasts, `window.__oamaruQa` runtime/audio/speech telemetry, software-GL fallback (`isSoftwareGl`), solid physics collisions, and HUD overlays.
  - `InstrumentPill.tsx` & `LiveHandsStrip.tsx`: Compact always-visible speedometer/gear/PARK/HOT pill (showing Race standing only in Race and `Throttle/Spark` in `Authentic 1914`) plus unpaused desktop live hands strip (`Horn`, `Ignition`, `Crank`, `Authentic 1914` levers & pedals).
  - `FolderTabs.tsx` (C-149): the one tab strip of the interface (folder tabs on a baseline, open tab with the stronger outline; all sizes and colours in `FOLDER_TAB_STYLE`). Every tab strip uses it; held by `tests/interfaceRules.test.mjs`, pictured by `tools/visual/uishots.mjs`.
  - `WorkshopSheet.tsx`: Pausing 5-tab menu (`Esc` / `PauseButton`: `Journal`, `Driving`, `Camera` (driving view, mouse/gyro head-turn, record angle, Photo Mode, postcard, WebM), `World`, `Settings`) with climate/time presets, `Photo Mode`, Heritage Plaques, Passengers, Errands, Milestones, key ref, `Reset Car`, Race confirm switcher, and `Main Menu`.
  - `MobileTouchControls.tsx`: Coarse-pointer / narrow-screen touch-hold steering, pedals, ignition, crank, horn, passenger, Authentic 1914 handbrake cycle, and `navigator.vibrate` tactile haptics.
  - `StartShieldModal.tsx`: Opening heritage shield (`APP_VERSION = 'v1.9.4'`, authors, GitHub URL, 3 direct launch choices: `Learn with Arthur`, `Free drive`, `Race`).
  - `MinimapOverlay.tsx`: Live town circuit, landmark, and passenger minimap.
- **`tools/assets/` + `src/sim/assetModels.ts`** (C-095, rollout plan in `tools/assets/PLAN.md`): props, figures and animals generated from a JSON spec by Blender headless into `public/models/*.glb`, loaded by `mountModel()` / `loadModel()` with the primitive version as fallback. The driver and Arthur are skinned GLBs posed by `src/sim/driverRig.ts` (IK hands on the wheel, U-035). Never edit a GLB by hand; change the spec and rebuild (`tools/assets/README.md`). Gemini edits spec numbers only, and never the driver or wheel files.
- **`src/sim/`**:
  - `physics.ts`: Model T planetary transmission (`Low`, `High`, `Reverse`, `Park/Neutral`), spark advance & crank kickback, thermosyphon cooling/boiling, mode-aware blockade collision bounds, single `TRACTION_BRAKE_TABLE` surface-based per-axle friction-circle traction & rear-only brake lockup, lap & courtesy scoring.
  - `tyres.ts` (C-014, C-015): `solveTyres()`, the one rule for both axles: sideways force up to grip x load, shared with drive and brake; a slide only loses energy. Held by `tests/tyreGrip.test.mjs`; table from `tools/tyreGrip/run.mjs`.
  - `fixedTicker.ts` (C-092): turns frames into whole 1/120 s ticks; one tick steps the car, its contacts, then the traffic.
  - `harnessedHorse.ts`, `horseGait.ts`, `horseHarness.ts` (U-062): every horse that pulls a cart; gait by planted hooves, harness as one table (`HARNESS`), the joint with the cart in `HARNESS_JOINTS` (`docs/TECHNICAL.md` §4.2).
  - `circuitDriving.ts` (C-092): lane and speed choice around other road users and movement along the circuit, plain numbers.
  - `railway.ts` (C-026): main line, timetable table, running train and level crossings; `crossingHoldSpeed()` is the one rule that stops road users. `crossingKeeper.ts` and `keeperHut.ts` draw the keeper and hut.
  - `countryRoads.ts`, `countryHouses.ts` & `countryside.ts` (C-157): everything beyond the boundary fence, drawing only. `COUNTRY_ROADS` says where the roads run (the boundary fence opens at each mouth); `HOUSE_KINDS` and `COUNTRY_HOUSES` say what each cottage and villa is made of and which road it faces (forms from H-085, no three.js in that file); `countryside.ts` holds the far ground (`farGround()`, joined to the detailed ground's edge), paddock fences, gorse hedges, gates and the meshes. The car cannot reach any of it; add there, not in `oamaruWorld.ts`. Pictures: `tools/visual/edgeshots.mjs`.
  - `hillStreet.ts`, `hillVillas.ts`, `hillGardens.ts` & `hillStreetModel.ts` (U-071): the row of villas on the Cape Wanbrow road, kept out of the view along Thames Street, one storey to the Cape Wanbrow road and two to the garden. `HILL_VILLAS` has one row per villa (plan, trimmings, paint): a new villa is a new row. `hillTerraceDrop()` is the bank in the hill, read by `terrain.ts`, as are the colliders. `houseSolids.ts` holds the solids it shares with `countryHouses.ts`. A licence, not an Oamaru source. Pictures: `tools/visual/villashots.mjs`.
  - `roadIslands.ts` & `troopersMemorial.ts` (C-065): what stands in the middle of the road and the rule that takes everyone on the circuit round it; `troopersMemorialModel.ts` draws the memorial.
  - `trafficContacts.ts` (C-092): the car against vehicles, props, people and animals; people and animals always, the rest only as the fallback for Rapier.
  - `contacts/` (C-098): one door (`contactWorld.ts`, `tickCarAndContacts()`) to what works out the car's crashes. Rapier (`rapierWorld.ts`, all tuning in `CRASH`; prop shapes and weights in `looseProps.ts`) is the default; `?contacts=builtin` runs the old rules (C-137).
  - `render/airborne.ts` (C-120, C-113): road dust and chimney smoke. What rises, where and when is in the tables `surfaceTable.ts` and `chimneySmoke.ts`; the wind in `wind.ts`; how a puff behaves in `PUFF_LOOKS` (`puffPool.ts`).
  - `modelTGeometry.ts`: Model T chassis, radiator honeycomb, hand-crank, suspension axles/differential, gauges.
  - `modelTPanels.ts` (C-154): bonnet and mudguards as curved skins from one table (`PANELS`, `PANEL_PAINT`); `loft()` joins cross-sections with creased normals. Use it for any new sheet-metal panel; never extrude a stepped outline for one.
  - `modelTFittings.ts` & `fordScript.ts` (C-131 part 2b): lamps, gas generator, Ford script and running boards from one table (`FITTINGS`, `LAMP_LIGHT`), merged into one mesh per layer.
  - `oamaruWorld.ts` & `terrain.ts`: Oamaru Whitestone buildings (reflecting dry no-licence 1914 Oamaru), open shopfronts, raised-sash windows, period wall bills, Harbour/Thames/Itchen/Severn/Sumpter Wharf/Cape Wanbrow terrain (with `gravel` surface on Wanbrow climb/ridge), `1.067 m` (3 ft 6 in) NZR harbour siding rails (no road overbridge: H-017, U-053), grounded footpaths (`FOOTPATH_RECTS` + vertical kerb aprons), mode-filtered blockades (`getActiveColliderBounds`), potholes, flickering 1914 gas streetlamps, and telegraph/telephone poles with glass insulators (no urban tramway or municipal electric power lines).
  - `people/` (C-141): everyone on foot in the street. `builds.ts` (bodies) + `outfits.ts` (dress lists by style) -> `figure.ts` / `shape.ts` (one skinned mesh); `motion.ts` (planted-foot walks, stances, reactions, by distance); `streetPerson.ts` joins them for three.js: `person.act({ action, … })` once a tick. `carters.ts` (U-068) has the men on the carts, `driving.ts` + `limbs.ts` seat them and lead the reins to their fists. A new kind of person is a row in a table, never code for one figure (`docs/TECHNICAL.md` §4.3; look at them alone with `tools/visual/peoplebench/`).
  - `render/drawBudget.ts` (C-139): the one place that decides what is not drawn: tiles for map-wide pieces, distance tiers for people, animals and carts (`DRAW_RULES`; rules in `docs/TECHNICAL.md` §4.1). Measure a view with `__oamaruQa.renderBreakdown()` before adding to it.
  - `cartKinds.ts`, `cartGeometry.ts`, `cartBodies.ts` (C-140): the horse-drawn carts, one row per kind (shape, load, wheels, driver's place, crash box) and one builder; the joint with the horse is `CART_JOINT`. A new cart is a new row, and its driver a row in `people/carters.ts`; `cartDriver.ts` puts man, cart and horse together.
  - `sheepFlock.ts` & `sheepFigure.ts` (C-145): the paddock sheep. Places, looks and poses are one table; the figure is Baa-bara's model without her rosette, lighter with distance (`render/meshSimplify.ts`), with a gallop made in code. Fright and flight stay in `oamaruTraffic.ts`.
  - `streetDogs.ts` & `dogFigures.ts` (U-073): every dog of the town, one row each (place, look, size, whether it chases or strolls); a new dog is a new row. Dogs with a model are drawn by `dogFigures.ts`. In the car it is the same dog: `traffic.rideDog(id, seat)`, clip `sitUp`. `sharedSkeleton.ts` is the one skeleton that cart horses and dogs hang on: a new skinned animal that stays in the street joins it, because the texture limit is full. Pictures: `tools/visual/dogshots.mjs`.
  - `textures.ts`: Procedural weathered limestone, brick, macadam, cobbles, mud ruts, dry verge (`wornEarth`), tussock grass, period posters, and the foliage atlas.
  - `outdoorSky.ts`, `heightFog.ts`, `waterSurface.ts`: Procedural sky-dome + outdoor PMREM, height-layered harbour mist, and animated South Pacific water shader.
  - `oamaruTraffic.ts` & `characterModels.ts`: Horse drays (including `North Otago Brewery` out-of-town export dray), rival touring cars, crossing steam train, cyclists, articulated pedestrians, dogs, sheep, goats, cats, Highland bagpiper, mode-retractable blockades, nocturnal Kiwi & grudge chase/shouts (no weapons, `C-089`), Race export cask sabotage, late-race pack pressure, painted flowers, AI lookahead/separation, and solid bouncing collision impulses.
  - `seatedShape.ts` & `halfBones.ts` (U-074): the player's file holds two lower bodies, one that stands and one modelled for sitting (`tools/assets/builders/organic_lap.py`, its measures in the table at the top); `settleShape()` keeps one of them, once. Half-way bones at hip and knee. Weights by `organic_coat.py`; his arms and hands by `organic_arms.py`. Pictures: `tools/visual/rigbench/`.
  - `roster.ts` (U-075): **the cast**: one row for everybody who can hold the wheel or come along (friends and dogs): figure, street place, lines, voice, portrait, whether they can be chosen at the start (`playable`). The start card (`DriverChoice.tsx`), the car, the street, the passenger key, the harbour and the saved scene all read it; `whereabouts()` is the only answer to where somebody is, `rideAction()` to what the passenger key does. A new person or dog is a new row, never a name in a scene. `playable` only with a finished figure (`grip` clip, portrait from `tools/visual/portraits.mjs`; `tests/roster.test.mjs`).
  - `company.ts`, `seating.ts` & `carSeats.ts` (U-075, U-072): the friends' figures in the street and in the car. `assignSeats()` fills a vehicle's seat list in order of claim; `MODEL_T_SEATS` is the Model T's list, another vehicle brings its own. Dogs stay the traffic's own (`rideDog()`). `pickupMarker.ts`: the name plate over whoever waits. `figureClone.ts`: copy every skinned figure with `cloneFigure()`, so its pieces share one skeleton. `render/riderTiers.ts`: the near and far looks of the figures with a picture. Pictures: `tools/visual/companyshots.mjs`.
  - `errands.ts`, `achievements.ts`, `passengers.ts`, `historicalBuildings.ts`: 4 Pre-Race chauffeur errands + `localStorage` records, 6 heritage milestone badges, 5 interactive passengers (`allowedInRace` sheep exclusivity enforced across all boarding paths) + Mechanic Arthur's 6-step lesson, and 20 clickable heritage plaques.
  - `climate.ts`: Southern Hemisphere (`45.1°S`) daylight, temperature, and seasonal weather probabilities.
  - `engineVoice.ts` (C-097): the Model T's engine, gear whine and bulb horn as loops computed from numbers (`ENGINE_LAYERS`, `BULB_HORN_SQUEEZES`), measured by `tests/engineVoice.test.mjs` and the smoke test.
  - `streetSounds.ts` & `streetSoundSynth.ts` (C-097, C-059): hooves on the horses' own gait phase, iron tyres by road surface, bells, dogs and a town background by hour, weekday and place, all from one table (`STREET_SOUNDS`, `BACKGROUND`), at most `VOICE_LIMIT` at once, the loudest first. New street sounds are a row there, never a timer in `audio.ts`. `soundSynth.ts` holds the shared generators.
  - `openAirSounds.ts` & `openAirSynth.ts` (C-153): what comes from beyond the street: waves that break and lap, gull calls, the moored steamer's hawsers and whistle, a dog answering from streets away, a night howl, a shepherd's whistle and his dog. One table (`OPEN_AIR`) read against one set of numbers (`Air`: distance and side of the nearest water from `findWater`, sea state from the wind, hour, weekday, place). A new far sound is a row there.
  - `streetGoods.ts` & `render/streetGoodsMesh.ts` (C-159): every case, tin, sack, bale and hand truck in the streets. A new thing or group is a row in `GOODS` or `GOODS_GROUPS`; the drawing and the crash bodies both read it. Wooden cases, never cardboard (H-086).
  - `vegetation.ts` & `render/vegetationMesh.ts` (U-069): every tree, shrub and patch of shade. `PLANT_KINDS` (pictures, leaf calendar, height, crown, what is sourced), `STREET_TREES`, `PLANTED_PLOTS`, `SINGLE_TREES`, `SHELTER_BELTS`; the drawing and the solid boxes read the same rows. A new tree is a row; a new kind is a row and a picture in `tools/assets/foliage/build_atlas.py`, never a PNG by hand. By the record only Thames Street has street trees (H-068, H-091), and only from 27 June 1914: `plantedDay` on a row and `stands()` decide what is drawn, shaded and solid on a day. Pictures: `tools/visual/treeshots.mjs`.
  - `linePools.ts`: `variedLine()`, the one rule that keeps a spoken line from coming twice running out of the same pool, whatever the caller's cursor does. Every picker of recurring lines goes through it.
  - `audio.ts` & `streetVoices.ts`: Procedural crank, hooves, gulls, harbour wash, expressive multi-syllable sheep bleat synthesis, kiwi call, barrel thumps, spatial bagpipes (silenced immediately when `piperDown`), master-bus `AnalyserNode` + `speechLog` QA telemetry, and mode-aware local-accent street speech.

---

## 3. Non-Negotiable Design & Engineering Guardrails

1. **Preserve Granular Touches, Personalities & Historical Register (`HISTORY.md`, `TOUCHES.md`, `PERSONALITIES.md`)**:
   - Read `HISTORY.md`, `ISSUES.md`, `TOUCHES.md`, and `PERSONALITIES.md` before modifying traffic, world, dialogue, passenger, or camera scripts. `HISTORY.md` outranks `TOUCHES.md` on historical facts—never introduce unverified proper names or anachronisms (e.g., urban electric trams, municipal electric streetlamps/power mains, or licensed pubs in dry 1914 Oamaru). Never silently delete or simplify verified gags, mode rules, or character voices.
   - **Mood and place (`MOOD.md`)**: street life follows the game clock and calendar (hour, weekday, Sunday, season); countryside edges are post-and-wire fences with gorse hedges, not walls. Check the zone in `MOOD.md` before changing what a place looks or sounds like.
2. **Cinematography & Visual Restraint (`GAME_DESIGN.md` §3 & `plans/visuals/PLAN.md`)**:
   - Use restrained outdoor light, height fog, and a car-following shadow box. **Never add town-wide bloom or heavy motion blur.**
   - **No overclean facades**: Keep mortar grain, soot streaks, damp plinths, open doorways/windows, and painted 1914 wall ads.
   - **No flat blue sea or uniform green grass**: Preserve the animated harbour swell/Fresnel (`waterSurface.ts`) and tussock/gravel/mud ground variation.
   - **Detailed trees & painted flowers**: Keep the tree pictures of the foliage atlas (`vegetation.ts`) alongside the hand-painted flower style.
3. **Sound, Local Accents & Humour**:
   - Keep voices natural and characterful (`en-NZ`, `en-AU`, `en-GB`, `en-SC` neural/natural voices; filter out robotic synths) with dry British/Otago humour.
   - Baa-bara uses synthesized multi-syllable sheep bleats + bottom film subtitles—never mechanical TTS reading `(Translation: ...)`.
   - Spatial bagpipes must cut off cleanly whenever the piper is knocked down (`piperDown`).
   - **Varied lines** (Gilles, 15 Dec 2026): any line that can recur (bystander reactions, warnings, shouts, passenger remarks, gag punchlines) comes from a pool of differently worded variants on the same idea, never one fixed sentence, and the same variant never plays twice in a row. See `TOUCHES.md` (Varied lines).
4. **Geometry & Collision Integrity**:
   - Keep articulated limbs, heads, hats, and vehicle axles/springs/wheels properly joined and aligned to terrain/suspension—never leave floating gaps or Z-fighting coplanar faces.
   - Pedestrians, cyclists, animals, and vehicles must remain solid bouncing obstacles with AI lookahead separation.
5. **Cross-Platform & Software-GL Compatibility**:
   - Preserve `WASD` + `3-Pedal` parity, `MobileTouchControls` (`44px+` targets), the `Quality` setting in the pause sheet Settings tab, `HUD` (`KeyU`), independent recording camera selection, and `isSoftwareGl` fallbacks.
6. **Version Sync**:
   - Keep version numbers aligned across `package.json`, `StartShieldModal.tsx` (`APP_VERSION`), and `FIXES_AUDIT.md`.

---

## 4. Development & Verification Commands

- `npm run dev` — Start local dev server on port `3000`.
- `npm run lint` — TypeScript check (`tsc --noEmit`); must pass with zero errors before finishing any code edit.
- `npm run build` — Production Vite bundle check (`vite build`); run alongside `npm run lint` after code changes.
