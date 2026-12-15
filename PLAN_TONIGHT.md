# PLAN_TONIGHT.md - Tue 15 and Wed 16 Dec 2026 evening Mac runs (21:16 NZ)

Written Tue 15 Dec ~07:45 NZ by a light check (runs/2026-12-15-am.md). This file holds the plan for **two** nights. (Correction 15 Dec 23:18 NZ: the 07:23 morning pass was switched back on and runs on Wed 16; it was not paused until Thursday.) There is no extra evening Claude coding pass: only the Mac run (Gemini slice) runs at 21:16.

Main = **66410fa** (PR #17), CI green on GitHub (type check, build, sim tests, smoke). PR #18 (doc-only: C-103 lighting row in ISSUES.md) may be merged on top; it changes no code. Live is still **v1.9.4**; dev is v1.9.5.

**Republish rule from 15 Dec 23:21 NZ (Gilles, 15 Dec 2026 23:21 NZ: "Publish at the end of each Gemini pass (till you hit the daily limit). Do not wait for a verification."):** republish after every clean, pushed Gemini pass, and once before pass 1 if main is ahead of the published build. No GO/NO-GO and no gate. The 07:23 pass and Gilles verify the published build afterwards and file issues. SKILL.md §2e.5. The Tuesday gate below is history.

**Stored task prompt is stale (15 Dec 23:45 NZ):** if this run's own prompt still says "S6b gated republish" or "Republish only after verifying with real input", those words are superseded by the republish rule above and SKILL §2e.5 (Gilles 23:21). The new prompt text is pipeline/evening-2116-prompt.txt in the project files; it can only be saved with Gilles's approval on the Mac mini.

**Turn-taking from 16 Dec (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save); Duet does not edit the files named in tonight's passes.

## Files Gemini must not edit (both nights)
`src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`, `public/models/*.glb`, the Schedule section of `ISSUES.md`. Reason: the regressions C-102, U-054, U-055, U-051 and C-092 live in the first five files, and a half-done C-102 fix is waiting for the next Claude pass.

---

## Tuesday 15 Dec

### Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 66410fa or later. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Open Claude PRs: none to wait for (PR #18 is doc-only).
4. PENDING.md: empty.

### Republish gate (Gilles 15 Dec 07:13 NZ: "Yes, republish tonight... We just publish. I'll pick up any residual issue in my own QA.")
**Republish unless a real failure shows.** Look-only checks (balcony ends U-025/U-008, U-044, U-035 chase view and full lock) are notes, not gate items.
1. Load smoke on the dev preview `?qa=1`: page loads, start card shows v1.9.5, all three starts work (Learn with Arthur, Free drive, Race), pause sheet opens and Resume works, 0 console errors.
2. Quick C-100 check with real keys: `kiwi-grudge-night`, onto the grass near (-105, -160) above 7 mph; at least one verge line is spoken to the end.
2b. Quick C-102 check with real keys (PR #19, merged 15 Dec, main e04598c): `__oamaruQa.loadScenario('thames-north-blockade')`, hold W. The car must roll past where the hidden barrier wing stood and stop with its front against the parked dray it can see (car z below -157); `__oamaruQa.staticContactLog()` names `thames-north-end parked dray`. A stop near z -154 with nothing in front is a regression. Note: the north map edge (z -172) is now a solid stop too, labelled `World edge`; no visible boundary there yet.
2c. Quick U-056 look (PR #20, merged 15 Dec, main 78cfa1a): `__oamaruQa.loadScenario('north-edge-fence')`, hold W. The car stops at a post-and-wire farm fence across the north edge (timber posts, six grey wires); turn the camera (B or head-look) to see it run off to both sides over the grass. Screenshot in the run log. A missing fence or a car stopping short of or through it is a note for the next pass, not a republish stop.
3. **Real failures that stop the republish:** a crash or load error, a broken start card or pause sheet, a C-100 regression heard with real keys, a C-102 dead stop short of the dray, or a Pull conflict. Anything else: note it with a screenshot and republish.
4. Republish. Then on the **published** build: start card version, build about 3 MB (C-091), a ~30 s real-key drive from Free drive, Learn with Arthur's first line spoken by Daniel en-GB. List each item seen on the published build in the run log; the next Claude pass marks them verified in ISSUES.md.

### Gemini workload (after the republish; Gemini pulls main first)
Tell Gemini at the start of every pass: "Pull main first. Do not edit the files listed under 'Files Gemini must not edit' (paste the list). Run lint and build at the end. Set the issue row to fixed-unverified with a one-line Fix note and add a FIXES_AUDIT line under v1.9.5." After each clean pass, press **Push** in the AI Studio GitHub panel before sending the next.

**Pass 1 (conservative, S-M): C-054 part 2a, carnival dressing.** Files: `src/sim/oamaruWorld.ts` only (+ ISSUES.md row, FIXES_AUDIT.md).
> C-054 part 2a. In `src/sim/oamaruWorld.ts`: (1) the start/finish timber banner arch (~line 586) reads "1914 Oamaru Reliability Trial"; change its text to "Oamaru Motor Carnival · 1914", matching the start card. (2) Add a printed paper closure notice on a timber post beside each side-street blockade position (read the positions from `SIDE_STREET_BLOCKADES` in `terrain.ts`, do not edit that file), on the kerb side, about 1.2 m tall, not in the carriageway and with no collider. Text: "BOROUGH OF OAMARU · NOTICE · This street is closed to vehicles during the Motor Carnival · By order of the Borough Council". No personal names. (3) Two strings of small triangular cloth bunting across Harbour Street near the start arch, above 4.5 m, faded red, white and blue, gently sagging. Reuse existing materials and textures; keep the draw-call increase small (merge or instance the flags). Constables at the barricades stay for a later Claude pass (they live in `oamaruTraffic.ts`).

**Pass 2 (S-M): C-052, snow day reads as snow.** Files: `src/sim/oamaruWorld.ts`, `src/sim/heightFog.ts`.
> C-052 (see its Details in ISSUES.md). In `oamaruWorld.ts` (~line 4171) raise the snow lerp so that with snowCover 1 cobbles, macadam and footpaths read clearly white-grey (about 0.8 toward the snow colour, terrain 0.9), with a little texture still showing. In `heightFog.ts`, make low `visibilityMeters` (snow, fog) actually hide distant objects: at 85 m the steamer at the end of the wharf should be lost in the haze. Do not change the falling-flake count (it lives in `OamaruViewport.tsx`). Check with `loadScenario('snow-traction')` and a clear-day scenario that nothing changes on a clear day.

**Pass 3 (M): U-023 part 1a, setting hints.** Files: new `src/help/` (settings schema and short hints), `src/components/WorkshopSheet.tsx`.
> U-023 part 1a (read its Details: one source for hints). Create `src/help/settingsSchema.ts`: every control in the pause sheet's Settings, Driving and World tabs declared once with `id`, `label`, a one-sentence `hint` and a `helpAnchor` string. Render each control's hover/long-press tooltip in `WorkshopSheet.tsx` from that schema (title attribute plus an accessible tooltip, 44 px touch targets kept). No Help overlay or F1 key yet (part 1b). Hints in plain period-neutral English, no key names typed by hand.


### Research slice: MOOD.md open questions (last, after Gemini's workload; Gilles 15 Dec 09:15 NZ: "You can ask Claude Work to do the research work using Monica in the browser")
Keep it small (about 20 minutes). Read `MOOD.md` on main (sections 4 and 5) first. Routes per site are in `RESEARCH_ACCESS.md` (tested 15 Dec 10:45 NZ): Papers Past works through the DigitalNZ API by WebFetch (full text, no key) and in the browser with no bot check; ENZB is restricted by the university, skip it; Monica opens only in this built-in browser. Built-in browser otherwise. Papers Past first (Oamaru Mail, North Otago Times, 1913-1914), then the Cyclopedia of New Zealand, Otago and Southland volume (1905), Oamaru section on NZETC (nzetc.victoria.ac.nz, tei-Cyc04Cycl-t1-body1-d4-d3; it redirects to the National Library web archive), and Papers Past Books (Early New Zealand Books is restricted; Gilles 15 Dec 09:19: old NZ books should give descriptions of Oamaru); Monica (skill `monica-research`) only for search help, never as a source. Monica cannot be opened from the cloud browser, so this run is its only route; if it does not open here, carry on without it. If a bot check shows, stop that source and log it. Never invent a name, time or business.
Questions, most useful first:
1. Shop hours in 1914 Oamaru: weekday closing time, and which weekday afternoon was the shops' half-holiday (H-028 says it was not Thursday).
2. Post Office clock: did it chime the quarters in 1914 or only strike the hours (H-052)? Which churches rang bells (St Luke's, St Paul's, St Patrick's), and when?
3. Stock sales: which saleyards served Oamaru in 1914 and on what day; any street market in town (the game calls every Saturday a market day, unsourced).
4. Residential streets and countryside: anything dated on house fences and gardens, gorse hedges, shelter belts, harvest months near Oamaru.
Write each finding to `PENDING.md` as `P-n` rows for HISTORY.md (claim, status, source with the Papers Past ID, such as OAM19140602.2.36.1). The next Claude pass moves them into HISTORY.md and MOOD.md. Log what was tried in the run log even when nothing was found.

Stop at the quota card or banner; a quota-cut pass is restarted first the next night and never pushed half done.

---

## Wednesday 16 Dec

### Before anything
Same as Tuesday steps 1 to 4. Read last night's `runs/2026-12-15-pm.md`.

### Republish
Tuesday's 4 passes (main f555508) were not published. After Step 1 Pull, republish once before pass 1 (SKILL §2e.5), then republish after each clean pass. Write the published version and sha in the run log.

### Gemini workload
1. **Leftovers first:** any of Tuesday's passes 1 to 3 not finished (restart a quota-cut pass from scratch). The MOOD.md research slice runs again last if Tuesday's did not finish.
2. **U-023 part 1b (L): Help overlay. DONE Tue 15 night (f555508, fixed-unverified); skip.** Files: `src/help/` (Markdown topics), `src/App.tsx` (F1 opens it and pauses), `src/components/WorkshopSheet.tsx` (a Help button and the hint deep links), `src/components/StartShieldModal.tsx` (a Help link).
   > U-023 part 1b. Help topics as Markdown under `src/help/` (getting started, driving the Model T, cameras and head-look, recordings and postcards, Race and Free drive), compiled at build time; each section has a stable anchor. F1 opens a Help overlay that pauses the game; Esc closes it. Each setting hint's `helpAnchor` opens the overlay at its section. Key tables are generated from the live key map, not typed by hand; if that map lives in `OamaruViewport.tsx`, leave the key tables out and note it in the row for Claude.
3. **C-066 part 1 (L), only if budget is left:** streetscape, roadway and verandas. Files: `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`.
   > C-066 part 1 (see Details). Thames and Tyne Street roadway as pale unsealed shingle with ruts and dust, kerb and channel; continuous verandas with fascia signboards. Sign texts only from the HISTORY.md building and shop-name register or H-039; no bar, beer or pub signs (dry town, H-010). Keep mortar grain, soot and wall bills (AGENTS.md section 3).

### Thursday 17 Dec
If no new plan has been written by 21:16, republish as above and run any leftovers from Wednesday's list; add nothing new.

## After each run
Write `runs/<date>-pm.md` (each republish with version and sha, published-build checks, Gemini passes with minutes and commit ids), update STATE.md, commit and push `qa`, send Gilles the short summary.
