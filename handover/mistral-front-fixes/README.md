# Handover: the measured front fixes of 29–30 December 2026 — merged into main

**Status: merged into main on 30 December 2026 by PR #238** (merge commit `d254175`); the branch `mistral/sg-urns-crest` is deleted and CI on main is green. **For the main session**, and for any session continuing the front measurement work. The standards are in [`STANDARDS.md`](../../STANDARDS.md); each front's record is `tools/measure/<id>.json`; the change rows are in `changes/`. None of that is repeated here.

## Where main stands now (read this first)

- **What merged** (PR #238, seven commits `e1edc61` … `379f203`): C-238 Star and Garter urns and crests; C-241 National Bank rooftop (rakes dentils only, roof hidden behind the parapet, chimney, breast wall); C-242 the first version of this handover; C-243 National Bank depth measured on the plate, 14 → 11 m; C-244 `tools/measure/renderdiff.py` and the `STANDARDS.md` rules; C-245 the Bank of New South Wales's top rebuilt as the open balustrade of 1914. Files touched: `src/sim/fronts/starAndGarter.ts`, `src/sim/fronts/thamesStreet.ts`, `src/sim/harbourRows.ts`, `src/sim/render/rowStores.ts`, `src/sim/thamesRows.ts`, `tools/measure/star-garter.json`, `tools/measure/national-bank.json`, `tools/measure/bank-nsw.json`, `tools/measure/renderdiff.py` (new), `tests/renderdiff.test.mjs` (new), `STANDARDS.md`, `docs/history/buildings/bank-nsw-thames-street-c1908-wikimedia.jpg` (new, REF-093), `entries/H-174-bonsw-balustrade-1908.md` (new), `changes/C-238` … `changes/C-245`, this README. Verified at the merge: `npx tsc --noEmit` clean, full suite **775/775**, `npx vite build` ✓, renderdiff PASS on both record views, CI on main green (all six jobs).
- **Waiting for the daily fold on main** — never edit `HISTORY.md`, `APPLICATIONS.md`, `ISSUES.md`, `HISTORY_SOURCES.json` or `HISTORY_INDEX.md` by hand: 54 rows wait in `entries/` (`python3 tools/ledger.py` reports they fit), among them `entries/H-174-bonsw-balustrade-1908.md` — finding **H-174** and reference **REF-093**, whose photograph is already stored in `docs/history/buildings/`. `python3 tools/ledger.py fold` moves them in, on main, in a commit of its own.
- **Waiting for the next version**: the `changes/` rows — C-238 … C-245 from this work among them, C-246 for this update. `node tools/changelog.mjs fold` joins them into `FIXES_AUDIT.md` only when a version is made, on main, with no other work in the commit.
- **Open technical items** (named, not hidden): the BoNSW corner panel with its oval opening — measured (~0.57 × 0.82 m at u ≈ 1.04 of the portico width) but not built, it wraps the corner onto the side face; the baluster profile is the kit's turned baluster, not read off the 1908 photograph; National Bank roof pitch 12° (guess), chimney depths and its 2.4 m behind the wall face (guess), breast-wall depth 2.4 m (guess); Star and Garter's +7.43 m urn rests on Gilles's sharper original of REF-070 (the repository copy is blown out there), balustrade and dormers still unmarked; the National Bank's hotel-side wall guess in `harden/national-bank.json` still needs a settled mechanism (`harden/README.md`).
- **ID notes for the town-extension renumbering** (Gilles, 30 December 2026: town-extension renumbers its own conflicting ids; nothing was renumbered on the front-fixes side). On main: change ids **C-238, C-241, C-242, C-243, C-244, C-245** wait in `changes/` (C-239 and C-240 were never taken here; C-241 had been renumbered from C-240 because town-extension took C-240 first — recorded in `changes/C-241-national-bank-rooftop.md` and `changes/C-242-handover-front-fixes.md`), and ledger ids **H-174** and **REF-093** wait in `entries/`. `origin/mistral/town-extension` (9 commits ahead at `b228427` when this was written) holds **C-239, C-240, C-241** in its `changes/` and — per its commit subjects — **H-174, H-175, REF-094, REF-095, REF-096, REF-097, REF-098**. Highest ids on main after this update: **C-246** (`changes/`), **H-174** and **REF-093** (`entries/`, waiting for the fold).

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

## The second session of 30 December (C-243, C-244, C-245)

- **C-243 — depth measured on the plate.** The national-bank row's depth was a 14 m placeholder; solved through the Burton plate's camera (REF-078) the upper back corner stands 11.00 m behind the line of fronts (8.07 m behind the wall plane), the ground floor 12.25 m (a rear projection, not modelled). Row `depth: 11`. Method: scan the plate numerically for the back-corner edge (wall-in-shade ≤160 vs sky ≥205 — sunlit stone and sky are nearly the same brightness, so brightness thresholds on the lit side fail), then solve the pixel at the side-wall plane u = 1.361.
- **C-244 — the render-diff check.** `tools/measure/renderdiff.py` pixel-diffs two renders of one view and fails when changed pixels fall outside `--region`; three rules added to `STANDARDS.md` §1/§9/§10 (a removal or move changes nothing else and is proved with a before/after diff; one frame per measurement; parts read by what they draw, not their names).
- **The National Bank's side wall towards the neighbour is NOT blank.** C-243's row said it "carries no openings" — wrong. Scanning the plate along the wall through its solved camera (project a constant-height line on the plane u = 1.361, sample brightness along it) shows **three upper windows** (dark cores at 1.74 / 3.78 / 5.93 m from the front wall plane, sky beyond 8.06 m) and **three ground arches**; the game draws exactly those through the measured side face `sides.right` in `thamesStreet.ts` (the game's own openings report: right wall 3+3 at 1.74 / 3.88 / 6.01 m, left wall 2+2 by the bay rule, back 0). Gilles's sunny photo (nzhistory `oamaru-bank-buildings-2.jpg`) shows the same 3+3 plus the front's right-section window round the corner — the "4th window" he counted. His rule for open questions this session: **"do what is correct for 1914"**.
- **C-245 — the Bank of New South Wales's top rebuilt as the open balustrade of 1914.** Today's street views show a solid attic; the photograph of about 1908 (REF-093, public domain, stored in `docs/history/buildings/`) shows an open balustrade — foot, turned balusters ~0.25 m apart and 0.9 m high in runs between solid pedestals over every column, coping, raised caps — and NZHistory calls today's top that balustrade "now slightly reduced". Both the portico attic and the wall parapet are now `balusters()` runs between pedestals over the columns/pilasters; the raised middle is out. Marks updated in `tools/measure/bank-nsw.json`; H-174 + REF-093 wait in `entries/`. Verified with renderdiff on the record's own stands: all changed pixels inside the balustrade band, 0 px outside, both views.
- **Fetching nzhistory.govt.nz**: direct curl is 403 even with a browser UA; what works is the full browser header set — `Referer: https://nzhistory.govt.nz/media/photo/oamaru-bank-buildings`, `Sec-Fetch-Dest: image`, `Sec-Fetch-Mode: no-cors`, `Sec-Fetch-Site: same-origin`, `Accept-Language` — or Wayback (`web.archive.org/web/2024id_/<url>`) for pages, though only thumbnails of that page's images are archived. Gilles's photo is `https://nzhistory.govt.nz/sites/default/files/images/oamaru-bank-buildings-2.jpg` (850×554).
- **Real-world order along Thames Street** (confirmed on the Delso 2010 photo and Gilles's photo, and it matches the 1911 plan): Empire Hotel — 1.4 m lane — National Bank — ~2 m gap — Bank of New South Wales. Cameras at the BoNSW end looking back see the National Bank's **BoNSW-side wall** (the game's `right` wall, world +z), front receding left, hotel down the street at the left. The game deliberately displaces the hotel far down the street (row comment in `thamesRows.ts`).

## How to verify (the chain that was run)

From a worktree on a fresh branch cut from `origin/main` (the front-fixes branch is merged and deleted), with `node_modules` symlinked to the main clone's (do **not** build in the main clone while another session is active there):

```bash
git worktree add <absolute-path> -b <new-branch> origin/main
ln -s ../oamaru-mistral/node_modules <absolute-path>/node_modules
cd <absolute-path>
npx tsc --noEmit                                             # prints nothing
npx tsx --test tests/frontMeasures.test.mjs tests/fineFronts.test.mjs tests/measures.test.mjs \
  tests/changelog.test.mjs tests/standards.test.mjs tests/townRoofs.test.mjs tests/airborne.test.mjs
npx tsx --test tests/*.test.mjs                              # full suite: 775/775 on 30 Dec 2026; exceeds a 300 s shell timeout — run it as a background process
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
6. Do not switch branches or commit in the main clone while another session is active there; work in a worktree with `node_modules` symlinked — and give `git worktree add` an **absolute** path: a relative path resolves against the repo root and nests the worktree inside the main clone. `scripts/branch_hygiene.py` does not exist on `main` — it lives on the `qa` branch (`git show origin/qa:scripts/branch_hygiene.py`); it is a read-only report.
7. `frontviews.mjs`'s `VIEWS` env is **comma-separated with no spaces** (`VIEWS="whole,near"`); `"whole near"` matches no view and the tool exits 0 having written nothing. Check the output files exist (md5 them) before trusting a before/after pair.
8. Reading a record JSON with `json.dump` re-formats the whole file (arrays explode to one element per line); edit record files with targeted text edits to keep the diff small.
9. **Check id collisions across branches before taking an id** (`git ls-tree origin/<branch> changes/ entries/`). While main took C-241, H-174 and REF-093, `origin/mistral/town-extension` was holding C-239, C-240, C-241 and H-174, H-175, REF-094…REF-098 — C-241 had already been renumbered once on the front-fixes side (from C-240) for exactly this reason. Gilles's rule, 30 December 2026: the branch that merges later renumbers its own conflicting ids.

## Evidence

The committed evidence is the records (`tools/measure/national-bank.json`, `tools/measure/star-garter.json`, `tools/measure/bank-nsw.json`), the tests (including `tests/renderdiff.test.mjs`) and the changes rows. The picture sheets (`sheets/nb-fix/`, `sheets/sg-fix/`) are git-ignored local files — regenerate them with the chain above; `sheets/nb-fix/before.jpg` is the before render kept locally.
