# The checks

Each check is written to fail on a fault that is in the game today, and to pass once the slice that repairs it is built (`behaviour.md` section 9). "Today" is main at 300474e; "94" is pull request 94 at 6a81fc0. The verdicts on main and on 94 are read from the code, not run: there is no hook yet to run them against the game.

Three kinds of check:

- **table**: on the generated tables alone. These run now: `python3 -I src/build.py` fails if one breaks.
- **unit**: a Node test on a pure function (`tests/people.test.mjs` style, no browser).
- **game**: in the headless game through `window.__oamaruQa`, stepping the simulation (QA.md workflow, `loadScenario`, `stepSim`).

## The hook the game checks need

`__oamaruQa.streetPeople()` returns one record per person who is out:

```
{ id, role, temper, zone, x, z, heading,
  activity,            // id of behaviour-tables.md section 1, or a response id
  variant,             // which variant of the gesture
  armHz,               // rate of the cyclic arm motion now, 0 when none
  armPhase,            // 0..1, where in its cycle
  spellStartS, spellEndS,
  event,               // id of the event overriding the row, or null
  gazeAt,              // "car" | "crash" | "partner" | "task" | "road" | ...
  headYawDeg, chestYawDeg,
  partnerIds,          // members of the conversation, [] when none
  posedThisFrame,      // did the drawing side compute a pose for this frame
  speaking }           // line id being spoken, or null
```

and `__oamaruQa.streetContext()` returns `{ dayType, hourBand, weather, road, lamps, shops, racePhase, phaseByZone }`.

`__oamaruQa.speechLog()` exists; each entry gains `lineId`, `situation`, `speakerId`.

## P: the faults Gilles named

| Id | Check | Kind | main | 94 |
|---|---|---|---|---|
| **P-1** | **Nobody cheers before the start.** Load the race at the grid, hold the car on the grid, step 30 s. At every sampled tick no person has an activity among `clap`, `wave_one`, `wave_both`, `call`. Same in pre-race with the car driven past the Criterion group at 15 mph. | game | fails: 68 people pump an arm in every mode (oamaruTraffic.ts:4174) | passes for the bodies (expected) |
| P-1t | The same on the tables: every phase row outside `race_start` and `race_finish`, and every event outside `racer_pass`, has nought for clap and wave. | table | n/a | runs now, passes |
| **P-2** | **Most people watch or talk while cars pass.** Race under way, sample every person inside their reach at the moment each racer passes, over one lap: clapping 12 to 20 in 100, waving 7 to 13, calling 2 to 6, watching or talking 60 to 75. | game | fails: 36 in 100 wave, nobody claps | close: about 16 clap and 10 cheer by its own tables; not measured |
| P-2t | The same computed from the tables over the three tempers. | table | n/a | runs now: 62 watch or talk, 16 clap, 9 wave, 4 call |
| **P-3** | **No two neighbours share an arm cycle.** For every pair within 2.5 m both in a cyclic gesture at the same tick: different variant, or rates at least 8 percent apart; and over any 6 s the correlation of their two arm angles is below 0.6. | game | fails: one rate (4.8 rad/s) and one size for all, index offsets only | expected to pass on rate; the correlation is not known |
| P-4 | **A gesture ends.** No person stays in one cyclic gesture longer than 5 s; between two gestures of one person at least 6 s. | game | fails: the cheering never stops | passes (expected: bursts of 1.5 to 4.8 s in spans of 6 to 10 s) |
| P-5 | **No flipping.** With four racers passing a point 3 s apart, no person changes between a gesture and a calm activity more than once in 10 s. | game | n/a | fails (expected): the mix switches on a distance |
| P-6 | **Talkers are paired.** Every person whose activity is `talk` has at least one partner within 1.6 m who lists them back; in a conversation exactly one member is in a speaking turn at a time. | game | fails: no pairing | fails: each draws speaking or listening alone |
| P-7 | **They look, and not together.** Drive past a group of 10 at 20 mph: at least half turn their heads to the car; the times of their first head movement span at least 0.5 s. | game | fails: nobody looks | head turn passes (expected); the spread is not known |

## V: voices

