# QA.md — Low-Token Visual & Functional QA Playbook

> **Source of truth:** this file in the AI Studio workspace. Copies on GitHub or in a local clone are read-only mirrors: never edit them. A session that cannot reach AI Studio queues its changes in claude-player-qa/PENDING.md (Claude's local folder) instead.

**Applies to:** Oamaru, 1914 (`v1.9.4`) · **Related Docs:** [`README.md`](./README.md) · [`AGENTS.md`](./AGENTS.md) · [`HISTORY.md`](./HISTORY.md) · [`ISSUES.md`](./ISSUES.md) · [`TOUCHES.md`](./TOUCHES.md) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md)

This playbook defines the standard **low-token, high-signal QA workflow** for testing **Oamaru, 1914** in a live headless browser. Instead of capturing and reading 8–15 separate full-resolution screenshots (which consumes heavy vision token budgets), every playtest pass stitches **4–6 targeted checks into a single labeled contact sheet PNG** and reads it once alongside automated console/page error checks.

---

## 1. Core Principles (Why Contact-Sheet QA)

1. **One Image Read Per Pass (~1–2k tokens vs. 15k+)**: Stitch 4 panels (`2×2`, `1280×840`) or 6 panels (`2×3`, `1280×1240`) inside Playwright using an HTML grid page, then inspect that single `contact_sheet.png`.
2. **Automate Assertions in Text First**: Log console errors, uncaught page errors, HUD state (`Baa-bara kept in Race`, `[role="status"]` subtitle text, active mode, speed/telemetry) to stdout—text assertions cost almost zero tokens.
3. **Restart Dev Server Before Capturing**: HMR is disabled in this environment. After code changes, always compile and restart the dev server on `http://localhost:3000` before launching Playwright so you never test stale bundles.
4. **Always Clean Up**: Store temporary QA outputs in `/tmp` or a disposable `qa_shots_tmp/` folder and delete them before finishing a turn.

---

## 2. Standard 5-Step QA Loop

1. **Compile & Restart**: Run `npm run build` (or `compile_applet`) and restart the dev server (`http://localhost:3000`).
2. **Capture Contact Sheet**: Run a 4-panel (targeted fix check) or 6-panel (full regression pass) headless Playwright script with SwiftShader WebGL flags.
3. **Inspect Once**: Read the single stitched `contact_sheet.png` and verify `Console errors: 0` and `Page errors: 0`.
4. **Fix & Re-Verify**: If any visual glitch, clipping, or HUD overlap appears, fix it, rebuild + restart, and re-run a tight 2–4 panel contact sheet focused on the affected views.
5. **Cleanup & Final Gate**: Delete temporary scripts/PNGs, add a file to [`changes/`](./changes/README.md) if fixes were made, and run **`npm run lint`** (`tsc --noEmit`) + **`npm run build`** together.

---

## 3. High-Priority Regression Checklist

Check these recurring failure modes whenever inspecting a contact sheet:

