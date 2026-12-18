# Oamaru, 1914 — Ford Model T Driving Simulation

**Version:** `v1.9.4` · **Authors:** Gilles DEMANEUF & AIStudio

A 3D WebGL driving simulation of a **1914 Ford Model T Touring** navigating the Victorian Whitestone streets, harbour, and Cape Wanbrow hills of Oamaru, New Zealand—built with **React 19, TypeScript, Vite, Tailwind CSS v4, and Three.js**.

---

## Key Features
- **Authentic Model T Physics**: Switch between accessible **Simple** and **Authentic 1914** planetary transmission (`Shift` Low, `X` Reverse, `S` Brake, `Space` Park/Neutral/High lever), hand throttle, spark advance (`Q/E`) with hand-crank kickback, and thermosyphon radiator boiling.
- **Pre-Race Exploration vs. Race Competition**: **Pre-Race** leaves side-street blockades half-built for open town roaming and nocturnal Kiwi encounters; **Race** seals the circuit, allows only Baa-bara the Merino Sheep aboard, and triggers late-race pack pressure alongside the **North Otago Brewery** export dray dropping loose oak casks.
- **Lively 1914 Oamaru Precinct**: 30+ Whitestone buildings (reflecting dry no-licence 1914 Oamaru with soot-streaked weathering, peeling paint, and generic period handbills), open shopfronts, raised-sash windows, Sumpter Wharf harbour water, Cape Wanbrow ridge, horse drays, touring cars, a 3 ft 6 in (`1.067 m`) NZR harbour steam siding, cyclists, townsfolk, animals, flickering municipal gas streetlamps, telegraph poles, and a Highland bagpiper.
- **Guided Tour, Passengers & Errands**: Mechanic Arthur's 6-step cockpit lesson, 5 passengers (including Baa-bara with expressive bleat audio and film-style bottom subtitles), 4 multi-stop chauffeur errands, and 21 clickable heritage building plaques.
- **Dynamic Otago Seasons & Cinematography**: Southern Hemisphere daylight/temperature (`45.1°S`), 5 weather modes + `Auto`, `Day / Dusk / Night / Cycle` presets, camera views (`1–4`), named `Photo Mode`, `Quality` (`Fun` / `Realistic` in Settings), Minimal HUD toggle (`U`), archival 1914 postcard snapshots (`F2`), `Hold R (1s)` safe reset, and independent-angle WebM video recording.
- **Desktop & Mobile Ready**: Four-layer UI (`InstrumentPill`, `LiveHandsStrip` / auto-detected `MobileTouchControls`, single `CaptionLine` + `ObjectiveChip`, and tabbed pausing `WorkshopSheet` via `Esc` / `Pause`).

---

## Quick Start

```bash
npm install
npm run dev     # Starts dev server on http://localhost:3000
npm run lint    # Runs TypeScript typechecking (tsc --noEmit)
npm run build   # Builds production bundle into dist/
```

---

## Documentation Organisation (`.md` Files)

Every Markdown file in this repository has one dedicated job so humans and coding LLMs always know where to look and what to keep in sync:

### Entry & Contributor Workflow
- **[`README.md`](./README.md)** *(this file)* — High-level overview, quick-start commands, and map of the entire documentation suite.
- **[`AGENTS.md`](./AGENTS.md)** & **[`CLAUDE.md`](./CLAUDE.md)** — Default onboarding guide for LLMs and coding agents (`CLAUDE.md` points straight to `AGENTS.md`): codebase map, non-negotiable engineering/visual guardrails, and doc sync rules.
- **[`ISSUES.md`](./ISSUES.md)** — Shared bug and historical-accuracy ledger (`U-`, `C-`, `G-` entries).
- **[`HISTORY.md`](./HISTORY.md)** — Historical-accuracy register for 1914 Oamaru (outranks design/touch docs on questions of fact).
- **[`QA.md`](./QA.md)** — Low-token browser QA playbook: how to run reusable Playwright **contact-sheet** passes (4–6 views stitched into one PNG), `window.__oamaruQa` spatial/audio/speech telemetry, regression checklist, and cleanup rules.

### Game Design, Story & Characters
- **[`GAME_DESIGN.md`](./GAME_DESIGN.md)** — **Executed** game design: 1914 Oamaru setting, core driving mechanics, tone/humour, and **Cinematography & Scene Direction** guardrails.
- **[`TOUCHES.md`](./TOUCHES.md)** — Granular script, slapstick, wildlife, mechanical, race-tension, and cinematography touches (e.g., Bagpiper cut-off, nocturnal Kiwi grudge, Baa-bara film subtitles, Pre-Race partial blockades, Brewery Van barrels) so signature details are never accidentally reverted.
- **[`PERSONALITIES.md`](./PERSONALITIES.md)** — Character profiles, speaking styles, and voice rules for all 5 passengers and key town figures.

### Technical, Visual & Platform Specs
- **[`docs/TECHNICAL.md`](./docs/TECHNICAL.md)** — Technical paper: engine decision, layers and single data sources, simulation and collisions, rendering pipelines, verification stages, open proofs of concept and structural debts.
- **[`plans/visuals/PLAN.md`](./plans/visuals/PLAN.md)** — Ordered Three.js shader/rendering pass architecture and strict visual boundaries (e.g., restrained outdoor light, no town-wide bloom).
- **[`PLATFORM.md`](./PLATFORM.md)** — Desktop keyboard shortcuts, mobile touch controls, and hardware vs. software-GL compatibility matrix.

### History & Roadmap
- **[`FIXES_AUDIT.md`](./FIXES_AUDIT.md)** — Chronological version history (`v1.0.0` → `v1.9.4`) and verified regression fix log (kept in sync with `package.json` and `StartShieldModal.tsx`).
- **[`IDEAS.md`](./IDEAS.md)** — Feature backlog and roadmap with verified **`done`**, **`partial`**, or **`not done`** statuses.

