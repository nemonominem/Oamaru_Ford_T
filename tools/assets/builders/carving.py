"""Carved stone figures (C-228): a body built up of rounded lumps that run into one another, as in clay.

The spec's `carving` is a list of lumps in game axes (+X right, +Y up, +Z to the front), in metres:

    egg    at, r [x, y, z], turn [degrees about x, y, z]
    limb   points [x, y, z, radius], one after another
    block  at, half [x, y, z], round
    turned at, profile [radius, height] from below, tilt [degrees about x, z]

Every lump may have `blend` (metres over which it runs into what is there), `cut` (it is taken away instead) and `mirror` (once more at -x).
The lumps give the distance to the surface at every point of a grid; the surface is drawn round it, thinned to the budget, and each corner is
darkened by how deep it lies, as dust and shade do on marble.
"""

from __future__ import annotations

import bmesh
import bpy
import numpy as np

from .common import make_material, srgb_hex_to_linear


def egg(at, r, turn=(0, 0, 0), blend=0.03, **more):
    return dict(shape="egg", at=list(at), r=list(r), turn=list(turn), blend=blend, **more)


def limb(points, blend=0.025, **more):
    return dict(shape="limb", points=[list(p) for p in points], blend=blend, **more)


def block(at, half, turn=(0, 0, 0), round=0.01, blend=0.01, **more):
    return dict(shape="block", at=list(at), half=list(half), turn=list(turn), round=round, blend=blend, **more)


def smooth_line(p, n):
    """A line that runs smoothly through the points `p`, with `n` pieces between two of them."""
    q = [p[0]] + list(p) + [p[-1]]
    out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
        for k in range(n):
            t = k / n
            out.append(
                [
                    0.5
                    * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t**3)
                    for j in range(3)
                ]
            )
    return out + [list(p[-1])]


def _turned_axes(degrees):
    rx, ry, rz = np.radians(degrees)
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    x = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return z @ y @ x


def _egg(p, lump):
    r = np.array(lump["r"], np.float32)
    q = (p - np.array(lump["at"], np.float32)) @ _turned_axes(lump.get("turn", (0, 0, 0))).astype(np.float32)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def _limb(p, lump):
    best = None
    points = lump["points"]
    for a, b in zip(points, points[1:]):
        start, along = np.array(a[:3], np.float32), np.array(b[:3], np.float32) - np.array(a[:3], np.float32)
        t = np.clip(((p - start) @ along) / max(float(along @ along), 1e-9), 0, 1)
        d = np.linalg.norm(p - start - t[..., None] * along, axis=-1) - (a[3] + (b[3] - a[3]) * t)
        best = d if best is None else np.minimum(best, d)
    return best


def _block(p, lump):
    round_ = lump.get("round", 0.01)
    q = (p - np.array(lump["at"], np.float32)) @ _turned_axes(lump.get("turn", (0, 0, 0))).astype(np.float32)
    q = np.abs(q) - np.array(lump["half"], np.float32) + round_
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - round_


