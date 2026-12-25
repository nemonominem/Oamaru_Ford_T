"""Corrections to a raw image-to-3D download, applied by organic_prep.py (--retouch FILE.json) before the mesh is
reduced. Generators get proportions and small colours wrong (a lower face 13 % too short, grey irises); a new
generation costs credits and moves every other detail, so the correction is a table, repeatable and adjustable.

All positions are fractions of the model's height in the prepared frame: x = the figure's left (+), y = depth
(Blender; the figure faces -y), z = up from the soles. Tables are [[z, value], ...], interpolated with a monotone
cubic, constant outside their range.

{
  "reshape": {
    "from": 0.905,                      only vertices above this height move
    "axisY": 0.006,                     depth of the vertical axis that "scale" shrinks towards
    "lift":  [[z, dz], ...],            vertical displacement by height
    "scale": [[z, s], ...],             horizontal scale by height
    "scaleDepth": true,                 false = only the width is scaled and the profile keeps its depth
    "bumps": [{"at": [x, z], "radius": [rx, rz], "move": [dx, dy, dz], "yMax": y}]    local push, gaussian falloff
  },
  "textureSize": 4096,                  enlarge the texture first, for lines finer than its texels
  "paint": [                            in order, on the base-colour texture, in CIE Lab
    {"name": "...",
     "where": {"x": [lo, hi], "absX": [lo, hi], "y": [lo, hi], "z": [lo, hi], "ball": [x, z, r],
               "up": [lo, hi],                        how far the surface faces up: 1 = up, -1 = down (under a fringe)
               "not": [ {same keys}, ... ],
               "fade": d},                            the box edges and ball fade out over this distance (default: hard)
                                                      positions are those of the RAW shape, before "reshape"
     "match": {"L": [lo, hi], "chroma": [lo, hi], "hue": [lo, hi]},   hue in degrees; soft edges of "soft"
     "soft": {"L": 6, "chroma": 4, "hue": 8},
     "to": {"L": v, "a": v, "b": v}  |  "add": {"L": v, "a": v, "b": v}  |  "fillFrom": {"ring": r2, "minA": 14},
     "grain": {"cell": [x, y, z], "L": v},      with "add"/"to": lightness varies by +-v, in cells of that size (hair)
     "lines": [{"path": [[x, z], ...], "width": w, "depth": dL}, ...]     creases drawn across the front: dark in the
                                                middle, a little light on both sides, fading out at the ends
     "spots": [[x, z, r, dL], ...]}             freckles and moles
  ],
  "finish": [ ... ]                     the same kind of steps, on the reduced model's baked texture; positions are then
                                        those AFTER "reshape". For faults the reduction itself makes: a thin overhang
                                        (a fringe) whose underside catches the colour of the skin behind it.
}
"""

from __future__ import annotations

import numpy as np

_M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
_W = np.array([0.9505, 1.0, 1.089])


def to_lab(rgb):
    c = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    x = c @ _M.T / _W
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def from_lab(lab):
    fy = (lab[..., 0] + 16) / 116
    f = np.stack([fy + lab[..., 1] / 500, fy, fy - lab[..., 2] / 200], -1)
    x = np.where(f > 0.20689, f ** 3, (f - 16 / 116) / 7.787) * _W
    c = np.clip(x @ np.linalg.inv(_M).T, 0, 1)
    return np.clip(np.where(c > 0.0031308, 1.055 * c ** (1 / 2.4) - 0.055, 12.92 * c), 0, 1)


def curve(table, t):
    """Monotone cubic (Fritsch-Carlson) through [[t, value], ...]; constant outside."""
    xs, ys = (np.array(c, float) for c in zip(*sorted(table)))
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.zeros_like(ys)
    same = d[:-1] * d[1:] > 0
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    m[1:-1][same] = ((w1 + w2)[same]) / (w1[same] / d[:-1][same] + w2[same] / d[1:][same])
    t = np.clip(t, xs[0], xs[-1])
    i = np.clip(np.searchsorted(xs, t, side="right") - 1, 0, len(h) - 1)
    u = (t - xs[i]) / h[i]
    return ((1 + 2 * u) * (1 - u) ** 2 * ys[i] + u * (1 - u) ** 2 * h[i] * m[i]
            + u * u * (3 - 2 * u) * ys[i + 1] + u * u * (u - 1) * h[i] * m[i + 1])


