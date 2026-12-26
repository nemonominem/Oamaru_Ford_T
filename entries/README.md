# New rows for HISTORY.md, APPLICATIONS.md and ISSUES.md

**Reading?** Open `HISTORY.md`. Only the newest rows may still wait here, until the next fold.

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
- Never commit `HISTORY_INDEX.md` or `HISTORY_SOURCES.json` in a pull request: the fold writes them.

`python3 tools/ledger.py` says whether your entry fits: the heading, the number of cells, a number already taken. `python3 tools/build_history_sources.py --check` reads the history with it. CI runs both.

**Folding.** `python3 tools/ledger.py fold` moves everything waiting here into the three files, deletes the entries and rebuilds the index. It is done on an up-to-date `main` in a commit of its own, by the daily pass that commits there or by whoever merges last. An entry that does not fit stays here and is named.
