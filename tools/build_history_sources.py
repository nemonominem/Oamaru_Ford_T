#!/usr/bin/env python3
"""Build HISTORY_SOURCES.json, the source log, from HISTORY.md.

Pipeline (one direction only):
  HISTORY.md            hand-edited authority: findings, status, sources
    -> this script
  HISTORY_SOURCES.json  generated, never hand-edited: one record per finding
                        (H-NNN) with its sources split out and linked
    -> HISTORY_CARDS.json (future, hand-edited) player-facing history cards
       that the freeze-and-point mode shows; each card names the H IDs it
       rests on and the game objects it attaches to. Only verified findings
       may back a card.

Run after every change to HISTORY.md:
  python3 tools/build_history_sources.py          # writes the JSON
  python3 tools/build_history_sources.py --check  # exit 1 if the JSON is stale
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "HISTORY.md"
OUT = ROOT / "HISTORY_SOURCES.json"

# Papers Past article IDs: newspaper code + yyyymmdd + .2.n(.n...)
PP_ID = re.compile(r"\b([A-Z]{2,6}\d{8}\.\d+(?:\.\d+){1,4})\b")
HERITAGE = re.compile(r"Heritage (?:NZ|New Zealand),? List(?: no\.?)? (\d{2,5})", re.I)
TEARA_NODE = re.compile(r"Te Ara[^;]*?\(node (\d+)\)")
URL = re.compile(r"https?://[^\s;)]+|\b(?:[a-z0-9-]+\.)+(?:nz|com|org|net|fi)(?:/[^\s;)]*)?", re.I)
H_REF = re.compile(r"\bH-\d{3}\b")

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


def build() -> dict:
    records, section, table = [], None, None
    for line in SRC.read_text(encoding="utf-8").splitlines():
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
    return {
        "about": "Generated from HISTORY.md by tools/build_history_sources.py. Do not edit by hand: edit HISTORY.md and rerun. One record per finding, sources split and linked, for the source log and the future freeze-and-point history cards (HISTORY_CARDS.json).",
        "count": len(records),
        "summary": {
            "by_status": {k: sum(1 for r in records if r["status_class"] == k) for k in sorted({r["status_class"] for r in records})},
            "sources_needing_a_link": [f'{r["id"]}: {s["label"]}' for r in records for s in r["sources"] if s["needs_link"]],
        },
        "findings": records,
    }


def main():
    data = json.dumps(build(), indent=2, ensure_ascii=False) + "\n"
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != data:
            print("HISTORY_SOURCES.json is stale: run python3 tools/build_history_sources.py")
            sys.exit(1)
        print("HISTORY_SOURCES.json is current")
        return
    OUT.write_text(data, encoding="utf-8")
    print(f"wrote {OUT.name}: {json.loads(data)['count']} findings")


if __name__ == "__main__":
    main()
