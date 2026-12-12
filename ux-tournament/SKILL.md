---
name: model-tournament
description: Run a multi-model design tournament. Several AI models (on Monica or any multi-model chat site) get the same brief and screenshots, write independent proposals, then anonymously peer-review and rank each other. Claude scores the votes (Borda) and merges the best ideas into one decision doc and an implementable roadmap. Use when Gilles asks for a "tournament", a "model shoot-out", "ask the other models", or wants a redesign or plan stress-tested by several AIs. First used for the Oamaru 1914 controls and interface plan (30 Nov 2026).
---

# Model tournament

The aim is a better answer than any single model gives. Independent proposals bring variety, and anonymous peer review filters it. Claude acts as referee and editor: it writes the brief, runs the rounds, counts the votes and writes the synthesis. It does not compete on equal terms. If a Claude model is one of the entrants, its proposal is anonymised like the others, and the synthesis credits ideas by merit, not by author.

## 0. Before starting (ask once, with AskUserQuestion)
- The question or design problem, and the decision it feeds (for example the next Gemini fix round).
- Entrants: 4 to 6 models. Default: one each from OpenAI, Google, Anthropic, xAI and Moonshot (Kimi), using the newest flagship listed on the site that day.
- Where to run it: Monica (default) or another multi-model site Gilles is signed in to. Never sign in or enter credentials for him.
- Evidence: which screenshots or files the models need.

## 1. Evidence pack
- Capture the current state at the viewports that matter (for a game: desktop, desktop with UI hidden, phone landscape, phone and tablet portrait).
- Combine them into 2 or 3 **annotated sheets** (numbered labels on the problem areas), not a dozen raw screenshots. The models cite labels, which makes critiques precise. Keep each sheet under about 1 MB.
- Save the sheets beside the project (for Oamaru: `claude-player-qa/ux-tournament/A_*.jpg, B_*.jpg, C_*.jpg`).

## 2. Attaching the images (Gilles, 30 Nov 2026: do not make him copy and paste)
Claude attaches the sheets itself, in this order of preference:
1. **Claude in Chrome**, if the site is open in Gilles's Chrome: use its file-upload or image-upload tool to put the sheets on the page's file input. Fastest, and nothing passes through Claude's context.
2. **Computer use** (needs Gilles's approval for that session): click the site's attach / + button, and in the macOS file dialog press Cmd+Shift+G, type the folder path, select the sheets and click Open.
3. Built-in browser plus a `DataTransfer` file injected by JavaScript only as a last resort: it moves the image as base64 through Claude's context (about 100k tokens per 300 KB image).
Afterwards, check that each model actually saw the images: Round 1 asks them to cite the sheet labels. A model that cites none is treated as blind, and its proposal is flagged.
In an unattended scheduled run neither option 1 nor 2 can be approved, so run tournaments in interactive sessions only.

## 3. Brief (identical for every entrant)
Contents: what the product is, who it is for, the current controls or design (tables, not prose), the known problems as a numbered list, constraints (platforms, viewports, what must not change, for example TOUCHES.md gags or historical accuracy), and the attached sheets with their labels explained.

## 4. Round 1: independent proposals
Each model, in its own fresh chat, gets the brief and must answer in **fixed sections** so answers can be compared side by side. Template used for Oamaru (10 sections):
1. Diagnosis (cite the sheet labels)
2. Principles
3. Information architecture (what lives where)
4. Desktop layout and keys
5. Mouse and gamepad
6. Phone and tablet layout
7. Touch controls in detail
8. Onboarding and hints
9. Accessibility and browser-safety rules
10. Top 10 changes ranked by impact divided by effort (each with effort S/M/L and an acceptance test)
Do not show any model another model's answer in Round 1.

## 5. Round 2: anonymous peer review
- Strip model names and self-references, and label the proposals A to E in a random order. Keep the key private (record it in the run notes).
- Send every model all the proposals, including its own (it is not told which is its own, though it may recognise it). Ask it to:
  1. score each proposal out of 10 on four criteria (for example playability, implementability, consistency with constraints, originality);
  2. critique its own proposal honestly;
  3. take sides on the main disagreements (list them for it);
  4. merge a best-of 12 changes;
  5. rank all proposals 1st to last.

## 6. Scoring
- **Borda:** 1st place = N points, down to 1 point for last (N = number of entrants).
- Report two totals: all votes, and **peers only** (each model's vote for its own proposal removed). Peers-only decides the winner; note ties and self-vote inflation.
- Also record what the peers praised most in each proposal, and why the last-placed one lost. The idea worth keeping is often in a losing proposal.

## 7. Synthesis (Claude's deliverable)
A living Claude Doc (not a file), structured:
1. Summary: the direction everyone agreed on, the winner, and the single best idea from each entrant.
2. How the tournament ran (entrants, rounds, the score table with the self-vote marked).
3. What is wrong today (numbered problems and their effect).
4. The recommended design, settling each disagreement with a stated reason.
5. **Roadmap**: rounds sized to one day of the implementing agent's budget. Each item has effort S/M/L and a measurable acceptance check (for Oamaru: a QA.md panel or an `__oamaruQa` assertion).
6. Open decisions for Gilles (anything that changes signature features, keys or story).
Keep the full transcripts on the site; link them in the doc.

## 8. Hand-off
- Save a short pointer note to the claude.ai Project (doc link, result, next step).
- For Oamaru: once the current fix round is verified, log each next-round item as a `C-` entry in `ISSUES.md` (row plus Details, including the acceptance check), then send the S4 plan request citing the IDs only (see `claude-player-qa/SKILL.md`). Items that change TOUCHES.md, keys or Arthur's lesson wait for Gilles's approval.

## 9. Cost control
- Model-site credits: one message per model per round (2 rounds = 2N messages). Do not run extra rounds unless the peers split badly.
- Claude: read the answers with `get_page_text`, not screenshots. Summarise each proposal into the comparison grid as you go rather than holding all of them verbatim.

## Lessons from the first tournament (Oamaru UX, 30 Nov 2026)
- Five models, two rounds. Peers-only Borda: Grok 16, GPT 15, Claude 14, Kimi 13, Gemini 4. Grok and GPT tied on all votes.
- All five independently found the same three core faults. Agreement like that is strong evidence; put it first in the doc.
- The best ideas came from different entrants (dash band, input-release rules, split levers, an action-gated tutorial, a compass minimap), so the merge beat the winner alone.
- Anonymisation worked: models ranked their own proposal anywhere from 1st to 4th.
