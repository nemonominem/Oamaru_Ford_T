"""Finds the hands of a generated figure and the joints inside them (U-072), for figures whose hands must hold something.

    measure(points, edges) -> {"L": {...}, "R": {...}}      called by organic_prep.py --hands; stored as hands.json beside the source
    fists(points)          -> the same without fingers       called by --fists, for hands that are closed already

Works on the raw mesh (~1M triangles, A-pose, Blender axes, facing -Y), where the fingers are still sharp:
  1. the hand is what lies within HAND of the fingertip that sticks out furthest; distances are walked along the surface from
     a ring round the forearm, and the four places furthest along are the tips of the fingers; of the next few the thumb is the one
     furthest to the front (a bent finger has a knuckle that stands out as far as a thumb);
  2. the hand's own frame: d along the forearm towards the fingertips, g across the knuckles towards the index finger, n out of the
     palm, which d, g and the side of the body settle (the thumb of a half-closed hand hangs level with the fingertips);
  3. a finger's joints lie at anatomical shares of its length (JOINTS: distances from the tip along d in a hand of 1.78 m), the end and
     middle joints halfway between the skin of its back and of its pad, which are never fused to a neighbour as its sides are, the
     knuckle KNUCKLE_DEEP under the back of the hand;
  4. the thumb stands clear, so its joints are the middles of rings round it at set distances from its tip;
  5. the wrist is on the axis of the cuff, just inside its edge.
Positions are in the source's own coordinates; lengths scale with the figure's height.
"""

from __future__ import annotations

import heapq

import numpy as np

HEIGHT = 1.78  # the figure all lengths below are given for, metres
HAND = 0.14
# Distance back from the tip along the hand, for the end, middle and knuckle joints.
JOINTS = {
    "index": (0.014, 0.038, 0.084),
    "middle": (0.015, 0.043, 0.093),
    "ring": (0.015, 0.042, 0.088),
    "pinky": (0.014, 0.034, 0.072),
}
KNUCKLE_DEEP = 0.012
THUMB = (0.026, 0.056)  # along the skin from its tip: end joint, knuckle
THUMB_REACH = 0.16  # its tip is further than this from the ring round the forearm
WRIST_FROM_MIDDLE_TIP = 0.158
FIST = 0.058  # share of the height, from the wrist to the knuckles of a closed hand
FIST_HALF = 0.03  # half its width


def _unit(v):
    return v / np.linalg.norm(v)


class _Surface:
    """Distances along the edges of part of a mesh."""

    def __init__(self, points, edges):
        self.points = points
        self.near = [[] for _ in points]
        for (a, b), length in zip(edges, np.linalg.norm(points[edges[:, 0]] - points[edges[:, 1]], axis=1)):
            self.near[a].append((int(b), float(length)))
            self.near[b].append((int(a), float(length)))

    def distances(self, sources):
        far = np.full(len(self.points), np.inf)
        heap = [(0.0, int(i)) for i in sources]
        far[list(sources)] = 0.0
        while heap:
            x, i = heapq.heappop(heap)
            if x > far[i]:
                continue
            for j, length in self.near[i]:
                if x + length < far[j]:
                    far[j] = x + length
                    heapq.heappush(heap, (x + length, j))
        return far

    def summits(self, height, count, flat):
        """The `count` highest places of `height` (distance values), none of them on the slope of a higher one."""
        left = np.where(np.isfinite(height), height, -1.0)
        out = []
        for _ in range(count):
            top = int(left.argmax())
            out.append(top)
            left[self.distances([top]) < flat] = -1
            seen, stack = {top}, [top]
            while stack:
                a = stack.pop()
                for b, _length in self.near[a]:
                    if b not in seen and height[b] <= height[a] + 1e-4:
                        seen.add(b)
                        stack.append(b)
                        left[b] = -1
        return out


