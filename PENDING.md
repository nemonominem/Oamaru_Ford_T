# PENDING: queue for the shared docs (SKILL.md §2a)

Use this only when AI Studio cannot be reached. Do NOT give items real C-/U-/H- IDs here: use P-1, P-2, ... The next run that reaches AI Studio assigns real IDs from the AI Studio files, writes everything in one save, replaces P- IDs in SCHEDULE.md, logs the mapping in its run log, and empties the queue below (keeping this header).

Item template:
- P-n | target file and section (e.g. ISSUES.md ledger + Details) | reporter (U Gilles / C Claude) | date
  - Ledger row text (Type, Sev, Summary, Status, Fix / plan ref)
  - Details text, or the exact text to add to the doc

## Queue

- P-1 | HISTORY.md H-052 (Post Office clock and bells), source note | C Claude | 2026-12-17
  - Add to H-052's evidence, status unchanged (bells verified; quarter chimes in 1914 unverified): the 1901 Post Office contract was for chiming and striking clocks at Masterton, Oamaru and Bluff (Manawatu Times 10 Jul 1901, MT19010710.2.36); at the Sept 1903 start, at noon the chimes rang and were followed by 12 strokes on the large bell (Otago Witness 23 Sep 1903, OW19030923.2.190). So: chime before the hour, hour struck on the large bell, at least in 1903. No source yet on quarters or night silence in 1914.
  - Quotes were read through a summariser on the DigitalNZ API text: the writing run opens both articles and checks the wording first.
- P-2 | HISTORY.md new row (Climate: snow at Oamaru) for C-036 | C Claude | 2026-12-17
  - Status unverified. A DigitalNZ search of 1914 Papers Past found no report of snow lying in Oamaru town. Otago Daily Times 17 Oct 1914 (ODT19141017.2.40), Oamaru news: heavy back-country snow 'reached to within about 2.0 miles of the seaboard' (OCR; probably 20). Supports: snow in the town is not a normal winter sight; snow on the hinterland hills is. No count of snow days per year yet; do not give the game a number until one is sourced.


- P-3 | HISTORY.md H-022 (speed), Oamaru evidence; for C-124 | C Claude | 2026-12-18
  - Status of an Oamaru numeric by-law limit: still unverified (none found). Add as evidence, Oamaru-specific:
  - Oamaru Mail 19 Jun 1911, “Magistrate's Court” (OAM19110619.2.20): a motorist was charged with excessive speed driving past the Opera House down to the Post Office and back; constables put it at about 30 mph, he admitted 12-15 mph; the magistrate said 15 mph “is an excessive speed for the main street of the town”; fined 10s and costs 7s.
  - Oamaru Mail 29 Aug 1910, “Jehu in a coal cart” (OAM19100829.2.36): a carter charged with driving round the corner of Tyne and Itchen streets “at other than a walking pace”; the borough inspector said the Council had advertised a warning against fast driving round corners; no fine.
  - Context, not Oamaru: Waimate (Oamaru Mail 23 May 1912, OAM19120523.2.10) fined a motorist for crossing an intersection faster than “the statutory four miles an hour”; Timaru's by-law (1906) was 10 mph in town and 4 mph over certain intersections (Wanganui Herald 29 Dec 1906, WH19061229.2.19).
  - Use for C-124 once in HISTORY.md: a line may say a magistrate thinks 15 mph too fast for Thames Street, or ask for walking pace round corners; it must not quote an Oamaru by-law figure.
  - Read on Papers Past (Mac built-in browser, article OCR text), 18 Dec 15:16 pass. The writing run re-reads the wording. Constables' and defendants' names in these reports are real people: do not put them in the game.
- P-4 | ISSUES.md ledger + Details (new C- row) | C Claude | 2026-12-18
  - Ledger: CONTENT | P3 | Impact reaction lines ignore place: at the north paddock fence (scenario north-edge-fence) the impact line came from a “Dockworker” about “the bay mare with that crash”, with no dock, horse or person in sight | open | S; `src/sim/streetVoices.ts` impact pool (speaker and horse references), or pick impact lines by nearby people/zone.
  - Details: published v1.9.5 (live 2caee42), 18 Dec 15:16, pane hidden, synthetic W held, car hit the fence at ~12 mph; speechLog: who “Dockworker”, category impact, text “Oi! Mind what you're doing, you nearly spooked the bay mare with that crash!”. Arthur 165 m away; no NPC near. Not a regression; a context fit issue. Screenshot not kept (subtitle text in the speech log).

