> **Do not run before Thu 31 Dec 2026, 21:16 NZ (Gilles, Mon 28 Dec 11:54 NZ: weekly credits are running out, "we will wait until Thursday"; PENDING P-51).**

## EXTRA (Gilles 26 Dec 21:43 NZ, "Make more models"): five street people, Flow + Meshy -> staged (C-141, P-51)
Copy this block into PLAN_TONIGHT.md for the first evening run from Sun 27 Dec on, as its last item. If a run ends early, the next one goes on with the models still missing.

**When:** after the Gemini passes and their republishes; at most 75 min. Never delays or replaces a Gemini pass. Lease as usual (SKILL §2f).
**Sign-in:** Flow and Meshy must already be signed in in the built-in browser. A sign-in page: log "EXTRA street people: not signed in to <site>" and stop. Never sign in, buy credits, change the plan or accept terms.
**Credits:** read the Meshy balance first and log it. One model = 35 credits (Image to 3D with texture; that is what the hand and the lion cost). Five = 175. **Cap 245** (two retries). Below 175: make as many as the balance pays for, in the order below, and log it. If Meshy shows a price other than 35, stop when the cap would be passed.
**Licence:** Private. **Settings:** Image to 3D, single image, Meshy 7.5 Flagship, Ultra 2K, Texture on, Image Enhancement on, Pose off, Split off.

**Look first (no credits):** search My Assets for a figure like the one wanted (bareheaded, arms held out). Other sessions make figures too.

For each figure, in this order (most people covered first): **1 blouse, 2 overcoat, 3 constable, 4 ladycoat, 5 shirtman.**
1. **Flow:** 2 images, aspect 2:3 or 1:1, 2K, prompt = FIGURE + COMMON. Attach as pose reference only `tools/assets/sources/street-worker-1914/input.jpg` (men) or `tools/assets/sources/street-townswoman-1914/input.jpg` (women) from main, with the sentence "Use the attached picture only for pose, camera and light; the person, hair and clothes are different." No other picture is uploaded.
2. **Keep the image only if all hold:** bareheaded; whole figure, boots included; seen straight from the front; arms straight and held out about 45 degrees with clear background between arm and body; open hands, five separate fingers; a hand's breadth of neck or collar between chin and shoulders; feet apart; no hat, bag, stick, glove, badge or lettering. Otherwise ask Flow again (at most 3 times).
3. **Meshy** with that image. Check: head, hands and both arms separate from the body, no hole in the skirt or coat. Retry once only for a fused arm, a missing hand or a broken face, inside the cap.
4. **Stage** under `staged/street-bodies-2026-12-27/<name>/`: `raw.glb` (the textured GLB; under 40 MB), `flow.png` (the picture uploaded), `meshy-preview.png`. After each figure commit and push, so nothing is lost if the run stops.
5. One `meshy-notes.md` for all: per figure Meshy's name for it, version, settings, licence, triangles, credits before and after, the prompt if changed, what looked doubtful.

**Do not** fit, reduce or merge anything: that is the cloud thread's job (README.md).

COMMON (end of every prompt):
> Full-length studio photograph of one ordinary, invented person of 1914, not resembling anybody known. Standing upright, seen exactly from the front at chest height, whole figure in frame from hair to boots. Bareheaded, no hat. Arms straight and held out from the body at about 45 degrees, clear background between arms and body, hands open with five separate fingers, palms towards the thighs, empty hands. Feet a little apart, both boots fully visible. Neck and collar clearly visible. Calm face, mouth closed, looking at the camera. Smooth matt cloth with few folds, plain colours, no pattern. Plain light grey background, soft even light, no shadow on the figure, no props, no text, no badge.

FIGURE 1, `blouse`:
> A New Zealand townswoman of about 25, slim, brown hair pinned up low and close to the head, flat on top. Plain white cotton blouse with a high collar, long sleeves slightly full and gathered at buttoned cuffs, a row of small buttons down the front; a broad black belt; a long plain navy blue skirt, gently flared, down to the ankles; black laced boots.

FIGURE 2, `overcoat`:
> A New Zealand businessman of about 55 with short dark brown hair and a full, neatly trimmed dark brown beard and moustache. A knee-length single-breasted charcoal wool overcoat, buttoned, with plain lapels; stiff white collar and a dark red tie; mid-grey trousers, clearly lighter than the coat; black boots.

FIGURE 3, `constable`:
> A sturdy man of about 45 with short dark brown hair and a large drooping walrus moustache, otherwise clean-shaven. A plain dark navy uniform tunic of 1914 reaching over the hips, high closed standing collar, one row of five plain brass buttons, a plain black leather belt with a simple brass buckle, no badge, no number, no stripes; trousers of a slightly lighter navy; black boots.

FIGURE 4, `ladycoat`:
> A New Zealand woman of about 55 with a round, friendly face, dark brown hair pinned up low and close to the head, flat on top. A long plain bottle-green wool coat, buttoned, with plain lapels, reaching to the middle of the shins; the high white collar of a blouse at the neck; a hand's breadth of dark charcoal skirt below the coat, down to the ankles; black laced boots.

FIGURE 5, `shirtman`:
> A lean working man of about 25, clean-shaven, short dark brown hair. A pale blue-grey collarless cotton work shirt, open at the neck, sleeves rolled up to the elbows; brown leather braces over the shirt and a brown leather belt; plain dark grey wool trousers; black boots.
