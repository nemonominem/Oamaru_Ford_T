# ISSUES.md - Shared Bug & Accuracy Ledger (Oamaru 1914)

Single source of truth for every open problem in the game. Three reporters write here. Read it before planning any fix; update it after every fix.

## Reporters and ID prefixes

| Prefix | Reporter | How they test |
|---|---|---|
| U- | Gilles (owner) | Plays the game; final say on design |
| C- | Claude (second-level player QA and historical-accuracy checker) | Plays the live preview in a real browser (desktop/tablet/mobile), measures audio and speech telemetry, and audits the docs and historical accuracy against sources |
| G- | Gemini (AI Studio build agent) | QA.md headless contact sheets and __oamaruQa telemetry |

IDs are never reused. Each reporter numbers their own entries (C-001, C-002, ...).

## Rules

1. Gemini logs its own QA findings here as G- entries; it does not edit C- or U- entries except the Status and Fix columns.
2. Status values: open, planned, fixed-unverified, verified, wontfix, superseded.
3. Only the original reporter, Gilles, or Claude (after an L2 re-test in play; standing delegation from Gilles, 2026-11-30, also for U- entries) moves an entry to verified. Gemini sets fixed-unverified after implementing.
4. Type values: BUG, HIST (historical accuracy), AUDIO, PERF, UX, FEATURE, DOCS, TOOLING.
5. HIST entries are governed by HISTORY.md: a HIST verdict outranks TOUCHES.md and earlier design notes. If a signature touch is anachronistic, it is removed or replaced with a period-correct equivalent, and TOUCHES.md is updated.
6. Severity: P0 crash/blocker, P1 broken feature or clear anachronism, P2 visible defect, P3 polish.
7. Every fix entry names the files changed and how it was verified; also log it in FIXES_AUDIT.md.

## Ledger

