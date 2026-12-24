# B. Car and tyre model (main 300474e)

Tags: READ = seen in code. RUN = measured on an unmodified copy of `src/sim` under `/tmp` (bun, offline, `three` stubbed, built-in contacts, 1/120 s ticks, the flat spots of `tools/tyreGrip/slides.mjs`). DOC = stated in a doc. INFERRED = reasoned.

## 1. How it works now

One tick (`stepVehiclePhysics`, physics.ts:257):
1. Input: `App.tsx:365-408` writes `controlsRef` on key and touch events. Steer is -1/0/+1, throttle and brake 0 or 1; only the touch arc is analogue. No code reads a gamepad stick or trigger for driving (READ).
2. Simple mode (316-352): W = LOW under 11.5 mph, else HIGH; no key = neutral; S = brake above 0.8 m/s forward, otherwise reverse.
3. Engine (163-187, 380-407): rpm is 28% throttle target + 72% road speed (400); thrust x `clutchSlipFactor` up to 1.35 (403).
4. Ground (449-495): 7 `getTerrainSample` calls; grip per axle is the mean of its two wheels. Front/rear load from the demanded force (531-538), rear lock test (540-543), speed snaps (558-563).
5. `solveTyres` (578-599) gives u, v, yaw rate; `mover.moveCar` (659) lets Rapier move the car in plan; water hands over to `harbourPlunge` (669-674).
6. Body (829-855): height on one spring; pitch and roll rate-limited towards the ground angle plus an acceleration term.
7. Drawing (`OamaruViewport.tsx:5204-5239`): the last tick's state, no blending; hub height from `compression`.

| Quantity | Code | Real 1914 Touring |
|---|---|---|
| Mass | 580 kg, constant; occupants add 0 (29) | 540-700 kg empty; exact figure unsure |
| Wheelbase, track, wheel radius | 2.54, 1.42, 0.38 m (31-33) | 100 in, 56 in, 30 in tyres: match |
| Weight front/rear, CG height, yaw inertia | 48/52, 0.66 m, 823 kg m2 (35-38, 80) | unsure |
| Lock; tightest circle | 0.56 rad; radius 4.16 m at mid-car (RUN) | unsure |
| Steering wheel as drawn | 2.2 x road-wheel angle (Viewport 5213) | 4:1, unsure |
| Engine (163-186) | 127 Nm at 1,040 rpm, 20.4 hp at 1,600, 8% torque at closed throttle | 20 hp at 1,600, about 112 Nm at 900 |
| Gears (380-383) | LOW 2.75, HIGH 1, REV 4, axle 3.63 | match |
| Top speed (RUN) | 46.4 mph macadam, 42.6 gravel | 40-45 |
| 0-10 / 20 / 30 mph (RUN) | 0.93 / 3.0 / 5.6 s macadam, peak 0.54 g; gravel 1.4 / 3.8 / 6.8 s | unsure; I believe over 10 s to 30 |
| Brakes (39-40) | 3,450 N pedal, 4,500 N lever, rear only | rear only: match |
| Stop from 20 mph, S key (RUN) | 14.8 m macadam (0.27 g), 17.7 m wet, 18.1 m gravel (0.22 g) | unsure |

Grip dry / drop wet / drop snow / rolling drag (53-59): macadam 0.84 / 19% / 38% / 0.020; cobbles 0.74 / 37% / 46% / 0.025; gravel 0.60 / 20% / 36% / 0.036; wharf 0.76 / 26% / 40% / 0.018; grass 0.50 / 28% / 35% / 0.055; mud 0.34 / 29% / 36% / 0.088; water 0.15 / 0 / 0 / 0.45.

Cost (RUN): 4.6 us a tick on a road, about 30 us on grass; under 0.06 ms a frame. Trivial.

## 2. Faults and gaps, by what the player feels

