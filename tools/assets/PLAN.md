# Blender asset rollout: plan, rules and budgets

Owner: Claude (daily pass). Started 14 Dec 2026 on Gilles's "go full speed on using Blender. Car, people,
animals, etc." This file is the contract for every model that moves from inline Three.js primitives to a
Blender-built GLB. README.md says how to build; this file says what to build, in which order, and to what limits.

## 1. Pipeline (data flow)

```
specs/<id>.json ──► builders/<builder>.py ──► build.py (Blender bpy, headless)
   numbers, palette,     geometry from the       ├─► public/models/<id>.glb      (glTF binary, skins + clips)
   provenance, budget    spec's numbers only     ├─► manifest.json               (tris, bytes, sha256, bounds,
                                                 │                                 nodes, bones, animations)
                                                 └─► previews/<id>.png           (local only, not committed)
public/models/<id>.glb ──► src/sim/assetModels.ts  loadModel(id) / mountModel(id, parent, fallback)
                       ──► game code               static prop: mountModel; skinned figure: loadModel +
                                                   SkeletonUtils.clone + AnimationMixer, or a rig module
                                                   (driverRig.ts) that poses bones with IK
tests/assets.test.mjs   every spec has a GLB that matches the manifest, is within budget, is listed in
                        MODEL_FILES, sits on the ground when the spec says so; skinned primitives are indexed
tests/driverRig.test.mjs  the driver's grip bones stay on the rim across full lock and the figure stays in the tub
```

Composition rules:

- **One source of truth per number.** A dimension lives in the spec (or is derived from one in the builder).
  Joints, parts and attachment points are computed from it, so changing a height or a wheel size keeps parts
  joined. Never place a part by a hand-tuned absolute coordinate that duplicates another number.
- **Game code owns behaviour, the GLB owns shape.** Physics, colliders, camera anchors and pivots stay in the
  game. A GLB provides named nodes (and bones) that the game mounts into its existing pivots, so swapping a
  model never moves a collider or the camera.
- **Primitive fallback stays** until the GLB path is verified on the published game. The game hides the
  primitive (`userData.replacedBySkinned` for figures) rather than deleting it, and audits skip hidden parts.
- **Never edit a GLB by hand, in AI Studio or in Blender's UI.** Change the spec or the builder, rebuild,
  commit spec + GLB + manifest in one commit.
- **No baked shading in a GLB yet.** The trial (POV 4, C-136: harbour wagons, ray-cast against Cycles) is planned in
  `docs/TECHNICAL.md` §6.2, with its data path and rules. Do not add a bake to a spec outside it before Gilles's go.
- **Deterministic:** builders draw randomness only from `Assembly.rng` seeded by `spec.seed`. Rebuilding
  without changes gives a byte-identical GLB (checked 14 Dec: cat and farmer driver, same sha256).

## 2. Ranking

Score = how often the player sees it up close × how wrong it looks now × (1 / effort). Ranked 14 Dec from the
code (`modelTGeometry.ts`, `characterModels.ts`, `oamaruTraffic.ts`, `passengers.ts`, `oamaruWorld.ts`) and
the 13 Dec playtest complaints.

| # | Model | Where now | Seen | Looks wrong | Effort | Status |
|---|---|---|---|---|---|---|
| 1 | Driver (farmer) and Arthur, hands on the wheel (U-035) | `buildKiwiFarmerDriver` | every second, cockpit | yes, long-running complaint | L | done 14 Dec: `figure` builder + `driverRig.ts` IK |
| 2 | Player Model T: wheels, lamps, radiator, body tub, fenders, top, dashboard and wheel | `modelTGeometry.ts` | every second | boxy body and top, flat lamps | XL, 3 parts | next, see 3.1 |
| 3 | Passengers: lady, schoolboy, captain, mechanic (front seat) | `passengers.ts` + `buildArticulatedHuman` | cockpit side view | mitten hands, blocky | M each (outfits on `figure`) | after Model T part 1 |
| 4 | Baa-bara the sheep (U-047 legs) | `buildArticulatedSheep` | passenger seat | straight thin legs, no hock | M (`quadruped` + fleece) | after passengers |
| 5 | Street pedestrians | `buildArticulatedHuman` pool | always, 2-30 m | blocky | M + crowd work (section 5) | 26 Dec: `street-worker-1914`, `street-townswoman-1914`, `street-gentleman-1914` in the street on the bones of `src/sim/people/` (`streetBodies/`, `docs/TECHNICAL.md` §4.3); everybody else is built in code |
| 6 | Horses and drays, brewery dray | `buildArticulatedHorse` + dray boxes | often, 5-30 m | boxy horse legs | L | |
| 7 | Cat (U-019, U-047), collie, goat, goose | `buildCat`, `buildArticulatedCollie`, `buildGoose` | occasional | boxy | S-M each on `quadruped` | cat GLB built 14 Dec (spike), not mounted |
| 8 | Props: market barrow (U-026), kerb crate and barrel (U-044), balcony railings (U-008), wheelbarrow (done) | `oamaruTraffic.ts`, `oamaruWorld.ts` | at the kerb | plain boxes | S each | one per pass as filler |
| 9 | Rival touring cars | `createVintageCar` | race, 5-50 m | boxy | M once the Model T part library exists | |
| - | N.Z.R. railway overbridge (U-053, Gilles 14 Dec: "an arch cut at both ends") | `oamaruWorld.ts` ~3542 | race and Pre-Race, Thames and Severn Sts | yes | - | not a Blender item: no road overbridge existed in 1914 Oamaru (HISTORY.md H-017), so it is removed under U-053 / C-026 and replaced by the documented level crossing; a Blender crossing keeper's hut and gates may join this table with C-026 part 2 |
| 10 | Buildings and facades | `oamaruWorld.ts` | always | acceptable | very large | not planned: textured procedural facades stay; trims and ironwork may move later |

