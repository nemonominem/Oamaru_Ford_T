# How the people in the street behave

Design for later building passes. No code of the game was changed. Looked at: main 300474e and pull request 94 at 6a81fc0 (the bystanders' fix, C-141), both on 24 Dec 2026. Main moved that evening; check `today.md` against the head you build on.

Gilles, 24 Dec 2026: "previously they moved like automatons. Also some were cheering moving their arm up and down like tin toys, even in pre-race when people should largely go about their business." And: "or two arms, or clapping, or just being normal and looks at the scene, talking to each other. It's not a Nurmberg rally!" 15 Dec: vary repeated lines, and "more generally allow variable sentences in the game".

Files of this design:

| File | What it holds |
|---|---|
| `today.md` | What people do now, read from the code |
| `behaviour.md` | This paper: the rule and how the parts fit |
| `behaviour-tables.md` | Every table, built from `src/behaviour.json` |
| `lines.md`, `lines.json` | The line bank, built from `src/situations.json` and `src/parts/` |
| `tests.md` | The checks that fail on today's faults |
| `review.md` | What three fresh reviewers changed in the lines |
| `src/` | The sources, the rules for writers and the build |

Every number is a design value unless its row cites a HISTORY.md finding. A design value is there to be tuned on screen; the tables are built so that tuning one is a one-line change that the build checks.

## 1. The rule in five lines

1. One clock and one calendar. Day type, hour, weather and the state of the race make one street phase for each zone, from one table. Bodies and voices both read it.
2. The phase, the zone and the person's role give who is out and a row of shares: so many in 100 walk on an errand, talk, look in a window, watch, wait, work, mind a child.
3. Each person has a seed. Their time is cut into spells of their own length. At the start of a spell the seed draws one activity from the row, unless a neighbour or a missing partner rules it out.
4. An event (a car heading at them, a crash, the horn, a racer or the Ford going by, a train) overrides the row for the people it reaches, each after their own delay and for their own time.
5. A pose is a pure function of seed, activity and tick. It is computed only for people who are near and on screen. Clapping, waving and calling exist only in the rows of a race that is under way.

## 2. The pipeline

```
game clock, 1914 calendar, weather, race state
        |
        v
StreetContext   (one function: day type, hour band, weather, road, lamps, shops, race phase)
        |                                   src/sim/townRhythm.ts, planned in MOOD.md section 0
        +--> phase of each zone  ----------> density (who is out)  ---> presence of each person
        |                                    shares  (what they do) -+
        |                                                            |   x zone factor
        |    per person, fixed for life: seed -> role, temper,       |   x role, temper
        |    tempo, delays, stances (behaviour-tables.md 5.3-5.5)    |   x weather factor
        |                                                            v
        |    events this tick: contact, danger, crash, horn,   activity of the spell
        |    racer or Ford in reach, train  ------------------> or the response to the event
        |                                                            |
        |                                                            v
        |                                             pose(seed, activity, tick)   only near and on screen
        |
        +--> line picker: situation -> a body that fits -> a line of that body's kind -> slots filled
                                        (the body plays the gesture; the caption names the role)
```

Composition rules, in the order they apply:

1. **Phase.** `phaseOf(zone, context)` returns one row id. Day type picks the set (weekday, Thursday afternoon, Saturday evening, Sunday, race day); the hour picks the row inside it. Hour bands blend over ten minutes of game time on each side, so the street does not change on the stroke.
2. **Presence.** A person is out when `hash(seed, "presence") * 100 < density(zone, phase) * weatherDensity`. The number is fixed, so a higher density adds people and never swaps them, and the same people go home first.
3. **Weights.** `weight(a) = share[phase][a] * zoneFactor[zone][a] * temperFactor[temper][a] * weatherFactor[weather][a]`. Then the zone's floor is applied (a wharf at work keeps 55 in 100 working whatever the shops do) and the weights are brought back to 100.
4. **Vetoes.** An activity is struck out when what it needs is missing: `talk` without a free partner within 1.6 m, `window` without a window, `mind` without a child or dog, `work` for a role that does not work, any gesture that the neighbour rules forbid (section 5).
5. **Draw.** `pick(weights, hash(seed, spellIndex))`. The spell lasts the activity's own time (table 1) times the person's `spell_factor`.
6. **Events.** The highest-ranking event that reaches a person replaces the row with the event's responses, after the person's delay, for the person's hold time. When it ends the interrupted spell resumes if it has time left; otherwise a new one is drawn.

Nothing in this chain uses `Math.random` or the frame time. Given the same seed and the same inputs, a replay moves every arm the same way.

## 3. The phases

The full rows are in `behaviour-tables.md` sections 2 and 3. What each one is for:

### 3.1 An ordinary weekday, by hour

Nine rows from night to evening, after MOOD.md 4.2. At night two people in a hundred places are filled. From 6 the men walk to work and the first carts are about. From 8 the shops open and children go to school. Nine to noon is the busiest: 65 in 100 places filled in Thames Street, of whom 42 walk on an errand, 18 stand talking in twos and threes, 12 look in a window, 12 work, 8 wait, 4 watch the street, 4 mind a child or a dog. A lull at midday. Children and dogs from 3. Walking home from 5. A thin evening.

Nobody claps, waves or calls out in any of these rows; the build refuses a table that says otherwise.

Day types on top: Tuesday puts more farmers in town (the Waiareka sale, H-065); Thursday afternoon the shops are shut and people stroll (H-028), while the warehouse streets and the wharf work on; Saturday evening every place in Thames Street is filled until 10, mostly strolling, talking and looking in windows (H-026).

When the Ford goes by on such a day (event `car_pass`): whether a person turns at all is drawn from their role's curiosity (a boy 0.95, a working man 0.5). Of those who turn, 38 glance and carry on, 28 follow it with their head, 8 stop walking to watch it pass, 6 point it out, 3 lift a hand in greeting once. Then they go back to what they were doing.

### 3.2 Race day before the start

Every place is filled. 40 talk, 20 watch the road, 12 wait, 8 mind a child or dog, 8 are still arriving, a few look in windows or stroll, 2 in 100 lift a hand to someone they know. Nobody claps or waves. The marshal and the constable work the rope. Spoken lines come from `race.before.*` only.

### 3.3 The start

Only for people who can see the grid (within 90 m, clear line), from 5 s before the flag to 10 s after the first car moves: 52 watch, 18 clap, 8 keep talking, 8 wave (6 with one arm, 2 with both), 6 call out, 6 mind a child. Each starts after their own delay, so the applause spreads from the grid outward and is never a single beat. Everyone else on the circuit stays in "before" until the first car reaches them.

### 3.4 Cars passing

Between cars (row `race_between`) people are a waiting crowd: 44 talk, 26 watch the road for the next one, 10 wait, 7 mind a child or dog.

When a racer comes inside a person's reach (event `racer_pass`): 50 watch it pass, 12 keep talking with at most a glance, 16 clap, 7 wave one arm, 3 wave both, 4 call out, 5 hold a child, 3 step back. The tempers bend this: a lively person claps and waves more, a sociable one keeps talking. Over the crowd of today the build computes 62 in 100 watching or talking, 16 clapping, 9 waving, 4 calling, and fails if these leave the bands in `src/behaviour_tables.py`.

Reach is a time, not a distance: a person notices a car when it will arrive in 2 to 5 s (their own value), from no further than 60 m, and holds it 1.5 to 4 s after it has passed. Attention rises and falls smoothly, and a person draws once per pass. This replaces the 13 to 30 m distance of pull request 94, where a car crossing the line flips the mix at once. A second racer arriving while attention is still up does not start a new draw: the person finishes the burst, watches, and may draw again only after their own gap of 6 to 10 s.

A gesture is a burst: clapping 2.4 to 4.8 s, a wave 1.5 to 3.2 s in two to four beats that die away, both arms for one or two beats. Then the person watches. Nobody pumps an arm for the length of the race.

The carnival has animal entrants (HISTORY.md L-001). They count as racers for reach; the lines for them are `race.pass.entrant`.

### 3.5 A crash nearby

Event `crash`, within 40 m of an impact above the crash threshold, on any day. Everyone looks, each after 0.15 to 0.9 s, so heads turn as a wave outward from the crash. Then, of 100 reached: 40 stand and stare, 15 step back (only within 8 m), 15 crane or step forward to see, 10 put a hand to the mouth, 8 call out, 6 pull a child behind them or shorten a dog's lead, 4 walk fast toward it and stop three metres short (men, three at most), 2 have not noticed. It lasts 8 to 20 s per person. For the next minute the talk share doubles: they are talking about it. Lines: `race.crash.gasp` in the first two seconds, `race.crash.concern` to 15 s, `race.crash.after` to a minute.

### 3.6 After the race

A car crossing the line (row `race_finish`, 5 to 12 s per finisher, in sight of the line): 34 clap, 34 watch, 11 wave, 6 call out. Fifteen seconds after the last interest, row `race_after_1` for two minutes: 40 talk it over, 28 start walking home. Then `race_after_2`: 62 walk away, and the density falls in a straight line over six minutes to the density of the hour. The barrier crowds go back to the kerb side as today, then thin out.

This needs the race to end for the crowd: `raceHeldOnGrid` is not set again at the finish today.

### 3.7 Sunday

Shops shut, no trains (the game's railway runs none; H-037 has the pattern as unverified for the exact table). Around the services 22 in 100 places are filled in Thames Street and the residential streets: families strolling (62), groups talking after the service (22), children held by the hand (10). Nobody works, nobody looks in a window. The rest of the day 6 in 100. No church is built yet (MOOD.md G-03), so the walkers' routes simply cross the town; when the churches exist the routes end at their doors.

### 3.8 Rain

Not a phase: a factor on whatever phase holds. In the open 45 in 100 of the people stay, under a veranda 80. Standing people move under the nearest veranda (Thames Street has them along its length, H-039) or go; talk happens only under cover; waiting rises (sheltering); strolling nearly stops; walkers go 15 percent faster with their heads down. On a wet road, people within 3 m of the kerb step back from any car above 4 m/s that will reach them in under 2.5 s: that is the splash. On a wet race day people clap less (x0.6) and wave less (x0.5).

Snow and wind have their own small rows (table 5.2).

## 4. The rule on the fixed tick

State per person: `seed`, `role`, `temper`, `present`, `activity`, `variant`, `spellStart`, `spellEnd`, `event`, `eventUntil`, `attention`, `lastSpoke`. A dozen numbers.

```
each tick, for each person p:                      (traffic.update, 1/120 s; no pose here)
    if p is not due:  continue                     # due = spellEnd reached, or an event began or ended for p
    ev = highest-ranking event reaching p          # hit > danger > crash > horn > racer_pass > car_pass > train
    if ev and ev is new for p:
        schedule it at tick + p.delay(ev)          # p's own latency, inside the event's range
    if a scheduled event starts now:
        p.activity = pick(ev.responses bent by p.temper, hash(p.seed, ev.id, ev.serial))
        p.spellStart = tick;  p.spellEnd = tick + p.hold(ev)
    else if tick >= p.spellEnd:
        row     = shares[phaseOf(zone(p), context)]
        weights = row x zoneFactor x temperFactor x weatherFactor;  apply floors;  strike vetoes
        p.activity = pick(weights, hash(p.seed, p.spellIndex++))
        p.spellStart = tick;  p.spellEnd = tick + duration(p.activity) x p.spell_factor
```

- A person is "due" a few times a minute, so the loop does nothing for nearly everyone on nearly every tick.
- `ev.serial` is the number of the event (this pass, this crash), so the same person may clap at one pass and only watch the next.
- `pose(p, tick)` is a separate pure function of `(p.seed, p.activity, p.variant, tick - p.spellStart)` plus the gaze target. It is called by the drawing side for the people it decides to pose (section 8). Skipping it costs nothing and needs no catching up.
- Changes of presence never show: a person who should leave walks to the nearest door or side street if on screen and within 110 m, and is simply taken out otherwise. A person who should appear comes out of a door or starts beyond 110 m or out of view.

Where it goes in the code of pull request 94: `pastime()` in `src/sim/people/crowd.ts` becomes the draw of step 5 with the weights passed in; `RACE_MIX` and `DAILY_MIX` are replaced by the generated tables; `REACH_M` by `notice_s` and `follow_s`; `Movers.near()` stays and gains the time to arrival. The 14 action ids of `motion.ts` cover walk, stand, talk, applaud, cheer and startled; the new ones are listed in section 9.

## 5. So that no two move in step

Three layers, each enough to break unison alone:

1. **Per person, fixed for life** (table 5.5): tempo of every cyclic motion between 0.85 and 1.18 of the base, gesture size 0.7 to 1.25, spell length 0.7 to 1.4, handedness, a set of stances, a delay before reacting.
2. **Per burst:** the tempo is drawn again within 6 percent, the variant of the gesture comes from the person's own order of variants, and the burst has a beginning and an end. A motion that stops cannot look like a machine.
3. **Between neighbours** (table 5.6, people within 2.5 m): never the same gesture in the same variant side by side; tempos at least 8 percent apart; first beats at least 0.18 s apart; at most three of the five nearest people in a gesture at once, the next one watches instead; no two starts inside the same 0.3 s.

Talk is made of pairs, not of people. A conversation is one object with two or three members and its own seed: it deals out turns of 2 to 6 s; the one whose turn it is may use a hand, the others nod or look at the speaker; they stand facing the middle of the group, about one in three half turned to the road. A person can draw `talk` only into a conversation with a free place. This repairs the unpaired talkers of pull request 94.

## 6. Heads and bodies

- A person looks at the first thing that applies: a crash, a car heading at them, the horn, a racer or the Ford in reach, a train, whoever is speaking to them, what they are doing, the road.
- The eyes and head go first, the chest about 0.2 s later, the feet only when the target has stayed beyond 80 degrees for more than 1.2 s; the turn of the feet takes 0.6 to 1.0 s. Back in reverse order. The head follows with a lag of 0.25 to 0.6 s (the person's own), so it trails a fast car and a row of heads does not sweep like a fence.
- The head turns 70 degrees at most, the chest 25.
- A person lets the car go when it is 25 to 40 m past and returns to the conversation, the window or the road.
- Stepping back is a real step away from the kerb of 0.4 to 1.2 m, held 2 to 5 s, then a step forward again. An adult with a child puts the child on the far side first.

## 7. Speech

The bank is `lines.json`: situations, each with a trigger, a gate, the kinds of people who may say it, and lines with slots. How a line is spoken:

1. The same `StreetContext` and the same events that move the bodies offer situations. So the voices cannot cheer while the bodies wait: `race.pass.cheer` exists only while a racer passes in a race under way.
2. **The body first.** Among the people within 17.5 m of the car (today's hearing distance) who are on screen or within 12 m, take those whose activity fits the situation (a caller for `race.pass.cheer`, a clapper for `race.pass.clap`, a member of a conversation for `talk.*`), whose role maps to a kind the situation lists, and who have not spoken for 45 s. Pick one by seed.
3. **Then the line**, from that kind's lines in that situation, leaving out lines whose own conditions do not hold and lines whose slots cannot be filled truthfully now (the street under the speaker's feet, the landmark within 40 m, the rival that actually passed).
4. **Without repeating.** Each pool is a shuffled bag: every line is used once before any returns, and after a reshuffle the first line is not the last one given. On top of the bag, a line id is not spoken again within 600 s of play, a situation not within its own gap, a slot does not take the same value twice running, and the 9.5 s gap between ambient lines stays. If nothing passes, nobody speaks: silence, not a repeat.
5. **Slots** are filled from the game: street, nearby landmark, trade of the nearest shop, the colour of the rival, the player's place, the weather, the hour's greeting, and per kind of speaker an exclamation and a form of address. 946 lines make 5,061 different sentences.
6. **The body speaks.** The chosen person plays the fitting gesture (hand to the mouth for a call, a nod for a greeting) and turns to whoever they address. The caption shows the kind of person. An exchange (`talk.*`) is an opener from one member and a reply from the other 0.6 to 1.4 s later; any reply fits any opener of its situation.

The bank adds what does not exist today: people talking to each other, greetings, the mild remark below a scolding, children, carters, the hours and days, rain, Sunday, and a race crowd that mostly passes remarks. The scolding pools of `streetVoices.ts` stay as they are and take their place as situations. `RACE_SPECTATOR_CHEERS` is replaced by the `race.*` situations. `linePools.ts` of pull request 88 becomes the bag.

`src/picker_reference.py` is a small reference version of steps 3 and 4 with a self-test: it plays two hours of triggers against `lines.json` and counts repeats (none) and silences.

## 8. Drawing cost

The state costs almost nothing: about 220 people, a dozen numbers each, touched a few times a minute. The cost is the pose and the skinned figure. Rules (table 6):

1. Pose only who is inside the camera's view, tested before posing, not after.
2. Distance is from the camera, not from the car (pull request 94 uses the car, which is wrong in the orbit view, the photo mode and a replay).
3. Up to 45 m: every drawn frame, and never more than once a frame (today every 1/120 s tick, twice the work at 60 frames a second). To 110 m: 30 a second. To 200 m: 10 a second, arms and head only. Beyond: one still stance.
4. At most 24 people at the full rate and 60 at 30 a second; the overflow drops a tier by distance.
5. Off screen: no pose at all. Because the pose is a pure function of the state and the tick, a person who comes into view is simply posed for now.
6. No new triangles from this design. Children and dogs are new figures: measure them by kind with `__oamaruQa.renderBreakdown()` in the reference views before they go in, as docs/TECHNICAL.md section 4.1 asks.

These numbers are proposals. The measure to pass is the drawing budget of the reference views and the frame floor of 30 on the Mac with every place filled on a Saturday evening, the fullest row.

## 9. What has to be built, in slices

Each slice is mergeable by itself and leaves the game better. The first four need no new art.

| # | Slice | Rests on | Makes these checks pass (tests.md) |
|---|---|---|---|
| 1 | The QA hook `__oamaruQa.streetPeople()` | pull request 94 | makes the others testable |
| 2 | The crowd's race phases: `before`, `start`, `running`, `finished` as one value read by bodies and voices; the race ends for the crowd; `RACE_SPECTATOR_CHEERS` no longer plays before the start | 94 | P-1, P-2, V-1 |
| 3 | Reach as time to arrival with smooth attention; one draw per pass; the neighbour rules; paired conversations | 94 | P-3, P-4, P-5, P-6 |
| 4 | The line bank and its picker (bag, repeat memory, slots, the body speaks); the existing scolding pools moved in | 2, pull request 88 | V-2 to V-7 |
| 5 | `townRhythm.ts`: day type and hour; presence by density; the weekday, Thursday, Saturday and Sunday rows with the activities that exist (walk, stand, talk, watch) | 3 | R-1, R-2, R-3 |
| 6 | Events for standing people: crash, horn, danger with the step back; the turn of the feet | 3 | E-1, E-2, E-3 |
| 7 | Rain: shelter under verandas, fewer people, faster walkers, the splash step | 5, 6 | R-4 |
| 8 | Errands: walkers go from door to door and leave; arrivals before a race and going home after | 5 | R-5 |
| 9 | New poses: shop window, wait with a paper or pipe, hail, call, crane, hand to mouth; work poses for storemen and wharf hands | 3 | D-1 |
| 10 | New figures: children with an adult, a dog on a lead; the shield and lifting poses | 9, measured first | D-1 |
| 11 | Drawing rules of section 8 | 1 | D-2, D-3 |

Not in this design: the rope at the three roped points (RACE_DAYS.md section 4; the marshal's rope lines wait for it), the temperance hall (C-106; its lines are in the bank behind a condition), the rude-gags switch (C-105; 26 lines wait behind it), the churches (G-03), a lamplighter (G-11).

## 10. Choices that are Gilles's

1. Three new voices in `voiceCasting.ts` (a farmer, an old woman, a schoolgirl). Until then the bank maps them to the dockworker, lady and schoolboy voices.
2. Children and dogs as new figures (slice 10). Without them the "mind a child or a dog" share falls to the adults standing a little further from the kerb, and 46 lines stay unused.
3. The numbers. They are written to be argued with on screen: a row is one line of `src/behaviour.json`.
