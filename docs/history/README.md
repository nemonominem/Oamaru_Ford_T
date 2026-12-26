# Historical references

Pictures, plans and sizes that the findings in `HISTORY.md` rest on. The list, with source and rights for each file, is in `HISTORY.md` under "Reference pictures and standards" (REF- numbers). Nothing here is shipped in the game.

## Adding one

1. **May it be republished?** This repository is public. Store a file only if we made it or its record page says so (no known copyright restrictions, public domain, Creative Commons). Never store modern photographs that are not ours, or photographs of living people. Those stay in the project files, and the row says ``project files: `path` ``.
2. Put the file in the folder of its subject, named with subject, year and the archive's object number, such as `motor-bus/searle-bus-c1914-waitaki-105714.jpg`. Keep the archive's picture as it came; trim only a viewer's empty margin.
3. Add its row as a file in `entries/` (`HISTORY.md > Reference pictures and standards`) with the findings it supports, the link to the record page and the rights line word for word. A file with several enlargements is one row.
4. Run `python3 tools/build_history_sources.py --check`. It names whatever is missing or not listed. CI runs it too.

A before/after sheet belongs here only if it holds a reference; ordinary result sheets do not. A comparison with the game says in its row which day's game it shows.