## 3. Next items in detail

### 3.1 Player Model T (three passes, each its own PR)

1. **Running gear:** artillery wheels (wooden spokes, felloes, clincher tyres, brass hub caps) as one
   parametric part used by the four wheels, the spare and later the drays and rival cars; brass head and side
   lamps; radiator shell and honeycomb. Mounted into the existing wheel pivots (spin and steer unchanged).
2. **Body:** touring tub with the curved rear, doors, scuttle, fenders and running boards, folding top and its
   irons. Must keep the seat-audit envelope (side walls x ±0.46 to 0.52, floor 0.50, seat back) so the
   occupant audit and `driverRig.test.mjs` still pass.
3. **Cockpit:** dashboard, coil box, steering column, quadrant levers and the wheel itself, built so the rim
   centreline stays the 0.19 m circle the driver's grip bones target (`RIM_RADIUS` in `driverRig.ts`). This part
   touches the driver/wheel files: Claude only.

Verification for each: jump-to-scene (`cockpit-hands`, `wanbrow-wheelbarrow`, chase and orbit), real keyboard
input, seat audit ok, before/after shots in `/mnt/project-files/blender-rollout-<date>/`.

### 3.2 Figures beyond the drivers

Superseded for everyone but the drivers by the organic route (README "Organic route", qa PENDING P-12,
Gilles 19 Dec): a generated base mesh per character, rigged by `builders/organic.py` on the figure skeleton
and clips. The lady passenger is the pilot (`passenger-lady-1914`); next the schoolboy, the captain and the
pedestrians. Animals follow with a quadruped variant (horse first). `figure.outfit` stays for the drivers.

### 3.3 Animals

`builders/quadruped.py` is one builder for every four-legged animal: proportions in the spec's `quadruped`
block, ears and tail as options. Next: a hock bend for the sheep and goat (two-joint hind legs are already in
the rig), a fleece shell for Baa-bara, a longer neck and mane for the horse.

19 Dec 2026 (P-12): the horse leaves this builder. `horse-draught-1914` comes from a generated mesh through
`builders/organic_quadruped.py` (README, Organic route) and replaces the two loose horses; harnessed dray
horses keep the primitive until a harness is fitted to the new mesh. Cats, geese, sheep and dogs follow the
same route, one per pass.

## 4. Shared parts, palette and provenance

- **Shape library (`builders/common.py`):** lathe, tube, sheet, ellipsoid, box, prism, ring, beam. Builders
  compose these; a new primitive goes here, not in a builder.
- **Part library (to grow with the Model T):** one module per reusable part under `builders/parts/`
  (artillery wheel, carriage lamp, brass fittings, cask, crate). A part is a function of numbers that returns
  pieces in an Assembly, so the Model T, rival cars, drays and the barrow share one wheel.
- **Palette:** named period finishes (`black enamel`, `brass`, `Oamaru stone`, `blue drill`, `tweed`,
  `oiled leather`) move into `specs/palette.json` with the Model T pass; a spec material may then say
  `"color": "@brass"`. Until then each spec carries its colours and the values match the game's existing
  materials.
- **Provenance:** every spec has a `period` block: `summary`, `status` (`generic`, `checked` or `sourced`),
  and `references`. A named maker, a dated detail or a specific livery needs `sourced` with a reference that
  HISTORY.md accepts. Generic types (a cat, a crate) are fine as `generic`.

## 5. Budgets

