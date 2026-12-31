# Otago Coastal Catchments LiDAR 1m DEM 2021 — source note (recorded 29 Dec 2026)

Source note for `plans/town-layout/PLAN.md` step 7 ("The hills at true shape") and candidate evidence for step 3b (the ground north), the creek cross-section (`PLAN_CREEK`) and `computeBaseDatumHeight` in `src/sim/terrain.ts`. REF-104 (`docs/history/ground/lidar-elevation-baseline-2026.md`) now uses this DEM through REF-094 for the **read-only audit baseline**; it is not yet a 1914 height source and no layout implementation is authorised. No 1914 finding or game table treats its raw 2021 heights as verified 1914 facts.

## What it is

- LINZ Data Service layer 109627, "Otago - Coastal Catchments LiDAR 1m DEM (2021)": https://data.linz.govt.nz/layer/109627-otago-coastal-catchments-lidar-1m-dem-2021/
- OpenTopography mirror: https://doi.org/10.5069/G9Q52MT4 (dataset OT.072022.2193.1; point cloud OTLAS.072022.2193.1).
- Related layers: DSM = layer 109628 (includes buildings and trees — not bare ground), Tile Index = layer 109629, LAS point cloud = layer d3W6kcgRFxyrrRN.
- Captured 25 June – 1 October 2021 by AAM NZ Ltd for the Otago Regional Council; data management and distribution by Toitū Te Whenua Land Information New Zealand.
- Product: DEM as tif or asc tiles in NZTM2000 (EPSG:2193), tiled into a 1:1,000 tile layout, 1 m resolution, 12,237 tiles. Pulse density at least 4.0 pulses/m². Vertical accuracy +/- 0.2 m (95 %), horizontal accuracy +/- 1.0 m (95 %). Vertical datum NZVD2016.
- The layer description names the coverage: "Milton, Catlins, Palmerston, Dunedin, Mosgiel, and Oamaru".

## Rights (word for word, read 29 Dec 2026)

From the OpenTopography dataset page (doi:10.5069/G9Q52MT4): "Released under Creative Commons CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Attribution Required for Copies: \"Copyright in this work is owned by Otago Regional Council\". Attribution Required for Derivative works: \"Copyright in the underlying dataset from which this work has been derived is owned by Otago Regional Council\"".

LDS licence record: "Creative Commons Attribution 4.0 International", cc-by 4.0, https://data.linz.govt.nz/license/attribution-4-0-international/ (full text: https://data.linz.govt.nz/services/api/v1/licenses/171/fulltext/).

Consequences: the data may be stored and derived from with attribution (docs/history/README.md rule 1 allows Creative Commons). If derived heights ever ship in the game, the attribution line is owed in the credits/README. Raw tiles are kept locally under `handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff/`, ignored and not committed to this public repository; Gilles ruled on 30 Dec 2026 (C-253): keep all 1,251 tiles local and ignored through baseline use and targeted corrections, never commit raw tiles, and reconcile the 72-versus-1,251 scope before any reduction or sharing.

## Coverage, verified 29 Dec 2026 on public endpoints

