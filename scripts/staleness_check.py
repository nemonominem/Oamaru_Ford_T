#!/usr/bin/env python3
"""Which artifacts in ARTIFACTS.json need a look since the last staleness check?

Run in the qa worktree, after `git fetch origin main` and after committing the pass's own changes.
  staleness_check.py check  LIST.json              prints CHANGED / NEW lines, or "NOTHING CHANGED"
  staleness_check.py record LIST.json [--open ID]  saves the check time; --open keeps ID flagged next time

LIST.json: [{"slug","title","version","updated_at"}], every artifact of the project (from list_artifacts).
State: staleness.json (committed on qa).
Also runs scripts/branch_hygiene.py and prints its report (branches and worktrees to delete, merge or explain).
Rules: repo sources are compared by git content id, never by date, so a commit made on the Mac before the
last check but pushed after it is still seen. Artifacts are compared by version id, else by modification
time converted to UTC. All stored times are UTC (Z).
"""
import json, subprocess, sys, tempfile, os
from datetime import datetime, timezone

STATE = "staleness.json"
PENDING = os.path.join(tempfile.gettempdir(), "oamaru_staleness_pending.json")
# Read by the dashboard build but not under the record's own sources.
EXTRA = {"project-dashboard": ["HEAD:PLAN_TONIGHT.md", "HEAD:PIPELINE.md", "origin/main:ISSUES.md",
                               "origin/main:HISTORY.md", "origin/main:APPLICATIONS.md", "origin/main:entries"]}


def utc(s):
    d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    if d.tzinfo is None:
        sys.exit(f"time without a zone: {s}")
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def git_id(spec):
    ref, path = spec.split(":", 1)
    r = subprocess.run(["git", "rev-parse", "--verify", "-q", f"{ref}:{path.rstrip('/')}"],
                       capture_output=True, text=True)
    return r.stdout.strip() or "missing"


def load(p, default=None):
    if not os.path.exists(p):
        return default
    with open(p) as f:
        return json.load(f)


def fingerprint(reg, listed):
    out = {}
    for a in reg["artifacts"]:
        specs = ["HEAD:" + s[5:] for s in a["sources"] if s.startswith("repo:")] if a["status"] == "live" else []
        specs += EXTRA.get(a["id"], [])
        art = listed.get(a["slug"]) if a["slug"] else None
        out[a["id"]] = {
            "record": {k: a[k] for k in ("status", "location", "slug")},
            "sources": {s: git_id(s) for s in specs},
            "artifact": None if not art else {"version": art.get("version"), "updated_at": utc(art["updated_at"])},
        }
    return out


def main():
    mode, args = sys.argv[1], sys.argv[2:]
    listed = {x["slug"]: x for x in load(args[0])}
    reg, old = load("ARTIFACTS.json"), load(STATE, {"checked_at": None, "artifacts": {}, "unregistered": []})
    now = fingerprint(reg, listed)
    slugs = {a["slug"] for a in reg["artifacts"]}
    if mode == "check":
        lines = []
        for i, f in now.items():
            o = old["artifacts"].get(i)
            if o is None:
                lines.append(f"CHANGED {i}: never checked"); continue
            why = [f"source {s}" for s, h in f["sources"].items() if o["sources"].get(s) != h]
            why += ["registry record"] if o["record"] != f["record"] else []
            a, b = o["artifact"], f["artifact"]
            if (a or {}).get("version") != (b or {}).get("version") or (a or {}).get("updated_at") != (b or {}).get("updated_at"):
                why.append(f"artifact modified {b['updated_at']}" if b else "artifact not in the list")
            if o.get("open"):
                why.append("left open last time")
            if why:
                lines.append(f"CHANGED {i}: " + "; ".join(why))
        lines += [f"NEW {s} \"{x['title']}\" updated {utc(x['updated_at'])}: no record"
                  for s, x in listed.items() if s not in slugs and s not in old["unregistered"]]
        with open(PENDING, "w") as f:
            json.dump(now, f)
        print(f"last check: {old['checked_at']}")
        print("\n".join(lines) or "NOTHING CHANGED")
        # Branch and worktree hygiene (Gilles, 25 Dec 2026; PIPELINE.md rule 11): reported with every check.
        print("--- branches and worktrees (scripts/branch_hygiene.py) ---")
        hyg = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "branch_hygiene.py")],
                             capture_output=True, text=True)
        print(hyg.stdout.strip() or hyg.stderr.strip())
    elif mode == "record":
        opened = [args[i + 1] for i, x in enumerate(args) if x == "--open"]
        seen = load(PENDING) or sys.exit("run check first")
        for i in now:                                   # sources as they were when checked,
            if i in seen:                               # so later edits are caught next time
                now[i]["sources"] = seen[i]["sources"]
            now[i]["open"] = i in opened
        new = {"checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "artifacts": now,
               "unregistered": sorted(set(listed) - slugs - set(opened))}
        with open(STATE, "w") as f:
            json.dump(new, f, indent=2); f.write("\n")
        print("recorded", new["checked_at"])
    else:
        sys.exit(__doc__)


main()