1. **Uneven motion every frame.** Whole ticks, nothing blended (fixedTicker.ts:30, Viewport 5204). RUN of the real ticker with display stamps at exactly 60 Hz: 1, 2 and 3 ticks a frame, a third each: 11 / 22 / 34 cm a frame at 30 mph. 120 Hz: 0 / 1 / 2. 30 Hz: 3 / 4 / 5. At 59.94 Hz: 2 ticks in 99.8% of frames. INFERRED for his Mac.
2. **The body leans the wrong way on a cross slope or kerb.** `terrainRoll` (849) has the opposite sign to `cornerRoll` (852) and to the draw call. RUN: parked across the 12.9% Quay Road grade, downhill tyres 141 mm in the air, uphill 151 mm in the ground; sign flipped, 11 mm all round. Astride a 144 mm kerb: 6.0 deg wrong, -67 / +172 mm. No test reads roll.
3. **Front wheels float on a climb.** The hub offset (Viewport 5217, physics 491) repeats the slope the pitch already covers: 103-108 mm above the road on 13% (RUN).
4. **S turns into reverse with no pause** (327-336). RUN: stop from 20 mph, keep S down, 3 s later -14.5 mph. On an 11% hill with no key the car rolls back to -4.4 mph in 3 s; S then takes it to -20.1 mph.
5. **Every brake press locks the rear wheels.** Demand 3,450 N against a lock threshold near 1,485 N on dry macadam (INFERRED); locked through 100% of every stop on every surface (RUN). Brake at 0.4 stops shorter (gravel 15.0 against 18.1 m); no key gives 0.4.
6. **A held steer key is past the grip from 12 mph on macadam, 10 on gravel** (RUN). Full lock in 0.2 s (512); a front slide shows within 0.05-0.15 s at 15-30 mph.
7. **The gearbox has no character** (RUN). No engine braking: the Quay Road descent ends at 24.4 mph in neutral, 26.0 in HIGH, 26.3 in LOW at closed throttle. No stall: the rule (409-416) needs 220 rpm, the floor is 345; HIGH from rest reaches 21.4 mph in 5 s and creeps at 0.067 mph for good at closed throttle. The 12.9% gravel climb is taken in HIGH from 11.5 mph, gaining speed to 30.8. Cause: lines 400, 403.
8. **The road surface is not felt.** `getTerrainSample` passes `skipPotholes = true` (terrain.ts:1012): the 18 potholes (0.13-0.16 m) move the body 0.3 mm, steer pull 0 (RUN). Roughness is a sine of wheel angle (477-480), 1.09 m long on every surface: pitch flutter 0.85 deg macadam, 1.67 cobbles, 1.25 gravel; nothing reaches grip or speed. A 144 mm kerb square on at 25 mph costs 0.3 mph, impact 0 (RUN). Gravel is macadam at 0.71 x grip: no variation, locked wheels 0.82 x as on every surface. Mud: 146 of 1,168 cells can hold the car; the rest lie under or beside the "Harbour St North Arcade" collider (RUN).
9. **Turns about its middle.** RUN, 4 mph at full lock: mid-car slides 0.000 m/s, the rear axle 0.547 m/s (17 deg), slip shown 0. The tail corner swings 0.30 m outside the car's side (0.02 m with a true rear axle); the nose needs 0.45 m less room (INFERRED).
10. **Body motion is cosmetic.** Load moves front/rear only (clamp 0.24), never left/right; two wheels on the verge pull nothing. Pitch and roll are rate-limited, capped at 3.4 and 5.2 deg, no rebound. No tip or wheel lift (track / 2h = 1.08 g against grip 0.84; Rapier body turns in yaw only, rapierWorld.ts:163). No sideways slope force (DOC): up to 5% on roads, 284 N. The hand brake creeps 0.71 m in 10 s at 13% (558 holds under 650 N only).
11. **Dead stops:** 558, 561, 629-634, 787-794, drag threshold 521; on the built-in rules `scrubSolidHit` halves the whole speed on a hit over 1.65 m/s inbound (122-125).
12. **Frame rate, clock, replay.** No `Math.random` or wall clock in physics, tyres, terrain, harbourPlunge, contacts, ticker (READ). `updatesAt60Hz`: one user, oamaruTraffic.ts:4130. Off the tick: hand throttle +0.02 per key repeat (App.tsx:405); wetness and snow on frame time (Viewport 4076-4077). Replay holes: `wheels[].spinAngle` reset on restore (3660-3667) though it feeds height, pitch and roll; `plunge`; `staticContact*`; the ticker's remainder.

## 3. Proposed changes, ranked

