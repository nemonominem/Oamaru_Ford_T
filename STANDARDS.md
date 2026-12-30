# STANDARDS.md: how anything visible in the game is made and checked

For every harness and every person who adds, changes or judges something visible: building, vehicle, figure, animal, street furniture, harbour, sign. Read it before you model, and again before you show a picture.

**One home for each rule.** The method is here and nowhere else. `AGENTS.md`, `CLAUDE.md`, the build agent's skill and the QA skill (branch `qa`, SKILL.md §2j) point here; the project dashboard shows this file in its tab Standards. How a tool works stands beside the tool, a limit in the file its test reads. A new or changed rule of Gilles goes into this file, with his words and the day, in the pull request that first follows it.

## 1. The method, in this order

Gilles, 27 Dec 2026: "Everything need to be checked that way. Not just Harbour Street fronts."

1. **References first.** Photographs, plans, catalogues, recorded sizes, and today's street view for what still stands. For a building, look at today's view and at the old sources, front by front, before modelling. Record each one (§6).
2. **Ask what the reference is good for.** Its date, what was altered since, and whether it shows the same type. A picture of 1940 does not prove a sign of 1914; a car of 1915 is not a fault in a car of 1914.
3. **Measure.** Correct the perspective, then read sizes, or proportions as shares of one main width. Each has a source and a margin (§2).
4. **One table.** The numbers go into the object's one table in `src/`. Model, collision, seats, cameras and signs are built from it. No typed copy anywhere else. A guess is marked as a guess in the table.
5. **Lay it over.** The game's object over the photograph, from the photograph's own camera and distance. List every difference, then mend it or explain it. Lettering, ornament and material count as much as size: carved stone is carved stone, not a printed board.
6. **Look close up**, from the front, both sides, behind and three quarters, in the game and not only on the bench.
7. **Hold it.** A test compares the table with the measured values. A size known to be wrong is marked `toMend` in `tools/measure/register.json`; the mark comes off when it is mended.
8. **Show Gilles** the overlay with before and after (§7). Never a sheet without step 5.

**No reference?** Say so: basis `none` in the register, a guess in the table, a guess on the sheet. "Looks right" is not a reference.

**A look Gilles has accepted** is reported when a measure shows it is off. It is not changed without his word.

**A removal or a move changes nothing else.** Delete only the part the reference shows wrong, then prove it with `tools/measure/renderdiff.py` on the before and after renders: any changed pixel outside the intended region fails the check. A detail Gilles has said was correct before stays verbatim; when a measurement would move it, put the measurement to him with a picture first (§7), never fold it in silently.

**One frame per measurement.** Read a size in the frame you will build in — the drawn render, the part's box, or the record's shares — and say which one. Never compare a photograph against a part box when the drawn position differs from the box (raking parts do, by about 0.15 of the width): measure the drawn render through the photograph's own camera.

**Parts are read by what they draw, not by their names.** Names follow the house convention across fronts — `raking modillion wall` is the plain band under a corona, named for the brackets other fronts hang on it. Delete or move a part by what the reference shows wrong, never by a word in its name.

**Accepted for the beta, but partly a guess**: the research goes on after the beta. Gilles, 28 Dec 2026: "It all look good for beta. Just add a task to harden the researchthere later (do that for marginal beta points)". In the pull request that follows his word, the thing gets a file in `harden/` (`harden/README.md`): what is a guess, what would settle it, which sources were already searched. That folder is the only list, and the work on it is Claude's, not a question to him. A guess leaves the list when a finding settles it.

**Every change file** in `changes/` has a `Measured:` line: register ids, or `no reference, <what was looked for>`, or `nothing visible` (`changes/README.md`).

## 2. Measuring

