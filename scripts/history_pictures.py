#!/usr/bin/env python3
"""Previews of the reference pictures for the dashboard's Research tab. Needs Pillow.

Run it when scripts/build_dashboard.py says that a picture has no preview, then publish what it wrote:
  python3 scripts/history_pictures.py [--project-files /mnt/project-files]

Reads the REF rows of main's HISTORY.md. For each picture that may be shown it writes two JPEGs to dashboard/pictures/
(not in git) and names them in dashboard/data/pictures.json (in git). The names carry a hash of the picture, so a changed
picture gets a new name. Pictures already in the list are left alone.

The published artifact is where the previews are kept. Never publish it in replace mode: that deletes them.
qa is public: never commit dashboard/pictures/, some of it has no recorded free licence.
A picture that cannot be reached from here (project files on another machine) is named and skipped.
"""
import argparse, hashlib, io, json, pathlib, subprocess, sys
from PIL import Image, ImageOps

import history_data as h
from main_tree import main_tree

OUT = h.ROOT / "dashboard" / "pictures"
LIST = h.DATA / "pictures.json"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-files", default="/mnt/project-files", type=pathlib.Path)
    ap.add_argument("--all", action="store_true", help="write every preview again, for example into a new artifact")
    args = ap.parse_args()
    tree, _ = main_tree()
    homes = {"main": tree, "qa": h.ROOT, "project": args.project_files}
    known = json.loads(LIST.read_text()) if LIST.exists() else {}
    listed, new, missed = {}, [], []
    OUT.mkdir(parents=True, exist_ok=True)
    for ref in h.reader(tree).references():
        if not h.shown(ref):
            continue
        for home, path in h.reference_files(ref):
            if not h.PICTURE.search(path):
                continue
            old = next((x for x in known.get(ref["id"], []) if x["source"] == path), None)
            file = homes[home] / path
            if not file.exists():
                missed.append(f'{ref["id"]}: {path}')
                if old:
                    listed.setdefault(ref["id"], []).append(old)
                continue
            raw = file.read_bytes()
            sha = hashlib.sha256(raw).hexdigest()[:8]
            name = f'{ref["id"].lower()}-{sha}'
            entry = old if old and old["full"] == f"{name}.jpg" else None
            if not entry or args.all:
                im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
                full, small = im.copy(), im.copy()
                full.thumbnail((2000, 2000), Image.LANCZOS)
                small.thumbnail((560, 560), Image.LANCZOS)
                full.save(OUT / f"{name}.jpg", quality=82, progressive=True)
                small.save(OUT / f"{name}-s.jpg", quality=74, progressive=True)
                entry = {"source": path, "small": f"{name}-s.jpg", "full": f"{name}.jpg", "w": full.width, "h": full.height}
                new += [entry["small"], entry["full"]]
            listed.setdefault(ref["id"], []).append(entry)
    LIST.write_text(json.dumps(listed, indent=1) + "\n")
    print(f"{sum(map(len, listed.values()))} pictures listed; {len(new)} files written to dashboard/pictures/")
    for n in new:
        print(f"  publish dashboard/pictures/{n} as pictures/{n}")
    for m in missed:
        print(f"  not reachable from here: {m}")


if __name__ == "__main__":
    main()
