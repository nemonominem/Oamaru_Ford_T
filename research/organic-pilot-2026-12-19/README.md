# P-12 organic route pilot: lady passenger (19 Dec 2026)

- `lady-turnaround-sheet.jpg`: Google Flow (Nano Banana 3), Gilles's Flow project, 19 Dec 2026. Prompt: orthographic front/side/back turnaround, 1914 NZ townswoman for an afternoon tea party (white high-collared blouse, slim ankle-length navy skirt, belt, black ankle boots, wide straw hat with navy band), A-pose, empty hands, white background. Dress per MOOD.md §2.1 look targets (no named person).
- `lady-front.png`, `lady-side.png`, `lady-back.png`: crops of the sheet. Side view arms hang (not A-pose).
- Input to Meshy (free plan, CC BY 4.0 output, Gilles's decision 19 Dec). Generated mesh and source.json go to tools/assets/sources/ on main with the pilot PR.
- `horse-side.jpg`: Google Flow (Nano Banana 3), 19 Dec 2026: left-side orthographic reference of a 1914 NZ draught horse (Clydesdale type, bay, white blaze and feathered legs), no harness. Gilles: "We need to try a horse too". Generate in Meshy with Licence = Private (paid plan).

## Lady pilot in game (19 Dec, PR claude/p12-organic-lady)

`lady-before-after.jpg`: primitive vs organic route, same cameras. Rows: waiting on the footpath (waving),
aboard slow (hands in lap), aboard above 12 mph (hand on hat brim), and a front view of both seated gestures.
Seat audit passes for her in both poses. The first in-game check caught a stale GLB and an arm through the door
and feet through the floor; fixed by passenger gesture clips and a seated leg solve to the car floor.

## Schoolboy (next organic figure, 19 Dec)

`schoolboy-turnaround-sheet.jpg`, `schoolboy-front.png`: Google Flow (Nano Banana 3), 19 Dec 2026. Prompt: orthographic
front/side/back turnaround, NZ schoolboy about 11 in 1914 (tweed Norfolk jacket with belt, white collar, dark tie,
grey knickerbockers buckled below the knee, black wool stockings, black boots, dark flat cap), relaxed A-pose, empty
hands, white background. Generic type, no named person. Meshy: front image, Standard, Texture on, Licence Private.

## Horse (19 Dec, PR #53)

`horse-before-after.jpg`: in-game bonnet-camera shots. Before = main (primitive horse on the Thames St
footpath). After = generated draught horse, grey and chestnut coats from one mesh, on open grass. The chestnut
was inside the Harbour St North Arcade before, so it had no before shot.

## Schoolboy (19 Dec, PR #54) and Baa-bara input

`schoolboy-before-after.jpg`: in-game passenger seat (same orbit camera) before/after, plus Blender renders of
the lap and cheer poses. `sheep-side.jpg`: Flow (Nano Banana 3) input for Baa-bara, the prize Merino ewe.

## Baa-bara (19 Dec, PR #55)

`sheep-before-after.jpg`: in-game bench before/after (same camera) and Blender clips incl. `lie`. `schoolboy-apose.jpg`: A-pose input for the Tommy remake (arms clear of the coat).
