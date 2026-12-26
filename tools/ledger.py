#!/usr/bin/env python3
"""New rows for HISTORY.md, APPLICATIONS.md and ISSUES.md, one small file each in entries/ (rules in entries/README.md).

Two pull requests that add a row at the same place in one of these files always conflict; two new files never do.

  python3 tools/ledger.py          # check that every waiting entry fits; changes nothing
  python3 tools/ledger.py fold     # move them into the three files, delete them, rebuild the history index

Folding is done on an up-to-date main, in a commit of its own, by the daily pass that commits there or by whoever merges last;
never in a pull request with other work.
An entry that does not fit stays where it is and makes the run fail; the others go in.
"""
import re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTRIES = ROOT / "entries"
LEDGERS = ("HISTORY.md", "APPLICATIONS.md", "ISSUES.md")

NAME = re.compile(r"^[A-Z]+-\d{3}-[a-z0-9]+(-[a-z0-9]+)*\.md$")
PLACE = re.compile(r"^(\S+\.md) > (\S.*)$")
HEADING = re.compile(r"^(#+)\s+(.*?)\s*$")
ROW_ID = re.compile(r"^\|\s*([A-Z]+-\d{3})\b")


class Misfit(Exception):
    pass


def cells(row: str) -> int:
    return len(row.strip().strip("|").split("|"))


def blocks(text: str) -> list:
    """[(ledger, section, lines)] of one entry."""
    out = []
    for line in text.strip().splitlines():
        place = PLACE.match(line)
        if place:
            if place[1] not in LEDGERS:
                raise Misfit(f"{place[1]} is not one of {', '.join(LEDGERS)}")
            out.append((place[1], place[2].strip(), []))
        elif out:
            out[-1][2].append(line.rstrip())
        elif line.strip():
            raise Misfit('the first line says where it goes, e.g. "HISTORY.md > 2. Harbour"')
    if not out:
        raise Misfit("it is empty")
    for ledger, section, lines in out:
        while lines and not lines[-1]:
            lines.pop()
        while lines and not lines[0]:
            lines.pop(0)
        if not lines:
            raise Misfit(f"nothing stands under {ledger} > {section}")
    return out


def put(doc: list, ledger: str, section: str, new: list) -> list:
    """The lines of a ledger with an entry's lines added under a heading: rows at the end of its table, text at the end of the section."""
    heads = [(i, HEADING.match(l)) for i, l in enumerate(doc) if HEADING.match(l)]
    found = [(i, len(m[1])) for i, m in heads if m[2] == section]
    if len(found) != 1:
        raise Misfit(f'{ledger} has {len(found)} headings "{section}"; copy one exactly, without the #')
    at, level = found[0]
    after = [i for i, m in heads if i > at]
    if not all(l.startswith("|") for l in new):
        if any(l.startswith("|") and ROW_ID.match(l) for l in new):
            raise Misfit("table rows and text need a block each")
        end = next((i for i, m in heads if i > at and len(m[1]) <= level), len(doc))
        while end > at + 1 and not doc[end - 1].strip():
            end -= 1
        return doc[:end] + ["", *new] + doc[end:]
    end = after[0] if after else len(doc)
    table = [i for i in range(at + 1, end) if doc[i].startswith("|")]
    if not table:
        raise Misfit(f'"{section}" of {ledger} has no table; add its first row there by hand')
    taken = {m[1] for l in doc if (m := ROW_ID.match(l))}
    for row in new:
        rid = ROW_ID.match(row)
        if not rid:
            raise Misfit(f"a row starts with its number, e.g. | H-125 |: {row[:40]}")
        if rid[1] in taken:
            raise Misfit(f"{rid[1]} is taken in {ledger}: use the next free number")
        taken.add(rid[1])
        if cells(row) != cells(doc[table[0]]):
            raise Misfit(f"{rid[1]} has {cells(row)} cells, the table has {cells(doc[table[0]])}")
    return doc[: table[-1] + 1] + new + doc[table[-1] + 1 :]


def fold() -> tuple:
    """(ledgers with the entries in them, files that went in, faults)"""
    docs = {l: (ROOT / l).read_text(encoding="utf-8").split("\n") for l in LEDGERS}
    done, faults = [], []
    files = sorted(p for p in ENTRIES.iterdir() if p.name != "README.md" and not p.name.startswith("."))
    for path in files:
        try:
            if not NAME.match(path.name):
                raise Misfit("name it <number>-<a few words>.md, e.g. H-125-harbour-crane.md")
            trial = dict(docs)
            for ledger, section, lines in blocks(path.read_text(encoding="utf-8")):
                trial[ledger] = put(trial[ledger], ledger, section, lines)
        except Misfit as why:
            faults.append(f"entries/{path.name}: {why}")
        else:
            docs = trial
            done.append(path)
    return {l: "\n".join(d) for l, d in docs.items()}, done, faults


def main():
    if sys.argv[1:] not in ([], ["fold"]):
        sys.exit("usage: python3 tools/ledger.py [fold]")
    texts, done, faults = fold()
    if sys.argv[1:]:
        for ledger, text in texts.items():
            (ROOT / ledger).write_text(text, encoding="utf-8")
        for path in done:
            path.unlink()
        subprocess.run([sys.executable, ROOT / "tools" / "build_history_sources.py"], check=True)
    print(f"{len(done)} entries {'moved in' if sys.argv[1:] else 'fit'}", flush=True)
    if faults:
        sys.exit("\n".join(faults))


if __name__ == "__main__":
    main()
