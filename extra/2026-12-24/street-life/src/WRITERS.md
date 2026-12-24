# Rules for writing lines into the bank

These rules bind anyone, person or model, who adds lines. `build.py` enforces the ones a script can check and refuses to build when one is broken.

## Shape

- One file per group in `src/parts/<group>.json`:
  `{ "group": "A", "lines": { "<situation id>": { "<speaker kind>": [ line, line, ... ] } } }`
- A line is a string, or `{ "t": "text", "when": { gate: [values] }, "part": "open" | "reply" }`.
- Situation ids, speaker kinds, slots and gate values come only from `src/situations.json`. A line may use only the slots its situation lists.
- A slot is written `{name}`. `{Name}` with a capital puts a capital on the first letter of what is filled in.
- A situation with `parts` is a two-voice exchange. Every `reply` must fit after every `open` of the same situation, whoever says it, so a reply never answers a detail of one opener: it agrees, doubts, caps or turns the subject.

## Size and sound

- A line is said in under four seconds and fits one caption: 90 characters at most once the longest slot values are filled in, and 16 words at most.
- Plain New Zealand English of 1914, as spoken in a small Otago port: dry, understated, kindly. Scots turns are welcome in small doses (aye, wee, lass, a grand day).
- Use: motor, motor car, the Ford, machine, benzine, footpath, paddock, dray, gig, trap, draper, the pictures, the half-holiday, tea (the evening meal), sixpence, a shilling, a bob, half a crown, a chain, a mile.
- Do not use: mate, okay, OK, guys, kid, kids, cool, awesome, no worries, movie, gas (for benzine), sidewalk, truck, automobile, downtown, weekend, Kiwi (for a person), yeah, wow.
- No stage directions, no brackets, no sound words in capitals, no dashes: use commas and full stops. No exclamation mark on more than one line in three. Never write "St." for Street or "d" for pence.
- Variants of one situation differ in idea or in wording from the first word on. Two lines of one situation never open with the same three words.
- Most race lines are remarks, not cheers. Only `race.pass.cheer` and `race.start` call out, and even there nobody chants.

## Facts (HISTORY.md outranks everything)

- Oamaru is a no-licence town since 1906 (H-010): no bar, no public house, no hotel drinking, no beer sold. Tea rooms are fine. Drink appears only in `tipsy.passer`, as home brew or a parcel off the south train.
- Street lamps are gas (H-009). No electric street light, no trams (H-001), no wireless, no aeroplanes overhead.
- No speed limit figure, no registration or number plates, no licence to drive (C-124, H-022).
- No real person's name: not Henry Ford, not the Mayor, not a shopkeeper. Shops are named by trade only. No character of the game is named either (Arthur, Tommy, Mrs Kensington, Captain Pike, Finch, Jock, Angus, Alfie, Shep, Barnaby).
- Only places that stand in the game, and only through the slots `{street}`, `{place_here}`, `{place_far}` and `{trade}`, or these words written out: the harbour, the wharf, the breakwater, the Esplanade, the crossing, the Post Office clock, the cape, town, the hill. Outside the map, only: Dunedin, Christchurch, Timaru, Waiareka (the Tuesday stock sale, H-065), Weston (the stone quarries, H-058), Kurow.
- The race is "the Motor Carnival", "the carnival" or "the trial". The cars are the Ford and `{rival}`. No make is named but Ford.
- Do not state a fact that needs a date unless the line is gated: harvest and stooks (summer and autumn only, H-066), the pictures at the Opera House at sixpence and a shilling (winter, H-069), the war (`war.news` only).
- Sunday: shops shut, no trains (H-037). Thursday: shops shut in the afternoon (H-028). Saturday: shops open late, the town out in Thames Street (H-026). There is no Saturday market (MOOD.md G-06).
- A line never names a thing that may not be beside the speaker unless its situation or its own `when` makes sure it is there (C-129): dust needs a dry road, a puddle needs rain, a horse needs the horse.
- Nothing rude outside the two `rude.*` situations, and there only music-hall level. No slurs anywhere, nothing cruel, nothing about a person's race, faith or body.
