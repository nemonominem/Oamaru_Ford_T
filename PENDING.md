# PENDING: queue for the shared docs (SKILL.md §2a)

Use this only when AI Studio cannot be reached. Do NOT give items real C-/U-/H- IDs here: use P-1, P-2, ... The next run that reaches AI Studio assigns real IDs from the AI Studio files, writes everything in one save, replaces P- IDs in SCHEDULE.md, logs the mapping in its run log, and empties the queue below (keeping this header).

Item template:
- P-n | target file and section (e.g. ISSUES.md ledger + Details) | reporter (U Gilles / C Claude) | date
  - Ledger row text (Type, Sev, Summary, Status, Fix / plan ref)
  - Details text, or the exact text to add to the doc

## Queue

- P-1 | ISSUES.md ledger + Details | C Claude | 2026-12-17 (decision delegated by Gilles, T-006)
  - Ledger row: FEAT | P2 | Thames St veranda shopfronts with fascia signs (C-066 part 1a re-scoped): the game has no commercial shopfronts on Thames St, against H-039 and MOOD §2.1 | open | Duet, after Gilles's go on C-116 and before C-117; C-066 Details "veranda gap list" (5398e72)
  - Details: Build single-storey veranda shopfronts in the collider-safe slots listed under C-066 Details (E1-E4, W1-W4). E1 and W1 are inside the C-116 proof-of-concept block (z -70..-10), so they wait for C-116's gate result; the other slots follow in the same PR. Materials only through the C-116 library tokens (render/palette.ts, materialLibrary.ts), no inline materials, so C-117 batching and C-118 need no rework. Fascia signboards drawn with the shared sign atlas. Names only from HISTORY.md H-062, as the source writes them, one per shop, never reused; J. M'Diarmid (boot manufacturer) goes in E1, opposite the Post Office; slots with no sourced name get a plain unlettered fascia, never an invented business. No bar or hotel-bar signs (H-010). Register buildings unchanged. No terrain.ts collider change; footprintAudit and groundingAudit stay clean; Thames St draw calls rise by at most 5% (OVERHAUL.md §2.5). Gemini stays off it (oamaruWorld.ts and textures.ts are series files until C-121, SKILL §2g.3). Close C-066 part 1a when this merges.

(previous: empty. 14 Dec pm3 P-1 = C-100 reopened and fixed again, P-2 = C-102, allocated by the voice-fix thread in ISSUES.md on main, PR #17. Gilles's four reports from watching pm3 are C-102, U-051 (repro), U-053, U-054, U-055.)