| ID | Date | Type | Sev | Summary | Status | Fix / plan ref |
|---|---|---|---|---|---|---|
| U-001 | 2026-11-27 | BUG | P2 | Tram catenary masts drawn wrongly; they touch no overhead wire | superseded by C-001 | |
| C-001 | 2026-11-27 | HIST | P1 | Electric street tramway, tramcar and catenary did not exist in Oamaru in 1914 | verified | `src/sim/oamaruWorld.ts`, `src/components/OamaruViewport.tsx`, `QA.md`, `GAME_DESIGN.md`, `README.md`, `TOUCHES.md`, `AGENTS.md`, `FIXES_AUDIT.md`. Verified: `grep` 0 tram refs in `src/`; Playwright `__oamaruQa.stepTraffic` `hasTram: false`; contact-sheet Harbour St panels clean. |
| C-002 | 2026-11-27 | HIST | P1 | Electric power lines and electric street lighting are anachronistic for 1914 Oamaru | fixed-unverified | `src/sim/oamaruWorld.ts`, `src/sim/terrain.ts`, `TOUCHES.md`, `GAME_DESIGN.md`, `QA.md`, `FIXES_AUDIT.md`. Verified: Dusk `19:30` Playwright contact sheet shows tapered warm-flickering gas lanterns & timber telegraph poles with glass insulators (no transformers/power mains). |
| C-003 | 2026-11-27 | HIST | P2 | Railway track: only documented NZR lines and harbour sidings, 3 ft 6 in gauge | fixed-unverified | `src/sim/oamaruWorld.ts`, `src/sim/historicalBuildings.ts`, `GAME_DESIGN.md`, `FIXES_AUDIT.md`. Verified: `NZR_HALF_GAUGE = 0.5335` (`1.067 m`) unified across Harbour Siding, shunting loco/wagon wheelsets & Thames North Overbridge + 45 sleepers; zero rails on public streets. |
| C-004 | 2026-11-27 | DOCS | P3 | .agents/skills/oamaru-1914-dev/SKILL.md says v1.5.0; app is v1.6.0 | fixed-unverified | `.agents/skills/oamaru-1914-dev/SKILL.md`, `AGENTS.md`, `package.json`, `StartShieldModal.tsx`, `FIXES_AUDIT.md` (all synced to `v1.7.0` with `ISSUES.md` + `HISTORY.md` rules). |
| C-005 | 2026-11-27 | TOOLING | P2 | No audio/speech telemetry for QA | verified | `src/sim/audio.ts`, `src/components/OamaruViewport.tsx`, `QA.md`, `AGENTS.md`, `FIXES_AUDIT.md`. Verified via Playwright: `__oamaruQa.audio()` (`contextState: "running"`, `rms`, `peak`, `clipping: false`, all 9 source gains) & `speechLog()`/`clearSpeechLog()`. |
| U-002 | 2026-11-27 | UX | P1 | Shift+Arrow head-look unusable: Shift is the Low pedal and arrows drive | verified | `src/sim/types.ts`, `src/App.tsx`, `src/components/OamaruViewport.tsx`, `src/components/ControlDock.tsx`, `src/components/StartShieldModal.tsx`, `src/sim/arthurTour.ts`, `PLATFORM.md`, `TOUCHES.md`, `FIXES_AUDIT.md`. Verified via Playwright: `Shift+ArrowLeft` keeps `headLook=0`; RMB drag pans `±1.83 rad`; `KeyB` clamps to `1.83 rad` (`105°`); `KeyZ` recentres to `0`. |
| U-003 | 2026-11-27 | BUG | P1 | Passengers other than Baa-bara can board in Race mode | verified | `src/sim/passengers.ts`, `src/App.tsx`, `src/components/ControlDock.tsx`, `src/components/OamaruViewport.tsx`, `FIXES_AUDIT.md`. Verified via Playwright: `__oamaruQa.assertRacePassengerExclusivity().ok === true`; aboard Arthur evicted to `null` on Race switch; non-sheep `Pull Up Nearby` & `Errands` disabled in Race. |
| U-004 | 2026-11-27 | FEATURE | P2 | Skidding at speed and on wet cobbles, gravel or mud | fixed-unverified | `src/sim/types.ts`, `src/sim/terrain.ts`, `src/sim/oamaruWorld.ts`, `src/components/ControlDock.tsx`, `src/sim/physics.ts` (`TRACTION_BRAKE_TABLE`), `src/sim/audio.ts` (`tyreScrub`), `src/components/OamaruViewport.tsx`, `TOUCHES.md`, `GAME_DESIGN.md`, `FIXES_AUDIT.md`. Verified: Playwright `probeSkidPhysics` (`macadam 0.84 > cobbles 0.74 > gravel 0.60 > wet cobbles 0.4662 > mud 0.34`, dry cruise `slipRatio=0`, 20 mph hard brake `rearLocked=true`, `maxSlip=1`, controllable `-29.9°` yaw & clean release recovery); live Harbour St drive (`sawLiveLock=true`, `peakTyreScrub=0.0751`, passenger/crowd skid speech, Chase skid decals/spray in contact sheet); `stepTraffic` (`0` jump/yaw regression) & full `stepArthur` circuit (`completed=true`). |
| U-005 | 2026-11-27 | BUG | P2 | Voice says this is not a race course while in Race mode | verified | `src/sim/streetVoices.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/passengers.ts`, `src/components/OamaruViewport.tsx`, `PERSONALITIES.md`, `TOUCHES.md`, `FIXES_AUDIT.md`. Verified via Playwright `__oamaruQa.speechLog()`: Race fast pass yielded `0` speed scolds & Race cheers only. |
| C-006 | 2026-11-27 | HIST | P1 | Oamaru was a dry (no-licence) district 1906-1960: no licensed pubs; brewery van misnamed | verified | `src/sim/oamaruWorld.ts`, `src/sim/historicalBuildings.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/streetVoices.ts`, `src/sim/passengers.ts`, `src/components/OamaruViewport.tsx`, `TOUCHES.md`, `PERSONALITIES.md`, `FIXES_AUDIT.md`. Verified: `grep` 0 forbidden pub/brewery matches in `src/`; `hasCrownVan: false`; generic posters & dry signage. |
| C-007 | 2026-11-27 | HIST | P2 | Colonial Bank sign: it had been the Bank of New Zealand since 1895 | verified | `src/sim/oamaruWorld.ts`, `src/sim/historicalBuildings.ts`, `GAME_DESIGN.md`, `FIXES_AUDIT.md`. Verified: `grep` 0 `Colonial Bank Annex` hits in `src/`; Playwright landmark plaque & facade render confirmed `Bank of New Zealand`. |
| C-008 | 2026-11-27 | HIST | P2 | Modern or wrong names on real buildings (Forrester Gallery, Waitaki Courthouse, Municipal Theatre) | verified | `src/sim/oamaruWorld.ts`, `src/sim/historicalBuildings.ts`, `src/sim/terrain.ts`, `src/sim/errands.ts`, `src/sim/passengers.ts`, `src/sim/oamaruTraffic.ts`, `GAME_DESIGN.md`, `FIXES_AUDIT.md`. Verified: `grep` 0 forbidden modern name/chime hits in `src/`; Playwright confirmed `Bank of New South Wales`, `Oamaru Courthouse`, `Oamaru Town Hall and Opera House`, and Chief Post Office 1894 clock-tower plaque without unverified chimes claim. |
| C-009 | 2026-11-27 | HIST | P2 | About 25 shop and building names are unverified or invented | fixed-unverified | `src/sim/oamaruWorld.ts`, `src/sim/historicalBuildings.ts`, `src/sim/terrain.ts`, `src/sim/errands.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/streetVoices.ts`, `src/sim/arthurTour.ts`, `src/sim/achievements.ts`, `GAME_DESIGN.md`, `FIXES_AUDIT.md`. Verified: `grep` 0 retired `U` building names/unverified founding dates in `src/`; Cape Wanbrow rebuilt into low stone `Cape Wanbrow Summit Lookout` pavilion (verified in Chase/wharf contact sheet & plaque text). |
| G-001 | 2026-11-27 | UX | P3 | Mechanic Arthur Passenger Tour HUD banner overlaps left edge of 1914 Map minimap at 1024px viewport | fixed-unverified | `src/components/OamaruViewport.tsx`, `PLATFORM.md`, `FIXES_AUDIT.md`. Verified: 1024×640 Playwright bounding-box check + contact sheet confirm `arthurTourHud` and top HUD banners maintain clean horizontal gap clear of top-right `1914 Map` minimap. |
| C-010 | 2026-11-27 | UX | P2 | Mobile 375x812: First Lesson banner overlaps the street-dialogue card at top left | verified | `src/components/OamaruViewport.tsx`, `PLATFORM.md`, `FIXES_AUDIT.md`. Verified: 375×812 mobile Playwright bounding-box check (`Pre-Race -> Drive Solo`) confirms unified top flex stack keeps `First Lesson` / passenger banner and `dialogue` card vertically separated (`0` overlap). |
| C-011 | 2026-11-27 | UX | P3 | Mobile: lesson hint says press P on a touch device | verified | `src/App.tsx`, `src/components/OamaruViewport.tsx`, `src/components/StartShieldModal.tsx`, `src/components/ControlDock.tsx`, `src/sim/passengers.ts`, `src/sim/arthurTour.ts`, `PLATFORM.md`, `FIXES_AUDIT.md`. Verified: 375×812 `hasTouch: true` DOM scan + `grep` confirmed touch-mode `StartShieldModal`, `ControlDock`, and HUD banners use touch labels + `"Drag to look around"` with zero hotkey tokens or unimplemented `"double-tap"` claims. |
| C-012 | 2026-11-27 | TOOLING | P3 | Dev preview logs 429 responses on load (live build clean); QA temp scripts left in tmp/ | fixed-unverified | `QA.md`, `FIXES_AUDIT.md`. Verified: `localhost:3000` Playwright check (`Pre-Race -> Drive Solo` & `Ride with Mechanic Arthur`) recorded `0` console errors and `0` failed responses; `QA.md` documents benign `ais-dev-*` preview proxy `429` exclusion and updated §4–§5 Pre-Race selectors; `tmp/` and `qa_shots_tmp/` confirmed deleted. |
| U-006 | 2026-11-29 | UX | P1 | Head-look while driving not found by Gilles: works only in Driver/Bonnet cameras, no hint, no up/down awareness | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| U-007 | 2026-11-29 | UX | P3 | Touch Brake button icon "II" reads as Pause | planned | Round 3b, folded into C-023/C-024 (`plans/qa/2026-11-30_PLAN.md`) |
| C-013 | 2026-11-29 | BUG | P3 | window.__oamaruQa is exposed on the public published build (should be dev-gated) | open | Round 4 |
| U-008 | 2026-11-29 | VIS | P2 | First-floor balcony railing runs along the front only; the two open side ends have no railing | open | Round 4 |
| C-014 | 2026-11-30 | BUG | P2 | Car gains speed during a full-lock slide (energy gain in the skid model) | open | Round 4 |
| C-015 | 2026-11-30 | BUG | P2 | Lower grip (rain, snow) does not limit cornering: yaw through a full-lock slide is the same as dry | open | Round 4 |
| C-016 | 2026-11-30 | HIST | P3 | Criterion Hotel card claims it traded as a temperance hotel under no-licence: unverified | open | Round 4 |
| C-017 | 2026-11-30 | UX | P2 | UX Round A-1: independent instrument pill (mph, gear, park, HOT warning; race data only in Race); Control Dock closed by default | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| C-018 | 2026-11-30 | UX | P2 | UX Round A-2: one caption line (Arthur > prompt > chatter) plus objective chip; remove the Arthur banner and in-game title line | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| C-019 | 2026-11-30 | BUG | P2 | UX Round A-3: release all held inputs on blur, visibilitychange, pointercancel, pause and rotation | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| C-020 | 2026-11-30 | UX | P2 | UX Round A-4: settings, map and controls open as sheets that pause the game; never overlay live touch controls | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| C-021 | 2026-11-30 | UX | P3 | UX Round A-5: compass minimap on phones (68-84 px) plus next-turn cue; tap opens the full map | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-022 | 2026-11-30 | UX | P3 | UX Round A-6: safe keys: hold R to reset, F2 alongside F12, quality toggle moved to settings, start card without key table | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| C-023 | 2026-11-30 | UX | P2 | UX Round B-7: reserved touch bands: dash band under the 3D view in portrait, corner anchors in landscape, safe-area insets | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-024 | 2026-11-30 | UX | P2 | UX Round B-8: proportional spring-return steering pad (about 150 px brass arc); Left/Right buttons kept as a settings option | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-025 | 2026-11-30 | UX | P2 | UX Round B-9: move the Control Dock content into the pause-sheet tabs; delete the Control Dock and the Move bar | planned | Round 3a (`plans/qa/2026-11-30_PLAN.md`) |
| U-009 | 2026-11-30 | BUG | P2 | Whitestone facade looks diseased: faint ghost windows, sills and blotches drawn semi-transparently across the plain wall between the real 3D windows (Gilles screenshot, v1.9.0 dev) | open | Round 3a finish (see Details) |
| U-010 | 2026-11-30 | BUG | P1 | Gilles could not switch to the Driver view (v1.9.0 dev, desktop, driving alone: no passenger, no Arthur). Not reproduced by Claude on desktop Free drive straight after start: key 1 and pause sheet Driver (1) both work | open | Round 3a finish (see Details) |
| U-011 | 2026-11-30 | BUG | P2 | Captain Pike merges with the car: seated passenger body intersects the seat/body shell and the camera ends up inside his back | open | Round 3a finish (see Details) |
| U-012 | 2026-11-30 | BUG | P2 | Pedestrians, constable, horse, dray and wheel sink into the raised footpath: actors are grounded at road height, not at footpath (kerb) height | open | Round 3a finish (see Details) |
| U-013 | 2026-11-30 | UX | P2 | Optional controls overlay (approved by Gilles): toggle on/off, driving controls on the left, view/camera controls on the right, in the glyphs of the last input device; shown on first drive then fades | open | Round 3b (see Details) |
| U-014 | 2026-11-30 | HIST | P1 | Railway flyover is not linked to any rail track | superseded by C-026 | |
| C-026 | 2026-11-30 | HIST | P1 | Recreate the 1914 Oamaru railway: level crossing with keeper, creek bridge, goods office, harbour siding, period trains; remove the overbridge | open | Round 4 |