| Area | What to Verify Visually & Programmatically |
|---|---|
| **Model T & Grounding** | Zero driver/passenger boots poking beneath the running boards or floorpan; all 4 wheels sitting squarely on top of cobbles, macadam, footpaths, and kerb edges (no buried rims); axles/differential connected to chassis. |
| **Characters & Animals** | No floating canes or hats clipping through heads; horse head/neck/tail and street cat tail cleanly attached; pedestrians and verandah posts grounded flush onto footpaths (no levitating sidewalks). |
| **Town, Rails & Lighting** | Zero street-running trams, tram rails, catenary masts, or power transformers (`H-001`–`H-003`); NZR harbour siding (`z = -52`) uses 3 ft 6 in (`1.067 m`) gauge with timber buffer stops & sleepers (`H-007`); the main line crosses Thames Street on the level with keeper and hut, traffic waits while a train passes (`C-026`, scenarios `level-crossing*`, `railway()`, `runTrain(id, m)`); dusk lamps show cast-iron gas lanterns with gentle flicker (`H-009`); timber telegraph/telephone poles carry glass insulators only; weathered limestone & generic 1914 handbills on working-district stables/stores; dry no-licence Criterion Temperance Hotel (`H-010`) and North Otago Brewery dray (`H-011`); no ship named Oamaru (`H-046`). |
| **Camera, Head-Look & Modes** | Instant crisp cuts on `1` (Cockpit), `2` (Chase), `3` (Bonnet cleanly ahead of brass windscreen), `4` (Orbit); RMB drag, `B` (`±105°` look-back), `Z` (centre), and 1-finger touch drag pan smoothly while `Shift+Arrow` drives Low gear without head interference; Pre-Race shows open amber minimap barricades; Race seals crimson minimap barricades and keeps only Baa-bara aboard. |
| **HUD & Subtitles** | Bottom-left `[data-testid="instrument-pill"]` visible while driving and under `KeyU` Minimal HUD; top-right `[data-testid="objective-chip"]` cleanly docked under `1914 Map`; strictly one `[data-testid="caption-line"]` (`Arthur > Prompt/Warn > Chatter/Baa-bara`); optional `[data-testid="controls-hint-overlay"]` (`KeyK` / Settings toggle, device glyphs, fades after ~8 s of first drive, hides under `KeyU` & Photo Mode); zero overlap with top-centre 40%, `MilestoneToast`, or `MobileTouchControls`. |
| **Dynamic Trajectories & Audio/Speech** | `maxYawStep <= 10deg` and zero lateral jumps `> 0.15m` at `dt = 0.05s` across AI racers, drays, cyclists, and Arthur's tour; `window.__oamaruQa.audio()` reports non-clipping master bus + source gains; `speechLog()` records queued/start/paused/resumed/end/cancel lifecycle without Race speed-scolding lines. |
| **Runtime Stability** | `Console errors: 0` (excluding benign HMR WebSocket messages) and `Page errors: 0` on `localhost:3000` and published builds; any `429` status originating solely from the AI Studio `ais-dev-*` preview proxy host wrapper is a platform-owned exclusion (verify via `page.on('response')` URL logging). |

---

## 4. Reusable Playwright Contact-Sheet Template

Save temporarily (e.g. `/tmp/qa_contact.mjs`), adjust the 4–6 panels for the features you changed, run `node /tmp/qa_contact.mjs`, inspect `qa_shots_tmp/contact_sheet.png`, and delete both afterward.

```js
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/share/bun-global/node_modules/playwright');

const OUT_DIR = path.resolve('qa_shots_tmp');
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  executablePath:
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
  ],
});

const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
const consoleErrors = [];
const pageErrors = [];
const failedResponses = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('WebSocket') && !m.text().includes('hmr')) {
    consoleErrors.push(m.text());
  }
});
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('response', (res) => {
  if (res.status() >= 400) {
    failedResponses.push(`${res.status()} ${res.url()}`);
  }
});

const wait = (ms = 700) => page.waitForTimeout(ms);
const shots = [];
const snap = async (label) => {
  const buf = await page.screenshot({ type: 'png' });
  shots.push({ label, b64: buf.toString('base64') });
};

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await wait(1200);
await page.click('[data-testid="start-free-drive"]');
await wait(900);

// Panel 1: Orbit side profile (feet clearance + grounded wheels)
await page.keyboard.press('Digit4');
await wait(600);
await page.mouse.move(512, 320);
await page.mouse.down();
await page.mouse.move(740, 355, { steps: 10 });
await page.mouse.up();
await wait(500);
await snap('1. Model T Side Profile (Wheels & Floorpan)');

// Panel 2: Chase drive along Harbour St (open 1914 cobbles/macadam, horse drays, weathered facades, HUD spacing)
await page.keyboard.press('Digit2');
await wait(450);
await page.keyboard.down('KeyW');
await wait(2400);
await page.keyboard.up('KeyW');
await wait(450);
await snap('2. Harbour St Drive (Period Traffic, Rails Removed & Weathering)');

// Panel 3: Bonnet camera instant cut
await page.keyboard.press('Digit3');
await wait(450);
await snap('3. Bonnet Cut (Ahead of Windscreen)');

// Panel 4: Jump to Baa-bara via Pause Workshop Sheet, board her, and snap F2 postcard
await page.click('[data-testid="pause-button"]');
await wait(250);
await page.click('[data-testid="workshop-tab-journal"]');
await wait(200);
await page.click('[data-testid="journal-sub-passengers"]');
await wait(250);
await page.locator('[data-testid="workshop-sheet"] article').filter({ hasText: /Baa-bara/i }).first().locator('button').first().click();
await wait(600);
await page.keyboard.press('Digit2');
await wait(400);
const boardBtn = page.locator('[data-testid="objective-chip"] button', { hasText: /Board|Accept/i }).first();
if (await boardBtn.isVisible().catch(() => false)) {
  await boardBtn.click();
  await wait(700);
}
await page.keyboard.press('F2');
await wait(500);
await snap('4. Baa-bara Subtitle + F2 Postcard + Verge Check');

// Stitch 2x2 grid into ONE compact PNG
const sheetPage = await browser.newPage({ viewport: { width: 1280, height: 840 } });
await sheetPage.setContent(`
  <body style="margin:0;background:#111;font-family:sans-serif;color:#eee;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;">
    ${shots
      .map(
        (s) => `
      <div style="background:#1c1c1c;border:1px solid #333;padding:4px;">
        <div style="font-size:13px;font-weight:600;padding:2px 4px 5px;color:#e8c073;">${s.label}</div>
        <img src="data:image/png;base64,${s.b64}" style="width:100%;display:block;" />
      </div>`
      )
      .join('')}
  </body>
