# Oamaru 1914 — Feature Ideas & Status Tracker

**Version:** `v1.9.5` · **Related Docs:** [`GAME_DESIGN.md`](./GAME_DESIGN.md) (Executed Design) · [`HISTORY.md`](./HISTORY.md) (Historical Accuracy Register) · [`TOUCHES.md`](./TOUCHES.md) (Granular Touches) · [`PERSONALITIES.md`](./PERSONALITIES.md) (Characters) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md) (Version & Fixes Log) · [`PLATFORM.md`](./PLATFORM.md) (Desktop & Mobile)

Every feature idea below carries an explicit implementation status verified against the current codebase:
- **`done`** — Shipped and documented in [`GAME_DESIGN.md`](./GAME_DESIGN.md) / [`PLATFORM.md`](./PLATFORM.md)
- **`partial`** — Core functionality shipped, with specific expansion items remaining
- **`not done`** — Not yet built

---

## Status Summary

| # | Idea | Status | Documented Where (if executed) |
|---|---|---|---|
| 1 | Structured Errand / Route System | **`partial`** | `GAME_DESIGN.md` §1 (`src/sim/errands.ts`) |
| 2 | Achievement & Milestone System | **`done`** | `GAME_DESIGN.md` §1 (`src/sim/achievements.ts`, `WorkshopSheet.tsx`) |
| 3 | Weather & Season Progression | **`partial`** | `GAME_DESIGN.md` §2 (`src/sim/climate.ts`) |
| 4 | Refined Planetary Transmission Physics | **`partial`** | `GAME_DESIGN.md` §1, §4 (`src/sim/physics.ts`) |
| 5 | Expanded Environmental Interactions | **`done`** | `GAME_DESIGN.md` §2, §3 (`src/sim/oamaruTraffic.ts`) |
| 6 | Photo Mode with Historical Context | **`partial`** | `GAME_DESIGN.md` §3 (`OamaruViewport.tsx`, `historicalBuildings.ts`) |
| 7 | Additional Locations Beyond Core Area | **`partial`** | `GAME_DESIGN.md` §2 (`src/sim/terrain.ts`, `oamaruWorld.ts`) |
| 8 | Historical Vehicle Variants | **`not done`** | — |
| 9 | NPC Character Development & Local Voices | **`done`** | `GAME_DESIGN.md` §3, §4 (`streetVoices.ts`, `passengers.ts`, `audio.ts`) |
| 10 | Integrated Historical Encyclopedia & Guided Tour | **`done`** | `GAME_DESIGN.md` §1, §2 (`historicalBuildings.ts`, `StartShieldModal.tsx`) |
| 11 | Accessibility & Driving Mode Options | **`partial`** | `GAME_DESIGN.md` §3, `PLATFORM.md` (`App.tsx`, `WorkshopSheet.tsx`) |
| 12 | Performance & Platform Considerations | **`partial`** | `PLATFORM.md` (`MobileTouchControls.tsx`, `OamaruViewport.tsx`) |
| 13 | Time-Based Events & Leaderboards | **`not done`** | — (local lap timing & courtesy saved locally only) |
| 14 | User-Created Content Pipeline | **`not done`** | — |
| 15 | Dead-Pan British/NZ Humour | **`done`** | `GAME_DESIGN.md` §4 (`streetVoices.ts`, `passengers.ts`) |
| 16 | Authentic Yet Playful Historical Accuracy | **`done`** | `GAME_DESIGN.md` §2, §3, §5 (`oamaruWorld.ts`, `textures.ts`) |
| 17 | 11-Entrant Race Grid, Export Cask Sabotage & ~50% Catch-Up | **`done`** | `GAME_DESIGN.md` §2, `TOUCHES.md` §4 (`oamaruTraffic.ts`, `OamaruViewport.tsx`) |
| 18 | Pre-Race Mechanic Passenger Tour, Free Head-Look & Persistent Kiwi Grudge | **`done`** | `GAME_DESIGN.md` §1–§3, `TOUCHES.md` §1, §3 (`arthurTour.ts`, `OamaruViewport.tsx`, `App.tsx`) |

---

## Core Gameplay Systems

