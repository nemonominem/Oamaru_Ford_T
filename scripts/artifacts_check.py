#!/usr/bin/env python3
"""Validate ARTIFACTS.json (schema artifacts-contract/1) and, with --md, print it as a table.

The registry at the project root is the only authority on which published
artifacts belong to the project and which are live. Its rules are in the file
itself, under contract.rules. Run this after every edit of the file:

    python3 scripts/artifacts_check.py          # exit 0 if valid, 1 with the errors if not
    python3 scripts/artifacts_check.py --md     # also print a Markdown table for reading

Standard library only, so it runs in any harness.
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = ROOT / "ARTIFACTS.json"
STATUS = ("live", "frozen", "superseded", "retired")
FIELDS = ("id", "title", "url", "slug", "kind", "purpose", "status", "superseded_by",
          "sources", "written_by", "publish_procedure", "visibility", "last_updated", "notes")
ISO = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
SRC = re.compile(r"^(repo|project-files|device):\S")


def check(reg):
    errs = []
    if reg.get("schema") != "artifacts-contract/1":
        errs.append("schema must be 'artifacts-contract/1'")
    for k in ("project", "updated", "updated_by", "contract", "artifacts"):
        if k not in reg:
            errs.append(f"missing top-level key: {k}")
    if not ISO.match(str(reg.get("updated", ""))):
        errs.append("updated must be UTC, YYYY-MM-DDTHH:MM:SSZ")
    arts = reg.get("artifacts", [])
    ids = [a.get("id") for a in arts]
    for a in arts:
        i = a.get("id", "?")
        for f in FIELDS:
            if f not in a:
                errs.append(f"{i}: missing field {f}")
        for f in set(a) - set(FIELDS):
            errs.append(f"{i}: unknown field {f}")
        if not re.match(r"^[a-z0-9]+(-[a-z0-9]+)*$", str(i)):
            errs.append(f"{i}: id must be kebab-case")
        if ids.count(i) > 1:
            errs.append(f"{i}: duplicate id")
        if a.get("status") not in STATUS:
            errs.append(f"{i}: status must be one of {', '.join(STATUS)}")
        sb = a.get("superseded_by")
        if a.get("status") == "superseded":
            if sb not in ids or sb == i:
                errs.append(f"{i}: superseded_by must name another record's id")
        elif sb is not None:
            errs.append(f"{i}: superseded_by must be null unless status is superseded")
        if a.get("url") is not None and not str(a["url"]).startswith("https://"):
            errs.append(f"{i}: url must be https or null")
        if a.get("url") is None and a.get("status") != "live":
            errs.append(f"{i}: only a live record awaiting its first publish may have no url")
        lu = a.get("last_updated")
        if lu is not None and not ISO.match(str(lu)):
            errs.append(f"{i}: last_updated must be UTC, YYYY-MM-DDTHH:MM:SSZ, or null")
        if not isinstance(a.get("sources"), list):
            errs.append(f"{i}: sources must be a list")
        else:
            for s in a["sources"]:
                if not SRC.match(str(s)):
                    errs.append(f"{i}: source '{s}' must start with repo:, project-files: or device:")
                elif s.startswith("repo:") and not (ROOT / s[5:]).exists():
                    errs.append(f"{i}: source '{s}' does not exist in the repo")
        if not str(a.get("purpose", "")).strip():
            errs.append(f"{i}: purpose is empty")
    # Granular items are not recorded one by one: each kind names the main artifact that is its source of truth.
    for n, c in enumerate(reg.get("covered_elsewhere", [])):
        for f in ("items", "source_of_truth", "where"):
            if not str(c.get(f, "")).strip():
                errs.append(f"covered_elsewhere[{n}]: missing {f}")
        if c.get("source_of_truth") not in ids:
            errs.append(f"covered_elsewhere[{n}]: source_of_truth must name a record's id")
        elif next(a for a in arts if a["id"] == c["source_of_truth"])["status"] != "live":
            errs.append(f"covered_elsewhere[{n}]: source_of_truth must be a live record")
    return errs


def md(reg):
    out = [f"# Artifacts registry: {reg['project']}", "",
           f"Updated {reg['updated']} by {reg['updated_by']}", "",
           "| Status | Artifact | Purpose | Written by | Last updated |", "|---|---|---|---|---|"]
    for a in sorted(reg["artifacts"], key=lambda a: STATUS.index(a["status"])):
        name = f"[{a['title']}]({a['url']})" if a["url"] else a["title"]
        st = a["status"] + (f" → {a['superseded_by']}" if a["superseded_by"] else "")
        out.append(f"| {st} | {name} | {a['purpose']} | {a['written_by']} | {a['last_updated'] or 'not yet'} |")
    if reg.get("covered_elsewhere"):
        out += ["", "Covered elsewhere (not recorded here; the named artifact is the source of truth):", ""]
        out += [f"- {c['items']}: {c['source_of_truth']} ({c['where']})" for c in reg["covered_elsewhere"]]
    return "\n".join(out)


if __name__ == "__main__":
    try:
        reg = json.loads(PATH.read_text())
    except (OSError, ValueError) as e:
        sys.exit(f"{PATH}: cannot read as JSON: {e}")
    errs = check(reg)
    if errs:
        print(f"{PATH.name}: {len(errs)} error(s)")
        for e in errs:
            print("  -", e)
        sys.exit(1)
    n = {s: sum(a["status"] == s for a in reg["artifacts"]) for s in STATUS}
    print(f"{PATH.name}: valid, " + ", ".join(f"{v} {k}" for k, v in n.items()))
    if "--md" in sys.argv:
        print()
        print(md(reg))
