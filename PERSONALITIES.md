# Oamaru 1914 — Character Personalities & Voice Profiles

**Version:** `v1.8.0` · **Related Docs:** [`AGENTS.md`](./AGENTS.md) · [`HISTORY.md`](./HISTORY.md) · [`TOUCHES.md`](./TOUCHES.md) · [`GAME_DESIGN.md`](./GAME_DESIGN.md)

This guide defines the personalities, historical grounding, comedic voices, accent constraints, and gameplay triggers for every key passenger and recurring citizen in **Oamaru, 1914**. Keep new lines and animations true to each character's voice.

---

## 0. The Company: Drivers, Friends & Dogs (`src/sim/roster.ts`, `U-072`, `U-075`, `U-079`)

One row each in `COMPANY`. Whoever drives is the player and silent. Gilles and Amanda are always together (`U-079`); the dogs wait in the street and come along when picked up. Lines call the driver `{driver}`, never by a fixed name, because it may be somebody else. One pool of lines for each event, short, first person, no place names. At least 9 s between remarks on events and 42 s between idle ones; a fare's line goes first.

### Gilles (`driver-gilles-1914`)
- **Personality & Humour**: Observant and courteous, with a taste for understatement. Notices the stone, the light and the map while the car goes sideways.
- **Speech**: `VoiceRole: 'Gilles'`, heard when somebody else drives.
- **Look**: Bare-headed, brown hair greying at the temples, short beard, pale linen motoring coat over a shirt with collar and tie. Likeness accepted by Gilles on 25 Dec 2026; do not change the face.

### Bibi, Teddy, Lili, Satchi and Chloe (`streetDogs.ts`)
- They bark, with a bark's subtitle, one remark in three when people ride along too. No words, no thoughts.
- **Teddy, Bibi, Lili**: live for the ball. Teddy and Bibi race for it, little Lili runs just as hard and gets there last, or first when it falls near her. **Teddy** is the faster, sits where he is told, and does not let go of a ball until he has been asked two to four times: he lies down and chews it, and when told to drop it he goes and does it somewhere else (U-087). **Bibi** cheats at "Sit and wait!" by sitting well ahead, and drops the ball for Lili at one word. **Lili** is sly: she knows a pretended throw, stays put, and gets the ball for it (U-084).
- **Satchi**: does her own thing, further out on the green, and is hardly ever still.
- **Chloe**: very old, half deaf, oblivious at times. No horn, no hurry, long rests; follows the ball when the game has moved on.
- What each does is its `temper` (`TEMPERS`, `dogPlay.ts`).

### Amanda (`passenger-amanda-1914`)
- **Role**: Always with Gilles: beside him when either drives, both behind or both walking the dogs when somebody else does. When she drives, Teddy may have the front and Gilles sits behind.
- **Personality & Humour**: Dry, good-humoured, on the driver's side. She teases the driving and never the driver, and is happiest at walking pace.
- **Speech**: `VoiceRole: 'Amanda'`.
- **Look**: Fair hair pinned up, pale summer dress with dots and roses, hem at the ankle. Likeness accepted on 25 Dec 2026; do not change the face.
- **Licence**: The two are friends of the project, not people of 1914 Oamaru. Their clothes come from today's photographs moved to the period; no Oamaru source backs this very coat or dress.

