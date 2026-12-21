# Research access routes (tested 15 Dec 2026 NZ, ~09:20-10:45, from a channel thread)

Which route reaches each research site. Routes: **API** = WebFetch to a JSON API; **WebFetch** = the WebFetch tool on a page; **shell** = curl/code from the session; **cloud** = the channel's cloud browser (remote-browser tools); **Chrome** = Gilles's Chrome via Claude in Chrome; **Mac** = the 21:16 evening routine's built-in browser on his Mac.

| Site | Works | Refused, and why | Only Gilles can change |
|---|---|---|---|
| Papers Past (newspapers 1914) | **API first**: DigitalNZ API by WebFetch, no key needed, returns full OCR text. **Cloud**: search and article pages open with no bot check (15 Dec). **Mac** built-in browser (15 Dec, 14:50 NZ): search and article pages open with no bot check; full OCR text is in `#text-tab` (textContent). | WebFetch on paperspast pages: Imperva/Incapsula bot page. Shell: not on the session's network allow-list. | Nothing needed now. |
| Te Ara (teara.govt.nz) | **Cloud**: search and story pages read fine. | WebFetch: story pages come back as menus only (body not in the fetched HTML); `/en/oamaru` is a 404, use `/en/otago-places/page-1`. Shell: not on allow-list. | Nothing. |
| NZETC / Cyclopedia of NZ, Otago & Southland 1905 | **Cloud**, after one hCaptcha: nzetc.victoria.ac.nz redirects to the National Library web archive (ndhadeliver.natlib.govt.nz), whose Imperva check Gilles cleared on 15 Dec via take-control. Then pages read, e.g. `tei-Cyc04Cycl-t1-body1-d4-d3` (Corporation of Oamaru). The cookie may lapse; a new check needs a solve_captcha card each time. | WebFetch: Imperva bot page. Shell: not on allow-list. | Clearing a repeat check (card or take control). |
| Early New Zealand Books (enzb.auckland.ac.nz) | Nothing live. | Cloud: University of Auckland "Access restricted" page (the site itself refuses, not our browser). WebFetch only returns an old cached copy. Shell: not on allow-list. | Nothing useful; treat ENZB as unavailable. Use Papers Past "Books" and NZETC instead. |
| Culture Waitaki (culturewaitaki.org.nz + collection.culturewaitaki.org.nz) | **Cloud**: home and collection search (14,664 items, photos and maps) open with no bot check on 15 Dec. | Shell: not on allow-list. Earlier bot check (T-001) did not appear today. | Nothing today; if the check comes back, a solve_captcha card. |
| Monica (monica.im) | **Mac** built-in browser only (signed in as Gilles; skill `monica-research`). Untested from there today. | Cloud browser: refused, no route there. Chrome: no Chrome connected to this account on 15 Dec. WebFetch reads the public home page only (no sign-in, useless). | Connecting Claude in Chrome would add a second route. |

## Rules that follow
- **Papers Past via DigitalNZ API first**, in any session, unattended or not. Query form (WebFetch):
  `https://api.digitalnz.org/v3/records.json?text=<words>&and[year]=1914&and[primary_collection][]=Papers%20Past&fields=id,title,date,landing_url,fulltext&per_page=10`
  Cite by the article ID in `landing_url` (e.g. EP19141128.2.9). The `and[collection][]=Oamaru Mail` filter returned 0 on a test query; filter by words instead, or check the collection name in a facet query before relying on it.
- **Te Ara, NZETC, Culture Waitaki**: cloud browser. A bot check there needs `solve_captcha` (Gilles's card answer) in an attended session; unattended runs log it and move on.
- **Monica**: only the Mac evening routine (built-in browser) until Chrome is connected. Search help only, never a source.
- **Shell/curl**: refused for every research host (network allow-list). Gilles's Network access setting in Settings did not reach this session on 15 Dec (he changed it at ~09:20 NZ; all hosts still refused). Don't plan around it.

## Bot checks (Gilles, 19 Dec 2026 ~16:00 NZ: "Yes", to asking him on the card in scheduled runs)
- When Papers Past (or another research source) shows a bot check in any pass, scheduled or live, do not stop: bring the check's tab to the front and call the browser's own check tool (built-in browser: request_page_check), alone, so Gilles answers on the card. With his yes, try that one check with the check's own controls; if it passes, carry on the research. With no answer or a no, log it and move on to the next step; do not work around the check.
- First pass of this rule: 19 Dec 15:16 pass, Papers Past hCaptcha passed in the built-in browser; findings in PENDING P-11.
- The 15:16 pass opens these sites only after its plan is pushed (Gilles, 21 Dec 2026; PIPELINE rule 10): the card can wait hours for an answer.