`);
await sheetPage.waitForTimeout(300);
await sheetPage.screenshot({ path: path.join(OUT_DIR, 'contact_sheet.png'), fullPage: true });

console.log('Console errors:', consoleErrors.length, consoleErrors);
console.log('Page errors:', pageErrors.length, pageErrors);
console.log('Failed responses:', failedResponses.length, failedResponses);
await browser.close();
```

---

## 4b. Low-Token Dynamic Motion & Trajectory QA

Static screenshots cannot catch orthogonal corner snapping or high-frequency sideways vehicle jitter, while recording full videos under SwiftShader is slow and expensive in vision tokens. Instead, run a **hybrid telemetry + single-sheet trajectory strobe**:

1. **Deterministic Fast Telemetry (`window.__oamaruQa`)**:
   - `OamaruViewport.tsx` exposes a zero-UI hook `window.__oamaruQa` (`snapshot()`, `stepTraffic(steps, dt)`, `stepArthur(steps, dt)`, `audio()`, `speechLog()`, `clearSpeechLog()`, `assertRacePassengerExclusivity()`) removed cleanly on unmount.
   - Advance `550–820` fixed `dt = 0.05s` simulation steps (~27–41s of game time) in `< 2s` inside `page.evaluate`, logging per-actor numeric assertions to stdout:
     - `maxYawStep`: maximum per-step heading delta (`<= 10deg` on `dt = 0.05s` confirms smooth C¹ rounded turns without `90deg` orthogonal snaps).
     - `maxLatJump` & `latJumps(>0.15m)`: lateral displacement perpendicular to prior heading (`0` jumps `> 0.15m` confirms zero sideways overlap-snap jitter).
   - Verify audio & speech without speakers using `window.__oamaruQa.audio()` (master `AnalyserNode` RMS/peak/clipping + per-source gains) and `window.__oamaruQa.speechLog()` / `clearSpeechLog()` (every `speechSynthesis.speak`/`cancel` and sheep bleat recorded with `who`, 80-char `text`, `voice`, `lang`, timestamps, and `cancelReason`).
   - **Car body intrusions (C-123)**: `carIntrusionAudit(minDepthM = 0.04)` measures the car's footprint from its rendered meshes and lists every visible solid mesh (people, carts, posts) reaching into it, with depth and car-local position; `trafficFootprints({x, z, r})` gives each traffic actor's plan size in its own frame (to check `ACTOR_BOX_SHAPES`); `propColliders({x, z, r})` lists the post colliders (declared plus derived from the world). Smoke step "C-123" runs the audit at four spots.
2. **One-PNG Motion Sheet (`1280×680`)**:
   - **Left half**: HTML5 Canvas plotting all actor `[x, z]` traces across Harbour St → Turn 1 (`[95, 0]`) → Quay Rd (top) plus a zoomed `[65..110, -16..34]` Turn 1 inset (bottom) verifying concentric smooth arcs.
   - **Right half**: `2×2` live WebGL Chase-camera strobe (`+0.6s`, `+1.2s`, `+1.8s`, `+2.4s`) verifying real rendered wheel/body orientation and lighting.

```js
// Inside Playwright after dismissing Start Shield / launching Race or Arthur Tour:
const trace = await page.evaluate(() => window.__oamaruQa.stepTraffic(550, 0.05));
// Compute per-actor lateral step dx * (-cos(yaw0)) + dz * sin(yaw0) & yaw delta per 0.05s tick,
// capture a 2x2 WebGL strobe, and render ONE 1280x680 trajectory + strobe PNG.
```