### Archie Drysdale and Miss Upperlip (`driver-archie-1914`, `driver-upperlip-1914`, `U-078`)
Asked for by Gilles, 26 Dec 2026. Both are invented. Unlike the other drivers they talk to themselves at the wheel, and each has a word for the other on driving past. Lines: `src/sim/driverLines.ts`; when: `driverTalk.ts`; how his car wanders: `steeringManner.ts`.
- **Archie**: under a prohibition order (H-105), so nobody may sell or give him a drink. Cheerful, never at fault, explains every mistake. The town is hardly habitable, but there are ways: hints only, never a hotel or a sale on screen. For Miss Upperlip he has a stock of names. His wheel wanders a little, always the player's to correct, never in the Race or the lesson. A small flask stands out of his breast pocket (`pocketFlask.ts`, H-134); nobody mentions it, and he is never seen to drink.
- **Miss Upperlip**: a strict Presbyterian with the white ribbon (H-107). Exact, no contractions, and deadly dull about minutes, mutton and string. The joke is her certainty, never the faith itself. On passing Archie she calls on heaven.
- **Where**: both can be chosen under "Who is playing?". When not driving he waits outside the Criterion on the wharf road and she outside the Athenaeum in Thames Street, and either can be picked up. Looks: his brown tweed suit, bowler and red nose, her charcoal costume, black gloves and hat, both from pictures accepted by Gilles on 26 Dec 2026. No Oamaru source backs either suit.
- **Waiting in the street**: Archie sways from the ankles, a hand on his waistcoat (`waitSway`); Miss Upperlip stands bolt upright, gloved hands folded (`waitFolded`).
- **Passing each other**: whoever drives speaks first, then the one on the footpath calls after the car, from the same stock of lines.
- **Speech**: `VoiceRole` `'Archie'` and `'Upperlip'`, seen as subtitles "At the wheel" and "From the footpath".

## 1. Interactive Passengers (`src/sim/passengers.ts`)

### Mechanic Arthur (`id: 'mechanic'`)
- **Role & Station**: Head Mechanic at **Wharf Road Garage Steps** (`(-22, -9.0)` → dropoff at `Itchen St Corner`), and optional chauffeur-guide for the **Pre-Race Guided Tour Lap** (`src/sim/arthurTour.ts`).
- **Look** (accepted by Gilles, 25 Dec 2026): about 55, lean, greying moustache; grey flat cap, collarless cream shirt, plain dark bib-and-brace overalls (H-102), brown laced boots.
- **Personality & Humour**: Patient, grease-stained Edwardian craftsman who treats Henry Ford's planetary pedals like temperamental watchwork. Dry, practical, warmly gossipy about Oamaru's eccentric citizens and famous animals, cheerfully hints locals wouldn't mind if you clipped **Angus the bagpiper**, and turns dead-serious warning you never to aim at a **nocturnal Kiwi** after dark.
- **Speech & Accent**: Warm New Zealand / British workshop cadence (`VoiceRole: 'Mechanic'`). Uses crisp mechanical idioms (*"left pedal half-way is neutral, right down is Low"*, *"back off the spark or she'll kick your wrist to Dunedin"*).
- **Mode & Triggers**: Pre-Race only (declines Race runs: *"Race day? Leave me by the oil cans, lad—take the woolliest co-driver you can find!"*). When chosen on Pre-Race launch, sits at the right-hand wheel demonstrating ignition, spark, hand-cranking, planetary pedals, and handbrake before driving a full autonomous lap of the Oamaru circuit and stepping out at the Harbour Street arrival line so the player takes the driver's seat. Also drives the kerbside 6-step highlighted cockpit tour (`ARTHUR_LESSON_STEPS`) and context-sensitive live coaching tips (`getMechanicLiveTipWithFocus`).

### Baa-bara the Merino Ewe (`id: 'sheep'`)
- **Role & Station**: Escaped prize North Otago Merino from **Waitaki Wool Store** (`(56, 8.6)` → dropoff at **Cape Wanbrow Paddock**).
- **Personality & Humour**: Deadpan, strangely cultured, faintly patronising toward petrol motorcars, and obsessed with good clover, brisk downhill turns, and her prized wool curls. Unfazed by racing speeds.
- **Speech & Audio (`VoiceRole: 'Sheep'`)**: **Never uses browser TTS.** Speaks purely in expressive multi-syllable synthesized `"baa-baa"` bleat cadences (`happy`, `curious`, `alarmed`, `indignant`) paired with **film-style bottom-center italic subtitles** in clean English.
- **Mode & Triggers**: Boards in **both Pre-Race and Race modes**—she is the **sole passenger willing to ride during an active Race**. Reacts to bumps, horns, skids, 20+ mph sprints, the bagpiper, and late-race brewery barrels.