| # | Change | Player gains | Size, risk | Proof (invariant) | Must not break |
|---|---|---|---|---|---|
| 1 | Draw the pose blended between the last two ticks | Smooth motion at 60 and 30 | S car and camera, M with traffic; low | "A steady display gives steady motion": stamps at 30, 60, 120 Hz, drawn step varies under 5% | Tick-for-tick sameness, `stepSim` |
| 2 | Roll sign; hub offset relative to the tilted body | Wheels on the ground | S; low | "Every tyre meets the drawn ground": within 20 mm along and across 12.9%, astride a kerb, flat | Outward lean in bends, camera roll (1632-1634) |
| 3 | S brakes to rest and holds; reverse on a fresh press | No surprise reverse | S; low | "S never adds speed to a moving car" | Arthur's tour, scenarios with `brakeInput` |
| 4 | Ramp key brake and key steer by speed; read gamepad axes | Keys stay inside the grip | M; changes a feel he approved (ISSUES 646) | "A tap of S at 20 mph does not lock"; "A held at 25 mph shows no slide for 0.3 s" | The BEFORE table |
| 5 | Engine drag at closed throttle, no thrust bonus, rpm tied to the wheels, stall | Low gear matters; hills are work | M; rivals' pace, auto-shift needs hysteresis | "Closed throttle in gear slows more than neutral"; "HIGH from rest stalls"; "13% in HIGH loses speed"; top speed 40-45 mph | Tour lap, `engineVoice` ranges, cooling |
| 6 | Potholes and per-wheel height in the physics; gravel grip varied by position; locked factor per surface | Gravel and holes felt | M; energy test | "A pothole is felt": drop over 30 mm, pull over 0.02 rad, 0.2-1 mph lost, same every run | C-014 no-gain |
| 7 | Sideways slope force through `sideForce`; brake holds on any road grade | Camber, hill starts | S; low | "Parked across 13% with the brake stays; coasting across 5% drifts downhill" | No-gain |
| 8 | Sprung roll and pitch; left/right load; wheel-lift flag | A body that rocks | M-L; medium | "One overshoot, settled in 1.5 s"; "no axle over grip" per wheel | Energy tests |
| 9 | Rear-axle pivot | Nose leads, tail follows; 0.28 m less tail swing | L; high | "Rear tyres do not slide in any turn within the grip" | See below |

Cost of 9: heading is unchanged (INFERRED: yaw rate = speed x tan(steer) / wheelbase either way); mid-car's path moves up to 0.19 m. Touched in `tests/tyreGrip.test.mjs`: the BEFORE table, "silent within the grip" (`rearSlide`, tyres.ts:148), the no-gain proof (`rearCurvature`, 87, 123), "comes to rest at lock", the `wantedV` contract of the 20,000-moment test. Also the 58 contact scenes and Arthur's line. Do it last.

## 4. Code against docs

- `IDEAS.md:55` lists engine braking as done; torque is never negative (167-186).
- `GAME_DESIGN.md:30` lists deep potholes under traction; the physics skips them.
- `GAME_DESIGN.md:95` has an engine "stalled" state; the lugging stall (409-416) cannot trigger.
- `controlSchemes.ts:86-104`: gamepad driving bindings that no code reads.
- `fixedTicker.ts:2-3`, "the same result at 30, 60 or 144 frames": true of state, not of drawn motion.
- physics.ts:27, "single authoritative table": `terrain.ts:1023-1055` holds a second copy of grip and drag, read by nothing; three table rows are unread (48-51).

## 5. Only on his Mac, with real input

1. 30 mph along Harbour St in chase view: stutter or not; note the display rate, log ticks per frame for 10 s.
2. Park across Quay Road near z 93, then with two wheels on a kerb, orbit view: which way the body leans, which tyres float.
3. S held through a stop; S on the Wanbrow climb after rolling back.
4. A and D held at 15, 25, 35 mph on Thames St and on the summit gravel: is the scrub sound constant, is the turn enough.
5. W from rest: is 0-20 mph in 3 s a 1914 Ford. Authentic mode: pull away in HIGH; descend Quay Road in LOW at closed throttle.
6. Full lock out of a kerbside stop beside a dray: does the tail strike.
7. Gravel against macadam at 25 mph, sound off: can he tell them apart.
