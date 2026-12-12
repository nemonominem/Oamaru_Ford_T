# Architectural and town-fabric accuracy: research backlog (Findings -> Applications)

Same method as the 6 Dec racing and street-life work: each thread produces sourced findings (H-, HISTORY.md, domain section), then proposed applications (A-, APPLICATIONS.md) with sized issues. Gilles decides Licence items. Research is Claude-only work (no Gemini credits): one thread per evening slice with budget, or in interactive sessions. Monica panels (SKILL.md §4.6, themes 2 and 3) can review the applications against screenshots.

Priority order (extending the map needs threads 1 and 2 first):
| # | Thread | Key questions | Main sources | Status |
|---|---|---|---|---|
| 1 | Town plan and streets | 1914 street grid and widths; which blocks were built; reclaimed land seaward of Tyne St; where Thames, Tyne, Harbour, Itchen, Wansbeck, Humber and Severn streets ran; surfaces, kerbs and channels | Historic survey plans and maps (Waitaki Museum & Archive, LINZ), Heritage NZ Oamaru Historic Area report, Te Ara | partial (H-047 to H-050, 10 Dec; left: survey plan, street angles, width H-049, surfaces) |
| 2 | Harbour | Breakwater (concrete and rubble sections), North Mole / Holmes Wharf (1907), Macandrew, Normanby, Sumpter and Cross wharves (lengths), sheds, cranes, rails on wharves, shipping in 1914 (steam vs sail), Friendly Bay | NZETC Cyclopedia (Oamaru Harbour Board), Heritage NZ Lists 4882 and 7536, NZHistory port pages, photos | partial (H-005, H-018) |
| 3 | Railway estate | Humber St station building (Troup, 1900) form and colour; goods shed and yard; footbridge; crossing keeper's hut; signals | Heritage NZ 2295, Rail Heritage Trust, Waitaki photos (1911 crossing) | partial (H-004, H-014 to H-020) |
| 4 | Civic and commercial | Thames St civic group (Opera House 1907, Courthouse 1883, Post Office 1884 + 1894 tower, Athenaeum, banks); shopfronts, verandahs on posts, sign lettering; hotels as private hotels | Heritage NZ listings, Waitaki District Plan heritage schedule, c.1918 Thames St photo (Culture Waitaki 155430) | partial (register) |
| 5 | Lighting and night | Gas lamp post and lantern design in Oamaru; lamp spacing; shop-window light; Opera House electric light | Borough council minutes, photos, gasworks records | partial (H-009, H-033) |
| 6 | Industry and edges | Flour mills and grain elevators, woollen mill, gasworks and gasometers, freezing works, limestone quarries, Cape Wanbrow (no light confirmed), Public Gardens, churches, villas | Heritage NZ, Culture Waitaki collection, Cyclopedia | todo |
| 7 | Materials, colour, weathering | Whitestone cutting and weathering, roofs (slate vs corrugated iron), chimneys and coal smoke, paint schemes | Waitaki heritage factsheets (H-031), photos | partial (H-031) |

Ideas: overlay a georeferenced 1900s-1910s town plan on a top-down game screenshot to find placement errors in one pass; keep a coverage table in APPLICATIONS.md showing which game areas rest on Adopt findings and which on Licence.

- 2026-12-06: Thread 3 task: find an exact 1914 Oamaru weekday and Saturday timetable (Oamaru Mail / North Otago Times "New Zealand Railways" notices) to confirm P-H17 and fill the train table for C-026.

## Visual-reference sprint (agreed with Gilles 2026-12-06 15:15)

Rule: Claude retrieves (WebSearch/WebFetch on DigitalNZ, NatLib/Turnbull, Papers Past, Ngā Taonga, Hocken); no model is trusted for a fact, date, URL or photo ID it did not read in a retrieved source. Output goes into the existing structure, not a separate "bible": facts -> HISTORY.md/ARCH findings (H-/P-H IDs with source links); game decisions -> APPLICATIONS.md; a new VISUAL_REF.md holds the photo/film catalogue (location, date, photographer, source link, visible details, proxy tag [Proxy: Timaru/Dunedin/Invercargill], anachronism risk).

Phases, one per slice in the research rotation (item 9), within the §6a budget:
- V1 Anachronism boundary: built-before/after-Aug-1914 table for the landmarks in the game (Thames, Tyne, Harbour, Itchen, Severn Sts; station; breakwater; Opera House 1907; post office; gardens). Check against existing H-findings (Opera House electric light; street gas lighting) before accepting any claim.
- V2 Stills 1908-1915: DigitalNZ, Turnbull (W.A. Price, F.G. Radcliffe, Muir & Moodie), Otago Witness photo supplements 1910-1914, Waitaki archive. Catalogue into VISUAL_REF.md.
- V3 Film pre-1915: Ngā Taonga catalogue entries (Dunedin, Timaru, Invercargill actualities) -> motion notes: traffic mix, pace, smoke, dress.
- V4 Text mining: Oamaru Mail / North Otago Times 1913-1914 adverts, borough council reports, tenders -> colours, signage, surfaces, lighting; Wise's 1914 directory for shop order on Thames/Tyne (if reachable).
- V5 Monica blind panel (§4.6), not for extraction: give 3-4 models the compiled anachronism table plus game screenshots and ask each, blind, for errors; every objection is checked against a primary source before it changes anything.
Claims to verify first: "Oamaru electrification around 1918 hydro" (unsourced in the sprint plan; conflicts with nothing yet but must be sourced).
