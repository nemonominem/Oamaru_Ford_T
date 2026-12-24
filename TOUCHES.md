# Oamaru 1914 — Script, Cinematography & Gameplay Touches

**Version:** `v1.9.5` · **Related Docs:** [`AGENTS.md`](./AGENTS.md) · [`HISTORY.md`](./HISTORY.md) · [`PERSONALITIES.md`](./PERSONALITIES.md) · [`GAME_DESIGN.md`](./GAME_DESIGN.md) · [`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md)

This document records every granular **script gag, cinematography decision, crowd interaction, animal behaviour, mechanical quirk, and audio rule** in **Oamaru, 1914**. Keep this guide current whenever a touch is added or refined so subtle comedic, narrative, or visual choices are never accidentally stripped out or flattened.

---

### Varied lines (rule, Gilles 15 Dec 2026)
- Every line that can recur in play (bystander reactions, constable warnings, grudge shouts, passenger remarks, gag punchlines) is drawn from a **pool of differently worded variants on the same idea**, not one fixed sentence, and the **same variant never plays twice in a row**. A new gag ships with at least three variants. One-off scripted lines (Arthur's tour chapters, the tutorial steps) may stay fixed. Pickers take their line through `variedLine()` (`src/sim/linePools.ts`), which holds the rule even where several pools share one cursor.

Street and passenger lines never name a place, surface, animal, or object that may not be near the car (`C-129`, `U-061`), speaking instead of the motorcar, its wheels, its tail, the town, or the street as appropriate. A slide on grass or mud is scolded as off-road, not as a skid (rule table `src/sim/badDriving.ts`, where `classifyBadDriving` ranks soft-surface slides above `skid` so the verge never triggers road-skid remarks).

#### Still fixed (for Claude)
- **`src/sim/passengers.ts` — `PASSENGERS`**: for all 5 passengers (`mechanic`, `sheep`, `lady`, `schoolboy`, `captain`), each `greetingLine`, `fullCarLine`, `dropoffSuccessLine`, `earlyUnloadLine`, and `raceDeclineLine` (non-sheep) is one fixed sentence.
- **`src/sim/passengers.ts` — `pickPassengerRideLine`**: `mechanicLessons` (used for `mechanic` on `speeding`, `slow_cruise`, and `race_pressure` mapped to `speeding`) holds 4 fixed tips at indices 1–4 (indices 2 and 3 have touch/desktop phrasing only; index 0 calls `getMechanicLiveLesson`, listed below).
- **`src/sim/passengers.ts` — `getMechanicLiveTipWithFocus`** (via `getMechanicLiveLesson`): every live condition branch (ignition off, kickback, cranking, overheating, knocking, lugging uphill in `HIGH`, recent impact, `speedMph > 24`, stationary start hints, `cobbles`, `mud`/`grass`, low spark at RPM, and cruise tip) returns one fixed sentence (with touch/desktop phrasing only).
- **`src/sim/errands.ts` — `OAMARU_ERRANDS`** (all 4 errands are repeatable within one session: `startOrAdvanceErrandState` wraps `(prev.errandIndex + 1) % OAMARU_ERRANDS.length`, accepts any `targetIndex`, and re-runs the same `errandIndex` from `'idle'` after `cancelErrandState`, while `loadErrandCompletionCounts`/`saveErrandCompletionCounts` only record counts without gating replay):
  - `post-wharf` (`Royal Mail Dispatch`): `pickup.prompt` — **more than once per session**; `dropoff.prompt` — **more than once per session**; `rewardNote` — **more than once per session**.
  - `harbour-wanbrow` (`Harbour Master Survey`): `pickup.prompt` — **more than once per session**; `dropoff.prompt` — **more than once per session**; `rewardNote` — **more than once per session**.
  - `grain-courthouse` (`Otago Wheat Sample`): `pickup.prompt` — **more than once per session**; `dropoff.prompt` — **more than once per session**; `rewardNote` — **more than once per session**.
  - `wanbrow-survey-run` (`Cape Wanbrow Signal Station Run`): `pickup.prompt` — **more than once per session**; `dropoff.prompt` — **more than once per session**; `rewardNote` — **more than once per session**.
- **`src/components/OamaruViewport.tsx` — `boardPassengerWithDialogue` & `stepSimulation`** (`passengerNotice` and errand `statusMessage`): fixed single-sentence templates for Race-only-sheep declines/evictions, slow-down pickup/unload warnings, boarding/dropoff/kerb-unload notices, errand pickup (`Collected from ... Head to ...`), Finch clearing the Kiwi grudge (`Town grudge cleared by Constable Finch...`), and tour-end handover (`You're in the driver's seat!...` / `skipArthurTourRef` line).
- **`src/components/OamaruViewport.tsx` — `captureSnapshotInternal` (`snapshotToast`), `resolvedCaption`, & countdown banner**: `Saved 1914 postcard: ...`, recurring caption warnings/prompts (`Kickback! Retard spark (Q) before cranking.`, `Kiwi grudge! Stop beside Constable Finch on Thames North to clear.`, `Pack closing in — watch for Brewery oak casks on Thames North!`, ignition/crank/look prompts), and `1914 Trial · Hold for GO!` / `Flag dropped — beat ten rivals!`.

## 1. Crowd & Scripted Town Gags

### Highland Bagpiper Pursuit & Knockdown (`oamaruTraffic.ts`, `audio.ts`, `streetVoices.ts`, `OamaruViewport.tsx`)
- **Behaviour**: Bagpiper **Angus MacLeod** patrols Harbour Street (`x: -34..34, z: 4.2`) playing continuous spatial Highland bagpipes (bass/tenor drones + chanter melody).
- **Escalating Panic**: Driving close (`< 12.5m`), rushing toward him (`< 24m` & aimed), or sounding the brass horn (`< 25m`) sends him into a fast sidestepping sprint (`4.5–5.2 m/s`) while his pipes emit frantic, off-key Bb squawks (`piperPanicLevel`).
- **Knockdown & Immediate Silence**: Striking him with the car or bumpers drops him flat for `6.5s` (`state = 'down'`). **Critical rule**: the bagpipe audio gain cuts out cleanly within ~35ms (`piperDown === true`)—never let a lingering drone continue playing while he is down!
- **Planned (C-105, not built yet; Gilles 15 Dec 2026, licence L-003)**: about 1 in 10 hard hits above a speed threshold launch Angus in a short arc, kilt flipping up, under a chunky censor mosaic over kilt and legs (nothing modelled beneath); then the normal knockdown, pipes silent at once. A granny-style bystander reacts from a small rotating pool (Varied lines rule), e.g. *"For God's sake, there are children playing this game!"*, *"Cover him up, there are children watching!"*, *"Not in front of the young ones!"* A rude-gags setting (on by default) turns the launch off.
- **Spectator Reaction**: Immediately queues a deadpan bystander reaction such as *"Good gracious! You got him! Quiet at last—though Constable Finch saw the whole thing!"* and imposes a `-16` courtesy penalty.
- **Clear Landing & Recovery (`src/sim/piperLanding.ts`, `U-063`)**: When struck, Angus is thrown away from the car onto his back (`chooseFallSpot`, feet toward the car, lying length `1.8 m`) onto a spot where his whole lying body is clear of crates, posts, walls, and the car (push direction first, turned in `30°` steps up to `±90°` across throw distances `1.95 / 1.6 / 2.3 / 2.6 m`); if nothing is clear he falls where he stood (`inPlace: true`), and `chooseRecoverySpot` applies the same obstacle check when he gets up.

### Nocturnal Kiwi Dodge & Persistent Town Grudge (`Pre-Race` Night) (`oamaruTraffic.ts`, `arthurTour.ts`, `modelTGeometry.ts`, `audio.ts`, `OamaruViewport.tsx`)
- **Setting**: Active exclusively during **Pre-Race** mode after dusk (`nightFactor > 0.35`, suppressed while Mechanic Arthur is driving his guided tour).
- **Impossible Last-Second Escape**: A plump nocturnal brown **kiwi** scurries onto lit road stretches `20–32m` ahead of the Model T headlamps. Attempting to run it over (`dist < 10.5m` & moving toward it) triggers an instant sideways leap to the kerb so **the kiwi can never be struck**.
- **Browser-Persisted Town-Wide Grudge (`localStorage`)**: Trying to flatten a protected kiwi flips `kiwiGrudgeActive = true` and saves the grudge to `localStorage` (`oamaru_1914_kiwi_grudge_v1`). The town **remembers you across daytime/night shifts, vehicle resets (`R`), Race→Pre-Race switches, and browser reloads**:
  - Nearby walkers, spectators, beat constables, and dogs remember your car, shout angry `"we remember you!"` callouts (`kiwiGrudgeRemembered`), turn toward you, jeer, and give chase whenever you approach.
  - Every few seconds while the car is moving, a passer-by shouts after it (`grudgeShout`: "Oi! That's the kiwi-chaser!"). No weapons: the warning shots and thrown Māori lances were removed under `C-089` / `A-033`.
- **Clearing the Trouble**: Pulling up and **coming to a complete stop** (`dist < 9.5m && speedMph < 2.5`) beside **Constable Finch** at the Thames North Speed Trap clears `kiwiGrudgeActive`, wipes `oamaru_1914_kiwi_grudge_v1`, notes the car's number in his notebook, sounds his police whistle, and triggers his stern Edwardian scolding (`-12` courtesy).

### Dry (No-Licence) 1914 Town Banter & Sly-Grog Humour (`oamaruTraffic.ts`, `streetVoices.ts`, `oamaruWorld.ts`)
- Per `HISTORY.md` (`H-010`), Oamaru carried no-licence in 1905 and remained dry from 1906 until the 1960s. Hotels operate as **temperance or private boarding houses** (`Criterion` Temperance Hotel; no ales & spirits signage or public bar interiors), and dry-town street humour centres on hurried gents clutching carpetbags toward the Humber Street train south, beat constables eyeing brown-paper sly-grog parcels, and temperance chatter.
- **Race vs. Pre-Race Voice & Constable Rules**: Speed-trap lectures and `"not a racetrack"` scoldings fire in **Pre-Race** only; in **Race**, crowds cheer passing drivers and Baa-bara, while Constable Finch waves entrants cleanly through Thames North (unless a Pre-Race Kiwi grudge is active).
- **Planned (C-106, not built yet; Gilles 15 Dec 2026)**: a temperance hall with a banner and a meeting notice (generic "Temperance Hall" until a 1914 Oamaru temperance body is verified in `HISTORY.md`), and now and then two or three tipsy men weaving down the street past it, making deadpan remarks from a varied pool. The town is legally dry (`H-010`), so the drink is home brew or sly grog (`H-032`) or the train south, never a hotel or a sale on screen (C-090 rule); no slurs, nothing cruel.
- **Planned (C-107, research first; Gilles 15 Dec 2026)**: churches where `HISTORY.md` H-052 places them, and bells tied to the game clock and placed in space (Post Office clock striking the hours, church bells at service times) only where H-052 verifies them; until then the random civic chime in `audio.ts` stays as it is.

### Full-Seat Passenger Protests (`passengers.ts`, `OamaruViewport.tsx`)
- The Model T front bench holds **1 passenger max**. Slowing past another waving townsfolk (`< 12 mph`) while a passenger is already seated prompts dry protests from the kerb (*"One passenger per bench? Typical Yankee economy!"*, *"You've only got two seats and one's taken!"*).

### Pre-Race Open Streets vs. Ready-to-Race Sealed Circuit (`terrain.ts`, `physics.ts`, `oamaruTraffic.ts`)
- **Pre-Race (`trialMode = 'pre-race'`)**: All 14 side-street barricades (`SIDE_STREET_BLOCKADES`) are **half-assembled**—sawhorse wings, crates, parked drays, and crowds stand pulled aside to the left and right kerb shoulders, leaving a ~5.6m clear centre gap so players can freely explore Thames, Tyne, Itchen, Severn, and Sumpter Wharf alleys.
- **Ready to Race (`trialMode = 'race'`)**: Barricades pull flush across the centre lane and side-street colliders seal into solid barriers enclosing the 6-leg circuit loop.

---

## 2. Animal & Wildlife Touches

### Baa-bara the Talkative Merino Passenger (`passengers.ts`, `audio.ts`, `OamaruViewport.tsx`)
- **Exclusive Race Companion**: Baa-bara happily rides in **Pre-Race** and is the **only passenger allowed during `Race` mode** (Arthur, Mrs. Kensington, Tommy, and Capt. Pike decline race runs with dry excuses).
- **Audio + Film Subtitles (No Mechanical TTS)**: Baa-bara never speaks through browser text-to-speech. Every comment plays synthesized multi-syllable **expressive WebAudio `"baa-baa"` formant bleats** tuned to her mood (`happy`, `curious`, `alarmed`, `indignant`), paired with a **film-style bottom-center italic serif subtitle strip** showing only the clean English translation.

### Farm Collies & Flank Chases (`oamaruTraffic.ts`, `audio.ts`)
- Collies along Cape Wanbrow paddocks and farm edges erupt into barking when the car passes briskly, horns sound, or `kiwiGrudgeActive` is active; designated chaser dogs gallop alongside the Model T's rear flanks (`flankSign = ±1`) matching speed up to `9.4 m/s`.

### Merino Flock Contagion (`oamaruTraffic.ts`)
- Approaching sheep fast, driving on paddock grass, or honking spooks nearby ewes (`panicTimer`), which **propagates by flock contagion** across sheep within `12m` so the whole mob bounds uphill together.
- **The mob on screen (`sheepFlock.ts`, `sheepFigure.ts`, `C-145`)**: all eleven, and the Race's *Waitaki Prize Ewe*, are drawn from Baa-bara's model; only Baa-bara wears the blue rosette, and the Prize Ewe wears her red race cloth. No two are alike in size, girth, fleece or the side they hold their head; four are rams with curled horns. Left alone they graze and look up in their own time; frightened they gallop, hind legs landing together and then the fore legs, and stand watching for a few seconds before they graze again.

### Draught Horses, Street Cats & Wharf Geese (`oamaruTraffic.ts`)
- Heavy dray horses toss their heads and swish tails when startled by horns or crashes (`horseStartleIntensity`).
- Kerbside cats crouch and bolt; Harbour Street geese flap wings, stretch necks forward, and waddle-sprint out of danger.
- Coastal gulls wheel continuously above Sumpter Wharf and Harbour Street, drifting subtly with the Nor'wester wind.

---

## 3. Vehicle & Mechanical Touches

### Hand-Crank Kickback & Engine Backfire (`physics.ts`, `audio.ts`, `modelTGeometry.ts`)
- **Spark Kickback**: Trying to hand-crank (`C`) with the spark lever too far advanced (`sparkAdvance > 0.45`) snaps the engine back with a painful wrist kickback warning instead of starting cleanly—teaching period timing habits by feel.
- **Exhaust Backfire Pop**: Snapping the throttle shut from high RPM (`rpm > 1450` into coasting) drops unburnt fuel into the hot exhaust for a crisp procedural backfire pop (`backfireTrigger`).
- **Thermosyphon Boiling & Standpipe**: Lugging up Cape Wanbrow's 12% climb in High gear overheats the radiator (`engineTempC >= 100°C`), venting white 3D steam puffs until shifted to Low or cooled at a standpipe.
- **Generated Engine & Bulb Horn Voice (`src/sim/engineVoice.ts`, `C-097`)**: The engine is heard cylinder by cylinder with uneven firing pulses and a wandering lope at idle, layered with valve-gear and coil clatter that rises with engine speed. The planetary gears whine only in Low and Reverse, and the brass bulb horn has three distinct squeezes that never repeat back to back.
- **The Street's Own Voice (`src/sim/streetSounds.ts`, `C-097`, `C-059`)**: Every dray horse is heard footfall by footfall, in time with its legs: four even beats at a walk, paired at a trot. Iron shoes and tyres ring on the bluestone setts, crunch on the shingle, knock on the wharf planks and thud in the mud, on the side where the cart is. A cyclist coming up to the car rings the bell. Behind them the town follows the clock: carts and shop doorbells in business hours, sacks and hoists by the stores, buffers on the sidings, sheep on the hill, hardly a cart on Sunday, and only the far sea at night. No engine or electric hum lies under it: the Ford is the loudest thing in the street.
- **Beyond the Street (`src/sim/openAirSounds.ts`, `C-153`)**: The sea is heard where the sea is, on its own side and duller with every street between: a low roar, a wave that gathers, breaks and runs up the shingle every several seconds, and on the quay and the wharf the slap and trickle of harbour water on the piles; all of it rises with the wind. Alongside the moored steamer her hawsers creak as she works at them, and every few minutes her steam whistle carries over the whole town: one long blast, a long and a short, or three short. Gulls give their long call, a mew or an alarm, in numbers on the wharf and a few carried up to Thames Street, fewer in rain, none at night. When a dog barks at the car, another streets away takes it up from the other side after a moment; at night a dog howls now and then beyond the houses; on the hill by day a shepherd's whistle is answered by his dog.

### Magneto-RPM Headlamps & Mud-Splashed Fenders (`modelTGeometry.ts`, `physics.ts`)
- A 1914 Model T burns **gas in its head lamps and kerosene in its side and tail lamps** (`H-083`; magneto-fed electric lamps came in 1915): a warm, steady light that does not follow the engine and stays lit when it stalls.
- Driving on mud or wet verges builds a procedural shader **mud band** (`uMudAmount`) along the lower steel fenders (`fenderPaint`), which washes back off gradually when splashing through shallow water or coastal rain.
- **Weather-Driven Canvas Top (`setTopUp` in `src/sim/modelTGeometry.ts`, `C-131` G12)**: In sunny, cloudy, and windy weather the canvas top is folded behind the rear seat (`foldedTop`), and in rain and snow it goes up (`modelT.setTopUp(weather === 'rainy' || weather === 'snowy')` in `OamaruViewport.tsx`). Because the top is folded in fine weather, no recurring line may mention the canvas, hood, or top unless it plays only in rain or snow.
- **Driver Body & Head Nod in Cockpit View (`src/sim/driverRig.ts`, `U-064`)**: In the driver's view only the head, hat, neck, collar, and shirt front are hidden from the camera (while still casting their shadow), so the driver sees his own coat front, lap, legs, and boots. Looking down nods his head forward to bring the lap and pedals into view while leaving the level driving view unchanged.

### Mechanic Arthur's Guided Pre-Race Tour Lap & Seat Handover (`arthurTour.ts`, `modelTGeometry.ts`, `StartShieldModal.tsx`, `OamaruViewport.tsx`)
- **Pre-Race Entry Choice**: Starting with **Learn with Arthur** on the Start Card or switching into **Pre-Race** via **Pause (`Esc`)** rides shotgun with Mechanic Arthur (or **Free drive** / **Drive Solo** for immediate driver's seat control).
- **Passenger-Seat Startup Demo & Full Circuit Tour**: During the tour, Mechanic Arthur sits in the right-hand driver's seat gripping the wheel while the player sits in the left-hand passenger seat (`x = +0.275`, free to look around with RMB/MMB drag, `B` look-back, `Z` centre, Gamepad right stick, or 1-finger touch drag). Arthur demonstrates ignition, spark retard, hand-cranking, planetary pedals, and handbrake/High clutch with glowing brass instrument highlights, then drives a full autonomous lap of the 6-leg circuit sharing voiced Oamaru gossip, landmark notes, famous animals, the dry aside that locals wouldn't mind if you clipped **Angus the Highland bagpiper**, and a stern warning never to aim at a **nocturnal Kiwi** at night.
- **Arrival Line Handover & Instant Skip**: Upon stopping back at the Harbour Street arrival line (or anytime via **Take Wheel** on the top-right Objective Chip), Arthur steps out onto the kerb and waves while the player climbs round the brass radiator nose into the right-hand driver's seat for free exploration or Race start.
- **Kerbside 6-Step Cockpit Lesson (`passengers.ts`)**: Picking up Mechanic Arthur kerbside when driving solo still opens his 6-step cockpit walk-through (`ignition` → `sparkThrottle` → `crank` → `pedals` → `handbrake` → `gauges`).

### Conflict-Free Driver, Chase & Bonnet Head-Look (`App.tsx`, `OamaruViewport.tsx`, `characterModels.ts`)
- **Desktop**: Hold **Right or Middle Mouse** and drag (pointer lock while held with `clientX/Y` fallback; springs back on release), or press **`KeyG`** / toggle **Mouse Look (G)** inside **Pause (`Esc`) → Camera & Postcard** for hold-free pointer-lock panning (**`Esc`** exits cleanly without disturbing driving controls). In **Chase (`2`)**, head-look orbits the chase camera smoothly around the car. Hold **`KeyB`** for an over-the-shoulder look-back clamped strictly to **`±105°` (`±1.83 rad`)** toward your last look side, press **`KeyZ`** to recentre, or tilt **Gamepad right stick** (`axes[2..3]`). First time driving in Driver (`1`) view on desktop displays a one-time caption hint (`Right-drag (or G) to look around · Z recentres · B looks back`). `Shift` stays dedicated to the 3-Pedal Low pedal and arrow keys drive uninterrupted.
- **Mobile & Tablet**: Single-finger drag anywhere on the 3D canvas outside `MobileTouchControls` looks smoothly (`±105°` yaw, `-28°..+38°` pitch) across Driver, Chase, and Bonnet with spring-return on release, and an opt-in **Gyro Look** toggle inside **Pause (`Esc`) → Camera & Postcard** adds `DeviceOrientationEvent` panning. Head & upper torso pivots on the 3D occupant rigs turn smoothly in sync.

### Per-Axle Traction, Rear-Only Braking & Skid Feedback (`physics.ts`, `audio.ts`, `OamaruViewport.tsx`)
- **Narrow Clincher Tyres & Rear-Only Brakes (`TRACTION_BRAKE_TABLE`)**: All grip and braking constants sit in one centralized table (`src/sim/physics.ts`), ordering surface friction cleanly (`dry macadam > dry cobbles > Otago gravel > wet cobbles > mud`). Normal cruising below the grip limit holds zero slip; excessive entry speed runs wide, much sooner in rain and on snow (`C-015`, `src/sim/tyres.ts`), and a slide always loses speed (`C-014`), while hard braking saturates and locks the rear transmission/hub drums (`rearLockup`) while remaining controllable at `20 mph`.
- **Feedback**: Active skids stamp thickened dark tyre marks across macadam, cobbles, gravel, and mud, kick up surface/weather-tinted dust, gravel, mud, or rain spray, trigger filtered `tyreScrub` noise audio, apply a subtle damped micro-shake (`<= 0.012m`), and fire passenger/Baa-bara and kerbside crowd skid lines.

### Gas Streetlamps & Telegraph Poles (`oamaruWorld.ts`, `HISTORY.md` `H-003`, `H-009`)
- Because Oamaru had no municipal electricity until 1918, streetlamps are cast-iron **Victorian gas lanterns** with vented copper cowls, ladder rest bars, and subtle warm gas-flame flicker at dusk/night, while timber street poles carry telegraph/telephone crossarms with pale-aqua glass insulators (zero electric power mains or urban street tramway).

---

## 4. Race Start Grid, Sabotage & ~50% Win-Tension Finish (`oamaruTraffic.ts`, `physics.ts`, `audio.ts`, `OamaruViewport.tsx`)

- **Official 11-Entrant Start Grid (`Race` Mode)**: Entering `Race` mode (from Start Card **Race**, **Pause (`Esc`) → Enter 11-Car Race**, or **Restart Grid**) lines up all **11 entrants** in 3 staggered rows at the Harbour Street Start / Finish banner (`x = -56, z = 0`, `distAlong = 48m`):
  - **Row 1 (`53.6m`)**: *Mr. Finlayson (Bicycle)*, *Sumpter Wharf Goose*, *Harbour Street Cat*, *Alfie the Apprentice (Bicycle)*.
  - **Row 2 (`48.0m`, on the start line)**: *Barnaby the Bay Horse*, **Your 1914 Ford Model T**, *Waitaki Prize Ewe*, *Shep the Farm Collie*.
  - **Row 3 (`41.6m`)**: *1913 Burgundy Touring Car*, *1913 Cream Touring Car*, *1912 Deep Green Touring Car* (period generic touring cars alongside the out-of-town **North Otago Brewery** horse-drawn export dray hauling casks toward the 3 ft 6 in `1.067 m` NZR harbour rail siding).
  - All 5 racing animals wear crimson-and-cream canvas racing sashes, run full articulated gaits/wing-flaps around the 6-leg circuit, and remain solid bouncing obstacles (`actorType: 'race-animal'`).
- **3-2-1-GO Flag-Drop Countdown**: A kerbside **Edwardian Race Marshal** (`x = -51.0, z = -6.9`) raises a brass-staffed checkered flag during `3 · 2 · 1` brass chimes while `holdOnGrid` keeps all 11 entrants stationary (allowing free Model T engine revving!). At `GO!`, a starter pistol crack + brass horn fanfare sounds, the marshal sweeps the flag down, and all 11 entrants launch together.
- **Active North Otago Brewery Export Cask Sabotage**: Throughout `Race` mode, **Jock McAllister's horse-drawn North Otago Brewery Dray** (`NORTH OTAGO BREWERY`, `H-011`) hauls export casks toward the railway siding/wharf approach ahead of the pack, dropping loose bouncing oak export casks onto the roadway in front of approaching cars. Striking a cask delivers a heavy speed-sapping jolt, steering deflection, camera shake, and `playBarrelThump` audio.
- **Comically Competitive Animals & ~50% Front-Runner Catch-Up Surge**: Gentle rubber-band pacing keeps the eccentric pack together around Oamaru. Whenever the player is leading (`1st–3rd`) past `56%` of the lap (`playerNormProg > 0.56` or `lapCount >= 2`), 3 dynamically rolled final-sprint challengers (1 touring car, 1 cyclist or touring car, and 1 speedy animal) engage a late-race catch-up surge calibrated with a per-race pace factor (`0.96×–1.09×` peak Model T pace) so a front-running player faces genuine **no better than ~50% odds of winning** at the finish banner.
- **Full 11-Entrant Live & Finish Classification**: Live HUD (`P1/11 · L1 · 0:00` in `InstrumentPill` and `MinimapOverlay`) and a post-lap **1914 Official Trial Standings** modal classify all 11 entrants in exact distance order with **Keep Racing** and **Restart Grid** actions.
- **Pause-Sheet Reachability (`v1.9.0`)**: Every `TOUCHES.md` trigger stays directly reachable from **Pause (`Esc`)** (`WorkshopSheet`): Passengers & Baa-bara (`Map & Journal → Passengers`), Chauffeur Errands (`Map & Journal → Errands`), all 21 `Drive Here` plaques (`Map & Journal → Buildings`), Milestones, `Day / Dusk / Night / Cycle` & `Weather` for Nocturnal Kiwi/Gas Lamps (`Settings`), `WASD / 3-Pedal` (`Driving Setup`), `Photo Mode` + `F2/F12` Postcard + WebM (`Camera & Postcard`), and `Pre-Race ↔ Race` / `Reset Car / Restart Grid` (sheet footer).

---

## 5. Cinematography, Light, World & Audio Guardrails (`GAME_DESIGN.md` §3, `plans/visuals/PLAN.md`)

- **Cinema Director Cuts (`Orbit` / `4`)**: `createCinemaDirector` cycles roadside passes, balcony overlooks, pedestrian eye-level angles, rolling quarter-rear tracking, and rival-passenger shots, ray-testing against building colliders so Whitestone walls never block the car.
- **Restrained Outdoor Light (No Town-Wide Bloom)**: Outdoor sky-dome + PMREM reflections, height-layered harbour fog, and a car-following `2048²` shadow box. Never add town-wide bloom or heavy motion blur.
- **Lived-In Surfaces (No Overclean Facades)**: Preserve mortar texture, soot streaks, damp plinths, open shopfront doors, raised-sash windows, and generic 1914 period wall bills (`WOOL SALE`, `AUCTION`, `PUBLIC NOTICE`, `TO LET`, `LOST DOG`).
- **Living Sea, Grass, Trees & Painted Flowers**: Keep animated South Pacific harbour swells/Fresnel (`waterSurface.ts`), blended tussock/gravel/mud ground (`textures.ts`), *Cordyline* cabbage palms & macrocarpa cards, and hand-painted folk-style flowers.
- **Natural Accented Voices (Nothing Mechanical)**: Prioritize natural/neural `en-NZ`, `en-AU`, `en-GB`, `en-SC` voices, filter out mechanical/novelty voices, and never feed literal stage directions like `(Translation: ...)` to speech synthesis.

### Road dust and chimney smoke (C-120, C-113, 24 Dec 2026)
- **Dust**: on a dry road in the warm months the Model T, the rival cars and the drays trail pale dust that hangs, spreads and drifts inland with the sea wind; most on the Cape Wanbrow gravel, less in town, little on the cobbles, none on the wharf timber. A wet road gives spray, snow a white plume, and from June to August dry roads raise nothing. Following a car never hides more than about a third of the road ahead.
- **Smoke**: only from chimneys the buildings have. Kitchen flues first thing, at noon and at tea time; every grate on a winter evening; the flour mill and the foundry while they work; almost none in the small hours. It leans the same way as the dust, the rain and the steamer's smoke.

### Level crossing keeper (C-026, 24 Dec 2026)
- **The flag comes out before the train** (`src/sim/crossingKeeper.ts`): the keeper walks from his hut to the kerb, shakes the red flag out over the road, looks up and down the line while he holds it, and rolls it up again as he walks back. After dark he carries a lamp that shows red.
- **He calls out once as you come up, and once more if you drive past him** (`pickCrossingKeeperLine`, `src/sim/streetVoices.ts`): two pools of varied lines, no courtesy penalty. The engine whistles as the road closes.
- **The train never stops for good**: with the Ford on the rails the driver brakes to walking pace and pushes on, so a parked car cannot block the railway or the Race. Only when the Ford is jammed against a building or the town's edge does he stop, wait 12 seconds for it to get out, and then back his train off the line.