def reshape(v, spec):
    """v: vertex positions as height fractions (n, 3). Returns the moved positions."""
    out = v.copy()
    on = v[:, 2] > spec["from"]
    p = v[on]
    q = p.copy()
    if "scale" in spec:
        s = curve(spec["scale"], p[:, 2])
        q[:, 0] = p[:, 0] * s
        if spec.get("scaleDepth", True):
            q[:, 1] = spec["axisY"] + (p[:, 1] - spec["axisY"]) * s
    if "lift" in spec:
        q[:, 2] += curve(spec["lift"], p[:, 2])
    for b in spec.get("bumps", []):
        w = np.exp(-((p[:, 0] - b["at"][0]) / b["radius"][0]) ** 2 - ((p[:, 2] - b["at"][1]) / b["radius"][1]) ** 2)
        w *= np.clip((b["yMax"] - p[:, 1]) / 0.02, 0, 1)
        q += w[:, None] * np.array(b["move"])
    out[on] = q
    return out


def position_map(tri_pos, tri_uv, size, n=10):
    """Where each texel sits on the model: triangle corners (m, 3, 4: x, y, z and the normal's z) and UVs (m, 3, 2)
    -> (the same four values for each texel, known).
    Texel rows run from the bottom, as in Blender's pixel buffer."""
    w, h = size
    pos = np.zeros((h, w, 4), np.float32)
    known = np.zeros((h, w), bool)
    for i in range(n + 1):
        for j in range(n + 1 - i):
            b = np.array([i, j, n - i - j], np.float32) / n
            p, q = np.einsum("j,ijk->ik", b, tri_pos), np.einsum("j,ijk->ik", b, tri_uv)
            y, x = np.clip((q[:, 1] * h).astype(int), 0, h - 1), np.clip((q[:, 0] * w).astype(int), 0, w - 1)
            pos[y, x], known[y, x] = p, True
    for _ in range(4):  # grow over chart edges, which texture filtering reads
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, step, axis)
            new = k & ~known
            pos[new] = np.roll(pos, step, axis)[new]
            known |= new
    return pos, known


def _within(value, bounds, soft):
    lo, hi = bounds
    s = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    return s((value - lo) / soft + 0.5) * s((hi - value) / soft + 0.5)


def _zone(pos, where):
    """How far each texel belongs to the zone, 0..1."""
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    fade = where.get("fade", 0)
    inside = (lambda d: np.clip(d / fade, 0, 1)) if fade else (lambda d: (d >= 0).astype(float))
    m = np.ones(x.shape)
    for key, val in (("x", x), ("absX", np.abs(x)), ("y", y), ("z", z), ("up", pos[..., 3])):
        if key in where:
            m *= inside(val - where[key][0]) * inside(where[key][1] - val)
    if "ball" in where:
        cx, cz, r = where["ball"]
        m *= inside(r - np.hypot(x - cx, z - cz))
    for hole in where.get("not", []):
        m *= 1 - _zone(pos, hole)
    return m


def _blur(m):
    for axis in (0, 1):
        m = (np.roll(m, 1, axis) + 2 * m + np.roll(m, -1, axis)) / 4
    return m


