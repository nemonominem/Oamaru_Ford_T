# Changes not yet in the log

One small file for each change, so that two pull requests never write on the same line. `FIXES_AUDIT.md` is the log; do not add to it by hand.

`changes/U-086-no-block-people.md`: the ledger id, then a few words in small letters. Two changes to one id are two files.

```
2026-12-26 No more block people while the models load
`assetModels.ts` (`standInFor()`, `bringForward()`); held by `tests/modelArrival.test.mjs`.
```

First line: the day and a title. After it: which files changed, what holds it, what is known and left.

- `node tools/changelog.mjs` prints the log to come, newest first, and stops at a file that breaks these rules (`tests/changelog.test.mjs` does the same).
- `node tools/changelog.mjs fold` moves the files into the newest version of `FIXES_AUDIT.md`. `node tools/changelog.mjs fold "v1.9.6 — Title"` opens a new version with them. Only whoever makes a version does this, on `main` with no other work in the commit.
