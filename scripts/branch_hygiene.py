#!/usr/bin/env python3
"""Branch and worktree hygiene for github.com/nemonominem/Oamaru_Ford_T (rule: PIPELINE.md rule 11, SKILL.md §2i).

Run from any checkout of the repo (the qa worktree is fine):
  branch_hygiene.py            report; exit 0 when clean, 1 when something needs action
  branch_hygiene.py --json     the same as JSON (for the dashboard or a run log)

Every remote branch except main and qa gets one verdict:
  DELETE merged      its tip is in main's history
  DELETE squashed    merging it into main would change nothing (squash-merged PR, or content already on main)
  DELETE landed      every commit of it has its subject on main (squash-merged with a later fix-up)
  OPEN   pr #N       it is the head of an open PR; flagged OLD when its last commit is over OPEN_DAYS old
  STALE              no open PR and last commit over STALE_HOURS old: merge it by PR, or delete it
  FRESH              no open PR, younger than STALE_HOURS (a pass is working on it)
  STACKED            (added to any verdict) it is based on another unmerged branch, not on main
Worktrees: anything besides the main checkout and claude-player-qa (branch qa) is reported.
Open PRs come from the public GitHub API (no token); if it cannot be reached, OPEN cannot be told from STALE
and the report says so. This script deletes nothing: deletion is a separate, logged step (SKILL.md §2i).
"""
import json, subprocess, sys, urllib.request
from datetime import datetime, timezone

REPO = "nemonominem/Oamaru_Ford_T"
KEEP = {"main", "qa"}
STALE_HOURS, OPEN_DAYS = 48, 3


def git(*a, ok=False):
    r = subprocess.run(["git", *a], capture_output=True, text=True)
    if r.returncode and not ok:
        sys.exit(f"git {' '.join(a)}: {r.stderr.strip()}")
    return r.stdout.strip()


def open_prs():
    try:
        req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/pulls?state=open&per_page=100",
                                     headers={"Accept": "application/vnd.github+json", "User-Agent": "branch-hygiene"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return {p["head"]["ref"]: p["number"] for p in json.load(r)}
    except Exception as e:  # noqa: BLE001 - report, never crash the daily check
        return {"__error__": str(e)}


def main():
    as_json = "--json" in sys.argv
    git("fetch", "-q", "--prune", "origin")
    now = datetime.now(timezone.utc)
    main_tree = git("rev-parse", "origin/main^{tree}")
    main_subjects = set(git("log", "origin/main", "--format=%s").splitlines())
    prs = open_prs()
    pr_err = prs.pop("__error__", None)
    branches = [b.removeprefix("origin/") for b in git("branch", "-r", "--format=%(refname:short)").splitlines()
                if b.startswith("origin/") and b != "origin/HEAD" and b.removeprefix("origin/") not in KEEP]
    tips = {b: git("rev-parse", f"origin/{b}") for b in branches}
    rows = []
    for b in sorted(branches):
        ref = f"origin/{b}"
        when = datetime.fromtimestamp(int(git("log", "-1", "--format=%ct", ref)), timezone.utc)
        age_h = (now - when).total_seconds() / 3600
        merged = subprocess.run(["git", "merge-base", "--is-ancestor", ref, "origin/main"]).returncode == 0
        v = None
        if merged:
            v = "DELETE merged"
        else:
            mt = git("merge-tree", "--write-tree", "origin/main", ref, ok=True).splitlines()
            if mt and mt[0] == main_tree:
                v = "DELETE squashed"
            else:
                own = git("rev-list", "--no-merges", f"origin/main..{ref}").splitlines()
                if own and all(git("log", "-1", "--format=%s", c) in main_subjects for c in own):
                    v = "DELETE landed"
        if v is None:
            if b in prs:
                v = f"OPEN pr #{prs[b]}" + (" OLD" if age_h > OPEN_DAYS * 24 else "")
            elif pr_err:
                v = "UNKNOWN (PR list unreachable)" + (" old" if age_h > STALE_HOURS else "")
            else:
                v = "STALE" if age_h > STALE_HOURS else "FRESH"
            base = git("merge-base", "origin/main", ref)
            for o, t in tips.items():  # stacked: another unmerged branch's tip sits between main and this tip
                if o != b and t != tips[b] and t != base and \
                        subprocess.run(["git", "merge-base", "--is-ancestor", t, ref]).returncode == 0 and \
                        subprocess.run(["git", "merge-base", "--is-ancestor", t, "origin/main"]).returncode != 0:
                    v += f" STACKED on {o}"
                    break
        ahead = git("rev-list", "--count", f"origin/main..{ref}")
        rows.append({"branch": b, "verdict": v, "last": when.strftime("%Y-%m-%d %H:%MZ"), "age_h": round(age_h),
                     "ahead": int(ahead), "subject": git("log", "-1", "--format=%s", ref)[:80]})
    wts = []
    for block in git("worktree", "list", "--porcelain").split("\n\n"):
        d = dict(l.split(" ", 1) for l in block.splitlines() if " " in l)
        br = d.get("branch", "").removeprefix("refs/heads/")
        if br not in ("main", "qa"):
            wts.append({"path": d.get("worktree"), "branch": br or "(detached)"})
    action = [r for r in rows if not r["verdict"].startswith(("FRESH", "OPEN pr")) or " OLD" in r["verdict"]
              or "STACKED" in r["verdict"]]
    out = {"checked_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "branches": rows, "extra_worktrees": wts,
           "needs_action": len(action) + len(wts), "pr_list_error": pr_err}
    if as_json:
        print(json.dumps(out, indent=2))
    else:
        print(f"branches besides main/qa: {len(rows)}; need action: {out['needs_action']}")
        if pr_err:
            print(f"WARNING open-PR list unreachable ({pr_err}): OPEN and STALE cannot be told apart")
        for r in rows:
            print(f"{r['verdict']:<28} {r['branch']}  (last {r['last']}, {r['ahead']} ahead) {r['subject']}")
        for w in wts:
            print(f"EXTRA WORKTREE {w['path']} on {w['branch']}")
        print("BRANCHES CLEAN" if not out["needs_action"] else "BRANCHES NEED ACTION")
    sys.exit(1 if out["needs_action"] else 0)


main()
