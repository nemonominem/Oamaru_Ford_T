# E. Scene content and what it costs to draw

Engine review, part E: main at 300474e, 24 Dec 2026, read-only. Nothing was run; counts come from the code and the GLB headers. Claims are marked READ (seen in code), DOC (stated in a doc) or INFERRED (arithmetic from the code). Every estimate of calls saved is INFERRED and needs `renderBreakdown()` to confirm.

## 1. How it works now

- **Start, synchronous, before the first frame** (READ `OamaruViewport.tsx:762-775`): textures, then `buildOamaruWorld()`, `buildOamaruTraffic()`, `buildFordModelT()`, passengers.
- **World** (READ `oamaruWorld.ts:144-4821`): one function, one section per kind, each closed by `tagKind()`. Map-wide repeated things are `InstancedMesh` (lamps 4373-4378, poles 4614, trees 4522, grass 4804), cut into 80 m tiles at the end (4821). The ground is tiled (302). Everything else is one `THREE.Mesh` per part: 266 creation sites, most inside loops.
- **Buildings**: 36 specs (2502) go through `buildHistoricalFacade()` (2936-3931). Only the C-122 veranda shopfronts merge by material (`render/shopfronts.ts:234-249`).
- **Figures and animals** (READ `characterModels.ts:118`): `createCharacterPool()` builds code-made pivot rigs, one mesh per body part, shared materials. Three separate pools exist (`oamaruTraffic.ts:672`, `modelTGeometry.ts:956`, `passengers.ts:904`), so 4 canvas textures and 48 materials are made three times.
- **GLB models** (READ `assetModels.ts:83-137`): one fetch per id, lazy and in parallel, the primitive version shown until it arrives. 11 files, 3.2 MB, are loaded; 7 files, 0.8 MB, are not referenced by any builder. Copies share geometry and material (`SkeletonUtils.clone`, `skinnedFigure.ts:158`).
- **Posed per frame**: pivot rotations for all 185 spectators (`oamaruTraffic.ts:4143-4190`) and 31 walkers (4356); `AnimationMixer` for 3 loose horses (4572) and for the lady, schoolboy and sheep only while visible (`passengers.ts:1297-1298`); arm IK for the driver (`driverRig.ts`, no mixer).
- **Left out** (READ `drawBudget.ts:333-420`): the 45 m and 100 m tiers act on plain meshes under `traffic.group` only.

## 2. Faults, ranked by draw calls

**F1. Street figures are 45 draw calls each. About 1,350 of Thames Street's 3,020 calls.**
- READ `characterModels.ts:367-907`: a gentleman is 45 meshes (head 12, hat 3, torso 6, legs 10, arms 14), plus a transparent foot disc (`oamaruTraffic.ts:685-700`). 13 parts cast shadow (372, 645, 652, 744, 755, 807, 816, 906), so a figure inside the 56 m shadow box (`OamaruViewport.tsx:749`) costs about 59 calls.
- READ: about 230 such figures exist: 85 in blockade crowds, 100 in 20 pavement clusters, 31 walkers, plus drivers, band, constables.
- INFERRED: about 10,600 meshes, close to half of the 23,550 meshes DOC'd in ISSUES C-117.
- No skinned GLB person stands in a street.

**F2. "Side-street blockades" (783 calls Thames, 595 harbour) are mostly people and horses.**
- READ `oamaruTraffic.ts:1265-1479`: each of the 14 blockades (`terrain.ts:58-72`) is a crowd of `spectatorCount + 3` pivot figures (1400-1404), a parked dray, and two wings.
- A parked dray is 78 meshes: horse 54 (`characterModels.ts:1454-1630`), cart 24 (`oamaruTraffic.ts:899-987`).
- The wings are 10 meshes each and are `visible = false` in Pre-Race (1487-1488), so they are in neither pass. The crowds and drays are drawn in every mode.
- INFERRED: about 70% of this kind's calls are figures, the rest drays.

**F3. Buildings: 860 calls for 15,372 triangles, 18 triangles a call.**
- READ: per window 7 meshes (`oamaruWorld.ts:3417-3436`), per column 4 (3330-3350), one mesh per dentil (3165-3171) and per quoin (3226-3231).
- INFERRED from the 36 specs: 143 to 217 meshes a building, about 5,850 in all, in about 22 materials a building. About 12 parts a building cast shadow.