| Category | Max triangles (LOD0) | Max KB | Materials (draw calls) | LOD |
|---|---|---|---|---|
| Player Model T, all parts | 30,000 | 1,500 | up to 12 | none (always close) |
| Rival car | 8,000 | 400 | up to 6 | LOD1 at 25 m |
| Driver and passengers | 9,000 | 450 | up to 10 | none |
| Street pedestrian | 3,000 | 160 | 2 (cloth + skin; variety in vertex colours) | LOD1 ~900 tris at 20 m |
| Small animal (cat, goose, dog) | 3,000 | 160 | 3 | none |
| Large animal (horse, sheep) | 7,000 | 350 | 3 | LOD1 at 25 m |
| Prop | 3,000 | 150 | up to 6 | none |
| **All of public/models** | | **8,000** | | |

Budgets are per spec (`budget.maxTriangles`, `budget.maxBytes`) and enforced by `build.py` and by
`tests/assets.test.mjs`. The total is checked by the same test.

### 5.1 Frame-rate targets (C-096, agreed with Gilles 14 Dec)

| Target | Frame time | Where |
|---|---|---|
| 60 fps | 16.7 ms | Desktop and laptop with a graphics card (hardware WebGL) |
| 30 fps floor | 33.3 ms | Phones, tablets and weak machines |
| 24 fps | 41.7 ms | Recordings only (C-033), for the period film look; never for play |

- **Measured by** the frame-time readout: open the game with `?fps=1` for the overlay (works on the published
  game), or call `__oamaruQa.frameStats()` with `?qa=1`. It reports fps, the p50/p95/p99 frame interval, the p95
  time spent in our own frame work, and a verdict (`target`, `floor`, `below-floor`) on the p95 interval with
  10% allowance for display jitter. Pauses, a hidden tab and gaps over 5 s clear the window; slow frames count.
- **A model rollout pass** that adds figures or animals in numbers records the readout before and after on the
  Mac, in the same busy scene (Race start, Thames St), in its PR. A drop that moves the verdict down a step
  holds the PR.
- **Headless numbers do not count:** SwiftShader in CI renders 20-100 times slower than a GPU, so CI checks the
  readout's logic (`tests/frameStats.test.mjs`), not the frame rate.
- Handling does not depend on frame rate once C-092 (fixed-step DOM-free sim core) lands, so the floor is about
  smoothness, not about the car driving differently.

## 6. Feasibility results (14 Dec, headless Chromium, SwiftShader software GL)

- **Skinned person:** `driver-farmer-1914` 4,452 triangles, 208 KB, 24 bones, clips idle 3.0 s, walk 1.08 s,
  sit. Loads with GLTFLoader, clones with SkeletonUtils, plays in AnimationMixer.
- **Runtime IK:** two-bone arms and legs in `driverRig.ts`; grip bones on the rim within 5 mm from full left to
  full right lock (CI test); the lower hand slides past 75 degrees, as a driver's does, so the sleeve never
  crosses the body side.
- **Crowd cost:** AnimationMixer CPU 0.026 ms per figure per frame (50 figures 1.5 ms, 250 figures 6.5 ms).
  Draw calls are the real cost: 10 per figure with one material per garment, so 250 figures = 2,500 calls.
  Rule for pedestrians: 2 materials, animation updated only within ~40 m and on screen, LOD1 beyond 20 m.
  Render times under SwiftShader (23 ms at 50 figures, 517 ms at 250) are CPU rasterisation and say nothing
  about a real GPU; recheck on Gilles's Mac before the crowd pass.
- **Quadruped:** `animal-cat-1914` 1,164 triangles, 90 KB, 16 bones, clips idle, walk (lateral sequence), sit;
  3 materials, fur variation in vertex colours. Reads as a cat in the previews; the neck joint shows a step
  and the hind paws poke out when sitting, both to fix before it is mounted.

## 7. Who edits what

- **Gemini (AI Studio):** may change numbers and colours in `tools/assets/specs/*.json` only. Never a GLB,
  `build.py`, a builder, `assetModels.ts` or a rig module. Cannot rebuild (no Blender), so a spec change is
  rebuilt by the next Claude pass. Stays off every file an open Claude PR touches, and off the driver and wheel
  files: `src/sim/driverRig.ts`, the driver parts of `characterModels.ts` and `modelTGeometry.ts`,
  `builders/figure.py`, `specs/driver-*.json`.
- **Claude daily pass:** one item from section 2 per pass, in order, inside the pass budget; each item a PR
  with spec, GLB, manifest, test and shots. Auto-merge under the usual rules; a PR over ~600 lines or one that
  changes how the car or a character looks beyond its issue row waits for Gilles.
