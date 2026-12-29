# Manual modern-street snapshot targets — plan-derived, 30 Dec 2026

Made for the game from `PLAN_STREETS` (H-163) and the REF-094 anchor only. **No Google Maps Content, Street View imagery or Street View metadata is read or republished by the generator.** Manual captures remain local project files under the open acceptance in `harden/modern-street-snapshots.json`; modern observations and named guesses for 1914 are not verified historical facts.

## Method and accuracy

Plan metres become NZTM2000 through REF-094 (scale 1.00106, rotation -17.671 degrees, corner 1440192.6, 5003699.7), then WGS84 through pyproj EPSG:2193 to EPSG:4326. Headings are true bearings from the requested plan point to the look-toward point, computed with pyproj Geod. Digits are for reproducibility, not accuracy: REF-094 is good to about 0.5 m on fitted streets and about 3 m at unchecked points. An interactive pegman may snap elsewhere; the capturer rotates to the named street and records the actual place, imagery date and copyright shown by the browser.

Regenerate with `.vibe/env python3 tools/measure/snapshot_targets.py --write docs/history/streets/modern-snapshot-targets-2026.md`; check this file with `.vibe/env python3 tools/measure/snapshot_targets.py --check docs/history/streets/modern-snapshot-targets-2026.md`.

## Plan connections checked (H-177; plan-table geometry only)

- Tees Street starts 1.22 m from Itchen Street west; its projection is plan (-10.71, -0.99).
- Itchen Street east ends 0.20 m from Tyne Street's start (endpoints 111.00, 6.80 and 110.80, 6.80).
- Wharfe Street meets Itchen Street west at plan (-136.59, 25.10) and Wansbeck Street at its shared vertex (-97.10, -259.10).
- Tyne Street's south end is 4.57 m from Wansbeck Street by segmented sampling: Tyne point (144.70, -221.30), nearest Wansbeck point (145.30, -225.83). No exact junction is asserted.
- Harbour Street has 0 proper polyline intersections with Tees or Tyne in the table; it is treated as roughly parallel, not as crossing them.
- Tees/Wansbeck (21.60, -241.00), Harbour/Wansbeck (187.60, -220.20) and Wharfe/Wansbeck (-97.10, -259.10) are shared vertices in the table. Real-world and 1914 connections remain unverified.

## Core width pairs — 16 manual views

| View ID | Place | Requested plan x, y | Requested WGS84 lat, lon | Look toward plan x, y | True heading |
|---|---|---|---|---|---:|
| `thames-ref-north` | Thames Street reference, north | 0.00, 200.00 | -45.100404419, 170.969601914 | 0.00, 260.00 | 19.1° |
| `thames-ref-south` | Thames Street reference, south | 0.00, 200.00 | -45.100404419, 170.969601914 | 0.00, 140.00 | 199.1° |
| `itchen-east-west` | Itchen Street east, west along the street | 90.00, 9.00 | -45.102295647, 170.969888264 | 16.00, 1.20 | 283.1° |
| `itchen-east-east` | Itchen Street east, east along the street | 90.00, 9.00 | -45.102295647, 170.969888264 | 111.00, 6.80 | 115.1° |
| `itchen-west-west` | Itchen Street west, west along the street | -74.00, 10.00 | -45.101803461, 170.967921317 | -137.00, 25.20 | 302.7° |
| `itchen-west-east` | Itchen Street west, east along the street | -74.00, 10.00 | -45.101803461, 170.967921317 | -26.00, -2.40 | 123.6° |
| `tees-south` | Tees Street, south | -1.00, -69.70 | -45.102697167, 170.968466797 | 21.60, -241.00 | 191.6° |
| `tees-north` | Tees Street, north | -1.00, -69.70 | -45.102697167, 170.968466797 | -10.60, -2.20 | 11.0° |
| `tyne-south` | Tyne Street north segment, south | 114.60, -27.80 | -45.102681439, 170.970030693 | 136.20, -187.80 | 191.4° |
| `tyne-north` | Tyne Street north segment, north | 114.60, -27.80 | -45.102681439, 170.970030693 | 110.80, 6.80 | 12.8° |
| `harbour-south` | Harbour Street, south | 171.60, -110.90 | -45.103556892, 170.970369746 | 187.60, -220.20 | 190.8° |
| `harbour-north` | Harbour Street, north | 171.60, -110.90 | -45.103556892, 170.970369746 | 162.70, -47.70 | 11.1° |
| `wharfe-south` | Wharfe Street, south | -117.05, -116.95 | -45.102757085, 170.966875212 | -97.10, -259.10 | 191.1° |
| `wharfe-north` | Wharfe Street, north | -117.05, -116.95 | -45.102757085, 170.966875212 | -136.60, 25.20 | 11.3° |
| `wansbeck-east` | Wansbeck Street, east | 102.00, -231.60 | -45.104379037, 170.969030559 | 187.60, -220.20 | 101.5° |
| `wansbeck-west` | Wansbeck Street, west | 102.00, -231.60 | -45.104379037, 170.969030559 | 21.60, -241.00 | 282.4° |

