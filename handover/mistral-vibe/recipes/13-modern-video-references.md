# Recipe 13 — local modern videos as qualitative rendering references

**Status: TRIED for reference review and read-only rendering audit 30 Dec 2026; NO GAME CODE CHANGED.** REF-101…REF-103 and `harden/modern-video-references.json` record the sources and open reuse question. `handover/mistral-vibe/modern-video-review-2026.md` holds the observations and audit. Rendering code passes have not started.

**Goal.** Use Gilles's local walking-tour videos to discuss rendering quality without turning modern moving images into 1914 facts, measurement sources or republished media.

**Binding rules.**

1. Read STANDARDS.md, `docs/history/README.md`, `harden/README.md`, REF-101…REF-103 and `harden/modern-video-references.json` first. A folder named `free-videos` is not itself a licence.
2. Videos, extracted frames and derivative contact sheets stay out of the public repository while the rights question is open. Temporary frames go in `/tmp`, never `docs/history/`.
3. Use the videos only for qualitative light, sky, material-depth, streetscape and silhouette discussion. No size, proportion, colour value, opening, ornament, sign, slope or elevation is copied from them. Modern people, vehicles, signs and street furniture are excluded from 1914 claims.
4. Elevations and slopes come from REF-099 and measured tables, never from the vertical steep-street clip. Accepted looks are reported and shown before/after, not changed from a video without Gilles's word.

## Lines as tried

1. Confirm the local files and their exclusion: `ls -lh handover/free-videos`, `git check-ignore -v handover/free-videos/<file>.mp4`, and `git ls-files handover/free-videos` (must print nothing). Stage explicit paths only.
2. Read stream metadata without network: `/opt/homebrew/bin/ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,duration -show_entries format=duration,size -of default=noprint_wrappers=1 handover/free-videos/<file>.mp4`.
3. Extract named frames to `/tmp`, for example: `/opt/homebrew/bin/ffmpeg -loglevel error -ss 120 -i handover/free-videos/Oamaru-4K-Walking-Tour-IARGeGyID_E.mp4 -frames:v 1 -vf 'scale=1280:720' -q:v 2 -y /tmp/oamaru-local-frames/first-120.jpg`. Record every timestamp; do not imply that sampled frames are a continuous chapter map.
4. Make labelled contact sheets in `/tmp` and look at every extracted frame and sheet. Correct any thumbnail misreading from the actual frames; the REF-101 garden sequence correction in the review note is the example.
5. Write observations in `handover/mistral-vibe/modern-video-review-2026.md`, with source, date, what the reference is good for, what is modern-only and what remains unidentified. Do not embed the frames.
6. Capture the game from fixed cameras with `tools/visual/refshots.mjs`; quote its exit status and budget output. Separate proven code root causes from look preferences, and name the existing plan row (`C-119`, `C-121`, etc.) before proposing a fix.
7. Obtain an independent read-only audit for code claims. It must not edit files or treat a video as measurement evidence.
8. For any resulting code pass, stop here and start recipe 90 plus recipe 4: named domain, owning plan/MOOD zone, BEFORE captures, accepted-look check, one table, additive tests, AFTER sheets, budgets and a fresh independent reviewer. Clouds and facade-pattern variation are new scope; water and cape normals are separate slices.
9. Record sources through `entries/`, open uncertainty through `harden/`, and the slice through `changes/`. Run `.vibe/env python3 tools/ledger.py`, `.vibe/env python3 tools/build_history_sources.py --check`, `node tools/harden.mjs`, `node tools/changelog.mjs`, the named tests and `git diff --check`. Generated indexes and dashboards update only through their folds on `main`.

**Proof of this reference slice:** 34 actual frames from the three local MP4s were extracted and inspected; the independent rendering audit completed read-only; no rendering code, game table or historical finding was changed. The exact automated outputs are in `changes/C-251-modern-video-references.md`.
