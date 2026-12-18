# Generated models (Blender, headless)

Pipeline started December 2026 (ISSUES.md C-095). What to build next, budgets and who may edit what:
[PLAN.md](PLAN.md).

| Asset | Builder | In the game |
|---|---|---|
| `wheelbarrow-1914` | `wheelbarrow` | Cape Wanbrow, via `mountModel` |
| `driver-farmer-1914`, `driver-mechanic-1914` | `figure` (skinned, clips idle/walk/sit) | the driver and Arthur, posed by `src/sim/driverRig.ts` (U-035) |
| `animal-cat-1914` | `quadruped` (skinned, clips idle/walk/sit) | not yet mounted (spike) |

## Data path

```
tools/assets/specs/<id>.json      what the model is: dimensions, period notes, materials, budgets
        │
tools/assets/build.py             reads every spec, runs tools/assets/builders/<builder>.py in Blender (bpy)
        │
public/models/<id>.glb            one or more named mesh nodes, one primitive per material, optional vertex
                                  colours, no textures; skinned assets add one armature and glTF clips
tools/assets/manifest.json        triangles, bytes, sha256, bounds, nodes, bones, clips (written by build.py)
        │
src/sim/assetModels.ts            MODEL_FILES table; mountModel() for static props (shows the primitive
                                  fallback at once, swaps in the GLB, keeps the fallback if it cannot load);
                                  loadModel() for skinned figures (scene + clips)
src/sim/driverRig.ts              the skinned driver: IK arms on the wheel's grip points, feet on the pedals
tests/assets.test.mjs             CI check, no Blender needed: GLB matches manifest hash, within budget,
                                  origin on the ground, listed in MODEL_FILES, 8 MB total
tests/driverRig.test.mjs          hands within 5 mm of the rim and the figure inside the tub across full lock
```

## Rules

Driver hands (U-057): `figure.gripBarRadius` in the driver specs must equal `GRIP_BAR_RADIUS` in
`src/sim/steeringWheel.ts` (the rim section plus a glove); `tests/driverRig.test.mjs` checks it. Change the wheel
there, then the spec, then rebuild.

Skinned assets: bone names use `_L` / `_R` (Three.js strips dots from node names). A builder that writes
several meshes names each node, so the game can show or hide parts (the driver's body is hidden in the cockpit
view, his arms stay). Each material is a separate draw call: crowd figures keep to two (PLAN.md section 5).

- **Never edit a GLB by hand or in AI Studio.** Change the spec (or the builder), rebuild, commit spec + GLB +
  manifest together. The test fails if the GLB and manifest disagree.
- **Game units and axes:** metres, +Y up, +Z forward, origin on the ground. Builders work in game coordinates;
  `common.Assembly` converts to Blender's Z-up once and the exporter converts back.
- **Everything derives from the spec's numbers**, so parts stay joined when a dimension changes (the tray sits on
  the shafts, the shafts on the axle brackets and legs).
- **Budgets** (`budget.maxTriangles`, `budget.maxBytes`) are enforced by `build.py` and by the test.
- **Period facts** follow HISTORY.md: a spec's `period.status` says whether its details are checked against a
  source. A generic type is fine; a named maker or a dated detail needs a source.
- Keep the primitive version in the game code as the fallback until the GLB path has been verified on the
  published game.

## Build

```
python3 -m venv .venv-assets && .venv-assets/bin/pip install -r tools/assets/requirements.txt   # bpy, ~1 GB
.venv-assets/bin/python tools/assets/build.py                 # all specs
.venv-assets/bin/python tools/assets/build.py wheelbarrow-1914 --preview   # one spec + PNG previews
```

`bpy` 5.3.1 needs Python 3.13. The build is deterministic (same spec gives the same GLB hash) and takes about
3 s per asset; `--preview` adds two Cycles CPU renders in `tools/assets/previews/` (not committed).
Gemini in AI Studio cannot run Blender: it can edit a spec, and the cloud pass rebuilds and commits the GLB.

## Adding an asset

1. Write `specs/<id>.json` (copy the closest existing spec) and, only if no builder fits, `builders/<builder>.py`
   with `build(spec)` returning an `Assembly` (one mesh) or a list of Blender objects (an armature and the
   meshes it skins). People use `figure`, four-legged animals `quadruped`.
2. Run the build with `--preview` and look at the previews.
3. Add `'<id>': 'models/<id>.glb'` to `MODEL_FILES` in `src/sim/assetModels.ts` and call `mountModel(group, '<id>', fallback)`
   where the primitive version is built today.
4. Add or reuse a QA scenario that reaches the spot (`src/qa/scenarios/index.ts`) and take before/after shots.