## Junction and cross-street pairs — 16 manual views

| View ID | Place | Requested plan x, y | Requested WGS84 lat, lon | Look toward plan x, y | True heading |
|---|---|---|---|---|---:|
| `thames-itchen-corner-west` | Thames/Itchen, west back to the corner | 15.00, 1.10 | -45.102141704, 170.968953939 | 0.00, 0.00 | 284.9° |
| `thames-itchen-thames-north` | Thames/Itchen, north along Thames | 15.00, 1.10 | -45.102141704, 170.968953939 | 0.00, 200.00 | 14.8° |
| `itchen-tees-tees-south` | Itchen/Tees, south along Tees | -10.71, -0.99 | -45.102083669, 170.968636228 | -1.00, -69.70 | 191.1° |
| `itchen-tees-itchen-east` | Itchen/Tees, east back toward Thames | -10.71, -0.99 | -45.102083669, 170.968636228 | 0.00, 0.00 | 103.8° |
| `itchen-tyne-tyne-south` | Itchen/Tyne, south along Tyne | 110.90, 6.80 | -45.102376010, 170.970130302 | 114.60, -27.80 | 193.0° |
| `itchen-tyne-itchen-west` | Itchen/Tyne, west along Itchen | 110.90, 6.80 | -45.102376010, 170.970130302 | 68.00, 8.30 | 291.1° |
| `itchen-wharfe-wharfe-south` | Itchen/Wharfe, south along Wharfe | -136.59, 25.10 | -45.101490329, 170.967231943 | -117.05, -116.95 | 191.3° |
| `itchen-wharfe-itchen-east` | Itchen/Wharfe, east along Itchen | -136.59, 25.10 | -45.101490329, 170.967231943 | -74.00, 10.00 | 122.7° |
| `tees-wansbeck-tees-north` | Tees/Wansbeck, north along Tees | 21.60, -241.00 | -45.104221928, 170.968025051 | -1.00, -69.70 | 11.6° |
| `tees-wansbeck-wansbeck-east` | Tees/Wansbeck, east along Wansbeck | 21.60, -241.00 | -45.104221928, 170.968025051 | 102.00, -231.60 | 102.4° |
| `tyne-wansbeck-gap` | Tyne/Wansbeck, across the measured gap | 144.70, -221.30 | -45.104417293, 170.969586685 | 145.30, -225.83 | 191.6° |
| `tyne-wansbeck-tyne-north` | Tyne/Wansbeck, north along Tyne | 144.70, -221.30 | -45.104417293, 170.969586685 | 136.20, -187.80 | 4.9° |
| `harbour-wansbeck-harbour-north` | Harbour/Wansbeck, north along Harbour | 187.60, -220.20 | -45.104534448, 170.970106903 | 171.60, -110.90 | 10.8° |
| `harbour-wansbeck-wansbeck-west` | Harbour/Wansbeck, west along Wansbeck | 187.60, -220.20 | -45.104534448, 170.970106903 | 102.00, -231.60 | 281.5° |
| `wharfe-wansbeck-wharfe-north` | Wharfe/Wansbeck, north along Wharfe | -97.10, -259.10 | -45.104025900, 170.966522977 | -136.60, 25.20 | 11.2° |
| `wharfe-wansbeck-wansbeck-east` | Wharfe/Wansbeck, east along Wansbeck | -97.10, -259.10 | -45.104025900, 170.966522977 | 21.60, -241.00 | 100.4° |

## Capture rule

Capture interactively, one view at a time, with both kerbs and both footpaths in the foreground where present. Save each image and a sidecar naming the view ID, actual place and direction, browser-shown imagery date and copyright, and any obstruction. Inspect every frame before measuring; mark partial or rejected frames and replace them. Do not use bulk API downloads or promote modern measurements to verified 1914 facts.