| Thing | How | Tool |
|---|---|---|
| Flat front | Work out the camera of each photograph once and write it into the front's record in `tools/measure/`. Read every part as shares of the front's width, corrected for how far it stands out of the wall or lies back in it. Lay the game over it from the same stand | `tools/measure/straighten.py`, `tools/measure/settle.py`, `tools/measure/overlay.py`, `tools/visual/frontviews.mjs` |
| Vehicle, lamp, anything not flat | Mark known points; the tool finds the photograph's camera and gives sizes with margins. Draw the game through that camera, then lay one over the other | `tools/measure/camera.py`, then `tools/visual/vehiclebench/?solved=...` or `tools/visual/lampbench/`, then `tools/measure/lay_over.py` |
| How far the game is off, worst first | One row for each thing, real sizes with margins | `npx tsx tools/measure/report.mts`, `tools/measure/register.json` |

What went wrong before, so that it does not again:

- **Two photographs solved apart** are worth more than one. If they disagree by more than their margins, find out why before building.
- **A photograph from the corner ties depth to width.** A width that is assumed sets the length. The Ford's folded hood was assumed 27 cm too narrow and came out 26 cm too long. Find the width from both ends of the part, or from a written size, first.
- **Two standpoints give the depth.** The same edge read from two places along the street shifts by how far it lies before or behind the wall. The Farmers' arched field lies 40 cm behind its short piers; read as if it were level with them, it came out 2 % of the front too small, and everything over it was squeezed. Where a record has two views, take the depth from them; write how far the wall lies behind the plane that was read as `behind`.
- **Compare in the light of the photograph.** The game's picture shows the sun on the front at the hour it had in the photograph, and nothing in front of it. The Opera House's pilasters were built and right, and seemed missing because its side of the street lay in shade; the bank's open rail was hidden by a cart.
- **Check the camera's turn high up.** Lay a level line of the front, high over the eye, at both of its ends; a line near eye level looks level however the camera is turned. The Athenaeum was read 1.05 degrees off, which made one half too wide and the other too narrow.
- **A front with a portico is read plane by plane.** Columns, wall and doors lie metres apart; each is read on its own plane from the stand of the picture. A straightened picture cannot check that: lay the game over the photograph from the photograph's own stand.
- **Take a wide picture with every part in its near shape** (`full` in `pictureFrom()`): a wide angle counts as a great distance and swaps carving for its plain shape. For a day the sheets showed tall fronts plainer than the game does.
- **Solve an old photograph together with one of today**, over the same marks. Alone, the Star and Garter's plate gave heights 0.3 m off; together they showed why: the footpath was raised 0.37 m since. A level horizon off the middle of the picture means a lens that was slid (`shift`), not a tilted camera.
- **What stands out from a wall reads too high** from the street, because it covers wall above itself; what lies back shifts towards the viewer. Take a cornice where it meets the wall, and a door by the edge of its opening.
- **A height read off a photograph is not yet a height.** The camera stands higher or lower than the thing, so 70 % up the windscreen in the picture can be 62 % in the car. Draw the level line through the solved camera and read it there.
- **Close pictures for detail.** The whole front gives the sizes; carving is read from pictures about four times closer, taken from the same stand and tied to the same camera.
- **Compare from the same distance.** A game picture taken nearer or further than the photograph shows false differences.
- **A driver's view is two numbers:** the figure's eyes and the camera. Measure both against the photograph, as shares of the windscreen. A wide lens stretches the near side: check the lens before correcting a width.

## 3. Buildings and carved fronts

Gilles, 27 Dec 2026: "These are old Victorian buildings with very important detailing. Note also the hanging sign and the light."

