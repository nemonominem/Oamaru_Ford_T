#!/usr/bin/env python3
"""Keep the measured sizes for the dashboard's Research tab.

  python3 scripts/measured_snapshot.py <checkout of main, after npm ci>

The register (tools/measure/register.json on main) holds the real sizes only; main's own report reads the game's sizes out
of the running tables, which needs the game's packages. So this runs that report once and keeps its answer with the commit
it was read at in dashboard/data/measured.json. The dashboard build reads the snapshot and needs no packages.
Run it after a merge that changes a size, or in any pass that has the packages installed.
"""
import json, pathlib, subprocess, sys

OUT = pathlib.Path(__file__).resolve().parent.parent / "dashboard" / "data" / "measured.json"

if len(sys.argv) != 2:
    sys.exit(__doc__)
main = pathlib.Path(sys.argv[1])
report = subprocess.run(["npx", "--no-install", "tsx", "tools/measure/report.mts", "--json"], cwd=main, capture_output=True, text=True)
try:
    objects = json.loads(report.stdout)["objects"]
except (ValueError, KeyError):
    sys.exit(f"the report gave no JSON (exit {report.returncode}); the old snapshot stays\n{report.stderr[-1500:]}")
commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=main, capture_output=True, text=True).stdout.strip()
OUT.write_text(json.dumps({"commit": f"main {commit}", "objects": objects}, ensure_ascii=False, indent=1) + "\n")
print(f"{len(objects)} objects measured at main {commit}")
