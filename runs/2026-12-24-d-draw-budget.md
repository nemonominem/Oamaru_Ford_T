# 2026-12-24 thread D: C-139, room in the drawing budget (cloud channel thread, Gilles's plan usage, on his ask of 10:33 NZ)

- Start: main e0cf055; main 6092e67 (Rapier, PR #74) brought in before the merge. No npm registry, no browser and no artifact downloads here: GitHub CI measured everything, numbers and pictures read from its log.
- PR #76 https://github.com/nemonominem/Oamaru_Ford_T/pull/76 MERGED 13:49 NZ (b385a51).
- Measured first: `__oamaruQa.renderBreakdown()` charges every draw call to a kind of object; its total equals the renderer's own. Thames St 09:00: 391,142 triangles, 3,499 calls, of it 134,400 ground (one piece, always drawn whole), 68,700 at the side-street barriers (mostly people 100-200 m away), 37,700 fences and wires.
- Now: Thames St 182,556 triangles, 3,020 calls; Harbour St 111,544 (from 289,828), calls unchanged. Full table: main, docs/TECHNICAL.md §4.1.
- How: `src/sim/render/drawBudget.ts`. Ground and map-wide sets in tiles; far figures, animals and carts leave out parts too small to see, from 45 m and 100 m.
- Does it show? Each view drawn twice in the same frame, as the game does and with nothing left out: at most 32 of 576,000 pixels differ. Driving in 150 m towards the Thames St barriers (3 m steps, about 330 tier changes): at most 56 pixels, 13 in any 16 x 16 block (last run; runs differ by a few pixels, so the 50 and 12 in TECHNICAL.md §4.1 are an earlier run). CI fails above 115 and 20. The worst spot looks the same enlarged four times. Pictures: project folder thames-budget-2026-12-24/.
- Heights: car, Rapier and traffic use `getRenderedGroundHeight()`, never the drawn ground. The tiles share the old vertices, so no seams.
- Limits in CI: 235,000 triangles and 3,400 calls on Thames St, 160,000 and 1,550 at the harbour. That is about 50,000 triangles of room a view.
- A separate reviewer with only the code found five things, all fixed: the recording camera used the main camera's distances; the picture check could have missed a whole missing person; it did not test the tiles; an actor just moved across town was judged from its old place; distance bands of repeated things.
- Next if draw calls run short: building parts (860 calls for 15,372 triangles on Thames St) merged by material. Not started: the car-intrusion audit reads those parts one by one and has to keep doing so.
- Not checked: frame rate on the Mac, and the real drive towards a barrier.
