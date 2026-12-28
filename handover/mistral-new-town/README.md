# Handover: Mistral builds the town of 1911

For the person who starts it. The recipes for the model are the other files. What is to be built, and why, is in [`plans/town-layout/PLAN.md`](../../plans/town-layout/PLAN.md); the standards are in [`STANDARDS.md`](../../STANDARDS.md). Neither is repeated here.

| File | For | State |
|---|---|---|
| [`RULES.md`](RULES.md) | Mistral, read before every step | complete |
| [`SHEETS.md`](SHEETS.md) | Mistral: how the check sheets are made and what counts as right | complete |
| [`01-trial.md`](01-trial.md) | Mistral, first: can it follow a recipe and make our sheets? Changes nothing | complete, tried |
| [`02-step-3a.md`](02-step-3a.md) | Mistral: the switch and the streets of 1911 | complete, tried; the code is supplied |
| [`LATER.md`](LATER.md) | the steps after that | a list only; each gets its recipe when the one before is merged |
| [`example/national-bank.jpg`](example/national-bank.jpg) | what a right sheet looks like | |

Step 3a comes with finished code. It tests discipline: order, proof, sheets, stopping. The first step that tests whether the model can build is 3b.

## Before the first prompt, once (about 10 minutes)

Paste these into a terminal, one block after the other. They make a clone of its own, so nothing else on the computer is touched.

```bash
curl -LsSf https://mistral.ai/vibe/install.sh | bash
git clone https://github.com/nemonominem/Oamaru_Ford_T.git ~/Work/ClaudeProjects/oamaru-mistral
cd ~/Work/ClaudeProjects/oamaru-mistral
npm ci
npm install --no-save playwright@1
npx playwright install chromium
conda activate python_313x
python3 -c "import PIL, numpy; print('ok')"
git status --short
```

The last line must print nothing: the trial starts from an unchanged copy. (`npm ci` leaves `package-lock.json` alone; `npm install` may rewrite it.)

`python_313x` is the Conda environment; `conda env list` shows its exact name. Only if the Python check does not print `ok`: `python -m pip install pillow numpy`.

Then two guards, because `main` feeds the published game. The first refuses every push to `main`; the second keeps Vibe away from merging and from commands that destroy work.

```bash
printf '#!/bin/sh\nwhile read -r l ls r rs; do [ "$r" = refs/heads/main ] && { echo "Refused: never push to main"; exit 1; }; done\nexit 0\n' > .git/hooks/pre-push
chmod +x .git/hooks/pre-push
mkdir -p .vibe
cat > .vibe/config.toml <<'T'
[tools.bash]
denylist = ["gh", "git merge", "git rebase", "git reset", "git clean", "git stash", "git push --force", "git push -f", "git push origin main", "nano", "vim", "vi", "emacs", "tmux", "screen"]
T
echo .vibe/ >> .git/info/exclude
```

Last, with the Conda environment still active, a small starter. Inside Vibe another `python3` may come first; the recipes put `.vibe/env` before every command that needs the right one.

```bash
conda activate python_313x
printf '#!/bin/sh\nPATH="%s/bin:$PATH"\nexport PATH\nexec "$@"\n' "$CONDA_PREFIX" > .vibe/env
chmod +x .vibe/env
.vibe/env python3 -c "import PIL, numpy; print('ok')"
```

It must print `ok`.

## Each time

1. `cd ~/Work/ClaudeProjects/oamaru-mistral && vibe`
2. Sign in if asked, trust the folder if asked (without it Vibe does not read the project's rules), and choose Mistral 5 Flash as the model.
3. Approval policy: `accept-edits`, or `smart-approve`, where a classifier runs what it judges safe and asks for the rest. By Vibe's own documentation the denylist comes before every approval, and only `auto-approve` leaves it out; we have not tested that. The guard against pushing to `main` is in git and holds under every policy. **Never use `auto-approve`: under it Vibe does not look at the denylist.**
4. Paste the prompt. A new conversation for each step.

**Prompt for the trial**

> Read these files completely, in this order: AGENTS.md, STANDARDS.md, handover/mistral-new-town/RULES.md, handover/mistral-new-town/SHEETS.md, handover/mistral-new-town/01-trial.md. Then do 01-trial.md, one numbered line after the other. Do not skip a line, do not add one. After each line write its number and what the command printed. If something else is printed than the line says, follow RULES.md, "When a check fails". Finish with the report form in RULES.md.

**Prompt for step 3a** (only when the trial's two sheets are good)

> Read these files completely, in this order: AGENTS.md, STANDARDS.md, plans/town-layout/PLAN.md, handover/mistral-new-town/RULES.md, handover/mistral-new-town/SHEETS.md, handover/mistral-new-town/02-step-3a.md. Then do 02-step-3a.md, one numbered line after the other. Do not skip a line, do not add one. After each line write its number and what the command printed. If something else is printed than the line says, follow RULES.md, "When a check fails". Finish with the report form in RULES.md.

## What comes back

The sheets lie in `~/Work/ClaudeProjects/oamaru-mistral/sheets/`. Each says PASS or FAIL across the top; a FAIL is not to be shown. Mistral pushes a branch and stops. **It never opens or merges a pull request**: a Claude check reads the change, runs the tests, opens the pull request and merges it.

## Not confirmed

- Whether your Mistral plan's quota covers a step, and what Mistral does with data during the public preview of the model. The repository is public, so nothing private is in it.
- The exact name of the model in Vibe's list.
- Whether the picture tools run on a Mac as they do on Linux. The trial finds that out first. Pictures are compared only with pictures from the same computer.
