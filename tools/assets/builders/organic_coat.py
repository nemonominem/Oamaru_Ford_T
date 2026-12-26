"""The skirt of a long coat over the legs of a generated figure (U-074): what is coat and what is trousers, and what moves them.

The generator makes the coat as a shell with thickness round separate trousers, open in front and vented behind. Coat and trousers
take the same share of the thigh at the same height, so one lies along the other when he walks, with half-way bones at the hip
("seat_L", "seat_R", half of what the thigh turns, like the elbow's in organic_arms.py) and the knee ("knee_L", "knee_R"). Only the
trousers bend at the knee. For the man who sits, organic_lap.py models the part between waist and shin afresh.

What is coat and what is trousers is read from the picture (light coat, dark trousers), or, where a suit has both of one cloth, from the
height of the jacket's hem (spec: seatedFit.hem and .suit; U-078).
"""

from __future__ import annotations

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import organic_lap, rig
from .organic_arms import _smooth
from .organic_swap import arm_vertices, leg_shares

COAT_LIGHT = 0.4  # brightness, 0 to 1, that parts the coat from the trousers
COAT_SEAM = 0.16  # of the height: over this width the standing coat passes from one leg to the other, so that a stride does not tear it
UNDER_COAT = (0.035, 0.09)  # of the height above the knee: from the first to the second the trousers pass from their own leg to the coat's share, so that no leg comes through the coat
CLEARANCE = 0.016  # metres that each layer under the standing coat keeps from the one over it: the coat's faces are large, and bent they cut inwards
UNDER = 0.05  # metres; a layer farther in than this is no lining of the coat over it
CLEAR_FADE = (0.05, 0.12, 0.03)  # metres above the lower cut and the hem where the clearance begins and is full, and below the waist where it ends
HIP_BLEND = 0.16  # metres below the waist over which the bend at the hip is spread


