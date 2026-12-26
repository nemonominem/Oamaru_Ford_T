# Oamaru 1914 — Platform Considerations (Desktop & Mobile)

**Version:** `v1.9.0` · **Related Docs:** [`GAME_DESIGN.md`](./GAME_DESIGN.md) · [`FIXES_AUDIT.md`](./FIXES_AUDIT.md) · [`IDEAS.md`](./IDEAS.md) · [`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md)

---

## Executive Summary

- **Desktop**: **Ready & Feature-Complete** — four clean UI layers (bottom-left `InstrumentPill`, live `LiveHandsStrip` for Horn/Ignition/Crank/Authentic 1914 levers, top-right `ObjectiveChip` + bottom-centre `CaptionLine`, and `Esc` Pause `WorkshopSheet`), full keyboard/mouse + Gamepad right-stick look control, `Simple` and `Authentic 1914` Model T physics, independent-angle WebM recording, Photo mode, and automatic hardware/software-GL scaling.
- **Mobile**: **Playable** (`src/components/MobileTouchControls.tsx`) — responsive touch-hold steering, pedals, ignition, hand-crank, horn, passenger pickup, 3-pedal handbrake cycling/levers, 1-finger canvas drag head-look, opt-in `Gyro Look`, `PauseButton` (`44px+`) opening the pausing `WorkshopSheet` without covering live touch controls, and automatic touch-aware UI hints (`OamaruViewport`, `passengers.ts`, `arthurTour.ts`). Portrait touch band, compass minimap, and proportional brass steering arc follow in Round 3b (`IDEAS.md` §12).

---

## 1. Desktop Platform

### Implemented Capabilities
- **Dual Driving Modes**: Switch between accessible `Simple` (automatic shifting) and `Authentic 1914` (`Shift` Low, `X` Reverse, `S` Brake, `Space` Park/Neutral/High hand lever, `Q/E` Spark Advance) inside **Pause → Driving** (`WorkshopSheet`, allowed while parked), with live per-device control summaries (`src/sim/controlSchemes.ts`).
- **Camera, Photo Mode & Recording**:
  - `1–4` switch instantly between Driver/Passenger Cockpit, Chase, Bonnet, and Cinema Director Orbit; **Camera** in `WorkshopSheet` launches **Photo Mode** (hides HUD chrome and displays `PHOTO MODE` / `REC · PHOTO MODE` badge).
  - **Conflict-Free Head-Look (Driver, Chase & Bonnet)**: Hold **Right or Middle Mouse** and drag (pointer lock while held with automatic `clientX/Y` fallback; springs smoothly back on release), or use hold-free pointer-lock mouse look, **on by default on devices with a fine pointer** (saved preference **Mouse Look (G)** in **Pause → Camera**, localStorage `oamaru_1914_mouse_look_pref_v1`; off by default on touch-only screens). The preference is separate from the live lock: `Esc` frees the pointer for this stint without touching driving controls, `G` re-engages or frees it, and launching, resuming from Pause or Help, or leaving Orbit re-engages it while the preference is on. In **Chase (`2`)**, head-look orbits the camera around the car. Hold **`B`** for a quick over-the-shoulder look-back (`±105°` toward last look side), press **`Z`** to recentre anytime, or use **Gamepad right stick** (`axes[2..3]`, deadzone `0.15`). A one-time desktop hint appears on first drive in Driver view. `Shift` remains unconditionally dedicated to the 3-Pedal Low pedal and arrow keys drive uninterrupted.
  - Video recorder captures WebM from any chosen camera angle independently of the live viewport camera (`720p @ 30fps` on hardware GL; `480p @ 15fps` on software GL).
- **Four-Layer Interface & Pause Workshop Sheet (`src/components/WorkshopSheet.tsx`)**:
  - **Layer 1 (`InstrumentPill`)**: Always-visible compact pill (`mph`, `L/H/R/N`, `PARK`, `HOT` overheat warning, `Throttle`/`Spark` in 3-Pedal, and `3rd of 11 · Lap 1 · clock` strictly in `Race` mode).
  - **Layer 2 (`LiveHandsStrip` / `MobileTouchControls`)**: Live driving controls (`Horn`, `Ignition`, `Crank`, and `3-Pedal` levers/pedals) stay outside the pause sheet so hands never freeze behind menus.
  - **Layer 3 (`ObjectiveChip` + `CaptionLine`)**: Single top-right objective chip docked under `1914 Map` (`Arthur · 21 m`, active tour/lesson/passenger/errand status) and strictly one bottom-centre `CaptionLine` (`Arthur > Prompt/Warn > Chatter/Baa-bara`).
  - **Layer 4 (`WorkshopSheet`, `Esc` or `Pause` button)**: Pauses simulation, audio, and speech synthesis cleanly (`window.__oamaruQa.snapshot().paused === true`) without altering gear or handbrake, with 5 tabs (**Journal** incl. 21 Heritage Plaques w/ `Drive Here`, Passengers, Errands, and 6 Milestones; **Driving** incl. Control Scheme, Steering Sensitivity, Touch Controls, and Key Guide; **Camera** incl. Driving View `1–4`, Mouse Look / Gyro head-turn, shared Record Angle, Photo Mode / `Save Postcard (F2)`, and `Record WebM`; **World** incl. Weather, `Day/Dusk/Night/Cycle` presets, Time/Season sliders, and Auto Weather; **Settings** incl. Audio, `Fun`/`Realistic` Graphics Quality, Full/Minimal HUD, `Controls (K)`, and About), plus `Reset Car / Restart Grid`, `Pre-Race / Race` switch (with confirm when leaving or entering Race), and `Main Menu`.
- **Safe Keys & Period Postcard Snapshots (`F2`, Hold `R`)**:
  - Pressing `F2` (or clicking `Save Postcard (F2)` in **Camera**) renders the active camera view synchronously onto an archival 1914 cream postcard mat.
  - Tapping `R` ignores accidental bumps; holding **`R` for `1s`** resets the Model T to the start on the wharf road.
  - **`HUD` (`KeyU`) & Optional Controls Overlay (`KeyK`)**: `KeyU` cycles **Full** and **Minimal** HUD while keeping `InstrumentPill` visible; `KeyK` (or **Settings → Controls (`K`)**) toggles the left/right device-aware `ControlsHintOverlay` (`keyboard`, `gamepad`, or `touch` glyphs), which also auto-shows on the first drive and fades out cleanly after ~8 s of driving (`oamaru_1914_controls_overlay_pref_v1` / `_seen_v1`).
- **Visual Polish & Cinematography** (aligned with `GAME_DESIGN.md` §3 & `plans/visuals/PLAN.md`):
  - Procedural outdoor sky-dome, height-layered harbour fog, animated harbour water shader, weathered limestone facades, open shopfronts, trees and shrubs from one picture atlas with their shade, and painted flower beds—explicitly avoiding town-wide bloom.
  - Natural local-accent voices (`en-NZ`, `en-AU`, `en-GB`, `en-SC`) prioritizing neural/natural speech over robotic synths.

- **Frame-time readout (`C-096`)**: `?fps=1` shows fps, p95 frame interval, p95 work time and a verdict against the 60 fps target / 30 fps floor (`tools/assets/PLAN.md` §5.1); `__oamaruQa.frameStats()` returns the same in QA mode.

### Known Desktop Polish Items (`not done`)
- In-app multi-photo gallery viewer (`IDEAS.md` §6).
- Custom keyboard remapping UI.
- Finer trackpad wheel sensitivity scaling in Orbit mode.

---

## 2. Mobile & Touch Platform

### Implemented Capabilities (`src/components/MobileTouchControls.tsx`)
- **Automatic & Manual Activation**: Auto-enables on coarse-pointer devices, touchscreens, or viewports `< 900px`, with a manual toggle inside `WorkshopSheet` → **Driving**.
- **Pointer-Capture Touch Hold Controls, Input Release & Haptics**:
  - `44px+` minimum targets (`touch-none select-none`) with context-menu suppression, `viewport-fit=cover` safe-area support (`index.html`), and tactile `navigator.vibrate` haptic pulses on steering, pedals, horn, ignition, crank, passenger, and handbrake taps.
  - All held keyboard and touch inputs release automatically on `blur`, `visibilitychange`, `pagehide`, `pointercancel`, `orientationchange`, and Pause.
  - Portrait phones/tablets reserve a solid Edwardian bottom dash band beneath the 3D viewport (`C-023`); landscape touch layouts anchor clusters in the bottom-left and bottom-right corners with safe-area padding. Steering defaults to the proportional spring-return brass arc pad (`C-024`) with a persisted `Left / Right` option in `WorkshopSheet` → **Driving**, paired with Horn, Ignition/Crank, 3-Pedal `Thr`/`Spk` steppers, Reverse, octagonal Stop Brake (`U-007`), Drive/Low, Passenger Pickup/Drop, and Handbrake cycle (`Park / N / High`). Phone viewports also render a `76×76 px` North-up compass minimap with an active objective/race next-turn cue (`C-021`, tap opens pausing **Journal**).
  - **One-Finger Canvas Head-Look, Opt-In Gyro & Touch-Aware Hints**: Touch-dragging directly on the 3D viewport (outside `MobileTouchControls` buttons, tracked by `pointerId`) pans Driver/Chase/Bonnet head-look (`±105°` yaw, `-28°..+38°` pitch) and springs back cleanly on release; an opt-in **Gyro Look** toggle in `WorkshopSheet` → **Driving** enables relative `DeviceOrientationEvent` head-look; and when `MobileTouchControls` is active, hotkey prompts automatically switch to on-screen touch button and `"Drag to look around"` hints.
- **Pausing Workshop Sheet**: Opening `WorkshopSheet` pauses the simulation and hides live touch controls so sheets never cover active drive buttons (`C-020`).

### Remaining Mobile Gaps (`not done` / `partial`)
| Priority | Item | Current Reality | Roadmap Ref |
|---|---|---|---|
| High | Warm-engine one-tap crank & wider pedal tolerance | Uses desktop cranking/blip windows | `IDEAS.md` §4, §12 |
| Medium | Gyroscope tilt steering (opt-in) | Head-look gyro opt-in shipped; steering gyro not implemented | `IDEAS.md` §12 |
| Low | URL-hash state bookmarking | Uses `localStorage` for trial records & milestones | `IDEAS.md` §12 |
| Low | PWA `manifest.json` & offline service worker | Not yet added to `public/` / `index.html` | `IDEAS.md` §12 |

---

## 3. Cross-Platform & Rendering Matrix

| Capability | Desktop (Hardware GL) | Desktop (Software GL Fallback) | Mobile / Touch |
|---|---|---|---|
| Control input | Keyboard + Mouse + `LiveHandsStrip` + `WorkshopSheet` | Keyboard + Mouse + `LiveHandsStrip` + `WorkshopSheet` | `MobileTouchControls` + `WorkshopSheet` |
| Driving modes | `Simple` & `Authentic 1914` | `Simple` & `Authentic 1914` | `Simple` & `Authentic 1914` (incl. Lever cycle & `Thr`/`Spk` steppers) |
| Pixel ratio cap | `1.5×` (`Fun`) / `2.0×` (`Realistic`) | `1.0×` (shadows & AA off) | `1.5×` / `2.0×` (or `1.0×` if software GL) |
| Video recording | `720p @ 30fps` WebM (any angle) | `480p @ 15fps` WebM (any angle) | Browser `MediaRecorder` dependent |
| Persistence | `localStorage` (`oamaru_1914_records_v1`, `oamaru_1914_achievements_v1`, `oamaru_1914_kiwi_grudge_v1`) | `localStorage` | `localStorage` |

