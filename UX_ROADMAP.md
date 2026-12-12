# UX roadmap (controls and interface), from the 30 Nov 2026 Monica tournament

Source doc (full design, wireframes, key map, rationale): https://claude.ai/artifact/CN7YGeBbgTZQQ3S3pEAvTs
Approved by Gilles on 2026-11-30 for the regular QA passes: all three rounds, in order A, then B, then C.
This includes the 3-Pedal key changes and the Arthur lesson changes, which touch TOUCHES.md; cite this approval in each issue.

## How runs use this file
- It is the backlog for S4 whenever the QA queue is clear: no open P0/P1, and the previous round verified in L2.
- Before prompting Gemini, log the round's items in ISSUES.md as C- entries (category UX), each with its acceptance check below.
- One round = one S4 plan, S5 review, S6 go, then the S6b republish gate, as for any fix round. Bump the minor version per round.
- S5 review must check the plan against the source doc's "Where the models disagreed" table: those calls are final unless Gilles changes them.
- Record progress per item in the Status column. Statuses: todo / logged C-NNN / planned / fixed-unverified / verified.

| # | Change | Effort | Round | Acceptance check (QA.md / __oamaruQa) | Status |
|---|---|---|---|---|---|
| 1 | Independent instrument pill (mph, gear L/N/H/R, park; radiator only as HOT warning; place/lap/time only in Race); Control Dock closed by default | S | A | Pill visible at 1280x800, 768x1024, 375x812, 844x390 with controls hidden and after U | verified C-017 (v1.9.0, 2 Dec) |
| 2 | One caption line (priority Arthur > prompt > street chatter) plus one objective chip ("Arthur · 21 m"); remove the Arthur banner and the in-game title/date line | S | A | Never more than 1 caption node at once; nothing over the top-centre 40% | verified C-018 (v1.9.0, 2 Dec) |
| 3 | Release all held inputs on blur, visibilitychange, pointercancel, pause, rotation | S | A | Hold W, blur, refocus: speed decays, no stuck input | verified C-019 (v1.9.0, 2 Dec) |
| 4 | Settings, map and controls open as sheets that pause the game; never overlay live touch controls; pause does not change handbrake/gear | S | A | At 375x812 and 768x1024 any sheet sets paused=true; drive buttons never covered while unpaused | verified C-020 (v1.9.0, 2 Dec) |
| 5 | Phone minimap becomes a 68-84 px brass compass plus next-turn cue; tap opens full paper map | S | A | Map area <= 8% of screen at 844x390 | verified C-021 (3b, v1.9.1, 7 Dec) |
| 6 | Safe keys: hold R 1 s to reset; F2 alongside F12 for postcard; graphics quality moved to settings (F freed); start card = Learn with Arthur / Free drive / Race, key table removed | S | A | Tap R does not reset; F2 saves a postcard | fixed-unverified C-022 (v1.9.0; hold-R re-test pending) |
| 7 | Reserved touch zones: portrait = 3D view ends above a dash band (phone and tablet); landscape = corner anchors; safe-area insets | M | B | Bounding-rect test: no overlay intersects touch controls at the 4 viewports | planned C-023 (3b) |
| 8 | Proportional spring-return horizontal steering pad (~150 px, brass arc); Left/Right buttons as option; tilt off by default | M | B | >= 5 distinct steering values across a drag; steer + Brake simultaneously | verified C-024 (3b, v1.9.1, 7 Dec) |
| 9 | Dock content moved into pause sheet tabs (Map & Journal, Driving setup, Camera & Postcard, Settings, Reset, Title); Control Dock and Move bar deleted; Photo mode for orbit recording | M | B | Old dock element absent | verified C-025 (v1.9.0, 2 Dec) |
| 10 | Context prompt in last-device glyphs; action-gated Arthur lesson with brass ring on the live control, Show me / Skip / Replay, hints return after repeated mistakes; no auto-drive to Arthur | M | B | speechLog: no Arthur step advances without its input event | todo |
| 11 | 3-Pedal: keyboard Left Shift = low pedal (W unbound with hint), S = brake, hold X = reverse pedal, Space = hand lever, wheel or T/G = throttle (latched), Q/E spark; touch cockpit with spark lever left edge, throttle right edge, Low/Rev/Brake pedals with neutral notch, parked start panel (ignition + hold-to-crank, spark-driven kickback warning); assists auto-spark / no-kickback / no-boil / wide clutch | L | C | 3-Pedal start-to-High lap by touch alone at 844x390; keyboard map as listed | todo |
| 12 | Gamepad (LT brake and RT drive/low in both schemes, LB reverse, B park/hand lever, A interact/hold-crank, X horn, Y camera, D-pad levers in 3-Pedal), remapping with conflict warning, text scale 100/125/150, mirrored touch, reduced motion | M | C | Pad disconnect releases inputs; remap conflict warning shown | todo |

Never bind Ctrl or Tab. Portrait: full WASD; 3-Pedal allowed with a dismissible "Landscape is the better drive" card.