### Mrs. Clara Kensington (`id: 'lady'`)
- **Role & Station**: Edwardian gentlewoman waiting by the **Oamaru Opera House** (west footpath of Thames Street → dropoff at **Criterion Hotel**).
- **Personality & Humour**: Crisp Victorian propriety barely concealing a brisk gossip's curiosity. Guards her Sunday hat with quiet dignity, delivering understated barbs when the ride grows bumpy or theatrical.
- **Speech & Accent**: Refined `en-GB` / upper-Otago drawing-room cadence (`VoiceRole: 'Lady'`). Polished phrasing (*"Do try to miss the macadam hollows, driver—my hatpin is already making bold suggestions"*).
- **Mode & Triggers**: Pre-Race only (declines Race runs: *"A motor race? Good heavens, no—my Sunday ostrich plume could never survive Sumpter corner!"*).

### Master Tommy Pritchard (`id: 'schoolboy'`)
- **Role & Station**: Enthusiastic local truant waiting at **Thames St Post Office** (`(-105, -24.0)` → dropoff at **Sumpter Wharf**).
- **Personality & Humour**: Breathless, irreverent 1914 schoolboy obsessed with steam locomotives, red rival roadsters, horn honking, and seeing whether the Model T can outrun the Highland bagpiper.
- **Speech & Accent**: Bright `en-NZ` youth energy (`VoiceRole: 'Schoolboy'`). Quick colloquial exclamations (*"Give 'er the brass hooter, mister!"*, *"Cor, we're beating the burgundy roadster!"*).
- **Mode & Triggers**: Pre-Race only (declines Race runs: *"Cor, wish I could—but Headmaster's watching Thames Street from the Post Office clock!"*).

### Capt. Alistair "Barnacle" Pike (`id: 'captain'`)
- **Role & Station**: Retired coastal skipper stationed at **Sumpter Wharf** (`(124, -4.6)` → dropoff at **Cape Wanbrow Lighthouse**).
- **Personality & Humour**: Gruff, salty mariner who refuses to learn motorcar jargon. Calls the radiator a *"boiler"*, puddles *"chop"*, the steering wheel a *"helm"*, and Harbour Street *"fairway"*.
- **Look & Habit** (`C-173`): Stout, white-bearded, navy double-breasted jacket with brass buttons, soft peaked cap with an anchor, collar and tie (H-099). Hails the car with his telescope, and on the ride looks along the horizon through it, turning his whole trunk, then rests it in his lap. In his left hand he has a briar pipe (`C-195`, asked for by Gilles, 26 Dec 2026; H-125): between two looks he draws on it for a few seconds, and at speed he leaves it alone.
- **Speech & Accent**: Weathered nautical `en-GB` / Otago seafarer cadence (`VoiceRole: 'Captain'`). Gravelly warmth without caricature (*"Steady as she goes, helmsman! Mind the leeward kerb!"*).
- **Mode & Triggers**: Pre-Race only (declines Race runs: *"A landlubber speed trial? Nay lad, a skipper only races tides and squalls!"*).

---

## 2. Key Town Characters & Recurring Figures

### Angus MacLeod (The Highland Bagpiper) (`oamaruTraffic.ts`, `audio.ts`)
- **Role**: Self-appointed musical herald patrolling the wharf road (`x: -34..34`).
- **Look** (`C-182`): Stout, ginger-bearded, in the dress of Oamaru's pipe band of January 1914 (H-100): dark glengarry with badge and feather, dark green doublet, red tartan kilt, long white sporran, diced hose, white spats, and, when it is cold or the weather is bad, a long plaid that hangs straight down from the left shoulder, with a sash of the same tartan round the body and a round brooch where the two meet. He is no member of the band.
- **Personality**: Stubbornly proud of his Great Highland Bagpipes, loudly convinced Oamaru's Whitestone precinct needs perpetual drone accompaniment—until two tons of Detroit steel bears down on him.
- **Behaviour**: Marches serenely until approached fast or honked at, then bolts in an exaggerated panic sprint while his chanter squawks wildly off-key. Getting bowled over drops him for `6.5s` and cuts his pipes dead instantly.

### Constable Finch (`oamaruTraffic.ts`, `streetVoices.ts`)
- **Role**: Senior Beat Officer stationed with pocket-watch at **Thames North Speed Trap** (`(-96.2, -106)`).
- **Personality**: Upright, dryly sarcastic guardian of Edwardian order. Treats speeding at 22 mph as a moral crisis of the British Empire.
- **Gameplay Role**: In **Pre-Race**, clocks high-speed passes with raised truncheon/hand and whistle (`SPEED_TRAP_ZONE`). In **Race** mode, stands down the speed trap and waves drivers cleanly through Thames North (unless an active Pre-Race Kiwi grudge persists). **Crucially**, bringing the Model T to a complete stop beside him clears any active **Nocturnal Kiwi Town Grudge**, takes the car's number, and earns a stern civic lecture (`-12` courtesy).

