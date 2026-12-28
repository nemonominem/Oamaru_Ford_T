# The steps after 3a

**Mistral: do not start any of these.** Each gets its own recipe in the form of `02-step-3a.md` when the step before it is merged, because it rests on that step's real numbers. What each contains is in `plans/town-layout/PLAN.md`; here is only how it will be cut and proved.

| Step | Slices, each a branch of its own | Proof in numbers |
|---|---|---|
| 3a-2 true scale | the slices are in the plan; research and plots by Claude, streets and buildings perhaps by Mistral | `plan` sheet with all 13 streets within 1 m, no departure used |
| 3b ground | 1. world edge and ground mesh north; 2. level ground for the town; 3. far ground and fence joined | no step in the road over 2 cm, sampled every metre; no hole at the edge |
| 3c railway, creek | 1. the track and its crossing; 2. creek channel and road bridge; 3. water, trestle, plants | track and creek within 1 m of the plan; bridge deck level with the road within 2 cm; bed below the water everywhere |
| 3d buildings | 1. turned buildings (`yaw`) with their crash boxes; 2. post office and Government offices; 3. banks and hotel; 4. the other measured fronts; 5. lamps, poles, trees | `plan` sheet for each building; `front` sheet for each measured front, unchanged in share |
| 3e plain buildings | 1. east side; 2. west side; 3. cost | `plan` sheet; triangles and draw calls under `tools/visual/budget-baseline.json` |
| 3f circuit | 1. the lap; 2. everybody who drives it; 3. small map | the lap's length; traffic trace without a stuck vehicle |
| 3g words | only after Gilles has said yes to the lines in the plan | |

**Before any recipe for a front (3d and later): the `front` sheet must measure what is drawn.** Found on the trial's Star and Garter sheet, 28 December 2026: it said PASS although the name is drawn about 3.1 m wide and the photograph has 3.96 m. The tool compares the game's table with the record and never looks at the drawing, and 2 % of a front 32.8 m wide lets 66 cm through. To do, by Claude, not by Mistral:

1. Read the size of each part from the drawn stone and letters, not from the table.
2. Limits in centimetres for each part, by its size.
3. A list on each sheet of lamps, urns, crests and other ornament: there, missing or different.
4. Then mend the hotel: the name's width, the lamp, the reveals of the right windows, urns and crests, and the measure of `upper middle window`, whose red box lies right of the real window.

Until then a PASS on a `front` sheet proves the table only.

Hard for any model, so split off for Claude unless 3b and 3c went well: slice 3d.1, because drawing, crash box, doors and signs must all turn alike, and all of 3f, because the way up and the way back share one street and the code that finds a place on the circuit can take one for the other.

The change-over, when the new town becomes the one everybody plays, is not Mistral's.
