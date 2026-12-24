# Playtest harness (24 Dec 2026, thread M)
Drives the built game with real key presses on GitHub's runner and judges the drawn meshes. Never goes on main.

- `run.mjs`: the cases (`CASE=lap|race|walls|wild|crossing|memorial|figures|tyres|calls|tiles|quiet|tidy|restart|launch|solids|spots|house`), limits E1 to E6 as in `runs/2026-12-24-m-playtest.md`.
- `lib.mjs`: boot, place, keys, step, pictures, the wall measure and the careful driver.
- `expose.mjs`: patches `src/components/OamaruViewport.tsx` on the runner only, so a test can reach the scene and hold the clock.
- `plan.py <set>`: writes `plan.json`, the list of jobs. `playtest.yml`: unit tests in six parts plus one job a case.
- `pushtest.sh`: lays all this over the working branch as one temporary commit, pushes it to start the run, and puts the clean branch back. Its paths (`/tmp/pt`, the branch name) are this session's: change them first.
- `pull.py <run id> [pattern]`: fetches results (`PT ...` lines) and pictures from the logs.

Known limits: the runner has no graphics card and no sound; the wall measure uses a rectangle round the car, so a thing at its corner reads up to 0.39 m while only touching.
