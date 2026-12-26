"""The Research tab's data, read from main. Holds no history of its own.

  main: HISTORY.md, APPLICATIONS.md, entries/   read by main's own tools/build_history_sources.py, so there is one reader
  qa:   dashboard/data/measured.json            sizes of the game's objects against their references (scripts/measured_snapshot.py)
  qa:   dashboard/data/pictures.json            which previews are published (scripts/history_pictures.py)
  qa:   dashboard/data/places.json              words that put a finding at a place, for the filter
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "dashboard" / "data"
REPO = "https://github.com/nemonominem/Oamaru_Ford_T/blob/"
PATHS = re.compile(r"`([^`]+)`")
# The register's own words decide: these pictures are named on the page and never shown.
NEVER_SHOWN = re.compile(r"not for republishing|living people", re.I)
PICTURE = re.compile(r"\.(jpe?g|png|webp)$", re.I)
USE = {"Adopt": "built", "Adapt": "built", "Licence": "built", "Available": "later", "Deferred": "later", "Reject": "rejected"}


def reader(tree):
    """main's own reader of the register, working on that tree."""
    sys.path.insert(0, str(tree / "tools"))
    sys.dont_write_bytecode = True
    import build_history_sources
    return build_history_sources


def reference_files(ref):
    """[(where, path)] of a REF row: main, qa or project (the shared folder, not public)."""
    where = ref["where"]
    home = "project" if where.startswith("project files:") else "qa" if where.startswith("qa:") else "main"
    return [(home, p) for p in PATHS.findall(where)]


def shown(ref):
    return not NEVER_SHOWN.search(ref["source"])


def section(text, title):
    m = re.search(rf"^(#+) {re.escape(title)}.*?\n(.*?)(?=^#{{1,3}} |\Z)", text, re.M | re.S)
    if not m:
        sys.exit(f'HISTORY.md on main has no heading "{title}"; correct scripts/history_data.py')
    return m[2]


def rows(text, cells):
    out = [cells(l) for l in text.splitlines() if l.startswith("|")]
    return [r for r in out[1:] if not set("".join(r)) <= set("-: ")]


def research(tree):
    r = reader(tree)
    data, text = r.build(), r.TEXTS["HISTORY.md"]
    pictures = json.loads((DATA / "pictures.json").read_text())
    places = [(p["name"], re.compile("|".join(p["match"]))) for p in json.loads((DATA / "places.json").read_text())]

    apps = []
    for line in r.TEXTS["APPLICATIONS.md"].splitlines():
        if line.startswith("| A-"):
            c = r.table_cells(line)
            apps.append({"id": c[0], "findings": r.H_REF.findall(c[1]), "decision": c[2], "text": c[3], "issues": c[4] if len(c) > 4 else ""})

    findings = []
    for f in data["findings"]:
        words = " ".join((f["topic"], f["claim"], f["detail"]))
        uses = [a for a in apps if f["id"] in a["findings"]]
        kinds = {USE.get(a["decision"].split()[0], "built") for a in uses}
        findings.append({
            "id": f["id"], "domain": f["domain"] or "Other", "topic": f["topic"], "claim": f["claim"],
            "grade": f["status_class"].rstrip(";:,") or "unverified", "status": f["status"], "detail": f["detail"],
            "sources": [{"label": s["label"], "links": s["links"]} for s in f["sources"]],
            "refs": f.get("references", []), "uses": [a["id"] for a in uses],
            "use": next((k for k in ("built", "later", "rejected") if k in kinds), "none"),
            "places": [n for n, m in places if m.search(words)],
        })

    refs, unpublished = [], []
    for f in data["references"]:
        files = reference_files(f)
        pics = pictures.get(f["id"], []) if shown(f) else []
        want = [p for _, p in files if PICTURE.search(p)] if shown(f) else []
        unpublished += [f'{f["id"]}: {p}' for p in want if p not in {x["source"] for x in pics}]
        refs.append({
            "id": f["id"], "kind": f["kind"], "what": f["what"], "findings": f["findings"], "source": f["source"], "links": f["links"],
            "pics": [{k: x[k] for k in ("small", "full", "w", "h")} for x in pics if x["source"] in want],
            "free": files[0][0] == "main" if files else False, "hidden": not shown(f),
            "files": [{"at": h, "path": p, "url": REPO + h + "/" + p if h != "project" else ""} for h, p in files if not PICTURE.search(p) or h == "project"],
        })

    measured = DATA / "measured.json"
    return {
        "findings": findings, "apps": apps, "refs": refs,
        "names": rows(section(text, "Building and shop-name register"), r.table_cells),
        "candidates": rows(section(text, "Documented candidates"), r.table_cells),
        "licences": section(text, "Licence (approved"), "tocheck": section(text, "To check next"),
        "measured": json.loads(measured.read_text()) if measured.exists() else None,
    }, unpublished
