# 2026-12-24 thread I: U-062, the cart horses in harness (cloud channel thread, Gilles's plan usage, on his message of 13:58 NZ)

- Start: main b385a51, later with the carts branch (C-140) merged in. No npm registry and no WebGL here: gait and harness were worked out as numbers with a small local rasteriser, everything else on GitHub CI. PR #82 https://github.com/nemonominem/Oamaru_Ford_T/pull/82, goes to main with train B.
- Built: every horse in a cart is the generated horse in its own coat with bridle, blinkers, collar and hames, cart saddle, breeching, chains to the shafts and reins to the driver. Three modules: `horseGait.ts` (hooves and legs), `horseHarness.ts` (one table of the harness), `harnessedHorse.ts` (both on the model). `docs/TECHNICAL.md` section 4.2.
- Why it trots: the carts travel at 2.45 to 3.1 m/s. A walk at that speed needs 2.6 strides a second. It walks below 1.6 m/s.
- Tests on the shipped model: planted hooves within 4 mm at cart speeds, in turns, at 8 frames a second and when shoved.
- A separate reviewer without the author's conclusions found that a parked horse shoved by a crash sank up to 3 m into the road: fixed (the body drops 9 cm at most and the hooves left behind step after it), with a test. Also fixed from that review: thin reins, blinkers, load time from about 0.64 s to 0.3 s, a test name that claimed too much.
- Lesson for the drawing budget: each skinned figure costs one bone texture. All cart horses now hang on one THREE.Skeleton, so the stable costs one. Colour and shading sit on the corners of these meshes, so joining triangles shows sooner than a moved outline: skinned shapes use half the error allowed for round parts.
- Two mesh simplifiers now exist: `render/coarserSkin.ts` (this) and `render/meshSimplify.ts` (C-145). Same method, different needs; one should go.
- Not done: loose horses and Barnaby keep their old legs. The hoof weights are corrected at load; the proper place is the Blender builder.
- Harness pattern: general British and colonial practice, not traced from an Oamaru photograph.
- Not checked: the Mac (check 4f in the plan).
- Drawing cost with the new carts and horses in (commit daad2b9): Thames Street 09:00 198,130 triangles and 2,748 calls (182,556 and 3,020 before), harbour 140,764 and 1,247 (111,544 and 1,344 before); textures unchanged, 54 shader programs (52 before). Picture check: 97 changed pixels at most (limit 115), 20 in one block (limit 20, so no margin left).
- Handed in for train B as 28dfee1, with the carts branch at aa4d3f0 inside.
