"""Marks on a figure's prepared source model, so that figure_check.py can tell afterwards what is still that model."""

from __future__ import annotations

import bpy
import numpy as np

PLACE, OWN = "source_place", "source_own"
_source = None


def stamp(obj) -> None:
    """Every vertex remembers where it was. Vertices that a builder adds later have no place and OWN 0."""
    global _source
    places = np.empty(3 * len(obj.data.vertices), dtype=np.float32)
    obj.data.vertices.foreach_get("co", places)
    obj.data.attributes.new(PLACE, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", places)
    obj.data.attributes.new(OWN, "FLOAT", "POINT").data.foreach_set("value", np.ones(len(obj.data.vertices), dtype=np.float32))
    _source = bpy.data.objects.new("source", obj.data.copy())  # never linked to the scene: only looked at


def source():
    """The prepared source model of the figure being built, or None."""
    return _source


def forget() -> None:
    global _source
    _source = None


def read(obj):
    """(places n x 3, own n) or None for a mesh made by code alone."""
    if PLACE not in obj.data.attributes:
        return None
    n = len(obj.data.vertices)
    places, own = np.empty(3 * n, dtype=np.float32), np.empty(n, dtype=np.float32)
    obj.data.attributes[PLACE].data.foreach_get("vector", places)
    obj.data.attributes[OWN].data.foreach_get("value", own)
    return places.reshape(n, 3), own