## Details

### U-001 - Catenary masts touch no overhead wire
Reported by Gilles. Superseded: the correct fix is removal (C-001), not drawing the wires.

### U-002 - Head-look control conflict (UX, P1)
- Reported by Gilles. Root cause: in 3-Pedal mode Shift is the Low pedal (README) and the arrow keys steer/throttle, so Shift+Arrow (TOUCHES.md, FIXES_AUDIT fix 6) cannot work while driving.
- Required (driving-sim practice): remove Shift+Arrow head-look. Desktop: free look by holding the right mouse button and dragging (or middle mouse), with pointer lock while held; the view springs back to centre on release; mouse wheel or a key for a quick look-back is optional; a recentre key that is free in both control modes (check every binding in App.tsx first). Gamepad: right stick looks, spring-return. Tablet and mobile: one-finger drag on any area of the canvas not covered by touch controls looks around (pointer capture, pointer id tracked so it never steals a pedal or steering touch), double-tap recentres, optional gyroscope look as an opt-in. Keep the existing yaw and pitch limits (plus or minus 105 degrees, -28 to +38 degrees) and the head and torso turning on the character model.
- Update PLATFORM.md, TOUCHES.md, README.md, the start-shield Quick Instructions and the control help.

### U-003 - Race-mode passenger exclusivity regression (BUG, P1)
- Reported by Gilles. Design (PERSONALITIES.md, FIXES_AUDIT): Baa-bara is the sole race-legal passenger (allowedInRace); the others decline with a period line. Observed: other passengers can board in Race mode.
- Check every boarding path: Passengers drawer jump, Accept Passenger button, proximity pickup, mobile passenger button, errands, and passengers already aboard when switching Pre-Race to Race (they should step down, ideally with a line). Add an __oamaruQa assertion that only Baa-bara can be aboard in Race.

