2026-12-28 The Mistral handover uses the Conda environment
`handover/mistral-new-town/README.md` and `01-trial.md`: the Conda environment `python_313x` in place of a new venv, and the clone in `~/Work/ClaudeProjects/oamaru-mistral`. `npm ci` in place of `npm install`, which rewrote `package-lock.json` under npm 11 and stopped the trial at its first line. `.vibe/env` in front of whatever needs Python, because the shell inside Vibe found another one. Nothing in the game changed.
Measured: nothing visible
