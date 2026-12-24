# Street life: how the people of Oamaru 1914 behave and what they say

A design, written on 24 Dec 2026 as one of five extra jobs. It changes no code of the game, opens no pull request and leaves no branch. Later building passes work from it.

Asked for by Gilles on 24 Dec 2026: the street people "moved like automatons", some "cheering moving their arm up and down like tin toys, even in pre-race when people should largely go about their business"; rather "two arms, or clapping, or just being normal and looks at the scene, talking to each other. It's not a Nurmberg rally!" And on 15 Dec: vary repeated lines, "more generally allow variable sentences in the game".

Looked at: main at 300474e; pull request 94 (the bystanders' fix, C-141) at 6a81fc0; pull request 88 (voices) at ccc27ca. Main moved the same evening.

## Read in this order

1. `behaviour.md`: the rule in five lines, the pipeline, the eight phases, speech, drawing cost, eleven build slices.
2. `behaviour-tables.md`: every table (19 phase rows, 7 events, zones, weather, cast, tempers, neighbours, drawing tiers).
3. `lines.md`: the line bank to read; `lines.json` is the same for the game.
4. `tests.md`: 28 checks, with what each would say on main and on pull request 94.
5. `today.md`: what people do now, from the code.
6. `review.md`: what three fresh reviewers changed in the lines.

## What is in it

- **The behaviour rule.** One clock and calendar give a phase per zone; the phase gives who is out and a row of shares; each person's seed draws an activity for a spell of their own length; events override it for the people they reach, each after their own delay; a pose is a pure function of seed, activity and tick, computed only near and on screen. Clapping, waving and calling exist only in the rows of a race under way.
- **The line bank.** 946 lines in 55 situations, for 10 kinds of speaker; 504 carry a slot and make 5,061 different sentences. At least 11 lines in every situation. 26 lines wait behind the rude-gags switch; 18 behind the temperance hall; 12 behind 5 August 1914.
- **The checks.** Five run now on the design's own data; the rest need one new hook in the game, specified in `tests.md`.

## The data and its build

```
src/situations.json     situations, speakers, slots, conditions, repeat times      (written by hand)
src/parts/*.json        the lines, by group                                        (written by hand, rules in src/WRITERS.md)
src/behaviour.json      activities, phases, events, factors, cast, tempers, tiers  (written by hand)
        |
        |  PYTHONDONTWRITEBYTECODE=1 python3 -I src/build.py             standard library only; fails on a broken rule
        v
lines.json  lines.md  behaviour-tables.md       (never edited by hand)

python3 -I src/picker_reference.py              reference picker and its self-test, reads lines.json
```

The build refuses: an unknown situation, speaker, slot or condition; a line over 90 characters or 16 words with the longest slot values; a banned or modern word; a capitalised word that is not on the list of allowed places and names; a duplicate; two lines of a situation opening with the same three words; fewer than 6 lines in a situation or 2 for a kind it lists; a share row that does not add up to 100; any clapping or waving outside the race rows; a crowd outcome for a passing racer outside 12 to 20 clapping, 7 to 13 waving, 2 to 6 calling.

## What was and was not checked

- The code was read, not run. Nothing here was seen moving. Every share, time and distance is a design value to tune on screen, unless its row cites a HISTORY.md finding.
- The verdicts of `tests.md` on main and on pull request 94 are read from the code.
- The lines were written by five model writers under `src/WRITERS.md`, then read in full by three fresh model reviewers who had not seen them written: 89 reworded, 26 cut, 21 given a condition (`review.md`). No person has read them yet, and nobody has heard them in the game's voices.
- The reviewers found the first rules wrong in places, and the rules were corrected: the race is one lap with eleven entrants, five of them animals (HISTORY.md L-001); shops and lamps need their own conditions, not the hour; harvest talk needs dates.
- Two existing lines of the game were found to need correcting, outside this job: `streetVoices.ts` line 86 names Henry Ford; line 63 gives Connell and Clowes a stock in Harbour Street in 1914, against H-070.

## First steps for a build

Slices 1 to 3 of `behaviour.md` section 9, on top of pull request 94: the QA hook; one race phase read by bodies and voices (which stops the spoken cheers on the grid); reach as time to arrival, neighbour rules and paired talkers. Then the bank and its picker.
