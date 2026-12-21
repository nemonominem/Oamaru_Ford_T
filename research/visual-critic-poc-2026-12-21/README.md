# Visual critic PoC, first half (P-6), 21 Dec 2026, 15:16 Work pass

Test: 13 before/after pairs from `research/visual-spike-2026-12-16/spike-sheet.jpg`: 10 with one injected defect, 3 clean controls (identical, +3% exposure, recompressed). One critic (a fresh Claude agent, not told the key or how many pairs were clean) read `rubric.md` and looked at each pair.

Result: **10/10 defects found, 10/10 in the right category, 0/3 false alarms.** Pass mark was 9/10. One run, about 20 s and 73k tokens; no dollar cost measured.

Pipeline: `make_pairs.py <spike-sheet.jpg> <out>` (fixed seed; needs `<out>/pairs/`) -> `key.json` -> critic reads `rubric.md` + pairs -> `critic.json` -> compare. `contact.jpg` shows all pairs in order.

What it does not prove:
- The defects are image edits, not renderer faults. Several leave hard edges or smears (pairs 01, 02, 07, 08, 10) that give them away. A first, stronger set was discarded as too easy before any critic saw it; this one is milder but still easy.
- Same model family as the author of the PRs. Nothing here tests Gemini, agreement with Gilles's recorded calls, 3 reruns, or cost per PR.
So this is a floor: the critic sees obvious breaks and does not invent faults. It is not evidence that it can judge a real look change. Do not let it gate anything yet.

Second half (own session): ~10 real before/after pairs with Gilles's recorded calls, two models, 3 reruns, cost per PR; defects made in the renderer, not in the image.