---

### 4c. Driver's hands and the steering wheel (`U-057`)

- `tools/visual/cockpitshots.mjs`: the `cockpit-hands` scenario parked at centre, full left and full right lock, in the driver, chase and orbit views, plus a contact sheet (run against `vite preview`, see the file header). Each shot also logs `HANDS <shot> {...}` from `__oamaruQa.driverHandsReport()` (grip distance from the rim centreline in mm, clock position, shoulder, elbow, wrist and eye in the chassis frame, arm vertices inside the dash); `COCKPIT_LOG=1` prints each shot as base64 JPEG between `SHOT-BEGIN` / `SHOT-END` lines for sessions that can only read CI logs (U-057 round 3).
- `tools/visual/ownviewshots.mjs` and `drivenviewshots.mjs`: what each driver sees of themselves, in the Ford and the bus, in every look, and at speed in the running game (U-092). No head, neck or inside of a collar may be in them.
- `tools/visual/rigbench/`: the Model T and its skinned driver alone under plain light, camera and lock from the URL (`npm run dev`, then `/tools/visual/rigbench/?cam=side&steer=0.3`; `cam=free&eye=x,y,z&at=x,y,z`, `first=1` hides the body as in the cockpit view). Use it for close looks the game cameras cannot give.
- `tests/driverRig.test.mjs` holds the rules: hands on the rim, in a spoke gap, wrist on the driver's side, no arm vertex inside a spoke.

## 5. Handy Selector & Timing Reference

- **Engine starts running**: Do not press `KeyI` at spawn unless specifically testing ignition-off / crank-start.
- **Start Card (`StartShieldModal`) — 3 Direct Choices**:
  - `Learn with Arthur`: `[data-testid="start-learn-arthur"]` (Pre-Race guided tour)
  - `Free drive`: `[data-testid="start-free-drive"]` (Pre-Race open exploration)
  - `Race`: `[data-testid="start-race"]` (12-entrant Race grid)
- **Pause & Workshop Sheet (`WorkshopSheet`, `Esc` / `[data-testid="pause-button"]`)**:
  - Opens `[data-testid="workshop-sheet"]` and pauses physics/audio/speech (`snapshot().paused === true`). Resume via `Esc` or `[data-testid="workshop-resume-button"]`.
  - Tabs: `[data-testid="workshop-tab-journal"]` (`journal-sub-map`, `journal-sub-passengers`, `journal-sub-errands`, `journal-sub-buildings`, `journal-sub-milestones`), `[data-testid="workshop-tab-driving"]` (`scheme-standard`, `scheme-authentic`, `touch-steer-mode-pad`, `touch-steer-mode-buttons`, `driving-key-guide`), `[data-testid="workshop-tab-camera"]` (`camera-view-section`, `camera-mouselook-toggle`, `enter-photo-mode-button`, `snapshot-button`, `record-webm-button`), `[data-testid="workshop-tab-world"]`, `[data-testid="workshop-tab-settings"]` (`settings-quality-toggle`, `settings-hud-toggle`, `settings-controls-overlay-toggle`, `settings-about`).
  - Footer: `[data-testid="workshop-reset-button"]`, `[data-testid="workshop-switch-mode"]` (shows `[data-testid="confirm-enter-race"]` when entering Race and `[data-testid="confirm-leave-race"]` when leaving Race), `[data-testid="workshop-main-menu-button"]` (`Main Menu`).
- **HUD Layer Selectors**: `[data-testid="instrument-pill"]`, `[data-testid="objective-chip"]`, `[data-testid="caption-line"]`, `[data-testid="live-hands-strip"]`, `[data-testid="photo-mode-badge"]`.
- **Camera & Safe Hotkeys**: `Digit1` (Driver/Cockpit), `Digit2` (Chase), `Digit3` (Bonnet), `Digit4` (Orbit), `F2` (1914 Postcard), `KeyU` (Full/Minimal HUD; pill stays visible), `Hold KeyR (2.5s)` (Reset car on sim clock; short tap ignored). `KeyF` is unbound (Quality toggled in Pause → Settings).
- **Mobile touch selectors**: On narrow/touch viewports (`375×812` / `844×390`), `MobileTouchControls` auto-enables with `[data-testid="mobile-touch-left"]` / `[data-testid="mobile-touch-right"]` and `button[aria-label="Accelerate forward"]` (`Drive` / `Low`), `Steer left`, `Steer right`, `Apply brake`, `Reverse gear`, `Sound brass horn`.
- **SwiftShader frame timing**: Under headless SwiftShader software GL, a single WebGL frame can take `0.5–1.5s`. Prefer `page.waitForFunction(...)` (e.g., waiting for cockpit vignette opacity `'1'` or `speedMps >= 2`) over short fixed sleeps when verifying camera cuts or touch-hold acceleration.
- **Cleanup command**: `rm -rf qa_shots_tmp /tmp/qa_*.mjs`

