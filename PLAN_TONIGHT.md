# PLAN_TONIGHT.md - Thu 17 Dec 2026 evening Mac run (21:16 NZ) - FINAL

**Finalised 15:16 2026-12-17** by the 15:16 Work pass (runs/2026-12-17-1516.md). Main still 7a53f3f, CI green; PR #29 open and held.

**Duet: return to plan on C-116:** PR #29 (a) edits files outside C-116's OVERHAUL.md §4 row: ISSUES.md gains the C-122 row and Details (a separate item; give it its own docs PR or keep it but say so in the PR body), and package.json (test wiring, harmless); (b) has no committed `budget.json` and no before/after sheet pair (§6.5; the am log says the baseline is not committed yet). Also note in the PR body that `lightingTable.ts` and the road token, both in C-116's row, are deferred to part 2. Nothing reverted.

**Decisions after finalising (Gilles, 17 Dec 2026 16:19 NZ, recorded by the project thread):**
- **No PR waits for Gilles** (PIPELINE rule 8). PR #29 C-116 part 1 is no longer held for him: the next Duet pass fixes the two drift flags above (own docs PR or PR-body note for C-122; commit budget.json and a before/after sheet pair), then merges under AUTO-MERGE if CI is green. The 15:16 pass judges the gate on the reference shots. Before/after pair and budget for PR #29 now exist (visual thread, 17 Dec ~16:25 NZ): `research/visual-c116-part1-2026-12-17/` on qa (same harness, PR build with and without the block hook). Budget: draw calls and triangles unchanged in all 5 views, +1 program, +2 textures: within OVERHAUL §2.5. Look: courses now even and world-scaled on the block, but the stone still renders cool grey although the palette tints are cream (0xece3cf): the cool sky fill and ACES pull it grey, so it is part 2's lighting job, not a palette change. Fellmongery & Wool (west side) keeps its tan banding. Commit budget-after.json as the baseline in the PR or link these files in its body. **Gilles 17 Dec: he likes the 16 Dec `spike` light rig** (Neutral tone mapping, warmer stronger sun, cooler weaker fill): C-116 part 2 starts its lighting-table day rows from those exact values (`research/visual-spike-2026-12-16/README.md`), Gilles 17 Dec ~16:25 NZ on the PR #29 sheet: "The Thames street new tone is in more line with the reality, The stone is nice and creamy." So the C-116 part 1 whitestone tokens are accepted as they render now: keep the palette tints, and part 2 must not shift the stone colour (check it against `research/visual-c116-part1-2026-12-17/stone-test-block-closeup.jpg`); roll the same tokens out in C-118. It also shows him a labelled before/after sheet (same camera) for every light or stone experiment.
- **C-066 1a signage moves to another street** (answer to "move to another street?": "Yes. We keep checking the shops and trades in the street we have and do the signage that correctly."). Fascia signs go on a street whose shopfronts already exist in the game. Before any sign: check on main which buildings that street has and match each to a real 1914 occupant and trade from HISTORY.md (H-062 register or a new sourced H- row); no invented names, one business per shop, the right trade for the address. Not tonight: oamaruWorld.ts and textures.ts are barred to Gemini until C-121 (SKILL §2g.3), so the 09:16 Duet pass takes it or schedules it. C-122 (Thames St veranda shopfronts) stays as planned.

DRAFT written Thu 17 Dec ~10:30 NZ by the 09:16 Duet pass (cloud thread; runs/2026-12-17-am.md). The 15:16 Work pass on the Mac checks each Gemini item (premise, files, volume; PIPELINE rule 7) and finalises this file. Replaces the Wed 16 plan.

