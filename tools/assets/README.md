# Generated models (Blender, headless)

Pipeline started December 2026 (ISSUES.md C-095). What to build next, budgets and who may edit what:
[PLAN.md](PLAN.md).

| Asset | Builder | In the game |
|---|---|---|
| `wheelbarrow-1914` | `wheelbarrow` | Cape Wanbrow, via `mountModel` |
| `memorial-statues-1905` | `memorial_statues` | Lion, trooper and trophy of the Troopers' Memorial (C-228), one node each, carved by `carving.py` from the lists in `memorial_lion.py`, `memorial_trooper.py`, `memorial_trophy.py`; placed by `CARVING_PLACES` in `src/sim/troopersMemorialModel.ts` |
| `driver-arthur-1914` | `organic` (skinned, colours from a picture, clips also sitPoint and wave) | Arthur in all his places (U-085): at the wheel and stepping out of the car (`modelTGeometry.ts`), at the garage and as a passenger (`passengers.ts`) |
| `driver-gilles-1914`, `passenger-amanda-1914` | `organic` (skinned, colours from a picture) | Gilles and Amanda, drivers and company of `src/sim/roster.ts` (U-072, U-075) |
| `dog-farm` | `organic`, anatomy `farm dog` (source by `fur_prep.py --picture`) | the farm dogs and the Race's Shep, dyed per dog, `src/sim/streetDogs.ts` (C-180) |
| `cat-tabby` | `organic`, anatomy `cat` (source by `fur_prep.py --picture --levels "to dye"`) | the street cats and the Race's, dyed per cat, `src/sim/streetCats.ts` (C-175) |
| `goose-grey` | `organic`, kind `bird` (`organic_bird.py`; source by `fur_prep.py --coat feathers --face goose --wings goose`) | the geese of the town and the Race's, `src/sim/streetGeese.ts` (C-181) |
| `kiwi-brown` | `organic`, kind `bird` (source by `fur_prep.py --coat locks --face kiwi --straight`) | the kiwi of a Pre-Race night, `src/sim/nightKiwi.ts` (C-188) |
| `passenger-lady-1914` | `organic` (generated mesh, skinned, clips idle/walk/sit/sitLap/sitHoldHat) | the lady passenger, seated and waiting, via `src/sim/skinnedFigure.ts` (P-12) |
| `loco-nzr-f-1914` | `loco_tank` (nodes: body, axle_0..2, rod_L/R, conrod_L/R, crosshead_L/R) | the harbour shunter, wheels and motion driven by `src/sim/railStock.ts` (U-060) |
| `wagon-nzr-l-{wool,grain,coal}-1914` | `wagon_four_wheel` (nodes: body, axle_0..1) | the three wagons behind it |
| `street-worker-1914`, `street-townswoman-1914`, `street-gentleman-1914` | `street_body` (`streetBodies/`: Node, no Blender; 16 bones of the street people, no clips, the cloth of each corner in the file) | people in the street whose dress they fit, via `src/sim/people/generatedBody.ts` (P-30) |
| `seated-man-1914` | `seated_body` (`seatedBodies/`: Node, no Blender; `makeSeated.ts` takes a driver's body as he sits and the heads of street men, closes the throat, makes a new jacket back; nodes `body`, `head-gentleman`, `head-worker`) | the rider of the Triumph (C-206) and the drivers of the three Buicks (C-211) |

## Data path

```
generator GLB (Meshy, local only)  organic route: raw download, never committed (meshy/ is git-ignored)
        │  tools/assets/organic_prep.py: weld, decimate to ~20k, bake the texture into vertex colours
tools/assets/sources/<id>/        source.glb (committed input) + source.json (raw hash, generator, licence)
        │
tools/assets/specs/<id>.json      what the model is: dimensions, period notes, materials, budgets
        │
tools/assets/build.py             reads every spec, runs tools/assets/builders/<builder>.py in Blender (bpy)
        │
tools/assets/pack.mjs             packs the export to about half its bytes (C-166). Decoded, every number has the type it had and
                                  is at most 0.1 mm off, so no code that reads a model knows; what is kept of each kind is `KEEP`
                                  In the clips it leaves out what stays at rest in all of them (`dropStill`): two thirds of what Blender writes
        │
public/models/<id>.glb            one or more named mesh nodes, one primitive per material, optional vertex
                                  colours, no textures; skinned assets add one armature and glTF clips
tools/assets/manifest.json        triangles, bytes, sha256, bounds, nodes, bones, clips (written by build.py)
        │
src/sim/assetModels.ts            MODEL_FILES table; mountModel() for static props; standInFor() keeps
                                  the primitive fallback out of sight unless the GLB cannot load; bringForward()
                                  fetches the people in the car first (U-086);
                                  loadModel() for skinned figures (scene + clips)
src/sim/arrivals.ts               where each model is first seen: a new one needs a row (C-197)
src/sim/driverRig.ts              the skinned driver: IK arms on the wheel's grip points, feet on the pedals
tests/assets.test.mjs             CI check, no Blender needed: GLB matches manifest hash, within budget,
                                  origin on the ground, listed in MODEL_FILES
tests/loading.test.mjs            what a player waits for: start, lesson, one game, with each file's share
tests/packedModels.test.mjs       every model is packed; packing keeps every triangle and number. A file built before 25 Dec 2026:
                                  node tools/assets/pack.mjs --manifest public/models/<id>.glb
tests/driverRig.test.mjs          hands within 5 mm of the rim and the figure inside the tub across full lock
```

## Rules

Driver hands (U-057): `figure.gripBarRadius` in the driver specs must equal `GRIP_BAR_RADIUS` in
`src/sim/steeringWheel.ts` (the rim section plus a glove); `tests/driverRig.test.mjs` checks it. Change the wheel
there, then the spec, then rebuild.

Rail vehicles: the GLB origin is the flange bottom, 0.025 m under the rail top (`RAIL_FLANGE_DEPTH`), so nothing is
below y = 0; wheelsets are separate nodes with their origin on the axle. `src/sim/railStock.ts` repeats each vehicle's
half-length and wheel radius, and `tests/railStock.test.mjs` checks them against the spec and the manifest.

Skinned assets: bone names use `_L` / `_R` (Three.js strips dots from node names). A builder that writes
several meshes names each node, so the game can show or hide parts (the driver's body is hidden in the cockpit
view, his arms stay). Each material is a separate draw call: crowd figures keep to two (PLAN.md section 5).

- **Never edit a GLB by hand or in AI Studio.** Change the spec (or the builder), rebuild, commit spec + GLB +
  manifest together. The test fails if the GLB and manifest disagree.
- **Game units and axes:** metres, +Y up, +Z forward, origin on the ground. Builders work in game coordinates;
  `common.Assembly` converts to Blender's Z-up once and the exporter converts back.
- **Everything derives from the spec's numbers**, so parts stay joined when a dimension changes (the tray sits on
  the shafts, the shafts on the axle brackets and legs).