---

## 6. Claude L2 Release Protocol (Output-Based QA)

Added 2026-12-02 after a root-cause review of U-015..U-027, C-031..C-038: most of those defects passed earlier QA because the checks read internal state (telemetry, still images, collider lists) instead of what the player sees, hears and saves, and because the tester already knew the game. Run this protocol on every release, in addition to sections 2-4. Tooling gaps are tracked in ISSUES.md C-034.

### 6.1 Principles
1. **Test the output, not the instrumentation.** Judge the rendered frames, the played audio and the saved files. Telemetry is a cross-check, never the verdict.
2. **Temporal defects need temporal tests.** Flicker, shimmer, pops and jitter are invisible in stills; use frame pairs or short clips.
3. **One source per fact.** When two things must agree (mesh and collider, key binding and its label, browser logic and its documentation), check them against each other automatically.
4. **Fresh eyes.** At least one pass is run as a first-time player who knows nothing about the controls or the terminology.
5. **Every real-world number has a source.** Times, dates, climate, dimensions and prices must cite HISTORY.md (or a source recorded there).

### 6.2 Checklist (each item names the defect class it would have caught)

| # | Check | Method | Pass criterion | Catches |
|---|---|---|---|---|
| 1 | Recording output | Record ~10 s with a passenger line spoken; inspect the saved file with ffprobe/ffmpeg | frames >= 28 x seconds; one audio track; RMS rises above the engine bed at each `speechLog()` timestamp; first frame shows the game, not a menu | U-020, U-021, C-033 |
| 2 | Temporal stability | Render the same view twice with the camera moved 1 cm (orbit fly-past of the main facades, near and far) and diff | no isolated pixel changes in sign/window regions above threshold | U-025 |
| 3 | Invisible walls | Collider overlay on; scripted drive into every open area and along every world edge, in both trial modes | every stop happens against a visible object; mesh/collider consistency test passes | U-024 |
| 4 | Physical plausibility | Lint: every prop rests on its support (<= 1 cm gap); no parallel overlapping faces within 2 cm; no sign intersecting another mesh | 0 violations | U-025, U-026 |
| 5 | Blind recognition | Close-up crop of every animal, character and prop type; identify each without reading its intended label first | each identified correctly | U-019, U-026 |
| 6 | First-time player | Start cold on desktop and on a phone viewport; reach every setting from the main menu and in play; list every on-screen word or key name not explained in-game | the list is empty; every setting reachable in <= 2 actions | U-015..U-018, U-023, U-027 |
| 7 | Key conflicts | Compare every binding with browser and OS reserved keys (F1/F5/F11/F12, Ctrl/Cmd combos, Mac media F-keys) | no unguarded conflict; Mac Fn caveat has an alternative | U-022 |
| 8 | Labels vs bindings | Every key name shown in UI, Help or docs is generated from the input map | no hard-coded key names in components | U-017, U-022 |
| 9 | Provenance | List world constants (solar noon, daylight, weather odds, sun elevation, dimensions); each cites HISTORY.md | 0 unsourced constants | C-035, C-036, C-032 |
| 10 | Export parity | Retired 13 Dec: the Unity C# export was removed (C-031, C-032, C-037, C-038 wontfix) | - | - |

### 6.3 Reporting
- Log each failure in ISSUES.md as a C- entry with the check number, the evidence (file, crop, measurement) and the suspected root cause.
- When several failures share a root cause, log the root cause as its own entry and link the symptoms to it.

---

## 7. Deterministic Game State & Starter Scenarios (`U-028` / `U-029`, Dev Builds Only)

To make visual, audio, speech, and physics regressions immediately reproducible—even in hidden or throttled headless browser tabs—the simulator uses a single versioned plain-JSON `GameState` (`schemaVersion: 1`, `src/sim/gameState.ts`) with seeded simulation randomness (`simRng`, `weatherFxRng`) and a dev-only starter scenario library (`src/qa/scenarios/`).

