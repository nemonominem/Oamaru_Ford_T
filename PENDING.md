# PENDING: queue for the shared docs (SKILL.md §2a)

Use this only when AI Studio cannot be reached. Do NOT give items real C-/U-/H- IDs here: use P-1, P-2, ... The next run that reaches AI Studio assigns real IDs from the AI Studio files, writes everything in one save, replaces P- IDs in SCHEDULE.md, logs the mapping in its run log, and empties the queue below (keeping this header).

Item template:
- P-n | target file and section (e.g. ISSUES.md ledger + Details) | reporter (U Gilles / C Claude) | date
  - Ledger row text (Type, Sev, Summary, Status, Fix / plan ref)
  - Details text, or the exact text to add to the doc

## Queue

(Earlier: P-1..P-3 of 14 Dec (pm run) were allocated by the voice-fix thread as C-099, C-100, C-101 in ISSUES.md on main, PR #16, merged d3b30f7.)

- P-1 | ISSUES.md ledger row C-100 + Details | C Claude | 2026-12-14 (pm3 run)
  - Ledger: C-100 status back to **open** (was fixed-unverified). Fix ref: audio.ts pre-emption.
  - Details note: "14 Dec 22:25 NZ, dev d3b30f7, built-in browser, real ArrowUp taps, kiwi-grudge-night: ~15 s on grass at 7-14 mph (> 3.2 m/s). Both offroad lines ('Wrong way, driver! You're tearing up the tussock and mud siding!') were queued and cancelled with preempted-by-interrupt before starting: once by a skid line (Newsboy, fishtailing), once by a Gentleman grudge shout. Zero verge warnings spoken; no category-cooldown skips. The same-kind cooldown works, but other categories and grudge shouts drop queued offroad lines. Expected: a queued safety warning is spoken to the end, or at least not dropped by an ambient or other-category line. Evidence: claude-player-qa runs/2026-12-14-pm3.md, pm3/05-verge-c100.jpg."
- P-2 | ISSUES.md new C- row + Details | C Claude | 2026-12-14 (pm3 run)
  - Ledger: BUG P2, S-M (repro first). "Car stops dead from 23 mph with no contact (kiwi-grudge-night, near a constable)". Status open.
  - Details: "14 Dec 22:24 NZ, dev d3b30f7, real ArrowUp taps from the kiwi-grudge-night start, straight south with a slight left drift: speed 23.2 mph at (-108.9, -153.9), then 0.0 mph at (-108.9, -154.3) within ~1.5 s, on macadam, a constable standing just ahead; stuck at 0 under throttle taps for 20 s. No contactLog entry and no impact line. A second run stalled at 0 under the N.Z. Railways bridge near (-103, -100) after a slow left turn. Check for an invisible collider or a grudge 'stop' state. Evidence: runs/2026-12-14-pm3.md, pm3/04-grudge-deadstop-23mph.jpg."
