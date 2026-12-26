#!/usr/bin/env python3
"""Cornices and other mouldings stand out from the wall, so a picture taken from the street shows them too high. `proud` in a record holds
what was read off the straightened picture and how far the thing stands out (in main widths); this writes the true place into `marks`.

  python3 tools/measure/settle.py [<id> ...]
"""
import json
import re
import sys

import flat

for path in [flat.HERE / f"{i}.json" for i in sys.argv[1:]] or sorted(flat.HERE.glob("*.json")):
    text = path.read_text(encoding="utf-8")
    record = json.loads(text)
    if not isinstance(record, dict):
        continue
    for name in record.get("proud", {}):
        box = flat.settle(record, name)
        text, n = re.subn(r'("marks": \{.*?"%s": )\[[^\]]*\]' % re.escape(name), lambda m: m[1] + json.dumps(box), text, count=1, flags=re.S)
        if n != 1:
            raise SystemExit(f"{path.name}: no mark {name}")
        print(f"{record['id']}, {name}: read {record['proud'][name]['read'][1::2]}, true {box[1::2]}")
    path.write_text(text, encoding="utf-8")