def _grain(pos, cell):
    """Smooth noise, -1..1, fixed in the model's space, so it does not depend on the texture's size or layout."""
    p = pos[..., :3] / np.array(cell, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    total = np.zeros(pos.shape[:-1])
    for corner in np.ndindex(2, 2, 2):
        c = i + np.array(corner)
        n = (c[..., 0] * 73856093 ^ c[..., 1] * 19349663 ^ c[..., 2] * 83492791) & 0x7FFFFFFF
        n = (n * 1103515245 + 12345) & 0x7FFFFFFF
        total += ((n >> 8) % 1024) / 511.5 * np.prod(np.where(corner, f, 1 - f), axis=-1)
    return total - 1


def _crease(pos, line):
    """Lightness change of one crease, from the distance to its path seen from the front."""
    path = np.array(line["path"], float)
    q = pos[..., [0, 2]]
    ends = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    best, along = np.full(q.shape[:-1], np.inf), np.zeros(q.shape[:-1])
    for a, b, start in zip(path[:-1], path[1:], ends):
        d = b - a
        t = np.clip(((q - a) @ d) / (d @ d), 0, 1)
        dist = np.hypot(*np.moveaxis(q - a - t[..., None] * d, -1, 0))
        near = dist < best
        best[near], along[near] = dist[near], (start + t * np.hypot(*d))[near] / ends[-1]
    u = best / line["width"]
    fade = np.clip(np.minimum(along, 1 - along) / 0.25, 0, 1) * 0.85 + 0.15
    return line["depth"] * fade * (-np.exp(-u ** 2) + 0.3 * np.exp(-((u - 2) / 0.8) ** 2))


def paint(rgb, pos, known, steps, log=print):
    """rgb: (h, w, 3) floats 0..1 (sRGB). Returns the corrected texture."""
    lab = to_lab(rgb)
    out = lab.copy()
    chroma, hue = np.hypot(lab[..., 1], lab[..., 2]), np.degrees(np.arctan2(lab[..., 2], lab[..., 1]))
    for step in steps:
        w = known * _zone(pos, step["where"])
        zone = w > 0
        for key, val in (("L", lab[..., 0]), ("chroma", chroma), ("hue", hue)):
            if key in step.get("match", {}):
                w *= _within(val, step["match"][key], step.get("soft", {}).get(key, 6))
        if "fillFrom" in step:
            cx, cz, r = step["where"]["ball"]
            f = step["fillFrom"]
            ring = known & (_zone(pos, {**step["where"], "ball": [cx, cz, f["ring"]]}) > 0) & ~zone & (lab[..., 1] > f["minA"])
            ys, xs = np.nonzero(zone)
            src, col = pos[ring][:, :3], lab[ring]
            for yy, xx in zip(ys, xs):
                d2 = ((src - pos[yy, xx, :3]) ** 2).sum(1) + (0.1 * r) ** 2
                k = 1 / d2 ** 1.5
                edge = np.clip((r - np.hypot(pos[yy, xx, 0] - cx, pos[yy, xx, 2] - cz)) / (0.25 * r), 0, 1)
                out[yy, xx] = out[yy, xx] * (1 - edge) + (col * k[:, None]).sum(0) / k.sum() * edge
            log(f"retouch {step['name']}: {len(ys)} texels filled from {len(src)}")
            continue
        w = _blur(w) * known
        if "lines" in step or "spots" in step:
            on = w > 0
            dl = sum((_crease(pos[on], line) for line in step.get("lines", [])), np.zeros(int(on.sum())))
            for x, z, r, drop in step.get("spots", []):
                dl -= drop * np.exp(-(np.hypot(pos[on][:, 0] - x, pos[on][:, 2] - z) / r) ** 4)
            dl *= w[on]
            out[on, 0] += dl
            out[on, 1] -= 0.15 * np.minimum(dl, 0)   # a crease in skin is redder than its surroundings
            log(f"retouch {step['name']}: {int((dl < -1).sum())} texels")
            continue
        if "grain" in step:
            on = w > 0
            out[on, 0] += w[on] * step["grain"]["L"] * _grain(pos[on], step["grain"]["cell"])
        for i, key in enumerate(("L", "a", "b")):
            if key in step.get("to", {}):
                out[..., i] += w * (step["to"][key] - out[..., i])
            if key in step.get("add", {}):
                out[..., i] += w * step["add"][key]
        log(f"retouch {step['name']}: {int((w > 0.5).sum())} texels")
    return np.where(known[..., None], from_lab(out), rgb)
