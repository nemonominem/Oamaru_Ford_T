# Step 3a: the switch, and the streets of 1911

**Goal.** With `?town=1911` the game lays Thames Street and the streets that leave it where the plan of March 1911 has them. Without it the game is exactly as before.
**The code is supplied** in `handover/mistral-new-town/step-3a/`. You put it in, prove it, and make the sheets. Do not improve it.

**Files you may change or add:**
`src/sim/town.ts`, `src/sim/town1911.ts`, `src/sim/terrain.ts`, `tests/town1911.test.mjs`, `AGENTS.md`, `changes/C-236-streets-of-1911.md`.

**What is right to look unfinished in the new town:** north of z -172 there is no detailed ground yet (step 3b); railway, creek and bridge are missing (3c); banks and post office still stand in the old place (3d); the circuit is short (3f). Do not mend any of that.

## A. Before

1. Run `git fetch origin && git status --short`. Nothing may be printed after the fetch lines.
2. Run `git switch -c mistral/town-3a origin/main`. It must name the new branch.
3. Run `mkdir -p sheets/3a && npx vite build`. It must print a line beginning with `✓ built in`; warnings after it are normal.
4. Start in the background: `npx vite preview --port 4173 --strictPort`. It must print `http://localhost:4173/`. Leave it running until line 24.
5. Run `TOWN=now TOWNVIEWS_OUT=sheets/3a/before npx tsx tools/visual/townviews.mjs`. It must print ten lines with `triangles`.
6. Run `npx tsx tools/trafficTrace/run.mjs`. Write down the fingerprint at the end of the last line. (On our machine: `aad8045d7df851ed`.)
7. Run `npx tsx tools/measure/built.mts plan > sheets/3a/old.json`. It must print nothing.

## B. The change

8. Run `cp handover/mistral-new-town/step-3a/town.ts.txt src/sim/town.ts`.
9. Run `cp handover/mistral-new-town/step-3a/town1911.ts.txt src/sim/town1911.ts`.
10. Run `cp handover/mistral-new-town/step-3a/town1911.test.mjs.txt tests/town1911.test.mjs`.
11. Run `git apply handover/mistral-new-town/step-3a/terrain.patch`. It must print nothing. If it prints an error: STOP.
12. Read the four files. Write three sentences: where the town is chosen; which old roads are left out in 1911; what gives Thames Street its angle.

## C. The proof in numbers

13. Run `npx tsc --noEmit`. It must print nothing.
14. Run `npx tsx --test tests/town1911.test.mjs tests/townPlan.test.mjs tests/streetFrame.test.mjs tests/streetGround.test.mjs tests/circuitPlaces.test.mjs`. It must print `# pass 23` and `# fail 0`.
15. Run `npx tsx tools/trafficTrace/run.mjs`. The fingerprint must be the one of line 6, all 16 characters.
16. Run `npx vite build`. It must print a line beginning with `✓ built in`; warnings after it are normal.
17. Run `TOWN=now TOWNVIEWS_OUT=sheets/3a/now npx tsx tools/visual/townviews.mjs`. It must print the same ten lines as line 5.
18. Run `TOWN=1911 TOWNVIEWS_OUT=sheets/3a/new npx tsx tools/visual/townviews.mjs`. It must print ten lines and no `PAGE ERRORS`.
19. Run `OAMARU_TOWN=1911 npx tsx tools/measure/built.mts plan > sheets/3a/new.json`. It must print nothing.

## D. The sheets

20. The town of now has not changed. The line must end in `PASS`:
    ```bash
    .vibe/env python3 tools/measure/check_sheet.py views --same --before sheets/3a/before/*.jpg --after sheets/3a/now/*.jpg --title "Step 3a: the town of now has not changed" --ref none --out sheets/3a/1-same.jpg
    ```
21. The streets lie where the plan has them. The line must end in `PASS`:
    ```bash
    .vibe/env python3 tools/measure/check_sheet.py plan sheets/3a/new.json --before sheets/3a/old.json --expect thames,tees,itchen-east,tyne,harbour,wharfe,steward,medway,wear,coquet,severn --title "Step 3a: the streets of 1911" --ref "REF-030 to REF-033, plan of March 1911" --guess "Streets whose width the plan does not give are 10 m wide" --open "Itchen Street west of Tees Street and Wansbeck Street are missing: step 3b" --open "All buildings still stand in their old places: step 3d" --out sheets/3a/2-plan.jpg
    ```
22. How it looks. The line must end in `For the eye: nothing is measured on this sheet`:
    ```bash
    .vibe/env python3 tools/measure/check_sheet.py views --before sheets/3a/before/corner-north.jpg sheets/3a/before/crossing-north.jpg sheets/3a/before/above-corner.jpg --after sheets/3a/new/corner-north.jpg sheets/3a/new/crossing-north.jpg sheets/3a/new/above-corner.jpg --photo docs/history/buildings/oamaru-street-plan-4-1911-waitaki-148785.png --title "Step 3a: the streets of 1911 in the game, unfinished" --ref "plan of March 1911, sheet 4" --open "Ground, railway, creek and buildings follow in steps 3b to 3d" --out sheets/3a/3-views.jpg
    ```
23. Open the three sheets. Write for each what you see, in one sentence.
24. Stop the preview server you started in line 4.

## E. The record and the branch

25. In `AGENTS.md`, under `src/sim/`, directly before the line that begins with ``  - `roadIslands.ts` ``, add this line:
    ```
      - `town.ts` & `town1911.ts` (C-236): which town is shown, decided once (`?town=1911`, for tools `OAMARU_TOWN=1911`), and the roads, footpaths and circuit of 1911 made from `townPlan.ts`. The town of now stays the default until the change-over (`plans/town-layout/PLAN.md`). Pictures: `tools/visual/townviews.mjs`.
    ```
26. Read `changes/README.md`. Write `changes/C-236-streets-of-1911.md` in its form: two sentences on what changed, one on what is still missing, and the last line `Measured: no reference, streets compared with the plan of March 1911 (REF-030 to REF-033) by tools/measure/check_sheet.py`.
27. Run `.vibe/env npx tsx --test tests/changelog.test.mjs tests/standards.test.mjs`. It must print `# fail 0`.
28. Run `git add src/sim/town.ts src/sim/town1911.ts src/sim/terrain.ts tests/town1911.test.mjs AGENTS.md changes/C-236-streets-of-1911.md && git status --short`. Exactly these six files may be listed.
29. Run `git commit -m "Town of 1911 behind a switch: its streets (C-236, step 3a)"`.
30. Run `git push -u origin mistral/town-3a`. It must name the new branch. Do not open a pull request, even if the message offers a link.
31. Fill in the report form of `RULES.md` as `sheets/3a/report.md` and show it. You are finished. Do not begin 3b.
