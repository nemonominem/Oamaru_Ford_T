"""Parts the sleeves of a generated figure from the coat they touch (U-078), for organic_prep.py --free-sleeves.

A generator returns one surface. Where the arm of a stout man leans against his jacket the two are joined from the armpit down to the
elbow, and an arm that reaches for a wheel would drag the jacket along like a wing. On the reduced mesh, before it gets its picture:

  1. faces that are surely sleeve (the outer half of the arm, everything towards the hand) and surely coat (further inside than a sleeve is thick)
     are named by where they lie; the border between them is the cheapest cut, and a cut along a fold costs little;
  2. from ARMPIT down the mesh is opened along that border, and each side closed again with cloth of its own.

A figure whose arms stand clear is left as it is.
"""

from __future__ import annotations

import math
from collections import deque

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ARMPIT = 0.2  # where sleeve and coat part, as a share of the way from shoulder to wrist
FREE = 0.62  # past this share the arm is surely clear
INSIDE = 0.045  # further than this from the arm's line, on the side of the body, is surely coat; share of the height
GAP = 0.0015  # how far each lip steps back, share of the height: lips that touch would be welded again on import
FOLD = 9.0  # how much cheaper a cut gets for each radian that the surface folds inwards


def _shoulder(points: np.ndarray, sign: int, height: float) -> Vector:
    low = points[:, 2].min()
    x, z = points[:, 0] * sign / height, (points[:, 2] - low) / height
    ring = points[(x > 0.085) & (x < 0.125) & (z > 0.77) & (z < 0.81)]
    return Vector((sign * 0.1 * height, (ring[:, 1].min() + ring[:, 1].max()) / 2, low + 0.795 * height))


def _cut(count: int, links: list[tuple[int, int, float]], sources: set[int], sinks: set[int]) -> set[int]:
    """The nodes left on the side of `sources` by the cheapest cut (Dinic)."""
    first, last = count, count + 1
    to, room, out = [], [], [[] for _ in range(count + 2)]

    def join(a, b, ab, ba):
        out[a].append(len(to)); to.append(b); room.append(ab)
        out[b].append(len(to)); to.append(a); room.append(ba)

    for a, b, c in links:
        join(a, b, c, c)
    for i in sources:
        join(first, i, 1e9, 0.0)
    for i in sinks:
        join(i, last, 1e9, 0.0)
    while True:
        level = {first: 0}
        queue = deque([first])
        while queue:
            a = queue.popleft()
            for e in out[a]:
                if room[e] > 1e-9 and to[e] not in level:
                    level[to[e]] = level[a] + 1
                    queue.append(to[e])
        if last not in level:
            return {i for i in level if i < count}
        tried = [0] * (count + 2)
        path, a = [], first
        while True:
            if a == last:
                least = min(room[e] for e in path)
                for e in path:
                    room[e] -= least
                    room[e ^ 1] += least
                path, a = [], first
                continue
            while tried[a] < len(out[a]):
                e = out[a][tried[a]]
                if room[e] > 1e-9 and level.get(to[e], -1) == level[a] + 1:
                    break
                tried[a] += 1
            else:
                if a == first:
                    break
                e = path.pop()
                a = to[e ^ 1]
                tried[a] += 1
                continue
            path.append(e)
            a = to[e]


def _runs(edges) -> list[list]:
    """The edges as runs of vertices, open or closed (a closed run ends where it began)."""
    beside = {}
    for e in edges:
        for v in e.verts:
            beside.setdefault(v, []).append(e.other_vert(v))
    if any(len(near) > 2 for near in beside.values()):
        raise SystemExit("free sleeves: the border between sleeve and coat branches")
    runs, seen = [], set()
    for start in sorted(beside, key=lambda v: (len(beside[v]), v.co[:])):  # open runs from their ends first
        if start in seen:
            continue
        run = [start]
        seen.add(start)
        while True:
            after = next((v for v in beside[run[-1]] if v not in seen), None)
            if after is None:
                break
            run.append(after)
            seen.add(after)
        runs.append(run if len(beside[start]) == 1 else [*run, start])
    return runs


