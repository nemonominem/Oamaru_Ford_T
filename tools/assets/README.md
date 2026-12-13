# Generated models (Blender, headless)

Trial pipeline, December 2026 (ISSUES.md C-095). One asset so far: the Cape Wanbrow wheelbarrow.

## Data path

```
tools/assets/specs/<id>.json      what the model is: dimensions, period notes, materials, budgets
        │
tools/assets/build.py             reads every spec, runs tools/assets/builders/<builder>.py in Blender (bpy)
        │
public/models/<id>.glb            one mesh, one primitive per material, vertex colours, no textures
tools/assets/manifest.json        triangles, bytes, sha256, bounds per asset (written by build.py)
        │
src/sim/assetModels.ts            MODEL_FILES table + mountModel(): shows the primitive fallback at once,
                                  swaps in the GLB when it has loaded, keeps the fallback if it cannot load
tests/assets.test.mjs             CI check, no Blender needed: GLB matches manifest hash, within budget,
                                  origin on the ground, listed in MODEL_FILES
```

## Rules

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

1. Write `specs/<id>.json` (copy the wheelbarrow's layout) and `builders/<builder>.py` with `build(spec) -> Assembly`.
2. Run the build with `--preview` and look at the previews.
3. Add `'<id>': 'models/<id>.glb'` to `MODEL_FILES` in `src/sim/assetModels.ts` and call `mountModel(group, '<id>', fallback)`
   where the primitive version is built today.
4. Add or reuse a QA scenario that reaches the spot (`src/qa/scenarios/index.ts`) and take before/after shots.
