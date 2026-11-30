# Implementation Plan — Pre-Race Mechanic Passenger Tour, `Shift + Arrow` Head-Look & Persistent Nocturnal Kiwi Grudge

**Status:** Executed (`v1.6.0`) · **Related Docs:** [`TOUCHES.md`](../../TOUCHES.md) · [`GAME_DESIGN.md`](../../GAME_DESIGN.md) · [`PERSONALITIES.md`](../../PERSONALITIES.md) · [`PLATFORM.md`](../../PLATFORM.md)

---

## 1. Goals & Confirmed Design Decisions

1. **Mechanic Arthur's Pre-Race Guided Tour Lap (Player in Passenger Seat)**:
   - **Entry Choice**: Entering **Pre-Race** from the opening Start Shield or switching into Pre-Race from the Control Dock prompts **Ride with Mechanic Arthur** (guided tour from the left-hand passenger seat) vs. **Drive Solo** (immediate driver's seat control).
   - **Startup Demonstration (`intro`, `~13.4s`)**: Arthur sits at the right-hand wheel (`x = -0.23`), introduces himself, and live-actuates the brass ignition coil box, spark retard & hand throttle levers, hand crank, planetary pedals (`Low`, `Reverse`, `Brake`), and handbrake/High clutch with glowing emissive highlights.
   - **Full Autonomous Circuit Tour (`driving`)**: Arthur drives a full 6-leg Oamaru circuit lap via real Model T physics (`Low` gear on Cape Wanbrow, `High` gear on straights), sharing voiced local gossip, building & animal commentary, the dry aside that locals wouldn't mind if you clipped **Angus the Highland bagpiper**, and a clear warning about **nocturnal Kiwis** (only pop up at night, impossible to hit, town chases you, remembers you, fires warning shots, and lobs Māori lances).
   - **Arrival-Line Handover (`handover`, `3.2s`) & Instant Skip**: Stopping back under the Harbour Street Start/Finish banner—or clicking **Take Wheel Now** at any point—steps Arthur out onto the kerb waving while the player walks around the brass radiator nose into the right-hand driver's seat.

2. **`Shift + Arrow` Head-Look (Left, Right, Up, Down)**:
   - **Hold-While-Shift / Recenter-on-Release**: Holding `Shift` + `ArrowLeft / ArrowRight / ArrowUp / ArrowDown` turns and tilts the camera (`±105°` yaw, `-28°..+38°` pitch) in Driver Cockpit, Passenger Tour Cockpit, and Bonnet views, holding the gaze angle as long as `Shift` remains pressed and smoothly recentering (`THREE.MathUtils.damp`) when `Shift` is released.
   - **Conflict-Free Arbitration**: While `Shift` is held, Arrow keys exclusively control head gaze (suppressing arrow steering/throttle so `WASD` still drives smoothly), and the 3D occupant `headPivot` turns in sync.

3. **Persistent Browser-Stored Nocturnal Kiwi Grudge**:
   - **Storage Key**: `localStorage['oamaru_1914_kiwi_grudge_v1']` stores `{ active, stuckLances }`.
   - **Persistence Rules**: Survives daytime/night transitions, `R` vehicle resets, Race→Pre-Race transitions, and full page reloads; paused cleanly during Arthur's guided tour.
   - **Resolution**: Cleared only by pulling up to a complete stop (`dist < 9.5m && speedMph < 2.5`) beside **Constable Finch** at the Thames North Speed Trap.

---

## 2. Module Architecture

- **`src/sim/types.ts`**: `ArthurTourPhase`, `ArthurTourHudState`, `HeadLookInput`.
- **`src/sim/arthurTour.ts`**: `loadPersistedKiwiGrudge`, `savePersistedKiwiGrudge`, `clearPersistedKiwiGrudge`, and `createArthurTourController` (startup beats, 10 distance-paced circuit commentary beats, pure-pursuit autonomous Model T steering/pedal/gear controller, and 3.2s handover state machine).
- **`src/sim/modelTGeometry.ts` & `src/sim/characterModels.ts`**: Right-hand `arthurDriverRig`, seated left-hand `playerPassengerRig`, standing `handoverArthurRig` / `handoverPlayerRig`, `setOccupantMode`, `updateOccupants`, and head-look rotation offsets on `KiwiDriverRig.updatePose`.
- **`src/sim/passengers.ts`**: `setArthurTourActive(active)` hides kerbside Mechanic Arthur while he is driving the tour.
- **`src/sim/oamaruTraffic.ts` & `src/sim/streetVoices.ts`**: Hydrates/persists Kiwi grudge via `localStorage`, suppresses chases/kiwi spawns during Arthur's tour (`setArthurTourSuppressGrudge`), and adds angry `'kiwiGrudgeRemembered'` callouts.
- **`src/components/StartShieldModal.tsx`, `src/App.tsx`, `src/components/OamaruViewport.tsx`**: Pre-Race choice UI, conflict-free `Shift + Arrow` input wiring, head-look camera & handover glide, Arthur tour bottom caption bar with **Take Wheel Now**, and `"Oamaru Remembers · Kiwi Grudge"` alert banner.
