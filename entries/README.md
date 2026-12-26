# New rows for HISTORY.md, APPLICATIONS.md and ISSUES.md

**Reading?** Open `HISTORY.md`. Everything is there: what waits here is moved in within minutes of a merge.

**Adding a row?** Never write it into those files: two pull requests that do so conflict. Write one small file here, named after its number, such as `H-125-harbour-crane.md`:

```
HISTORY.md > 2. Harbour
| H-125 | Wharves | The crane on ... | verified | ... | Oamaru Mail, ... |

APPLICATIONS.md > 2. Harbour
| A-061 | H-125 | Available | ... | none yet |

ISSUES.md > Ledger
| C-195 | 2026-12-27 | HIST | P2 | ... | open | ... |
```

- A line `file > heading` says where the rows below it go. Copy the heading exactly, without the `#`. One file may hold several.
- Text that is not a table row goes to the end of its section, such as a `### C-195 - ...` block under `ISSUES.md > Details`.
- A new reference picture is a row too: `HISTORY.md > Reference pictures and standards` (`docs/history/README.md`).
- **Changing a row that exists** is done in the file itself. That conflicts only when two people change the same row, and then it should.
- Never commit `HISTORY_INDEX.md` or `HISTORY_SOURCES.json`: main writes them.

`python3 tools/ledger.py` says whether your entry fits: the heading, the number of cells, a number already taken. `python3 tools/build_history_sources.py --check` reads the history with it. CI runs both.
