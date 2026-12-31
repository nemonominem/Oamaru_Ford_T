---
name: oamaru-1914-dev
description: Project workflow and documentation conventions for Oamaru 1914 (v1.9.5). Read before adding features, fixing rendering/physics/audio bugs, or updating markdown docs.
---

# Oamaru 1914 Development Skill

Follow `AGENTS.md` at the repository root as the authoritative architecture and guardrail guide.

## Workflow Checklist
1. **Read context first**: Check `AGENTS.md` for exact `src/sim/` and `src/components/` paths (never guess filenames), and check `ISSUES.md` + `HISTORY.md` before planning or modifying world, signage, or gameplay details. Before adding or changing anything visible, read `STANDARDS.md` and follow it: never pick a size, proportion or ornament by eye.
2. **Historical & artistic boundaries** (`HISTORY.md`, `GAME_DESIGN.md` §3, `plans/visuals/PLAN.md`):
   - `HISTORY.md` outranks `TOUCHES.md` and `GAME_DESIGN.md` on questions of fact: never depict refuted items or invent unverified proper names, dates, or brands.
   - Keep lighting restrained (no town-wide bloom; warm flickering 1914 gas lanterns and telegraph/telephone poles only), facades weathered and open, harbour sea moving, verges varied (no flat green grass), detailed trees, and painted flowers.
   - Keep voices natural (`en-NZ`/`en-AU`/`en-GB`/`en-SC`, never robotic) and ensure spatial bagpipes silence on `piperDown`.
   - Keep meshes joined cleanly (no floating limbs/heads/axles or Z-fighting) and actors/vehicles colliding as solid bouncing obstacles.
3. **Sync the markdown suite & ledger after changes**:
   - Shipped feature -> add/update in `GAME_DESIGN.md` (and `PLATFORM.md` if controls/platform behavior changed), then mark `done` or `partial` in `IDEAS.md`.
   - Issue fixes -> update `ISSUES.md` Status to `fixed-unverified` (listing changed files and verification), log new QA bugs as `G-` entries, record each change as a small file in `changes/` (`changes/README.md`), never by hand in `FIXES_AUDIT.md`, and keep `package.json` + `StartShieldModal.tsx` (`APP_VERSION`) aligned (`v1.9.5`).
4. **Verify**: Run `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) after any code modification, plus `QA.md` contact-sheet / `window.__oamaruQa` verification as needed.
5. **Load the generic collaboration standard, then apply Oamaru's rules**: Before status updates, evidence requests, old-limit decisions, parallel work or immersive reports, load **`gilles-collaboration`** and follow it. Contributors without that home skill follow the collaboration sections in `handover/mistral-vibe/PROCESS.md`. Then apply this project's own `AGENTS.md`, `HISTORY.md`, `STANDARDS.md`, `MOOD.md`, rights records and acceptance rules. Preserve Oamaru's confirmed / inference / registered-guess labels; generic collaboration, report polish and automated checks are not historical acceptance.
