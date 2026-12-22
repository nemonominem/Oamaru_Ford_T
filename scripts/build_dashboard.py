#!/usr/bin/env python3
"""Build the Oamaru 1914 project dashboard (branch qa).

Sources (edit these, never dashboard/dashboard.html):
  dashboard/data/tasks.json      Gilles's tasks (the only to-do list)
  dashboard/data/decisions.json  standing decisions, newest last
  dashboard/data/reviews.json    peer reviews and the state of their points
  dashboard/data/research.json   research notes (pointers + one-line summaries)
  dashboard/data/links.json      the views: game, AI Studio project, repo, registry
  runs/*.md                      QA run logs (am = 09:16 Duet pass, 1516 = afternoon Work pass, pm = 21:16 evening slice)
  STATE.md                       latest state entries (top bullets)
  PLAN_TONIGHT.md                tonight's Gemini plan, if present
  ../ISSUES.md                   bug ledger on main (read-only; present when qa is a worktree inside the main checkout)

Output: dashboard/dashboard.html (one self-contained page; publish it as index.html to the dashboard artifact).
Standard library only:  python3 scripts/build_dashboard.py
"""
import json, pathlib, re, datetime, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "dashboard"


def load(name):
    return json.loads((D / "data" / name).read_text())


def first_line(md):
    for ln in md.splitlines()[1:]:
        ln = ln.strip()
        if ln and not ln.startswith("#"):
            return ln[:400]
    for ln in md.splitlines():
        if ln.startswith("## "):
            return ln[3:][:400]
    return ""


def runs():
    out = []
    for p in sorted((ROOT / "runs").glob("*.md"), reverse=True)[:12]:
        t = p.read_text(errors="replace")
        heads = [h[3:].strip() for h in t.splitlines() if h.startswith("## ")][:4]
        out.append({"file": p.name, "heads": heads, "first": first_line(t)})
    return out


def state():
    p = ROOT / "STATE.md"
    if not p.exists():
        return []
    items = [ln[2:].strip() for ln in p.read_text().splitlines() if ln.startswith("- ")]
    return [i[:600] for i in items[:6]]


def plan():
    p = ROOT / "PLAN_TONIGHT.md"
    if not p.exists():
        return None
    # Commit time, not file time: a fresh clone gives every file the time of the clone.
    r = subprocess.run(["git", "log", "-1", "--format=%ct", "--", p.name], cwd=ROOT, capture_output=True, text=True)
    ts = int(r.stdout) if r.returncode == 0 and r.stdout.strip() else p.stat().st_mtime
    return {"text": p.read_text()[:6000], "mtime": datetime.datetime.utcfromtimestamp(ts).strftime("%Y-%m-%dT%H:%M:%SZ")}


ROW = re.compile(r"^\|\s*([UCG]-\d+)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|")


def issues():
    p = ROOT.parent / "ISSUES.md"
    if not p.exists():
        return None
    rows = []
    for ln in p.read_text(errors="replace").splitlines():
        m = ROW.match(ln)
        if m:
            i, date, typ, sev, summ, st = [x.strip() for x in m.groups()]
            rows.append({"id": i, "date": date, "type": typ, "sev": sev, "summary": summ[:220], "status": st})
    counts = {}
    for r in rows:
        k = r["status"].split(" ")[0] if r["status"] else "?"
        counts[k] = counts.get(k, 0) + 1
    hot = [r for r in rows if r["status"].startswith(("open", "reopened", "fixed-unverified")) and r["sev"] in ("P0", "P1")]
    return {"total": len(rows), "counts": counts, "hot": hot}


def tasks_with_thumbs():
    """Look checks carry an `image` (dashboard/thumbs/*.jpg) inlined as a data URL, so the page stays one file."""
    import base64
    out = load("tasks.json")
    for t in out:
        if t.get("image"):
            p = D / t["image"]
            if p.exists():
                t["img"] = "data:image/jpeg;base64," + base64.b64encode(p.read_bytes()).decode()
    return out


def main():
    data = {
        "built": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "links": load("links.json"),
        "tasks": tasks_with_thumbs(),
        "decisions": load("decisions.json"),
        "reviews": load("reviews.json"),
        "research": load("research.json"),
        "runs": runs(),
        "state": state(),
        "plan": plan(),
        "issues": issues(),
    }
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    src = (D / "dashboard.src.html").read_text()
    assert "/*DATA*/null" in src, "placeholder /*DATA*/null missing from dashboard.src.html"
    (D / "dashboard.html").write_text(src.replace("/*DATA*/null", blob))
    print(f"dashboard/dashboard.html written: {len(data['tasks'])} tasks, {len(data['runs'])} runs, "
          f"issues {data['issues']['total'] if data['issues'] else 'n/a'}, plan {'yes' if data['plan'] else 'no'}")


if __name__ == "__main__":
    main()
