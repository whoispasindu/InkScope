"""Sets of colors for all curves of a graph: safe for color-blind readers, or black and white."""
from collections.abc import Sequence
from typing import Any

from .graph_records import COLORS, DASHES, SHAPES, XY_KINDS

INK = "#111111"
GRAYS = ("#111111", "#4b4b4b", "#7a7a7a", "#a3a3a3", "#c8c8c8")


def looks(keys: Sequence[str], kind: str, colors: str) -> dict[str, dict[str, Any]]:
    """The changed parts of the style of each curve."""
    return {key: _safe(place) if colors == "safe" else _black(place, kind) for place, key in enumerate(keys)}


def _safe(place: int) -> dict[str, Any]:
    return {"color": COLORS[place % len(COLORS)], "dash": DASHES[place // len(COLORS) % len(DASHES)], "hollow": False}


def _black(place: int, kind: str) -> dict[str, Any]:
    if kind not in XY_KINDS:
        return {"color": GRAYS[place % len(GRAYS)]}
    return {"color": INK, "dash": DASHES[place % len(DASHES)], "hollow": place % 2 == 1, "shape": SHAPES[place % len(SHAPES)]}
