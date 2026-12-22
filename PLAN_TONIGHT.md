# PLAN_TONIGHT.md - Wed 23 Dec 2026 evening Mac run (21:16 NZ)

**DRAFT, 23 Dec 09:16 Duet pass (cloud channel thread).** The 15:16 Work pass checks the merges, adds research and finalises it for 21:16.

Main when written = **39cd186**. This morning's three PRs are all MERGED: **PR #65** (U-064 cockpit body) https://github.com/nemonominem/Oamaru_Ford_T/pull/65 , **PR #66** (C-097 part 1 engine and bulb horn) https://github.com/nemonominem/Oamaru_Ford_T/pull/66 , **PR #67** (C-135: a scene jump no longer drops a dray on the car) https://github.com/nemonominem/Oamaru_Ford_T/pull/67 . Live = d29cccf v1.9.5, so main is ahead: PRs #63 and #64 (horse and sheep walk, P-14) are not live yet either.

Not for Gemini: C-092 rest (L, not started: C-098 needs it), C-131 part 2b (Sat 26).

**Turn-taking (SKILL §2f):** set pipeline/lease.json before the first AI Studio step and clear it at the end; Discard a quota-cut pass (never Save).

## Files Gemini must not edit tonight
Engine and QA (Claude): `src/components/OamaruViewport.tsx`, `src/sim/physics.ts`, `src/sim/oamaruTraffic.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/sim/engineVoice.ts` (C-097, PR #66), `tests/engineVoice.test.mjs`, `tests/voiceAnalysis.mjs`, `src/sim/gait.ts` (P-14), `src/sim/circuitPath.ts` and `tests/scenarioSpawn.test.mjs` (C-135, PR #67), `src/sim/driverRig.ts` (U-064, PR #65), `src/sim/piperLanding.ts` (U-063, PR #61), `tests/piperLanding.test.mjs`, `tests/modelTouring.test.mjs`, `src/sim/pedestrianContact.ts`, `src/sim/carFootprint.ts`, `src/sim/propColliders.ts`, `src/sim/harbourPlunge.ts`, `src/components/HarbourGameOverCard.tsx`, `src/sim/shopfrontPlan.ts`, `src/sim/harbourRail.ts`, `src/sim/railStock.ts`, `src/sim/looseHorses.ts`, `src/sim/skinnedFigure.ts`, `src/sim/assetModels.ts`, `src/sim/assetCredits.ts`, `src/sim/steeringWheel.ts`, `src/sim/gripPlanner.ts`, `src/sim/modelTGeometry.ts` (Model T Touring, Duet), `src/sim/characterModels.ts`, `src/sim/badDriving.ts`, `src/App.tsx` (C-092 slice, PR #60), `tests/physicsNoStorage.test.mjs`, `src/components/WorkshopSheet.tsx`, `src/qa/*`, `tests/*`, `package.json`, `.gitignore`, `.github/workflows/ci.yml`, `QA.md`.
`src/sim/passengers.ts`: forbidden EXCEPT new string literals appended to the pools named in passes 1 to 4 (inside `pickPassengerRideLine`).
Visual overhaul series until C-121 (SKILL §2g.3): `src/sim/oamaruWorld.ts`, `src/sim/textures.ts`, `src/sim/render/*`, `tools/visual/*`, `plans/visuals/*`.
Assets: anything under `tools/assets/` except numbers and colours in `tools/assets/specs/*.json`; `public/models/*.glb`.
Docs: `MOOD.md`, `HISTORY.md`, `HISTORY_SOURCES.json`, `APPLICATIONS.md`, `docs/TECHNICAL.md`, the Schedule section of `ISSUES.md`, the C-092, C-097, C-116, C-122, C-123, C-126 to C-135, U-031 and U-057 to U-064 rows and Details in `ISSUES.md`, `src/help/topics/oamaru-1914.md`. In `ISSUES.md` and `FIXES_AUDIT.md` only new lines appended by the pass.


## Before anything
1. `git pull --rebase origin qa`, read STATE.md and this file.
2. AI Studio GitHub panel **Step 1 Pull**. On a conflict or any offer to overwrite workspace files: stop and tell Gilles.
3. Republish once before pass 1 (main is ahead of live d29cccf).

## Checks on the published build (after the fact, never a stop; Mac only, pane visible, real voices and real keys)
1. **C-097 , the first real listen:** start the engine (cough, then an uneven idle), sit at idle 10 s (does the loop repeat audibly?), pull away in Low (gear whine rises with the engine), High (whine gone, steady note), full throttle, stop the engine (dies away, no click). Squeeze the horn six times: three different honks, never the same twice running, louder than the engine. Speech must stay clear over it. `__oamaruQa.audio()` clipping must stay false.
2. **U-064 :** driver view (1), look fully down, straight and to each side, at rest and at full lock: coat front, lap, legs, boots; no head, hat or collar; no hole in the coat. Look level again: the driving view is as before.
3. **P-14 (PRs #63, #64):** dray horses and Baa-bara walk without sliding feet; belly does not wobble.
4. **Carried (pane hidden every run since Sat 19):** U-063 piper beside the crate (scenario piper-knockdown works again), C-131 parts 1 and 2a look (sun and rain), U-061 grass, C-122 shopfronts, U-031 harbour plunge, voices (C-129 to C-134 ride and street lines, the two Magistrate lines), U-057 hands, U-058/U-059 harbour, U-060 train, P-12 figures.
5. With a hidden pane, log 1-4 as not run.

## Gemini workload (first pass conservative, then small passes, each pushable alone)
Every prompt opens: "Pull main first; the workspace must be at main <sha>. Do not edit these files: <the list above, verbatim>." and ends: "Run npm run lint and npm run build at the end. When this pass builds cleanly, stop and say so; Claude pushes it to GitHub. Do not try to push yourself."

Gilles, 15 Dec: vary repeated lines. The passengers' ride pools are the shortest left in the game (four lines each, heard on every trip); tonight takes them to six.

Common rules, in every pass 1 to 4 prompt: "No 'mate', no figures, speeds or by-laws, no pubs or hotels, no modern slang (drift, donut, tarmac). C-129 rule: a line may name only the car, its parts, the road under it, the weather, the passenger's own things and memories, or the thing that triggers its pool (a bump, speed, the horn, a slide, Angus the piper, a race cask or rival); never a street, building, animal, person or view that may not be there. Do not mention the canvas top or hood. Change no existing entry, order, function, type or export."

1. **Pass 1 (S): Mrs Kensington's ride pools, 4 to 6.** Files: `src/sim/passengers.ts` (the `lady` pools), `FIXES_AUDIT.md` (one line under v1.9.5). Prompt body: "In src/sim/passengers.ts, function pickPassengerRideLine, block `id === 'lady'`: append two new lines at the end of each of these pools: bump, speeding, horn, skid, near_piper, slow_cruise (4 now -> 6). Read her entry in PERSONALITIES.md and her existing lines first; each new line is a different idea in the same genteel voice, one sentence or two short ones, under 110 characters. " + common rules.
2. **Pass 2 (S): Tommy's ride pools, 4 to 6.** Same files and body with block `id === 'schoolboy'` (his voice: PERSONALITIES.md, a 1914 schoolboy; capitals only for a shouted first word or two).
3. **Pass 3 (S): Captain Pike's ride pools, 4 to 6.** Same files and body with the last block, `// Captain Pike` (sea talk about the car and the road; nothing that claims the harbour or a ship is in view).
4. **Pass 4 (S): Arthur's four event pools, 4 to 6.** Same files and body with block `id === 'mechanic'`, pools bump, skid, horn, near_piper. Extra rule: "Every mechanical fact must be true of a 1914 Model T: planetary bands, three pedals, hand throttle and spark levers, thermosyphon cooling, magneto and trembler coils, transverse springs, no battery, no gauges."
5. **Pass 5 (S, docs): TOUCHES.md and the camera help.** Files: `TOUCHES.md`, `src/help/topics/cameras.md`, `FIXES_AUDIT.md`. Prompt body: "Read the code on main, do not edit code. (a) TOUCHES.md, two new bullets in the sections on the car: in the driver's view the driver sees his own coat front, lap, legs and boots, and looking down nods his head forward (src/sim/driverRig.ts, U-064); the engine is heard cylinder by cylinder, lopes at idle, whines only in Low and Reverse, and the bulb horn has three squeezes that never repeat back to back (src/sim/engineVoice.ts, C-097). No code constants in either bullet. (b) src/help/topics/cameras.md, in the Mouse Look section, one sentence: in Driver view, look down to see your lap, the pedals and your hands on the wheel."

Volume: five small passes, about 5 Gemini minutes; the plan, not the quota, is the limit. The other pools and text items are done or barred: HISTORY.md, `oamaruWorld.ts` and the engine files stay with Claude until C-121.

## EXTRA (Gilles 22 Dec 15:43 NZ, "Yes, add it tonight"): driver hand model, Meshy (and Flow) -> staged (U-057 round 4), only if signed in
Last night's run stopped here: meshy.ai was not signed in in the built-in browser, so nothing was looked for or made and no credits were used. Gilles's step is dashboard task T-014. **Tonight: open www.meshy.ai/workspace once; if it is still a sign-in page, log "EXTRA hand: not signed in to meshy.ai" and stop.** If it is signed in, run the steps below as written.
Where the go-ahead came from (Duet channel, 22 Dec). Claude asked: "I found no trace of a hand model, so I'd assume it was never made. ... I suggest putting it in tonight's 21:16 Mac run. It would check your Meshy library first and make the hand only if there isn't one, using at most 60 Meshy credits. I'd then fit it in Blender in a later daily pass. You took this out of the 21:16 run on 19 Dec, so should I put it back in?" Gilles answered (15:43 NZ): "Yes, add it tonight". This replaces his 19 Dec 20:01 NZ removal. Background: 19 Dec 19:53 NZ, "The hands look bad. We will have to model that better. Flow -> Meshy -> Belnder".

**When:** after the Gemini passes and their republishes; at most 25 min. It never delays or replaces a Gemini pass. Lease rules as usual (SKILL §2f).
**Sign-in:** Flow (labs.google/flow) and Meshy (meshy.ai) must already be signed in in the built-in browser. If either shows a sign-in page, stop this item and write "EXTRA hand: not signed in to <site>" in the run log. Never sign in, never buy credits, never change or upgrade the plan, never accept new terms.
**Licence:** Gilles has a paid Meshy monthly plan (PENDING P-12, 19 Dec 16:42 NZ): set the Licence toggle on the generate panel to **Private** before generating.
**Credits:** at most 60 Meshy credits in total. On a paid plan one Image to 3D costs 25 credits, 35 with texture (Meshy docs, Ultra 2K default). So: one generation with texture (35); if the fingers are fused or missing, one retry without texture (25). If the account shows fewer than 35 credits, stop and log it.

1. **Look first (no credits):** in the Meshy library (My Assets / history) and in Flow's project history, look for an existing gloved driver's hand gripping a bar or wheel rim (made in Cowork since 19 Dec or earlier). If there is one, download it (GLB) and its source image, skip steps 2 and 3, and note where it was found.
2. **Flow (image), only if step 1 found nothing:** generate with each prompt below, 2 images each, and keep the best 2 (whole hand and cuff in frame, fingers clearly wrapped round the bar, five fingers, no extra objects).
   - Prompt A: "Studio photograph of a man's right hand in a brown leather 1914 motoring gauntlet with a wide flared cuff, closed firmly around a straight black wooden bar about 3 cm thick, as if gripping a steering wheel rim: fingers wrapped under the bar, thumb lying along the top of the bar, knuckles on top. Side view from the thumb side. Plain light grey background, soft even light, the whole hand and cuff in frame. Photorealistic, sharp, no other objects."
   - Prompt B: same text, but "Three-quarter view from above and behind, the back of the hand facing the camera."
3. **Meshy (Image to 3D), only if step 1 found nothing:** Licence Private; upload the best Flow image (if Meshy offers multi-view, give it both). Texture on, default settings otherwise; low target polycount or "Optimize" if offered. Download as **GLB**.
4. **Save and push** to qa under `staged/hands-2026-12-23/`: the GLB as `meshy-hand.glb`, the source image(s) as `flow-A.png` / `flow-B.png` (or `source.png` if found in step 1), one screenshot of the Meshy preview as `meshy-preview.png`, and `meshy-notes.md` with: found or generated, Meshy model version, licence setting, credits used and left, the Flow prompt used. If the GLB is over 40 MB, export at a lower setting. Commit message "staged: driver hand model (U-057 round 4)".
5. Run log line: found or made, credits used, any stop. The Blender fit is NOT tonight (PENDING P-9, a later Duet pass).
