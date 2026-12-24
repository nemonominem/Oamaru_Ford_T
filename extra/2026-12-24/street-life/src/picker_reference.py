#!/usr/bin/env python3
"""Reference picker for lines.json, with a self-test (behaviour.md section 7, tests.md V-2r).

Shows the rule a build must follow, in the smallest form that can be run:
  - a line is offered only if its situation's gate and its own conditions hold in the context;
  - each (situation, speaker kind) pool is a shuffled bag: every line once before any returns;
  - a line id is not spoken again inside repeat.line_s, a situation not inside its gap_s,
    ambient lines not closer than repeat.ambient_gap_s, a slot never takes the same value twice running;
  - when nothing passes, nobody speaks.
No randomness but a seeded generator, so a run can be replayed.

Run:  python3 -I src/picker_reference.py        (standard library only)
"""
import json
import random
import re
import sys
from pathlib import Path

BANK = json.loads((Path(__file__).resolve().parent.parent / "lines.json").read_text())


def holds(gate, ctx):
    for key, want in gate.items():
        if key == "date_from":
            if ctx["date"] < want:
                return False
        elif key == "date_to":
            if ctx["date"] > want:
                return False
        elif key == "feature":
            if not set(want) <= ctx["features"]:
                return False
        elif ctx.get(key) not in want:
            return False
    return True


class Picker:
    def __init__(self, bank, seed=1914):
        self.bank, self.rng = bank, random.Random(seed)
        self.pools = {}
        for ln in bank["lines"]:
            self.pools.setdefault((ln["situation"], ln["speaker"]), []).append(ln)
        self.bags, self.last_given = {}, {}
        self.line_at, self.situation_at, self.slot_last = {}, {}, {}
        self.spoke_at = -1e9

    def _values(self, slot, speaker, ctx):
        spec = self.bank["slots"][slot]
        if "values" in spec:
            return spec["values"]
        if "by_speaker" in spec:
            return spec["by_speaker"][speaker]
        if "by_daypart" in spec:
            return spec["by_daypart"][ctx["daypart"]]
        return spec["by_weather"][ctx["weather"]]

    def pick(self, situation, speaker, ctx, now):
        """Returns (line id, sentence) or (None, reason)."""
        sit, rep = self.bank["situations"][situation], self.bank["repeat"]
        if sit.get("rude") and "rude_gags" not in ctx["features"]:
            return None, "rude switch off"
        if not holds(sit.get("gate", {}), ctx):
            return None, "gate"
        if now - self.spoke_at < rep["ambient_gap_s"]:
            return None, "someone spoke just now"
        if now - self.situation_at.get(situation, -1e9) < sit["gap_s"]:
            return None, "situation gap"
        key = (situation, speaker)
        pool = self.pools.get(key, [])

        def ok(ln):
            return holds(ln.get("when", {}), ctx) and now - self.line_at.get(ln["id"], -1e9) >= rep["line_s"]

        bag = self.bags.setdefault(key, [])
        chosen = next((ln for ln in bag if ok(ln)), None)
        if chosen is None:
            refill = [ln for ln in pool if ln not in bag]
            self.rng.shuffle(refill)
            if refill and refill[0]["id"] == self.last_given.get(key) and len(refill) > 1:
                refill.append(refill.pop(0))
            bag.extend(refill)
            chosen = next((ln for ln in bag if ok(ln)), None)
        if chosen is None:
            return None, "every line of this pool was spoken too recently"
        bag.remove(chosen)

        def put(m):
            name = m.group(1)
            pool_v = [v for v in self._values(name.lower(), speaker, ctx) if v != self.slot_last.get(name.lower())] \
                or self._values(name.lower(), speaker, ctx)
            v = self.rng.choice(pool_v)
            self.slot_last[name.lower()] = v
            return v[0].upper() + v[1:] if name[0].isupper() else v

        sentence = re.sub(r"\{([A-Za-z_]+)\}", put, chosen["text"])
        self.line_at[chosen["id"]] = self.situation_at[situation] = self.spoke_at = now
        self.last_given[key] = chosen["id"]
        return chosen["id"], sentence