Main at the time of writing = **7a53f3f** (PR #28 visual overhaul plan, docs only, merged this morning; CI green). Live = **5398e72 v1.9.5** (republished in the Wed 16 slice). Main is ahead of live by docs only, so a republish is optional; the 21:16 run republishes after each clean, pushed Gemini pass as usual (no gate, Gilles 15 Dec 23:21).

Open Claude PR: **#29 C-116 part 1** (whitestone palette + material library on the Thames St block, reference shots in CI). Not held for Gilles any more (PIPELINE rule 8); Gemini keeps off every file it touches.

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Added 17 Dec ~16:35 NZ (visual thread; #29 and #30 MERGED 18:35, list kept as a guard tonight): PR #30 (docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, `plans/visuals/OVERHAUL.md`): Gemini must not edit these until it merges. Duet: merge #30 in the next window (CI green, lease free).
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/driverRig.ts`, `src/sim/pedestrianContact.ts`, `src/qa/scenarios/index.ts`, `tests/*`, `package.json`, `.github/workflows/ci.yml`.
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: the Schedule section of `ISSUES.md`; the C-116 and C-122 rows and Details in `ISSUES.md` (PR #29); `src/help/topics/oamaru-1914.md`.

## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. Expect 7a53f3f or later. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. PR #29 still open and held: Gemini keeps off its files (list above already covers them).
4. PENDING.md: P-1 is allocated as C-122 in PR #29 (row lands when #29 merges). Nothing else queued.

## Checks on the published build (after the fact, never a stop; Mac only, needs real voices and real keys)
1. **Gemini's Wed 16 items, never checked with real input (fixed-unverified):**
   - C-066 1b roadway look (e77ed04): `?qa=1&scenario=criterion-wall`, look north along Thames St at 13:00 sunny. Pale dusty macadam with faint ruts along the road, a paved channel strip at each kerb, no stripes or tiling seams. **The CI reference shots show the road almost white, like snow (PENDING P-1): say whether it looks that way on the Mac too.** Screenshot.
   - U-023 1c Help (a763798): F1 opens Help, the search box filters topics, back and forward work, Esc closes. On a phone width (DevTools 390 px) the topic list is a drawer and every button is at least 44 px. Screenshot.
2. **Voices (headless CI has none):** `kiwi-grudge-standstill`, drive past people at ~10 mph: grudge shouts spoken and subtitled, varied, never the same line twice running, no weapons (C-089/C-101). On grass, a verge warning is spoken to the end (C-100).
3. **Possible false skid line (seen in CI smoke, 17 Dec):** `?qa=1&scenario=north-edge-fence`, hold W against the fence for 5 s. In CI the street line "Steady on! You're skidding sideways..." showed at 0 mph. Note whether it is spoken with real keys; screenshot. Claude files it if it reproduces.
4. Anything wrong: note it with a screenshot in the run log; the next Claude pass files it.
5. (15:16 note) U-023 1c Help PASSED at 15:16 (F1, search, back/forward, 390 px drawer, all targets >= 44 px, Esc): skip it. Checks 1 (roadway), 2 and 3 were inconclusive at 15:16 because the hidden pane throttles the sim to ~0.1x and speech entries ended without starting (`startAtMs` null): run them only with the pane visible; with a hidden pane, log them as not run. The speech log keeps only the first 80 characters of each line (`audio.ts`), so read the full line from the subtitle.

## Gemini workload (Gemini pulls main first)
Tell Gemini at the start of every pass: "Pull main first. Do not edit these files: (paste the list above). Run npm run lint and npm run build at the end. Set the issue row to the status given with a one-line Fix note and add a FIXES_AUDIT line under v1.9.5. When the pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself." After each clean pass, press **Push** in the AI Studio GitHub panel, then republish.

**Pass 1 (conservative, S): varied street lines.** Files: `src/sim/streetVoices.ts` only (+ FIXES_AUDIT.md). No issue row yet: log it in FIXES_AUDIT under v1.9.5 as "TOUCHES Varied lines: street voice pools".
> Read TOUCHES.md "Varied lines", PERSONALITIES.md, HISTORY.md H-010 (dry town, no pubs) and the C-089 Details (no weapons, no threats of harm). In `src/sim/streetVoices.ts`, every pool in SCOLDING_LINES with fewer than 3 entries (offroad, beerBarrel, grudgeShout, hornSpam, livestock, kiwiCleared) grows to at least 4 differently worded variants on the same idea, same role and same length as the existing ones. Dry British and Otago humour, 1914 vocabulary, no modern slang, no new proper names, no shop or business names. Do not change any function, export, type or the order of existing entries; only add entries. Do not touch any other file except FIXES_AUDIT.md.

**Pass 2 (S): Race constable pool.** Same file.
> In `src/sim/streetVoices.ts`, RACE_CONSTABLE_LINES has 2 entries: add variants up to 5, same rules as pass 1. The Race is the council-permitted "Oamaru Motor Carnival, 1914" on closed streets (C-054): the constable keeps order but does not stop the race. Only add entries. (RACE_SPECTATOR_CHEERS already has 6: leave it.)

**Pass 3 (S): Baa-bara's race-speed remarks.** Files: `src/sim/passengers.ts` (the `raceSpeedLines` array in the sheep branch, near line 536, only) + FIXES_AUDIT.md.
> In `src/sim/passengers.ts`, the sheep branch's `raceSpeedLines` array has 2 entries: grow it to at least 5 in Baa-bara's voice as PERSONALITIES.md describes (bleat opening, vain about her Merino fleece). Her lines stay subtitles only, never spoken TTS. No new proper names. Change nothing else in the file.

**Pass 4 (read only, S), only if budget is left: list fixed recurring lines.** Files: TOUCHES.md only.
> Under TOUCHES.md "Varied lines", add a short list "Still fixed (for Claude)": every line that can recur in play but is one fixed sentence, with its file and the constant or function it sits in. Read `src/sim/*.ts` and `src/components/*.tsx`; edit no code.

**Pass 5 (optional, S), last: three-line pools to five.** File: `src/sim/streetVoices.ts` only (+ FIXES_AUDIT.md). Same FIXES_AUDIT line as pass 1.

> In `src/sim/streetVoices.ts`, the SCOLDING_LINES pools impact, speeding, skid, speedTrap, kiwiGrudge and kiwiGrudgeRemembered have 3 entries each: grow each to 5, same rules as pass 1 (same role mix, same length, 1914 vocabulary, no weapons or threats of harm, no new proper names, no business names). Only add entries.

Stop at the quota card or banner; a quota-cut pass is restarted first the next night and never pushed half done.

## Research slice (last, ~20 min, still open from Tue 15)

15:16 did the PO clock and snow questions by the DigitalNZ API (PENDING P-1, P-2; quarters still unverified, no 1914 town snow found). Left for tonight: shop hours other than the Thursday half-holiday, stock sales, residential fences and countryside; PO clock quarters via the Mac browser (Papers Past search 'Oamaru chimes quarter' 1910-1915, Oamaru Mail).
Shop hours and the Thursday half-holiday, Post Office clock chimes and church bells, stock sales, residential fences and countryside (RESEARCH_ACCESS.md). Add: snow days per year at Oamaru (sea level), for C-036. Findings to PENDING.md as P-n rows. Never invent a name, time or business.

## After the run
Write `runs/2026-12-17-pm.md` (each republish with version and sha, published-build checks with screenshots, Gemini passes with minutes and commit ids), update STATE.md, clear pipeline/lease.json, commit and push `qa`, send Gilles the short summary.
