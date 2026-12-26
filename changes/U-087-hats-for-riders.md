2026-12-26 Everybody in a vehicle wears a hat, nobody wears goggles
`src/sim/headgear.ts` (new) says who wears what: a tweed cap for Gilles, a wide straw for Amanda, and the figures whose model already has a hat.
`assetModels.ts` puts it on when the model is loaded; hair is pressed under the crown and its hidden faces are dropped. `riderTiers.ts` gives the
hats a lighter far shape, `driverRig.ts` hides the driver's own from the driver's eyes. The three rival motorists lose their goggles
(`people/riding.ts`, `figure.ts`, `outfits.ts`). Held by `tests/headgear.test.mjs`. After H-124; the peak, the tweed and the straw are choices.
The check of the drawing cost now also draws Thames Street with Amanda, Bibi and Teddy aboard (`thames-n-1300-riders`). That view was over the
limit, 237,484 triangles of 235,000: a dog on the back seat stood on the very line between its full and its lighter shape and was drawn whole
(`ridingCountsAs` in `drawBudget.ts`). The shadows of the road repairs
(`render/roadRepairMesh.ts`) now have a simpler shape: 2,900 triangles of pebbles smaller than a cell of the shadow map. Now 233,425.
Not checked automatically: the same view in Searle's bus, where the lighter shapes change
129 pixels of 576,000 and 22 in one block (allowed for the Ford: 115 and 20).