def _hanging_together(bm, seed, inside: set[int]) -> set[int]:
    """The faces of `inside` that can be reached from `seed`, plus every hole in them."""
    def reach(start, allowed):
        found, stack = {start.index}, [start]
        while stack:
            for e in stack.pop().edges:
                for f in e.link_faces:
                    if f.index not in found and allowed(f.index):
                        found.add(f.index)
                        stack.append(f)
        return found
    sleeve = reach(seed, lambda i: i in inside)
    other = max(bm.faces, key=lambda f: -abs(f.calc_center_median().x) if f.index not in sleeve else -1e9)
    coat = reach(other, lambda i: i not in sleeve)
    return {f.index for f in bm.faces if f.index not in coat}


def _towards_axis(p: Vector, start: Vector, d: Vector) -> Vector:
    return (start + d * (p - start).dot(d) - p).normalized()


def _free(bm, sign: int, wrist: Vector, height: float) -> int:
    bm.faces.ensure_lookup_table()
    bm.faces.index_update()
    bm.verts.index_update()
    points = np.array([v.co for v in bm.verts])
    shoulder = _shoulder(points, sign, height)
    way = wrist - shoulder
    length, d = way.length, way.normalized()
    outward = Vector((sign, 0, 0))
    outward = (outward - d * outward.dot(d)).normalized()
    share = lambda p: (p - shoulder).dot(d) / length
    off = lambda p: (p - shoulder - d * (p - shoulder).dot(d)).length

    sleeve, coat = set(), set()
    for f in bm.faces:
        c = f.calc_center_median()
        t = share(c)
        if (c - shoulder).dot(outward) < -INSIDE * height:
            coat.add(f.index)
        elif t > FREE and off(c) < 0.09 * height:
            sleeve.add(f.index)
        elif t > 0.15 and f.normal.dot(outward) > 0.35 and (c - shoulder).dot(outward) > -0.01 * height and off(c) < 0.075 * height:
            sleeve.add(f.index)
    links = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            a, b = e.link_faces
            inwards = max(0.0, -e.calc_face_angle_signed(0.0))
            links.append((a.index, b.index, e.calc_length() * math.exp(-FOLD * min(inwards, 0.6))))
    hand = max(bm.faces, key=lambda f: share(f.calc_center_median()) if f.index in sleeve else -1e9)
    side = _hanging_together(bm, hand, _cut(len(bm.faces), links, sleeve, coat))
    border = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0].index in side) != (e.link_faces[1].index in side)]
    border = [e for e in border if any(share(v.co) > ARMPIT for v in e.verts)]
    if not border:
        return 0
    of_sleeve = {f: f.index in side for f in bm.faces}
    before = {e for e in bm.edges if e.is_boundary}
    runs = [run for run in _runs(border) if len(run) > 2]  # one edge alone cannot open
    border = [e for e in border if any(e.verts[0] in run for run in runs)]
    # An end of an open run stays one point of both sides: there the sleeve goes on into the coat.
    ends = {v for run in runs if run[0] is not run[-1] for v in (run[0], run[-1])}
    bmesh.ops.split_edges(bm, edges=border)
    opened = [e for e in bm.edges if e.is_boundary and e not in before]
    lips = {mine: _runs([e for e in opened if of_sleeve[e.link_faces[0]] == mine]) for mine in (True, False)}
    added = 0
    for mine in (True, False):  # the sleeve's side, the coat's side
        for run in lips[mine]:
            for v in set(run) - ends:
                v.co += _towards_axis(v.co, shoulder, d) * (GAP * height if mine else -GAP * height)
            if run[0] is run[-1]:
                run = run[:-1]
            for tri in tessellate_polygon([[v.co for v in run]]):
                corner = [run[i] for i in tri]
                same = bm.faces.get(corner) if len(set(corner)) == 3 else None
                if same:  # a tooth of the border: its back would be the new face, so both go
                    bm.faces.remove(same)
                elif len(set(corner)) == 3:
                    of_sleeve[bm.faces.new(corner)] = mine
                    added += 1
    return added


def free_sleeves(obj, hands: dict) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for side, sign in (("L", 1), ("R", -1)):
        print(f"free sleeves, {side}: {_free(bm, sign, Vector(hands[side]['wrist']), hands['height'])} new faces")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