def _picture(obj) -> np.ndarray:
    """Brightness of the figure's picture, 0 to 1."""
    image = next(n.image for slot in obj.material_slots for n in slot.material.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "sRGB")
    w, high = image.size
    pixels = np.empty(w * high * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(high, w, 4)[:, :, :3].mean(axis=2)


def _cloth(obj, picture: np.ndarray, among) -> dict[int, bool]:
    """{vertex: is it coat} for the vertices given, read from the picture: his coat is light and his trousers are dark."""
    high, w = picture.shape
    uv = obj.data.uv_layers.active.data
    seen = {i: [] for i in among}
    for face in obj.data.polygons:
        middle = sum((uv[i].uv for i in face.loop_indices), Vector((0, 0))) / len(face.vertices)
        for i, v in zip(face.loop_indices, face.vertices):
            if v in seen:
                for toward in (0.15, 0.35):  # inside the face, clear of the edge of its piece of the picture
                    at = uv[i].uv.lerp(middle, toward)
                    seen[v].append(picture[int(at.y * high) % high, int(at.x * w) % w])
    near = {i: [] for i in seen}
    for e in obj.data.edges:
        a, b = e.vertices
        if a in near and b in near:
            near[a].append(b)
            near[b].append(a)
    light = {i: sum(s) / len(s) for i, s in seen.items() if s}
    kind = {i: l > COAT_LIGHT for i, l in light.items()}
    # A shadow or a stain on a vertex is not another garment: where most of its neighbours are of the other kind, so is it.
    for _ in range(4):
        around = {i: [kind[j] for j in near[i] if j in kind] for i in kind}
        kind = {i: (not k) if around[i].count(not k) > 0.6 * len(around[i]) else k for i, k in kind.items()}
    return kind


JACKET_EASE = 0.10  # metres below the cut over which a jacket passes from the hips to what bone heat gave it


def _on_the_hips(obj, places: dict[int, Vector], arms: set[int], cut: float) -> None:
    """Above the cut a jacket moves with the hips and the trunk only: there bone heat also gives it to the thighs, which pull its sides
    out when he sits."""
    legs = {g.index for g in obj.vertex_groups if g.name.startswith(("thigh", "shin"))}
    hips = obj.vertex_groups["hips"]
    for v in obj.data.vertices:
        keep = _smooth((cut - places[v.index].y) / JACKET_EASE)
        if v.index in arms or keep == 1:
            continue
        given = 0.0
        for g in v.groups:
            if g.group in legs:
                given += g.weight * (1 - keep)
                g.weight *= keep
        if given > 0:
            hips.add([v.index], given, "ADD")


def dress(obj, J, h: float, hem: float | None = None, suit: bool = False, room: float | None = None, back: float | None = None) -> None:
    """Weights below the waist, and the lower body that sits. Once, in the rest pose, after bone heat.
    hem: height of the hem of a short coat worn closed, as a share of the figure's height. Its cloth may be as dark as the trousers, so it is told
    by place: all that is seen above the hem is coat. suit: a jacket and trousers of one cloth, the jacket so short that it stays on the hips.
    room: from his middle to the car's side, metres (organic_lap.beside_the_door()). back: how far behind his middle the seat's back is, metres."""
    arms = arm_vertices(obj)
    hip, knee, boot = J["hip_L"][1], J["knee_L"][1], J["ankle_L"][1] + 0.06 * h
    at = {v.index: rig.b2g(v.co) for v in obj.data.vertices}
    picture = _picture(obj)
    below = [i for i, p in at.items() if i not in arms and boot < p.y < hip + 0.08 * h]
    cloth = {i: at[i].y > (hem - 0.006) * h for i in below} if hem else _cloth(obj, picture, below)

    bend = leg_shares(J, h, hip + organic_lap.WAIST, HIP_BLEND)

    walks = leg_shares(J, h, hip + organic_lap.WAIST, HIP_BLEND, seam=COAT_SEAM)

    def shares(p: Vector, coat: bool, on_hips: bool = False) -> dict[str, float]:
        return bend(p, knees=not coat, hips_only=on_hips)

    def under_coat(p: Vector) -> dict[str, float]:
        """The trousers of the man who stands: what the coat covers lies along it, or it comes through at the seat in a stride."""
        low, high = (knee + share * h for share in UNDER_COAT)
        with_coat = _smooth((p.y - low) / (high - low))
        own, cloth_like = shares(p, False), walks(p, knees=False)
        return {name: (1 - with_coat) * own[name] + with_coat * cloth_like[name] for name in own}

    groups = obj.vertex_groups
    for i, p in at.items():
        # A suit's jacket and the trousers under it are one surface that walks well as it is; only the shins must fit the seated part.
        if not boot < p.y < (knee - organic_lap.SHIN if suit else hip + organic_lap.WAIST) or i in arms:
            continue
        for g in groups:
            g.remove([i])
        coat = cloth.get(i, False) and p.y > knee - 0.05 * h
        for name, w in (walks(p, knees=False) if coat else under_coat(p)).items():
            if w > 1e-4:
                (groups.get(name) or groups.new(name=name)).add([i], w, "REPLACE")
    if suit:
        _on_the_hips(obj, at, arms, hip + organic_lap.WAIST)
    above_knee = hem * h - knee if hem else organic_lap.HEM
    organic_lap.add_seated(obj, J, h, {i: c for i, c in cloth.items()}, arms, picture, shares, hem=above_knee, suit=suit, room=room, back=back)
    if not suit:
        _keep_clear(obj, J, above_knee)


def _keep_clear(obj, J, above_knee: float) -> None:
    """Draws in what the standing coat covers, its lining and the trousers, so that neither comes through the cloth in a stride. Only what
    stands moves: the shape key "seated" keeps its own places."""
    basis, seated = obj.data.shape_keys.key_blocks[0].data, obj.data.shape_keys.key_blocks["seated"].data
    together = rig.g2b(Vector((0, J["hip_L"][1], 0)))
    stands = {v.index for v in obj.data.vertices if (seated[v.index].co - together).length < 1e-5 and (basis[v.index].co - together).length > 1e-5}
    at = [rig.b2g(k.co) for k in basis]
    tree = BVHTree.FromPolygons(at, [tuple(f.vertices) for f in obj.data.polygons if all(v in stands for v in f.vertices)])
    middle = sum(at[i].z for i in stands) / len(stands)
    hem, waist = J["knee_L"][1] + above_knee, J["hip_L"][1] + organic_lap.WAIST
    begins, full, ends = CLEAR_FADE
    drawn = 0
    for i in stands:
        p = at[i]
        share = _smooth((p.y - hem - begins) / (full - begins)) * _smooth((waist - p.y) / ends)
        way = Vector((p.x, 0, p.z - middle))
        if share == 0 or way.length < 1e-4:
            continue
        way.normalize()
        layers, gone = 0, 0.001
        while (hit := tree.ray_cast(p + way * gone, way, UNDER - gone))[0] is not None:
            layers, gone = layers + 1, (hit[0] - p).length + 0.001
        short = layers * CLEARANCE - gone
        if layers and short > 0:
            to = rig.g2b(p - way * short * share)
            basis[i].co = to
            obj.data.vertices[i].co = to
            drawn += 1
    print("coat: drawn in under the cloth:", drawn, "of", len(stands))
