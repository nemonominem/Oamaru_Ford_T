# To harden after the beta

What Gilles has accepted for the beta while part of it is still a guess. The research goes on here later; it is Claude's work, never a question to him. The rule is in `STANDARDS.md` §1.

**One file for each accepted thing.** Its name says which, so nothing stands twice. This folder is the only list: `node tools/harden.mjs` prints it, the project dashboard shows it from `main`.

```json
{
 "thing": "National Bank, Thames Street",
 "accepted": [{ "day": "2026-12-28", "words": "It all look good for beta" }],
 "made": ["src/sim/fronts/thamesStreet.ts"],
 "register": ["bus"],
 "findings": ["H-149"],
 "guesses": [{ "guess": "what the game shows without proof", "settle": "what would prove or refute it", "searched": "what was looked at already, and what it gave", "state": "open" }]
}
```

- `accepted`: his exact `words`, or `reported` when only a summary was kept; `of` when they covered a part.
- `made`: where the numbers are. `register`: rows of `tools/measure/register.json`, or none.
- `searched` is as important as `guess`: it saves the next search. Name places not reached, too.

**When a guess is settled:** record the finding (`entries/README.md`), correct the table if the guess was wrong, and set `"state": "settled"` with `"by": "H-161"`. When every guess of a file is settled, delete the file: the finding is the record. If a correction changes a look he accepted, show him before and after first.

**When he accepts something new** that holds a guess, add its file, or a guess to the file that is there, in the pull request that follows.

## Standing best-guess instruction, 30 Dec 2026

Gilles's later instruction supersedes the earlier process-question gates for this work: the worker owns process and logic, makes **recorded best guesses** where data is missing and continues autonomously; Gilles supplies missing historical/technical data and visual/auditory QA. New guess files use `accepted[].reported` to record that instruction. They remain open guesses, never verified facts, and name what would settle them and what was already searched.

All requests for Gilles are consolidated in **`handover/mistral-vibe/DATA-QUESTIONS.md`**, linked from the relevant guess records. Following his latest instruction, that file contains missing-data, unresolved-conflict and QA requests; process and logic decisions stay with the worker except where Gilles expressly reserves acceptance. Rights restrictions, `HISTORY.md` on fact, and the prohibition on presenting a guess as verified remain binding.
