#!/usr/bin/env python3
"""Build and check the street-life design data.

Reads   src/situations.json, src/parts/*.json, src/behaviour.json (if present)
Writes  lines.json, lines.md, behaviour-tables.md (if behaviour.json is present)
Exits 1 when a rule of src/WRITERS.md that a script can check is broken.

Run:  python3 -I src/build.py          (from the street-life folder; standard library only)
"""
import hashlib
import itertools
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
LOOKED_AT = {
    "main": "300474e",
    "bystanders_pull_request_94": "6a81fc0",
    "voices_pull_request_88": "ccc27ca",
    "date": "2026-12-24",
}
MAX_CHARS = 90
MAX_WORDS = 16
MIN_PER_SITUATION = 6

BANNED = [
    r"mate", r"okay", r"ok", r"guys", r"kids?", r"cool", r"awesome", r"no worries", r"movies?", r"sidewalk",
    r"trucks?", r"automobiles?", r"downtown", r"weekend", r"kiwis?", r"yeah", r"wow", r"trams?", r"tramway",
    r"electric\w*", r"wireless", r"aeroplanes?", r"pubs?", r"public house", r"bar", r"bars", r"saloon bar",
    r"registration", r"number plates?", r"mph", r"speed limit", r"petrol", r"gasoline", r"saturday market",
    r"henry", r"mayor", r"penguins?",
    # characters of the game: a bank line names none of them
    r"arthur", r"spanner", r"o'malley", r"baa-?bara", r"kensington", r"tommy", r"pritchard", r"pike", r"barnacle",
    r"finch", r"jock", r"mcallister", r"angus", r"macleod", r"alfie", r"shep", r"barnaby", r"finlayson", r"hargreaves",
]
BANNED_RE = re.compile(r"(?<![\w'])(" + "|".join(BANNED) + r")(?![\w])", re.I)
# "gas" is right for the street lamps and wrong for the car's fuel (benzine in 1914).
GAS_RE = re.compile(r"\bgas\b(?!\s+(lamp|lamps|light|lights|works))", re.I)
FORM_RE = re.compile(r"[\u2013\u2014\(\)\[\]0-9]|\bSt\.|--| - ")

# Capitalised words allowed inside a sentence. Anything else is reported: it may be a place that is not in the game
# or a person's name.
PROPER_OK = set("""
I I'm I'll I've I'd God Lord Heavens Heaven Mercy Jove Scott Sunday Monday Tuesday Wednesday Thursday Friday Saturday
Ford Fords Motor Carnival Council Borough Mail Home Mother Father Mum Dad Dunedin Christchurch Timaru Waiareka Weston
Kurow Post Office Esplanade Sabbath Christmas Easter King Empire Germany Europe England Britain British Scotch Scots
Otago Oamaru New Zealand Grandmother Grandfather Granny Grandad Mister Mrs Sir Ma'am Madam Miss Almighty Providence Lordy Gracious Crikey
""".split())


def die(problems):
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print("  -", p)
    sys.exit(1)


def slot_names(text):
    return re.findall(r"\{([A-Za-z_]+)\}", text)


def slot_values(slot, spec, speaker, when, sit_gate):
    """Every value the slot can take for this speaker under the line's and the situation's gates."""
    if "values" in spec:
        return spec["values"]
    if "by_speaker" in spec:
        return spec["by_speaker"][speaker]
    for key, gate in (("by_daypart", "daypart"), ("by_weather", "weather")):
        if key in spec:
            allowed = when.get(gate) or sit_gate.get(gate) or list(spec[key])
            return [v for k in allowed for v in spec[key][k]]
    raise KeyError(slot)


def fill(text, choice):
    def put(m):
        name = m.group(1)
        v = choice[name.lower()]
        return v[0].upper() + v[1:] if name[0].isupper() else v
    return re.sub(r"\{([A-Za-z_]+)\}", put, text)


