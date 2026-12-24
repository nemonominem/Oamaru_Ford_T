# 24 Dec 2026, thread G: C-065 Troopers' Memorial

- **Merged:** PR #79, main bb1ce71, ~14:55 NZ. Full CI green on the branch (187 tests, browser smoke, budget views); on the tree with the tyre fix (#77) the simulation, race and crash tests were green at the merge, the browser part was still running.
- **Sources:** nzhistory.govt.nz (text; photographs c.1986 in the original position and Nov 2008); Otago Daily Times 2008, 'Boer War memorial shifts with the times' (Thames, Severn and Coquet junction, facing south, 12 m). Papers Past answered with a bot check and was left alone: the ODT report of 3 Feb 1905 on the unveiling is the next source to read (dimensions, railing, lamps, inscription).
- **Assumed:** foot 6.4 m wide (measured off photographs); no kerb or flower bed in 1914; the front tablet's lines are marks, not names.
- **Mapping:** north end of Thames Street, after the level crossing, before the corner to Severn Street. Scale 0.75, 5.1 m of road each side.
- **Tests:** tests/memorial.test.mjs. Pre-Race and Race traffic 240 s each with a train; Arthur in the real car (0.48 m clear); model size and triangle limit. With the rule off, cars go 1.0-1.8 m into it.
- **Second look (fresh reviewer):** five faults; four fixed (rivals swinging back into a dray, cyclists stalling, the dray's line through a race crate, two drays head-on), the fifth is a known limit: a player stopped just past the memorial holds up those beside it.
- **Level crossing, found by the race test:** a rival rammed over the stop line drove on through the train (3 of 12 rough races on main too). He now waits; 23 of 24 clean.
- **Crash at 20 mph in the browser:** nose at z -131.60, the face of the lowest step, on Rapier and on the built-in rules.
- **Pictures:** /mnt/project-files/troopers-memorial-2026-12-24/ (before and after, crash). Script: tools/visual/memorialshots.mjs.
- **Not done:** spectators roped at the memorial on race days (A-025), its marking on Boer War anniversaries, the inscription. Not seen on a real graphics card yet.

## Evening: the lamps (PR #98, main 4a97453, ~19:30 NZ)

- Gilles, 18:56 NZ: "Looks good, but check photo, it had lights around", with two postcards (pastimpressionsblog.wordpress.com, posted from Oamaru 24 Aug 1914). My note that no lamp was documented was wrong: H-064 and MOOD.md already held the June 1914 request to light two.
- Four lamps on granite piers, low side rails, in the memorial's one mesh (5,622 triangles); the front pair burns with the street's lamps. Which pair was lit is not known.
- Plaque: Grave was a master at Waitaki Boys' High School when he raised the money (Culture Waitaki 100658, Heritage NZ List 2273).
- Crash again at 25 mph on both engines: nose at the step, z -131.60.
- Picture: /mnt/project-files/troopers-memorial-2026-12-24/lamps.jpg.

## Evening: corrections and the lion (PR #99, main 423341e, ~19:52 NZ)

- Gilles, 19:32 and 19:33 NZ: "Something is off", "The lion looks odd.", "Made need flow+meshy".
- Faults found beside the postcard: the front lamps' glass was yellow by day (it borrowed the street lamps' material); piers 0.5 m wide, about 0.4 m on the card; no sloping stone under the dark block; the lion's face long like a dog's. The first three are corrected, the lion only in part.
- 5,666 triangles, two draw calls (stone, lion).
- The lion: brief and reference in staged/memorial-lion-2026-12-24/, made in the 21:16 run, fitted later (P-41).
- Picture: /mnt/project-files/troopers-memorial-2026-12-24/postcard-and-game-evening.jpg.
