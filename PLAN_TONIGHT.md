# PLAN_TONIGHT.md - Wed 16 Dec 2026 evening Mac run (21:16 NZ)

Written Wed 16 Dec ~08:30 NZ by the 07:23 daily pass (runs/2026-12-16-am.md). Replaces the Tue 15 / Wed 16 plan.

Main at the time of writing = **0dd288c** (CI green). Live = **v1.9.5 f555508** (republished 15 Dec 23:28). The morning pass merged two Claude PRs, so main is ahead of the published build:
- PR #26 U-054 grudge chasers stop at the car side and never shove it (main 5d250ee; `oamaruTraffic.ts`, `OamaruViewport.tsx`, new `src/sim/pedestrianContact.ts`, `src/qa/scenarios/index.ts`, `tests/smoke.mjs`).
- PR #27 C-115 Help topic "Oamaru in 1914" keeps to HISTORY.md (main 0dd288c; `src/help/topics/oamaru-1914.md`).
No Claude PR is open.

**Republish rule (Gilles 15 Dec 23:21 NZ: "Publish at the end of each Gemini pass (till you hit the daily limit). Do not wait for a verification."):** after Step 1 Pull, republish once before pass 1 if main is ahead of the published build (it is: 0dd288c vs f555508), then after every clean, pushed pass. No gate. SKILL.md §2e.5.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Added 16 Dec ~21:15 NZ (visual overhaul plan, PR #28, docs only, open): `plans/visuals/OVERHAUL.md`, `plans/visuals/PLAN.md`. Gemini may still set the C-066 and U-023 rows in `ISSUES.md` as planned below; PR #28 touches other rows.
`src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, `src/sim/pedestrianContact.ts`, `src/qa/scenarios/index.ts`, `tests/smoke.mjs`, `src/help/topics/oamaru-1914.md`, `package.json`, anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`, `public/models/*.glb`, the Schedule section of `ISSUES.md`. Reason: Claude's engine and physics work (U-054 today, U-055, U-051, C-092 next) lives there.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 0dd288c or later. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Open Claude PRs: none at 08:30 NZ. If a new one has appeared, Gemini keeps off its files.
4. PENDING.md: empty.

## Republish, then checks on the published build (after the fact, never a stop)
1. Republish if main is ahead of the published build. Note version and sha in the run log.
2. **U-054 look (PR #26 merged; in the build you republish before pass 1):** `?qa=1`, `__oamaruQa.loadScenario('kiwi-grudge-standstill')`, let it run about 10 s with no key pressed. Passers-by should run up and stand round the car just outside its body; nobody vanishes or jumps back to the footpath; the parked car does not slide. Screenshot in the run log. Then drive off with W for 10 s: chasers follow, then walk (not jump) back to the footpath.
3. **Voice check (headless runs have no voices):** in the same scene, drive past people at about 10 mph: grudge shouts are still spoken and subtitled, varied, no weapons (C-089/C-101), and a verge warning on the grass is still spoken to the end (C-100).
4. **Help (U-023 1a/1b, C-115):** F1 opens Help and pauses; Esc closes; the "Oamaru in 1914" topic no longer mentions banks on Harbour Street or a flagstaff on Cape Wanbrow (PR #27 merged).
5. Anything wrong: note it with a screenshot in the run log; the next Claude pass files it.

## Gemini workload (Gemini pulls main first)
Tell Gemini at the start of every pass: "Pull main first. Do not edit these files: (paste the list above). Run npm run lint and npm run build at the end. Set the issue row to the status given with a one-line Fix note and add a FIXES_AUDIT line under v1.9.5. When the pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself." After each clean pass, press **Push** in the AI Studio GitHub panel and republish before sending the next.

**Pass 1 (conservative, M): C-066 part 1a, named fascia signboards on Thames Street.** Files: `src/sim/oamaruWorld.ts`, `src/sim/textures.ts` (+ ISSUES.md row, FIXES_AUDIT.md).
> C-066 part 1a (read the C-066 row and Details, HISTORY.md H-062 and H-010, MOOD.md section on Thames Street). Give the Thames Street shopfronts that already have verandas painted timber fascia signboards on the veranda front, period sign-writer lettering (serif capitals, cream or gilt on dark green, maroon or black), one business per shop. Use ONLY names from HISTORY.md H-062, written as the source writes them (e.g. "EBER GLASS · LONDON HOUSE · DRAPER", "W. A. DIMICK · SADDLER", "PERKS' · FISHMONGER", "F. G. MARSHALL · JEWELLER", "THORNE'S · CONFECTIONER", "D. SIMPSON · FURNITURE", "M'KENZIE'S · CYCLES", "N. M. HOOD · TAILOR"); do not invent names, numbers or trades, and do not reuse a name twice. No bar, beer, ale or hotel-bar signs (dry town, H-010). Keep the existing buildings named in HISTORY.md's building register as they are. Keep mortar grain, soot and the painted wall bills (AGENTS.md section 3). Draw the text into canvas textures with the existing texture helpers; keep the draw-call increase small (share one atlas or material). Set C-066 to "partial: part 1a fascia signs fixed-unverified; road, plane trees, lamps, traffic open".

**Pass 2 (M): C-066 part 1b, Thames and Tyne Street roadway look.** Files: `src/sim/textures.ts`, `src/sim/oamaruWorld.ts`.
> C-066 part 1b. The 1914 photographs show Thames and Tyne Streets as pale unsealed shingle and macadam with wheel ruts, horse dung patches and dust, with a stone kerb and a paved channel (gutter) at each side. Change only how these roads look: a paler, dustier macadam texture with faint wheel ruts along the direction of travel, and a narrow paved channel strip along each kerb. Do not change road widths, kerb positions, footpaths, road surface types or anything the car's grip reads (surface labels stay as they are). Check with `loadScenario('harbour-promenade')` and a Thames Street scenario that the cobbles on Harbour Street are unchanged and no road shows Z-fighting or flicker. Set C-066's note to add "part 1b roadway look fixed-unverified".

**Pass 3 (S-M): U-023 part 1c, Help leftovers.** Files: `src/help/HelpOverlay.tsx`, `src/help/helpTopics.ts`, `src/help/markdown.ts`, `src/App.tsx`, `src/components/WorkshopSheet.tsx`, `src/components/StartShieldModal.tsx`, `src/help/topics/*.md` except `oamaru-1914.md`.
> U-023 part 1c (read U-023 Details, "Behaviour"). Add what part 1b left out, if missing: a search box in the Help overlay that filters topics and sections; back and forward within Help; on phones the topic list as a drawer; a "?" Help button in the in-game HUD only if the HUD lives outside `OamaruViewport.tsx` (otherwise leave it and say so in the row for Claude). Every button keeps a 44 px touch target. No new facts in the topics. Set U-023 to "part 1a, 1b, 1c fixed-unverified".

**Pass 4 (S), only if budget is left: C-066 veranda gap list (read only).** Files: none to code. Ask Gemini to list, in ISSUES.md Details for C-066, which Thames Street buildings still have no veranda in the game although HISTORY.md or MOOD.md says one stood there (read only; no code). Status unchanged.

Stop at the quota card or banner; a quota-cut pass is restarted first the next night and never pushed half done.

## Research slice (last, ~20 min, carried over from Tue 15, not done then)
As in the Tue 15 plan (questions 1-4 in runs/2026-12-15-pm.md's plan copy and RESEARCH_ACCESS.md): shop hours and half-holiday, Post Office clock chimes and church bells, stock sales, residential fences and countryside. Findings to PENDING.md as P-n rows. Never invent a name, time or business.

## After the run
Write `runs/2026-12-16-pm.md` (each republish with version and sha, published-build checks with screenshots, Gemini passes with minutes and commit ids), update STATE.md, clear pipeline/lease.json, commit and push `qa`, send Gilles the short summary.
