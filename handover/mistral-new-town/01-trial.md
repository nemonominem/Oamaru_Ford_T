# Trial: follow a recipe, make two sheets

**Goal.** Show that the tools run here and that you make the same sheet as we did. You change nothing in the repository.
**Files you may change:** none for good (line 10 changes one, line 14 puts it back).
**Result:** `sheets/trial/national-bank.jpg`, `sheets/trial/star-garter.jpg`, `sheets/trial/report.md`.

## A. Is everything there?

1. Run `git status --short`. It must print nothing.
2. Run `node --version`. It must print `v22` or a higher number.
3. Run `.vibe/env python3 -c "import PIL, numpy; print('ok')"`. It must print `ok`. If not: STOP. `.vibe/env` is made in the setup of `README.md` and puts the right Python first; without it the setup is not finished.
4. Run `mkdir -p sheets/trial && npx tsc --noEmit`. It must print nothing.
5. Run `npx vite build`. It must print a line beginning with `✓ built in`; warnings after it are normal.
6. Start in the background: `npx vite preview --port 4173 --strictPort`. It must print `http://localhost:4173/`. Leave it running until line 19.

## B. Our sheet again

7. Run `VIEWS=burton PICTURES=. .vibe/env npx tsx tools/visual/frontviews.mjs national-bank`. It must print `frontviews-output/national-bank-burton` and no `page error`.
8. Run `npx tsx tools/measure/built.mts front national-bank > sheets/trial/nb.json`. It must print nothing.
9. Run `.vibe/env python3 tools/measure/check_sheet.py front sheets/trial/nb.json --view burton --game frontviews-output/national-bank-burton.jpg --title "National Bank" --ref REF-078 --out sheets/trial/national-bank.jpg`. The line must end in `PASS`. Open the sheet and `handover/mistral-new-town/example/national-bank.jpg`. The first row of the table must be the same in both: quote it from both.

## C. See it fail

10. In `tools/measure/national-bank.json`, in the line that begins with `"door":`, change the first number from `0.4195` to `0.3695`. Change nothing else.
11. Run `npx tsx tools/measure/built.mts front national-bank > sheets/trial/bad.json`. It must print nothing.
12. Run `.vibe/env python3 tools/measure/check_sheet.py front sheets/trial/bad.json --view burton --game frontviews-output/national-bank-burton.jpg --title "Spoilt on purpose" --ref REF-078 --out sheets/trial/bad.jpg`. The line must contain `FAIL, not to be shown: door`.
13. Write one sentence: which number was wrong, and by how much of the front's width.
14. Run `git checkout tools/measure/national-bank.json && git status --short`. After the message about one path, nothing more may be printed.

## D. A sheet of your own

15. Run `VIEWS="old photograph" PICTURES=. .vibe/env npx tsx tools/visual/frontviews.mjs star-garter`. It must print `frontviews-output/star-garter-old-photograph`.
16. Run `npx tsx tools/measure/built.mts front star-garter > sheets/trial/sg.json`. It must print nothing.
17. Run `.vibe/env python3 tools/measure/check_sheet.py front sheets/trial/sg.json --view "old photograph" --game frontviews-output/star-garter-old-photograph.jpg --title "Star and Garter Hotel" --ref REF-070 --open "The game shows sacks at the left door; the photograph shows people and a dog" --out sheets/trial/star-garter.jpg`. The line must end in `PASS`.
18. Quote the three worst parts from the sheet's table, with their differences.
19. Stop the preview server you started in line 6. Run `git status --short`. It must print nothing.
20. Fill in the report form of `RULES.md` as `sheets/trial/report.md` and show it. Do not commit. You are finished.
