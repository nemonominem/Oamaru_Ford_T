"""Sizes of a thing that is not flat, read off one photograph (C-203). Needs numpy.

    python3 tools/measure/camera.py tools/measure/solid/model-t.json

The file marks points of the picture and says what is known of each in space: `"at": [x, y, z]`, every coordinate a number (m) or the
name of an unknown, `"-name"` for its mirror image and `"name+0.1"` for a place beside it. Camera and unknowns are solved together, so that
the thing, seen through the camera, falls on the marked points. Unknowns shared by several points (both ends of a symmetrical part, the
height of a level edge) are what make one picture enough.

Wheels are the best marks of all: `"tyres"` has a row for each, with its middle `at`, its outside radius, half its section `tube`, and `box`,
the left, upper, right and lower edge of the tyre in the picture (`null` where something hides it). `steer` is an unknown or 0: the front
wheels are seldom straight. A foot or top of a tyre marked as a point misleads: its lowest place in the picture is not where it stands.

`"rings"` are level circles, such as the rim, belly and foot of a cask on end: middle `at`, `radius`, and `box` like a tyre's. A name with
a number may be used in `at` for casks in a row: `"rows"` in the file gives such places as sums, `{"second": ["first", "-gap"]}`.

Printed for each unknown: its value and how far it may be out (one standard deviation, for marks placed within `markPx`). An unknown that
the picture does not settle has a large one: don't use it. Points marked `"check": true` are left out of the solving, and say how good it is.

Frame: metres, +x the thing's left, +y up from the ground, +z ahead.
"""
import json, re, sys
import numpy as np

TERM = re.compile(r"^(-?)([A-Za-z]\w*)([+-][0-9.]+)?$")


def project(cam, X, size):
    """cam: eye x y z, yaw, pitch, roll, focal length in picture widths."""
    ex, ey, ez, yaw, pitch, roll, f = cam
    d = np.asarray(X, float) - np.array([ex, ey, ez])
    fw = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)])
    r = np.cross(fw, [0, 1, 0])
    r /= np.linalg.norm(r)
    u = np.cross(r, fw)
    r, u = r * np.cos(roll) + u * np.sin(roll), u * np.cos(roll) - r * np.sin(roll)
    w = d @ fw
    k = f * size[0]
    return np.stack([size[0] / 2 + k * (d @ r) / w, size[1] / 2 - k * (d @ u) / w], -1)


RING = np.linspace(0, 2 * np.pi, 120, endpoint=False)


def tyre_box(cam, middle, radius, tube, steer, size):
    """Edges of a tyre in the picture: left, upper, right, lower."""
    line = radius - tube
    ahead = np.array([np.sin(steer), 0, np.cos(steer)])
    X = np.asarray(middle, float) + line * (np.cos(RING)[:, None] * ahead + np.sin(RING)[:, None] * np.array([0, 1, 0]))
    q = project(cam, X, size)
    ex, ey, ez, yaw, pitch, _, f = cam
    fw = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)])
    r = tube * f * size[0] / ((X - np.array([ex, ey, ez])) @ fw)
    return np.array([(q[:, 0] - r).min(), (q[:, 1] - r).min(), (q[:, 0] + r).max(), (q[:, 1] + r).max()])


def ring_box(cam, middle, radius, size):
    """Edges of a level circle in the picture: left, upper, right, lower."""
    q = project(cam, np.asarray(middle, float) + radius * np.stack([np.cos(RING), 0 * RING, np.sin(RING)], 1), size)
    return np.array([q[:, 0].min(), q[:, 1].min(), q[:, 0].max(), q[:, 1].max()])


