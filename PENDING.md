# PENDING: queue for the shared docs (SKILL.md §2a)

Use this only when AI Studio cannot be reached. Do NOT give items real C-/U-/H- IDs here: use P-1, P-2, ... The next run that reaches AI Studio assigns real IDs from the AI Studio files, writes everything in one save, replaces P- IDs in SCHEDULE.md, logs the mapping in its run log, and empties the queue below (keeping this header).

Item template:
- P-n | target file and section (e.g. ISSUES.md ledger + Details) | reporter (U Gilles / C Claude) | date
  - Ledger row text (Type, Sev, Summary, Status, Fix / plan ref)
  - Details text, or the exact text to add to the doc

## Queue

- P-1 | ISSUES.md ledger + Details | C Claude | 2026-12-14
  - AUDIO | P2 | S | macOS voice pool: Arthur spoken with Rishi en-IN (C-046 distinct-voice rule hands Daniel to Captain Pike, Arthur falls to the next maleHint name); Constable and Dockworker spoken with 'Wobble' en-US, a macOS novelty voice missing from roboticRx (src/sim/audio.ts ~951) | open | runs/2026-12-14-pm.md
  - Details: Mac built-in browser, 180 voices. Learn with Arthur: speechLog voice=Rishi lang=en-IN for every Mechanic line; scenario passenger-captain-aboard: Captain = Daniel en-GB; scenario kiwi-grudge-night: Constable/Dockworker = Wobble en-US. Fix: add wobble (and the rest of the macOS 14+ novelty set) to roboticRx; restrict every role to en-NZ/AU/GB/IE/SC when such voices exist (Daniel, Karen, Moira available); drop 'rishi' from maleHint or score en-IN below en-GB/AU; keep Arthur and Pike distinct within that pool. Acceptance: on a voice list equal to macOS's, no role gets en-IN, en-US or a novelty voice; Arthur != Pike. Regression vs live v1.9.4.
- P-2 | ISSUES.md ledger + Details | C Claude | 2026-12-14
  - AUDIO | P3 | S | interrupt-priority off-road warnings (verge, tussock) pre-empt each other every ~0.85 s; 4 of 5 lines cancelled under 1 s | open | runs/2026-12-14-pm.md
  - Details: kiwi-grudge-night, no steering, car leaves the road: Constable 'Keep off the grass verge...' and Dockworker 'Wrong way, driver!...' alternate, each cancelled by the next (cancelReason preempted-by-interrupt). Fix: per-category cooldown (e.g. 6 s) and do not pre-empt a line of the same category.
- P-3 | ISSUES.md ledger + Details | C Claude | 2026-12-14
  - CONTENT | P3 | S | C-089 residue: Finch hint 'before someone skewers your upholstery!' (src/sim/streetVoices.ts:237) still alludes to the lance; extend the C-089 weapon test to 'skewer' | open | runs/2026-12-14-pm.md
