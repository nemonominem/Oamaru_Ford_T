# Ground heights at the plan's places, from the LiDAR DEM 2021 — derived table (made 29 Dec 2026)

Derived from REF-099 (`docs/history/ground/otago-lidar-dem-2021.md`, the DEM source) through REF-094 (`docs/history/streets/thames-itchen-anchor-2026.md`, the plan's anchor on today's map). No 1914 finding or game table treats these raw 2021 heights as verified 1914 facts. Candidate input for plan steps 3b (the ground north), 3c (the creek and railway), 6 (the harbour) and 7 (the hills at true shape) in `plans/town-layout/PLAN.md`. **Correction 30 Dec 2026:** the former “fitted OSM node” label at (0,489.6) was wrong; that row is a constructed centred comparison. REF-094's actual modern OSM node is (3.0,489.6), added below as the 65th place from REF-104. H-038's 2008 relocation means the modern-node height is not automatically the 1914 memorial-site height.

## Method

- Places: the corner of Thames and Itchen Streets, `PLAN_MEMORIAL`, every point of the 13 `PLAN_STREETS` lines, `PLAN_CREEK` and `PLAN_RAILWAY` near Thames Street (all from `src/sim/townPlan.ts`; shared endpoints appear once), plus landform points — the ground north along the Thames Street line, the rise west of town, Cape Wanbrow, the harbour shore and today's creek.
- Plan metres → NZTM2000 by the REF-094 primary transform (scale 1.00106, rotation -17.671°, corner at NZTM2000 x 1440192.6, y 5003699.7). Rows given directly in NZTM2000 (Cape Wanbrow, the harbour shore, today's creek) show "—" in the plan column.
- Heights read from the GeoTIFF tiles of LDS layer 109627 with rasterio, bilinear over the 2x2 pixels around the point. Checked: nearest-pixel sampling agrees within 0.12 m on five test points, and each tile's .tfw world file agrees with its GeoTIFF transform. The tile named per row is `DEM_CC18_2021_1000_<n>.tif`; nodata is -9999 and is marked honestly (the Friendly Bay shore point lies over water).
- Datum NZVD2016. Each tile's XML metadata states word for word: "Vertical Accuracy Specification is +/- 0.2m (95%)", "Accuracy Specification is +/- 1.0m (95%)" (horizontal), "Vertical datum is NZVD2016." The REF-094 anchor adds its own horizontal error (about 0.5 m on the fitted streets, about 3 m at unchecked points), which on a slope of grade g adds about g x that error to the height.
- "Rel. to corner" = height - 8.43 m (the corner's DEM height), because the game's datum is its own; relatives are stored with the datum named.

## Table (65 places: 64 sampled 29 Dec 2026; actual modern OSM node added 30 Dec 2026)

| Place | Plan x, y (m) | NZTM2000 x | NZTM2000 y | Height (m, NZVD2016) | Rel. to corner (m) | DEM tile |
|---|---|---|---|---|---|---|
| Corner, Thames St x Itchen St | 0, 0 | 1440192.6 | 5003699.7 | 8.43 | +0.00 | …0943 |
| Troopers Memorial (PLAN_MEMORIAL) | 0, 508 | 1440346.9 | 5004184.3 | 10.73 | +2.30 | …0943 |
| Troopers Memorial (constructed centred comparison, not an OSM node) | 0, 489.6 | 1440341.4 | 5004166.7 | 10.94 | +2.51 | …0943 |
| Troopers Memorial (REF-094 actual modern OSM node, added 30 Dec) | 3.0, 489.6 | 1440344.2 | 5004165.8 | 11.11 | +2.68 | …0943 |
| Thames Street pt 1/2 | 0, 0 | 1440192.6 | 5003699.7 | 8.43 | +0.00 | …0943 |
| Thames Street pt 2/2 | 0, 525 | 1440352.1 | 5004200.5 | 10.80 | +2.37 | …0943 |
| Itchen Street east pt 2/5 | 16, 1.2 | 1440208.2 | 5003696.0 | 8.04 | -0.39 | …0943 |
| Itchen Street east pt 3/5 | 68, 8.3 | 1440260.0 | 5003687.0 | 7.28 | -1.15 | …0943 |
| Itchen Street east pt 4/5 | 88, 9.2 | 1440279.3 | 5003681.8 | 6.99 | -1.44 | …0943 |
| Itchen Street east pt 5/5 | 111, 6.8 | 1440300.5 | 5003672.5 | 6.67 | -1.76 | …0943 |
| Itchen Street west pt 2/5 | -26, -2.4 | 1440167.1 | 5003705.3 | 9.34 | +0.91 | …0943 |
| Itchen Street west pt 3/5 | -74, 10 | 1440125.0 | 5003731.8 | 12.01 | +3.58 | …0942 |
| Itchen Street west pt 4/5 | -137, 25.2 | 1440069.6 | 5003765.4 | 14.45 | +6.02 | …0942 |
| Itchen Street west pt 5/5 | -263, 58.2 | 1439959.4 | 5003835.2 | 15.24 | +6.81 | …0942 |
| Tees Street pt 1/3 | -10.6, -2.2 | 1440181.8 | 5003700.9 | 8.78 | +0.35 | …0943 |
| Tees Street pt 2/3 | -1, -69.7 | 1440170.4 | 5003633.6 | 10.11 | +1.68 | …0943 |
| Tees Street pt 3/3 | 21.6, -241 | 1440139.9 | 5003463.3 | 13.96 | +5.53 | …1042 |
| Tyne Street pt 1/4 | 110.8, 6.8 | 1440300.3 | 5003672.5 | 6.68 | -1.75 | …0943 |
| Tyne Street pt 2/4 | 114.6, -27.8 | 1440293.4 | 5003638.4 | 6.47 | -1.96 | …0943 |
| Tyne Street pt 3/4 | 136.2, -187.8 | 1440265.4 | 5003479.2 | 5.34 | -3.09 | …1043 |
| Tyne Street pt 4/4 | 144.7, -221.3 | 1440263.4 | 5003444.7 | 5.16 | -3.27 | …1043 |
| Harbour Street pt 1/3 | 162.7, -47.7 | 1440333.3 | 5003604.8 | 5.65 | -2.78 | …0943 |
| Harbour Street pt 2/3 | 171.6, -110.9 | 1440322.6 | 5003541.8 | 5.42 | -3.01 | …0943 |
| Harbour Street pt 3/3 | 187.6, -220.2 | 1440304.6 | 5003432.7 | 5.35 | -3.08 | …1043 |
| Wharfe Street pt 1/2 | -136.6, 25.2 | 1440069.9 | 5003765.3 | 14.45 | +6.02 | …0942 |
| Wharfe Street pt 2/2 | -97.1, -259.1 | 1440021.2 | 5003482.1 | 28.24 | +19.81 | …1042 |
| Wansbeck Street pt 3/4 | 102, -231.6 | 1440219.5 | 5003447.8 | 6.72 | -1.71 | …1043 |
| Medway Street pt 1/2 | -57, 144.3 | 1440182.1 | 5003854.7 | 7.22 | -1.21 | …0943 |
| Medway Street pt 2/2 | -55, 247.3 | 1440215.3 | 5003952.3 | 7.84 | -0.59 | …0943 |
| Steward Street pt 1/2 | -20.1, 246.6 | 1440248.3 | 5003941.1 | 7.96 | -0.47 | …0943 |
| Steward Street pt 2/2 | -94.4, 248.8 | 1440178.1 | 5003965.7 | 7.86 | -0.57 | …0943 |
| Wear Street pt 1/2 | 20.1, 405.5 | 1440335.0 | 5004080.4 | 10.61 | +2.18 | …0943 |
| Wear Street pt 2/2 | 166.6, 404.1 | 1440474.3 | 5004034.5 | 10.02 | +1.59 | …0943 |
| Coquet Street pt 1/2 | 20.1, 526 | 1440371.6 | 5004195.3 | 10.80 | +2.37 | …0943 |
| Coquet Street pt 2/2 | 192, 524 | 1440534.9 | 5004141.2 | 10.19 | +1.76 | …0943 |
| Severn Street pt 1/4 | -17, 515 | 1440332.9 | 5004196.1 | 10.27 | +1.84 | …0943 |
| Severn Street pt 2/4 | -102.5, 435 | 1440227.0 | 5004145.8 | 9.39 | +0.96 | …0943 |
| Severn Street pt 3/4 | -237.8, 304 | 1440058.1 | 5004062.0 | 9.13 | +0.70 | …0942 |
| Severn Street pt 4/4 | -305, 238 | 1439974.0 | 5004019.4 | 9.31 | +0.88 | …0942 |
| Creek west pt 1 | -85, 140 | 1440154.0 | 5003859.1 | 7.32 | -1.11 | …0942 |
| Creek west pt 2 | -90, 126 | 1440145.0 | 5003847.3 | 7.11 | -1.32 | …0942 |
| Creek west pt 3 | -94, 107 | 1440135.4 | 5003830.4 | 3.71 | -4.72 | …0942 |
| Creek west pt 4 | -87, 84.5 | 1440135.3 | 5003806.8 | 2.90 | -5.53 | …0942 |
| Creek west pt 5 | -71, 66.5 | 1440145.1 | 5003784.7 | 7.71 | -0.72 | …0942 |
| Creek west pt 6 | -50, 53 | 1440161.0 | 5003765.5 | 8.15 | -0.28 | …0943 |
| Creek west pt 7 | -20.1, 42.6 | 1440186.4 | 5003746.5 | 8.42 | -0.01 | …0943 |
| Creek east pt 1 | 20.1, 61 | 1440230.3 | 5003751.8 | 3.34 | -5.09 | …0943 |
| Creek east pt 2 | 64, 61 | 1440272.2 | 5003738.5 | 4.50 | -3.93 | …0943 |
| Railway near Thames St pt 1/3 | -27, 44 | 1440180.2 | 5003749.9 | 8.30 | -0.13 | …0943 |
| Railway near Thames St pt 2/3 | 6, 39 | 1440210.2 | 5003735.1 | 8.39 | -0.04 | …0943 |
| Railway near Thames St pt 3/3 | 54, 42 | 1440256.8 | 5003723.4 | 3.62 | -4.81 | …0943 |
| Ground north, Thames St line (0,600) | 0, 600 | 1440374.9 | 5004272.0 | 10.55 | +2.12 | …0843 |
| Ground north, Thames St line (0,700) | 0, 700 | 1440405.3 | 5004367.4 | 9.84 | +1.41 | …0843 |
| Ground north, Thames St line (0,840) | 0, 840 | 1440447.8 | 5004500.9 | 9.53 | +1.10 | …0843 |
| Rise west of town, Itchen St line (-200,0) | -200, 0 | 1440001.8 | 5003760.5 | 24.66 | +16.23 | …0942 |
| Rise west of town, Itchen St line (-400,0) | -400, 0 | 1439811.0 | 5003821.3 | 39.31 | +30.88 | …0942 |
| Rise west of town, Itchen St line (-600,0) | -600, 0 | 1439620.3 | 5003882.1 | 26.40 | +17.97 | …0941 |
| Rise west of town, Itchen St line (-800,0) | -800, 0 | 1439429.5 | 5003942.8 | 30.34 | +21.91 | …0941 |
| Rise west of town, at y=300 (-400,300) | -400, 300 | 1439902.2 | 5004107.4 | 9.95 | +1.52 | …0942 |
| Rise west of town, at y=300 (-600,300) | -600, 300 | 1439711.4 | 5004168.2 | 10.24 | +1.81 | …0942 |
| Cape Wanbrow (OSM point) | — | 1440644.3 | 5002450.1 | 105.15 | +96.72 | …1144 |
| Cape Wanbrow, 150 m north | — | 1440644.3 | 5002600.1 | 79.57 | +71.14 | …1144 |
| Cape Wanbrow, 150 m seaward east | — | 1440794.3 | 5002450.1 | 109.97 | +101.54 | …1144 |
| Harbour / Friendly Bay shore (over water: no data) | — | 1440815.4 | 5003117.6 | no data | — | …1044 |
| Oamaru Creek, today (OSM point) | — | 1439631.2 | 5004082.3 | 8.04 | -0.39 | …0941 |

Tile names are abbreviated: `…0943` = `DEM_CC18_2021_1000_0943.tif`, and so on. The tiles match the point-cloud tile index checked in REF-099 (town …0943, cape …1144, harbour …1044), which is an independent confirmation that the right tiles were read.

## What it shows (first read, 29 Dec 2026)

- The town slopes down to the east and the sea: corner 8.43 m, Itchen Street east end 6.67 m, Tyne and Harbour Streets' south ends 5.16-5.35 m.
- It rises west and south: Itchen Street west end 15.24 m, Tees Street south end 13.96 m, Wharfe Street south end 28.24 m, and 39.31 m at 400 m due west of the corner (the ground at y=300 west is low, 9.95-10.24 m: the creek valley runs west-north-west).
- Thames Street climbs gently north: 8.43 m at the corner to 10.80 m at Coquet Street; the PLAN, constructed-centred and actual-modern-node memorial comparisons are 10.73 m, 10.94 m and 11.11 m respectively. The modern node is not automatically the 1914 site because H-038 records a 2008 move.
- The creek runs in a channel: `PLAN_CREEK` west dips to 2.90 m, east to 3.34 m; the railway's point east of Thames Street (54, 42) lies in the same low ground at 3.62 m.
- The ground north of the memorial stays near level: 10.55 m at y 600, 9.53 m at y 840 (step 3b).
- Cape Wanbrow stands 79.57-109.97 m (step 7).

## Cautions (STANDARDS.md section 1, step 2)

- Captured in 2021: today's bare ground, not 1914's. Later cuttings, quarries, reclamation and raised footpaths must be taken out before building — the project's own lesson is the Star & Garter footpath, raised 0.37 m since its photograph (STANDARDS.md section 2). Where the plan, the 1914 photographs and this table disagree beyond their margins, find out why first.
- A DEM is bare earth: buildings and trees are removed, but walls, embankments and fill that remain today are in it.
- Heights are quoted to 0.01 m for arithmetic only; the honest margin is +/- 0.2 m vertical (95 %) plus slope x horizontal error (+/- 1.0 m (95 %) for the DEM, plus the anchor's own error).

## Rights

- Derived from the CC BY 4.0 DEM of REF-099 (LDS layer 109627; doi:10.5069/G9Q52MT4). Attribution owed for derivative works, word for word: "Copyright in the underlying dataset from which this work has been derived is owned by Otago Regional Council". If these heights ever ship in the game, that line is owed in the credits/README.
- Positions through REF-094 (OpenStreetMap centrelines, (c) OpenStreetMap contributors, ODbL; no OSM geometry republished).
- Table made for the game, 29 Dec 2026; actual-node row added and centred-row label corrected 30 Dec 2026 through REF-104. The raw tiles (1,251 GeoTIFFs / 3,754 files / 899,885,525 bytes) are not committed to this repository; they sit locally under `handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff`, ignored under Gilles's 30 Dec 2026 C-253 ruling: keep all 1,251 local and ignored through baseline use and targeted corrections, never commit raw tiles, and reconcile the 72-versus-1,251 scope before any reduction or sharing.
