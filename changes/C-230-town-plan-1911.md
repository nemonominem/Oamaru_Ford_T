2026-12-28 The town's layout of 1911 as one table (H-163)
`src/sim/townPlan.ts` holds the streets, creek, railway and every building along Thames Street in true metres, and the one rule that places them in the game; direction and scale are values in it. `tests/townPlan.test.mjs` compares it with today's map and with the roads as built, and holds the list of departures. The game does not use it yet: `plans/town-layout/PLAN.md` lists what hangs on the old layout and the steps in which it moves.
Measured: nothing visible
