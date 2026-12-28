# The check sheets

One tool makes them: `tools/measure/check_sheet.py`. Never compose a sheet by hand and never write PASS yourself. All sheets go to `sheets/<step>/`, which git ignores.

| Kind | Shows | PASS means |
|---|---|---|
| `front` | photograph; game from the photograph's own stand; both laid over; red the measured and blue the built outline of every part; a table of sizes, worst first | no edge of any part is off by more than 2 % of the front's width |
| `plan` | the plan of 1911 in red over the game's roads and buildings, before and after; a table of every distance | a street's middle line lies on its road, or within what `TOWN_DEPARTURES` in `src/sim/townPlan.ts` allows it; a building's front within 1 m, its sizes within 2 % or 0.3 m |
| `views --same` | the same views before and after, with every changed pixel red | not one pixel changed |
| `views` | the same, for a change that is meant to be seen | nothing is measured: it says "For the eye" and Gilles judges it |

The tool ends with code 1 and writes FAIL if it is not right. Then mend the fault, not the sheet.

What `front` does not prove: it compares the table the game builds from with the record of the photograph. That the stone is drawn there is seen in the laid-over picture. It has let a name through that is drawn 0.9 m too narrow (`LATER.md`).

## Every sheet needs

- `--title`: the step and what is shown, in plain words.
- `--ref`: the number of the picture or plan it is compared with (`REF-...`, listed in `HISTORY.md` and `entries/`), or `none`.
- `--guess "..."`: once for every number without a source. The recipe names them.
- `--open "..."`: once for every difference that stays, with the reason.

## Commands

```bash
# a front
npx tsx tools/measure/built.mts front <id> > sheets/<step>/built.json
.vibe/env python3 tools/measure/check_sheet.py front sheets/<step>/built.json --view <view> --game frontviews-output/<id>-<view>.jpg --title "..." --ref REF-000 --out sheets/<step>/<id>.jpg
# the layout
OAMARU_TOWN=1911 npx tsx tools/measure/built.mts plan > sheets/<step>/new.json
.vibe/env python3 tools/measure/check_sheet.py plan sheets/<step>/new.json --before sheets/<step>/old.json --expect <ids> --title "..." --ref "..." --out sheets/<step>/plan.jpg
# views, before and after in the same order
.vibe/env python3 tools/measure/check_sheet.py views --same --before a.jpg b.jpg --after c.jpg d.jpg --title "..." --ref none --out sheets/<step>/same.jpg
```

A sheet with a photograph that has no free licence never goes into the repository. The pictures used in these recipes are free ones.
