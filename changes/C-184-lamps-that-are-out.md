2026-12-26 Lamps that are out cost the graphics card nothing
the shader asks `directLight.visible` before it works out a lamp: new `src/sim/render/unlitLamps.ts`, imported by `OamaruViewport.tsx`; held by `tests/unlitLamps.test.mjs`. By day about a third off the graphics time on an M1; not one pixel differs.