def _turned(p, lump):
    tx, tz = lump.get("tilt", (0, 0))
    q = (p - np.array(lump["at"], np.float32)) @ _turned_axes((tx, 0, tz)).astype(np.float32)
    sx, sz = lump.get("oval", (1, 1))
    r, y = np.hypot(q[..., 0] / sx, q[..., 2] / sz), q[..., 1]
    outline = [(0, lump["profile"][0][1]), *lump["profile"], (0, lump["profile"][-1][1])]
    far, inside = np.full(r.shape, np.inf, np.float32), np.zeros(r.shape, bool)
    for (r0, y0), (r1, y1) in zip(outline, outline[1:]):
        ex, ey = r1 - r0, y1 - y0
        t = np.clip(((r - r0) * ex + (y - y0) * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
        far = np.minimum(far, np.hypot(r - r0 - t * ex, y - y0 - t * ey))
        if ey:
            crossed = ((y0 <= y) != (y1 <= y)) & (r < r0 + (y - y0) * ex / ey)
            inside ^= crossed
    return np.where(inside, -far, far)


SHAPES = {"egg": _egg, "limb": _limb, "block": _block, "turned": _turned}


def _mirrored(lump):
    m = {**lump, "mirror": False}
    if "points" in lump:
        m["points"] = [[-p[0], *p[1:]] for p in lump["points"]]
    if "at" in lump:
        m["at"] = [-lump["at"][0], *lump["at"][1:]]
    if "turn" in lump:
        m["turn"] = [lump["turn"][0], -lump["turn"][1], -lump["turn"][2]]
    return m


def _extent(lump):
    if "points" in lump:
        pts = np.array(lump["points"])
        return (pts[:, :3] - pts[:, 3:]).min(0), (pts[:, :3] + pts[:, 3:]).max(0)
    at = np.array(lump["at"])
    if "profile" in lump:
        reach = np.full(3, max(max(abs(r), abs(y)) for r, y in lump["profile"]) * 1.2)
    else:
        reach = np.abs(_turned_axes(lump.get("turn", (0, 0, 0)))) @ np.array(lump.get("r") or lump["half"])
    return at - reach, at + reach


def field(lumps, step):
    """Distances on a grid round all lumps: (grid, its first corner)."""
    lumps = [m for lump in lumps for m in ([lump, _mirrored(lump)] if lump.get("mirror") else [lump])]
    solid = [_extent(lump) for lump in lumps if not lump.get("cut")]
    lo = np.min([a for a, _ in solid], 0) - 4 * step
    hi = np.max([b for _, b in solid], 0) + 4 * step
    size = np.ceil((hi - lo) / step).astype(int) + 1
    axes = [lo[i] + step * np.arange(size[i]) for i in range(3)]
    grid = np.full(size, 1.0, np.float32)
    for lump in lumps:
        blend = lump.get("blend", 0.01)
        a, b = _extent(lump)
        # Only the part of the grid that the lump can reach.
        cut = [
            slice(max(0, int((a[i] - 3 * blend - 4 * step - lo[i]) / step)), max(0, int((b[i] + 3 * blend + 4 * step - lo[i]) / step) + 2))
            for i in range(3)
        ]
        p = np.stack(np.meshgrid(*[axes[i][cut[i]] for i in range(3)], indexing="ij"), -1).astype(np.float32)
        if not p.size:
            continue
        d = SHAPES[lump["shape"]](p, lump)
        was = grid[tuple(cut)]
        if lump.get("cut"):
            h = np.clip(0.5 - 0.5 * (was + d) / blend, 0, 1)
            grid[tuple(cut)] = was + (-d - was) * h + blend * h * (1 - h)
        else:
            h = np.clip(0.5 + 0.5 * (was - d) / blend, 0, 1)
            grid[tuple(cut)] = was + (d - was) * h - blend * h * (1 - h)
    return grid, lo


def surface(grid, lo, step):
    """Corners and four-sided faces where the distance is nought (surface nets)."""
    inside = grid < 0
    count = sum(
        inside[i : grid.shape[0] - 1 + i, j : grid.shape[1] - 1 + j, k : grid.shape[2] - 1 + k].astype(np.int8)
        for i in (0, 1)
        for j in (0, 1)
        for k in (0, 1)
    )
    cells = np.argwhere((count > 0) & (count < 8))
    number = np.full(count.shape, -1, np.int64)
    number[tuple(cells.T)] = np.arange(len(cells))
    total, n = np.zeros((len(cells), 3)), np.zeros(len(cells))
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = tuple(v + (i == axis) for i, v in enumerate(a))
            da = grid[tuple((cells + a).T)]
            db = grid[tuple((cells + b).T)]
            hit = (da < 0) != (db < 0)
            t = np.where(hit, da / np.where(da == db, 1, da - db), 0)
            point = np.array(a) + np.eye(3)[axis] * t[:, None]
            total += np.where(hit[:, None], point, 0)
            n += hit
    verts = lo + step * (cells + total / n[:, None])
    faces = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        first = [slice(None)] * 3
        second = [slice(None)] * 3
        first[axis], second[axis] = slice(0, -1), slice(1, None)
        a, b = inside[tuple(first)], inside[tuple(second)]
        edges = np.argwhere(a != b)
        edges = edges[(edges[:, u] > 0) & (edges[:, v] > 0)]
        flip = a[tuple(edges.T)]
        eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        quad = np.stack([number[tuple((edges - o).T)] for o in (eu + ev, ev, 0 * eu, eu)], 1)
        faces.append(np.where(flip[:, None], quad, quad[:, ::-1]))
    return verts, np.concatenate(faces)


def depth_shade(points, normals, grid, lo, step, reach=0.09):
    """1 on a free face, down to about 0.45 in a fold: how much of the way outwards is free."""
    shade = np.ones(len(points))
    for share in (0.25, 0.5, 1.0):
        far = reach * share
        at = np.round((points + normals * far - lo) / step).astype(int)
        at = np.clip(at, 0, np.array(grid.shape) - 1)
        free = np.clip(grid[tuple(at.T)] / far, 0, 1)
        shade -= (1 - free) * 0.22
    return shade


def carve(name: str, lumps: list[dict], step: float, triangles: int, material, colour: str):
    """One carved piece as a Blender object: `lumps` on a grid of `step` metres, thinned to `triangles`, shaded in its folds."""
    grid, lo = field(lumps, step)
    verts, faces = surface(grid, lo, step)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces.tolist())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    thin = obj.modifiers.new("thin", "DECIMATE")
    thin.ratio = triangles / (2 * len(faces))
    thin.use_collapse_triangulate = True
    done = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    obj.modifiers.clear()
    obj.data = done
    # Thinning leaves a few triangles without area: the packer would drop them, and the manifest would be wrong.
    clean = bmesh.new()
    clean.from_mesh(done)
    bmesh.ops.dissolve_degenerate(clean, dist=1e-4, edges=clean.edges)
    bmesh.ops.triangulate(clean, faces=clean.faces)
    clean.to_mesh(done)
    clean.free()
    done.validate()
    done.shade_smooth()
    points = np.array([(v.co.x, v.co.z, -v.co.y) for v in done.vertices])
    normals = np.array([(v.normal.x, v.normal.z, -v.normal.y) for v in done.vertices])
    shade = depth_shade(points, normals, grid, lo, step, reach=12 * step)
    layer = done.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    linear = np.array(srgb_hex_to_linear(colour))
    layer.data.foreach_set("color", np.concatenate([linear * shade[:, None], np.ones((len(shade), 1))], 1).astype(np.float32).ravel())
    done.materials.clear()
    done.materials.append(material)
    return obj
