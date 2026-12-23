# C-136 (POV 4): what was measured before planning the bake, 23 Dec 2026

Question: can the harbour wagons hold baked shading, in which form, and what could Cycles add? The plan that uses these numbers is `docs/TECHNICAL.md` §6.2 on main.

Not Blender: `bpy` could not be installed in this session (PyPI blocked). `raycast.c` is a small ray-caster that reads the three committed wagon GLBs (main 39cd186) in their rest pose, wheels as modelled.

**Quantity.** Light received from a uniform white dome plus a flat ground of reflectance 0.16, divided by what an open face with the same tilt receives. 1 = unshaded. "One bounce" = a ray that meets the ground carries on from there, a ray that meets the wagon counts as dark. "All bounces" = up to six, with each triangle's own colour.

| File | What it gives |
|---|---|
| `measure.py` + `out-measure.txt` | mean and spread, error of storing the shading at the vertices (today's mesh, edges cut to 0.25 m), one bounce against all bounces by material |
| `adaptive.py` + `out-adaptive-texel.txt` | triangles needed when only the badly shaded triangles are split; share of triangles that are never visible (13-21%); error at 3 and 4 cm a texel |
| `onscreen.py` + `out-onscreen.txt` | share of the wagon's pixels that darken, seen from 12 m, at 12:00 and 18:00 on 14 Feb |

Run: `gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o raycast.so raycast.c -lm`, then `OAMARU_MAIN=<main checkout> python3 measure.py wool`, from this folder. About 20-60 s each on 4 cores.

**Limits.**
- 256 rays a point, so each value carries about 0.03 of noise; the "noise" lines in the output reuse the same random seed and say nothing.
- `onscreen.py` counts only the hemisphere light as ambient. The environment map adds more ambient light, so the real effect should be larger; its strength was not measured. No tone mapping.
- The rope figure (0.59 to 0.91) is not reliable: the rope is 12 mm thick, close to the ray offset. It covers very little area and is not used.
- "Never visible" is judged from eight points a triangle: a hint that the meshes could be lighter, not a list of faces to delete.
- An earlier run without the ground correction gave a darker result, because every vertical face lost half its light. That is why the plan divides by the open-face value.
