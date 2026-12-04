# ISSUES.md - Shared Bug & Accuracy Ledger (Oamaru 1914)

> **Source of truth:** this file in the AI Studio workspace. Copies on GitHub or in a local clone are read-only mirrors: never edit them. A session that cannot reach AI Studio queues its changes in claude-player-qa/PENDING.md (Claude's local folder) instead.

Single source of truth for every open problem in the game. Three reporters write here. Read it before planning any fix; update it after every fix.

## Schedule (estimate)

Maintained by Claude from claude-player-qa/SCHEDULE.md; refreshed every run. Gemini: read only.
Capacity: about 60 Gemini minutes per quota day (resets ~21:00 NZ); planned to 45. Effort: S ≈ 4 min, M ≈ 9, L ≈ 20, XL split into L parts; +50% for bugs not yet reproduced. The largest item of each day goes in the 21:16 slice, smaller ones in the 09:16 and 14:16 slices. A round is republished only after the gate (lint, build, smoke test).

| Quota day (from ~21:00 NZ) | Items with effort | Est. min | Republish |
|---|---|---|---|
| Thu 3 Dec | U-009 facade ghost windows, U-011 Captain Pike clipping: done in one turn of 48.7 min (estimate was 27); C-021 not sent, moved to Fri | 48.7 actual | - |
| Fri 4 Dec | U-028 game-state record (L), U-029 QA scenarios and step runner (M), C-021 phone compass map (M) | 38 | - |
| Sat 5 Dec | C-023 + U-007 + C-027 touch bands, Brake icon, phone camera distance (L), U-013 controls overlay (M), U-006 mouse look: G toggle, Chase view, hint (M) | 38 | - |
| Sun 6 Dec | C-024 steering pad (M), C-028 + C-029 + C-030 Round 3b polish (3 x S, one turn), Round 4a plan (S), C-034 output-based QA checks (M) | 34 | v1.9.1 (end of Round 3b), Mon 7 morning |
| Mon 7 Dec | U-030 player saves (M), C-042 report-a-bug key (S), U-024 invisible walls (L+50%) | 43 | - |
| Tue 8 Dec | U-020 voices in recordings (L), U-025 sign and window flicker (M), U-015 start-screen settings (S), U-016 Main Menu label (S) | 37 | - |
| Wed 9 Dec | U-017 control-scheme naming (S), U-022 F12 conflict (S), C-040 opening camera is orbit (S), C-041 race switch confirm (S), U-018 pause-sheet tabs by purpose (M), U-027 recognisable HUD (M) | 34 | v1.10.0, Thu 10 |
| Thu 10 Dec | U-021 recording starts in pause sheet (S), U-023 contextual help part 1 (L), U-023 part 2 (M) | 33 | - |
| Fri 11 Dec | Round 4c plan (S), C-026 railway part 1: remove overbridge, track, level crossing with keeper, creek bridge, goods office (L), C-039 race grid shove (M) | 33 | v1.10.1, Sat 12 |
| Sat 12 Dec | C-026 part 2: harbour siding, tank shunter, 4-6-2 express, whistle and keeper logic, race rule (L), C-016 Criterion card (S), C-035 1914 noon (S) | 28 | v1.11.0, Sun 13 |
| Sun 13 Dec | C-014 speed gain in slides (M), C-015 grip in rain and snow (M), U-008 balcony rails (S), U-019 cats (M) | 31 | - |
| Mon 14 Dec | U-026 market barrow (S), C-033 recording frame rate (M), C-013 QA hook on public build (S), C-037, C-038, C-031, C-032 Unity weather script (4 x S) | 33 | v1.11.1, Tue 15 |
| Tue 15 Dec onward | C-036 snow (once a sourced figure exists), UX_ROADMAP.md round C | - | v1.12.x |

Risks: a new P1 jumps into the next quota day; a day lost to the limit shifts everything by one day; "+50%" items (not yet reproduced) are the most likely to run long.

Adjustment 4 Dec 10:30: C-042 to C-044 (QA tools on game state) logged; C-042 on Mon 7, C-043 and C-044 placed once U-029 has landed (next re-estimate). Adjustment 4 Dec 10:00: Gilles approved game state, QA scenarios and player saves (U-028 to U-030, GAME_DESIGN.md section 6); U-028 + U-029 take tonight, later items slide one day. Adjustment 4 Dec 09:30: Thu 3 Dec ran 48.7 min on U-009 + U-011 alone, so C-021 moved to Fri, U-006 to Sat, U-025 to Sun and U-020 to Mon. Unreproduced visual bugs are now sized L.

ID note (3 Dec): entries logged on 2 Dec evening outside this file were merged here; their C-027 to C-030 were renumbered C-035 to C-038 because those IDs were already taken below. C-031 to C-034 and U-015 to U-027 keep their numbers.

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
| C-017 | 2026-11-30 | UX | P2 | UX Round A-1: independent instrument pill (mph, gear, park, HOT warning; race data only in Race); Control Dock closed by default | verified | `src/components/InstrumentPill.tsx`, `src/components/MobileTouchControls.tsx`, `src/App.tsx`, `QA.md`, `PLATFORM.md`, `FIXES_AUDIT.md`. Verified: Playwright (`1280×800`, `820×1180`, `768×1024`, `375×812`, `844×390` WASD & 3-Pedal) confirms `[data-testid="instrument-pill"]` visible on all viewports & under `KeyU` Minimal HUD, omits race counters in Pre-Race, shows `P4/4·L1` in Race & `Thr/Spk` in 3-Pedal; 0 overlaps (`layoutReport: []`). Claude L2 2026-12-02 (v1.9.0 dev): pill shows mph+gear at 1280x800 bottom-left and 390x844 top; stays visible under KeyU. |
| C-018 | 2026-11-30 | UX | P2 | UX Round A-2: one caption line (Arthur > prompt > chatter) plus objective chip; remove the Arthur banner and in-game title line | verified | `src/components/OamaruViewport.tsx`, `src/App.tsx`, `GAME_DESIGN.md`, `QA.md`, `FIXES_AUDIT.md`. Verified: Playwright confirms `capCount <= 1`, `"Arthur · 21 m"` chip without auto-pull button, Arthur tour chip `"Arthur Tour · 0% Take Wheel"`, `MilestoneToast` clear of caption/touch bands, and `0` elements intersecting desktop top-centre `40%`. Claude L2 2026-12-02: one caption line bottom-centre; chip "Arthur · 21 m" under minimap; no Pull Up button (Board appears only within range). |
| C-019 | 2026-11-30 | BUG | P2 | UX Round A-3: release all held inputs on blur, visibilitychange, pointercancel, pause and rotation | verified | `src/App.tsx`, `src/components/MobileTouchControls.tsx`, `src/components/OamaruViewport.tsx`, `FIXES_AUDIT.md`. Verified: Playwright `KeyW` held -> `blur` + `visibilitychange(hidden)` -> refocus sets `throttleInput: 0` & speed decays (`4.41 → 4.32 mph` over `0.8s`); `375×812` mobile touch `Drive` hold (`throttleInput: 1`) cleared to `0` on Pause button press. Claude L2 2026-12-02: 390x844 touch Drive held (throttleInput 1), Pause pressed: throttleInput 0. |
| C-020 | 2026-11-30 | UX | P2 | UX Round A-4: settings, map and controls open as sheets that pause the game; never overlay live touch controls | verified | `src/components/WorkshopSheet.tsx`, `src/App.tsx`, `src/components/OamaruViewport.tsx`, `src/sim/audio.ts`, `QA.md`, `FIXES_AUDIT.md`. Verified: Playwright `768×1024` & `375×812` Pause button / `Esc` sets `snapshot().paused === true`, freezes `t`/`player.x`, preserves `handbrakePos`/`gear`, pauses/resumes `speechSynthesis` (`wasPaused: true`, `resumedAtMs > 0`, `cancelReason: null`), and hides `MobileTouchControls` while paused. Claude L2 2026-12-02: Esc (desktop) and 44x44 Pause button (390x844) open the sheet; paused true, t frozen, touch controls hidden; Resume leaves focus on BODY. |
| C-021 | 2026-11-30 | UX | P3 | UX Round A-5: compass minimap on phones (68-84 px) plus next-turn cue; tap opens the full map | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-022 | 2026-11-30 | UX | P3 | UX Round A-6: safe keys: hold R to reset, F2 alongside F12, quality toggle moved to settings, start card without key table | fixed-unverified | `src/App.tsx`, `src/components/StartShieldModal.tsx`, `src/components/WorkshopSheet.tsx`, `src/components/OamaruViewport.tsx`, `PLATFORM.md`, `QA.md`, `FIXES_AUDIT.md`. Verified: Start card (`v1.9.0`) renders 3 direct launch choices with `0` `<table/dl>` key tables; tap `KeyR` (`60ms`) leaves `x=-59.14`, hold `KeyR` (`1s`) resets to `x=-56`; `KeyF` unbound; Settings `Fun/Realistic` toggles; `F2` saves postcard (`Saved 1914 postcard`). Claude L2 2026-12-02: start card and F unbound confirmed; hold-R re-test inconclusive (browser pane hidden, sim ran at 0.12x real time), stays fixed-unverified. |
| C-023 | 2026-11-30 | UX | P2 | UX Round B-7: reserved touch bands: dash band under the 3D view in portrait, corner anchors in landscape, safe-area insets | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-024 | 2026-11-30 | UX | P2 | UX Round B-8: proportional spring-return steering pad (about 150 px brass arc); Left/Right buttons kept as a settings option | planned | Round 3b (`plans/qa/2026-11-30_PLAN.md`) |
| C-025 | 2026-11-30 | UX | P2 | UX Round B-9: move the Control Dock content into the pause-sheet tabs; delete the Control Dock and the Move bar | verified | `src/components/WorkshopSheet.tsx`, `src/components/LiveHandsStrip.tsx`, `src/App.tsx`, `TOUCHES.md`, `PLATFORM.md`, `GAME_DESIGN.md`, `IDEAS.md`, `QA.md`, `FIXES_AUDIT.md` (`ControlDock.tsx` removed). Verified: Playwright confirms `dockOld: 0`, live `LiveHandsStrip` outside pause, all 4 `WorkshopSheet` tabs (`Map & Journal` incl. 21 buildings w/ `Drive Here`, `Driving Setup`, `Camera & Postcard` incl. Photo Mode, `Settings` incl. Dusk/Night/Cycle presets), and Race-leave confirm dialog. Claude L2 2026-12-02: no Control Dock; live strip Horn/Ign/Crank outside pause; sheet tabs Map & Journal / Driving Setup / Camera & Postcard / Settings plus Reset Car / Enter 11-Car Race / Title. |
| U-009 | 2026-11-30 | BUG | P2 | Whitestone facade looks diseased: faint ghost windows, sills and blotches drawn semi-transparently across the plain wall between the real 3D windows (Gilles screenshot, v1.9.0 dev) | fixed-unverified | `src/sim/textures.ts`, `src/sim/oamaruWorld.ts`. Replaced streaky/repeating `limestoneWeathered` dark rectangles & mid-wall damp bands with clean aged ashlar toning, widened `winRecessGeo`->`winGeo` gap to `3.5 cm` (`0.06` recess + `0.095` glass) & mural/poster offsets, and separated overlapping `Coastal Residence`/`Sailors' Reading Room` & coplanar `Wool & Skin Store`/`Queen's Hotel` footprints (`0/36` overlaps). Verified: `1280x800` Fun & Realistic close-ups of Fellmongery, Livery Stables, Criterion, and Loan & Mercantile (`0` console errors). Claude L2 4 Dec (dev v1.9.0, 1280x800, default quality): no ghost windows, sills or blotches on the Union Bank of Australia, Australia, Livery Stables, south-side verandah block and the Arthur-corner fronts at mid range and zoom; still to do before verified: Criterion / Harbour St wall close-up and Realistic quality (the sim ran too slowly to drive there with the browser pane hidden). |
| U-010 | 2026-11-30 | BUG | P1 | Gilles could not switch to the Driver view (v1.9.0 dev, desktop, driving alone: no passenger, no Arthur). Not reproduced by Claude on desktop Free drive straight after start: key 1 and pause sheet Driver (1) both work | verified | `src/App.tsx`, `src/components/OamaruViewport.tsx`, `src/components/LiveHandsStrip.tsx`, `src/components/WorkshopSheet.tsx`, `src/components/MobileTouchControls.tsx`. Bare desktop key `1` did not repro outside focus/paused/photo paths; guarded focus handoff to `CANVAS` on resume/sliders/buttons, paused camera+occupant renders, Photo mode exit, and Race/Arthur transitions; added `camera` to `__oamaruQa.snapshot()`. Verified: Playwright asserted `camera === 'driver'` (`activeTag === 'CANVAS'`) across Resume+`1`, Horn/`Thr` slider+`1`, Photo mode enter/exit+`1`, Pause sheet `Driver (1)`, Race+`1`, Learn with Arthur+`2`/`1`, and `390x844` mobile `Driver (1)` (`0` console/page errors). Claude L2 re-test 2026-12-03 (v1.9.0 dev + U-010/U-012 turn): desktop 1280x800 Free drive keys 2/1/3/4/1 all switch (activeElement CANVAS); pause sheet Resume then 3/1 OK; Photo mode enter, Esc, Resume, 1 gives driver; Race mode 1/3/1 OK; phone 390x844 pause sheet Camera tab Driver (1) then Resume gives driver. 0 console errors. |
| U-011 | 2026-11-30 | BUG | P2 | Captain Pike merges with the car: seated passenger body intersects the seat/body shell and the camera ends up inside his back | verified | Claude L2 4 Dec (dev v1.9.0, 1280x800): boardPassengerForQa + seatBoundsAudit for each of the 5 passengers, 8/8 rigs ok, 0 penetrations, minCamDist 0.298 m; Driver camera with Captain Pike aboard shows a clear road view (no body in shot); orbit side view shows him seated upright inside the cab; 0 console errors. Gemini fix: `src/sim/characterModels.ts`, `src/sim/passengers.ts`, `src/sim/modelTGeometry.ts`, `src/components/OamaruViewport.tsx`. Centered seated passenger (`0.245, 0.65, -0.25`; sheep `-0.17`) & driver (`-0.23, 0.65, -0.315`) anchors, scaled seated torsos/belts/skirts/hats/sheep and tucked driver IK pole (`_vPole`) + passenger arms inward, fixed seated knee/shin kinematics above `floorPan` (`y=0.50`), clamped forward-only runtime lean, and added `__oamaruQa.seatBoundsAudit()`. Verified: `seatBoundsAudit()` passed (`8/8 ok`, `0` wall/seatback/floor/roof/windshield penetrations, `minCamDist >= 0.2977 m`) across all 5 passengers + `driverRig`/`arthurDriverRig`/`playerPassengerRig` plus `1280x800` Driver & Captain Pike side close-up (`0` console errors). |
| U-012 | 2026-11-30 | BUG | P2 | Pedestrians, constable, horse, dray and wheel sink into the raised footpath: actors are grounded at road height, not at footpath (kerb) height | verified | `src/sim/terrain.ts`, `src/sim/passengers.ts`, `src/sim/oamaruWorld.ts`, `src/sim/oamaruTraffic.ts`, `src/components/OamaruViewport.tsx`, `src/App.tsx`. Unified actor/animal/prop/vehicle lookups onto `getRenderedGroundHeight(x, z)`, fit 3-point dray & 4-corner car pitch+roll planes, kept open blockade drays on-road, and added `__oamaruQa.groundingAudit()`. Verified: 30s (`600 x 0.05s`) `stepTraffic` grounding audit passed both Pre-Race (`331` contacts, `maxAbsDelta: 0.0101 m`) and Race (`337` contacts, `maxAbsDelta: 0.0148 m`) within `<= 0.02 m` (`0` violations) plus `1280x800` Harbour St close-up screenshot. Claude L2 re-test 2026-12-03: __oamaruQa.groundingAudit() ok, 331 contacts, maxAbsDelta 0.009 m; after stepTraffic(600, 0.05) 0.005 m, 0 violations; zoomed driver-view frame of Harbour St shows pedestrians, dog, constable and dray standing on the footpath. |
| U-013 | 2026-11-30 | UX | P2 | Optional controls overlay (approved by Gilles): toggle on/off, driving controls on the left, view/camera controls on the right, in the glyphs of the last input device; shown on first drive then fades | open | Round 3b (see Details) |
| U-014 | 2026-11-30 | HIST | P1 | Railway flyover is not linked to any rail track | superseded by C-026 | |
| C-026 | 2026-11-30 | HIST | P1 | Recreate the 1914 Oamaru railway: level crossing with keeper, creek bridge, goods office, harbour siding, period trains; remove the overbridge | open | Round 4 |
| C-027 | 2026-12-02 | UX | P2 | Phone portrait 390x844: default driving camera sits so close that the car fills most of the view and the road ahead is hidden | open | Round 3b, with C-023 (see Details) |
| C-028 | 2026-12-02 | UX | P3 | Phone: objective-chip dismiss button is 15x15 px (below the 44 px touch target) | open | Round 3b (see Details) |
| C-029 | 2026-12-02 | DOCS | P3 | Start card GitHub link points to github.com/gdemaneuf/oamaru-1914-model-t; the workspace syncs to github.com/nemonominem/Oamaru_Ford_T | open | Round 3b (see Details) |
| C-030 | 2026-12-02 | UX | P3 | Pause sheet Circuit Map: building labels overlap (Fellmongery/Oamaru, Timber/Seed/Union, Stone/Oamaru) at 1280x800 | open | Round 3b (see Details) |
| C-035 | 2026-12-02 | HIST | P2 | Solar noon fixed at 12:39 (modern NZST, UTC+12); 1914 Oamaru kept NZ Mean Time (UTC+11:30), so mean solar noon is ~12:06 and every sunrise/sunset is ~33 min late | open | `src/sim/climate.ts` (`solarNoon`), `src/sim/unityScripts.ts`; see Details |
| C-036 | 2026-12-02 | HIST | P2 | Snow far too frequent for sea-level Oamaru: Winter `snowy` weight 0.10/0.20 in `climate.ts`, 14% of winter rolls in the Unity export | open | needs a sourced figure in HISTORY.md first; see Details |
| C-037 | 2026-12-02 | BUG | P2 | Unity export: `autoSeasonalWeather` is never read and `SelectLikelyWeatherForDateAndTime()` is never called; its seasonal odds (no Autumn) also differ from `getWeatherWeights()` in `climate.ts` | open | `src/sim/unityScripts.ts` (OamaruAtmosphereWeather.cs) |
| C-038 | 2026-12-02 | BUG | P2 | Unity export: sun azimuth fixed at 130° (no east-to-west arc); at night the sun stays at 6° elevation as fake moonlight, so shadows never change direction | open | `src/sim/unityScripts.ts` (OamaruAtmosphereWeather.cs) |
| C-031 | 2026-12-02 | BUG | P2 | Unity export: wetness and snow cover change per real second (wet road dries in ~2.5 s, snow clears in ~4 s), so the grip penalty vanishes almost at once | open | `src/sim/unityScripts.ts` (OamaruAtmosphereWeather.cs); check the browser sim for the same pattern |
| C-032 | 2026-12-02 | BUG | P3 | Unity export polish: winter noon sun peak 28° (real ~21.5° at 45.1°S); `sunLight` used without null check; `_Glossiness` is Built-in only (URP/HDRP use `_Smoothness`); `WindMetersPerSec` computed but unused | open | `src/sim/unityScripts.ts` (OamaruAtmosphereWeather.cs) |
| U-015 | 2026-12-02 | UX | P1 | Start shield: unclear how to reach Settings. The Esc hint is a small footer line, and Esc does nothing on the shield before a first start; touch devices have no Esc at all. Add a clickable Settings button and make the Esc hint prominent | open | `src/components/StartShieldModal.tsx`; see Details |
| U-016 | 2026-12-02 | UX | P2 | Pause-sheet footer button labelled "Title" is unclear; rename to "Main Menu" (keep the home icon) | open | `src/components/WorkshopSheet.tsx` ~line 1068; see Details |
| U-017 | 2026-12-02 | UX | P2 | "WASD" control scheme is never defined; the label names keys, not a driving style, and means nothing on touch or gamepad. Rename the two schemes and explain each in one line | open | `src/components/WorkshopSheet.tsx` ~lines 563-569, `src/components/StartShieldModal.tsx` ~line 137; see Details |
| U-018 | 2026-12-02 | UX | P1 | Pause-sheet tabs are not organised by purpose: "Settings" is a catch-all (weather and daylight, audio, graphics, HUD, about), "Driving Setup" and "Camera & Postcard" are also settings, and photo/video capture is mixed with live camera views. Restructure into Journal / Driving / Recordings / World / Settings | open | `src/components/WorkshopSheet.tsx` (tabs ~lines 288-291); see Details |
| U-019 | 2026-12-02 | BUG | P2 | Street cats read as dogs: box body, box head with a protruding box muzzle, long neck, thick stiff straight tail, small ears. Rebuild with a cat silhouette, using an articulated rig like the collie | open | `src/sim/oamaruTraffic.ts` `buildCat` ~lines 1883-1933; see Details |
| U-020 | 2026-12-02 | AUDIO | P1 | WebM recordings have game sound but no commentary or voices: speech uses the browser's speechSynthesis, which bypasses Web Audio, and the tab-audio fallback can never succeed | open | `src/components/OamaruViewport.tsx` ~1367-1382, `src/sim/audio.ts` (`getRecordingAudioStream`, speech ~1130-1193); see Details |
| U-021 | 2026-12-02 | UX | P2 | Video recording starts when Record is pressed in the pause sheet, so the clip opens on the menu; there is no keyboard shortcut for video (F2 exists for photos) | open | `src/components/OamaruViewport.tsx` (`startRecordingInternal`), `src/components/WorkshopSheet.tsx`, `src/App.tsx` key handler; see Details |
| U-022 | 2026-12-02 | UX | P2 | F12 is bound to Save Postcard (duplicate of F2), but F12 opens developer tools in Chrome and Edge and is volume-up on Macs; remove it | open | `src/App.tsx` ~715, `src/components/WorkshopSheet.tsx` ~728, ~921 |
| C-033 | 2026-12-02 | PERF | P2 | Orbit WebM recorded at ~12 fps (303 frames in 24.8 s) although capture requests 30 fps | open | `src/components/OamaruViewport.tsx` (recording canvas loop); see Details |
| U-023 | 2026-12-02 | FEATURE | P1 | No contextual help: settings have no hover hints, and there is no in-game help. Add hover/long-press hints on every setting and a full Help overlay (F1, pauses the game), thematically structured, rendered from one help source that also generates the key guide | open | new `src/help/`, `src/components/WorkshopSheet.tsx`, `src/components/StartShieldModal.tsx`, `src/App.tsx`; see Details |
| U-024 | 2026-12-02 | BUG | P1 | Invisible walls: the car is stopped on open grass where nothing is visible (recurring). Colliders are hand-typed boxes in `terrain.ts`, unrelated to the meshes, and the world edge is a silent position clamp. Derive colliders from the same data that places the meshes, make every world edge visible, add a collider debug view and a mesh/collider consistency test | open | `src/sim/terrain.ts` (`WORLD_COLLIDERS`, `PRE_RACE_WORLD_COLLIDERS`), `src/sim/physics.ts` ~648-670, `src/sim/oamaruTraffic.ts` (blockade meshes ~815-980); see Details |
| U-025 | 2026-12-02 | BUG | P1 | Flicker: large facade signs shimmer and lose letters, and distant windows flicker. Signs cut through round columns; window parts sit 3-5 cm proud of walls, below the depth precision of a 0.12-520 m camera at distance | open | `src/sim/oamaruWorld.ts` (sign ~2532-2538, columns ~2122-2134, window trim ~2183-2244), `src/components/OamaruViewport.tsx` (cameras ~565, ~1162; renderer ~520); see Details |
| U-026 | 2026-12-02 | BUG | P2 | Market barrow: 2 of 5 cabbages float above the bed, and the produce is five identical green spheres. Rest props on their support and add varied, recognisable, seasonal produce | open | `src/sim/oamaruTraffic.ts` ~2033-2072; see Details |
| U-027 | 2026-12-02 | UX | P1 | The HUD is not recognisable as a HUD: at "Full" it is a Pause button, the minimap, an objective chip, a tiny "0 MPH · N" chip and Horn/Ign buttons. "Full / Minimal" is really On / Off. Design a proper period-styled driving HUD with three real levels | open | `src/App.tsx` (`showHUD` ~147, `LiveHandsStrip` ~933, KeyU ~776), `src/components/OamaruViewport.tsx` (~4038, ~4232, ~4505), `src/components/WorkshopSheet.tsx` ~894; see Details |
| C-034 | 2026-12-02 | TOOLING | P1 | QA checks read internal state instead of player-facing output, so whole defect classes slipped through. Build the tools behind QA.md section 6 (recording inspector, temporal-stability diff, collider overlay and drive fuzz, plausibility lint, key-conflict and hard-coded-label checks, constant provenance list, export parity) | open | `QA.md` section 6; see Details |
| C-039 | 2026-12-03 | BUG | P2 | Race grid: a rival car drives into the stationary player car at GO and shoves it to 10 mph with full skid (ignition off, neutral, no input) | open | Wed 9 Dec, M (see Details) |
| C-040 | 2026-12-03 | UX | P2 | Every mode opens in the Orbit camera (Free drive, Race from the start card, Race from the pause sheet; desktop and phone) and stays there; Orbit belongs to Photo mode | open | Mon 7 Dec, S (see Details) |
| C-041 | 2026-12-03 | UX | P3 | Pause sheet "Enter 11-Car Race" switches mode at once with no confirm step (Round 3a amendment, 30 Nov S5 review) | open | Mon 7 Dec, S (see Details) |
| U-028 | 2026-12-04 | FEATURE | P1 | Game-state record: versioned captureState / applyState covering mode, car, passengers, world (date, time, season, weather, traffic seed), view; seeded randomness; clean restore points. Foundation for QA scenarios and player saves (GAME_DESIGN.md section 6.1) | fixed-unverified | `src/sim/gameState.ts`, `src/sim/seededRng.ts`, `src/sim/climate.ts`, `src/sim/audio.ts`, `src/sim/arthurTour.ts`, `src/sim/passengers.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/oamaruWorld.ts`, `src/components/OamaruViewport.tsx`, `src/App.tsx`. Added `GameState` (`schemaVersion: 1`, `appVersion: 'v1.9.0'`, ~2.8–4.0 KB JSON) owned by `captureState()` / `applyState()`, fixed defaults for omitted fields, atomic `schemaVersion` validation, seeded `simRng`/`weatherFxRng`, clean step-start speech reset, and reserved car status fields. Verified: Playwright `captureState()`/`applyState()` fresh-load roundtrip (`0 m` / `0 rad` delta across pose, mode, camera, controls, passenger, date, time, light, season, weather); seeded `stepTraffic(550, 0.05)` twice (`maxActorDiff: 0`); invalid `schemaVersion: 999` refused cleanly without mutation; `arthur-step-1`->`arthur-step-6` restored cleanly with `0` overlapping speakers; cross-session `?scenario=night-rain-thames` rendered byte-for-byte identical canvas PNGs (`830218` bytes, `0` console/page errors). |
| U-029 | 2026-12-04 | TOOLING | P1 | QA scenarios: named state records loaded by ?scenario= or __oamaruQa.loadScenario, plus stepSim(steps, dt) that advances and renders without real time; dev build only; starter set of 14 (GAME_DESIGN.md section 6.2) | fixed-unverified | `src/qa/scenarios/types.ts`, `src/qa/scenarios/index.ts`, `src/components/OamaruViewport.tsx`, `src/App.tsx`, `QA.md`. Added all 14 starter scenarios (with `id`, `title`, `purpose`, `reachableInPlay`, `issueIds`, `checks`), `?scenario=<id>` boot loader, dev-only `"QA scenario: <id>"` corner tag, and `window.__oamaruQa` (`loadScenario`, `listScenarios`, `captureState`, `applyState`, `stepSim`). Verified: all 14 scenarios loaded via Playwright (`0` console/page errors), `passengers-busy-street` spawned all 5 waiting passengers with active Lady street speech, hidden-tab `stepSim(200, 1/60)` drove `17.429 m`, 2x2 contact sheet visually clean, and production `dist/assets/*.js` grep returned `0` matches for QA/scenario symbols. |
| U-030 | 2026-12-04 | FEATURE | P2 | Player saves: Continue (autosave at safe moments), 3 save slots in the Pause menu, share code; races restore to the grid (GAME_DESIGN.md section 6.3) | open | Mon 7 Dec, M; needs U-028; see Details |
| C-042 | 2026-12-04 | TOOLING | P2 | In-game "report a bug" key (dev and Gilles builds): captures the GameState record, a screenshot and a typed note, so every U- report carries an exact one-click repro | open | Mon 7 Dec, S-M; needs U-028; see Details |
| C-043 | 2026-12-04 | TOOLING | P2 | Input replays: record player inputs plus seed and starting state; replay deterministically with stepSim, to reproduce motion and timing bugs (e.g. C-039) without video | open | to place after U-029 lands, M; see Details |
| C-044 | 2026-12-04 | TOOLING | P2 | Reference shots: each QA scenario has a fixed camera shot rendered after every build and compared with the last approved image (ghosting, flicker, floating props, missing objects) | open | to place with C-034, M; see Details |
| C-045 | 2026-12-04 | AUDIO | P2 | Passenger lines silently dropped: a boarding or aboard line queued while a street voice is speaking is skipped (speechLog cancelReason "ambient-busy"), with no voice and no subtitle (2 of 6 boardings) | open | M; see Details |
| C-046 | 2026-12-04 | AUDIO | P3 | Speech mix: Mechanic Arthur and Captain Pike get the same voice (Daniel en-GB on macOS); the engine bed is not ducked under speech | open | S; see Details |
| C-047 | 2026-12-04 | VIS | P3 | Orbit camera seen inside the cab (screen filled by the driver's sleeve and hand) for several seconds after an unload and re-board; recovered by itself; seen once | open | S, needs a repro (U-029 scenario); see Details |
| C-048 | 2026-12-04 | TOOLING | P2 | speechAudit(): one-call speech check run on the passengers-busy-street scenario (dropped, cut or overlapping lines, missing subtitles, shared voices, engine ducking) | open | S, in the C-045 fix turn; needs U-029; see Details |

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


### C-027 - Phone portrait camera too close (UX, P2)
Repro: 390x844 (touch), start card Free drive, hold Drive about 5 s. At 12 mph the car body fills roughly two thirds of the frame and the road ahead is not visible (Claude L2 2026-12-02, v1.9.0 dev). Check which camera is the default on phones and whether a cinematic camera takes over. Acceptance: in portrait the default driving view shows at least 40 m of road ahead with the car in the lower third; contact sheet at 390x844 and 375x812.

### C-028 - Objective chip dismiss target too small (UX, P3)
Repro: 390x844, Free drive: button "Dismiss Arthur distance objective" measures 15x15 px. Acceptance: hit area of at least 44x44 px (visual glyph may stay small), no overlap with the Map button.

### C-029 - GitHub link target (DOCS, P3)
The start card link goes to https://github.com/gdemaneuf/oamaru-1914-model-t. The repository this workspace pushes to is https://github.com/nemonominem/Oamaru_Ford_T. Use the real repository URL (or remove the link if the repository is private). Acceptance: the link opens the real repository.

### C-030 - Circuit map label overlap (UX, P3)
Repro: 1280x800, Esc, Map & Journal, Circuit Map: labels Fellmongery and Oamaru, Timber / Seed / Union, and Stone / Oamaru draw on top of each other. Acceptance: no two labels intersect (bounding-box check); shorten or offset labels, or show them on hover/tap only.

### C-035 to C-038, C-031 and C-032 - Climate, sun and Unity weather export (2026-12-02)

Reported by Claude from a code review of the Unity export `OamaruAtmosphereWeather.cs` (text in `src/sim/unityScripts.ts`) and the browser model in `src/sim/climate.ts`.

- C-035 (HIST): `climate.ts` and the Unity export both use `solarNoon = 12.65`, which matches modern NZ Standard Time (UTC+12). New Zealand Mean Time (UTC+11:30, based on 172°30'E) applied in 1914; NZ summer time only began in 1927. Oamaru (~170°58'E) lies ~1.5° west of that meridian, so mean solar noon is ~12:06 NZMT, varying by up to ~±16 min through the year (equation of time). Fix: set solar noon to ~12.1 h (optionally add the equation of time), and record the time standard with a source in HISTORY.md. Verification: sunrise/sunset for 21 Dec and 21 Jun checked against a sunrise calculator for Oamaru converted to UTC+11:30; Dusk contact-sheet timing re-checked.
- C-036 (HIST): sea-level snow in Oamaru town is rare. Do not pick a number without a source: add a cited climate note to HISTORY.md (NIWA/MetService climatology or a historical record), then set the Winter, late-Autumn and early-Spring `snowy` weights to match (expected to be about an order of magnitude lower than now). Apply the same odds to the Unity export.
- C-037 (BUG): the Unity script exposes `autoSeasonalWeather` but nothing reads it, and nothing calls `SelectLikelyWeatherForDateAndTime()`. Fix: call it from `Update()` when the flag is set and the hour changes, and port `getWeatherWeights()` so the export matches the browser game (four seasons, hour-dependent odds).
- C-038 (BUG): `sunLight.transform.rotation = Euler(elev, 130, 0)` keeps a fixed azimuth. Fix: compute azimuth from the hour angle (sun in the north at noon, rising east-north-east in summer and north-east in winter), and use a separate dim moonlight or ambient term at night instead of a sun parked at 6°.
- C-031 (BUG): `MoveTowards(..., Time.deltaTime * 0.4f)` and `* 0.25f` run in real seconds. Fix: drive drying and melting from in-game hours (time-of-day delta), with drying slower in cold or cloudy weather. Check whether the browser sim's wetness and snow-cover ramps use the same real-time rates.
- C-032 (BUG): set the winter noon elevation to ~21.5° (90 - 45.1 - 23.44); add `if (!sunLight) return;`; use a shader-agnostic smoothness property or a per-pipeline switch; either apply `WindMetersPerSec` (dust and particle drift, car side force) or document it as an output for other scripts.

### U-015 - Settings not discoverable from the start shield (UX, P1)

Reported by Gilles 2026-12-02 with a screenshot of the v1.9.0 start shield. The only pointer to settings is the footer text "Drive with WASD or 3-Pedal · Esc for Pause & Settings" (`StartShieldModal.tsx` ~line 139) plus a mention in the body copy (~line 77). The Escape handler (~line 24) only acts when `hasStartedOnce` is true, so on first load Esc does nothing on the shield.

Required:
- A **Settings** button on the shield, clickable before choosing a mode, styled as a secondary action (not a fourth mode card). It opens the pause sheet on its settings tab (audio, graphics, HUD, weather and time) without starting a mode; closing the sheet returns to the shield.
- The Esc hint made prominent: its own line near the mode cards at body-text size or larger, with Esc shown as a key cap ("Press Esc at any time for Pause & Settings"). On touch devices replace it with the matching on-screen pause control, since there is no Esc key.
- Esc on the shield opens the same settings sheet on first load too.

Verification: Playwright on desktop and a phone viewport: the Settings button is visible above the fold and opens the settings tab; `__oamaruQa` shows no mode started and no car moving; closing returns to the shield; Esc on first load opens settings; contact-sheet panel of the new shield. Log in FIXES_AUDIT.md.

### U-016 - "Title" button label unclear (UX, P2)

Reported by Gilles 2026-12-02 with a screenshot. The pause-sheet footer button that returns to the start shield reads "Title" (`WorkshopSheet.tsx` ~line 1068, footer comment ~line 976). Players do not read "Title" as "back to the start screen", and "shield" is internal jargon. Rename the visible label to **Main Menu**, keep the home icon, and add `aria-label="Return to main menu"`. Optionally use "Main menu" in the start-shield copy so both screens use the same name. If a race or tour is running, keep (or add) the confirm step before leaving. Verification: Playwright finds the button by its new label, clicking it shows the start shield, and no "Title" text remains in the footer; update QA.md selectors if they match on "Title". Log in FIXES_AUDIT.md.

### U-017 - "WASD" control scheme never defined (UX, P2)

Reported by Gilles 2026-12-02 with a screenshot of the Control Scheme setting ("Switch between modern WASD and authentic 1914 3-Pedal & Lever driving", toggle WASD / 3-Pedal). Nowhere in the game says what WASD mode is. It is also named after keys while the other option is named after the car's mechanism, and on touch or gamepad "WASD" means nothing.

Required:
- Rename the toggle options by driving style, for example **Simple** and **Authentic 1914**, and keep the key names as secondary detail. (Internal id `standard` can stay.)
- Under each option, one line saying what it does, generated from the actual key bindings, not hand-written. Draft, to be checked against the code: Simple: "W / Up accelerate, S / Down brake and reverse, A D / Left Right steer; the gears change for you." Authentic 1914: "Shift low pedal, X reverse pedal, S brake pedal, Space hand lever (park, neutral, high), Q / E spark advance."
- On touch and gamepad, show that device's controls instead of keyboard keys.
- Apply the same wording on the start shield footer ("Drive with WASD or 3-Pedal", StartShieldModal.tsx ~line 137), the key guide and the HUD hints, and update GAME_DESIGN.md and PLATFORM.md.

Verification: Playwright reads both option descriptions and checks each named key against the live input map (a key named in the text must change the matching control in `__oamaruQa`); touch viewport shows no keyboard key names; no visible "WASD" label remains as an option name. Log in FIXES_AUDIT.md.

### U-018 - Pause-sheet tab structure (UX, P1)

Reported by Gilles 2026-12-02 with screenshots. Current tabs (`WorkshopSheet.tsx` ~288-291) and contents:
- Map & Journal: Circuit Map, Passengers, Errands, Buildings, Milestones.
- Driving Setup: Control Scheme, Steering Sensitivity, On-Screen Touch Controls.
- Camera & Postcard: live views Driver/Chase/Bonnet/Orbit (keys 1-4), Photo Mode, mobile gyro head-look; Postcard & WebM capture with Record Angle.
- Settings (sun icon): Otago Weather & Daylight, Audio, Graphics quality, HUD, About / key reference / Unity export.

Rule: each tab is named after one job, and every control sits in the tab of the job it serves.

Target structure:

| Tab | Contents |
|---|---|
| Journal | unchanged (map, passengers, errands, buildings, milestones) |
| Driving | control scheme (see U-017), steering sensitivity, touch controls, live camera view (1-4), head-look and gyro, key guide (moved from About) |
| Recordings | **Photo**: Photo Mode, Save Postcard (F2/F12). **Video**: Record WebM. Shared record angle at the top of the tab |
| World | weather and daylight (time of day, cycle); takes the sun icon |
| Settings | audio, graphics quality, HUD, About (version, credits, Unity C# export) |

Notes:
- Live camera views stay with Driving: they are how you see while driving, not a capture feature. Photo Mode moves to Recordings.
- With weather out, "Settings" again means system settings only. The main-menu Settings button (U-015) opens this tab; decide whether World should also be reachable before a mode starts (recommended: yes, so players can pick weather and time before driving).
- Five tabs must fit a phone width without horizontal scrolling: use icon plus short label, icon only below a breakpoint.
- Update keyboard shortcuts or deep links that open a tab by id (`camera`, `settings`), QA.md selectors, GAME_DESIGN.md, PLATFORM.md.

Verification: Playwright opens each tab and asserts its control set matches the table (no control in two tabs, none lost compared with v1.9.0); phone and desktop contact-sheet panels of the tab bar; Photo Mode, postcard and WebM still work from Recordings. Log in FIXES_AUDIT.md.

### U-019 - Street cats look like dogs (BUG, P2)

Reported by Gilles 2026-12-02 with a screenshot of the cream street cat ("Is that a cat or a dog? Too simplistic"). It is a cat: `buildCat` in `oamaruTraffic.ts` (~1893-1933), material `0xe7e2d8`. It is built from a box body, a box head, a separate box muzzle in front of the head, a cylinder neck tilted forward, four plain cylinder legs, and a straight thick cylinder tail. The muzzle and long neck are dog features; the dogs use a far more detailed articulated builder (`charPool.buildCollie`, `characterModels.ts` ~1208), so the cats stand out as placeholder geometry.

Required (cat-defining features, in priority order):
- Round, slightly flattened head (sphere or rounded box), with no protruding muzzle: a small nose and short snout flush with the face.
- Large triangular ears set wide on the head, angled slightly outward.
- Short or no visible neck; a rounded capsule body, slightly narrower at the chest.
- A long, thin, flexible tail built from several segments: carried upright with a curved tip when walking, wrapped around the paws when sitting.
- Slim legs with a crouched stance; visible eyes (amber or green).
- Poses and motion: sit, walk (quiet gait, tail sway), groom or lie in the sun; flee from the car, as now.
- Coats: keep the four colours and add at least one tabby or tortoiseshell pattern (texture or vertex colour).
- Build it in `characterModels.ts` alongside the collie, with the same LOD approach and a stated triangle budget.

Verification: contact-sheet close-up of each cat variant next to a collie at the same distance, in Driver and Chase views; a blind read by someone not told which is which identifies the cats; frame-time unchanged within noise; obstacle radius (0.32) and flee behaviour unchanged. Log in FIXES_AUDIT.md.

### U-020 - Recorded video has no voices (AUDIO, P1)

Reported by Gilles 2026-12-02 with `oamaru-1914-orbit-2026-12-02T07-41-25.webm`. Measured: one Opus stereo track, mean -19.5 dB, peak -1.4 dB, so engine and ambient sound are recorded; commentary and street voices are missing.

Cause, two bugs:
1. Voices are spoken with `window.speechSynthesis` (`audio.ts` ~1130-1193). The browser plays them directly to the system output, outside the Web Audio graph, so `getRecordingAudioStream()` (taps `masterGain`) cannot contain them.
2. The intended fallback, `navigator.mediaDevices.getDisplayMedia({ audio: true, video: false })` (`OamaruViewport.tsx` ~1376), is rejected by Chrome, which requires `video` to be requested; the `catch` swallows the error, so it always fails silently. Even when it succeeds, a second audio track added to the MediaStream is ignored by MediaRecorder in Chrome (it records one audio track), so it would still need mixing.

Fix:
- Tab-audio capture: call `getDisplayMedia({ video: true, audio: true, preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'exclude' })`, stop and discard its video track, and if a tab-audio track is granted, record that track alone (it already contains game sound and voices; mixing it with the Web Audio tap would double the game sound). Explain the browser prompt to the player before it appears ("tick Share tab audio").
- Fallback when tab audio is refused or unsupported (Safari, Firefox): keep the Web Audio track and burn the spoken lines into the video as subtitles (the text is already in `speechLog()`).
- Longer term: if voices must always be recordable, play them as audio clips through Web Audio instead of speechSynthesis.

Verification: Chrome desktop recording of a passenger line; ffprobe shows one audio track; the speech segment is audible and its RMS rises above the engine bed at the times listed in `__oamaruQa.speechLog()`; refusal path produces subtitles; no doubled engine sound.

### U-021 - Video recording start and keyboard shortcut (UX, P2)

Reported by Gilles 2026-12-02. Recording begins the moment Record WebM is pressed inside the pause sheet, so the clip starts with the paused game behind the menu. Required:
- Pressing Record in the sheet arms the recording; it starts when the sheet closes and the game resumes (optionally after a short on-screen 3-2-1), and stops on the next press or when the sheet is reopened.
- A keyboard shortcut toggles video recording during play, like F2 for photos. Proposed: **F3** (next to F2; not used today). On Macs, F-keys need Fn unless the system setting is changed, so also offer a letter alternative, chosen to avoid the current bindings, and show both in the key guide and the Recordings tab (U-018).
- A visible recording indicator (red dot and timer) in the HUD, including in Minimal HUD.

Verification: Playwright presses Record in the sheet, closes it after 3 s, stops after 5 s; the file is about 5 s long and its first frame shows the game, not the sheet; the hotkey starts and stops a recording without opening the sheet.

### U-022 - F12 bound to Save Postcard (UX, P2)

`App.tsx` ~715 treats F12 like F2. In Chrome and Edge F12 opens developer tools (it cannot be reliably blocked), and on Macs it is volume-up by default. It is redundant with F2. Remove the F12 binding and the "F2 / F12" labels (`WorkshopSheet.tsx` ~728, ~921), and update the key guide and docs.

### C-033 - WebM frame rate ~12 fps (PERF, P2)

The same file contains 303 video frames over 24.8 s (~12 fps) although `captureStream(30)` is requested (not the software-GL path, which asks for 15). The recording canvas is probably redrawn only every few game frames, or the second render pass for the record camera is too slow. Measure the recording loop's draw rate, render the record view at a fixed rate independent of the HUD, and report the achieved fps in `__oamaruQa`. Verification: a 10 s Chrome desktop recording contains at least 280 frames.

### U-023 - Hover hints and in-game Help overlay (FEATURE, P1)

Reported by Gilles 2026-12-02: settings lack mouse-over help; a key should open a proper, thematically structured and detailed help page while the game is paused, possibly as HTML viewed in-game.

Architecture (single source, no hand-maintained duplicates):
- **Help content**: one Markdown file per topic under `src/help/` (e.g. `getting-started.md`, `driving-model-t.md`), compiled to HTML at build time (Vite Markdown import or a small build step). Each section has a stable anchor id (`help#recordings-video`).
- **Settings schema**: every setting control is declared once with `id`, `label`, short `hint` (one sentence, used for the tooltip) and `helpAnchor` (deep link into the Help overlay). The pause-sheet UI renders from this schema, so a setting cannot exist without a hint.
- **Key bindings**: the key reference tables in Help, the key guide and on-screen hints are generated from the live input map (per control scheme and per device: keyboard, touch, gamepad). No key name is typed by hand anywhere. This also closes the drift behind U-017 and U-022.

Behaviour:
- **Hover hints**: every setting shows its `hint` on mouse hover and keyboard focus, and on long-press on touch. A small "?" next to each setting opens Help at that setting's anchor.
- **Help overlay**: opened with **F1** (prevent the browser default) and a "?" button in the HUD, the pause sheet and the main menu (U-015). Opening Help pauses the simulation; Esc or the close button resumes the previous state. Layout: topic list on the left (drawer on phones), content on the right, search box, back/forward within Help. On Macs F1 needs Fn by default, so the "?" buttons must always be visible.

Topics (first version):
1. Getting started: the three modes, main menu, pausing, saving.
2. Driving the Model T: both control schemes (U-017); the planetary gearbox, three pedals and hand lever explained; starting the engine (ignition, spark retard, crank, hand throttle); skidding and road surfaces.
3. Controls reference: generated tables per scheme and device.
4. Cameras and head-look: views 1-4, head-look, gyro.
5. Recordings: photos and postcards, video, the "Share tab audio" step (U-020).
6. World: weather, time of day, seasons, why the light and sun behave as they do.
7. Journal: map, passengers, errands, buildings, milestones.
8. Race: Reliability Trial rules, the course, penalties.
9. Oamaru 1914: short history and the heritage plaques; facts only from HISTORY.md (which outranks other docs).
10. Settings explained: audio, graphics, HUD (generated from the settings schema).
11. Troubleshooting: no sound, low frame rate, recording without voices, touch controls.

Verification: a test enumerates every setting control and fails if any lacks a `hint` or a valid `helpAnchor`; a test checks that every binding in the input map appears in the generated tables and that no key name is hard-coded in components; Playwright opens Help with F1 and with each "?" button, asserts `__oamaruQa` reports the simulation paused, follows each deep link to the right section, and closes back to play; phone and desktop contact-sheet panels. Log in FIXES_AUDIT.md and add Help to PLATFORM.md and GAME_DESIGN.md.

### U-024 - Invisible walls on open ground (BUG, P1)

Reported by Gilles 2026-12-02 with a Driver-view screenshot: a street end opening onto grass, an opened sawhorse barrier (white rail left, red rail right), a lamp and a tree beyond. The car cannot drive onto the grass, "as if the barrier was there when it is not. A common problem."

Code review found three independent sources of invisible blocking, none tied to what is drawn:
1. **Silent world clamp** (`physics.ts` ~669-670): `state.x = clamp(x, -190, 166)` and `state.z = clamp(z, -172, 222)`. Grass and scenery continue past these limits with no fence, kerb or edge marking. Example: the Thames and Severn North End barriers sit at z = -158, so the car stops dead 14 m beyond them on open grass.
2. **Blockade colliders far larger than the barriers** (`terrain.ts` ~263-279). Each side-street blockade collider is a box 8-16 m deep (for example Thames North End Barrier: x -112..-96, z -166..-156), while the visible sawhorse rails are a few centimetres deep. In Free drive and Pre-Race, `PRE_RACE_WORLD_COLLIDERS` keeps two side "wings" 3.8 m wide running the full depth, so invisible walls extend up to 8 m past the rails onto the verge. The wing geometry is also computed separately from the mesh layout (`applyTrialModeToBlockades`: rails moved to x = ±5.85), so the two can drift apart.
3. **Building-block colliders** (`WORLD_COLLIDERS`, first entries) are large rectangles covering whole blocks; wherever a block's buildings do not fill the rectangle (gardens, yards, verges), the open ground inside is blocked.

Which of these stopped the car in the screenshot cannot be told without the car's position; the debug view below makes that immediate.

Fix (architecture, not patching boxes one by one):
- **Single source**: every solid object (building, wall, blockade rail, cart, crate) is declared once with its placement and footprint. The mesh builder and the collider list are both generated from that declaration; no collider is typed by hand. Blockade colliders become thin boxes matching each rail and cart, and move with them when the trial mode changes.
- **Visible world edge**: replace the position clamp with edge colliders, and give every edge a visible reason to stop (fence, hedge, stone wall, kerb and ditch, seawall, sea). Where the grass beyond is meant to be drivable, extend the terrain and move the edge.
- **Debug view**: a QA toggle (key plus `__oamaruQa.showColliders(true)`) drawing all active colliders as wireframes, with the car's x/z and the name of the last collider hit shown on screen.
- **Consistency test**: for each active collider, assert it overlaps the bounding box of a visible solid mesh (tolerance 0.3 m); for each solid mesh, assert it has a collider; for each world edge, assert a visible boundary object lies within 1 m. Run in both trial modes.

Verification: the test passes in Pre-Race and Race; Playwright drives onto the verge beside an opened end barrier and past the old z = -158 line without being stopped; contact-sheet panels with the collider overlay on at the Thames North End, one building block and the harbour edge. Log in FIXES_AUDIT.md.

### U-025 - Flickering signs and distant windows (BUG, P1)

Reported by Gilles 2026-12-02 with `oamaru-1914-orbit-2026-12-02T08-05-00.webm`: the big signs on the buildings flicker, as do some distant windows. Frame crops of the NZ Loan & Mercantile frieze sign show parts of letters missing ("M?RC?NTIL?") in a pattern that moves with the camera.

Causes found in the code:
1. **Signs intersect columns.** The fascia/ghost sign is a box 0.16 m deep centred at `frontZ + 0.18` (front face at +0.26), spanning 74-82% of the facade width. On round-column variants the columns are cylinders of radius 0.26 centred at `frontZ + 0.28`, so they stick out to +0.54 and the sign plane cuts through their middle. Letters behind each column are hidden, and along each intersection line the two surfaces have almost equal depth, so they shimmer as the camera moves (z-fighting).
2. **Facade detail too close to the wall for the depth buffer.** Window glass, frames, sills, lintels and the balustrade sit 3-5.5 cm proud of the wall (`frontZ + 0.03`, `+0.04`, `+0.048`, `+0.055`). With near = 0.12 m and far = 520 m (main and recording cameras) and a 24-bit depth buffer, depth resolution is roughly z^2 / (near x 2^24): about 1 cm at 150 m and about 3 cm at 250 m. Beyond ~200 m the window parts and the wall fall into the same depth step and flicker.
3. polygonOffset is applied to a few materials only, so behaviour differs between similar elements.

Fix:
- **Layout rule**: signs never intersect other facade elements. On column facades, place the sign on the entablature/frieze above the column capitals, or split it into framed panels between columns. Encode this as a rule in the facade builder (sign zone reserved per variant), not per building.
- **Depth precision**: enable reversed-Z depth if the three.js version supports it (`reverseDepthBuffer`), otherwise `logarithmicDepthBuffer: true`; raise the near plane as far as the cockpit view allows (test 0.2-0.3 m; the Driver view must not clip the dashboard). Apply the same settings to the recording camera.
- **Minimum relief**: no parallel overlapping faces closer than 2 cm; facade elements proud by at least 5 cm, or baked into the facade texture (with normal map) beyond a LOD distance.
- **Lint**: a build-time check that scans each facade group for parallel overlapping faces within 2 cm and for sign boxes intersecting other meshes.

Verification: an orbit fly-past of the Loan & Mercantile and Harbour St facades rendered twice with the camera moved 1 cm; per-pixel difference in sign and window regions below a threshold (no shimmer); full sign text readable in a contact-sheet crop; the lint passes; Driver view shows no near-plane clipping.

### U-026 - Levitating, undifferentiated vegetables (BUG, P2)

Reported by Gilles 2026-12-02 with a screenshot of the VEGETABLES barrow on the Harbour St north kerb (x 30, z -8.7). In `oamaruTraffic.ts` ~2051-2056 the barrow bed is a box 0.16 m high centred at y = 0.48 (top at 0.56). Each cabbage is a sphere of radius 0.11 squashed to 0.75 height (half-height 0.083), placed at y = 0.64 + (i % 2) x 0.06. Even-indexed cabbages sit on the bed; the two odd-indexed ones float about 6 cm above it. All five are identical green spheres, so they do not read as vegetables.

Fix:
- **Placement**: compute each item's y from the support surface (bed top plus the item's own half-height), through a shared "rest on support" helper used by all props; stack items deliberately rather than by index parity. Add low side boards to the barrow so the load looks contained.
- **Variety and recognisability**: distinct geometry and colour per kind: cabbages with layered outer leaves, cauliflowers (white head, green leaves), bunched carrots with feathery tops, potatoes in an open sack, onions, turnips or swedes, and seasonal pumpkins or marrows. Price tickets or chalk slates optional.
- **Season**: the produce mix follows the in-game date (`climate.ts` season), for example no pumpkins in spring.
- **History**: check the produce list and the seller against HISTORY.md before shipping; market gardening around Oamaru in 1914 is a candidate entry, to be sourced, not assumed.

Verification: a test asserts every barrow item rests within 1 cm of its support; contact-sheet close-up in Driver and Chase views where each kind is identifiable; a seasonal check at one summer and one winter date.

### U-027 - HUD not recognisable; "Full / Minimal" is On / Off (UX, P1)

Reported by Gilles 2026-12-02 with a Chase-view screenshot ("Where is the HUD?") taken with the HUD set to Full. What is on screen: Pause button (top left), "1914 Map" minimap with the hail target (top right), an objective chip ("Arthur · 101 m"), a small speed chip ("0 MPH | N", bottom left) and Horn / Ign On buttons (bottom right). Nothing reads as an instrument panel, so the player does not recognise any of it as the HUD.

Code: `showHUD` is a boolean (`App.tsx` ~147, toggled by U). "Minimal" simply hides the minimap, objective chip, toasts and the Live Hands Strip; there is no intermediate level. In WASD mode the Live Hands Strip shows only Horn and Ignition.

Required:
- **Three real levels**, named by what they show: **Full**, **Minimal**, **Off** (U cycles; also in Settings, U-018).
  - Full: instrument cluster + map + objective + controls strip + messages.
  - Minimal: speed, gear/pedal state and objective only.
  - Off: nothing except the recording indicator (U-021); Photo Mode keeps hiding everything.
- **Instrument cluster** in period style (brass-rimmed dials consistent with the main menu's look), bottom centre or bottom left:
  - speed (MPH) as a dial with a numeric readout;
  - gear state from the planetary transmission (Low / High / Neutral / Reverse / Park), shown for both control schemes;
  - engine state (off / cranking / running) and RPM or an engine-speed bar;
  - hand throttle and spark advance positions (Authentic scheme);
  - pedal and lever states (Authentic scheme), replacing the current plain buttons;
  - compass heading.
  The 1914 Model T had no factory speedometer, so label the cluster as a game aid in Help (U-023) and keep it out of Photo Mode; check this against HISTORY.md.
- **Consistent placement**: one layout grid for all HUD elements (top-left system, top-right navigation, bottom gauges and controls), safe-area aware on phones, and no overlap with touch controls.
- **Data**: the cluster reads from the existing telemetry object; no new physics state.

Verification: contact-sheet panels of Full, Minimal and Off on desktop and phone in Driver and Chase views; U cycles the three levels in order; each gauge matches `__oamaruQa` telemetry within one frame (speed, gear, RPM, throttle, spark); Photo Mode hides all HUD. Log in FIXES_AUDIT.md and update PLATFORM.md.

### C-034 - Output-based QA tooling (TOOLING, P1)

Root-cause review by Claude (2026-12-02) of U-015..U-027 and C-031..C-038. Five causes:
1. The same fact defined in two places that drift apart (colliders vs meshes, key names in several components, Unity export vs TypeScript): U-024, U-017, U-022, C-037.
2. QA verified internal numbers, not what the player gets (audio telemetry read the Web Audio bus, not the saved file; stills cannot show flicker): U-020, C-033, U-025.
3. The tester knows the game, so unexplained terms and hidden settings go unnoticed: U-015..U-018, U-023, U-027.
4. No automatic physical-plausibility rules (resting contact, coplanar faces, solid things visible): U-024..U-026.
5. World constants without recorded sources: C-035, C-036, C-032.

Build, as scripts callable from Playwright and `__oamaruQa`:
- `inspectRecording(file)`: frame count, duration, fps, audio tracks, speech-aligned RMS check against `speechLog()`, first-frame capture.
- `temporalDiff(view)`: render a view twice with a 1 cm camera offset and return changed-pixel counts per region.
- `showColliders(bool)` and a scripted drive fuzz over open areas and world edges (see U-024).
- `lintScene()`: resting-contact gaps, parallel overlapping faces within 2 cm, sign/mesh intersections.
- `checkBindings()`: conflicts with reserved browser/OS keys; scan of components for hard-coded key names.
- `listWorldConstants()`: every real-world constant with its HISTORY.md reference, failing on any missing.
- Export parity test: run shared functions (weather odds, daylight, grip) through the TypeScript and the exported C# logic with the same inputs and compare.

Verification: each tool runs headless and exits non-zero on failure; re-run against v1.9.0, the tools reproduce the defects logged on 2026-12-02 (they must catch what was missed); QA.md section 6 references them by name.

### C-039 to C-041 - Claude L2 Race slice, v1.9.0 dev (2026-12-03 14:20 NZ)

- C-039 (BUG, P2) Race grid shove. Deterministic repro: desktop 1280x800, reload, start card Race, touch nothing. Sample __oamaruQa.snapshot() every frame. Countdown 3-2-1 ends at t = 0.76 (GO). Player stays at (-59.40, -1.35), 0 mph, until t = 1.16. At t = 1.24 the player shows speedMph 10.13, skidIntensity 1.0, position (-58.93, -1.70): moved 0.46 m forward and 0.34 m sideways in one 0.08 s step, while controls are gear N, throttleInput 0, handbrakePos 0.5, ignition off. Nearest rival car-navy-tourer at 2.47 m; car-roadster then closes to 1.52 m centre-to-centre at t = 1.80. Afterwards the player car rolls on at about 2.8 mph in neutral. This also explains the skidIntensity 0.99 / maxSlipRatio 0.99 spike seen at race launch in the 3 Dec morning re-test. Root cause to find (not another offset): grid slots or launch lanes of car-navy-tourer and car-roadster overlap the player's slot, or the AI launch path ignores the player car. Acceptance: same repro, the player stays at 0 mph and skidIntensity 0 from t = 0 to t = 5 with no input, and no rival comes within 2.5 m (centre to centre) of the player in the first 3 s; one short __oamaruQa assertion is enough. Note: the animal and cyclist entrants on the grid (race-horse, race-sheep, race-dog, race-goose, race-cat, bike-*) and the flag starter on the carriageway are by design and are not part of this issue.
- C-040 (UX, P2) Opening camera. On a clean profile (localStorage holds only oamaru_1914_achievements_v1), snapshot().camera is "orbit" straight after Free drive, after Race from the start card and after Enter 11-Car Race in the pause sheet, and it stays "orbit" (checked to t = 2.4 s); the 3 Dec morning re-test saw the same on phone 390x844 Free drive (front view of the car, road ahead hidden). It was already noted on v1.8.0 in the U-006 details but never logged. Since Round 3a, Orbit is the Photo mode camera. Expected: driving opens in Chase on desktop and tablet, and in the phone default set by C-027 on phones; a camera the player picked may be remembered only if they picked it. Acceptance: snapshot().camera is "chase" (or the C-027 phone default) 1 s after each of the three start paths at 1280x800, 820x1180 and 390x844, with a clean localStorage.
- C-041 (UX, P3) Race switch confirm. The approved Round 3a pause-sheet layout included a "Pre-Race/Race switch with confirm" (Claude S5 amendment, 30 Nov). Today, clicking "Enter 11-Car Race" in the pause sheet starts the Race immediately (snapshot().mode "race", no dialog), dropping any Free drive passenger, errand or Arthur state without warning. Acceptance: the click opens a small confirm with Race and Cancel (44 px targets on touch); Cancel leaves snapshot().mode unchanged; Race behaves as today. Same for the switch back to Free drive if one exists.

### U-028 to U-030 - Game state, QA scenarios and player saves (Gilles, 2026-12-04, logged by Claude)
Design: GAME_DESIGN.md section 6. Why: L2 re-tests spend most of their time getting to the moment under test (4 Dec: the U-009 Criterion close-up could not be reached because the car crawls when the tab is not drawn). Players also cannot save a drive today (only achievements, errands and Arthur's grudge persist).
- U-028 (FEATURE, P1, L) Game-state record. Scope is the whole environment, not just location: date, light (sun, gas lamps, car lamps, fog), weather and road state, characters (Arthur, passengers, rivals, pedestrians, animals) and car status (engine, levers, fuel and water, damage, mud), with fixed defaults for omitted fields, never the real clock or a previous session. Acceptance: (1) captureState() then applyState() on a fresh load reproduces snapshot() for player pose, controls, mode, passenger, date, time, light, season, weather and road state within 1 cm / 0.01 rad, and a scenario loaded twice in different sessions renders the same scene; (2) with the same seed and stepTraffic(550, 0.05), two runs give identical actor positions; (3) applyState refuses a record with an unknown schemaVersion and leaves the game unchanged; (4) restoring during Arthur's tour starts the current step's line from the beginning, speechLog shows no overlapping speakers; (5) 0 console errors; lint and build pass.
- U-029 (TOOLING, P1, M, needs U-028) QA scenarios. Acceptance: (1) ?scenario=<id> and __oamaruQa.loadScenario(id) load every starter scenario in GAME_DESIGN.md section 6.2 (including passengers-busy-street, added 4 Dec for C-045 and C-048) with 0 console errors, and listScenarios() returns them with reachableInPlay flags; (2) stepSim(200, 1/60) moves a car at 10 mph about 15 m even in a hidden tab; (3) the "QA scenario: <id>" tag shows; (4) none of it is in the production bundle (grep the built JS for loadScenario and the scenario ids); (5) QA.md gains a short section listing the scenarios and how to use them.
- U-030 (FEATURE, P2, M, needs U-028) Player saves. Acceptance: (1) drive somewhere, close and reopen: the start shield offers Continue and it restores place, passenger, time and weather; (2) save to slot 2, drive on, load slot 2 with confirm; (3) export a share code, open it in a fresh profile, same place and weather; (4) no autosave mid-race or mid-speech; (5) 44 px targets on touch.

### C-042 to C-044 - QA tools built on game state (Claude proposal, Gilles agreed 2026-12-04)
All three need U-028 (state record) and U-029 (scenarios, stepSim). Design context: GAME_DESIGN.md section 6.
- C-042 (TOOLING, P2, S-M) Report-a-bug key. One key (not F12, see U-022; suggest Shift+B, plus a button in the Pause sheet) saves captureState(), a screenshot and a short typed note, and offers them as one download (or copies a share code). Acceptance: the saved record loaded with loadScenario reproduces the scene (same place, light, weather, characters, car status) within the U-028 tolerances; not shown to public players unless Gilles decides otherwise.
- C-043 (TOOLING, P2, M) Input replays. Record per-step player inputs with the seed and the starting state; __oamaruQa.replay(recording) re-runs it with stepSim. Acceptance: a 30 s drive recorded and replayed twice gives identical snapshot() at the end (pose within 1 cm); C-039 (race grid shove) can be captured as a replay and attached to its Details.
- C-044 (TOOLING, P2, M) Reference shots. For each scenario a fixed camera, rendered after each build; compare with the last approved image and report a per-scenario difference score plus a diff image; Claude or Gilles approves new references. Acceptance: deliberately reintroducing a ghost window on the Criterion facade (U-009) is flagged; an unchanged build scores below threshold on all scenarios. Fits QA.md section 6 (C-034).

### C-045 to C-047 - Claude L2 Passengers slice, v1.9.0 dev (2026-12-04 14:20 NZ)

Method: dev preview, 1280x800, Free drive, car parked at the start (gear N, 0 mph), browser pane hidden (sim slowed, speech runs in real time). For each passenger: __oamaruQa.clearSpeechLog(), boardPassengerForQa(id), then 7.5 s of sampling at 2 Hz of on-screen subtitles and __oamaruQa.audio(), then speechLog(). Order: mechanic, sheep, lady, schoolboy, captain, then unload and mechanic again.
Passed: all 5 board (snapshot().onboardPassengerId matches); seatBoundsAudit ok, 8/8 rigs, 0 penetrations; Baa-bara uses no TTS (empty speechLog) and shows her subtitle; Mrs. Kensington speaks with Karen en-AU and Captain Pike with Daniel en-GB (both within the allowed accents); masterPeak at most 0.344, clipping false, peakClipCount 0 throughout.

- C-045 (AUDIO, P2) Passenger lines silently dropped. Repro: Free drive at the start line, wait until a street voice is speaking (audio().speechBusy true, for example the Lady or Newsboy street lines), then boardPassengerForQa('mechanic') or ('schoolboy'). speechLog() shows the passenger line with priority "ambient", status "skipped", cancelReason "ambient-busy", startAtMs null; no subtitle for it appears either. Seen for the mechanic's planetary-bands tip and the schoolboy's "Headmaster near the Post Office" line (2 of 6 boardings). Re-boarding the mechanic with nothing speaking plays the same line normally (Daniel en-GB). So whether the player ever hears a passenger depends on street chatter timing. Expected: a passenger's own lines outrank street voices: give them their own priority above ambient; either cut the street line short (cancelReason "preempted-by-passenger") or queue the passenger line for up to about 4 s; never skip it silently; while a passenger is aboard, street voices near the car yield. Acceptance: with a street voice forced to speak, boarding each of the 5 passengers 3 times gives 15 of 15 boarding lines with status "ended" (or "speaking" at sampling) and a visible subtitle; one short __oamaruQa assertion is enough.
- C-046 (AUDIO, P3) Speech mix. (a) Mechanic Arthur and Captain Pike both resolve to the same system voice (Daniel en-GB on macOS), so two different characters sound identical. When two characters resolve to the same voice, give each a distinct pitch and rate (from PERSONALITIES.md), and prefer different voices where the platform has them. (b) audio().gains.engine stays at 0.244 throughout every passenger line (sampled at 2 Hz), so the engine is not ducked under speech. Suggest a gentle duck (about -6 dB, 150 ms attack, 400 ms release) on the engine and street-ambience buses while speechBusy is true. Acceptance: speechLog shows distinct voiceName or pitch/rate for Mechanic and Captain; engine gain drops while speechBusy and returns within 0.5 s after.
- C-047 (VIS, P3) Orbit camera inside the cab, seen once. After boardPassengerForQa(null) and then boardPassengerForQa('mechanic') in Free drive, the Orbit camera (snapshot().camera "orbit") showed only the driver's white sleeve and brown hand filling the screen, across two screenshots about 8 s apart; a second later it was back outside, orbiting at close range. The pane was hidden, so the sim ran slowly; not yet reproduced. Expected: the orbit camera never enters the car's bounding volume (keep a minimum distance from the body, or collide with it). Acceptance: an orbit sweep through 360 degrees at the closest zoom, with and without a passenger, keeps the camera at least 0.3 m outside the car body box; use a U-029 scenario to reproduce once it exists.

### C-048 - speechAudit() on QA scenarios (Claude proposal, Gilles agreed 2026-12-04)
Why: the 4 Dec Passengers slice took about ten manual steps and found C-045 only because a street voice happened to be talking. U-029 makes the moment reproducible (scenario plus seeded randomness); this check judges the outcome in one call, so every later speech change can be re-tested in seconds by Claude or by Gemini's light checks.
- Build it on U-029, not as a standalone setup: __oamaruQa.speechAudit({ scenario: 'passengers-busy-street', repeats: 3 }) loads the scenario, boards each of the 5 passengers in turn (unloading in between), and records every line the game tried to say.
- Returns { ok, lines: [{ who, text (80 chars), priority, status, cancelReason, subtitleShown, voiceName, pitch, rate }], dropped, overlaps, sharedVoices, duckDb } and a one-line summary, e.g. "15/15 boarding lines spoken, 0 dropped, 0 overlaps, voices distinct, engine duck -6 dB".
- Real time: browser speech runs in real seconds and stepSim cannot speed it up. Drops are decided at queue time, so they are detected at once. For overlap and ducking checks, swap in a silent stand-in for speechSynthesis (dev only) that records start and end on the stepSim clock with a duration estimated from text length, so the whole check runs fast and in a hidden tab.
- Acceptance: (1) on v1.9.0 behaviour (before the C-045 fix) it reports the ambient-busy drops; (2) after C-045 it reports 15 of 15 spoken, 0 dropped, 0 overlaps; (3) it covers C-046 (distinct voice or pitch/rate for Mechanic and Captain; engine gain lower while speech is active); (4) runs in a hidden tab in under 10 s; (5) dev build only (same gate as C-013).
- Later: the same check on arthur-step-1 and arthur-step-6 (speech continuity during the tour, SKILL deep slice 1).
