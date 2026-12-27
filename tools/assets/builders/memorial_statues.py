"""Everything carved in marble on the Troopers' Memorial (H-158): one node a piece, each at its own origin.

Where they stand is the game's table MEMORIAL (src/sim/troopersMemorial.ts), so no place is written here.
"""

from __future__ import annotations

from . import memorial_lion, memorial_trooper, memorial_trophy
from .carving import carve
from .common import make_material

PIECES = {"lion": memorial_lion.lumps, "trooper": memorial_trooper.lumps, "rock": memorial_trooper.rock, "trophy": memorial_trophy.lumps}


def build(spec: dict):
    name, stone = next(iter(spec["materials"].items()))
    material = make_material(name, stone)
    return [carve(piece, PIECES[piece](), how["step"], how["triangles"], material, stone["color"], how.get("crease", 0)) for piece, how in spec["pieces"].items()]