### U-004 - Skidding (FEATURE, P2)
- Reported by Gilles. Model T tyres were narrow 30 x 3 and 30 x 3.5 clinchers with little grip; braking acted on the transmission and rear wheels only. Skids should come from the existing surface-traction model, not be scripted: a friction circle per axle with surface and wetness coefficients (dry macadam highest, then dry cobbles, gravel, wet cobbles and mud lowest), so that too much speed in a corner gives understeer or rear slide and hard braking locks the rear wheels.
- Feedback: existing tyre-mark decals while sliding, tyre scrub sound, gravel spray or mud splash, a little camera shake, Baa-bara and passenger reactions (PERSONALITIES.md already lists skids as a trigger), and sheep panic (TOUCHES.md).
- Keep it controllable at 20 mph top speed; no arcade drifting.

### U-005 - Mode-inappropriate voice line (BUG, P2)
- Reported by Gilles. In Race mode a voice says, in effect, that this is not a race course. Find every line with that meaning (streetVoices.ts, passengers.ts, audio.ts, constable and pedestrian lines) and gate it to Pre-Race only; give Race mode its own lines (spectators cheering, the constable waving the cars through).

### C-006 - No-licence Oamaru (HIST, P1)
- Finding: Oamaru carried no-licence at the 1905 poll; sale of liquor was banned from 1906 and only returned in the 1960s. Hotels ran as private or temperance hotels and boarding houses (HISTORY.md H-010).
- Required: no hotel, inn or sign may present itself as a licensed pub or bar (no ales and spirits signs, no bar interiors, no drinkers at a pub). Rename inn subtitles accordingly (for example Criterion Hotel - Private Hotel). The Crown Brewery van and rolling barrels: rename it the North Otago Brewery dray (the brewery existed until 1915, between Ribble and Dee streets) and route it towards the railway station or out of town, or remove it (H-011). Update TOUCHES.md and PERSONALITIES.md (Crown Brewery Driver) accordingly.
- Humour that fits the period: sly grog, a constable sniffing a suspicious parcel, men catching the train south for a drink, temperance tracts.

### C-007 - Colonial Bank Annex (HIST, P2)
Rename to Bank of New Zealand (it bought the Colonial Bank in 1895 and occupied the building until 1969). H-012.

### C-008 - Modern or wrong names on real buildings (HIST, P2)
- Plaque Forrester Gallery (Bank of NSW): in 1914 it was the Bank of New South Wales; Forrester Gallery is the modern name.
- Waitaki Courthouse: use Oamaru Courthouse (1882-83).
- Oamaru Opera House, Municipal Theatre: use Oamaru Town Hall and Opera House (1907).
- Chief Post Office: the clock tower was added in 1894, so it is present in 1914; check the plaque text and model.
See the register in HISTORY.md.