**F4. Player's car: 206 calls.**
- READ `modelTGeometry.ts:222-953`: about 140 separate rigid meshes on the chassis, of which about 100 never move.
- Each wheel is 10 meshes (tyre, rim, 6 spokes, hub, cap; 917-953): 40 calls.
- The driver GLB has 11 primitives in 11 materials, split further for the head (`driverRig.ts:188-249`), cast and receive: about 26 calls.
- C-131 merged only the fittings (`modelTFittings.ts:109-114`).

**F5. Harbour: 205 calls.** READ `oamaruWorld.ts:1741-2150`: the moored steamer is about 150 still meshes (36 porthole parts, 22 stanchions, 12 cabin windows, 13 fenders) in about 12 materials.

**F6. Roads and footpaths: 94 calls on Thames.** READ `oamaruWorld.ts:354, 530, 601, 643, 663, 714-724`: one mesh per ribbon segment, footpath top, kerb run and pothole layer, in about 10 materials.

**F7. Every object recomputes its matrix every frame.** READ: no `matrixAutoUpdate = false` anywhere in `src`. INFERRED: about 23,550 meshes plus groups are composed, multiplied and culled twice (main and shadow) each frame. This includes rigs that are hidden but still in the tree: the 5 spare rigs on the car (`modelTGeometry.ts:957-979`) and every primitive rig replaced by a GLB (`skinnedFigure.ts:169-176`).

**F8. Geometry is not shared between copies.** READ: each horse makes about 38 geometries of its own (`characterModels.ts:1454-1599`), each figure 6 to 10 for hat and dress (419-725), each building its own boxes. INFERRED: about 2,500 duplicate small geometries, and a tier-shape cache miss for each (`drawBudget.ts:343`).

**F9. Smaller.**
- No distance or visibility gate on animation (`oamaruTraffic.ts:4143`, 4572).
- All 18 GLBs export every material double-sided (GLB headers).
- `recolourCoat` clones the 9,000-triangle horse geometry for each horse (`skinnedFigure.ts:125`).
- Skinned meshes get no tier (`drawBudget.ts:357`).
- Pivot figures never receive shadow (no `receiveShadow` in `characterModels.ts`); GLB figures do (`assetModels.ts:99-100`).
- 10 street point lights and 2 headlamp spots stay in every lit shader at intensity 0 by day (`oamaruWorld.ts:4456-4475, 5012-5015`).
- About 40 sign textures of 1,024 x 256, one per building (`textures.ts:1072`, `oamaruWorld.ts:3800`): INFERRED 55 MB of about 105 MB of canvas textures.
- Foliage cards are `transparent`, `alphaTest` and double-sided (4496-4504); all card matrices are rewritten each frame (4836-4848).
- No texture is regenerated at runtime (READ).

**PR 86 models** (READ, GLB headers): `street-worker`, `street-townswoman`, `street-gentleman`: 2,950 triangles each, 153-159 KB; `-lod1` 850 triangles, 84-88 KB. One primitive, one material, no texture (vertex colours), 20 joints, clips idle, sit, walk. Not mounted (`assetModels.ts:51-59`).

## 3. Proposed changes, by calls saved per unit of risk

Proof for each: its `renderBreakdown()` kind before and after, and the `refshots` pixel check still passing. Triangles do not change.