| Id | Check | Kind | main | 94 |
|---|---|---|---|---|
| **V-1** | **No cheer is spoken before the start.** Race held on the grid for 60 s: the speech log holds no line of a `race.pass.*` or `race.start` situation, and none of `RACE_SPECTATOR_CHEERS`. | game | fails: the cheers play on the grid (OamaruViewport.tsx:4991) | fails: 94 does not touch the voices |
| **V-2** | **A line does not repeat within the set time.** Two hours of play driven by a script: no `lineId` twice within 600 s; no pool gives the same line twice running; no slot takes the same value twice running. | unit and game | fails: cursors shared between pools can repeat a line; only identical text within 12 s is dropped | fails the same; pull request 88 repairs "twice running" only |
| V-2r | The same on the reference picker over `lines.json`. | table | n/a | runs now: `python3 -I src/picker_reference.py` |
| V-3 | **The speaker is a body.** Every ambient entry of the speech log has a `speakerId` of a person who was within 17.5 m, on screen or within 12 m, and whose role maps to the line's speaker kind. | game | fails: the viewport speaks, the role comes with the line | fails |
| V-4 | **Voice and body agree.** While a line of `race.pass.cheer` is spoken its speaker's activity is `call` or a wave; of `race.pass.clap`, `clap`; of `talk.*`, `talk`. | game | fails | fails |
| V-5 | **Only places that are there.** Every filled `{street}` is the street under the speaker; every `{place_here}` is within 40 m; no line text holds a capitalised word outside the allowed list. | table and game | n/a | the table half runs now in the build |
| V-6 | **The bank's rules.** At least 6 lines in every situation, 2 for every kind listed, 90 characters and 16 words at most when filled, no banned word, no duplicate, rude lines only in the two rude situations. | table | n/a | runs now in the build |
| V-7 | **The rude switch.** With rude gags off, no line with `rude: true` is ever offered. | unit | n/a | n/a |

## R: the clock, the calendar, the weather

| Id | Check | Kind | main | 94 |
|---|---|---|---|---|
| **R-1** | **The street follows the hour.** Thames Street on a weekday: people out at 03:00 are fewer than a tenth of those out at 10:30. | game | fails: the same 220 at every hour (MOOD.md G-01) | fails |
| R-2 | **Sunday is Sunday.** Sunday 10:30: nobody in `work` or `window`; fewer than half the people of a Wednesday 10:30. Saturday 20:00: Thames Street fuller than at any weekday hour. | game | fails | fails |
| R-3 | **The same people.** Raising the density never removes a person who was out; over a day each person's presence changes at most four times. | unit | n/a | n/a |
| R-4 | **Rain.** In rain no standing person is further than 1 m from under a veranda in Thames Street; walkers' mean speed is at least 10 percent above the dry mean; people in the open are fewer than 0.6 of the dry count. | game | fails: no difference | fails |
| R-5 | **They go home.** Eight minutes after the finish, fewer than 0.8 of the race crowd is still out; nobody is clapping 15 s after the last finisher. | game | fails: nobody leaves | fails: the race never ends for the crowd |

## E: events

| Id | Check | Kind | main | 94 |
|---|---|---|---|---|
| **E-1** | **A crash is noticed.** Hit a prop hard within 20 m of a standing group: within 1.5 s at least 9 in 10 have `gazeAt: "crash"`; their first reactions span at least 0.4 s; nobody within 8 m is closer to the crash 3 s later than before, except at most three who went to help. | game | fails: standing people do nothing | fails |
| E-2 | **The horn.** One squeeze within 15 m of a group: at least half glance; nobody claps or waves. | game | fails for standing people | fails for standing people |
| E-3 | **Stepping back.** Drive along the kerb at 15 mph, 1 m from it: every person within 1.2 m of the car's path has moved at least 0.4 m away from the road before the car is level, and is back within 8 s. | game | fails: nobody steps back; walkers freeze and face the car | fails |

## D: determinism and cost

| Id | Check | Kind | main | 94 |
|---|---|---|---|---|
| D-1 | **The same run twice.** Two runs with the same seed and inputs give the same `streetPeople()` at tick 12,000, field for field. | game | passes (expected: no random source) | passes (expected) |
| **D-2** | **Nobody is posed off screen.** In the cockpit view at the Criterion: every person with `posedThisFrame` is inside the camera's view; no more than 24 are posed at the full rate. | game | fails: every figure is animated on every tick | fails: tiers by distance from the car, no view test |
| D-3 | **The budget holds.** Saturday 20:00 with every place filled: the drawing budget of the reference views is not above today's, and the frame time of the people is reported by `frameStats`. | game | to measure | to measure |

## Order

P-1t, P-2t, V-2r, V-5 and V-6 run today, on the design's own data. The first game checks to write are P-1, V-1 and P-3, with slice 1 (the hook): they are the three faults this job was started for.