### 1. Structured Errand / Route System — `Status: partial`
- **Done**: 4 named multi-stop chauffeur errands in `src/sim/errands.ts` (*Royal Mail Dispatch*, *Harbour Master Survey*, *Otago Wheat Sample*, *Cape Wanbrow Signal Station Run*) with pickup/dropoff prompts, clean-streak tracking, and `localStorage` completion counts; documented in `GAME_DESIGN.md` §1.
- **Not done**: 5–10 difficulty-tiered routes and progressive route unlocking.

### 2. Achievement & Milestone System — `Status: done`
- **Done**: 6 Oamaru 1914 heritage milestones (*First Ignition*, *Arthur's Apprentice*, *Oamaru Chauffeur*, *Cape Wanbrow Climber*, *Four Seasons in One Day*, *Oamaru Courtesy*) persisted in `localStorage` (`src/sim/achievements.ts`), complete with chime notifications, HUD unlock toasts, and a **Milestones** section inside **Pause (`Esc`) → Map & Journal** (`WorkshopSheet.tsx`); documented in `GAME_DESIGN.md` §1.

### 3. Weather & Season Progression — `Status: partial`
- **Done**: Southern Hemisphere astronomical daylight and temperature curve (`src/sim/climate.ts`), `Auto` seasonal weather probabilities, 5 selectable weather states (`sunny`, `cloudy`, `rainy`, `snowy`, `windy`), time-of-day presets, wet/snow road traction, working windscreen wiper, and winter snow cover; documented in `GAME_DESIGN.md` §2.
- **Done (25 Dec, U-069)**: trees that shed their leaves turn in April and May and stand bare to early October (`leafState()` in `src/sim/vegetation.ts`).
- **Not done**: Autumn colour in the grass and ground.

---

## Technical Enhancements

### 4. Refined Planetary Transmission Physics — `Status: partial`
- **Done**: Authentic 3-pedal planetary gearbox (`Low`, `High`, `Reverse`, `Park/Neutral` handbrake), spark timing & hand throttle levers, hand-crank kickback if spark is over-advanced, thermosyphon radiator boiling/steaming, engine braking/backfire, and surface-dependent per-axle friction-circle traction (`TRACTION_BRAKE_TABLE`: dry macadam > dry cobbles > Otago gravel > wet cobbles > mud) with controllable rear-only brake lockup, skid decals, `tyreScrub` audio, spray, and micro-shake (`src/sim/physics.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`); documented in `GAME_DESIGN.md` §1, §2 & §4.
- **Not done**: Petrol fuel consumption/range limits and an optional hill-start hold assist.

### 5. Expanded Environmental Interactions — `Status: done`
- **Done**: 180 directional tyre-track/rut stamps, wet cobble/macadam reflections, dynamic horse-drawn drays, rival Model T cars, crossing steam locomotive, cyclists, sidestepping pedestrians, reacting dogs, Merino sheep, goats, cats, and the Highland bagpiper with solid bouncing collisions (`src/sim/oamaruTraffic.ts`, `src/components/OamaruViewport.tsx`); documented in `GAME_DESIGN.md` §2 & §3.
- *(Optional future polish: splash water particles when driving through puddles.)*

### 6. Photo Mode with Historical Context — `Status: partial`
- **Done**: Four camera presets (`Driver`, `Chase`, `Bonnet`, `Cinema Orbit`), named **Photo Mode** (`WorkshopSheet.tsx` → `Camera & Postcard`) hiding HUD chrome, `HUD` Minimal toggle (`KeyU`), dedicated **1914 Postcard Snapshot (`F2` / `F12` / `Save Postcard`)** exporting caption-stamped PNGs with the nearest architectural landmark, independent-angle WebM video recording (`src/components/OamaruViewport.tsx`), and 20 clickable historical building plaques (`src/sim/historicalBuildings.ts`); documented in `GAME_DESIGN.md` §3 & `PLATFORM.md`.
- **Not done**: In-app multi-photo gallery and one-click social sharing.

---

## Content Expansion

### 7. Additional Locations Beyond Core Area — `Status: partial`
- **Done**: Expanded Victorian precinct (Harbour, Thames, Itchen, Severn), Sumpter Wharf & breakwater, Cape Wanbrow ridge & 12% summit lookout climb, night lighting, Otago gravel verges, and rainy/snowy weather variants (`src/sim/terrain.ts`, `src/sim/oamaruWorld.ts`); documented in `GAME_DESIGN.md` §2.
- **Not done**: Winding rural countryside beyond town boundaries and seasonal festival decorations (e.g., Christmas lights or harvest stalls).

### 8. Vehicle Variants (Historical) — `Status: not done`
- **Current state**: Player drives the 1914 Model T Touring alongside AI rival tourers and horse-drawn drays; the Race and lesson remain in the Ford. The open Searle bus remains the existing tour-bus path (H-092/A-039).
- **Not done**: Selectable Model T Runabout, Delivery Van or sidecar variants, and an additional closed Searle-attributed tour bus from REF-114/H-180 (catalogued c.1915). Gilles's scope is **“We can tour in the buse(s). Race in the Ford so far.”** The closed bus is a candidate only: its make, identity with H-094, dimensions and 1914 operation are unverified, and any later-vehicle exception needs Gilles's explicit acceptance (A-094). No closed-bus code has started.

### 9. NPC Character Development & Local Voices — `Status: done`
- **Done**: Role-matched street voices (`src/sim/streetVoices.ts`, `src/sim/audio.ts`) covering casual Oamaru gossip, scolding warnings, constable whistles, 5 expressive passengers (Mechanic Arthur, Merino Sheep, Lady, Schoolboy, Captain), and dead-pan commentary—prioritizing neural/natural `en-NZ`, `en-AU`, `en-GB`, and `en-SC` voices over robotic synths; documented in `GAME_DESIGN.md` §3 & §4.
- *(Future upgrade: optional pre-recorded regional voice clips to guarantee zero browser-TTS variance.)*

---

## Educational & Accessibility Value

### 10. Integrated Historical Encyclopedia & Guided Tour — `Status: done`
- **Done**: Heritage Plaques & Town Map drawer detailing 20 Oamaru landmarks (`src/sim/historicalBuildings.ts`), Start Shield quick instructions (`src/components/StartShieldModal.tsx`), Mechanic Arthur's 6-step interactive cockpit tour (`src/sim/passengers.ts`), and Unity C# reference scripts (`src/sim/unityScripts.ts`); documented in `GAME_DESIGN.md` §1 & §2.

### 11. Accessibility & Driving Mode Options — `Status: partial`
- **Done**: Accessible `WASD` vs Authentic `3-Pedal` driving modes, Mechanic Arthur's step-by-step tutorial, touch-aware control hints (`C-011`), `Fun` vs `Realistic` quality/visual toggle inside Settings, HUD Full/Minimal toggle (`KeyU`), `Hold R (1s)` safe reset, always-visible `InstrumentPill`, live `LiveHandsStrip`, and pausing tabbed `WorkshopSheet.tsx` (`Esc`); documented in `GAME_DESIGN.md` §3 & `PLATFORM.md`.
- **Not done**: Colour-blindness surface filters and a configurable beginner speed cap.

### 12. Performance & Platform Considerations — `Status: partial`
- **Done**: Responsive mobile touch controls (`src/components/MobileTouchControls.tsx`) with automatic coarse-pointer detection, `navigator.vibrate` tactile haptics on taps/pedals, stacked `375×812` mobile HUD cards (`C-010`) and `1024px+` minimap clearance (`G-001`), `Fun` / `Realistic` quality modes, and automatic software-GL fallback safeguards (`OamaruViewport.tsx`); documented in `PLATFORM.md`.
- **Not done**: Gyroscope tilt steering, URL-hash progress bookmarking, and PWA `manifest.json` + offline service worker.

---

## Community & Social Features

### 13. Time-Based Events & Leaderboards — `Status: not done`
- **Current state**: Pre-Race / Ready-to-Race lap timing and courtesy records are saved locally in `localStorage`.
- **Not done**: Online route leaderboards or calendar-triggered seasonal competitions.

### 14. User-Created Content Pipeline — `Status: not done`
- **Not done**: Custom waypoint route editor and community photo contests.

### 19. Weathered Stone on the Measured Fronts — `Status: not done`
- **Current state**: the carved fronts of Harbour and Tyne Streets (`C-211`) are pale and even. Gilles, 27 Dec 2026, on the sheets of these streets: "We can leave the stone like that and look at 'burnishing' it later."
- **Idea**: soot under cornices and sills, streaks below the ends of ledges, damp at the foot of the wall, worn edges. One rule for every front, made from what the front's table already says of its mouldings and openings, drawn in the shade each corner carries (`lit` in `src/sim/render/mouldings.ts`): no paint by hand on one building, no new material or shader program.
- **First**: find how the stone looked about 1914 on the stored photographs (`docs/history/buildings/`); today's stone has been cleaned.

---

## The "X Factor" — Core Personality

### 15. Lean Into the Dead-Pan Humour — `Status: done`
- **Done**: Understated British/NZ dry comedy woven through street voices, bagpiper-hit quips, passenger reactions, and Model T mechanical quirks; documented in `GAME_DESIGN.md` §4.

### 16. Authentic Yet Playful Historical Accuracy — `Status: done`
- **Done**: Verified 1914 civic & bank names (`Bank of New Zealand` `H-012`, `Bank of New South Wales`, `National Bank` `H-013`, `Oamaru Town Hall and Opera House`, `Oamaru Courthouse`, `Chief Post Office` 1894 clock tower), documented building candidates (`Connell & Clowes`, `A. H. Maude`, `Dalgety, Rattray & Co.`, `Neill Brothers`, `Queen’s Hotel`, `J. G. Flett`, `N.Z. Elevator Company`), plain 1914 trade signs, plain `Cape Wanbrow Summit Lookout` pavilion (`C-007`–`C-009`), dry no-licence precinct rules (`H-010`/`H-011`), flickering municipal gas lamps (`H-009`), telegraph/telephone poles with glass insulators (no municipal electricity or street tramway, `H-001`/`H-003`), 3 ft 6 in (`1.067 m`) NZR harbour siding (`H-007`), open shopfronts, moving harbour sea, Stewart-Warner gauges, and planetary pedals; documented in `GAME_DESIGN.md` §2, §3, §5 and `HISTORY.md`.

### 17. 11-Entrant Race Start Grid, Export Cask Sabotage & ~50% Catch-Up Surge — `Status: done`
- **Done**: Full 11-entrant Harbour Street start grid in `Race` mode (your Model T + 3 Buick touring cars + 2 Edwardian bicycles + 5 articulated racing animals: horse, sheep, dog, goose, cat), kerbside Race Marshal `3-2-1-GO` flag-drop countdown with engine revving on grid hold, horse-drawn **North Otago Brewery** export dray dropping bouncing oak casks ahead of the harbour rail siding, comically competitive animal rubber-banding + late-lap rolled 3-challenger surge keeping front-runner win odds at ~50% or less, live `1st/11` HUD & color-coded minimap dots, and post-lap 11-entrant Official Trial Standings modal; documented in `GAME_DESIGN.md` §2 and `TOUCHES.md` §4.

### 18. Pre-Race Mechanic Passenger Tour, Free Head-Look & Persistent Nocturnal Kiwi Grudge — `Status: done`
- **Done**: Optional **Ride with Mechanic Arthur** vs. **Drive Solo** choice on Pre-Race launch (`StartShieldModal.tsx` & `App.tsx`); autonomous right-hand-seat Model T startup demo and full narrated 6-leg circuit tour with local gossip, landmark notes, bagpiper humour, nocturnal Kiwi warning, **Take Wheel Now** skip button, and animated kerbside seat handover (`src/sim/arthurTour.ts`, `src/sim/modelTGeometry.ts`); conflict-free head-look (RMB/MMB drag with pointer lock while held + `clientX/Y` fallback, `KeyB` over-the-shoulder look-back at `±105°`, `KeyZ` recentre, Gamepad right stick, mobile 1-finger canvas drag, and opt-in Gyro Look) driving both cockpit/bonnet camera and 3D occupant head rotation; and `localStorage`-persisted nocturnal Kiwi grudge (`oamaru_1914_kiwi_grudge_v1`) remembered across reloads and vehicle resets until cleared by stopping beside Constable Finch; documented in `GAME_DESIGN.md`, `TOUCHES.md`, `PERSONALITIES.md`, `PLATFORM.md`, and `plans/arthur-tour-headlook/PLAN.md`.