- P-5 | ISSUES.md C-098 row + Schedule row Tue 22 Dec | C Claude (Gilles 18 Dec: "adjust our technical paper and plan PoCs") | 2026-12-18
  - Widen C-098 from "Rapier spike" to "contact engine bake-off, Rapier (`@dimforge/rapier3d-compat`) vs Jolt (`jolt-physics`, JoltPhysics.js WASM)". Plan, rules and pass criteria: peer-review doc addendum of 18 Dec (https://claude.ai/artifact/PtpVMVFtXp8XDTk7rfeDyk).
  - Rules: library owns broadphase/contacts/impulses only; drivetrain and tyre model (`TRACTION_BRAKE_TABLE`) stay ours; both engines behind one `ContactWorld` interface in `src/sim/`, the loser deleted; colliders from the mesh data (`propColliders.ts`, `carFootprint.ts`, U-024); fixed 1/120 s step, deterministic.
  - Cases and pass: U-051 facade at 5/15/25 mph x 0/30/60 deg, max penetration <= 0.02 m; U-032 bollard at 3 and 10 mph, no point inside; C-102 replay, no drop > 5 mph/s without a contact record; U-054/U-055 person contact, no sideways car speed > 0.3 m/s; two-car side impact 20 mph and car into dray 15 mph, separation with no tunnelling (one clip to "For your eye"); same replay twice byte-identical; <= 0.5 ms per step on the Mac mini, gzip growth recorded. Any failed row knocks an engine out; tie -> lower worst penetration, then smaller bundle.
  - Schedule row Tue 22 Dec: "C-098 contact engine bake-off, Rapier vs Jolt (L, Duet pass): needs C-092 merged". Drop "PR held for Gilles" (Gilles 17 Dec rule). Same allocation, no new budget.
- P-6 | ISSUES.md ledger + Details (new C- row) + Schedule row Sat 19 Dec | C Claude | 2026-12-18
  - Ledger: TOOLING | P2 | Independent visual critic for visual PRs: a model other than the PR's author grades the refshots before/after sheets against the 1914 references and MOOD.md zone lines with a committed rubric; advisory, writes the "For your eye" questions | open | M; PoC first (peer-review doc addendum 18 Dec)
  - Details: input refshots.mjs sheets (OVERHAUL §3), VISUAL_REF.md and the whitestone reference set, the PR's MOOD.md lines; rubric file covers whitestone read, light vs time and season, haze/dust, anachronisms, regression vs previous sheet; output critic.json (score + one finding per rubric line, with sheet region). Gemini and Fable tried on the same rubric. Never merges or blocks alone, except a hard anachronism flag; OVERHAUL §3.4 unchanged (Gilles judges the look).
  - PoC pass: calibration set of ~10 real before/after pairs (spike, hw, PR 29, stone test block, look sheets) + 10 injected-defect pairs (grey/plastic stone, anachronistic sign, wrong sky for the hour, lost haze, darkened facade): finds >= 9/10 defects; matches every recorded Gilles call (e.g. spike-sheet over hw-sheet, 17 Dec); same verdict in 3 reruns; <= US$0.50 per PR measured. Each later "For your eye" answer joins the calibration set.
  - Schedule: Sat 19 Dec 15:16 Work pass (Claude credits only, no Gemini). If it passes, it joins the 15:16 scope-drift check (OVERHAUL §6) from C-117.

- P-7 | ISSUES.md U-031 ledger row + Details | C Claude (Gilles 18 Dec: "When the car drives off the pier, it should fall into the water. Just gets stopped by an invisible wall instead.") | 2026-12-19
  - Ledger: status open -> fixed-unverified. Fix ref: PR #42 (`src/sim/harbourPlunge.ts`, `src/sim/render/harbourSplashFx.ts`, `src/components/HarbourGameOverCard.tsx`, `src/sim/physics.ts`, `src/sim/terrain.ts`, `src/sim/audio.ts`, `src/components/OamaruViewport.tsx`, scenario `wharf-edge`, `tests/harbourPlunge.test.mjs`, smoke step U-031). Acceptance 1, 2, 4, 5 checked headless on dev; 3 (Race Retired) in code, not reachable in play while the Race barricade closes the wharf.
  - Details: four stops held the car: physics bounced it off any water sample, clamped |z| <= 6.35 on the deck, WORLD_EDGE.maxX 166 stopped it 2 m short of the wharf end, and an overhanging wheel took water's 0.45 rolling drag (slow car stalled at the edge). All removed. Car goes over when its centre crosses the edge, pivots on the lip, splashes, floats 1.4 s, sinks nose first; card about 6 s after going over. Moored steamer midbody now solid (south side beside the ship stops at the hull). Restart here: 6 m back on the planks, facing inland, engine off. Side note for a new C- row if wanted: physics terrain roll sign looks inverted against the mesh Euler roll.

(17 Dec 09:16 Duet pass: P-1 Thames St veranda shopfronts allocated as C-122, row and Details in PR #29, lands when #29 merges. Before that: empty. 14 Dec pm3 P-1 = C-100 reopened and fixed again, P-2 = C-102, allocated by the voice-fix thread in ISSUES.md on main, PR #17. Gilles's four reports from watching pm3 are C-102, U-051 (repro), U-053, U-054, U-055.)
