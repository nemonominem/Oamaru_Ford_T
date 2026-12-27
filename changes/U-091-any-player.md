2026-12-27 "Who is playing?" says who everybody is, and nobody takes the player for a man
`brief` in `src/help/whosWho.ts` (`briefOf()`) on the start card, the map and in the Journal, in place of "You", "Rides with you" and "In the street"; `PictureChoice.tsx` sets two cards in a row. New `src/sim/address.ts`: "sir", "mister", "lad" follow whoever drives, on screen and aloud (`say()`, `ModelTAudioEngine.wording`); `sayableTo()` in `roster.ts`. Held by `tests/roster.test.mjs`, `tests/whosWho.test.mjs`.
Measured: nothing visible
