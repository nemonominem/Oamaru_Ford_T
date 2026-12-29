# Handover: the measured front fixes of 29–30 December 2026

For the session that picks up branch `mistral/sg-urns-crest`. The standards are in [`STANDARDS.md`](../../STANDARDS.md); each front's record is `tools/measure/<id>.json`; the change rows are in `changes/`. None of that is repeated here.

## Where the branch stands

| Item | State |
|---|---|
| Branch | `mistral/sg-urns-crest`, pushed to origin, cut from origin/main (`db77adf`) |
| Commits | `e1edc61` Star and Garter (C-238); `d6833cb` National Bank rooftop (renumbered C-241, see below); the rake correction; this handover |
| Pull request | **none open yet** — Gilles opens it, or asks a session to (`gh pr create --head mistral/sg-urns-crest`). The 48-hour rule in `AGENTS.md` §5 applies |
| Verified | `npx tsc --noEmit` clean; key tests 24/24 and 34/34 on the runs made; full suite 769/770 (the one failure is environmental — see Pitfalls); `npx vite build` ✓; both check sheets PASS |
| Change ids | C-238 Star and Garter; **C-241** National Bank rooftop — renumbered from C-240 on 30 December 2026 because the `mistral/town-extension` branch had taken C-240 first (its Vibe-methodology doc, commit `e353d5d`). The rename is recorded in `changes/C-241-national-bank-rooftop.md` and `changes/C-242-handover-front-fixes.md` |

## What each fix changed

### C-238 — Star and Garter (commit `e1edc61`)
`src/sim/fronts/starAndGarter.ts`, `tools/measure/star-garter.json`: urns flush with their pedestal caps' front edge (`from: -0.28`, was `-0.36`); the round-headed crests over the side doors closed as recessed niches (solid back plate, console at the crown, no opening through); a sixth urn at +7.43 m mirroring −7.43 m. Marks for the six urns and both crests added to the record. Held by `tests/frontMeasures.test.mjs`, `tests/fineFronts.test.mjs` and the check sheet (`sheets/sg-fix/after.jpg`, PASS). Left: the +7.43 m urn rests on Gilles's sharper original of REF-070 (the repository copy is blown out at that spot); balustrade and dormers still have no marks.

### C-241 — National Bank rooftop (commit `d6833cb` + the rake correction)
On REF-078 (the Burton plate, `docs/history/buildings/national-bank-1880s-burton-tepapa-22854.jpg`):

1. **Rakes** — the modillion **bracket row** is out (`raking modillions` deleted from `src/sim/fronts/thamesStreet.ts`); the wall band, bed moulding, dentil bed, lower moulding and dentil row under the raking corona **stay exactly as they were**. Gilles, 30 December 2026: the details that were correct before must stay. An earlier version of this fix also deleted the wall/bed and shifted the dentil group up 0.012 of the width — that was wrong and is reverted; the pushed state is before-minus-brackets, confirmed column-by-column against the before render.
2. **Roofline** — the hip roof's pitch is 12° (`src/sim/thamesRows.ts`, national-bank row), chosen so the roof hides behind the front parapet from street level; the plate shows sky down to the parapet line. The pitch is a named guess — the plate cannot measure one.
3. **Chimney** — a per-row `chimney:` spec (`RowPlace.chimney?` in `src/sim/harbourRows.ts`, the row in `src/sim/thamesRows.ts`, built in `src/sim/render/rowStores.ts`): 0.7 m stack, dentil band, cap cornice in two lifts, gabled top, apex 11.42 m (the old slab was 11.24 m). Its depths and its 2.4 m behind the wall face are named guesses. Other rows keep the generic `stackAt` path.
4. **Breast wall** — behind the pediment's right rake the plate shows a coped breast running **back** from the facade: front end u 0.825–0.862, flat top v 1.215 of the width, right face receding at u = 0.862 towards the chimney (all read on the plate by solving pixels at candidate planes — a receding edge solves to constant u). Built as `attic` (block, out 0.04, back 2.4 m — depth a guess) + `attic coping` in `thamesStreet.ts`; marks `attic` / `attic coping` added to `tools/measure/national-bank.json`.

Marks for the cornices, parapet, pediment and attic were added to the record so the check sheet sees the rooftop lines. The rakes have no marks: a raking row's mark cannot satisfy both the drawn-box test and `built.mts`/`check_sheet.py` (they disagree by ~0.15 shares), so the rakes are verified on the before/after renders.

## How to verify (the chain that was run)

