"""The skirt of a long coat over the legs of a generated figure (U-074): what is coat and what is trousers, and what moves them.

The generator makes the coat as a shell with thickness round separate trousers, open in front and vented behind. Coat and trousers
take the same share of the thigh at the same height, so one lies along the other when he walks, with half-way bones at the hip
("seat_L", "seat_R", half of what the thigh turns, like the elbow's in organic_arms.py) and the knee ("knee_L", "knee_R"). Only the
trousers bend at the knee. For the man who sits, organic_lap.py models the part between waist and shin afresh.

What is coat and what is trousers is read from the picture (light coat, dark trousers).
"""

from __future__ import annotations

import numpy as np
from mathutils import Vector

from . import organic_lap, rig
from .organic_swap import arm_vertices, leg_shares

COAT_LIGHT = 0.4  # brightness, 0 to 1, that parts the coat from the trousers
COAT_SEAM = 0.16  # of the height: over this width the standing coat passes from one leg to the other, so that a stride does not tear it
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


def dress(obj, J, h: float) -> None:
    """Weights below the waist, and the lower body that sits. Once, in the rest pose, after bone heat."""
    arms = arm_vertices(obj)
    hip, knee, boot = J["hip_L"][1], J["knee_L"][1], J["ankle_L"][1] + 0.06 * h
    at = {v.index: rig.b2g(v.co) for v in obj.data.vertices}
    picture = _picture(obj)
    cloth = _cloth(obj, picture, [i for i, p in at.items() if i not in arms and boot < p.y < hip + 0.08 * h])

    bend = leg_shares(J, h, hip + organic_lap.WAIST, HIP_BLEND)

    walks = leg_shares(J, h, hip + organic_lap.WAIST, HIP_BLEND, seam=COAT_SEAM)

    def shares(p: Vector, coat: bool, on_hips: bool = False) -> dict[str, float]:
        return bend(p, knees=not coat, hips_only=on_hips)

    groups = obj.vertex_groups
    for i, p in at.items():
        if not boot < p.y < hip + organic_lap.WAIST or i in arms:
            continue
        for g in groups:
            g.remove([i])
        coat = cloth.get(i, False) and p.y > knee - 0.05 * h
        for name, w in (walks(p, knees=False) if coat else shares(p, False)).items():
            if w > 1e-4:
                (groups.get(name) or groups.new(name=name)).add([i], w, "REPLACE")
    organic_lap.add_seated(obj, J, h, {i: c for i, c in cloth.items()}, arms, picture, shares)