### 7.1 How to Use

- **URL Parameter**: Append `?scenario=<id>` (e.g. `http://localhost:3000/?scenario=criterion-wall`) to boot directly into that scenario (requires dev mode or `?qa=1`). A small `"QA scenario: <id>"` tag renders on screen when QA mode is active.
- **Phone test (`?bench=1`, C-202)**: measures by itself, about a minute after loading, and ends on one screen of results for a screenshot. Not in any menu; sends nothing, saves no badge or record. Frame rate as in play, main thread and graphics chip in milliseconds, for Thames Street and Harbour Street as they are and with load added. Phones have no graphics timer, so the graphics time is the wait after each frame. Steps: `BENCH_STEPS` in `src/bench/benchPlan.ts`.
- **QA Hook (`window.__oamaruQa`, available only when `import.meta.env.DEV` is true or `?qa=1` is present)**:
  - `listScenarios()` — Lists all starter scenarios with `id`, `title`, `purpose`, `reachableInPlay`, `issueIds`, and `checks`.
  - `loadScenario(idOrState)` — Applies a named starter scenario or inline `GameState` object cleanly through `applyState()`.
  - `captureState()` / `applyState(state)` — Serializes or restores full environment state (`mode`, `car` pose/levers/engine/reserved fields, `people` & errands, 1914 `date`, `light`, `weather`, `world` seed/actors, `view`); validates `schemaVersion` atomically before mutating state and restarts active speech cleanly at step start.
  - `diffState(a, b?, opts?)` — Compares two `GameState` records (`b` defaults to live `captureState()`) with tolerances `{ pos: 0.01, angle: 0.01, ignore: [] }` and returns `{ same, diffs: [{ path, a, b }], summary }` (handling `schemaVersion` mismatches safely without throwing).
  - `harbourPlunge()` / `harbourRestart()` (`U-031`) — the harbour plunge record (`phase` falling/floating/sinking/sunk, `splashSeq`, `bubbleRate`, `gameOver`, car pose; `null` on land) and the Game over card's *Restart here* (returns the restored car pose).
  - `stepSim(steps, dt)` — Steps the complete simulation (`physics`, `traffic`, `arthur`, `passengers`, `weather`, atmosphere, captions) and renders frames synchronously without wall-clock `requestAnimationFrame` throttling (works reliably in hidden tabs).
  - `look(dx, dy)` — Feeds a pixel mouse delta through the same `applyMouseLookDelta()` path and yaw/pitch clamps (`±1.83 rad` yaw, `±0.61 rad` / `±35°` pitch) as live mouse-look; `look()` needs the `G` lock (or held RMB) first, otherwise it returns `ok:false`.
  - `contactEngineNow()` / `await contactEngine()` — `'rapier'` (default) or `'builtin'` (`?contacts=builtin`, or Rapier not loaded); the second waits for the download. `looseProps()` lists knocked props (`C-098`).
  - `frameStats()` — Returns `{ frames, fps, intervalP50Ms, intervalP95Ms, intervalP99Ms, workP50Ms, workP95Ms, overTargetShare, overFloorShare, verdict }` over the last 600 live frames (`C-096`); meaningful only on a real GPU, not under SwiftShader.
  - `raceHealth()` — Returns per-entrant `{ id, progress, speed, stalledFrames, maxStalledFrames }` (`speed` in mph) across all 10 AI race entrants to verify launch clearance and detect grid deadlocks.
  - `knockPiperForQa()` — Loads the `piper-knockdown` scenario (`car` `3 m` behind a non-fleeing bagpiper at `15 mph` in his lane); per-frame `stepSim(1, 1/60)` for `3 s` verifies `snapshot().piper.state === 'down'`, `audio().gains.bagpipes === 0` within `3` frames (`<= 50 ms`) of impact, and `courtesyScore` drop of `16`.
  - `renderOpenAir(scene, seconds?)` — C-153: renders the sea, gulls and far dogs for `{ listener: { x, z, yaw }, hour, weekday, windMps, raining, dog?, duck? }` on the real map through the real graph, off line, and returns `{ leftDb, rightDb, peak, most, heard }` (levels before the master bus, `heard` = names of the calls of `OPEN_AIR`). `audio().openAir` lists the calls sounding now; `audio().gains.ocean` and `.gull` read from it.
  - `speechAudit(opts?)` — Runs a deterministic silent-synth audit across `{ scenario: 'passengers-busy-street', repeats: 3 }` on the `stepSim` clock, reporting `{ ok, totalExpected, spokenCount, lines, dropped, cutLines, overlaps, missingSubtitles, sharedVoices, duckDb, summary }`.
