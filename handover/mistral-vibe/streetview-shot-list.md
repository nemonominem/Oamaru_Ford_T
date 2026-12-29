# Manual Street View snapshot list — accepted method, awaiting captures

**Status: method accepted by Gilles 30 Dec 2026; no manual capture yet.** Use `handover/mistral-vibe/recipes/12-modern-street-evidence.md` for the binding rights and review rules. The full coordinates, plan points and true headings are generated in **REF-100**, `docs/history/streets/modern-snapshot-targets-2026.md`; this list deliberately does not duplicate them.

**Do not use bulk API downloads.** The earlier 37-image API batch (38 image loads) in `handover/photos/streetview-api-2026-12-30/` is excluded from measurement and commit candidates pending Gilles's separate retention or deletion instruction. The whole local `handover/photos/` directory is ignored by `.gitignore`, so neither the images nor their derivative contact sheets can be swept into a commit by `git add -A`. Its corner assumptions and visual reviews are not sources for this list.

## Capture order

1. **Core width pairs, 16 views:** `thames-ref-north`, `thames-ref-south`; `itchen-east-west`, `itchen-east-east`; `itchen-west-west`, `itchen-west-east`; `tees-south`, `tees-north`; `tyne-south`, `tyne-north`; `harbour-south`, `harbour-north`; `wharfe-south`, `wharfe-north`; `wansbeck-east`, `wansbeck-west`.
2. **Junction and cross-street pairs, 16 views:** `thames-itchen-corner-west`, `thames-itchen-thames-north`; `itchen-tees-tees-south`, `itchen-tees-itchen-east`; `itchen-tyne-tyne-south`, `itchen-tyne-itchen-west`; `itchen-wharfe-wharfe-south`, `itchen-wharfe-itchen-east`; `tees-wansbeck-tees-north`, `tees-wansbeck-wansbeck-east`; `tyne-wansbeck-gap`, `tyne-wansbeck-tyne-north`; `harbour-wansbeck-harbour-north`, `harbour-wansbeck-wansbeck-west`; `wharfe-wansbeck-wharfe-north`, `wharfe-wansbeck-wansbeck-east`.

For each view, open its requested WGS84 coordinates from REF-100 in interactive Google Maps, drop the pegman and rotate to the listed true heading and named street. Frame both kerbs and both footpaths where present. Save the image and its sidecar under local `handover/photos/manual-street-YYYY-MM-DD/`, recording the actual place, direction, browser-shown imagery date and copyright, obstructions and review status. Inspect every frame before measuring; replace partial or rejected views rather than measuring around them.

The corrected topology is part of the method: Harbour Street is roughly parallel to Tees and Tyne, Wharfe meets Itchen west and Wansbeck, Tees starts 1.22 m from Itchen west, and Tyne ends 4.57 m from Wansbeck in the plan table. Do not revive the superseded corners from the old API shot list. Real-world and 1914 connections remain unverified until the manual frames and written sources are inspected.