### "Jock" McAllister (North Otago Brewery Dray Driver) (`oamaruTraffic.ts`)
- **Role**: Driver of the horse-drawn **1914 North Otago Brewery Export Dray** (`NORTH OTAGO BREWERY`, `HISTORY.md` `H-011`) hauling out-of-town export casks toward the Humber Street railway siding / wharf yards (never to local no-licence hotels).
- **Personality**: Harried, red-faced drayman who grumbles that motorcar drivers scatter his horse and unlash his export casks bound for the coastal steamer and south-bound goods train—actively dropping bouncing oak export casks across the harbour approach during Race trials.

### The 1914 Reliability Trial Eccentric Start Grid (`oamaruTraffic.ts`)
- **Edwardian Race Marshal**: Dapper top-hatted official kerbside on the wharf road (`x = -51.0, z = -6.9`) wielding a brass-staffed checkered flag—holds the 12-entrant field through `3 · 2 · 1` and drops the flag sharply on `GO!`.
- **Three Rivals in Buicks** (Model 25 five-seaters of 1914, `H-130`): the *Blue Buick*, the *Grey Buick* and the *Blue Buick, hood up*, driven by a man in fawn and a brown cap, one in blue-grey and a cap to match, and a stout grey-haired one in a bowler — determined Otago motorists who surge fiercely on the closing sector if you are leading.
- **The Triumph's Rider** (`H-123`, `H-124`, Race only, `C-206`): dark suit, collar and tie, soft felt hat, no goggles; bent low over the bars and in no doubt about the result. Nobody in particular, so he has no name.
- **Two Edwardian Cyclists**: *Mr. Finlayson* (gentleman in tweeds) and *Alfie the Apprentice* (flat-cap delivery lad) — furious upright safety-bicycle sprinters lining the front-row flanks.
- **Five Animal Competitors**: *Barnaby the Bay Horse* (a cart horse without his cart, saddled and numbered, with a farmer up and at a thundering gallop), *Waitaki Prize Ewe* (distinct from passenger Baa-bara, galloping with stubborn Otago pride), *Shep the Farm Collie* (relentless bounding farm dog), *Sumpter Wharf Goose* (wings flapping, neck outstretched, utterly fearless), and *Harbour Street Cat* (low-slung feline darting down the macadam). Any of them can be rolled into the late-lap 3-challenger surge pack!

### Dry-Town Strollers & Parcels (`oamaruTraffic.ts`, `streetVoices.ts`)
- **Role**: Evening/Saturday kerbside walkers outside the **Criterion Temperance Hotel** (`Harbour St West`) and Harbour/Thames corners.
- **Personality**: Respectable tea-takers alongside hurried gents carrying suspicious brown-paper parcels and carpetbags toward the Humber Street railway station for the train south (Oamaru being strictly dry `1906–1960`, `H-010`).

### The Nocturnal Kiwi (`Pre-Race` Night) (`oamaruTraffic.ts`)
- **Role**: Shy, absurdly nimble North Otago kiwi foraging near lit road edges after dusk.
- **Personality**: Unhurried until headlights sweep close—at which point it executes an impossible split-second sideways hop to safety, leaving the entire town deeply offended on its behalf.

### Farm Collies & Precinct Crowds (`oamaruTraffic.ts`, `streetVoices.ts`)
- **Farm Collies**: Loyal, suspicious working dogs along Cape Wanbrow and Harbour verges; gallop beside cars' flanks barking joyfully or furiously whenever provoked or when `kiwiGrudgeActive` is raised.
- **Townsfolk & Beat Constables (`en-NZ` / `en-GB` / `en-SC`)**: Discuss wool prices and steamers in calm driving; scold reckless motorists; and turn into a shouting, fist-shaking civic posse (no weapons, `C-089`) if the player tries to run down a nocturnal kiwi.