- **Standing Driving-Scenario Rule (`C-074`, Gilles, 8 Dec 2026)**:
  - Every check of a driving QA scenario (L1 or L2) **must await `loadScenario(id)`**, run **at least `10 s` of sim (`stepSim(600, 1/60)`)**, and assert `0` impacts (`impactStrength === 0`) and speed within the scenario's intent; a `5 s` run is not acceptance.
- **Headless Diagnostic Guardrails (`C-077`)**:
  - Always make and save every code edit **before** running any headless browser check; items verifiable by build output or `grep` (e.g. bundle gating, material setup) skip headless runs entirely.
  - Wrap every headless Playwright run in a hard wall-clock timeout (`90 s` per browser launch, `180 s` per script) and kill the browser process tree on timeout (`browser.close()` + `pkill -x chrome-headless-shell` if hung); never issue per-frame `stepSim(1, 1/60)` loops in long runs (batch steps so SwiftShader renders once per checkpoint).
  - If a headless check hangs once, stop further browser checks for that turn, run `npm run lint` and `npm run build`, mark the item `fixed-unverified` with a clear note, and report any headless run durations.

### 7.2 Starter Scenarios (`src/qa/scenarios/index.ts`)

| ID | Reachable | Issues | Purpose |
|---|---|---|---|
| `criterion-wall` | `true` | `U-009`, `C-044` | Noon Bonnet close-up facing the Criterion Temperance Hotel Harbour St facade. |
| `race-grid-go` | `true` | `C-039`, `C-044` | 12-entrant Race start grid with `1.0 s` left on countdown to test GO launch spacing. |
| `night-rain-thames` | `true` | `U-028`, `U-029` | Night coastal rain on Thames St (`21:30`, gas streetlamps & acetylene headlamps lit). |
| `snow-traction` | `true` | `U-028`, `U-029` | Winter snow (`25 mph`) entering a corner to verify snow cover, frost & tyre traction. |
| `arthur-step-1` | `true` | `U-028`, `U-029` | Mechanic Arthur guided lesson Step 1 (Ignition intro) with clean speech start. |
| `arthur-step-6` | `true` | `U-028`, `U-029` | Mechanic Arthur guided lesson Step 6 (Speedometer & Ammeter) HUD & line continuity. |
| `passenger-mechanic-aboard` | `true` | `U-011`, `C-045`, `C-047` | Mechanic Arthur seated aboard in Free drive for cab clearance & speech checks. |
| `passenger-sheep-aboard` | `true` | `C-045`, `C-047` | Baa-bara the Ewe seated aboard in Free drive (`20 mph` bleat synthesis + subtitles). |
| `passenger-lady-aboard` | `true` | `C-045`, `C-047` | Mrs. Clara Kensington seated aboard in Free drive. |
| `passenger-schoolboy-aboard` | `true` | `C-045`, `C-047` | Master Tommy Pritchard seated aboard in Free drive. |
| `passenger-captain-aboard` | `true` | `U-011`, `C-045`, `C-047` | Capt. Barnacle Pike seated aboard in Free drive for cab/camera clearance checks. |
| `crank-start` | `true` | `U-028`, `U-029` | Cold morning harbourside start (`ignitionOn: false`, engine cold & stalled). |
| `phone-portrait-driving` | `true` | `C-027`, `U-029` | Chase view & HUD driving state configured for phone portrait viewport testing. |
| `passengers-busy-street` | `true` | `C-045`, `C-046`, `C-048` | Start line with all 5 passengers waiting and a street voice actively speaking. |
| `wharf-edge` | `true` | `U-031` | Car `5 m` from the seaward end of Sumpter Wharf, facing the water at `5 mph`: over the end, splash, sink nose first, Game over within `8 s`; then *Restart here* puts it back on the planks (smoke step `U-031`). |
| `piper-knockdown` | `true` | `C-075` | Car `3 m` behind a non-fleeing Highland bagpiper at `15 mph` for knockdown/silence/courtesy checks. |

