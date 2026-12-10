# RACE_DAYS: design spec for race date and time-of-day selection
Status: approved by Gilles 6 Dec 2026 (17:04-17:17). Owner of the spec: Claude (research + plan review). Builder: Gemini. Source of truth: this file in the AI Studio workspace (RACE_DAYS.md, root). Tracked as ISSUES.md U-036 (parts a-d); application A-027; findings H-042, H-043.

## 1. Player-facing behaviour
- Race setup offers: **Day** (7 choices) and **Time of day** (Sunrise, Day, Sunset, Night).
- Each day changes light, weather, road surface, traffic, crowds, trains and events, all as recorded for that date in Oamaru.
- Free-roam (non-race) mode may use the same selector later; not in scope now.

## 2. Architecture (one data source, no scattered branches)
- `src/sim/raceDays.ts` exports `RACE_DAYS: RaceDay[]` and `TimeSlot = 'sunrise' | 'day' | 'sunset' | 'night'`.
- `RaceDay` fields: `id, label, date (ISO), weekday, season, dayType ('weekday'|'saturday'|'holiday'), events: EventId[], sun {dawn, sunrise, noon, sunset, dusk} (NZ Mean Time UTC+11:30, no daylight saving in 1914), moonPhase (0 new, 14 full, 28), weather {tempC, wind, sky, rain, source|'PLACEHOLDER'}, roadState ('dust'|'dry'|'wet'|'mud'|'frost'), trafficProfile, crowdProfile, trainDayType ('weekday'|'saturday'|'sunday'|'holiday'|'war-day'), shopsOpen: boolean, notes, sources[]`.
- `resolveSlot(day, slot) -> clock time`: sunrise = sun.sunrise + 10 min; day = 11:00; sunset = sun.sunset - 10 min; night = dusk + 2 h.
- Consumers READ (day, slot); none hard-codes dates: lighting/sky/shadows; gas street lamps (lit dusk -> dawn); headlamps; moonlight intensity from moonPhase; crowds and traffic; train timetable (C-026 table, filtered by trainDayType); soundscape (C-059); radiator heat (C-061, from tempC); dust/manure (C-063, from roadState); weekly rhythm (C-057).
- Weather values must carry a source ID or the literal `'PLACEHOLDER'`; Claude replaces placeholders from the day's Oamaru Mail / ODT weather report.

## 3. The seven days (sun/moon computed for Oamaru 45.10 S 170.97 E)
| id | Day | Date | Sunrise | Sunset | Moon | Character | Key sources |
|---|---|---|---|---|---|---|---|
| summer | Summer holiday | Thu 1 Jan 1914 | 04:22 | 19:56 | crescent (4) | New Year's Day picnics; hot, dusty; radiator stress | OW 7 Feb 1912 (New Year picnic at Oamaru) |
| autumn | Working day | Thu 12 Mar 1914 | 05:56 | 18:35 | FULL (14) | ordinary weekday, shops open, full horse traffic; best moonlit night | VR-001..007 street photos |
| carnival | Carnival | Mon 13 Apr 1914 | 06:37 | 17:35 | waning gibbous (17) | Easter Monday: harbour regatta + Garden Fete + Queen of the Carnival; business streets closed for the race; crowds roped at set points | VR-022, VR-023 (OW 17 Apr 1912; OW 29 Apr 1914) |
| winter | Shortest day | Mon 22 Jun 1914 | 07:45 | 16:29 | almost new (27) | frost or mud; darkest night: gas lamps only | computed |
| war-day | War Day | Mon 17 Aug 1914 | 07:02 | 17:18 | waning (24) | ~100 Oamaru men entrain for Tahuna Park camp; immense crowd at the station; Middle School children line the Severn St crossing to cheer their teacher Lieut Cowan; flags, war bulletins | NZT19140820.2.47; NOT19140819.2.19 |
| spring-parade | Horse Parade | Sat 27 Sep 1913 | 05:48 | 18:07 | waning crescent (25) | North Otago Horse Parade: draught horses through town | OW show dates 1913 |
| spring-show | A&P Show | Thu 20 Nov 1913 | 04:23 | 19:20 | waning gibbous (20) | show traffic, livestock on the roads, motor agents (Searle: New Hudson, BSA) | OW19131112.2.138.6.7 |
Spring days are 1913 because spring 1914 falls after the declaration of war (accepted by Gilles).

## 4. Race framing per day
- Race = carnival speed event on closed streets with Borough Council permission (street racing was illegal: H-022); flagmen at corners, the constable at the start, spectators roped at the Criterion, Post Office corner and the Troopers' Memorial (C-065); horse traffic diverted before the start.
- Trains keep the historical frequency (A-023); a scheduled train occasionally has precedence at the crossing (Gilles 6 Dec 12:13).
- War Day: the troop train is a timetable entry that exists only on `war-day` (departure time PLACEHOLDER until sourced); station forecourt/platform crowd profile `send-off`; children at the Severn St crossing; the race may finish at the station. No licence needed (true date).

## 5. Parked for later ("interesting days")
- Declaration evening, Wed 5 Aug 1914 (full moon): news reaches Oamaru ~5 pm; bellman and "Times extras"; 8 pm Opera House meeting packed, 10th Regiment and Pipe bands in Thames St; crowd at the Times office after midnight (OAM19140806.2.35; NOT19140806.2.36; NOT19140808.2.41).

## 6. Acceptance (plan review and QA)
- Every date/time effect is a read of RaceDay/TimeSlot; no `if (date === ...)` scattered in renderers.
- Changing one row of RACE_DAYS changes the race without code edits.
- Gas lamps on exactly from dusk to dawn of the chosen day; moon brightness follows moonPhase.
- QA hook: `__oamaruQa.raceDay()` returns the active RaceDay id, slot, resolved clock time.
- Each weather value shows a source or PLACEHOLDER in the QA panel.
