# Modern video reference review — 30 Dec 2026

**Status: reference review and read-only rendering audit tried; no game code changed.** Sources are REF-101, REF-102 and REF-103. The acceptance and unresolved reuse question are in `harden/modern-video-references.json`. Follow `recipes/13-modern-video-references.md` before using these files again.

## Binding limits

- The three MP4s are local files under `handover/free-videos/`, which `.gitignore` excludes. No licence note was found beside them or in the fetched YouTube metadata. Neither a video nor a frame/contact sheet made from one is a commit candidate.
- They are **modern qualitative rendering references only**. No dimension, proportion, opening, ornament, sign, colour value, slope or elevation is copied from them into the game. They are not evidence of the 1914 town.
- Modern cars, people, asphalt markings, traffic signs, contemporary shop signs, phone boxes, bins and tour props are excluded from 1914 claims. Exact landmark identification needs an independent source.
- Temporary frames stay in `/tmp`. A future sheet for Gilles must not republish them while the rights question is open.

## Files inspected

| REF | Local file | Stream | Source |
|---|---|---|---|
| REF-101 | `Oamaru-4K-Walking-Tour-IARGeGyID_E.mp4` | 3840×2160, 30 fps, 866.993 s, 1,664,617,825 bytes | Walk n Roll, https://www.youtube.com/watch?v=IARGeGyID_E; published 24 Feb 2022; description says filmed 28 Nov 2021 from 3 PM |
| REF-102 | `Oamaru-Walking-Tour-pYUau0v69eE.mp4` | 1920×1080, 30 fps, 437.154 s, 167,101,758 bytes | Farrukh Ali Shah, https://www.youtube.com/watch?v=pYUau0v69eE; published 6 Dec 2026 |
| REF-103 | `Steep-street-in-Oamaru-k6pgE_HQ-QI.mp4` | 1080×1920 vertical, 30 fps, 15.514 s, 5,364,099 bytes | 6and7, https://www.youtube.com/watch?v=k6pgE_HQ-QI; published 16 Feb 2025; description empty |

`ffprobe` read the local streams. YouTube oEmbed/watch metadata is in `/tmp/oamaru-video-oembed.json`, `/tmp/oamaru-video-2-oembed.json`, `/tmp/oamaru-video-3-oembed.json` and the corresponding HTML files.

## Frames actually inspected

ffmpeg extracted 34 frames to `/tmp/oamaru-local-frames/`:

- REF-101 at 0, 30, 60, 90, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780 and 840 seconds.
- REF-102 at 0, 45, 90, 135, 180, 225, 270, 315, 360, 405 and 430 seconds.
- REF-103 at 0, 3, 6, 9, 12 and 15 seconds.

The labelled sheets `first-sheet-1.png`, `first-sheet-2.png`, `second-sheet-1.png`, `second-sheet-2.png` and `third-sheet-1.png` were looked at. Earlier YouTube storyboards were also inspected, but their low resolution caused one route misreading; the actual frames below supersede it.

## REF-101 — what the full frames show

- 00:00: Welcome to Victorian Oamaru sign and dense roadside trees.
- 00:30–01:30: tree-lined approach, church spire, a modern restaurant building, a pergola/park edge and a distant tower.
- 02:00: a landscaped public-garden stone gate with a classical building beyond. The earlier storyboard note's “rail-side/classical civic-building area” was a misreading and is withdrawn.
- 03:00–06:00: modern pub restaurant, commercial intersections, classical portico/balustrade close-ups, red phone box and palms.
- 07:00–09:00: memorial/commercial fronts, a modern dairy, parked cars and ornate stone commercial buildings.
- 10:00–13:00: ornate corner fronts, red roofs and bunting; long Whitestone rows with deep arched openings, red and green joinery, barrels, wall lanterns and a cobbled street.
- 14:00: modern brewery truck, houses on the hill and end matter.

Qualitative targets: saturated blue sky with scattered cumulus; warm sunlit limestone and cooler readable shade; crisp directional shadows; deep reveals; varied parapets and rooflines; irregular deep-green vegetation. These are looks to discuss, not numerical specifications.

## REF-102 — what the full frames show

The 1080p frames confirm large rusticated arch stones, fine ashlar courses, deep green cart doors, red window and door joinery, deep reveals, projecting cornices, ornate parapets, weathered plinths, benches, barrels and red roofs. Sunlit faces are warm cream/yellow; shaded faces remain cooler grey with detail. Some frames contain motion blur, lens flare or wide-angle distortion; those are capture artefacts, not targets.