| # | Change | Thames 09:00 | Harbour 17:00 | Size | Risk to the look | Must not break |
|---|---|---|---|---|---|---|
| P1 | Buildings: after the C-116 material swap, merge each building's still parts by material, split into casting and not casting | 860 -> about 150 (6 buildings in view x about 22 materials + about 4 shadow) | 34 -> about 10 | M | None: same vertices, normals, UVs | Clock hands, unique sign, mural and poster meshes, shared emissive window materials at night, `footprintAudit` rays into `entry.group` (`OamaruViewport.tsx:2616`), `userData.subject` |
| P2 | Car: merge the still chassis parts by material (about 100 meshes -> about 14); each wheel -> 3 meshes | 206 -> about 86 | same | S-M | None | Highlight materials on levers, pedals, handbrake; mud tint on mudguards; top up and down sets; first-person hiding; `wsGlass`; crank, fan, needle |
| P3 | Steamer and wharf fittings: merge by material | 3 -> 3 | 205 -> about 25 | S | None | Smoke sprites, mooring rope instances, navigation lamps, `MOORED_STEAMER_SPEC` collider |
| P4 | Roads and footpaths: merge by material per 80 m tile | 94 -> about 20 | 3 -> 3 | S | None | `walkableMeshes` list (`oamaruWorld.ts:359, 606`), pothole and puddle draw order |
| P5 | Figures and horses: one mesh per figure, rigidly skinned to the pivots it already has (the pivots become the bones, so the animation code is untouched); vertex colours, 2 materials; parts ordered by size so a tier is a draw range; one instanced mesh for all foot discs | people 808 -> about 70; blockades 783 -> about 110 | people 208 -> about 20; blockades 595 -> about 50 | L | Medium: brass and tweed bump become per-vertex; tiers must be rebuilt for skinned meshes | The 45 m and 100 m pixel check incl. the 150 m run; `visible` toggles; knock and stumble poses; piper, constable, keeper special parts |
| P5a | Smaller first step: merge each pivot's parts by material, small parts as one "detail" mesh per pivot for the tiers | 45 -> about 18 a figure: about -800 | about -450 | M | None | Tier rule read before merging (merged eyes exceed the 3 cm radius) |
| P6 | `matrixAutoUpdate = false` on the still world after build; remove replaced primitive rigs from the tree | 0 calls; CPU only | same | S | None | Clock hands, flags, doors, anything moved later |
| P7 | Skip pose and mixer updates beyond about 60 m or off screen | 0 calls; CPU only | same | S | None | Knock recovery when the car returns |
| P8 | Driver GLBs rebuilt to 2 materials (the PLAN section 5 rule) | about -20 | about -20 | S, needs Blender | None | Head hiding in first person, glove colour |

Arithmetic for the two views after P1-P5: Thames 3,020 - 710 - 120 - 74 - 1,410 = about 700. Harbour 1,344 - 24 - 120 - 180 - 730 = about 290. With P5a in place of P5: about 1,300 and 570. OVERHAUL.md's ceiling after C-117 is 900.

Limits that stay: moving parts (wheels, pedals, levers), about 5 unique textures a building, transparent panes, one skinned call a figure in each pass.

Not proposed: the PR 86 models as the crowd. One call a figure, but it changes how people look, covers 3 of 9 styles and adds a mixer each (DOC: 0.026 ms). A look decision, not a budget fix.

## 4. Where code and docs disagree

1. `docs/TECHNICAL.md` section 4: "World builders never construct a material". READ: 116 material constructors in `oamaruWorld.ts` (test ceiling 114, `tests/visualOverhaul.test.mjs:17`), 50 in `oamaruTraffic.ts`, 48 in `characterModels.ts`.
2. Section 4.1: "far figures about 1,300" calls. Its own table gives people 808. The figure is only reached by counting the blockade crowds, which the table files under another kind.
3. Section 4.1: tiers cover "everything under `traffic.group`". READ `drawBudget.ts:357-358`: skinned, instanced and multi-material meshes are skipped; waiting passengers are outside that group (`OamaruViewport.tsx:773, 781`).
4. `plans/visuals/OVERHAUL.md` and ISSUES C-117: ceiling 900 calls. `tools/visual/budget-baseline.json`: limit 3,400. TECHNICAL section 4.1 does not mention C-117.
5. `tools/assets/PLAN.md` section 5: driver "up to 10" materials, file has 11; large animal at most 7,000 triangles, horse 9,000 and sheep 8,000; "LOD1 at 25 m" for large animals, no such file. Section 6: driver 4,452 triangles and 24 bones, file 5,132 and 20; "animation updated only within about 40 m and on screen", not in code.
6. `assetModels.ts:7-9`: "geometry and materials are shared between copies". Not for recoloured horses (`skinnedFigure.ts:125`).

## 5. Only on the owner's Mac

1. `?fps=1` at Thames St 09:00, Harbour St 17:00 and the Race start: p50 and p95 frame time, before and after each of P1-P5.
2. What bounds the frame: halve the window size. If the frame time barely moves, it is calls and scene size (P1-P7); if it drops, it is pixels (12 lights, 2,048 PCF shadow).
3. A 10 s browser performance recording on Thames Street: share of `updateMatrixWorld`, `projectObject` and the draw loop (sizes F7).
4. Start-up: time to first frame, with marks around the three builders (`OamaruViewport.tsx:762-775`), and the hitch when the 11 GLBs arrive.
5. `renderer.info.memory` (geometries, textures) and `renderer.info.programs.length` in the real game.
6. The look of a merged figure (P5) at 3-5 m beside today's: tweed, brass buttons, hat edges, shadow.
