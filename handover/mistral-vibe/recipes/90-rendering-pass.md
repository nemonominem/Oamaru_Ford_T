# Recipe 90 — a rendering-quality pass (template)

**Status: TEMPLATE.** Fill one per pass, in the `02-step-3a.md` form (goal; files you may change; numbered lines; proofs; report form). The bars per domain are in `METHODOLOGY.md` axis 2 — this template only sequences the work. Checker: `CHECKER.md` layer 1, rendering-slice checklist.

**Goal.** One domain per pass — graphics/geometry, light, sky/sea/ground, voices, sound & effects, character animation, platform parity — improved toward the bar in `METHODOLOGY.md` axis 2, with the 1914 exactness axis untouched (axis 1 rules bind every pass).

## Lines (template)

1. **Name the domain and the bar**: which row of the `METHODOLOGY.md` axis-2 table this pass serves, and the owning doc (`GAME_DESIGN.md` §3, `plans/visuals/PLAN.md`, `MOOD.md` zone, `docs/TECHNICAL.md` working tips, `PERSONALITIES.md`, `PLATFORM.md`). Write the bar in one sentence and the proof that will hold it.
2. **Reference first** (STANDARDS.md): the photograph, record or finding the pass rests on, with source and margin — or a named licence/guess. No reference, no pass; STOP and ask.
3. **Read the zone**: the `MOOD.md` section for the place the pass touches, named in the PR.
4. **Capture BEFORE** per recipe 4 line 2, plus the domain's own numbers: `__oamaruQa.renderBreakdown()` for graphics, `speechLog`/audio telemetry for voices, `tests/engineVoice.test.mjs` output for sound, the figure check for animation.
5. **Ask** Gilles what only he can settle (a look, a licence, a ceiling, a voice choice) before implementing.
6. **Implement** on your own branch, one table per thing, `userData.moves` on anything that moves or is shown/hidden, no new material for a part (it costs a shader program), no town-wide bloom, no ceiling raised without a device timing.
7. **Prove** per CHECKER.md layer 1 rendering checklist: tsc; the domain's tests; build; `renderBreakdown()` before/after against the ceilings; views sheets before/after for the eye; a software-GL run; the domain's own tests green; the now-town proofs (fingerprint, ten lines, `views --same`) if any shared table changed.
8. **Look** at every sheet and at the thing from all sides (STANDARDS.md); describe what you see.
9. **Independent checker child** (CHECKER.md layer 2).
10. **Record**: `changes/` file with the `Measured:` line naming the register rows or records the pass draws by (or `no reference, …` / `nothing visible`); report in the RULES.md form; commit with trailer; push; stop background processes; branch hygiene before the session ends.

## Standing guards for every rendering pass

- No town-wide bloom, no heavy motion blur (`GAME_DESIGN.md` §3, `plans/visuals/PLAN.md`).
- No overclean facades: mortar grain, soot streaks, damp plinths, open doorways, painted 1914 wall ads stay (AGENTS.md §3.2).
- Never a flat blue sea or uniform green grass; the animated swell/Fresnel and the grass palette stay.
- An unlit lamp is never removed or `visible`-toggled (`render/unlitLamps.ts`).
- Baa-bara never gets mechanical TTS; bagpipes cut cleanly on `piperDown`; recurring lines never repeat a variant twice running.
- A new kind of person/animal/prop is a row in a table, never code for one figure; the figure check runs on every figure build.
- The town of now must not change unless the pass is meant to change it — and then the BEFORE/AFTER views show exactly what changed, in red, for Gilles.
