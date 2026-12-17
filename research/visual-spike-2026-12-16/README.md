# Visual spike, 16 Dec 2026 (Claude, for C-116 to C-121)

Main at 0dd288c, built locally with two throwaway patches (not merged): `?forcehw=1` makes `detectSoftwareGl()` return false so SwiftShader renders the full path (shadows, antialias); `__oamaruQa.renderInfo()` returns `renderer.info`. `?spike=1` swapped in Neutral tone mapping and a retuned sun/hemisphere rig.

- `before-sheet.jpg`: software path, as CI sees it today (no shadows).
- `hw-sheet.jpg`: full path. `hw-stats.json`: draw calls, triangles, textures, programs per view (frame times are SwiftShader CPU times, meaningless for a GPU).
- `spike-sheet.jpg`: full path with the retuned rig.
Panels: Thames St north 09:00 | 13:00 / 19:00 | Harbour 17:00 (14 Feb, sunny, chase camera).
- `shots.mjs`: the capture script (Playwright, `/usr/bin/google-chrome`). C-116 turns it into `tools/visual/refshots.mjs`.

Conclusions are in `plans/visuals/OVERHAUL.md` §1 on main (PR #28).

## Gilles's preference, 17 Dec 2026 ~16:24 NZ
Shown hw-sheet.jpg then spike-sheet.jpg, Gilles: "I quite like the second set, so it may be worth it". The `spike` rig is the starting point for C-116 part 2 / C-119's lighting table (day rows), not a final value. Exact spike values (OamaruViewport.tsx per-frame light block, `e = max(0.05, sunSin)`):
- Tone mapping: `THREE.NeutralToneMapping` (both quality modes); exposure `lerp(1.0, 0.5, nightFactor)`.
- Sun colour RGB `(1.0, 0.93 + 0.05e, 0.80 + 0.14e)`; intensity `lerp(3.2, 0.42, nightFactor) * weatherDim`.
- Hemisphere sky RGB `(0.62, 0.72, 0.86)`, ground `(0.62, 0.55, 0.44)`; intensity `lerp(0.55, 0.22, nightFactor)`.
Visible effect against the current rig: deeper blue sky, stronger sun-to-shade contrast, no red/pink cast on the road and stone at 19:00 (dusk reads neutral-dark instead).
