# What the people in the street do today

Read from the code, nothing was run. Two versions:

- **main** at 300474e (24 Dec 2026, after pull request 86).
- **pull request 94** at 6a81fc0 (the bystanders' fix of 24 Dec, C-141), not merged when this was written. Its branch starts from f5a4ff7.

File names: T = `src/sim/oamaruTraffic.ts`, V = `src/components/OamaruViewport.tsx`, SV = `src/sim/streetVoices.ts`, P = `src/sim/people/` (only in pull request 94).

## 1. Who is there

| Group | Number | Where in main |
|---|---|---|
| People behind the 14 race barriers | 85 | T:1402 |
| People in 19 named groups (Criterion Hotel to Steam Flour Mill) | 99 | T:1522-1780 |
| Barrow seller and customer | 2 | T:2762-2810 |
| Three at the Tyne Street bandstand | 3 | T:2898 |
| Walkers on 31 straight footpath lines | 31 | T:1823-1854 |
| Placed singles: beat constable, Constable Finch, crossing keeper, race marshal, piper | 5 | T:3076, 2386, 2406, 3775, 3193 |

The 189 standing people each have one fixed mode for life: 68 "cheering", 74 "discussing", 47 "watching". The number, the places and the modes are the same at every hour, on every day, in every weather, in both versions. There are no children, no dogs with owners, nobody at a shop window, nobody working except the barrow seller.

## 2. What they do, phase by phase

| Phase | main (300474e) | Pull request 94 (6a81fc0) | What is still wrong after 94 |
|---|---|---|---|
| Ordinary weekday, any hour | The 68 "cheering" people pump one arm at 4.8 rad/s (a 1.3 s cycle), all at the same rate and size, without stopping, at an empty street (T:4174, no test of the mode). The others sway a little. Walkers go up and down their line for ever and flip round in one tick at each end. | Nobody claps or cheers. Standing people stand in one of 12 stances with small fidgets, or "talk". Walkers have their own step, dawdle, stop now and then and turn round smoothly. | No hour, day or season (`weekday` reaches only the railway, V:4414). No errands: the 31 lines are still endless beats. Talkers are not paired: each draws "speaking" or "listening" alone, and a person with no neighbour can "talk". |
| Race day before the start | Same as above, plus the barrier crowds move from the kerb to across the road and the marshal appears. The cheerers cheer on the grid. | Bodies are calm: cheering and clapping need the race under way and a racer near. | The voices are not calm: race mode plays `RACE_SPECTATOR_CHEERS` (SV:83) from the viewport, also during the countdown (V:4991, SV:556), so the street shouts "Go on, Henry Ford!" while nobody moves. |
| The start | No change at the flag. | The people within their own reach (13 to 30 m) of a moving racer may clap or cheer. | Nothing is tied to the grid or the flag; people far from the grid behave as if nothing happened, which is right, but those at the grid get no start of their own. |
| Cars passing | Same pumping as ever; nobody looks at the car. | Head and a little chest turn to any mover of 1 m/s or more within 32 m. With a racer inside their reach: about 10 in 100 cheer in bursts of 1.5 to 3.2 s, about 16 clap for 2.4 to 4.8 s, the rest stand or talk. | Cheer or not depends on a distance: crossing it changes the mix at once, so a string of racers can make a person flip in and out. The body never turns, only head and chest. `raceHeldOnGrid` is not set again at the finish, so the crowd still counts the race as under way after it. |
| A crash nearby | Standing people do nothing. Walkers within 11.5 m stop, snap to face the car and raise their arms for 1.8 s (through the bad-driving value, V:4468). | The same, with a "startled" pose and a fist once the car is past. | Standing people still do not react to a crash, a horn or a near miss. |
| After the race | No change; nobody leaves. | No change. | Nobody goes home. |
| Sunday | Same as any day. | Same as any day. | MOOD.md gap G-01. |
| Rain | Same as any day; people stand in the open. | Same. | Nobody takes shelter, nobody hurries. |
| Night | Same crowd as at noon. Only the kiwi grudge reads the night. | Same. | A full street at 3 a.m. |

## 3. How they move

- main: every motion is a sine of the one game clock, with the person's index as the only offset. Same rate, same size, same arm for all. That is the tin-toy look.
- Pull request 94: one skinned figure per person (10 bodies, outfits), a seed per person, hashed for step length (within 7 percent), sway, arm swing, stance and timing. Actions blend in over 0.1 to 1.1 s, head first, arms last. Everything runs on the fixed 1/120 s tick and uses no `Math.random`.
- Pose cost in 94: every tick within 45 m, 30 a second to 110 m, 10 a second beyond, measured from the player's car, not from the camera, with no test of whether the person is on screen.

## 4. What they say

- Lines live in `streetVoices.ts`: 12 casual remarks, 7 race cheers, 13 scolding pools of 7 to 10, 13 crossing-keeper lines; and in `passengers.ts` for the five passengers.
- A line is picked by a cursor going round its pool. The viewport speaks it; no body is the speaker, and the role printed in the caption comes with the line, not from who stands near.
- Nothing in the choice of a line depends on the hour, the day or the weather. There is no slot in any spoken line.
- Pull request 88 (ccc27ca, not merged) adds `linePools.ts`: a pool never gives the line it gave last.
- Never spoken: the `speedTrap` pool and `RACE_CONSTABLE_LINES` (no caller reaches them).
- No lines at all for: cart drivers, cyclists, children in the street, an old woman, people talking to each other.
- Two existing lines to correct, outside this job: "Go on, Henry Ford!" (SV:86) names a real person; the casual line that gives Connell and Clowes a stock of goods in Harbour Street in 1914 (SV:63) is against H-070 (the store was the National Mortgage and Agency Company's from 1893).

## 5. No way to test any of it in the running game

`__oamaruQa.peoplePoints()` gives id, kind, x and z. No hook in either version reports what a person is doing, where they look or at what rate their arm moves. The tests of pull request 94 check its two pure functions, not the game. `tests.md` asks for the missing hook.