def _side(points, edges, height: float, sign: int) -> dict:
    k = height / HEIGHT
    top = points[:, 2].max()
    reach = points[(points[:, 0] * sign).argmax()]
    up_arm = _unit(np.array([sign * 0.1 * height, 0.0, top - 0.2 * height]) - reach)
    mine = np.where(np.linalg.norm(points - reach, axis=1) < HAND * height)[0]
    number = np.full(len(points), -1)
    number[mine] = np.arange(len(mine))
    inner = number[edges]
    hand = _Surface(points[mine], inner[(inner >= 0).all(1)])
    P = hand.points
    along = (P - reach) @ up_arm
    off = np.linalg.norm(P - reach - np.outer(along, up_arm), axis=1)
    ring = np.where((along > 0.115 * height) & (along < 0.125 * height) & (off < 0.06 * height))[0]
    walk = hand.distances(ring)
    found = hand.summits(walk, 8, 0.03 * k)
    skin_of_hand = P[np.isfinite(walk)]  # a coat or trouser leg close by is within reach too, but not joined to the forearm here
    thumb_tip = min((i for i in found[4:] if walk[i] > THUMB_REACH * k), key=lambda i: P[i][1])  # an A-pose carries it in front
    tips = P[[*found[:4], thumb_tip]]

    d = -up_arm
    fingers, thumb = np.arange(4), 4
    spread = tips[fingers] - tips[fingers].mean(0)
    axis = np.linalg.svd(spread - np.outer(spread @ d, d))[2][0]
    axis = axis if axis @ np.array([0.0, -1.0, 0.0]) > 0 else -axis  # an A-pose carries the index finger in front
    g = _unit(axis - d * (axis @ d))
    n = sign * np.cross(d, g)  # a left and a right hand mirror each other

    out = {"d": d, "g": g, "n": n, "fingers": {}}
    for name, i in zip(("index", "middle", "ring", "pinky"), sorted(fingers, key=lambda i: -(tips[i] @ g))):
        tip = tips[i]
        rel = skin_of_hand - tip
        column = rel[np.abs(rel @ g) < 0.004 * k]
        chain = []
        for back in JOINTS[name]:
            level = column[np.abs(column @ d + back * k) < 0.003 * k]
            skin = level @ n
            deep = KNUCKLE_DEEP * k if back == JOINTS[name][2] else (np.clip(skin, None, skin.min() + 0.03 * k).max() - skin.min()) / 2
            chain.append(tip - d * back * k + n * (skin.min() + deep))
        out["fingers"][name] = [*chain[::-1], tip]
    walk = hand.distances([int(np.argmin(np.linalg.norm(P - tips[thumb], axis=1)))])
    end, knuckle = (P[np.abs(walk - r * k) < 0.0015 * k].mean(0) for r in THUMB)
    out["fingers"]["thumb"] = [end, tips[thumb]]

    middle = out["fingers"]["middle"][-1]
    level = skin_of_hand[np.abs((skin_of_hand - middle) @ d + WRIST_FROM_MIDDLE_TIP * k) < 0.003 * k]
    level = level[np.linalg.norm(level - np.median(level, axis=0), axis=1) < 0.05 * k]
    wrist = (level.min(0) + level.max(0)) / 2
    base = knuckle + _unit(wrist - knuckle) * 0.04 * k
    out["fingers"]["thumb"] = [base, knuckle, *out["fingers"]["thumb"]]
    out["wrist"] = wrist
    return out


plain = lambda v: [round(float(c), 5) for c in v]


def fists(points) -> dict:
    """The hands of a figure made with closed fists: the frame (its fingers cannot be told apart, and need not be) and the wrist."""
    height = float(np.ptp(points[:, 2]))
    out = {"height": round(height, 5)}
    for side, sign in (("L", 1), ("R", -1)):
        reach = points[(points[:, 0] * sign).argmax()]
        d = _unit(reach - np.array([sign * 0.1 * height, 0.0, points[:, 2].max() - 0.2 * height]))
        rel = points - (reach - np.array([sign * FIST_HALF * height, 0.0, 0.0]))  # the widest place is the outside of the cuff or the hand
        arm = points[np.linalg.norm(rel - np.outer(rel @ d, d), axis=1) < 1.2 * FIST_HALF * height]
        g = np.array([0.0, -1.0, 0.0])  # an A-pose carries the index finger in front
        g = _unit(g - d * (d @ g))
        n = sign * np.cross(d, g)
        fist = arm[arm @ d > (arm @ d).max() - FIST * height]
        middle = lambda way: (fist @ way).min() / 2 + (fist @ way).max() / 2
        wrist = d * ((arm @ d).max() - FIST * height) + g * middle(g) + n * middle(n)
        out[side] = {"d": plain(d), "g": plain(g), "n": plain(n), "wrist": plain(wrist)}
    return out


def measure(points, edges) -> dict:
    """points: (n, 3) welded vertices; edges: (m, 2) vertex numbers. Returns plain lists, ready for JSON."""
    height = float(np.ptp(points[:, 2]))
    out = {"height": round(height, 5)}
    for side, sign in (("L", 1), ("R", -1)):
        m = _side(points, edges, height, sign)
        out[side] = {**{key: plain(m[key]) for key in ("d", "g", "n", "wrist")},
                     "fingers": {name: [plain(p) for p in chain] for name, chain in m["fingers"].items()}}
    return out
