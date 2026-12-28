# Measuring against photographs

The rule and the steps for each kind of thing are in `STANDARDS.md` at the root. This page says how the records and scripts work.

| File | What it does |
|---|---|
| `<id>.json` | One record a thing: source, pictures, and the `marks` measured on them. |
| `straighten.py` | Lays the pictures straight, all on one sheet, with a grid in fractions to read marks off; `--at` turns picture points into fractions. |
| `settle.py` | Corrects what stands out from the wall. Seen from the street, a cornice covers wall that lies higher than itself, so its marks read too high. The record keeps the reading and how far the part stands out (`proud`: `{ part: { read, out } }`); `settle.py` works out the true place from the camera of the picture and writes it into `marks`. |
| `overlay.py` | Photograph, game, and both half and half at one scale. |
| `flat.py` | The mathematics of both. |
| `../visual/frontviews.mjs` | The game from the stand of each photograph, laid over the photograph as it was taken: for fronts with porticoes, whose parts lie on several planes. |

## The record

```json
{ "id": "meek-1", "source": "REF-037", "of": "front width",
  "views": [ { "name": "left", "file": "docs/history/buildings/x.jpg", "size": [1389, 868], "corners": [[0,0],[0,0],[0,0],[0,0]], "at": [0, 0], "w": 1, "h": 0.4 } ],
  "marks": { "door": [0.45, 0, 0.55, 0.21] } }
```

- **Fractions.** `u` runs to the right, `v` up from the ground; 1 is the main width named in `of` (a front's width, a vehicle's wheelbase). A mark is `[u0, v0, u1, v1]`.
- **A view by four corners** of a rectangle whose size is known: bottom left, bottom right, top right, top left; its lower left corner is `at`, its size `w`, `h`.
- **A view by points**: `points`, four or more pairs of a picture point and its `[u, v]`, known from another view of the same thing: an old
  photograph taken along the street is laid straight by the windows that still stand.
- **A view by its camera** (Street View): `camera: { focal, pitch }`, `level`: two points of one level line,
  far from the horizon (or `turn` in the camera, degrees from square to the wall), `places`:
  two picture points with their `[u, v]`, the first also sets the ground. With a field of view of 90 degrees the focal length is half the picture's height.
- **A closer picture from the same stand**: `beside: "main"` and a camera of its own (`focal`, `pitch`, `turn`); it needs no places.
- **The turn of a camera** is checked with level lines high on the front, at both of its ends.
- **How far a plane lies back**: read a part that is the same on the left and on the right (two pilasters, two urns). On its true plane both lie as far from the middle.
- `shows`: the part of the sheet this view fills, where several overlap.
- **Pictures we may not store** (Street View, aerials, protected photographs) are never copied into this public repository: `file` is a name
  and `link` says where to see it; whoever measures again fetches it and gives the folder with `--pictures`.
- Only what lies in the plane of the front measures true: a cornice that stands out half a metre looks higher from the street than it is.
  Say so in `note`, and take its height where it meets the wall.
- **Two views of one front** meet where neither looks steeply along it. Check the join by a cornice that runs through both, and by the
  distance of the feet of one and the same pier in both, never by its width: a pier stands proud, so each view shows another side of it.
- How deep the windows lie (`deep`, in main widths): take a window far to one side of the camera, read how much of its jamb shows between stone
  and frame, and multiply by the camera's distance over the window's distance along the front.
- **What is set back** (door leaves, panes, fanlights) shifts towards the viewer: take the edge of the opening in the wall, not of the joinery.
- `notBuilt`: what was measured and is not in the game, by name. A mark without a part fails the test.

The fronts of Harbour Street and Tyne Street: the table is `src/sim/frontMeasures.ts`, the test `tests/frontMeasures.test.mjs`, the game's
pictures square on come from `tools/visual/frontshots.mjs`.

## The check sheet

`built.mts` writes what the game has built (`front <id>` or `plan`) as numbers; `check_sheet.py` compares it with the record of the photograph or with the plan of 1911 and draws the sheet for Gilles: PASS or FAIL across the top, exit code 1 on FAIL. Its limits are the constants at its top. What each kind shows and proves: `handover/mistral-new-town/SHEETS.md`.
