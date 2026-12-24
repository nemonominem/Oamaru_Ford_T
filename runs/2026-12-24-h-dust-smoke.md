# 2026-12-24 thread H: C-120 road dust, C-113 chimney smoke (cloud channel thread, on Gilles's "Keep going on the game", 13:13 NZ)

- Start: main 6092e67. No npm registry and no WebGL here: GitHub CI was the runner, pictures read from its log.
- PR #80 https://github.com/nemonominem/Oamaru_Ford_T/pull/80 MERGED 18:05 NZ (101605c, inside the evening train PR #93).
- Built: one kind of soft puff for both (`src/sim/render/puffPool.ts`, `puffMesh.ts`), one wind (`wind.ts`), rules in tables (`surfaceTable.ts` for dust, `chimneySmoke.ts` for fires), plugged in by `airborne.ts`. The old 48-point dust pool is gone. `oamaruTraffic.ts` not touched: the dust reads its obstacle list.
- Built ahead of C-119 (lighting table) and C-057 part 1 (town rhythm): they plug in at `puffLight()` and `fireLevel()`.
- Not built: gigs (the traffic has none), water carts and sweepers (C-063), weekday differences (cold offices on Sunday, C-057).
- Cost: one draw call more than before (two for dust and smoke, the old dust had one), at most 1,024 triangles, one shader program, one 64 px texture. The view rule takes about 0.3 ms of CPU a frame here with a full street.
- A separate reviewer with only the code found: the view rule covered only the middle of the windscreen (a car in the next lane could hide up to 87% there), smoke ignored the game's height fog, chimneys had no smoke for up to 8 s after a turn, and one smoke test could not fail. All fixed before the merge, each with a test except the fog.
- Not checked: the published build, frame rate on the Mac, phones.
- Pictures: project folder dust-smoke-2026-12-24/.