- **Budgets** (`budget.maxTriangles`, `budget.maxBytes`) are enforced by `build.py` and by the test.
- **Period facts** follow HISTORY.md: a spec's `period.status` says whether its details are checked against a
  source. A generic type is fine; a named maker or a dated detail needs a source.
- Keep the primitive version in the game code as the fallback until the GLB path has been verified on the
  published game.

## Organic route (people and animals, P-12)

Code-built bodies read as toy robots, so organic figures start from a generated mesh. The generated mesh is an
input like a photo: it fixes the shape and colours, never the skeleton, clips or game behaviour.

1. Make a front image (Google Flow), generate in Meshy (image to 3D, Texture on, Standard resolution, Licence
   Private on the paid plan), download the GLB into `meshy/` at the repo root (git-ignored).
2. `.venv-assets/bin/python tools/assets/organic_prep.py meshy/<raw>.glb <id> --forward=-Y --generator Meshy
   --licence "<licence>" --image <input image>` writes `tools/assets/sources/<id>/source.glb` and `source.json`.
   Animals with fur go through `fur_prep.py` instead (`--coat poodle|curly|short|long`, a row in its `COATS`): the generator carves fur as
   hard ridges that read as scales. It stands the animal straight, smooths the ridges, raises soft tufts and keeps a share of the
   triangles for the face. `--head 2` widens the stretch around eyes and nose for a dog whose head is large for its body.
   `--muzzle 0.26 0.26` draws the muzzle out and slims it, by shares of its own length and girth, when the generator made it too blunt.
   `--face cat` measures the head as a cat's (a row in `FACES`) and leaves whiskers alone. Colours go on the corners, which costs no
   texture; stripes and spots are finer than the triangles, so a patterned coat takes `--picture 768`, one baked JPEG (`--quality 65`: fur and feathers hide the rest, and every player downloads it) with the head drawn
   larger. `--levels "to dye"` keeps only its light and dark, pale enough for the game to multiply with a coat colour (`CAT_COATS`).
