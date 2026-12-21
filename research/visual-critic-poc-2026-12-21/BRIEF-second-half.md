# Brief: visual critic PoC, second half (P-6)

Own session approved by Gilles, 21 Dec 2026. Standard Claude credits, cap ~60 minutes, on the Mac. Keep clear of the 09:16, 15:16 and 21:16 passes. Not scheduled yet.

Question: can an independent critic judge a REAL look change well enough to advise on visual PRs? The first half only showed it finds obvious planted defects.

1. Pull qa. Read README.md, rubric.md and make_pairs.py here, P-6 in PENDING.md, and plans/visuals/OVERHAUL.md sections 3 and 6 on main.
2. Real pairs: up to 10, same camera and hour, from research/visual-spike-2026-12-16, visual-c116-part1-2026-12-17, organic-pilot-2026-12-19 and merged visual PRs. Record Gilles's judgement only where it is written down (quote, date, file); never infer it. State how many pairs have one.
3. Renderer defects: about 5, made in the game's code in a throwaway clone (wrong sun angle, haze off, grey stone token, shadows off, missing prop), shot with tools/visual/refshots.mjs beside a clean baseline. Never commit or push that clone. If it will not render, say so and use real pairs only.
4. Run: rubric v1, blind, shuffled, clean controls, 3 reruns. Critic A = a fresh Claude agent; critic B = a Gemini model through Monica in the built-in browser (game screenshots and rubric only). Without critic B, say the two-model test was not done. No AI Studio.
5. Measure against P-6: >= 9/10 defects, every recorded call matched, same verdict in 3 reruns, <= US$0.50 per PR (mark estimates). Also false alarms. Do not move a pass mark afterwards.
6. Write a dated folder in research/ (README with go / adjust / drop, rubric, key, critic JSON, scripts, contact sheet); update PENDING P-6, STATE, USAGE, SCHEDULE; check the lease, push qa.
7. Report the recommendation, the numbers and what stayed untested. The critic gates nothing; Gilles judges the look.