- **Reference level: the Harbour Board Office**, accepted by Gilles on 27 Dec 2026 ("I love this"). Every Victorian front is brought to it: separate stones round the arches, keystones, columns, stepped mouldings that break forward over the piers, capitals, brackets, turned balusters, carved pediment, windows and doors that lie back in the wall.
- **Layout**: "Everything must be true to what the city plan and layout was in 1914" (Gilles, 28 Dec 2026). Streets and buildings stand at their true place, direction and distance, at scale 1; harbour, creek and hills too, except the villas we added on the Cape Wanbrow road (U-071). Order of work and what is still off: `plans/town-layout/PLAN.md`.
- **Each part is measured**: door, window, moulding, urn, line of lettering. A front that has a picture is never composed. Its numbers stand once, in `src/sim/fronts/` (one file a street, joined in `src/sim/frontMeasures.ts`), under the part names of its record.
- **Names on a building** are raised or cut stone, or worn paint on stone, as the picture shows. The name must hold for 1914. Hanging signs and wall lanterns are part of the front; without a 1914 source they are marked as guesses.
- **Detail is made of shared shapes.** A moulding is an outline drawn along the wall. A capital, bracket or baluster is modelled once and repeated for the whole town. Outlines are in `src/sim/render/mouldings.ts`, carved things in `src/sim/render/ornaments.ts`; a new one is a row there, never a loose piece on one building. The full shape is drawn close by, a plain one of the same outline beyond (`DRAW_RULES`).
- **Seen from above too**: a roof has its real form (`src/sim/townRoofs.ts`), and says whether it was seen, written or guessed.

## 4. Vehicles

- One table for each vehicle holds every size; body, seats, crash box, wheel and driver's view read it.
- When the seat, the wheel or the floor moves, look again at everybody who rides: elbows, hands, laps, hems, dogs. A higher seat shows what the side of the car used to hide. Run `tests/figureCheck.test.mjs` and `tests/driverRig.test.mjs` before showing anything: 8 cm of seat height put a sleeve over its limit. A change to the body also moves the crash box: run `tests/raceContacts.test.mjs`.
- Wheels stand on the drawn ground, whatever the vehicle.

## 5. People and animals

The route is a generated mesh, cleaned and rigged by scripts (`tools/assets/README.md`). Never tubes and boxes for a body.

1. **Look at the source model before planning**, close up: head in profile, hands, elbows, cuffs, neck, back, feet or paws.
2. **Stop before replacing.** If old code would make a generated figure lose or replace a part (hands, sleeves, coat), report it before building. A part replaced on purpose is declared in the spec.
3. **Every build runs the figure check** (`tools/assets/figure_check.py`): replaced parts, torn or crumpled skin, impossible joints, arm lengths, arms at the wheel, and a standing trunk or head more than 2 cm forward or back of the source model (`moved`). Its picture shows people whole and close up, in true profile and from straight behind. A new figure is a row in `tools/assets/figureCheck/poses.mjs`.
4. **Passing is not enough: look.** Compare source and game side by side, in the real pose, and name every visible difference. No merge with an unexplained one.
   - **Head from straight ahead and in true profile, the back in profile and from straight behind**, on foot as well as seated. These views were missing: four drivers walked with a back pressed up to 7 cm hollow for the car seat, and a nose had a hump and a tip cut off below. Draw sheets with the game's own renderer: another one showed a second nose that was not there.
   - **At the wheel: both elbows, from the side and from above**, beside a driver already accepted. Broken elbows got through because only the face was looked at.
   - **Hands**: closed round the rim, no finger in a spoke.
   - **A seated animal against its own standing shape**: breast, shoulders and fore legs, from both sides, from the front and at three quarters. Mend one fault, then look from every side again: legs moved forward to hide a breast pushed the shoulder out like a shelf.
5. **Pressed for the seat only while seated.** What is flattened to fit the car belongs to the shape `seated` and never to the one that stands (`driver.pressBack`, `tools/assets/README.md`).
6. **Feet do not slide.** A walk is built from planted feet and moved by distance covered.
7. **An accepted look counts only for the figure it was accepted on.**
8. **One name, one character.** `src/sim/characterNames.ts` first, before a name is used anywhere.

## 6. The 1914 record, sources and rights

- **Every finding is recorded, used or not**: source, link, date, how sure, what it could serve. New rows go in as files (`entries/README.md`). `HISTORY.md` outranks every other document on a question of fact.
- **Every reference picture or table of sizes** is stored or listed in the same pull request (`docs/history/README.md`).
- **This repository is public.** No Street View, aerial, protected photograph or sheet made from one; no photograph of living people or of a home; nothing private about a person from today. Those stay in the project files, and the row says so.
- **Generated and community models**: licence, author and source are recorded with the model, and read on the maker's own page. No likeness of a real person, private animal or home goes to a service whose free plan makes models public.

