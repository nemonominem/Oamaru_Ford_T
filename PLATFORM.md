# Oamaru 1914 — Platform Considerations (Desktop & Mobile)

**Version:** `v1.8.0` · **Related Docs:** [`GAME_DESIGN.md`](./GAME_DESIGN.md) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md) · [`IDEAS.md`](./IDEAS.md) · [`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md)

---

## Executive Summary

- **Desktop**: **Ready & Feature-Complete** — full keyboard/mouse + Gamepad right-stick look control, `WASD` and `3-Pedal` Model T physics, resizable/collapsible thematic dock, independent-angle WebM recording, and automatic hardware/software-GL scaling.
- **Mobile**: **Playable** (`src/components/MobileTouchControls.tsx`) — responsive touch-hold steering, pedals, ignition, hand-crank, horn, passenger pickup, 3-pedal handbrake cycling, 1-finger canvas drag head-look, opt-in `Gyro Look`, and automatic touch-aware UI hints (`StartShieldModal`, `ControlDock`, `OamaruViewport`, `passengers.ts`, `arthurTour.ts`) work out of the box; gyroscope tilt steering, portrait-specific tuning, URL-hash bookmarking, and PWA offline packaging remain `not done` (see `IDEAS.md` §12).

---

## 1. Desktop Platform

### Implemented Capabilities
- **Dual Driving Modes**: Toggle between accessible `WASD` and authentic `3-Pedal` (`Shift` Low, `X` Reverse, `S` Brake, `Space` Park/Neutral/High clutch lever, `Q/E` Spark Advance).
- **Camera & Recording**:
  - `1–4` switch between Driver/Passenger Cockpit, Chase, Bonnet, and automated Cinema Director Orbit.
  - **Conflict-Free Head-Look (Cockpit & Bonnet)**: Hold **Right or Middle Mouse** and drag (pointer lock while held with automatic `clientX/Y` fallback; springs smoothly back on release), hold **`B`** for a quick over-the-shoulder look-back (`±105°` toward last look side), press **`Z`** to recentre anytime, or use **Gamepad right stick** (`axes[2..3]`, deadzone `0.15`). `Shift` remains unconditionally dedicated to the 3-Pedal Low pedal and arrow keys drive uninterrupted.
  - Video recorder captures WebM from any chosen camera angle independently of the live viewport camera (`720p @ 30fps` on hardware GL; `480p @ 15fps` on software GL).
- **Movable, Resizable Thematic Control Dock (`src/components/ControlDock.tsx`)**:
  - Collapsible sections for **Driving**, **Climate**, **View**, and **Town**; draggable header and resizable width (`320px–1140px`).
  - Integrated Heritage Plaques & Town Map drawer (21 Oamaru landmarks), Passenger manifest, **Milestones** drawer (`6` persistent badges), and Unity C# reference drawer.
- **Period Postcard Snapshots (`F12`)**:
  - Pressing `F12` or clicking `Snapshot (F12)` renders the active camera view synchronously onto an archival 1914 cream postcard mat stamped with the nearest historical building, date/clock, weather, and speed.
- **Quality & HUD Controls**:
  - `Quality` (`KeyF`): switches between **`Realistic`** (up to `2×` DPR, `1.0` exposure) and **`Fun`** (up to `1.5×` DPR, brighter `1.14` exposure).
  - `HUD` (`KeyU`): toggles all in-viewport HUD prompts, lesson cards, and passenger/dialogue banners.
- **Visual Polish & Cinematography** (aligned with `GAME_DESIGN.md` §3 & `plans/visuals/PLAN.md`):
  - Procedural outdoor sky-dome, height-layered harbour fog, animated harbour water shader, weathered limestone facades, open shopfronts, detailed cabbage-tree/macrocarpa cards, and painted flower beds—explicitly avoiding town-wide bloom.
  - Natural local-accent voices (`en-NZ`, `en-AU`, `en-GB`, `en-SC`) prioritizing neural/natural speech over robotic synths.

### Known Desktop Polish Items (`not done`)
- In-app multi-photo gallery viewer (`IDEAS.md` §6).
- Custom keyboard remapping UI and frame-time/FPS debug overlay.
- Finer trackpad wheel sensitivity scaling in Orbit mode.

---

## 2. Mobile & Touch Platform

### Implemented Capabilities (`src/components/MobileTouchControls.tsx`)
- **Automatic & Manual Activation**: Auto-enables on coarse-pointer devices, touchscreens, or viewports `< 900px`, with a manual toggle inside the Control Dock (`Driving` theme).
- **Pointer-Capture Touch Hold Controls & Haptics**:
  - `44px+` minimum targets (`touch-none select-none`) with context-menu suppression, `viewport-fit=cover` safe-area support (`index.html`), and tactile `navigator.vibrate` haptic pulses on steering, pedals, horn, ignition, crank, passenger, and handbrake taps.
  - Bottom steering cluster (Left/Right + central brass Horn) and pedal cluster (Drive/Low, Brake, Reverse) plus quick Ignition (`Power`), Hand-Crank (`RotateCcw`), Passenger Pickup/Drop (`UserPlus`/`UserMinus`), and 3-pedal Handbrake cycle (`Park / Neutral / High`).
  - **One-Finger Canvas Head-Look, Opt-In Gyro & Touch-Aware Hints**: Touch-dragging directly on the 3D viewport (outside `MobileTouchControls` buttons, tracked by `pointerId`) pans Cockpit/Bonnet head-look (`±105°` yaw, `-28°..+38°` pitch) and springs back cleanly on release; an opt-in **Gyro Look** toggle in the View drawer enables relative `DeviceOrientationEvent` head-look; and when `MobileTouchControls` is active, desktop hotkey prompts (`P`, `I`, `C`, `Q/E`, `Shift`, `WASD`, `RMB/B/Z`) automatically switch to on-screen touch button and `"Drag to look around"` hints.
- **Auto-Collapsed Dock & Stacked Mobile Banners**: `ControlDock` starts collapsed under `768px` width, while top HUD action banners stack above street dialogue cards on narrow screens (`C-010`) and clear the `1914 Map` minimap on `1024px+` viewports (`G-001`).

### Remaining Mobile Gaps (`not done` / `partial`)
| Priority | Item | Current Reality | Roadmap Ref |
|---|---|---|---|
| High | Warm-engine one-tap crank & wider pedal tolerance | Uses desktop cranking/blip windows | `IDEAS.md` §4, §12 |
| Medium | Gyroscope tilt steering (opt-in) | Head-look gyro opt-in shipped; steering gyro not implemented | `IDEAS.md` §12 |
| Low | Portrait-mode HUD & pedal layout optimization | Landscape works best; portrait is tight | `IDEAS.md` §12 |
| Low | URL-hash state bookmarking | Uses `localStorage` for trial records & milestones | `IDEAS.md` §12 |
| Low | PWA `manifest.json` & offline service worker | Not yet added to `public/` / `index.html` | `IDEAS.md` §12 |

---

## 3. Cross-Platform & Rendering Matrix

| Capability | Desktop (Hardware GL) | Desktop (Software GL Fallback) | Mobile / Touch |
|---|---|---|---|
| Control input | Keyboard + Mouse + Dock | Keyboard + Mouse + Dock | Touch buttons + Dock |
| Driving modes | `WASD` & `3-Pedal` | `WASD` & `3-Pedal` | `WASD` & `3-Pedal` (incl. Handbrake cycle) |
| Pixel ratio cap | `1.5×` (`Fun`) / `2.0×` (`Realistic`) | `1.0×` (shadows & AA off) | `1.5×` / `2.0×` (or `1.0×` if software GL) |
| Video recording | `720p @ 30fps` WebM (any angle) | `480p @ 15fps` WebM (any angle) | Browser `MediaRecorder` dependent |
| Persistence | `localStorage` (`oamaru_1914_records_v1`, `oamaru_1914_achievements_v1`, `oamaru_1914_kiwi_grudge_v1`) | `localStorage` | `localStorage` |
