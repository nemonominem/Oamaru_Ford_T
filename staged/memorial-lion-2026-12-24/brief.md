# Lion of the Troopers' Memorial (C-065): brief for Flow, Meshy and the later fit

Reference: `reference-1914-postcard.png` in this folder, cut from a postcard used on 24 August 1914 and enlarged. It is the only picture to upload. The 2013 photograph on pastimpressionsblog.wordpress.com is copyright of its author: never upload it.

## Read off the postcard
- White marble lion lying down along the front of the memorial, on its own plinth, against the dark stone block.
- Seen from the street: head at the LEFT end, held up, face turned towards the viewer and slightly to the right. Fore paws stretched to the left. Body and hind quarters to the right, hind leg folded, lower than the head.
- Thick mane framing the whole face and falling on the chest; broad flat face, short deep muzzle, heavy brow. It must read as a lion at 20 m, never as a dog.
- A shallow trough or basin stands in front of the body, between the fore paws and the hind leg.
- Size: 2.8 m long and 1.35 m high at the top of the head (scaled off the dark block, about 3.84 m wide). Accuracy about 0.1 m.

## Assumed (the photographs do not show it)
- Depth front to back 0.75 m; the back of the lion (towards the block) plain and closed; tail lying along the hind leg on the street side; the carving of the eyes; one block with a thin marble base slab.

## Files to deliver (this folder)
`meshy-lion.glb` (raw), `flow-lion.png` (picture used), `meshy-preview.png` (screenshot), `meshy-notes.md` (Meshy version, licence, settings, credits used and left, Flow prompt used).

## Fit in the game (a later session with Blender, not tonight)
- Id `memorial-lion-1914`: `tools/assets/specs/memorial-lion-1914.json`, `public/models/memorial-lion-1914.glb`, entry in `manifest.json`, `ModelId` and `MODEL_FILES` in `src/sim/assetModels.ts`. A plain static model, no skeleton.
- At most 3,000 triangles near, 800 far (`drawBudget.ts` tiers), one white marble material, texture 512 px at most or vertex colours. The whole memorial stays under 9,000 triangles.
- The game draws the memorial at three quarters: 2.1 m long, 1.01 m high. Origin at the middle of the base, length along x, face towards +z (the street).
- Mounted with `mountModel()` on the mesh named `troopers-memorial-lion`, which is the code-built fallback; the solid block of the collision does not change.
- Pass: pictures from the same camera beside the postcard, by day and by night; drawing budget test green.
