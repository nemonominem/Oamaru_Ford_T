# Oamaru 1914: recorded geography facts for the town, countryside and railway extension

Compiled 24 Dec 2026 from the repo's own documents only (main 300474e; branch qa read with `git show origin/qa:`). Nothing here comes from outside the repo. No code was changed.

Read in full on main: HISTORY.md, MOOD.md, RACE_DAYS.md, TOUCHES.md, GAME_DESIGN.md, IDEAS.md, APPLICATIONS.md, plans/visuals/PLAN.md. ISSUES.md: ledger rows and Details on world, streets, buildings, edges, railway, countryside (by grep, then the full rows). On qa: PENDING.md, PLAN_TONIGHT.md (nothing on town extension in it), ARCH_RESEARCH.md, VISUAL_REF.md, research/monica-2026-12-15.md, research/east-quay-harbour-refs-2026-12-19.md, research/east-quay-wharf-2026-12-19.md, dashboard/data/tasks.json (T-002, T-010, T-011). HISTORY_SOURCES.json not read (HISTORY.md does not send the reader to it for detail).

Status words are the documents' own. V / U / L / D are MOOD.md's tags (verified / unverified / licence / design). "qa, not filed" means the fact is on branch qa (PENDING, VISUAL_REF, Monica notes) and has no HISTORY.md row yet, so by HISTORY.md rule 1 it may not be built as fact until filed.

"In game?" was checked by grep of `src/sim` and `src/components` on main 300474e.

The game map today (for scale): `WORLD_EDGE = { minX: -190, maxX: 180, minZ: -172, maxZ: 222 }` (`src/sim/terrain.ts`), about 370 m by 394 m. North is -z, the sea is +x. Post-and-wire fence on the north, west and south edges (U-056); the east edge is harbour.

---

## A. Streets and blocks

