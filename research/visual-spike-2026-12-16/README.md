# Visual spike, 16 Dec 2026 (Claude, for C-116 to C-121)

Main at 0dd288c, built locally with two throwaway patches (not merged): `?forcehw=1` makes `detectSoftwareGl()` return false so SwiftShader renders the full path (shadows, antialias); `__oamaruQa.renderInfo()` returns `renderer.info`. `?spike=1` swapped in Neutral tone mapping and a retuned sun/hemisphere rig.

- `before-sheet.jpg`: software path, as CI sees it today (no shadows).
- `hw-sheet.jpg`: full path. `hw-stats.json`: draw calls, triangles, textures, programs per view (frame times are SwiftShader CPU times, meaningless for a GPU).
- `spike-sheet.jpg`: full path with the retuned rig.
Panels: Thames St north 09:00 | 13:00 / 19:00 | Harbour 17:00 (14 Feb, sunny, chase camera).
- `shots.mjs`: the capture script (Playwright, `/usr/bin/google-chrome`). C-116 turns it into `tools/visual/refshots.mjs`.

Conclusions are in `plans/visuals/OVERHAUL.md` §1 on main (PR #28).
