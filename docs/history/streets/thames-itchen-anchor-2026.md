# The 1911 town plan's anchor on today's map — fit note (recorded 29 Dec 2026)

Reference for `src/sim/townPlan.ts` (`PLAN_STREETS`, `TOWN_PLACE`): where the plan's true metres sit on the earth. It closes the georeferencing gap named in REF-093 (`docs/history/ground/otago-lidar-dem-2021.md`): sampling the LiDAR DEM at the plan's places needs the real NZTM2000 position of the plan's corner plus its real scale and orientation. No finding rests on it yet; no game table reads it yet.

## What was fitted

- Source A: the plan's street middle lines, `PLAN_STREETS` in `src/sim/townPlan.ts` — 13 lines in true plan metres from the corner of Thames and Itchen Streets (the layout finding H-163, measured 28 Dec 2026 on today's map and the insurers' sheets of March 1911).
- Source B: today's street centrelines from OpenStreetMap, read through the Overpass API (overpass-api.de) on 29 Dec 2026: every way named Thames, Itchen, Tees, Tyne, Harbour, Wharfe, Wansbeck, Medway, Steward, Wear, Coquet or Severn Street inside lon 170.950–170.995, lat -45.130–-45.075 (161 ways), projected to NZTM2000 (EPSG:2193) with pyproj. No OSM geometry is stored in this repository; only the fitted numbers are.
- Method: iterative closest point under a similarity transform (scale + rotation + translation, no reflection; Umeyama least squares). Plan lines sampled every 10 m; each sample matched to the nearest point on its own street's OSM segments; matches further than 80 m rejected; iterated to convergence. Two fits: the primary excludes Thames Street, the secondary includes it.

## Results (29 Dec 2026)

- Primary (11 streets, 251 samples): scale 1.00106, rotation -17.671°, RMS residual 0.45 m, max 3.25 m. Per-street RMS: Wharfe 0.07, Coquet 0.14, Harbour 0.21, Tyne 0.21, Medway 0.21, Tees 0.25, Severn 0.27, Steward 0.29, Wear 0.29, Itchen 0.32, Wansbeck 1.15 m.
- Secondary (12 streets with Thames, 304 samples): scale 0.99692, rotation -17.114°, RMS 2.34 m, max 8.23 m. Thames Street is left out of the primary because OSM maps the 40.2 m wide street as several parallel carriageways (ways offset 8 to 17 m from the fitted centreline within the plan's extent, drifting to 47 m further north where the real street bends), which biases nearest-point matching.
- The two fits agree: corners within 1.4 m, scale within 0.5 %, rotation within 0.6°.

## The anchor (primary fit)

- The corner of Thames and Itchen Streets, plan (0,0), sits at NZTM2000 x 1440192.6, y 5003699.7 = lat -45.1021065, lon 170.9687688 (EPSG:4326). It lies 0.6 m from the nearest Itchen Street centreline and 6.9 m from the nearest Thames Street way, midway between that street's parallel carriageways — the centreline intersection.
- Transform, plan metres (x to the sea side, y up Thames Street) to NZTM2000: real = 1.00106 · R(-17.671°) · plan + (1440192.6, 5003699.7), R the plain rotation matrix. Inverse: plan = R(+17.671°) · (real - corner) / 1.00106.
- In true bearings (pyproj Geod, WGS84): the plan's y axis (up Thames Street) runs 19.11° east of north; its x axis (sea side) runs 109.11°, east-southeast toward the harbour. (NZTM grid bearing 17.67°; the difference is the ~1.4° meridian convergence at Oamaru.) Plan metres are true metres to 0.1 %: 508 plan metres measure 508.6 m on the ground.

## Checks against points not used in the fit

- 12 of the 13 plan street lines end within 0.7 m of their named OSM street at both ends (worst 0.69 m). Thames Street's own line ends 6.9 m and 3.0 m from the nearest OSM way — expected, since OSM maps it as parallel carriageways offset from the centreline.
- OSM node "Oamaru South African War memorial" (the Troopers Memorial, node 2135671148, lat -45.0979482, lon 170.9708435) lands at plan (x 3.0, y 489.6), 490.1 m from the corner; OSM node "World War One Memorial" (node 4655137192, lat -45.1011616, lon 170.9692087) lands at plan (x -1.7, y 110.4). Both stand within 3 m of the plan's Thames Street centreline (x = 0). Each was computed twice — through the NZTM transform and independently through geodesic distance and azimuth from the corner — with identical results.
- Discrepancy to settle before building on the plan's north end: H-163 says Thames Street "runs 508 m north to the memorial"; the fit puts the OSM memorial node 490.1 m from the corner (plan y 489.6). The real street bends north of the memorial, so 508 m may be road distance along the bend, or measured to the island's edge rather than the statue. Re-measure on the map before steps 3a-2/3f build the north end.

## Accuracy and use

- Good to about 0.5 m on the fitted streets (RMS 0.45 m; endpoints sub-metre on 12 of 13 lines), about 3 m at points not used in the fit; scale true to 0.1 %; rotation good to about 0.5°. This sharpens H-163's "good to about 3 m".
- Use: chain a game place → plan metres (invert `toGame()` with the part's scale) → NZTM2000 (this transform) → sample the DEM of REF-093. DEM heights are NZVD2016; store derived heights as relative values with the datum named.
- Caution: today's centrelines, not 1914's. Streets that still stand may have moved since (widenings; the Thames Street tree rows planted from 27 June 1914, H-068/H-091). Where the plan and today disagree beyond these margins, find out why before building (STANDARDS.md §1).

## Rights

- Fitted numbers made for the game, 29 Dec 2026. OpenStreetMap data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright), read through the Overpass API on 29 Dec 2026; no OSM geometry is republished here, only derived coordinates and residuals. The plan itself is H-163, measured on Overture Maps release 2026-12-16.0 (© OpenStreetMap contributors, ODbL). The method above is enough to redo the fit; the session script can be committed under `tools/measure/` on request.
