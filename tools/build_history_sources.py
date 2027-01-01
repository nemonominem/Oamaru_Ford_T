#!/usr/bin/env python3
"""Build HISTORY_SOURCES.json, the source log, and HISTORY_INDEX.md, the topic index, from HISTORY.md.

Pipeline (one direction only):
  HISTORY.md            hand-edited authority: findings, status, sources
    -> this script
  HISTORY_SOURCES.json  generated, never hand-edited: one record per finding
                        (H-NNN) with its sources split out and linked
    -> HISTORY_CARDS.json (future, hand-edited) player-facing history cards
       that the freeze-and-point mode shows; each card names the H IDs it
       rests on and the game objects it attaches to. Only verified findings
       may back a card.
  HISTORY.md + APPLICATIONS.md
    -> this script
  HISTORY_INDEX.md      generated, never hand-edited: every finding by domain
                        and topic, its status, and the applications (A-NNN)
                        that use it or keep it for later

`python3 tools/ledger.py fold` writes both files on main; a pull request never does, because two that did
would conflict. Rows that still wait in entries/ (tools/ledger.py) are read with the rest.
  python3 tools/build_history_sources.py          # writes both files
  python3 tools/build_history_sources.py --check  # writes nothing, only looks for faults

Both stop when the table "Reference pictures and standards" (REF-NNN) and
the files in docs/history/ disagree: see reference_faults().
"""
import json, re, sys
from pathlib import Path

import ledger

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "HISTORY_SOURCES.json"
INDEX = ROOT / "HISTORY_INDEX.md"
REF_DIR = ROOT / "docs" / "history"

TEXTS = ledger.fold()[0]  # HISTORY.md and APPLICATIONS.md with the waiting entries in them

# Papers Past article IDs: newspaper code + yyyymmdd + .2.n(.n...)
PP_ID = re.compile(r"\b([A-Z]{2,6}\d{8}\.\d+(?:\.\d+){1,4})\b")
HERITAGE = re.compile(r"Heritage (?:NZ|New Zealand),? List(?: no\.?)? (\d{2,5})", re.I)
TEARA_NODE = re.compile(r"Te Ara[^;]*?\(node (\d+)\)")
URL = re.compile(r"https?://[^\s;)]+|\b(?:[a-z0-9-]+\.)+(?:nz|com|org|net|fi)(?:/[^\s;)]*)?", re.I)
H_REF = re.compile(r"\bH-\d{3}\b")
REF_ROW = re.compile(r"^\|\s*REF-")
STORED = re.compile(r"docs/history/[^\s`|;,)]+")
# What the rights cell of a stored file must say: this repository is public.
# Gilles's item-specific clearance must be explicit and ISO-dated; missing rights
# metadata, All Rights Reserved alone, or a vague approval does not pass.
MAY_REPUBLISH = re.compile(r"made for the game|no known copyright (?:or other )?restrictions|public domain|\bCC(?:0| BY)", re.I)
GILLES_CLEARANCE = re.compile(r"Gilles's explicit rights clearance \d{4}-\d{2}-\d{2}\b")


def may_republish(source: str) -> bool:
    return bool(MAY_REPUBLISH.search(source) or GILLES_CLEARANCE.search(source))

SECTION = re.compile(r"^###\s+(\d+)\.\s+(.*)$")


def classify(label: str) -> str:
    l = label.lower()
    if PP_ID.search(label) or any(k in l for k in ("oamaru mail", "otago witness", "north otago times", "odt", "evening star", "sun (christchurch)", "southland times", "dominion", "nz tablet", "press", "herald")):
        return "newspaper"
    if "heritage" in l:
        return "heritage register"
    if "culture waitaki" in l or "waitaki museum" in l or "photograph" in l:
        return "archive photo or record"
    if "te ara" in l or "nzhistory" in l or "nzetc" in l or "cyclopedia" in l:
        return "reference work"
    if "wikipedia" in l:
        return "encyclopedia (secondary)"
    if l.startswith("read "):
        return "access note"
    if re.match(r"^H-\d{3}", label.strip()):
        return "inference from another finding"
    if label.strip() in ("-", "") or l.startswith("to check"):
        return "none yet"
    return "other"