def self_test():
    rng = random.Random(7)
    picker = Picker(BANK)
    sits = BANK["situations"]
    spoken, silent, sentences = [], {}, set()
    now = 0.0
    # Two hours: an hour of an ordinary Wednesday morning in Thames Street, then race day, in rain for the last part.
    while now < 7200:
        now += rng.uniform(4, 14)
        race = now >= 3600
        ctx = {
            "mode": "race" if race else "pre-race",
            "race_phase": ("before", "start", "running", "running", "running", "finished")[int((now % 600) // 100)] if race else None,
            "day": "holiday" if race else "weekday", "daypart": "afternoon" if race else "morning",
            "weather": "rainy" if now > 6300 else "sunny", "road": "wet" if now > 6300 else "dust",
            "season": "summer", "zone": rng.choice(["thames", "thames", "warehouse", "wharf"]),
            "lamps": "unlit", "shops": "shut" if race else "open", "date": "1914-02-14",
            "position": rng.choice(BANK["slots"]["position"]["values"]), "features": set(),
        }
        open_now = [s for s, v in sits.items() if holds(v.get("gate", {}), ctx) and not v.get("rude")]
        situation = rng.choice(open_now)
        speaker = rng.choice(sits[situation]["speakers"])
        line_id, text = picker.pick(situation, speaker, ctx, now)
        if line_id:
            spoken.append((now, line_id, situation, speaker, text))
            sentences.add(text)
        else:
            silent[text] = silent.get(text, 0) + 1

    problems = []
    last = {}
    for t, line_id, *_ in spoken:
        if line_id in last and t - last[line_id] < BANK["repeat"]["line_s"]:
            problems.append(f"{line_id} repeated after {t - last[line_id]:.0f} s")
        last[line_id] = t
    for (a, b) in zip(spoken, spoken[1:]):
        if b[0] - a[0] < BANK["repeat"]["ambient_gap_s"]:
            problems.append(f"two lines {b[0] - a[0]:.1f} s apart")
        if a[1] == b[1]:
            problems.append(f"{a[1]} twice running")
    rude = [x for x in spoken if BANK["situations"][x[2]].get("rude")]
    if rude:
        problems.append(f"{len(rude)} rude lines with the switch off")
    again = len(spoken) - len({x[1] for x in spoken})
    print(f"two hours of play: {len(spoken)} lines spoken, {len({x[1] for x in spoken})} different lines, "
          f"{len(sentences)} different sentences, {again} said a second time (all more than {BANK['repeat']['line_s']} s later)")
    print("silent because:", ", ".join(f"{k}: {v}" for k, v in sorted(silent.items(), key=lambda kv: -kv[1])))

    # Stress: one hot situation asked for every 12 s for 20 minutes by one kind of speaker.
    p2, got, quiet = Picker(BANK, seed=3), [], 0
    ctx = {"mode": "race", "race_phase": "running", "day": "holiday", "daypart": "afternoon", "weather": "sunny", "road": "dust",
           "season": "summer", "zone": "thames", "lamps": "unlit", "shops": "shut", "date": "1914-04-13", "position": "third", "features": set()}
    for i in range(100):
        line_id, _ = p2.pick("race.pass.watch", "farmer", ctx, i * 12.0)
        if line_id:
            got.append((i * 12.0, line_id))
        else:
            quiet += 1
    seen = {}
    for t, line_id in got:
        if line_id in seen and t - seen[line_id] < BANK["repeat"]["line_s"]:
            problems.append(f"stress: {line_id} repeated after {t - seen[line_id]:.0f} s")
        seen[line_id] = t
    print(f"stress, one speaker kind asked 100 times in 20 minutes: {len(got)} lines spoken, {quiet} times silent, no repeat inside {BANK['repeat']['line_s']} s")
    if problems:
        print(f"\n{len(problems)} problem(s):")
        for p in problems[:20]:
            print("  -", p)
        sys.exit(1)
    print("picker self-test: passed")
    print("sample:")
    for t, _, situation, speaker, text in spoken[:6] + spoken[-6:]:
        print(f"  {int(t // 60):3d} min  {situation:24s} {speaker:12s} {text}")


if __name__ == "__main__":
    self_test()