3. Spec with `"builder": "organic"`, `source.path`, `source.sha256`, `source.credit` (when the licence needs one)
   and an `organic` block (`kind`, `height`, `targetTriangles`, `skirt`, `stride`, `passenger`, `gestures`).
   `gestures` names per-character clips from the registry in `figure.add_clips` (e.g. `sitCheer` for Tommy);
   an unknown name fails the build.
4. `builders/organic.py` scales and grounds the mesh, measures shoulders and arm tips, builds the shared figure
   skeleton, skins it (bone heat, proximity fallback, skirt rule), lowers the arms into the rest pose and adds
   the shared clips from `figure.add_clips`, so a generated figure moves like a built one.
5. A credit goes into `src/sim/assetCredits.ts` (shown in Settings > About); the test checks it.

**People with known faces (U-072).** Corner colours blur a face and a printed dress, so these two keep a picture:

- `organic_prep.py --texture 1024` keeps the mesh's own picture beside the source, `--detail` spends more triangles on the face, and
  `--retouch <table>` runs `organic_retouch.py` first: one JSON table of shape changes along the head and of colour changes,
  kept as `retouch.json` with the source, so a likeness is corrected without a new generation.
- How the picture is cut (C-169): every edge of a chart can show in the game as a speck of its neighbour's colour. `merge_slivers()` joins
  the hundreds of tiny charts of the automatic unwrap to their neighbours (Mrs. Kensington: 963 to 140), gaps are 4 texels, and
  `--face X:Z0:Z1` makes the front of the face one chart (half its width, chin and hairline as height fractions).
