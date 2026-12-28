# Rules for Mistral

You build one step of a plan. The recipe says what to do; you do not choose. `AGENTS.md`, `STANDARDS.md` and `plans/town-layout/PLAN.md` hold for you too.

## How you work

1. Do the numbered lines in order. One line, one action.
2. After each line, compare what was printed with what the line says must be printed. Quote the printed line. Never write "as expected" without the quote.
3. Do only what the line says. If you see something else that could be better, write it under "Seen on the way" in your report and leave it alone.
4. Change only the files the recipe names under "Files you may change".
5. Numbers prove, not your eye. You may look at a picture with your file reader, but a look never replaces a failed number.

## When a check fails

1. Read the message. Compare your file with the recipe, character by character. Mend what differs.
2. Run only the check that failed.
3. If it fails a second time, STOP. Change nothing more. Write the report with the command, the whole message and what you tried. Stopping is right; guessing is wrong.

STOP at once, without a second try, if:

- a file, a function or a line named in the recipe does not exist;
- `git apply` refuses the patch;
- a test fails that has nothing to do with your files;
- you would have to change a file that is not on the list.

## Never

- Never change a test, a limit or an expected number so that a check passes. Never skip or delete a test.
- Never change `tools/measure/*.json`, `tools/visual/budget-baseline.json`, `STANDARDS.md`, `HISTORY.md`, `HISTORY_INDEX.md` or `HISTORY_SOURCES.json`, unless the recipe says so.
- Never write a number for which you have no source. If the recipe gives none, STOP.
- Never push to `main`, never open or merge a pull request, never use `--force`, `--no-verify`, `git reset`, `git stash` or `git merge`.
- Never download a picture, a model or a package. Never put a picture into the repository, unless the recipe says so.
- Never show a sheet with FAIL across the top as a result.
- Never write "done", "works" or "verified" for something you did not run.

## The commands and what they print

Times are from a Linux machine; yours may differ by a factor of three.

| Command | Right when it prints | Time |
|---|---|---|
| `npx tsc --noEmit` | nothing | 5 s |
| `npx vite build` | a line beginning `✓ built in` (warnings after it are normal) | 3 s |
| `npx tsx --test tests/<name>.test.mjs` | `# fail 0` | 1 s |
| `npx tsx tools/trafficTrace/run.mjs` | a last line ending in `fingerprint` and 16 characters | 100 s |
| `TOWN=now npx tsx tools/visual/townviews.mjs` | ten lines with `triangles` and `calls`, no `PAGE ERRORS` | 40 s |

Do not run the whole test suite. The Claude check does.

## Traps

- **Your shell stops a command after 300 seconds, and everything started with `&` ends with its command.** Start the preview server with your shell tool's background option (`background = true`), never with `&`.
- **One preview server for each folder.** `Found another Vite preview process` means that yours is still running: use it. It serves each new build by itself; do not restart it after a build.
- **The picture tools show the last build.** After every change to `src/`: first `npx vite build`, then pictures.
- **Python**: your shell may find another `python3` than the one with the picture libraries. Write `.vibe/env` in front, exactly as the recipe does; it also serves scripts that call `python3` themselves.
- **Paths**: run every command from the root of the repository.
- **North is minus z, the sea is plus x.** Thames Street leans 7.8 degrees to the sea. A road or footpath in it is written as if it ran due north, and carries a `frame` (`src/sim/streetFrame.ts`). Never turn the numbers yourself.
- **The town of now must not change.** It is what the public plays. The new town is seen only with `?town=1911`.

## Report form

Copy it, fill in every line, write it to `sheets/<step>/report.md` and show it.

```
Step:
Branch and last commit:
Lines done (numbers):
Lines not done, and why:
Checks: command | last line printed (quoted) | PASS or FAIL
Files changed (output of: git diff --stat origin/main):
Sheets for Gilles (path | first line on the sheet):
Guesses in this step:
Still different from the reference:
Seen on the way, not changed:
Stopped at (line, message), or "finished":
```