- OpenTopography's public boundary GeoJSON (Data_Catalog_Spatial_Boundaries, NZ21_OtagoCC.geojson): point-in-polygon test puts all seven Oamaru test points inside the capture boundary; Dunedin inside as a control.
- The public tile index (https://opentopography.s3.sdsc.edu/pc-bulk/NZ21_OtagoCC/NZ21_OtagoCC_TileIndex.zip, 12,324 tiles, NZTM2000): 160 tiles within 4 km of the town centre, and each test point lies in exactly one tile (480 x 720 m tiles).
- Test points (lat, lon from OpenStreetMap/Nominatim, today's map, ODbL — candidate anchor reference, not yet recorded as its own REF row) and their NZTM2000 coordinates (EPSG:2193):
  - Oamaru town: -45.0999833, 170.9697933 → x 1440267, y 5003938
  - Cape Wanbrow: -45.11345, 170.9741092 → x 1440644, y 5002450
  - Harbour / Friendly Bay: -45.1074844, 170.976495 → x 1440815, y 5003118
  - Thames Street (north end): -45.0886666, 170.9754417 → x 1440680, y 5005206
  - Itchen Street: -45.0999899, 170.9640389 → x 1439815, y 5003926
  - Ribble Street: -45.0956578, 170.9722917 → x 1440452, y 5004423
  - Oamaru Creek: -45.0985381, 170.9617599 → x 1439631, y 5004082
- Tiles covering those points (point-cloud names; the DEM follows the same 1:1,000 layout per the LDS description): town CL2_CC18_2021_1000_0943, Cape Wanbrow …_1144, harbour …_1044, Thames St north …_0744, Itchen St …_0942, Ribble St …_0843, Oamaru Creek …_0941 (all CL2_CC18_2021_1000_ prefix).

## Access, as tried 29 Dec 2026

- Open without a key: the LDS metadata API (https://data.linz.govt.nz/services/api/v1/layers/109627/), the OpenTopography dataset page, the boundary GeoJSON, the tile index zip, and the point-cloud LAZ tiles on OpenTopography S3 (https://opentopography.s3.sdsc.edu/pc-bulk/NZ21_OtagoCC/<tile>.laz, HTTP 200).
- Needs a key or account: the DEM rasters themselves. LDS export POST → 401 "Authentication credentials were not provided"; LDS query API → 403 "invalid-api-key"; LDS WMTS → 401. OpenTopography's public bulk is the point cloud only; its on-demand DEM download needs an account. Route chosen by Gilles 29 Dec 2026: he downloads the Oamaru DEM tiles in his browser (GeoTIFF, cropped to lon 170.950–170.995, lat -45.130–-45.075; NZTM2000 x 1438640–1442333, y 5000564–5006762; 72 tiles intersect that box) and drops them in the shared folder. The local working folder now contains **1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes**; that wider download is not silently treated as the 72-tile study box. Gilles's 30 Dec 2026 C-253 ruling keeps the tiles local and ignored; the two scopes must be reconciled before any reduction or sharing.
- Local tooling verified 29 Dec 2026: `.vibe/env` python3 has rasterio, pyproj and numpy (reads GeoTIFF/ASCII Grid and projects to/from NZTM2000 exactly). No LAZ reader installed (no pdal, no laspy), so the public point clouds are not directly usable here; the DEM rasters are the product to use. Caution: point-cloud min/max z in the tile index include noise outliers (values like -2715 m) and are not terrain heights.

## What it is good for, and what it is not (STANDARDS.md §1 step 2)

- Captured in 2021: it proves today's ground, not 1914's. Later cuttings, quarries, reclamation and raised footpaths must be taken out — the project's own lesson is the Star & Garter footpath, raised 0.37 m since its photograph (STANDARDS.md §2). Solve it together with the plan of March 1911 and the 1914 photographs; where they disagree by more than their margins, find out why before building.
- Good for: the large landforms and slopes (Cape Wanbrow, the rise behind the town, the fall to the sea), the creek's course and banks today, the ground north that step 3b needs, and relative heights everywhere in the cover.
- Not sufficient alone for: 1914 road levels, footpath heights, or anything built or altered since 1914.
- Vertical datum is NZVD2016; the game's datum is its own, so derived heights are stored as relative values with the datum named.
- Georeferencing gap, closed 29 Dec 2026 as its own reference REF-094 (`docs/history/streets/thames-itchen-anchor-2026.md`): `src/sim/townPlan.ts` measures plan metres from the corner of Thames and Itchen Streets (TOWN_PLACE: corner, thamesLeanDeg, northScale, southScale) and holds no real-world coordinates; the fit against OpenStreetMap centrelines puts that corner at NZTM2000 x 1440192.6, y 5003699.7 (lat -45.1021065, lon 170.9687688), scale 1.00106, rotation -17.671°, RMS 0.45 m. Sampling the DEM at the plan's places chains game place → plan metres (invert `toGame()`) → NZTM2000 (REF-094) → DEM tile. The OpenStreetMap test positions above remain candidate checks (STANDARDS.md §1 allows today's street view for what still stands), not the anchor itself.