- `--patch X:Z0:Z1:K:S` gives the front of the trunk one chart of its own with more triangles and more texture (buttons stay round), `--band
  Z0:Z1:K` more triangles to a level all round (a white collar's edge in a dark coat).
- A stout man's sleeve joins his coat low down, near the elbow: `driver.sleeveFrom` (metres from the shoulder) says from where on it hangs
  free, and above it the share of the arm fades evenly along the inner side. A short coat worn closed: `seatedFit.hem`, the height of its hem.
  `glassHand` places the hand of the clip `sitSpyglass`; that hand stays closed in every clip (Captain Pike, C-173). `pipeHand` does the same for the left hand and a tobacco pipe: in the lap (`rest`), before the chest while he stands (`stand`), at the lips (`mouth`, clip `sitPipe`, C-195).
  `piper.finerElbow` or `driver.finerElbow` (metres): the longest edge left round the elbows, for an arm that stays bent (C-195). It makes them round without cutting the figure anew from its source.
- `--fists K:S:A` instead of `--hands` for hands the generator made closed: no finger joints, only where the wrist is and which way the fist points
  (`hands.json`). In the spec, `piper.armLength` and `piper.sleeveFrom` mean what they do for a driver.
- A chart of the picture that folds over itself paints two places with one colour (red patches in a green check). `merge_slivers()` looks for such charts and
  takes them apart.
- A kilt (C-182, `organic.piper`, `builders/piper.py`): the generator closes it underneath with a disc grown on to the legs. `kilt.py` takes that away, lines the
  cloth, carries the legs on inside and hangs the kilt on six bones that the thighs push out. `plaid.py` lays a separate cloth on the figure in his playing pose
  from one table; `added_cloth.py` puts a strip of tartan and plain patches on top of the figure's own picture, so everything stays one mesh with one picture. In the
  figure check `PLEATS` says how far a kilt's pleats may open.
- `organic.unfold` lays flat the single triangles that the generator left folded over (`builders/organic_folds.py`): in a pose they open into
  dark slits. Set it for every new figure.
- `organic.face` rounds a nose that the few triangles leave with an edge and lays its outline on the profile of the reference picture, in
  millimetres from the tip (`builders/organic_face.py`). Measure first: outline of the picture against outline of the model at the same height.
- `organic.easeArmpits` in a spec evens the weights between trunk and upper arm, that many passes, when a raised arm tears a blouse.
- `organic.driver` in the spec makes a driver of a generated body (U-074), with the arms and hands the generator made
  (`builders/organic_arms.py`). Pipeline: `organic_prep.py --hands K:S:A` keeps more triangles and picture on hands and sleeves and
  measures the finger joints on the raw mesh (`organic_hands.py` -> `sources/<id>/hands.json`); the build stretches the arms to
  `armLength` (shoulder to wrist as a share of the height: generators draw them short; right is what brings the hanging wrist near 0.485 of the height, and the figure check looks; the elbow lies at `ELBOW_SHARE`), gives them finger bones and helper bones at the elbow and along the
  forearm, and works out the hand closed round a bar of `gripBarRadius` lying `gripLean` degrees aslant in the palm (clip `grip`; the
  log prints how far each finger's skin is from the bar). `inCarScale` is the size the game seats him at. The input picture needs the
  hands open or half open with the fingers apart, arms away from the coat. `pressBack` presses the coat's back flat between two
  depths, or it comes out through the seat back. Only the shape `seated` is pressed (for plain trousers that shape holds nothing else): whoever stands or walks
  keeps the back he was modelled with (U-090). The numbers belong to that figure; `tests/driverRig.test.mjs` measures the result.
  Never go back to tubes and code-made hands on a generated figure.
- The same figure's long coat (`builders/organic_coat.py`, `builders/organic_lap.py`): a generated coat skirt bent at the hip and knee
  folds into boards and shards, whatever its weights. So the seated man between waist and shin is modelled afresh: two trouser legs in
  his own measured shape, a coat panel with thickness over each thigh, and the coat's tail down to the seat, all in the rest pose and on
  the same bones, coloured from plain pieces of cloth in his own picture. The shape key `seated` swaps the standing lower body for this
  one by drawing the unused one into a point; the game drops those faces once (`src/sim/seatedShape.ts`), so only one is drawn. The
  measures (hem, edges, folds, thickness) are the table at the top of `organic_lap.py`.
- A long skirt goes the same way (`"seated": "skirt"`, `builders/organic_skirt.py`; the coat is `"seated": "coat"`, and `organic_swap.py` is
  what both share): one cloth over both legs, its widths in the table `SHAPE`, its rows in `ROWS`, close together at hip and knee. A figure
  with a picture gets a strip added on top of it into which the standing skirt is copied, so the print runs on over the lap.
  `seatedFit.cover` is how far above the hip cut it begins (share of the height): the lower edge of the belt. What stands out in front
  on one side only (a flower at the belt) is kept.
- `strideM` (metres covered in one round of two steps) builds `walk` from the path of the feet (`builders/human_walk.py`) and stores the stride
  for `SkinnedFigure.walk()`. Every figure who goes somewhere in the game needs it: without a stored stride that call moves no leg. `stride` is the older
  clip, swung by the clock, for figures who only stand and sit;
- `armsOut` (degrees) lets the arms of `idle` and `walk` hang clear of a wide skirt;
- `hatHand` places the right hand of the clip `sitHoldHat`: the wrist in the figure's own coordinates, where fingers, palm and elbow point;
  `reach()` in `builders/figure.py` works out the arm. Use it for any hand that must be at a place, rather than angles by eye.
- `driver.tipShare` is the most a finger's last joint bends for each degree of its middle one (0.8 looks like a hand). Without it the knuckles
  lie flat on the bar and the hand looks open from outside.
- `driver.gripShift` (metres) moves the hold from the middle of the hand towards the index finger: a thick index finger then keeps clear of
  the spokes. `driver.sleeveEase` (metres) goes with `organic_prep.py --free-sleeves` (`organic_sleeves.py`), for a figure whose sleeves the
  generator has joined to the coat: over that length the parted lips pass from coat to arm.
- Arms at the wheel (U-078): with arms of the right length, elbows that fold or stand out mean that the figure sits too near the wheel. In this order:
  `driver.pressBack` and a smaller `sitsForward` (shoulder to wrist about 0.42 to 0.47 m), then `driver.elbowPole` (outward, up, forward), then `driver.sleeveSlim`
  (mean radius in metres at `upper`, `elbow`, `cuff`) for a sleeve that hangs as a bag below the elbow. Further back the knees come under the wheel: `driver.knees`
  (left, right: outwards for each part up); `driver.soles` lifts thick boots off the floor. Look with `tools/visual/armshots.mjs`, beside a driver already accepted.
- `seatedFit.suit`: jacket and trousers of one cloth, the jacket ending on the hips (`seatedFit.hem`). `seatedFit.room` (metres): from the
  middle of the figure to the car's side, which presses a stout leg or a wide skirt flat. `seatedFit.swing`: how much of the shin's turn the
  hem of a skirt takes in a stride (0.6 unless the boots come through).
- `driver.tipFlesh` (metres by finger): how much thicker a figure's fingertips are than the usual ones. Set it by the grip test: no finger deeper in
  the rim than 5 mm, none in a spoke at full lock.
- Plain trousers or overalls need no second lower body: `"seated": "trousers"` (`builders/organic_trousers.py`) only shares the cloth out between
  the bones, with a longer bend behind the hip and the knee than in front, and cuts large faces there smaller.
- `shadeByArea` stops the thin edges of straps and pockets from throwing light wedges on the cloth beside them.
- `gestures` names clips made for this figure only (`GESTURES` in `builders/figure.py`): `sitCheer`, `sitPoint`, `wave`, and two ways to wait in
  the street: `waitFolded` (upright, hands folded) and `waitSway` (swaying from the ankles, soles flat). `waitHands` says where the hands are
  meanwhile, by side, written as `hatHand`; `figure.waits` in `src/sim/roster.ts` names the clip the game plays instead of `idle`.
- `driver.sitsForward` (metres) seats a shorter driver nearer the wheel. Set it by the test: at full lock the elbow must stay bent.
  `driver.sitsHigher` is the cushion under them, so that the elbow stays below the shoulder; `driver.elbowRoom` how near the door the
  elbow joint may come (the arm's own radius there with its sleeve).
  `lapArms` in the spec poses the arms of `sitLap`. A knee that looks jagged is often a knee
  that goes into the dash: look from the side first.
- A picture costs a texture and a shader program, so it is for people seen from arm's length, not for the street. Beyond 4.5 m
  `render/riderTiers.ts` draws these two with fewer triangles.
- The photographs and the images made from them stay out of the repository, pull requests and published pages.

Street people (PLAN.md section 5) come as two specs on one source: `<id>` (up to 3,000 triangles) and `<id>-lod1` (850) for
beyond ~20 m. `organic.rigTriangles` measures the skeleton on the same mid-size mesh for both, so their bones match
and one animation state can drive either. `organic.nearestColours` (distance version) takes each vertex colour from
the finer mesh instead of averaging, for clothes with strong light/dark edges; compare both ways in a render.

In the game, `src/sim/skinnedFigure.ts` swaps the GLB in for the primitive rig: the caller keeps animating its
pivots and picks gesture clips (`play('sitHoldHat')`); seated figures get their legs solved to the car floor,
because seat and floor heights belong to the car, not the clip. The car's seat audit
(`__oamaruQa.seatBoundsAudit()`) measures the skinned mesh as posed.

Four-legged animals use the same route with `"kind": "quadruped"` (`builders/organic_quadruped.py`, first
user `horse-draught-1914`). `prepare()` drops loose hair islands under 0.5% of the size and fills holes, or
bone heat fails on every vertex. The skeleton (spine, two neck bones, head, three tail bones, four bones a leg)
is measured from the mesh: hooves from the ground clusters, leg joints by following each leg up at fixed
shares of the withers height, withers and rump from the top line, neck root at the withers, tail from the
centre strip behind the hind legs. The stance is squared (both hooves of a pair level) before it becomes the
rest pose, and the mesh is re-grounded. The hind leg zig-zags (stifle ahead of the leg's centre line, hip
joint behind and above it) and the shoulder joint sits ahead of and above the elbow: a straight stack of joint
centres gives a stiff leg with no reach. Dogs also have `sitUp` (upright on the haunches, solved on the
model's own skin; its measures are printed by the build and kept in the GLB). Spec keys for bodies that sit low
or hide in long hair, all shares of the withers height unless said otherwise: `bellyFrom` (height under which skin belongs to a leg alone,
0.36), `blendSkin` (rounds of evening out weights where long hair would tear, 0), `sitSink` (how far the hair under the haunches gives way,
0), `sitMax` (most degrees the hips lean, 62), `sitFold` (how near hip and hock come, as a share of thigh and shin together, 0.35), `sitTail` (`up` leaves a curled tail over the
back, `round` lays it beside the dog, `sitTailSide` degrees round from straight back, 75; `sitTailLower` degrees lower for a hanging tail that bends away from its root; with `sitTailCurl` it lies on its side, so that its own bend goes round the haunch, and each joint bends that many degrees more), `straightFore` (how far the wrist, which hair hides, is moved to the line from elbow to
fetlock: 0 to 1). Clips: `walk`, `idle`, `graze`, `lie` (sternal: legs folded under,
body lowered; Baa-bara rides the bench in it).

Birds that walk (`organic.kind` `bird`, `builders/organic_bird.py`, C-181): the skeleton is a row of `BIRDS`, read off the side view, and the
skin follows by rule instead of bone heat. The legs hang on the root and the body rolls over them, which is the waddle; the toe tips of a
bearing foot stay on their spot (the build fails past 6 mm). A model stands with closed wings, one surface with its back, so
`fur_prep.py --wings` paints a strip of open wing into the picture and the builder adds the open wings, folded away inside the body until `run` or `flap` spreads them. A bone `closed` draws the closed ones in meanwhile, or the bird would have four.
Thin parts (webbed feet, tail feathers) are reduced with the head: `low`, `rear` and `share` in its row of `FACES`.
Hair or feathers modelled as thousands of loose blades fall into shards when they are reduced: `--coat locks` draws one closed skin over them
and takes the picture from the blades (`remesh`, `calm` in `COATS`). `--straight` leaves a model that already looks straight ahead as it stands.
A clip `probe` (row `probe` in `BIRDS`) puts the bill to the ground.

The `walk` (P-14) is built from hoof paths, not joint swings: a four-beat walk in which each hoof is planted
for 62% of the cycle and slides back under the body by exactly the stride, then swings forward in an arc;
every key solves the leg to reach its hoof (carpus folds back, hock folds forward in swing) and the body sinks a
little when a leg reaches far forward or back. The build re-poses the rig and fails if a planted hoof leaves
its ground path by more than 1% of the withers height. The stride (`organic.walkStride` x withers height,
default 0.72) and the measured error are written into the rig node's glTF extras (`gait`); the game advances
the walk by distance travelled / stride (`src/sim/gait.ts`, `SkinnedFigure.walk`), so feet stay planted at any
speed. Skin weights: a leg bone keeps weight only within reach of its own axis (`TRUNK_REACH`: the top bone a
little further, for shoulder and thigh); the rest goes to chest or hips, or the legs drag the belly like jelly.
The build measures the barrel between elbows and stifles over the walk and fails above 2% of the withers height
(horse 13 mm). `tests/gait.test.mjs` checks the extras. What differs between animals is a row in
`ANATOMY` (`organic.anatomy`: `horse`, `dog`, `cat`): joint heights, reach, stride and the order of the feet. The dog's row also turns a
head that looks aside back to the front (measured by mirror symmetry), and below the belly gives skin only to its own leg, or thick
curls and paws stay pinned to the trunk and tear. The build fails when any edge of the skin grows by more than `SKIN_STRETCH` over
the walk. Make `walkFrames` a multiple of 12, or the walk's keys fall between frames and planted feet surge. The game recolours the coat
per animal (`recolourCoat` in `skinnedFigure.ts`: only what has the coat's strong colour is dyed; white legs, black points and horn keep theirs), so one
mesh gives a bay, a chestnut and a grey. `organic.hooves` cuts each hoof off at the coronet and makes it anew from the table `HOOF` in
`builders/organic_hooves.py` (C-176): reduced to street size, a generated hoof is a pointed wedge.

## Build

```
python3 -m venv .venv-assets && .venv-assets/bin/pip install -r tools/assets/requirements.txt   # bpy, ~1 GB
.venv-assets/bin/python tools/assets/build.py                 # all specs
.venv-assets/bin/python tools/assets/build.py wheelbarrow-1914 --preview   # one spec + PNG previews
```

`bpy` 5.3.1 needs Python 3.13. The build is deterministic (same spec gives the same GLB hash) and takes about
3 s per asset; a figure's check adds 10 to 60 s, most of it for the picture (`--no-sheet` leaves it out); `--preview` adds two Cycles CPU renders in `tools/assets/previews/` (not committed).
Cycles is used for these previews only; whether it should also bake shading into models is trial C-136
(`docs/TECHNICAL.md` §6.2).
Gemini in AI Studio cannot run Blender: it can edit a spec, and the cloud pass rebuilds and commits the GLB.

## The figure check

Every figure of the organic route is checked when it is built, so that a part that code has replaced, or a skirt that tears
when somebody sits down, stops the build instead of reaching the game (C-163).

| Part | Question | Where |
|---|---|---|
| Provenance | Which surface is still the source model's? | `builders/figure_stamp.py` marks the prepared source, `figure_check.py` reads the marks |
| Shape | Does a standing figure's trunk or head lie more than 2 cm forward or back of its place in the source? | `provenance()` in `figure_check.py`, reported as `moved` (U-090) |
| Poses | Is anything torn, crumpled, inside out, buried or bent wrong, as the game shows it? | `figureCheck/poses.mjs` (one row per figure, posed by the game's own code), `measure.mjs`, limits in `check.mjs` |
| Arms | Are a person's arms too long, unequal, or the forearm too long for the upper arm? | `armBuild()` in `measure.mjs`, limits `ARMS` in `check.mjs`; reported with the pose `idle` |
| Arms at the wheel | Does an elbow fold too far, stand out sideways, or a sleeve swell or pinch? | `armsAtWheel()` in `measure.mjs`, limits `AT_WHEEL` in `check.mjs`; reported with the three poses at the wheel |
| Picture | Does it look like the source? | `previews/check/<id>.jpg`: source above, poses below, whole and close up. People also from straight ahead, in true profile from both sides and from straight behind: that is where a nose, a neck and a back show. **Never committed: some are portraits** |

- A part replaced on purpose is named in the spec, `"figureCheck": {"replaced": [{"part", "bones", "why"}]}` (`"lost"` and `"moved"` likewise).
- A fault that waits for its repair is named in `"known": [{"poses", "why"}]`; `why` starts with its row in ISSUES.md. The build
  then goes on, the figure stays `"passed": false`, and `tests/figureCheck.test.mjs` asks for the row's removal once it is mended.
- The result is `figureCheck` in `manifest.json`: `passed` for the figure, `ok` and the measured numbers for each pose.
  The test repeats the poses on every CI run without Blender, so a changed seat or clip is caught too.
- The check does not judge a face, a colour or a period dress. Look at the picture.

## Adding an asset

1. Write `specs/<id>.json` (copy the closest existing spec) and, only if no builder fits, `builders/<builder>.py`
   with `build(spec)` returning an `Assembly` (one mesh) or a list of Blender objects (an armature and the
   meshes it skins). People use `figure`, four-legged animals `quadruped`.
2. Run the build with `--preview` and look at the previews.
3. Add `'<id>': 'models/<id>.glb'` to `MODEL_FILES` in `src/sim/assetModels.ts` and call `mountModel(group, '<id>', fallback)`
   where the primitive version is built today.
4. Add or reuse a QA scenario that reaches the spot (`src/qa/scenarios/index.ts`) and take before/after shots.
