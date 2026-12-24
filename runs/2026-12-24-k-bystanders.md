# 2026-12-24 thread K: C-141, the street people (cloud channel thread, Gilles's plan usage, on his message of 13:58 NZ)

- Start: main b385a51, later with tyres (#77) merged in. Branch `claude/bystanders-077lmb`, no pull request of its own: it goes to main with train B (PR #85).
- Built: everyone on foot in the street, the race marshal, Constable Finch, the beat constable, the bandstand players and the crossing keeper are now one skinned mesh a person. Tables, no code for one person: `src/sim/people/builds.ts` (10 bodies), `outfits.ts` (dress by style), `motion.ts` (walks, stances, reactions). `docs/TECHNICAL.md`, section "Street people".
- Walk: the planted foot stays where it lands and the stride comes from the distance walked, so a slow person takes small steps. Arms swing against the legs. Standing people shift weight, fold arms, lean on a hip, shade their eyes.
- Kept: startle, scolding, fist, cheering, marshal's flag, Finch's raised hand, the keeper's flag.
- Drawing cost on CI, Thames Street at 09:00: 1,749 calls (was 3,020) and 194,207 triangles (was 182,556; limit 235,000). Harbour: 703 calls (was 1,344) and 111,127 triangles (was 111,544). People alone, driving view: 75 calls, was 1,128. Picture check on the 150 m run-in: at most 83 pixels changed and 19 in one block (limits 115 and 20).
- Each skinned person costs one bone texture, so textures rise from about 110 to about 265 in the reference views. `budget-baseline.json` records that on purpose; no limit was raised. If a graphics card minds, one shared bone texture for the whole street is the next step.
- Two separate reviews without the author's conclusions, one of the code and one of the pictures. Code: 8 points, all fixed. Pictures: better than before in every category; arm swing, wave, cloth colours, coat opening and hands-on-hips fixed.
- Still weak: hands are mittens and faces are plain inside about 3 m; the brimless women's hat reads as a cap. Better hands and faces need modelled parts.
- Not checked: the Mac (check 4g in the plan). C-127, recorded walks, still waits for Gilles's comparison.
- To do next: the three Meshy bystanders (PR #86) side by side with these from one camera; keep whichever is better at each distance.
- 14:58 to 15:13 NZ and 17:38 on: second pass after Gilles's words on automatons, tin toys and the crowd (PR #94). New `crowd.ts` (who watches, talks, claps, cheers) and per-person walks in `motion.ts`. The separate review of the motion did not run: usage limit. The Meshy comparison is P-30.
