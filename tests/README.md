# Automated checks

- `npm test`: headless checks on the simulation code (Node's built-in test runner through `tsx`): physics determinism, acceleration, braking, no NaN after a long weave, circuit sampling and projection, default game state passes its validator. About 2 s, no browser.
- `npm run test:smoke`: drives the built game in headless Chromium (software WebGL): start screen, How to drive, Free drive with W held, and no console or page errors. Needs a served build and Playwright; see the header of `smoke.mjs`.

GitHub Actions runs both, plus `npm run lint` and `npm run build`, on every push to `main` and on every pull request (`.github/workflows/ci.yml`), side by side on separate machines (`docs/TECHNICAL.md` §5). Smoke-test screenshots are kept as a run artifact for 14 days.