Modern painted signs, including a modern coughs-and-colds sign, people, cars, asphalt and road markings are not 1914 evidence. No front is to be re-composed from these frames.

## REF-103 — the short steep street

The six frames show a long straight steep street rising toward houses on a ridge, mature trees, classical stone fronts at the bottom, a clear deep-blue sky with small cumulus and strong directional shadows. The vertical phone framing exaggerates the apparent grade. It is useful only as a qualitative ridge-silhouette, street-grade and light reference beside the held LiDAR DEM (REF-099) and existing sourced tables. It supplies no slope, elevation, distance or building size.

## Current game comparison

Fixed captures were made with:

```sh
npm run build
npx vite preview --port 4173 --strictPort   # background process
REFSHOTS_ONLY=thames-n-1300,harbour-1700,harbour-w-1400 REFSHOTS_SIZE=1280x800 REFSHOTS_OUT=/tmp/oamaru-current-refshots node tools/visual/refshots.mjs
```

The build passed. The images are in `/tmp/oamaru-current-refshots/`. The capture command exited 1 on an **existing** draw-budget comparison: `harbour-1700` changed 103 pixels with `worstBlock` 21 against the limit 20 at 1280×800. No code had been edited for this audit. `thames-n-1300` reported changed 193, share 0.0001884765625 and worstBlock 19; its run-in reached worstBlock 20 at 39 m, exactly at the limit.

Visible gaps against the qualitative references:

- the game sky is a pale clear gradient with no cloud structure;
- street light is lower-contrast and more washed out than the videos;
- long facades read repetitive and flat at distance;
- harbour water in `harbour-1700` is almost white in the captured view;
- the distant cape/hill at the right of that view is visibly faceted.

The videos do not choose the 1914 road surface, stone colour, sea colour or any size.

## Independent read-only rendering audit

Child `render-audit-c251` (explore config) inspected the code and captures without editing. Its findings, to be verified again before any code slice:

1. **Light/sky:** `src/sim/outdoorSky.ts` has a gradient and sun/moon terms but no cloud term. `OamaruViewport.tsx` still uses ACESFilmic, high pale hemisphere fill and horizon-coloured fog; two sun models coexist. `src/sim/render/lightingTable.ts` says the C-119 sky/hemisphere/fog/exposure columns are not done. `plans/visuals/OVERHAUL.md` prescribes Neutral tone mapping and records Gilles's accepted 16 Dec spike rig. Clouds are new scope, not part of C-119 as written.
2. **Water:** `src/sim/waterSurface.ts` mixes Fresnel toward the pale horizon and then applies its own below-quay fog multiplier toward the same colour. This is the C-121 defect already named in OVERHAUL.md. Change water only first; do not casually alter the global injection in `heightFog.ts`.
3. **Cape/hill:** `src/sim/harbourModel.ts` uses flat face normals for rock/gravel, smoothed normals only for scrub, per-face brightness jitter and large quads. The smallest possible fix is smoother rock normals and less shade jitter without moving the sourced `CAPE_FOOT` outline. Check `harden/harbour-of-1914.json` first.
4. **Facades:** many Harbour Street fronts are guessed patterns and `DRAW_RULES.frontFineToM = 85` selects plainer far shapes. The 30 Dec 2026 capture on this branch (command above) reported 1316 draw calls for `harbour-w-1400`; the committed `tools/visual/budget-baseline.json` records 1284 measured 28 Dec (commit 7936008, confirmed by `git blame`). Both exceed OVERHAUL.md's 900 desktop ceiling, so no geometry may be added without joining/instancing and a budget proof.

## Safe order from here

1. Keep this reference slice documentation-only; record REF-101…REF-103 and the open rights question.
2. Separately fix proven defects already named by existing plans (water wash-out; cape normals), each with BEFORE/AFTER fixed cameras and its own change ID.
3. Propose the C-119 light migration from the **already accepted** spike rig, not new values picked from videos. Show every accepted look again before changing it.
4. Treat clouds and facade-pattern variation as new scope requiring a plan/MOOD entry and Gilles's eye.
5. Every code pass follows recipe 90 and CHECKER.md, with an independent reviewer before it is called done.
