# Five more generated street people (C-141, P-51)

Gilles, 26 Dec 2026, 21:43 NZ: "Make more models", in answer to why three quarters of the street people keep the plain figures.
What the Mac run has to do is in `run-block.md`. This file says why these five, and how they go into the game.

## What people wear (counted from the game's tables, `tools/census.mjs`, main fa1fd97)
224 people on foot, 184 of them grown up. **33 of the 184 wear a generated body today (18%)**. (The "38 of about 140" in ISSUES.md C-141 and the
decision of 26 Dec was wrong; the same count on d65f6a2, the merge itself, gives 33 of 184. Correct both with the fit.) Carters, motorists and
cyclists are not in the count.

| Cut (without apron) | Grown people | Thames St | Harbour St | Body |
|---|---|---|---|---|
| Man, sack coat | 42 | 16 | 18 | have it (gentleman) |
| Woman, blouse and skirt | 29 | 8 | 14 | **new: street-blouse-1914** |
| Man, waistcoat | 21 | 3 | 10 | have it (worker) |
| Man, long coat | 17 | 2 | 10 | **new: street-overcoat-1914** |
| Woman, jacket and skirt | 15 | 6 | 7 | have it (townswoman) |
| Man, tunic (constables, one captain) | 14 | 5 | 8 | **new: street-constable-1914** |
| Woman, long coat | 12 | 4 | 7 | **new: street-ladycoat-1914** |
| Man, shirt and braces | 9 | 3 | 5 | **new: street-shirtman-1914** |
| **Covered** | **159 of 184 (86%)** | 47 of 56 | 79 of 94 | 8 bodies |
| Any cut with an apron | 19 | 6 | 12 | later: an apron laid on the body by code, no model |
| Jersey 4, overalls 2 | 6 | 2 | 3 | stay built |

The Thames and Harbour columns are the people within a few metres of those two streets; the rest stand elsewhere.
The 40 children stay built: they need a boy and a girl of their own, a later batch.

## The structure: body x head x hat x cloth, instead of one model per outfit
Today a model is matched by its cut AND its hat, so a bowler model leaves out everybody in a boater. From now on the dress row picks each layer:

1. **Body** by `top` (table above): a row in `GENERATED_BODIES`, `wears` without `hat`.
2. **Head** by `face`: a new table `GENERATED_HEADS`. Each model gives one body and one head, cut apart at the collar.
   Men: shaven = shirtman, moustache = gentleman and worker, walrus = constable, beard = overcoat. Women: townswoman, blouse, ladycoat by number.
   Today the model's own face is drawn whatever `face` says; this mends that.
3. **Hat** by `hat`: the code-built hats of `figure.ts` (`hat()`, exported as `buildHat()` the way `buildProp()` is), on the head bone.
4. **Cloth** colours as today (`cloth`).

So a new outfit stays one model and one row, and every new model also adds a face for all the others. Nobody meets their double: the rule goes from
"each body once per group" to "each HEAD once per group". Counted: in 11 groups (six for the walrus, three for the shaven face, one for
the beard, and the fourth woman at the Harbour Market) one person too many wants the same head. Those 11 take a free head by a changed variant number in the group's row;
left as they are they stay built, and the cover is 148 instead of 159.

**Tried on 26 Dec** with the three models we have (`trial-bodies-heads-hats.png`, drawn by a small program of my own, not the game; magenta = one sees the inside):
heads, bodies and hats fit each other on the same bones. Two gaps, both from models made with a hat on: no scalp under another hat, and no neck below the collar. Hence the
brief: **bareheaded, neck in view.** The three old heads: close the scalp with a cap in the hair colour and draw the neck 3 cm down.

## Drawing limits: the hard part
Thames Street 13:00 with riders draws 234,167 of 235,000 triangles, without riders 222,145 (CI, main 902b772). A built figure has about 2,500 triangles, a generated
one about 3,700 to 45 m and beyond. 126 more of them at today's detail do not fit, and the limit is not raised. So the fit needs **the cost of a generated person
at or under a built one**:
- beyond 12 m start from 2,400 triangles, not 4,400 (`trial-4400-3000-2400-triangles.png`: cloth stays, faces blur, and 12 m hides that); full detail only inside 12 m;
- three triangles in ten go into the head: keep the head's share, cut trunk, legs and skirt harder;
- measure with `renderBreakdown()` before and after, all reference views; if it does not fit, merge fewer bodies, blouse and overcoat first.
Models with calm cloth and few folds help: the prompts ask for it.

## The build without Blender
There is no Blender in the cloud and none on the Mac. It is not needed: `tools/prep.py` + `tools/prep.mjs` took the memorial lion (938,000 triangles, 37 MB) to under
20,000 with its colours in under a minute, with the game's own simplifier. Two corrections to make there: the file's axes and facing (check against
`sources/street-worker-1914/source.glb`: y up, face to +z), and normals. Then a spec per body (`"builder": "street_body"`), `sources/<id>/source.glb`, `source.json`
and `input.jpg`, and `npx tsx tools/assets/streetBodies/build.mjs`.

## Fit, in order (cloud thread of the task "Make more Meshy models for the street people")
1. PR 1, no new model needed: heads and hats as layers for the three bodies we have, with the lighter far shapes. Measure.
2. PR 2: the five bodies, as many as fit.
3. Each: all tests, figure check, reference shots, fresh reviewer who has not seen this file's conclusions, `docs/TECHNICAL.md` §4.3, ISSUES C-141 with the right count.
The raw GLBs stay on qa; only `source.glb` goes to main.

## Dress: what it rests on
MOOD.md §2.1 (women in white blouses, long dark skirts; men in dark suits, waistcoats, boots) and `src/sim/people/outfits.ts`. Overcoats, braces and the plain
tunic are general 1914 dress, tagged **D** there, not Oamaru facts. No badge, number or lettering on the constable.