def main():
    sit_doc = json.loads((SRC / "situations.json").read_text())
    situations, slots, speakers = sit_doc["situations"], sit_doc["slots"], sit_doc["speakers"]
    gates = sit_doc["gate_values"]
    problems, notes, lines = [], [], []
    seen_text = {}

    for part_file in sorted((SRC / "parts").glob("*.json")):
        part = json.loads(part_file.read_text())
        for sit_id, by_speaker in part["lines"].items():
            if sit_id not in situations:
                problems.append(f"{part_file.name}: unknown situation {sit_id}")
                continue
            sit = situations[sit_id]
            for speaker, entries in by_speaker.items():
                if speaker not in sit["speakers"]:
                    problems.append(f"{sit_id}: speaker {speaker} is not listed for this situation")
                    continue
                for entry in entries:
                    e = {"t": entry} if isinstance(entry, str) else dict(entry)
                    text, when, part_name = e["t"].strip(), e.get("when", {}), e.get("part")
                    where = f"{sit_id}/{speaker}: \"{text}\""
                    # structure
                    if ("parts" in sit) != (part_name is not None):
                        problems.append(f"{where}: 'part' is needed exactly where the situation has parts")
                    if part_name and part_name not in sit.get("parts", []):
                        problems.append(f"{where}: unknown part {part_name}")
                    for g, vals in when.items():
                        if g in ("date_from", "date_to"):
                            if not re.fullmatch(r"191[34]-\d\d-\d\d", str(vals)):
                                problems.append(f"{where}: {g} is not a date")
                        elif g not in gates or not isinstance(vals, list):
                            problems.append(f"{where}: unknown gate {g}")
                        elif isinstance(gates[g], list) and any(v not in gates[g] for v in vals):
                            problems.append(f"{where}: gate {g} has a value outside {gates[g]}")
                    used = [s.lower() for s in slot_names(text)]
                    for s in used:
                        if s not in slots:
                            problems.append(f"{where}: unknown slot {{{s}}}")
                        elif s not in sit["slots"]:
                            problems.append(f"{where}: slot {{{s}}} is not listed for {sit_id}")
                    # words
                    for rx, why in ((BANNED_RE, "banned word"), (GAS_RE, "'gas' not for a lamp"), (FORM_RE, "dash, bracket, digit or 'St.'")):
                        m = rx.search(text)
                        if m:
                            problems.append(f"{where}: {why} '{m.group(0)}'")
                    bare = re.sub(r"\{[A-Za-z_]+\}", "X", text)
                    for m in re.finditer(r"(?<=[a-z,;:'] )([A-Z][A-Za-z']+)", bare):
                        word = re.sub(r"'s$", "", m.group(1))
                        if word not in PROPER_OK and word != "X":
                            problems.append(f"{where}: capitalised word '{m.group(1)}' is not on the allowed list (place or person?)")
                    # size, with every slot value that can occur
                    n_fill = 1
                    if all(s in slots for s in used):
                        pools = {s: slot_values(s, slots[s], speaker, when, sit.get("gate", {})) for s in set(used)}
                        n_fill = 1
                        for p in pools.values():
                            n_fill *= len(p)
                        longest = fill(text, {s: max(p, key=len) for s, p in pools.items()})
                        if len(longest) > MAX_CHARS:
                            problems.append(f"{where}: {len(longest)} characters when filled (limit {MAX_CHARS})")
                        if len(longest.split()) > MAX_WORDS:
                            problems.append(f"{where}: {len(longest.split())} words when filled (limit {MAX_WORDS})")
                    key = re.sub(r"[^a-z{}]", "", text.lower())
                    if key in seen_text:
                        problems.append(f"{where}: same words as {seen_text[key]}")
                    seen_text[key] = f"{sit_id}/{speaker}"
                    line = {
                        "id": f"{sit_id}/{speaker}/{hashlib.sha1(text.encode()).hexdigest()[:6]}",
                        "situation": sit_id, "speaker": speaker, "text": text,
                    }
                    if part_name:
                        line["part"] = part_name
                    if when:
                        line["when"] = when
                    if sit.get("rude"):
                        line["rude"] = True
                    line["sentences"] = n_fill
                    lines.append(line)

    # per situation
    by_sit = {}
    for ln in lines:
        by_sit.setdefault(ln["situation"], []).append(ln)
    for sit_id, sit in situations.items():
        got = by_sit.get(sit_id, [])
        if len(got) < max(MIN_PER_SITUATION, sit.get("min", 0)):
            problems.append(f"{sit_id}: {len(got)} lines, needs {max(MIN_PER_SITUATION, sit.get('min', 0))}")
        for sp in sit["speakers"]:
            if sum(1 for ln in got if ln["speaker"] == sp) < 2:
                problems.append(f"{sit_id}: fewer than 2 lines for {sp}")
        for part_name in sit.get("parts", []):
            if sum(1 for ln in got if ln.get("part") == part_name) < MIN_PER_SITUATION:
                problems.append(f"{sit_id}: fewer than {MIN_PER_SITUATION} '{part_name}' lines")
        openers = {}
        for ln in got:
            first3 = " ".join(re.sub(r"[^\w{} ']", "", ln["text"].lower()).split()[:3])
            if first3 in openers and len(first3.split()) == 3:
                problems.append(f"{sit_id}: two lines open with '{first3}'")
            openers[first3] = True
        shouted = sum(1 for ln in got if "!" in ln["text"])
        if got and shouted * 3 > len(got) and not sit.get("rude"):
            problems.append(f"{sit_id}: {shouted} of {len(got)} lines carry an exclamation mark (limit one in three)")
        if sit["slots"] and got:
            share = sum(1 for ln in got if "{" in ln["text"]) / len(got)
            if share < 0.4:
                notes.append(f"{sit_id}: {share:.0%} of lines carry a slot (aim 40%)")

    if problems:
        die(problems)

    total_sentences = sum(ln["sentences"] for ln in lines)
    out = {
        "about": "Bank of spoken lines for the street people of Oamaru 1914. Built by src/build.py from src/situations.json and src/parts/*.json; do not edit by hand. Rules: src/WRITERS.md. Design: behaviour.md section 7.",
        "looked_at": LOOKED_AT,
        "counts": {"lines": len(lines), "situations": len(by_sit), "sentences_after_filling_slots": total_sentences,
                   "lines_with_a_slot": sum(1 for ln in lines if "{" in ln["text"]),
                   "rude_lines_behind_the_toggle": sum(1 for ln in lines if ln.get("rude"))},
        "repeat": sit_doc["repeat"], "speakers": speakers, "slots": slots, "gate_values": gates, "dayparts": sit_doc["dayparts"], "picker_rules": sit_doc["picker_rules"],
        "situations": {k: {kk: vv for kk, vv in v.items() if kk not in ("group", "min")} for k, v in situations.items()},
        "lines": [{k: v for k, v in ln.items() if k != "sentences"} for ln in lines],
    }
    (ROOT / "lines.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")

    # lines.md
    titles = {"A": "An ordinary day: people and the car", "B": "An ordinary day: people among themselves",
              "C": "Race day", "D": "Sunday, rain, the hours, work, and the gated sets"}
    md = ["# The line bank, to read", "",
          "Built by `src/build.py` from `src/situations.json` and `src/parts/*.json`. Do not edit this file: change the parts and rebuild. The machine copy is `lines.json`.", "",
          f"**{len(lines)} lines in {len(by_sit)} situations.** {out['counts']['lines_with_a_slot']} lines carry a slot; with every slot value filled in they make {total_sentences:,} different sentences. {out['counts']['rude_lines_behind_the_toggle']} lines sit behind the rude-gags toggle.", "",
          "Slots are in braces. A capital in the slot name puts a capital on what is filled in. The slot values, the speakers and the repeat times are in `lines.json`; the rules for writers are in `src/WRITERS.md`.", ""]
    for group in "ABCD":
        md += [f"## {titles[group]}", ""]
        for sit_id, sit in situations.items():
            if sit["group"] != group:
                continue
            got = by_sit[sit_id]
            gate = "; ".join(f"{k}: {', '.join(v) if isinstance(v, list) else v}" for k, v in sit.get("gate", {}).items()) or "none"
            md += [f"### {sit['title']} (`{sit_id}`, {len(got)} lines)", "",
                   f"When: {sit['trigger']}. Gate: {gate}. Not again for {sit['gap_s']} s." + (" **Rude-gags toggle only.**" if sit.get("rude") else ""), "",
                   "| Who | Line | Only when |", "|---|---|---|"]
            order = {s: i for i, s in enumerate(sit["speakers"])}
            for ln in sorted(got, key=lambda l: (l.get("part", ""), order[l["speaker"]])):
                when = "; ".join(f"{k}: {', '.join(v) if isinstance(v, list) else v}" for k, v in ln.get("when", {}).items())
                who = ln["speaker"].replace("_", " ") + (f", {ln['part']}" if ln.get("part") else "")
                md.append(f"| {who} | {ln['text']} | {when} |")
            md.append("")
    (ROOT / "lines.md").write_text("\n".join(md))

    print(f"lines.json: {len(lines)} lines, {len(by_sit)} situations, {total_sentences:,} sentences after filling slots")
    for n in notes:
        print("  note:", n)

    # behaviour tables
    bfile = SRC / "behaviour.json"
    if bfile.exists():
        sys.path.insert(0, str(SRC))
        import behaviour_tables  # noqa: E402  (our own file, next to this one)
        behaviour_tables.build(json.loads(bfile.read_text()), ROOT)


if __name__ == "__main__":
    main()