From a worktree on the branch, with `node_modules` symlinked to the main clone's (do **not** build in the main clone while another session is active there):

```bash
git worktree add <path> mistral/sg-urns-crest
ln -s ../oamaru-mistral/node_modules <path>/node_modules
cd <path>
npx tsc --noEmit                                             # prints nothing
npx tsx --test tests/frontMeasures.test.mjs tests/fineFronts.test.mjs tests/measures.test.mjs \
  tests/changelog.test.mjs tests/standards.test.mjs tests/townRoofs.test.mjs tests/airborne.test.mjs
npx vite build                                                # ✓ built in …
npx vite preview --port 4176 --strictPort &                   # background, leave running
VIEWS="burton" PICTURES=. BASE_URL=http://localhost:4176 .vibe/env npx tsx tools/visual/frontviews.mjs national-bank
npx tsx tools/measure/built.mts front national-bank > sheets/nb-fix/new.json
.vibe/env python3 tools/measure/check_sheet.py front sheets/nb-fix/new.json --view burton \
  --game frontviews-output/national-bank-burton.jpg --title "National Bank rooftop, C-241" --ref REF-078 \
  --before sheets/nb-fix/before.jpg \
  --guess "roof pitch 12 degrees, chosen so the roof hides behind the front parapet; the plate cannot measure a pitch" \
  --guess "chimney depths and its 2.4 m behind the wall face; its width reads 0.6-0.7 m on the plate against the old 0.9 m" \
  --guess "attic breast depth 2.4 m is a guess; its front end u 0.825-0.862, top 1.215 and right face u=0.862 are read on the plate" \
  --open "the parapet top edge reads about 0.01 of the width above the plate's along the right wing; its face depth is a guess, within the 0.02 tolerance" \
  --out sheets/nb-fix/after.jpg                               # must end PASS
```

`.vibe/env` puts the conda env `python_313x` on PATH (PIL, numpy); any shell with that env works. The Star and Garter sheet follows the same chain against REF-070's stand — see `changes/C-238-star-garter-urns-crest.md`.

## Known and left (all named on the sheets)

- National Bank: roof pitch 12° (guess); chimney depths and 2.4 m behind the wall face (guess); breast depth 2.4 m (guess); the parapet top edge reads ~0.01 of the width above the plate along the right wing (open on the sheet, within the 0.02 tolerance — face-depth semantics); the chimney top reads ~10–30 px high at the Burton stand; a ~5–10 px coping-tip sliver at the breast's left end.
- Star and Garter: the +7.43 m urn rests on Gilles's sharper original of REF-070; balustrade and dormers unmarked.

## Pitfalls found (read before measuring again)

1. **Never read pixel coordinates off a rescaled displayed image.** Three wrong conclusions came from that in one session. Use numeric per-column profiles (topmost non-sky pixel per column, run-length brightness classes) and solve pixels at candidate planes: a receding edge solves to constant u, a front-parallel edge to constant v. That test is what identified the breast wall.
2. **When Gilles says a detail was correct before, restore it verbatim.** Do not re-derive positions from part-box semantics: the drawn position of a raking part differs from its box, and a "measurement" that compares the plate to the box instead of the drawing moves correct details. The rake correction above is the example.
3. A mark must equal the part's **own** box: the attic block and its coping are separate parts — a mark spanning both fails at exactly the 2 % limit.
4. Raking parts cannot take marks (see above); avoid `ridge`/`eaves` marks too (`built.mts` emits `built: null` and the sheet faults "measured and not built").
5. Tests that spawn `python3` need the conda env (`.vibe/env`); bare `python3` fails `tests/seatedMan.test.mjs` with `ModuleNotFoundError: No module named 'PIL'` — environmental, not a code failure. The full suite exceeds a 300 s shell timeout; run it as a background process. `npx tsx --test tests/` (directory argument) fails; use the glob `tests/*.test.mjs` or name files.
6. Do not switch branches or commit in the main clone while another session is active there; work in a worktree with `node_modules` symlinked. `scripts/branch_hygiene.py` does not exist on `main` — it lives on the `qa` branch (`git show origin/qa:scripts/branch_hygiene.py`); it is a read-only report.

## Evidence

The committed evidence is the records (`tools/measure/national-bank.json`, `tools/measure/star-garter.json`), the tests and the changes rows. The picture sheets (`sheets/nb-fix/`, `sheets/sg-fix/`) are git-ignored local files — regenerate them with the chain above; `sheets/nb-fix/before.jpg` is the before render kept locally.
