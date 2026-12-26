2026-12-26 Everybody in a vehicle wears a hat, nobody wears goggles
`src/sim/headgear.ts` (new) says who wears what: a tweed cap for Gilles, a wide straw for Amanda, and the figures whose model already has a hat.
`assetModels.ts` puts it on when the model is loaded; hair is pressed under the crown and its hidden faces are dropped. `riderTiers.ts` gives the
hats a lighter far shape, `driverRig.ts` hides the driver's own from the driver's eyes. The three rival motorists lose their goggles
(`people/riding.ts`, `figure.ts`, `outfits.ts`). Held by `tests/headgear.test.mjs`. After H-124; the peak, the tweed and the straw are choices.
Known: the drawing cost of the Thames Street view is the same as before.
