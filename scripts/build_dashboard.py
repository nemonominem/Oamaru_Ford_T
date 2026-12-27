#!/usr/bin/env python3
"""Build the Oamaru 1914 project dashboard (branch qa).

Sources (edit these, never dashboard/dashboard.html):
  dashboard/data/tasks.json      Gilles's tasks (the only to-do list)
    An ask may carry "how" (what to do first), "questions", "steps", and "text": {"title", "file"}, something to read,
    kept in dashboard/data/texts/ and folded on the card.
  dashboard/data/decisions.json  standing decisions, newest last
  dashboard/data/reviews.json    peer reviews and the state of their points
  dashboard/data/research.json   research notes (pointers + one-line summaries)
    Gilles quotes the numbers: "ask" in tasks.json (A.s.1: A, section, place; sections in SECTIONS below), "id" in
    research.json (N7). A new entry takes the next free number, done ones counted; a number is never reused.
  dashboard/data/pictures.json   previews published for the Research tab (scripts/history_pictures.py)
  dashboard/data/measured.json   the game's objects measured, last snapshot (scripts/measured_snapshot.py)
  dashboard/data/places.json     words behind the Research tab's place filter
  runs/*.md                      QA run logs (am = 09:16 Duet pass, 1516 = afternoon Work pass, pm = 21:16 evening slice)
  STATE.md                       latest state entries (top bullets)
  PIPELINE.md                    who does what, when
  PLAN_TONIGHT.md                tonight's Gemini plan, if present
  main: STANDARDS.md             the standards and methods, shown whole in the tab Standards
  main: harden/                  accepted for the beta but still partly a guess: the later research (harden/README.md)
  main: ISSUES.md, HISTORY.md, APPLICATIONS.md, entries/   from origin/main (scripts/main_tree.py, scripts/history_data.py)

Output: dashboard/dashboard.html. Publish it as index.html to the dashboard artifact, patch mode, so that the pictures
published beside it stay. The tab Progress has no data here: the page loads progress/index.json, published from the
project files (progress/README.md there). The page has tabs and no buttons to other artifacts: those are in ARTIFACTS.json.
Standard library only:  python3 scripts/build_dashboard.py
"""
import json, pathlib, re, datetime, subprocess

import history_data
from main_tree import main_tree

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "dashboard"


def load(name):
    return json.loads((D / "data" / name).read_text())


def runs():
    """The last twelve run logs, whole: the page shows them itself."""
    out = []
    for p in sorted((ROOT / "runs").glob("*.md"), reverse=True)[:12]:
        t = p.read_text(errors="replace")
        title = next((l.lstrip("# ") for l in t.splitlines() if l.strip()), p.stem)
        out.append({"name": p.stem, "title": title, "text": t.split("\n", 1)[-1]})
    return out


def state():
    items = [ln[2:].strip() for ln in (ROOT / "STATE.md").read_text().splitlines() if ln.startswith("- ")]
    return items[:6]


def plan():
    p = ROOT / "PLAN_TONIGHT.md"
    if not p.exists():
        return None
    # Commit time, not file time: a fresh clone gives every file the time of the clone.
    r = subprocess.run(["git", "log", "-1", "--format=%ct", "--", p.name], cwd=ROOT, capture_output=True, text=True)
    ts = int(r.stdout) if r.returncode == 0 and r.stdout.strip() else p.stat().st_mtime
    return {"text": p.read_text(), "mtime": datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}


ROW = re.compile(r"^\|\s*([UCG]-\d+)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|")


def issues(text):
    rows = []
    for ln in text.splitlines():
        m = ROW.match(ln)
        if m:
            i, date, typ, sev, summ, st = [x.strip() for x in m.groups()]
            rows.append({"id": i, "date": date, "type": typ, "sev": sev, "summary": summ, "status": st})
    return rows


# Sections of Gilles's asks (his words, 27 Dec 2026: "eyes and ears. Actually group by section"), in page order.
SECTIONS = {"s": "Sound", "g": "Graphics", "p": "Playing", "h": "History"}


def load_numbered(name, pattern, key="id", needed=lambda x: True):
    """The entries of a data file whose numbers Gilles quotes: each has one of its own, or the build stops."""
    out = load(name)
    ids = [x.get(key, "") for x in out if key in x or needed(x)]
    wrong = sorted({i or "(none)" for i in ids if not re.fullmatch(pattern, i) or ids.count(i) > 1})
    assert not wrong, f"dashboard/data/{name}: missing, malformed or repeated {key}: {', '.join(wrong)}"
    return out


def tasks_with_thumbs():
    """Look checks carry an `image` (dashboard/thumbs/*.jpg) inlined as a data URL, so the page stays one file."""
    import base64
    out = load_numbered("tasks.json", rf"A\.[{''.join(SECTIONS)}]\.[1-9]\d*", "ask", lambda t: t["status"] != "done")
    for t in out:
        if t.get("image") and t["status"] != "done":
            p = D / t["image"]
            if p.exists():
                t["img"] = "data:image/jpeg;base64," + base64.b64encode(p.read_bytes()).decode()
        if t.get("text") and t["status"] != "done":
            t["text"]["md"] = (D / "data" / t["text"]["file"]).read_text()
    return out


def harden(tree):
    """The research that goes on after the beta, one file a thing on main; settled guesses are left out."""
    out = [{"id": p.stem, **json.loads(p.read_text())} for p in sorted((pathlib.Path(tree) / "harden").glob("*.json"))]
    for x in out:
        x["guesses"] = [g for g in x["guesses"] if g["state"] == "open"]
    return sorted((x for x in out if x["guesses"]), key=lambda x: x["accepted"][-1]["day"], reverse=True)


def main():
    tree, label = main_tree()
    history, unpublished = history_data.research(tree)
    data = {
        "main": label,
        "built": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "tasks": tasks_with_thumbs(),
        "sections": SECTIONS,
        "decisions": load("decisions.json"),
        "reviews": load("reviews.json"),
        "notes": load_numbered("research.json", r"N[1-9]\d*"),
        "history": history,
        "harden": harden(tree),
        "runs": runs(),
        "state": state(),
        "plan": plan(),
        "issues": issues(history_data.reader(tree).TEXTS["ISSUES.md"]),
        "standards": (pathlib.Path(tree) / "STANDARDS.md").read_text().split("\n", 1)[1],
        "pipeline": (ROOT / "PIPELINE.md").read_text().split("\n", 1)[1],
    }
    blob = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    src = (D / "dashboard.src.html").read_text()
    assert "/*DATA*/null" in src, "placeholder /*DATA*/null missing from dashboard.src.html"
    (D / "dashboard.html").write_text(src.replace("/*DATA*/null", blob))
    print(f"dashboard/dashboard.html written from {label}: {len(data['tasks'])} tasks, {len(data['runs'])} runs, "
          f"{len(data['issues'])} issues, {len(history['findings'])} findings, plan {'yes' if data['plan'] else 'no'}")
    for u in unpublished:
        print(f"no preview published for {u}: run python3 scripts/history_pictures.py and publish what it writes")


if __name__ == "__main__":
    main()