| Street | What the documents say about it in 1914 | ID | Status | In game? |
|---|---|---|---|---|
| Whole plan | Laid out 1858 by provincial surveyor John Turnbull Thomson; streets named after British rivers; first sections sold 1859, between Tyne and Tees Streets | H-047 | verified | Partly: six named streets only |
| Whole plan | True angles of Harbour, Tyne, Itchen, Thames and Severn Streets against a survey plan not yet read (candidate plan: kotuia.org.nz/collection-item/57941092). "The game draws them all square" | HISTORY "To check next"; qa tasks.json T-002 (2) | unverified (open) | Game grid is square (`ROAD_RIBBON_SPECS`, terrain.ts) |
| Thames Street | The business centre after the Humber Street station opened in 1900 | H-050; MOOD 2.1 | verified | Yes: terrain.ts ribbon `thames` (x -111.5 to -96.5, z -156 to 125) |
| Thames Street | Building-to-building width about 40 m (two chains), inferred from the bridge. Game street is 15 m wide; widening "WAITS for Gilles because it moves buildings" | H-049; A-031 | unverified (inference from H-048); A-031 Adapt, waiting | 15 m in game |
| Thames Street | Roadway unsealed pale shingle/macadam with ruts and dust; kerb and channel; continuous shop verandas with fascia signboards; hotels with two-storey cast-iron verandas (Globe) | H-039; MOOD 2.1; qa VISUAL_REF VR-001, VR-005, VR-006, VR-007 | verified | Yes: textures.ts / oamaruWorld.ts (C-066 part 1b); nine veranda shops in shopfrontPlan.ts (C-122) |
| Thames Street | Business names seen 1909-13: Swan, Empire and Globe hotels, Waitaki House, Oamaru House, J R Sewell Chemist and Druggist, NOFCA building (Thames/Coquet), Andrew Fraser, G. Snadden, South British Insurance, Singer | H-039 | verified (names); positions "no source" (C-066 Details) | No (none of these names in src) |
| Thames Street | Shops advertising a Thames Street address in 1914: Eber Glass's London House (drapery); T. Boyd Dunlop, dentist, London House; J. M'Diarmid, boot manufacturer, opposite the Post Office; N. M. Hood, tailor; W. and A. Miller, tailors; E. A. Fox, dealer; W. A. Dimick, saddlery; Perks', fishmonger; Thorne's, confectioner; D. Simpson's; F. G. Marshall and G. and T. Young, jewellers; M'Kenzie's (cycles); H. Brown's Leader Cycle Works; R. J. Collis; G. L. Grenfell, undertaker; Dainty Studio; Opera Hairdressing Saloon; W. H. Hill; plus Dewar's Garage, North Otago Foundry, Polytechnic Building, J. Bulleid and Co. Exact positions unverified except M'Diarmid | H-062; MOOD 2.1 | verified (names); positions unverified | Nine built (C-122): Hood, M'Diarmid, Thorne's, Marshall, Perks', Dimick, Opera Hairdressing Saloon, Simpson's, M'Kenzie's (shopfrontPlan.ts). Others no |
| Thames Street | More 1913-14 advertisers: J. R. Sewell, chemist; Mrs Petersen's (fresh fish); A. H. Carson, butcher; Familton Bros; Waitaki Buildings (offices); Macdonald's, drapers; A. Barsdell, tobacconist (1912); North Otago Dairy (1912); J. E. Hood, watchmaker (1910) | qa VISUAL_REF "V4 signage roster" | qa, not filed | No |
| Thames Street | Gas lamps at every cross street; in June 1914 extra lamps asked for between Ribble Street and the Post Office, in the middle of the road between the trees, and two on the Monument | H-009, H-064 | verified | Gas lamps yes (oamaruWorld.ts); no lamps on the memorial in the game (C-065 Details lists what is not drawn) |
| Thames Street | Young plane trees in white guards by June 1914; no mature avenue | H-068, H-040; qa VISUAL_REF rule 7; T-011 | verified | Partly: tree guards exist (terrain.ts, propColliders.ts); T-011 found cabbage trees at the kerbs; G-12 open |
| Thames Street | Timber telephone/telegraph poles with several crossarms; no power lines before 30 Sep 1918 | H-040 | verified | Yes: oamaruWorld.ts (U-045) |
| Thames Street | South African War (Troopers') Memorial in the middle of the road where Thames, Severn and Coquet Streets met, at the north end of the business street; carts and cars pass both sides | H-038; A-025 | verified (foot size, railing, lamps, kerb, tablets unverified) | Yes: troopersMemorial.ts, roadIslands.ts, at (-104, -134), drawn at 0.75 scale (C-065) |
| Thames Street (lower) | Main South Line crossed lower Thames Street on the level at the Itchen Street corner (1911), crossing keepers; gates or signals unverified | H-014; A-019 | verified | Yes: railway.ts, crossingKeeper.ts, keeperHut.ts. Game crossing stands 29 m north of the Itchen corner (C-026 Details: assumed) |
| Thames Street (south end) | Thames Street Bridge over Oamaru Creek: single stone arch, 7.32 m span, built 1861, widened 1876 to 40.24 m, footpaths both sides, linking Thames Street to the old Tyne Street centre | H-048 | verified | No (no creek, no bridge in src) |
| Thames Street | Traffic sparse, mostly horse-drawn (drays, gigs, cabs, cyclists); Saturday night crowds parade it until 10 p.m.; pipe band marched up and down (New Year's Eve 1910); a band played an hour from 7.30 p.m. in the holiday season | H-041, H-030, H-026, H-027 | verified (H-027 date unverified) | Traffic yes; weekly rhythm no (G-01, C-057 open) |
| Thames Street | A magistrate in 1911: 15 mph "is an excessive speed for the main street of the town" (past the Opera House down to the Post Office and back) | qa PENDING P-3 | qa, not filed | n/a |
| Thames Street | View north c.1913: railway yards and sea to the east with a tall chimney and smoke; low hills to the north; many light corrugated-iron roofs | qa VISUAL_REF VR-001 (viewed) | qa, not filed (candidate) | No backdrop of this kind |
| Severn Street | Met Thames and Coquet Streets at the memorial junction | H-038 | verified | Game `severn` ribbon runs parallel to Thames (x -159.2 to -144.8, z -156 to 204) |
| Severn Street | Railway crossing: Middle School pupils lined "the Severn Street railway crossing" on 17 Aug 1914; a Severn Street level crossing is documented for 1948 (1914 status unverified in H-017) | H-043, H-017; MOOD 2.5 | H-043 verified; H-017 unverified for 1914 | Yes: railway.ts takes the line over Severn Street on the level, no keeper (assumed) |
| Severn Street | 1912 Council: "the run down Severn Street to the bridge was dangerous" (a hill and a bridge) | H-022 | verified (quoted in a refuted-claim row) | Game Severn is level, no bridge |
| Severn Street | T. and P. Dairy Co., Severn Street | H-062 | verified | No |
| Severn Street / South Hill | Residential look (fences, gardens, house types): no source read. "Build only generic, unnamed houses until T-002 photos are reviewed" | MOOD 2.5; MOOD 5 | U | Game: `Severn St West Terrace` block, STONE RESIDENCE, STONE HALL (generic) |
| Coquet Street | Junction with Thames and Severn at the memorial; St Paul's Presbyterian Church; NOFCA building at Thames/Coquet; Jas. Mair's shop | H-038, H-054, H-039, H-062 | verified | No street (name only in troopersMemorial.ts, historicalBuildings.ts) |
| Tyne Street | First sections sold between Tyne and Tees (1859); the "old Tyne Street centre"; land seaward of Tyne Street was the Harbour Board's 1874 endowment (whether reclaimed not stated); "marooned" after 1900, new building largely stopped by 1885 | H-047, H-048, H-050 | verified | Yes: ribbon `tyne` (x -30.8 to -17.2, z -95 to 122) |
| Tyne Street | Criterion Hotel 3-5 Tyne St / 3 Harbour St; Connell and Clowes' Store, 1 Tyne St at Harbour St (NMA's store in 1914); Harbour Board's temporary offices before 1876; Oamaru Mail office (Harbour/Tyne area) | Register; H-070 | V (Criterion name; Loan & Merc); H-070 verified | Yes: oamaruWorld.ts, historicalBuildings.ts |
| Tyne Street | c.1906 view facing south: Criterion at left; curved dressed-stone kerb round a wide smooth footpath at the corner; tall pole with four crossarms; colonnaded stone office fronts on the right (Union Offices block); pale unsealed roadway, quiet | qa VISUAL_REF VR-019 | qa, not filed | Criterion yes; "Union Offices" no |
| Tyne Street | F. R. Dennison and Co., Tyne Street, Oamaru (Ford advertiser, Jan-Feb 1914); exact site unverified | qa PENDING P-11 | qa: verified (street), not filed | No |
| Tyne / Itchen corner | 1910: a carter charged with driving round the corner of Tyne and Itchen streets "at other than a walking pace" | qa PENDING P-3 | qa, not filed | n/a |
| Tees Street | First sections 1859 between Tyne and Tees; "marooned" after 1900; St Luke's at Tees and Itchen Streets | H-047, H-050, H-053 | verified | No |
| Tees Street | Glass & Sons, Wallpaper Emporium, Tees St; view "Lower Thames St and Tees St" c.1909 (Andrew Fraser, G. Snadden, South British Insurance; St Luke's without spire; villas climbing the hill, few trees) | qa VISUAL_REF roster, VR-009 | qa, not filed | No |
| Harbour Street | First subdivision of the Harbour Board's 1874 endowment, leased to fund the Board; "marooned" after 1900 | H-047, H-050 | verified | Yes: ribbons `harbour-west` (macadam), `harbour-cobbles` |
| Harbour Street | NZ Loan and Mercantile grain store (1882, 14 Harbour St); Harbour Board office (1876, top of Harbour St); A. H. Maude's Stores next to it; Connell and Clowes' Store opposite the Criterion | Register (List 354, 4381, 4691, 2283) | V; candidates (1914 occupant to confirm) | Yes: oamaruWorld.ts |
| Harbour Street | Rails in Harbour Street: unverified. The game's straight paved Harbour St onto the wharf is a licence; in 1914 the wharf was reached along a gravel and rail foreshore | H-008, H-073; MOOD 2.3 | unverified (rails); licence (join) | Game: harbourRail.ts runs flush in the setts at x 100.5 (U-059) |
| Itchen Street | "Marooned" after 1900; Star and Garter at 13-17 Itchen St, mid-block, facade north onto Itchen; J. G. Flett's bookshop building at 19A; St Luke's stone wall on Itchen Street (1901) | H-050, H-044, H-053 | verified | Yes: ribbon `itchen` (z -74.8 to -61.2); Star & Garter, J. G. Flett in oamaruWorld.ts |
| Itchen Street | New Zealand Elevator Company building (1883), east end of Itchen St | Register candidates (alpsroads.net, "secondary; confirm") | candidate | Yes: 'N.Z. Elevator Company' in oamaruWorld.ts |
| Humber Street | Replacement through station opened Oct 1900 (first used 29 Oct 1900); motor taxis clustered there by 1912 | H-004, H-015, H-041; A-015 | verified | No street. Station is off-map: railway.ts comment "the Humber Street station, north of the town" |
| Humber Street | Photographed: rails running through Humber Street past Meek's elevator towards the harbour, with wagons, and the main line along the foot of the town (c. late 1910s) | H-008; qa east-quay-harbour-refs (Culture Waitaki 100133) | verified (in part); 1914 track plan unverified | No. A-018: "No rails along Humber, Harbour or waterfront streets beyond documented track" |
| Humber Street | Gasometer on Humber Street (lead: Culture Waitaki object 176722) | MOOD 2.7; qa monica-2026-12-15 item 6 | U (lead) | No |
| Humber Street | Jas. Williams, Humber Street; M. J. Hanley, house decorator, Humber St | H-062; qa VISUAL_REF roster | verified; qa, not filed | No |
| Wansbeck Street | First station stood at the foot of Wansbeck Street; in 1914 the NZR goods office. Trains from the south reversed into it from the Thames Street crossing before 1900 | H-015; A-015 | verified | Ribbon `wansbeck` yes; goods office not built (C-026 "left"); named in railway.ts timetable |
| Ribble Street | North Otago Brewery in the block between Ribble and Dee Streets; Thames Street lamps "between Ribble Street and the Post Office" | H-011, H-064 | verified | No |
| Dee Street | Brewery block (with Ribble) | H-011 | verified | No |
| Eden Street | Named in the June 1914 lamp request | H-064 | verified | No |
| Usk Street | St Patrick's stands at the head of Usk Street | H-055 | verified (secondary) | No |
| Reed St | Catalogue caption "Basilica, Reed St" (c.1894) | qa VISUAL_REF VR-014 | qa, not filed (caption only) | No |
| Chelmer St | Band rotunda at 39 Chelmer St | H-056 | verified | No |
| Meek Street | "Meek Street is in the historic area" | Register row "Meek's Grain & Flour" | U (firm name) | No |
| Wear St | W. Searle, Wear St (built the Fire Brigade's gear carriage, 1910) | qa VISUAL_REF (Otago Witness caption list) | qa, not filed | No |
| Wharf St (Wharfe St) | Views from the hill above it c.1910: villa garden with cabbage trees and fan palms, picket fences, timber cottages and sheds below; St Luke's, Meek's Elevator | qa VISUAL_REF VR-008, VR-010, VR-020 | qa, not filed | No |
| Old Mill Road | Phoenix Flour Mill, Old Mill Road (Culture Waitaki 101515; 1914 operator not shown) | qa monica-2026-12-15 item 9 | U (Monica lead) | No |
| Cape Wanbrow road | Timed hill climb planned there; "gravel track"; look target: gravel road with a stony crown | A-002, C-056; MOOD 2.8 (D), 2.0b | D / Adopt application | Yes: ribbon `wanbrow-summit`, 12% climb (GAME_DESIGN) |
| Inland road (unnamed) | Stone carts from Weston "a fit, U for frequency"; stock on the inland roads on Tuesday mornings | MOOD 2.7, MOOD 3; H-058, H-065 | V (quarry, sale); D/U (carts, droving) | No |
| Game-only roads | `north-civic`, `quay-main`, `quay-cobbles`, and the sign subtitle 'North Road' have no HISTORY.md row | terrain.ts, oamaruWorld.ts | no source recorded | Yes |

---

## B. Landmarks and buildings

| Landmark | What the documents say (1914) | ID | Status | In game? |
|---|---|---|---|---|
| Chief Post Office | Tenders 1883, built without tower; tower 1894; clock and chimes started Sept 1903 (four chiming bells E, D, C, G, hour bell); quarters chimed through the night in Feb 1915; dials: 1903 design gas-lit, 1914 lighting unverified ("dials dark at night") | H-052, H-071; register List 2294 | verified / inferred (1914) / H-071 unverified | Yes: oamaruWorld.ts 'Chief Post Office' (x -126, z -20) |
| Oamaru Town Hall and Opera House | 1907; lit by electricity inside while the Town Hall and street were gas-lit; picture shows 1914 | H-033, H-069; register List 7356 | verified | Yes: oamaruWorld.ts (x -126, z 18) |
| Oamaru Courthouse | Built 1882-83, Forrester and Lemon | Register | V | Yes (x -128, z 52; faces Severn St in game, C-066 Details) |
| Oamaru Athenaeum and Mechanics Institute | Thames St | Register | V | Yes (x -128, z 84; faces Severn St in game) |
| Bank of New South Wales | R. A. Lawson portico, 1883; beside the National Bank since 1883 | H-013; register List 355 | verified | Yes |
| National Bank (former Bank of Otago) | Thames Street, next to the Bank of NSW, Lawson portico | H-013; List 363 | verified | Yes (game facade has no portico, C-066 Details) |
| Bank of New Zealand (former Colonial Bank) | BNZ from 1895; the Colonial Bank name is refuted for 1914 | H-012; List 2279 | refuted (Colonial name) | Yes: 'Bank of New Zealand' |
| Union Bank of Australia | Listed building in the precinct; opening date unverified | Register | V (building) | Yes |
| Criterion Hotel | 3-5 Tyne St / 3 Harbour St, opened end of 1877; in 1914 a temperance or private hotel, not a pub | Register; H-010 | V (name), adjust use | Yes |
| Star and Garter Hotel | 13-17 Itchen St, 1866-68, a hotel without a licence in 1914, gutted by fire 14 Feb 1915; veranda or balcony in 1914 unverified | H-044; A-030 | verified | Yes |
| Queen's Hotel | Thames St, built 1884, private hotel under no-licence | Register candidates (The Press 1962, secondary) | candidate | Yes |
| NZ Loan and Mercantile store | Grain store 1882, 14 Harbour St | Register List 354 | V | Yes |
| Harbour Board offices | 1876, top of Harbour St | Register List 4381 | V | Yes |
| Connell and Clowes' Store | 1881-82, 120 x 72 ft, 42 ft high; NMA's store in 1914; 1914 lettering U | H-070 | verified | Yes ('Connell & Clowes' sign: the 1914 occupant was NMA) |
| A. H. Maude's Stores; Dalgety, Rattray and Co.'s Store; Neill Brothers' Store | Harbour/Tyne area; 1914 occupants to confirm | Register candidates (List 4691, 3224) | candidates | Yes |
| J. G. Flett's bookshop building | 1871, Itchen St beside the Star and Garter | Register candidates | candidate | Yes |
| Oamaru Mail office | Former Oamaru Mail office and Hodge and Jones saddlery, Harbour/Tyne area | Register List 3365 | V (building), detail U | Yes |
| North Otago Times office | Crowd read its bulletin board and war map after midnight, 5 Aug 1914 | H-042 | verified | No building (name in railway.ts only) |
| Union Offices block | Colonnaded stone office fronts, Tyne St | qa VISUAL_REF VR-019 | qa, not filed | No |
| Meek's elevator / Crown Roller Mills | "Meek's elevator" appears in photo descriptions; the firm name, Crown Roller Mills subtitle and 1883 date "all need a source". Crown Flour Mills (Heritage NZ list 2285, J. and T. Meek) is a Monica lead | H-008; register row (U); qa monica item 9 | U | No ('STEAM FLOUR MILL' plain sign instead) |
| Invented names | Whitestone Exchange; Craig & Co. Timber; Sumpter Produce Store; Northern Stables; Waitaki Woollen Annex; North Otago Wool; Tyne Foundry & Forge; Queen's Chambers; Tyne Seed & Produce; Waitaki Farmers Co-op; Breakwater Bond Store; Mariners Institute; Itchen Stone Masons; Otago Flour Depot; North Otago Chambers; Redcastle Granary; Severn Terrace Manse; Waitaki High Pavilion; Waitaki Flour Mill; Wanbrow Marine Villa; Imperial Hotel; St. Luke's Parish Hall (Severn St, 1882); National Mortgage (premises) | Register | U ("Several look invented") | Replaced by plain trade signs (C-009) |
| St Luke's Anglican Church | Tees and Itchen Streets; nave 1865-76; spire (127 ft) and stone chancel completed 1913; a bell stage (1875) and bell space in the spire (qa PENDING P-26, not filed) | H-053; MOOD 2.6 | verified | No (G-03, C-107 open) |
| St Paul's Presbyterian Church | Coquet Street; 1874-76; no tower; tourelle with slated polygonal spire (rebuilt 1909); renovated 1913 | H-054 | verified | No |
| St Patrick's Catholic church (now Basilica) | Head of Usk Street; nave 1894; portico and two front domes 1903; no main dome in 1914 (dome 1917-18) | H-055 | verified (secondary) | No |
| Columba Presbyterian; Methodist church | Named only as unchecked candidates | H-052 (second row); qa monica item 3 | unverified | No |
| Church bells | Which churches rang in 1914: unverified; "one generic church bell for Sunday morning services only" | MOOD 2.6, 4.3; qa PENDING P-25, P-26 | U | No |
| Middle School | Its pupils lined the Severn Street crossing, 17 Aug 1914 (school bell from the ship Water Nymph: qa PENDING P-25, not filed) | H-043 | verified | No |
| Oamaru Public Gardens | Opened 1876 on a 34-acre reserve from the 1858 survey | H-056; MOOD 2.6 | verified | No (G-07, C-114 open, "map space permitting") |
| Band rotunda | Octagonal timber, shingled roof, 1912-13, 39 Chelmer St; centrepiece of the Governor's 1914 welcome | H-056 | verified | No (a generic bandstand stands in Tyne Street, oamaruTraffic.ts) |
| Craig Fountain | In the Gardens; declared open by the Mayor on Easter Monday 1914 | qa VISUAL_REF VR-023 | qa, not filed | No |
| Garden Fete grandstand | Packed grandstand, wire-mesh front fence, Easter Monday 1914; Curator's house, Municipal Gardens (1913 caption) | qa VISUAL_REF VR-023 | qa, not filed | No |
| Show grounds | 52nd North Otago A&P Show, opened 19 Nov 1914, "show grounds" (place not given) | H-069; qa monica item 10 | verified (event) | No |
| Racecourse | Only as an option in a planning note ("a gymkhana at the racecourse"); "Oamaru Cup finish" 1911 caption | qa staged/2026-12-06; qa VISUAL_REF | no finding | No |
| Railway station (Humber Street) | George Troup design, first used 29 Oct 1900; pedestrian footbridge approved 1908, replaced 1924; long veranda and gabled porte-cochere (c.1908 photo, qa VR-018, not filed); refreshment room not licensed (qa VISUAL_REF, not filed) | H-004, H-015; A-015 | verified | No (off-map). C-026: "if the station is off-map, a signpost RAILWAY STATION (Humber Street) is enough" |
| NZR goods office (first station) | Foot of Wansbeck Street | H-015 | verified | Not built; named in railway.ts and a plaque line |
| Rail bridge over Oamaru Creek | Low rail bridge beside the Thames Street road bridge (truss in the c.1910s photo, qa refs) | H-016; A-019 | verified | No (C-026 "left") |
| Road overbridge over the railway | No evidence; "Thames North Railway Overbridge" graded A, remove | H-017; register | unverified (no evidence) | Removed 18 Dec (U-053) |
| Gasworks | Borough gasworks, first lit 16 May 1876, second gasometer 1878; stone retort house with a three-arch loggia, curved-roof stone shed, a round banded chimney and a taller square chimney (c.1908, qa VR-021); site unverified | H-009, H-064; MOOD 2.7 | verified (works); U (location) | No |
| North Otago Brewery | Block between Ribble and Dee Streets, est. 1876, closed 1915; Crown Brewery unverified | H-011 | verified | Dray only (oamaruTraffic.ts); no building |
| Dewar's Garage; North Otago Foundry; Polytechnic Building; J. Bulleid and Co. | Named on or near Thames Street in the June 1914 lamp report | H-062, H-064 | verified (names) | No ('IRON FOUNDRY & FORGE' is a plain sign) |
| NOFCA building | Two-storey arched stone, Thames/Coquet corner | H-039; qa VR-007 | verified | No |
| Pukeuri freezing works | Christchurch Meat Company's new works, opened 5 Mar 1914, north of the town | H-067; MOOD 2.7 | verified | No: "Outside the map; passenger talk" |
| Totara Estate | 8 km south; 1882 first frozen meat shipment | H-058 | verified (secondary) | No: "Outside the map; mentionable in passenger talk" |
| Flour mills, woollen mill, limestone quarries, villas | Research thread 6 "Industry and edges": status "todo" | qa ARCH_RESEARCH.md | no finding yet | 'STEAM FLOUR MILL' plain sign; 'OAMARU WOOLLEN' wall bill |
| Cape Wanbrow | Harbour signal hut c.1900 with a flag shed; no source for a lookout, shelter or lighthouse in 1914; gun emplacement is WWII; whether the hut was in use in 1914 and its form: open | H-045; A-028; MOOD 2.8 | verified (hut c.1900); unverified (rest) | Yes: 'Cape Wanbrow Signal Hut', Flag Shed, Flagstaff (oamaruWorld.ts; C-081). C-115 notes H-045 has no flagstaff |
| Breakwater | Construction tramway done by June 1872; breakwater built 1871-1884; NZR ran the breakwater line after 1884; a light tower at the breakwater end (1912 photo, qa VR-022) | H-005, H-006, H-018; MOOD 2.3 | verified / partly verified | Yes: oamaruWorld.ts (mole) |
| Wharves | In 1914: Macandrew, Normanby, Sumpter, Cross and Holmes (1907). c.1904 lengths: Macandrew 400 ft, Normanby 510 ft, Sumpter 670 ft, Cross 300 ft (Sumpter's 670 ft is in H-073; the other three are only in qa research/east-quay-wharf-2026-12-19.md) | H-018, H-073 | verified | Sumpter Wharf only |
| Sumpter Wharf | Export pier in use by late 1884; curved timber approach with a train of wagons (c.1899); reached along a gravel and rail foreshore; kerb or step at the head: none recorded (level join inferred) | H-073 | verified (rails, drays); unverified (join) | Yes: terrain.ts, harbourRail.ts (U-058, U-059) |
| Holmes Wharf | 1907; a track along the mole to the town; piles closing the gap to the mole dolphin finished 1913-14; trucks worked beside ocean vessels; sidings still being altered mid-1915 | H-018, H-073 | verified (in part) | No (name in a harbourRail.ts comment) |
| Macandrew Wharf | On the breakwater; a line for frozen meat (1883) | H-073; List 4882 | verified | No |
| Harbour store under Cape Wanbrow | Corrugated-iron store under the cliff, rails flush in loose gravel, wool wagon teams (1910) | H-008; qa refs (Culture Waitaki 100857) | verified (in part) | No |
| North mole; new flagstaff at the end of the mole (1914) | Mole with Holmes Wharf; flagstaff per Harbour Board report 1 Apr 1914 | H-018 (mole); qa PENDING P-23 (flagstaff) | verified; flagstaff qa, not filed | No |
| Friendly Bay | Only named: the flag shed was "later used as the Friendly Bay carnival ticket box"; research thread 2 lists it | H-045; qa ARCH_RESEARCH | no finding on the bay itself | Name in one plaque line (historicalBuildings.ts) |
| Oamaru Creek | Crossed by the Thames Street stone bridge (south end of Thames St) and a low rail bridge beside it | H-048, H-016 | verified | No |
| Shipping at the wharf | About four coastal steamers a week, any hour; Shaw Savill meat steamers from about 18 May 1914; pilot's oil launch; local fishing boats and yachts; no steamer named Oamaru | H-059, H-060, H-061, H-046; A-029 | verified; H-046 unverified (no evidence) | One moored unnamed steamer; no schedule (G-10), no small craft (G-14) |
| Troopers' Memorial | See A (Thames Street). 12 m high; trooper and lion faced south | H-038 | verified | Yes |
| Temperance hall | Planned generic "Temperance Hall" until a 1914 body is verified | C-106; TOUCHES §1 | planned, research first | No |

Not mentioned in any document read (so left out, per the brief): Waitaki Boys' High School, hospital, cemetery, Lookout Point, lime kilns, woollen mills as a located building, Kakanui, Ardgowan. "Waitaki High Pavilion" appears only as an invented U name.

---

## C. Countryside and edges

| Topic | What the documents say | ID | Status | In game? |
|---|---|---|---|---|
| Setting | "Open sheep and crop country a few minutes' drive out"; a town that "has already stopped growing" | MOOD 1 | D (cites H-047, H-050) | Paddocks at the map edge only |
| Economy | North Otago exports wool and grain since the 1860s, frozen meat from the 1880s | H-058; MOOD 3 | verified (secondary) | Wool bales, grain sacks on drays and wagons |
| Field boundaries | "Wire fences, not walls, for every rural edge": timber posts, several plain wires, a wire gate or five-bar timber gate at each paddock; lengths of clipped or ragged gorse hedge along roads, yellow in spring | MOOD 3 (Gilles 15 Dec); AGENTS.md §3.1 | D | Fence yes: boundaryFence.ts (posts every 3 m, six wires, U-056). Gorse hedges, gates: no (G-04, C-112) |
| Gorse and hawthorn hedges | Early 1850s regulation required leased Crown land to be fenced with gorse or hawthorn; gorse fences gave shelter in late 19th-century Otago; still planted into the 1900s | H-057 | verified (general NZ and Otago; Oamaru district unverified) | No |
| Shelter belts | Macrocarpa or pines round homesteads: species mix and planting dates near Oamaru need a source. "Keep them near buildings rather than as forest" | MOOD 3, MOOD 5 | U | Macrocarpa cards yes (textures.ts, oamaruWorld.ts); railway.ts hides the line ends behind shelter belts (assumed) |
| What grew on the downs | Pasture, crop or tussock next to the town in 1914: unknown. Tussock fine on Cape Wanbrow and rough slopes; level paddocks should read as grazed pasture or crop stubble, never uniform green or uniform tussock | MOOD 3, MOOD 5; AGENTS.md §3.2 | U | "Paddocks are tussock and grass" (G-04) |
| Summer look | Dry tawny tussock and pale summer grass, harvest stubble, dark green gorse clumps, wind-bent macrocarpa, post-and-wire fences with timber posts, gravel road with a stony crown, pale dust plume, signal hut on the skyline, blue-green sea, pale far coast | MOOD 2.0b; qa tasks.json T-010, T-011 | D (look target, "never a historical source") | T-010: grass was a uniform dark green in mid-February |
| Farm life | Sheep in mobs with a dog and a man on horseback or foot; farm cart or dray on a dirt road with a rut each side and grass down the middle; homestead with corrugated-iron roof and chimney, shed, water tank; a few cattle. Windmill U; magpies "not yet an assumption"; larks, harrier hawks U | MOOD 3 | D (parts U) | Sheep, collies yes (oamaruTraffic.ts); homestead, farm cart, drover no (C-112) |
| Harvest | Stooks drying in the paddocks in February; harvest through February into March; first new wheat sold early February 1914 | H-066 | verified | No stooks |
| Stock sale | Weekly at Waiareka Railway Junction on Tuesdays; no sale in Oamaru town. Monthly: Ngapara 1st Thursday, Palmerston 1st Monday, Duntroon 2nd Friday | H-065 | verified | No. `gameState.ts` Saturday market day is wrong (G-06) |
| Waiareka Junction | "Just inland of the town" (MOOD 3); the Ngapara/Tokarahi branches leave from it, south (H-020). "Both junctions are outside the town map" | H-020, H-065 | verified | Off-map; Ngapara named in railway.ts |
| Pukeuri | North of town: Kurow branch junction; new freezing works (5 Mar 1914) | H-020, H-067 | verified | Off-map; Kurow named in railway.ts |
| Weston | Oamaru stone quarried especially near Weston, "inland of the town" | H-058; MOOD 2.7 | verified (secondary) | No |
| Roads out of town | No document names or describes the north, south or inland roads of 1914. Only: "the inland road" (MOOD), stock "on the inland roads", carts "heading out of town" 5-6 p.m. (D) | MOOD 2.7, 3, 4.2 | D / U | Streets end at barriers and the fence |
| Hills | "Low hills to the north" (c.1913 view); "villas climbing the hill, few trees" (c.1909 view from the clock tower); the Severn Street hill down to a bridge (1912) | qa VISUAL_REF VR-001, VR-009; H-022 | qa, not filed; H-022 verified | Terrain rises only to Cape Wanbrow |
| Hillside gardens | Villa gardens with cabbage trees and fan palms, picket fences; timber cottages below the stone town | qa VISUAL_REF VR-020, rule 10; T-011 ("cabbage trees kept for gardens") | qa, not filed | Cabbage-tree cards exist |
| Foreshore | Tracks along the beach and foreshore (1884-1907, c.1899); unpaved foreshore; rails flush in gravel; reclaimed ground formed "road and railway approaches" to the wharves (AJHR 1884) | H-008, H-073 | verified (in part) | Seawall promenade, quay road, harbourRail.ts |
| Sea | "No flat blue sea"; target: blue-green with white crests, grey-green by distance, foam at the breakwater and piles | AGENTS.md §3.2; MOOD 2.0b; C-121 | D / planned | waterSurface.ts; C-121 planned |
| Snow | No 1914 report of snow lying in the town; heavy back-country snow in Oct 1914. "Do not give the game a number until one is sourced" | qa PENDING P-2 | qa: unverified, not filed | Snow weather mode exists (climate.ts) |
| Seasons | Summer stubble and dust (Feb-Mar), autumn brown, winter mud and frost in gateways, spring lambs and gorse flower; the sea wind is the constant | MOOD 3, 4.4 | D | climate.ts weather modes |
| Sounds | Wind first, then sheep, a dog's whistle and bark, a gate chain, distant surf, a train across the paddocks | MOOD 3 | D | Partly |
| Far land | "Far land does not fade toward the sky"; distance haze planned | C-103 (moved into C-119) | open / planned | No distance haze |
| World edge | Was a silent position clamp; "give every edge a visible reason to stop (fence, hedge, stone wall, kerb and ditch, seawall, sea). Where the grass beyond is meant to be drivable, extend the terrain and move the edge" | U-024 Details | open | Fence on three land edges (U-056); edge stops the car like a wall |
| Beyond the edge | IDEAS item 7: "Not done: Winding rural countryside beyond town boundaries" | IDEAS.md §7 | partial | No |

---

## D. MOOD.md gap list (section 6) and open points (section 5)

Gap list, "read from `src/` on 15 Dec 2026, main fb7f736":

| ID | Zone | Gap (short form of MOOD.md's own words) | Issue |
|---|---|---|---|
| G-01 | All | The date is computed (`weekday`, `isMarketDay`, `isSunday`) but nothing reads it; traffic, crowds, shops and sound are the same at every hour and on every day | C-057 |
| G-02 | Thames St | The civic chime is a random two-note bell every 22-36 s, tied to no clock (H-052) | C-107 |
| G-03 | Churches | No church in the game: St Luke's (new spire 1913), St Paul's and St Patrick's (no main dome in 1914) are all missing | C-107 |
| G-04 | Countryside | Paddocks are tussock and grass with the new edge fence; no gorse hedges, gates, homestead, farm cart traffic or working dog with a mob outside the race gags | C-112 |
| G-05 | Residential | No chimney smoke on houses or shops; evening and winter feel flat | C-113 |
| G-06 | Saturday | `gameState.ts` calls every Saturday a market day, with no source (H-026, H-065, H-028) | C-057 |
| G-07 | Public Gardens | No Public Gardens or band rotunda (1876, rotunda 1912-13, H-056); "not in map" | C-114 |
| G-08 | Station | Partly done 24 Dec (C-026): goods and yard trains cross Thames Street from one timetable, none on Sunday. Still missing: the expresses at about 2-3 p.m. and the other passenger trains (no rolling stock yet) | C-026 |
| G-09 | Street work | No street sweeper or water cart, no swept manure heaps, no shop blinds going up and down with opening hours | C-063 |
| G-10 | Wharf | Ships are not on a schedule: about four steamer calls a week, any hour, occasional big meat ship from May (H-059, H-060) | C-110 |
| G-11 | Thames St | No lamplighter; lamps switch on together (H-064) | C-111 |
| G-12 | Thames St | No young plane trees in white guards (H-068) | C-066 |
| G-13 | Thames St | Shop signs are invented or generic; 1914 names now exist (H-062) | C-066 (part 1a closed by C-122) |
| G-14 | Harbour | No fishing boats or yachts at moorings (H-061) | C-110 |

MOOD.md's "top five for the next building passes, in order": G-01, G-02, G-03, G-04, G-05.

Section 5, open until T-002 (old photos) and T-001 (archive access) are done:

1. Residential street look: fences, gardens, house types near Severn Street and the South Hill (2.5).
2. Ordinary weekday closing hour and Saturday-night hours in 1914.
3. Which churches had bells, and whether the Post Office chimed the quarters in 1914 (4.3). (The quarters are since settled in H-052; church bells still open.)
4. Countryside: shelter belts, windmills, what grew on the downs (3).
5. Gasworks location, quarry carts, the lamplighter's route.
6. Street-level dress and who is about at each hour.

Other open research the extension depends on:

- qa ARCH_RESEARCH.md: "extending the map needs threads 1 and 2 first". Thread 1 Town plan and streets: partial ("left: survey plan, street angles, width H-049, surfaces"). Thread 2 Harbour: partial. Thread 6 Industry and edges (mills, woollen mill, gasworks, freezing works, quarries, Cape Wanbrow, Public Gardens, churches, villas): todo. Idea recorded there: overlay a georeferenced 1900s-1910s town plan on a top-down game screenshot.
- HISTORY.md "To check next": Thames Street width (H-049); true street angles; which buildings on Harbour, Thames, Tyne, Itchen and Severn streets existed by 1914; street surfaces (macadam versus cobbles); 1914 train table (H-037); signal hut use and form (H-045).
- Exact 1914 track plan (number of tracks, turnouts, which tracks ran on each wharf): unverified (H-008, H-018, H-073).
- ISSUES Schedule, 13 Dec: "the data-first town (one road definition instead of `roadBands` and `ROAD_RIBBON_SPECS`) ... needs its own decision"; docs/TECHNICAL.md lists "Road geometry defined twice" as a structural debt.

---

## E. Race-day and circuit constraints

| Fact | Source | Status |
|---|---|---|
| The Race is the one declared fantasy: the Oamaru Motor Carnival, on closed town streets with council permission; street racing was illegal and real competition was trials, hill climbs, beach events, gymkhanas | L-001; A-001; H-021, H-022; RACE_DAYS §4 | licence (approved 6 Dec 2026) |
| A real carnival anchors it: Easter Monday 13 Apr 1914, harbour regatta, Garden Fete, Queen of the Carnival | RACE_DAYS §3 (VR-022, VR-023) | approved spec; VR rows on qa |
| Seven race days: Thu 1 Jan 1914; Thu 12 Mar 1914; Mon 13 Apr 1914; Mon 22 Jun 1914; Mon 17 Aug 1914 (War Day); Sat 27 Sep 1913 (Horse Parade); Thu 20 Nov 1913 (A&P Show). Spring days are 1913 because spring 1914 falls after the declaration of war | RACE_DAYS §3; A-027; U-036 | approved; `src/sim/raceDays.ts` not built |
| Carnival day: "business streets closed for the race; crowds roped at set points" | RACE_DAYS §3 | approved |
| Flagmen at corners, the constable at the start, spectators roped at the Criterion, Post Office corner and the Troopers' Memorial; horse traffic diverted before the start | RACE_DAYS §4 | approved |
| Start / finish: Harbour Street banner at x -56, z 0 (`distAlong = 48m`); 11 entrants in 3 rows; marshal at x -51.0, z -6.9 | TOUCHES §4 | executed |
| The circuit is a "6-leg circuit loop"; in Race the 14 `SIDE_STREET_BLOCKADES` seal it; in Pre-Race they stand half-open with a ~5.6 m gap so players can explore Thames, Tyne, Itchen, Severn and the Sumpter Wharf alleys | TOUCHES §1 | executed |
| Game order going north on Thames Street: Itchen Street corner, level crossing, memorial, corner to Severn Street. The memorial is a chicane straight after the corner from Severn Street; one vehicle wide each side | C-065 Details; GAME_DESIGN §2 | executed |
| Trains keep the historical frequency in every mode; in the Race a train occasionally takes precedence at the crossing and racers wait. "Nothing is invented for drama"; one timetable table | A-023; RACE_DAYS §4; C-026 | decided by Gilles 6 Dec |
| War Day: about 100 men entrain; immense crowd at the station; children at the Severn St crossing; troop train only on `war-day`, departure time PLACEHOLDER; "the race may finish at the station" | RACE_DAYS §3-4; H-043 | verified (time unverified); needs the station |
| Brewery dray drops casks "on Thames North" ahead of the harbour rail approach; Constable Finch's speed trap on Thames North; piper patrols Harbour Street (x -34..34, z 4.2); kiwi in Pre-Race night | TOUCHES §1, §4 | executed touches ("never accidentally stripped out") |
| Authentic event to add: timed hill climb up the Cape Wanbrow road, one car at a time | A-002; C-056 | Adopt; open |
| Every `TOUCHES.md` trigger stays reachable from the pause sheet, including all "Drive Here" plaques | TOUCHES §4 | executed |
| Things recorded as fixed points when the map changes: A-031 (widening Thames St) "WAITS for Gilles because it moves buildings"; C-122 "No `terrain.ts` collider change"; C-066 part 1b "without changing road widths, kerbs, footpaths, or surface labels"; C-026 "Keep the real topology within the game's map; do not invent extra lines or bridges"; plans/visuals/PLAN.md "Leave alone": procedural whitestone facades, physics, errands, passengers, audio and traffic behaviour | APPLICATIONS; ISSUES; PLAN.md | as written |
| Drawing budget: Thames St 09:00 at 182,556 triangles (limit 235,000), Harbour St 111,544 (limit 160,000); new world content goes through `render/drawBudget.ts` | C-139; qa PENDING P-28; AGENTS.md | fixed-unverified |
| Known limit at the edge: a car at the western fence (x -186 or beyond) is overlapped by the train "because the car stops at the edge of the world and the line does not" | C-026 Details | known |

---

## F. Prohibitions that bind any new town

| Rule | ID | Status |
|---|---|---|
| No urban passenger tramway, street rails for trams or overhead trolley wires | H-001, H-002; A-013; C-001 | refuted |
| No municipal electricity: no electric street lamps or power lines (scheme only from 30 Sep / Oct 1918). Streets gas-lit; poles are telephone/telegraph only. The Opera House is the one electric-lit building | H-003, H-009, H-033, H-040; A-014; C-002 | refuted / verified |
| Post Office clock dials dark at night until a source is found | H-071 | unverified |
| No licensed pubs, bars or beer signage; hotels are private or temperance hotels; drink is never sold or served on screen; the brewery dray hauls out of town | H-010, H-032; A-021, A-026; C-006, C-090 | verified |
| No railway refreshment-room bar at the station (1895 Act s.15) | qa VISUAL_REF "RESOLVED 16:20" | qa, not filed |
| No road overbridge over the railway; crossings are on the level; the only bridge over the tracks is the station footbridge | H-014, H-015, H-017; A-018; U-053 | unverified (no evidence) / removed |
| No rails along Humber, Harbour or waterfront streets beyond documented track; no invented lines or bridges; branch lines (Kurow, Ngapara) in dialogue only | A-018, A-020; C-026 | Reject / Adapt |
| All track at 1.067 m (3 ft 6 in) gauge | H-007; A-017 | verified |
| No lighthouse, stone lookout or shelter on Cape Wanbrow | H-045; A-028; C-081 | unverified (no source) |
| No ship named Oamaru | H-046; A-029; C-080 | unverified (no evidence) |
| No proper name on a sign, plaque or line unless V in HISTORY.md; otherwise a plain trade sign (DRAPER, SADDLER, GRAIN STORE). Never one name twice | HISTORY rule 1 and register; MOOD §0 rule 2; A-022 | rule |
| Only verified facts may be depicted as fact; "When in doubt, leave it out"; licence only with Gilles's approval and an L- entry | HISTORY rules 1, 3, 4 | rule |
| Residential streets: generic, unnamed houses only until T-002 photos are reviewed | MOOD 2.5 | U |
| Church bells: one generic bell before Sunday services only; no church named in a line until a 1914 source names one | MOOD 4.3; qa PENDING P-25 | U |
| Wire fences, not walls, for every rural edge; gorse hedges along roads | MOOD 3; AGENTS.md §3.1; U-056 | D (Gilles 15 Dec) |
| Macrocarpa near buildings, not as forest; no mature avenue trees on Thames Street (young planes in white guards) | MOOD 3; H-068; qa VISUAL_REF rule 7 | U / verified |
| No uniform green grass or uniform tussock; no flat blue sea | AGENTS.md §3.2; GAME_DESIGN §3; MOOD 3 | guardrail |
| No town-wide bloom, no heavy motion blur, no per-frame environment rebuilds | AGENTS.md §3.2; plans/visuals/PLAN.md Pass 1, Pass 6, Out of scope | guardrail |
| No overclean facades; grime is dust and horse traffic, "never black streaks or a sooty top-to-bottom wash" | AGENTS.md §3.2; MOOD 2.0 | guardrail / D |
| No sealed asphalt, painted road lines or lane marks. "Not 1914 in those photos: cars, bunting, cafe boards, tourist signage and the 'Woolstore' lettering; sealed asphalt roads and painted road lines" | MOOD 2.0, 2.0b; H-039 | D / verified |
| Generated mood images are never a historical source; do not copy their buildings, layout, shop names, lit clock dial or the hut's form | MOOD 2.0b | rule |
| Street life must follow the clock and calendar; no Saturday "market day"; no trains on Sunday | MOOD §0 rule 3; G-06; H-037 | rule |
| No motor hum as a background: the Ford is the loudest machine in the street | MOOD 2.1 | D |
| No Oamaru mph speed limit quoted; names of councillors, constables and defendants stay out of the game | H-022; qa PENDING P-3, P-20 | rule |
| No weapons in the kiwi grudge | A-033; C-089 | Reject |
| No photogrammetry or other engine for the town | plans/visuals/PLAN.md Out of scope | rule |
| Never raise the drawing limit; measure by kind of object first | docs/TECHNICAL.md §4.1 (C-139) | rule |

---

## Notes for the planner (observations, not facts)

- The documents place three things together at the south end of Thames Street: the stone bridge over Oamaru Creek (H-048), the low rail bridge beside it (H-016) and the level crossing at the Itchen Street corner of "lower Thames Street" (H-014). The game puts Itchen Street and the crossing north of Harbour Street and ends Thames Street at Wansbeck Street in the south, with no creek. No survey plan has been read, so the documents do not settle the true layout; T-002 question 2 and HISTORY "To check next" cover it.
- The register gives the Athenaeum as "Thames St"; in the game it and the Courthouse face Severn Street and show blank rear walls to Thames Street (C-066 Details).
- Directions the documents do give: station "north of the precinct" (A-015); Pukeuri north (H-020); Waiareka Junction south and "just inland" (H-020, MOOD 3); Totara Estate 8 km south (H-058); Weston inland (MOOD 2.7); railway yards and sea east of Thames Street, low hills north (qa VR-001).
