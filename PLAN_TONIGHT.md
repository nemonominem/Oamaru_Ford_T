# PLAN_TONIGHT.md - Mon 14 Dec 2026, REPUBLISH-ONLY RERUN (pm4)

> **Superseded for Tue 15 by Gilles's decision of 15 Dec 07:13 NZ (STATE.md top line): tonight republishes unless a real failure shows; look-only checks do not block. If the 07:23 pass has not rewritten this file, follow that decision: Step 1 Pull, load smoke, quick C-100 check with real keys, republish.**

Rewritten 14 Dec ~23:10 NZ by the voice-fix thread, after pm3 (runs/2026-12-14-pm3.md) held the republish on C-100. Gilles said yes to fixing it now and rerunning. This replaces the pm3 plan.

Run it when Gilles presses **Run now** with this routine's chat OPEN in the Claude desktop app (pm3 showed this gives 60 fps). If `browser.show()` returns false, stop at once, log it and tell Gilles.

Main = **66410fa** (PR #17 merged on f3b732c: C-100 warning ranks, plus logging of Gilles's pm3 reports). It includes tonight's four Gemini passes (C-071, U-018, C-054 part 1, C-060), all fixed-unverified. Live is still **v1.9.4**.

**No Gemini passes in this rerun.** Nothing small fits outside the files touched tonight (App.tsx, WorkshopSheet.tsx, StartShieldModal.tsx, InstrumentPill.tsx, errands.ts, oamaruWorld.ts, textures.ts, audio.ts, OamaruViewport.tsx) and Tuesday's C-092 files. The morning pass needs a quiet main for the regressions and C-092.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 66410fa or later, with f3b732c as an ancestor. Check that `src/sim/audio.ts` contains `WARNING_CATEGORY_RANK`. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Open Claude PRs: expect none.
4. PENDING.md: already empty (pm3 P-1 = C-100 reopened and fixed again, P-2 = C-102).

## Republish gate (dev preview `?qa=1`, built-in browser, real clicks and keys, Mac voices)
Every item must pass. One failure means no republish. Screenshot each visual item into `runs/2026-12-14-pm4/`.

1. **C-100 (the item that failed in pm3)**: `kiwi-grudge-night`. Real ArrowUp taps, then steer onto the grass as in pm3 (about (-105, -160)) and stay there ~15 s above 7 mph. Then do a second pass at the verge where Pre-Race traffic and passers-by are about.
   - Pass if at least one verge line ("Keep off the grass verge..." or "Wrong way, driver! ...tussock...") has a `startAtMs` and ends `ended`, and no `offroad` line is cancelled `preempted-by-interrupt` by a skid or grudge line.
   - In speechLog, any skid or grudge line during it shows `warning-protected` (or `category-cooldown`).
   - Log each offroad line's delay from queue to start. If any offroad line stays `queued` with no start for more than 2.5 s, note it: that is the Chrome cancel-then-speak suspicion. It is not a fail if another verge line is heard.
   - Also check that an impact still cuts in. Bump a cask or lamp post if it is easy; skip it if not.
2. **C-101**: if the Gentleman's grudge line comes up, it ends "...riding on your running boards!". Not heard = note only, no fail.
3. **U-035 rig, the parts not checked in pm3**: `cockpit-hands` in **Chase** view at centre, full left and full right (3 screenshots), hands on the rim and following it. Then board Arthur (Learn with Arthur) and look at him in the passenger seat: seated, not floating (1 screenshot).
4. **Tonight's Gemini passes did not break the menus** (look only, they stay fixed-unverified for 07:23):
   - Start card: the Race choice shows "Oamaru Motor Carnival, 1914" and all three choices start (Learn with Arthur, Free drive, Race).
   - Main-menu Settings button opens the Settings tab.
   - Pause sheet: five tabs Journal / Driving / Recordings / World / Settings. Journal holds Map and Errands; Errands lists all 4 errands with Start. Resume and Main Menu work.
   - Screenshot the start card and each tab.
5. **The fixes waiting since 13 Dec**, one look each:
   - **U-025 + U-008**: orbit past the Criterion balconies. No sign or window flicker, railings on the side ends.
   - **C-064**: at night, Opera House windows are white and other windows warm. Re-check after Gemini's C-060 colour pass.
   - **U-044**: no plain crate or barrel at the kerb outside Race.
   - **C-067**: map labels readable.
   - **C-091**: checked after republish, below.
   - **C-073, C-035**: no visible regression.
6. Already passed in pm3, no need to redo: C-099 Arthur / Pike / street voices, U-035 cockpit view, the Blender wheelbarrow.

**Republish only if 1, 3, 4 and 5 pass.** After republishing, check the **published** build:
- Build size about 3 MB, not 12 MB (C-091).
- One ~30 s real-key drive from Free drive.
- Learn with Arthur's first line spoken by Daniel en-GB.
- One verge warning heard to the end in `kiwi-grudge-night` (QA hooks: if `?qa=1` is not available on the published build, drive to Thames St north at night by hand, or note it untested).

List in the run log each item seen on the published build; the 07:23 pass marks them verified in ISSUES.md. If anything fails: no republish, log it with the screenshot and the speechLog lines.

## Gilles's four reports from watching pm3 (logged on main in PR #17, nothing to do tonight)
- **C-102**: dead stop at (-108.9, -154.3). This is likely the Pre-Race west wing of the Thames North End blockade, 2 m in front of the visible barrier.
- **U-051**: car sinking into a wall. Repro update only.
- **U-053**: railway overbridge "cut at both ends". It is to be removed, not rebuilt: HISTORY.md H-017 and C-026.
- **U-054**: grudge chasers vanish on contact and shove the car.
- **U-055**: sideways slide on grass.

The Tue 15 07:23 pass does these first, before C-092. If you see any of them during tonight's checks, note the position (`__oamaruQa` state x, z, speed) and `contactLog` in the run log: that is the repro the morning pass needs.

## After the run
Write `runs/2026-12-14-pm4.md` (gate table, republish yes/no with reason, published-build checks), update STATE.md, rebuild and republish the dashboard, commit and push `qa`, send Gilles the short summary.