def levenberg(fun, p, steps=300):
    lam, p = 1e-2, np.array(p, float)
    e = fun(p)
    for _ in range(steps):
        J = np.stack([(fun(p + h) - e) / 1e-6 for h in np.eye(len(p)) * 1e-6], 1)
        A = J.T @ J
        s = np.linalg.lstsq(A + lam * np.diag(np.diag(A) + 1e-9), -J.T @ e, rcond=None)[0]
        e2 = fun(p + s)
        if np.isfinite(e2).all() and e2 @ e2 < e @ e:
            done = e @ e - e2 @ e2 < 1e-10 * (e @ e)
            p, e, lam = p + s, e2, lam / 3
            if done:
                break
        else:
            lam *= 4
            if lam > 1e12:
                break
    return p, e, J


def solve(spec):
    names = list(spec["unknowns"])

    def known(p):
        v = dict(zip(names, p[7:]))
        for name, parts in spec.get("rows", {}).items():
            v[name] = sum(coordinate(c, v) for c in parts)
        return v

    def coordinate(c, v):
        if isinstance(c, (int, float)):
            return c
        sign, name, plus = TERM.match(c).groups()
        return (-1 if sign else 1) * v[name] + float(plus or 0)

    def places(points, p):
        v = known(p)
        return np.array([[coordinate(c, v) for c in q["at"]] for q in points])

    used = [q for q in spec["points"] if not q.get("check")]
    px = np.array([q["px"] for q in used], float)
    weight = np.array([1 / q.get("markPx", spec.get("markPx", 1.5)) for q in used])[:, None]

    tyres = spec.get("tyres", [])

    def tyre_off(p):
        v = known(p)
        out = {}
        for t in tyres:
            middle = [coordinate(c, v) for c in t["at"]]
            box = tyre_box(p[:7], middle, coordinate(t["radius"], v), t["tube"], coordinate(t.get("steer", 0), v), spec["size"])
            out[t["name"]] = [float(a - b) for a, b in zip(box, t["box"]) if b is not None]
        for t in spec.get("rings", []):
            box = ring_box(p[:7], [coordinate(c, v) for c in t["at"]], coordinate(t["radius"], v), spec["size"])
            out[t["name"]] = [float(a - b) for a, b in zip(box, t["box"]) if b is not None]
        return out

    def cost(p):
        with np.errstate(all="ignore"):
            e = ((project(p[:7], places(used, p), spec["size"]) - px) * weight).ravel()
            rims = [a / t.get("markPx", spec.get("markPx", 1.5)) for t, o in zip(tyres + spec.get("rings", []), tyre_off(p).values()) for a in o]
            return np.concatenate([e, rims])

    start = [spec["unknowns"][n] for n in names]
    x, y, z = spec["eye"]
    best = min(
        (levenberg(cost, [x * k, y, z * k, np.arctan2(-x, -z), -0.1, 0, f * k] + start) for k in (0.7, 1, 1.5, 2.2) for f in (0.8, 1.3)),
        key=lambda r: r[1] @ r[1],
    )
    p, e, J = best
    spare = len(e) - len(p)
    # Marks worse than claimed widen every margin; better ones do not narrow it.
    scale = max(1.0, float(np.sqrt(e @ e / max(1, spare))))
    margin = np.sqrt(np.diag(np.linalg.pinv(J.T @ J))) * scale
    off = project(p[:7], places(spec["points"], p), spec["size"]) - np.array([q["px"] for q in spec["points"]], float)
    return {
        "camera": p[:7].tolist(),
        "values": {n: {"m": round(float(a), 3), "margin": round(float(b), 3)} for n, a, b in zip(names, p[7:], margin[7:])},
        "off": {q["name"]: [round(float(a), 1) for a in o] for q, o in zip(spec["points"], off)}
        | {n: [round(a, 1) for a in o] for n, o in tyre_off(p).items()},
        "scale": round(scale, 2),
        "spare": spare,
    }


if __name__ == "__main__":
    found = solve(json.load(open(sys.argv[1])))
    print("camera", np.round(found["camera"], 3).tolist(), "marks fit within", found["scale"], "of what was claimed;", found["spare"], "numbers to spare")
    for n, v in found["values"].items():
        print(f"{n:22s} {v['m']:7.3f} +- {v['margin']:.3f}")
    print("off the marks, px:", found["off"])
