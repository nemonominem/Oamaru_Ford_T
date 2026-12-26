2026-12-26 The change log no longer makes pull requests collide
Each change is one small file in `changes/`; `tools/changelog.mjs` joins them into `FIXES_AUDIT.md` when a version is made; held by `tests/changelog.test.mjs`. `npm test` runs every file in `tests/` instead of a list in one line of `package.json`, which collided too and had left out `dogPlay` and `modelArrival`.