def links(label: str) -> list:
    out = []
    for m in PP_ID.finditer(label):
        out.append(f"https://paperspast.natlib.govt.nz/newspapers/{m.group(1)}")
    for m in HERITAGE.finditer(label):
        out.append(f"https://www.heritage.org.nz/list-details/{m.group(1)}/")
    for m in TEARA_NODE.finditer(label):
        out.append(f"https://teara.govt.nz/en/node/{m.group(1)}")
    for m in URL.finditer(label):
        u = m.group(0).rstrip(".,")
        if not u.startswith("http"):
            u = "https://" + u
        if u not in out and "paperspast" not in u:
            out.append(u)
    return out


def split_sources(cell: str) -> list:
    # Sources are separated by "; " at the top level (not inside parentheses).
    parts, depth, cur = [], 0, ""
    for ch in cell:
        depth += ch == "("
        depth -= ch == ")"
        if ch == ";" and depth == 0:
            parts.append(cur); cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [p.strip() for p in parts if p.strip()]


def references() -> list:
    out = []
    for line in TEXTS["HISTORY.md"].splitlines():
        if REF_ROW.match(line):
            cells = table_cells(line)
            if len(cells) != 6:
                sys.exit(f"HISTORY.md: {cells[0]} has {len(cells)} cells, not 6")
            rid, kind, what, findings, where, rights = cells
            out.append({"id": rid, "kind": kind, "what": what, "findings": H_REF.findall(findings),
                        "where": where, "files": STORED.findall(where), "source": rights, "links": links(rights)})
    return out


def reference_faults(records: list, refs: list) -> list:
    known = {r["id"] for r in records}
    faults, seen = [], set()
    for r in refs:
        if r["id"] in seen:
            faults.append(f'{r["id"]} is used twice')
        seen.add(r["id"])
        faults += [f'{r["id"]} names {h}, which is not a finding' for h in r["findings"] if h not in known]
        if not r["files"] and not r["where"].startswith(("qa: `", "project files: `")):
            faults.append(f'{r["id"]} does not say where it is kept')
        if r["files"] and not may_republish(r["source"]):
            faults.append(f'{r["id"]} is stored in this public repository without a rights line that allows it')
    # Any mention in HISTORY.md counts, so a finding cannot point to a missing file either.
    # Names are compared with the listing, not opened: a Mac would accept the wrong capitals and CI would not.
    stored = {p.relative_to(ROOT).as_posix() for p in REF_DIR.rglob("*") if p.is_file() and not p.name.startswith(".")}
    named = {m.rstrip(".") for m in STORED.findall(TEXTS["HISTORY.md"])}
    listed = {f for r in refs for f in r["files"]} | {"docs/history/README.md"}
    faults += [f"HISTORY.md points to {f}, which is not there" for f in sorted(named - stored)]
    faults += [f"{f} has no row under Reference pictures and standards" for f in sorted(stored - listed)]
    return faults