## 7. Showing Gilles

- **What is shown**: photograph and game side by side or overlaid, before and after, same camera, with close-ups of what matters. Name the remaining differences and the guesses yourself.
- **Where a record or a plan exists, `tools/measure/check_sheet.py` makes the sheet**: numbered red lines, a table of differences, PASS or FAIL by fixed limits. A FAIL is not shown.
- **Look at the sheet first**, close up, at hands, joints, seams and lettering. A defect he finds that you could have seen is a fault in the check: mend the check as well as the object.
- **Ask one to three exact questions** that need his eye or ear, each with its picture and the words for what it refers to. Never ask him to approve a pull request.
- **Keep every sheet**: a dated copy in the Progress index, then his answer in his own words (project files, `progress/README.md`; dashboard tab Progress). A verdict he did not give is never written down.
- **Rejected** means measured again, not nudged. Find the wrong number first.

## 8. Detail and speed

Gilles, 27 Dec 2026: "I don't mind dropping to 20 fps on phone or desktop."

- **Carved detail comes before frame rate. 20 frames a second is the floor**, on phone and desktop. A phone has not been timed yet, so the ceilings are provisional.
- **Separate pieces cost time; triangles hardly do.** Join still parts, repeat shared shapes, and add no material, picture or shader program for one part.
- **Limits live in** `tools/visual/budget-baseline.json` (triangles, draw calls, programs, pictures) **and** `tests/loading.test.mjs` (what a player downloads). Draw calls stay under their ceiling, which never goes up. A triangle ceiling rises only with a timing on a device beside it.
- **Over a limit**: measure first (`docs/TECHNICAL.md` §4.1), leave out what nobody can see, prove it with pictures from the same cameras. Do not simplify an accepted front or figure close up.

## 9. What holds these rules

| Rule | Held by |
|---|---|
| Measured sizes stay right; a mended one loses its mark | `tests/measures.test.mjs` |
| Each part of a front matches its record within 2 % of the width | `tests/frontMeasures.test.mjs` |
| Every change says what it was measured against | `tests/changelog.test.mjs`, from 28 Dec 2026 |
| A removal or a move changes nothing outside its intended region | `tools/measure/renderdiff.py`, `tests/renderdiff.test.mjs`, from 30 Dec 2026 |
| What is accepted while part of it is a guess is on the list, once, with its sources | `tests/harden.test.mjs` |
| Figures: skin, joints, arms, declared replacements, trunk and head in the source's place | `tests/figureCheck.test.mjs`, `tests/driverRig.test.mjs`, `tests/seatedSkirts.test.mjs` |
| Seated animals: breast over the fore legs, shoulders not pulled | `tests/quadrupedSit.test.mjs` (PR 194) |
| Walks with planted feet | `tests/gait.test.mjs` |
| One name, one character | `tests/characterNames.test.mjs` |
| References listed, history rows fit | `tools/build_history_sources.py`, `tools/ledger.py`, in CI |
| Drawing and download limits | `tools/visual/budgetCheck.mjs`, `tests/loading.test.mjs` |
| This file: linked from where harnesses start, every file it names exists | `tests/standards.test.mjs` |

**Held by nobody but you**: the overlay itself, the look in profile, from behind and at the elbows, whether ornament and lettering are right, and what may be published. Say in the pull request that you did them.

## 10. Before you say it is done

- [ ] References found, dated and recorded, or "none" written down.
- [ ] Numbers in one table, with source and margin; guesses marked.
- [ ] Overlay made from the photograph's camera; every difference mended or explained.
- [ ] Looked at close up from all sides, in the game.
- [ ] Test, register row and `Measured:` line in place; limits kept.
- [ ] Before and after renders diffed with `tools/measure/renderdiff.py`; nothing outside the intended region moved.
- [ ] Accepted for the beta with a guess in it: its file is in `harden/`.
- [ ] Sheet added to the Progress index; remaining differences and guesses named to Gilles.