### C-009 - Unverified or invented names (HIST, P2)
- HISTORY.md now has a Building and shop-name register. Only names marked V may appear on signs and plaques. Names marked U (about 25, listed there) must be replaced by a documented name from the candidate list (Connell and Clowes, A. H. Maude, Dalgety Rattray and Co., NZ Elevator Company, J. G. Flett bookseller, Queen's Hotel, National Bank, Neill Brothers) or by a plain trade sign without a proper name until Claude verifies a 1914 occupant.
- Do not invent new proper names, dates or founding years for signs.

### C-001 - Remove the electric street tramway (HIST, P1)
- Finding: Oamaru had no urban passenger tramway (horse, steam or electric) in 1914. Oamaru does not appear among New Zealand tramway systems; towns with trams in 1914 were Auckland, Wellington, Christchurch, Dunedin, Invercargill, Napier, Whanganui and Gisborne. There was also no public electricity supply to power one before 1918 (see C-002).
- In game: "continuous closed 1914 street tramway loop with the Edwardian tramcar" (QA.md section 3, FIXES_AUDIT.md), catenary masts.
- Required: remove the tramcar, the street tram rails that are not railway, catenary masts and any trolley wire; remove tram collisions and the tram from AI/traffic; update QA.md, TOUCHES.md, README.md and GAME_DESIGN.md so the tram is not reintroduced.
- Period-correct replacements, if the street needs life: horse drays, carriers' carts, bicycles, a horse-drawn cab or coach, NZR goods wagons on the documented harbour sidings.
- Sources: HISTORY.md H-001, H-002.

### C-002 - No electric power distribution or electric street lighting in 1914 (HIST, P1)
- Finding: the Oamaru Borough Council electricity scheme was still being debated in letters to the Oamaru Mail in April 1914; the first pole was erected in July 1917; the scheme formally started in late September 1918.
- Required: streetlamps must be gas lamps (warm, flickering, lit by a lamplighter is a good touch); poles must be telegraph or telephone poles only (glass insulators on crossarms, no heavy power lines, no transformers); no electric shop signs. Private generators existed elsewhere, so an individual electrically lit building needs a documented source before it is shown.
- Sources: HISTORY.md H-003.

### C-003 - Railway track accuracy (HIST, P2)
- Keep NZR lines and harbour sidings only where their 1914 location is documented (breakwater and wharf area, Humber Street station area). NZR gauge is 3 ft 6 in (1067 mm), not standard gauge: check the rail spacing in the code.
- Do not extend rails through streets for atmosphere.
- Sources: HISTORY.md H-004, H-005.

### C-004 - Skill version drift (DOCS, P3)
Bump .agents/skills/oamaru-1914-dev/SKILL.md to v1.6.0 and add ISSUES.md and HISTORY.md to the AGENTS.md markdown suite table.

### C-005 - Audio and speech telemetry (TOOLING, P2)
Extend window.__oamaruQa (dev only, zero UI) with audio() (master-bus AnalyserNode inside audio.ts: context state, RMS, peak, clipping, per-source gains) and speechLog() / clearSpeechLog() (who, text up to 80 chars, voice, lang, queued/start/end/cancel times and cancel reason, recorded at every speechSynthesis.speak/cancel call site). Claude cannot hear; it verifies sound through this hook.

### G-001 - Arthur Tour banner overlaps minimap edge at 1024px width (UX, P3)
- Reported by Gemini via `QA.md` 1024×640 Playwright contact-sheet capture.
- In `src/components/OamaruViewport.tsx` (`arthurTourHud` top-center card, `w-[min(600px,calc(100vw-24px))]`), a 600px centered banner spans `x = 212..812px`, slightly overlapping the left edge of the top-right `1914 Map` minimap on `1024px` viewports. Tightening `max-w` or offsetting on medium/desktop widths when the minimap is open will clear it.

### C-010 - Mobile HUD overlap (UX, P2)
Found by Claude in L2 play on v1.7.0, mobile preset 375x812, Pre-Race then Drive Solo: the First Lesson: Mechanic Arthur banner (Pull Up to Arthur / Dismiss) is drawn over the top-left street-dialogue card, whose text shows through behind it. Stack or queue the two cards on narrow screens (same class of bug as G-001 and the QA.md HUD and Subtitles checklist).

### C-011 - Keyboard hint on touch devices (UX, P3)
The lesson banner says press P to take the lesson; on touch devices name the on-screen button instead (and check every hint string for key names when MobileTouchControls is active).

### C-012 - Dev preview 429s and temp files (TOOLING, P3)
The AI Studio dev preview logs 3 'Failed to load resource: 429' console errors on every load; the published v1.7.0 build logs none. Identify the requesting URL; if it is the platform's own, note it in QA.md as a benign exclusion. Also delete tmp/qa_round1.mjs and tmp/qa_verify2.mjs from the workspace (QA.md cleanup rule).

### Claude L2 verification notes, v1.7.0 (2026-11-27 23:45 NZ)
- Smoke test passed on desktop and mobile; republished v1.7.0 to oamaru-1914-ford-t-simulation.ai.studio (live build: v1.7.0, 0 console errors).
- C-005: window.__oamaruQa.audio() and speechLog() work: context running, rms about 0.07-0.10, peak below 0.27, no clipping; speechLog records voice, lang, start/end and cancel reasons. Fixed items stay fixed-unverified until Claude's targeted re-tests (next play slice).
- New start flow: Pre-Race now asks Ride with Mechanic Arthur or Drive Solo; update the QA.md section 5 selectors.

### U-006 - Head-look while driving is effectively undiscoverable (UX, P1)
- Reported by Gilles 2026-11-29 on v1.8.0: "Where is the feature where I can move the head up, down, left and right while driving, without interfering with the driving commands? Use the mouse for that while the keyboard drives."
- Claude repro on the live build v1.8.0 (desktop, Pre-Race, Drive Solo, W held): the game opens in the Orbit camera. In Orbit (4) and Chase (2) both right-mouse drag and KeyB leave snapshot().headLook at yaw 0 / pitch 0. In Driver (1) and Bonnet (3) right-mouse drag works (yaw 1.38, pitch 0.60 while held, springs back to 0 on release; driving continues at speed) and KeyB gives yaw 1.83. No on-screen hint mentions looking on desktop (page text contains no "look").
- Required: (a) mouse look must work while driving in every first-person view and, in Chase, orbit the chase camera instead of doing nothing; (b) add an optional hold-free mode: toggle mouse-look with a free key (check every binding in App.tsx) or a "Mouse look" switch in the Camera panel, using pointer lock, Esc releases; plain mouse movement then pans yaw and pitch (pitch about +-35 deg, yaw +-105 deg) and never touches throttle, steering or pedals; (c) show a one-line desktop hint the first time the driver drives in Driver view: "Right-drag (or M) to look around - Z recentres - B looks back"; (d) the start shield Quick Instructions and PLATFORM.md list it; (e) keep the U-002 guarantees (no Shift/Arrow conflicts).
- Verify: __oamaruQa.snapshot().headLook changes in cameras 1, 2 and 3 under mouse input with W held and speedMph rising; toggle mode works with no button held; Esc exits; hint appears once.

### U-007 - Touch Brake button icon reads as Pause (UX, P3)
- Reported by Gilles 2026-11-29 (screenshot of the touch dock): the red Brake button shows "II", which players read as a pause symbol; Drive shows a caret.
- Suggested: a brake-pedal or stop glyph (or just the word Brake bigger), keep the 64 px target. Verify at 375x812 and 844x390.

### C-013 - QA hook exposed on the public build (BUG, P3)
- Live https://oamaru-1914-ford-t-simulation.ai.studio v1.8.0: typeof window.__oamaruQa === "object" with snapshot, stepTraffic, stepArthur, probeSkidPhysics, audio, speechLog, clearSpeechLog, assertRacePassengerExclusivity. The approved Round 2 amendment said dev-gated.
- Required: expose only in dev or with ?qa=1 (so Claude L2 can still use it on the live build via the query flag); document the flag in QA.md.

### U-008 - Balcony railing missing on the side ends (VIS, P2)
- Reported by Gilles 2026-11-29 on v1.8.0 (screenshot: two-storey whitestone frontage with a first-floor balcony over the street verandah, cast-iron railing along the street face, cabbage tree and a gas lamp in front). The balcony floor is open at both short ends: no railing, so it reads as a drop and makes no sense.
- Required: every balcony/verandah-top generator (find the shared builder in historicalBuildings.ts / oamaruWorld.ts) closes the railing on all open edges (front plus both returns; the back edge only where it does not meet the wall), same cast-iron pattern and height, corner posts at the returns. Fix it in the shared builder so all balconies are covered, not one building.
- Verify: QA.md contact-sheet close-up of each balcony building from a 45 deg street angle (both ends), plus a list of the buildings affected.

### Claude L2 re-test, v1.8.0 dev preview (2026-11-30 09:20 NZ)
- Verified in play: C-001 (traffic kinds car/dray/cyclist only; no tram strings in the DOM), C-005 (audio() and speechLog() live), C-006 (no pub/brewery strings), C-007 and C-008 (Buildings list: Bank of New Zealand "1884 (BNZ 1895)", Bank of New South Wales, Oamaru Courthouse, Oamaru Town Hall and Opera House, Chief Post Office "Built 1884 ... clock tower was added in 1894"), C-010 (375x812 Drive Solo: First Lesson card at 12,64 351x184 and Controls Guide pill do not overlap), C-011 (no "press <key>" hint text on the touch UA).
- L2 re-test passed, verified by Claude under Gilles's delegation of 2026-11-30: U-002 (Driver camera: KeyB to yaw 1.81 rad, KeyZ back to 0.016), U-003 (assertRacePassengerExclusivity ok; only sheep waiting in Race), U-005 (12 s Race drive: speechLog has a cheer and crash lines, no "not a race course" line).
- U-004 partial: rear lockup works (probe 15 m/s, full brake 60 x 1/60 s: rearLocked true, 15 to 12.16 m/s) and grip varies with weather (Sun 0.79-0.84, Rain 0.79, Snow 0.68), but see C-014 and C-015.
- Not re-tested this run: C-002 (needs a dusk visual), C-003, C-004, C-009, C-012, G-001.

### C-014 - Speed gain during a full-lock slide (BUG, P2)
- Repro (dev preview, Pre-Race, macadam at x=-56 z=0 yaw=pi/2): __oamaruQa.probeSkidPhysics({x:-56,z:0,yaw:Math.PI/2,forwardMps:15},{steer:1,handThrottle:0},{},60). Result: endSpeedMps 15.50 (up from 15.0), peakSlipRatio 1, skidIntensity 1, yawDelta -50.4 deg. Straight coast with the same pose and handThrottle 0 ends at 14.42 m/s. With brake on, a slide should scrub speed, not add it. Same result in Rain (15.35) and Snow (15.68: lower grip gains MORE speed).
- Required: lateral slip must dissipate energy (tyre scrub force opposes the velocity vector); no speed increase without throttle. Add a probe assertion: full-lock slide with throttle 0 ends below the start speed and below the straight-coast speed.

### C-015 - Low grip does not limit cornering (BUG, P2)
- Repro: same probe with {steer:1} after selecting Weather Sun, Rain, Snow in the UI: yawDelta -50.42, -50.42, -50.11 deg; maxAbsYawRate 1.275 in all cases, although effectiveGrip drops to 0.68 in snow. Full brake: 12.29 / 12.15 / 12.48 m/s end speed, so snow brakes almost as well as dry.
- Expected: at 34 mph, wet and snowy roads should understeer (less yaw) or let the tail step out, and braking distance should grow clearly with lower grip, so the U-004 feature is felt. Use the single constants table (TRACTION_BRAKE_TABLE) to cap lateral force at grip x normal load.
- Verify: probe matrix (dry, rain, snow, gravel, mud) printed as a table; yaw and stopping distance must change monotonically with grip.

### C-016 - Criterion temperance-hotel claim (HIST, P3)
- The Buildings card for the Criterion Hotel says that under the 1906-1960 no-licence era it traded as a temperance hotel. This is not in HISTORY.md. Until Claude verifies it, reword to a neutral line (for example: "Oamaru voted no-licence in 1905; the bars closed in 1906.") or drop the clause. Claude will check it in the next history audit.

### C-017 to C-022 - Controls and interface UX, Round A
- Source: Claude UX tournament of 30 Nov (5 models, peer-reviewed). Plan doc held by Gilles. Each item with its acceptance check:
- C-017 instrument pill: visible at 1280x800, 820x1180, 375x812 and 844x390, with controls hidden and with U pressed. Dock closed by default.
- C-018 one caption line: never more than 1 caption node at a time; no element over the top-centre 40% of the view.
- C-019 input release: hold W, blur the window, refocus: speed decays and no input is stuck (snapshot shows throttle 0).
- C-020 sheets: at 375x812 and 768x1024, opening any sheet sets paused=true (expose paused in snapshot()); the drive buttons are never covered while unpaused.
- C-021 compass minimap: map area at most 8% of the screen at 844x390.
- C-022 safe keys: tapping R does not reset (hold about 0.8 s does); F2 saves a postcard like F12. Keep all TOUCHES.md gags.
- Out of scope until Gilles approves: 3-Pedal key changes and Arthur lesson changes (Rounds B and C).

### C-023 to C-025 - Controls and interface UX, Round B layout (2026-11-30)
- Source: the same UX tournament plan doc. Acceptance checks:
- C-023: bounding-rect test: no overlay intersects the touch controls at 1280x800, 820x1180, 375x812 and 844x390; in portrait the 3D view ends above the dash band.
- C-024: steering input takes at least 5 distinct values across one drag; steering and Brake work at the same time (multi-touch); the pad springs back to 0 on release and on pointercancel.
- C-025: no element with the old Control Dock or Move bar class exists; every dock setting is reachable from the pause sheet (Weather and time, Pre-Race/Race, reset, audio, graphics, recording, export, passengers, errands, buildings).
- Not in scope (needs Gilles): Round B-10 action-gated Arthur lesson; Round C 3-Pedal touch cockpit and key changes.

### U-009 to U-012 - Gilles play-test of v1.9.0 dev (2026-11-30 evening), logged by Claude
- U-009 facade: on a whitestone building (screenshot near the Criterion / Harbour St corner) the flat wall shows translucent ghost copies of windows, sills and dark patches between the real modelled windows. Likely a facade texture or decal plane (window atlas or weathering layer) drawn over walls that also have 3D windows, or z-fighting between two coplanar wall layers. Fix the root cause (one wall layer, polygonOffset or a real depth gap, no window atlas behind 3D windows), not an opacity tweak. Verify with a 1280x800 close-up of the same wall in Fun and Realistic quality and a QA.md panel; check all 21 buildings.
- U-010 Driver view: Gilles could not get the Driver view. Gilles confirmed (30 Nov ~18:15 NZ): DESKTOP, driving ALONE (no passenger, no Arthur), so the passenger-camera hypothesis is out. Claude repro (desktop, Free drive, straight after start): key 1 and the pause sheet button Driver (1) both switch to the driver camera. Next suspects: (1) keyboard focus left on a pause-sheet button after Resume, so key 1 goes to the button instead of the game; (2) Photo mode or the orbit camera not exited, so it overrides the camera choice; (3) a mid-round v1.9.0 build. Re-test: Free drive, open pause, click Camera & Postcard, click Resume, then press 1; also enter and exit Photo mode, then press 1 and use Driver (1). Also check Race and touch. The camera must never be placed inside a seated figure. Add camera to __oamaruQa.snapshot() (camera: driver/chase/bonnet/orbit/photo) so this can be asserted. Acceptance: after any pause-sheet or Photo-mode sequence, key 1 and Driver (1) give the driver camera with a clear view of the road, and document.activeElement is the game canvas/body after Resume.
- U-011 passenger clipping: Captain Pike's torso and arm pass through the seat back and body panel; from the driver camera the view is his back (Gilles screenshot 1). Fix seat anchors and scale per passenger (all 5 plus Arthur) so no mesh intersects the car body or the driver camera near plane. Verify with a bounding-box check per passenger seat and a close-up per passenger.
- U-012 grounding: the constable, a woman, the horse, the dray and its wheel stand with feet and hooves below the footpath surface (Gilles screenshot 2, Harbour St near the Customs Bond Store). Actors must sample the ground height including footpaths and kerbs (one ground-height function shared by all actors, props and vehicles), not the road plane. FIXES_AUDIT.md shows earlier grounding offsets: fix the root cause, no per-actor offsets. Verify: __oamaruQa snapshot of actor foot y minus ground height at that x,z within 2 cm for all actors over a 30 s stepTraffic run, plus a close-up.
- Gilles also reported that the car dynamics now feel really good (keep U-004 behaviour; C-014/C-015 must not change the feel without a probe comparison).

### U-013 - Optional controls overlay (UX, P2)
- Reported and approved by Gilles (30 Nov), answering his question how controls will be displayed. An optional overlay that shows the controls in place: driving controls (throttle, brake, steer, gears or the 3 pedals, horn, crank) on the LEFT, view and camera controls (1-4, head-look, postcard, pause) on the RIGHT, drawn in the glyphs of the last input device used (keyboard keys, gamepad buttons, or touch hints).
- Toggle: on/off in the pause sheet Settings and by a single key (not Ctrl, not Tab; pick a free key and list it in the key reference). Shown automatically on the first drive, then fades after a few seconds of driving; remembered setting.
- Never covers the top-centre 40% of the screen or any touch control; respects the four layers of the UX tournament doc (it is part of the HUD layer, hidden in Photo mode and Minimal HUD).
- Acceptance: desktop 1280x800 and phone 390x844/844x390 screenshots with the overlay on; overlay hidden after toggle; glyphs switch when the input device changes; no overlap with minimap, objective chip, instrument pill or touch controls (bounding-box check).

### U-014 - Railway flyover not linked to rails (HIST, P1)
Reported by Gilles 2026-11-30 with a screenshot: the stone-pier overbridge carries a deck with no connecting track. Superseded by C-026: there is no evidence of a road overbridge in 1914 Oamaru, so the fix is to remove it and build the documented network.

### C-026 - Recreate the 1914 Oamaru railway (HIST, P1)
Sources: HISTORY.md H-007 and H-014 to H-020. Keep the real topology within the game's map; do not invent extra lines or bridges.
- Remove the Thames North Railway Overbridge (no evidence for it; register row now A).
- Main South Line: single track at 3 ft 6 in, running along the reclaimed land on the seaward side of the Harbour-Tyne precinct, crossing lower Thames Street on the level at the Itchen Street corner (H-014). Crossing keeper with hut and flag or lamp who stops road traffic while a train passes (gameplay: the Model T must wait; the train is a solid obstacle). No gates or signals unless a photo is found.
- A low rail bridge over Oamaru Creek beside the Thames Street road bridge (H-016).
- North: the line continues towards the Humber Street station (1900); if the station is off-map, a signpost RAILWAY STATION (Humber Street) is enough. The 1908 pedestrian footbridge belongs at that station only.
- The first station building at the foot of Wansbeck Street = NZR goods office in 1914 (H-015).
- Harbour: one siding from the main line to the wharf area (H-018), worked by a small tank shunter; wharf names on signs only from H-018.
- Trains: (a) the shunter, an F class style 0-6-0 tank engine with a few four-wheel wagons (wool bales, grain sacks) on the harbour siding; (b) an occasional main-line train hauled by a 4-6-2 tender engine in the style of the A or Q class, with wooden bogie carriages, crossing at lower Thames Street. Do not paint a specific engine number or name (unverified). Steam, whistle at the crossing, bell or keeper's shout; audio via the existing bus (log it in audio()).
- Branch lines (Kurow, Ngapara) are off-map: mention only in dialogue or a timetable board.
- Verification: no rail segment ends in mid-air or on a structure without track (assert every rail polyline connects to the network or a buffer stop); gauge 1.067 m; crossing-keeper stop works in Pre-Race and Race (the race needs a rule: the keeper holds racers too, or trains are not scheduled during a race; propose one); __oamaruQa.snapshot() lists the trains with position and speed; contact-sheet panels of the crossing, the creek bridge and the harbour siding.
- Update TOUCHES.md, GAME_DESIGN.md, the Heritage plaques (historicalBuildings.ts) and QA.md accordingly.