def build() -> dict:
    records, section, table = [], None, None
    for line in TEXTS["HISTORY.md"].splitlines():
        m = SECTION.match(line)
        if m:
            section = f"{m.group(1)}. {m.group(2).strip()}"
            continue
        if not line.startswith("| H-"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 6:
            continue
        hid, topic, claim, status, detail, source = cells[0], cells[1], cells[2], cells[3], cells[4], cells[-1]
        srcs = []
        for s in split_sources(source):
            t = classify(s)
            lk = links(s)
            srcs.append({"label": s, "type": t, "links": lk, "findings": H_REF.findall(s),
                         "needs_link": not lk and t not in ("inference from another finding", "none yet", "access note")})
        records.append({
            "id": hid, "domain": section, "topic": topic, "claim": claim,
            "status": status, "status_class": status.split()[0].strip("(").lower() if status else "",
            "detail": detail, "sources": srcs,
        })
    # The same ID can appear twice (a research row and a finding); keep both, flag them.
    seen = {}
    for r in records:
        seen.setdefault(r["id"], 0); seen[r["id"]] += 1
    for r in records:
        r["duplicate_id"] = seen[r["id"]] > 1
    records.sort(key=lambda r: (int(r["id"][2:]), r["status"]))
    refs = references()
    for r in records:
        used = [f["id"] for f in refs if r["id"] in f["findings"]]
        if used:
            r["references"] = used
    return {
        "about": "Generated from HISTORY.md by tools/build_history_sources.py. Do not edit by hand: edit HISTORY.md and rerun. One record per finding, sources split and linked, for the source log and the future freeze-and-point history cards (HISTORY_CARDS.json).",
        "count": len(records),
        "summary": {
            "by_status": {k: sum(1 for r in records if r["status_class"] == k) for k in sorted({r["status_class"] for r in records})},
            "sources_needing_a_link": [f'{r["id"]}: {s["label"]}' for r in records for s in r["sources"] if s["needs_link"]],
        },
        "findings": records,
        "references": refs,
    }


def table_cells(line: str) -> list:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def applications() -> list:
    out = []
    for line in TEXTS["APPLICATIONS.md"].splitlines():
        if line.startswith("| A-"):
            aid, findings, decision, application = table_cells(line)[:4]
            out.append({"id": aid, "findings": H_REF.findall(findings), "decision": decision.split()[0], "text": application})
    return sorted(out, key=lambda a: a["id"])


def index(records: list, refs: list) -> str:
    apps = applications()
    by_domain = {}
    for r in records:
        by_domain.setdefault(r["domain"] or "Other", []).append(r)
    lines = [
        "# HISTORY_INDEX.md - Topic index of the historical findings",
        "",
        "> Generated from HISTORY.md and APPLICATIONS.md by `python3 tools/build_history_sources.py`. Never edit by hand.",
        "",
        f"{len(records)} findings. Look one up by its H id in HISTORY.md for the facts and the sources, or in HISTORY_SOURCES.json for the links. "
        "The last column names what the game does with a finding (APPLICATIONS.md); a dash means that nothing is recorded there yet. Only a verified finding may be shown as fact.",
        "",
        "## Kept for later",
        "",
        "Ideas that rest on a finding and are not built.",
        "",
        "| ID | Findings | Idea |",
        "|---|---|---|",
    ]
    lines += [f'| {a["id"]} | {", ".join(a["findings"])} | {a["text"]} |' for a in apps if a["decision"] == "Available"]
    lines += [
        "",
        "## Reference pictures and standards",
        "",
        "Source and rights of each are in HISTORY.md under the same heading.",
        "",
        "| ID | What it shows | Findings | Where |",
        "|---|---|---|---|",
    ]
    lines += [f'| {r["id"]} | {r["what"]} | {", ".join(r["findings"]) or "-"} | {r["where"]} |' for r in refs]
    for domain in sorted(by_domain, key=lambda d: int(d.split(".")[0]) if d[0].isdigit() else 99):
        lines += ["", f"## {domain}", "", "| Topic | ID | Finding | Status | In the game |", "|---|---|---|---|---|"]
        for r in sorted(by_domain[domain], key=lambda r: (r["topic"].lower(), r["id"], r["status"])):
            uses = ", ".join(f'{a["id"]} {a["decision"]}' for a in apps if r["id"] in a["findings"]) or "-"
            lines.append(f'| {r["topic"]} | {r["id"]} | {r["claim"]} | {r["status"]} | {uses} |')
    return "\n".join(lines) + "\n"


def main():
    data = build()
    faults = reference_faults(data["findings"], data["references"])
    if faults:
        print("\n".join(faults))
        sys.exit(1)
    if "--check" in sys.argv:
        print(f"{data['count']} findings and {len(data['references'])} references, no faults")
        return
    outputs = {OUT: json.dumps(data, indent=2, ensure_ascii=False) + "\n", INDEX: index(data["findings"], data["references"])}
    for p, text in outputs.items():
        p.write_text(text, encoding="utf-8")
    print(f"wrote {OUT.name} and {INDEX.name}: {data['count']} findings, {len(data['references'])} references")


if __name__ == "__main__":
    main()
